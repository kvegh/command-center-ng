import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { randomBytes } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { mkdir, mkdtemp, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Workspace } from '../server/workspace.mjs';
import { createApp } from '../server/main.mjs';
import { setPassword } from '../server/auth.mjs';
import { initializeWorkspace, layoutPaths } from '../server/workspace-layout.mjs';

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'ccng-managed-agent-'));
  const cleanup = {};
  t.after(async () => { try { await cleanup.close?.(); } finally { await rm(directory, { recursive: true, force: true }); } });
  const root = join(directory, 'ccng-wd'); await initializeWorkspace(root);
  const calls = [], sent = [], rpc = new EventEmitter(); rpc.ready = true; rpc.close = () => {};
  rpc.call = async (method, params) => {
    calls.push({ method, params });
    if (method === 'thread/start') return { thread: { id: 'worker-' + calls.length } };
    if (method === 'thread/name/set') return {};
    assert.fail('Unexpected native action: ' + method);
  };
  const local = provider => {
    const runtime = new EventEmitter(); runtime.shutdown = async () => {};
    runtime.create = async (cwd, goal) => {
      calls.push({ method: provider + '.create', params: { cwd, goal } });
      return { id: provider + '-worker-' + calls.length, provider, cwd, goal };
    };
    return runtime;
  };
  const workspace = new Workspace(rpc, { workspaceRoot: root, beads: null, claude: local('claude'), mistral: local('mistral') });
  workspace.open = async id => { const agent = { id }; workspace.agents.set(id, agent); return agent; };
  workspace.send = async (id, goal) => { sent.push({ id, goal }); };
  workspace.refreshTasks = async () => {};
  return { directory, root, workspace, rpc, calls, sent, cleanup };
}

for (const provider of ['codex', 'claude', 'mistral']) {
  test(`${provider} starts in an app-created freely named project and preserves shared files`, async t => {
    const f = await fixture(t), cwd = join(f.root, 'projects', 'website with spaces', 'source');
    await f.workspace.create({ provider, cwd: '  ' + cwd + '  ', goal: 'Inspect this project' });
    assert.ok((await stat(cwd)).isDirectory());
    await writeFile(join(cwd, 'shared.txt'), 'preserve');
    await f.workspace.create({ provider: provider === 'claude' ? 'codex' : 'claude', cwd, goal: 'Continue the same project' });
    assert.equal(f.calls.filter(call => call.method === 'thread/start' || call.method.endsWith('.create')).length, 2);
    for (const call of f.calls.filter(call => call.params.cwd)) assert.equal(call.params.cwd, cwd);
    assert.equal(f.sent.length, 2);
    assert.ok((await stat(join(cwd, 'shared.txt'))).isFile());
  });
}

test('managed creation validates goal, provider and capacity before directory side effects', async t => {
  const f = await fixture(t), cwd = join(f.root, 'projects', 'must-not-exist');
  for (const fields of [{ provider: 'gemini', goal: 'Inspect' }, { provider: 'codex', goal: '' }]) {
    await assert.rejects(f.workspace.create({ ...fields, cwd }), { status: 400 });
    await assert.rejects(stat(cwd), { code: 'ENOENT' });
  }
  f.workspace.workerSlots = () => Infinity;
  await assert.rejects(f.workspace.create({ provider: 'codex', goal: 'Inspect', cwd }), { status: 409 });
  await assert.rejects(stat(cwd), { code: 'ENOENT' });
  assert.deepEqual(f.calls, []); assert.deepEqual(f.sent, []);
});

test('managed creation rejects outside paths and symlink escape before any provider call', async t => {
  const f = await fixture(t), outside = join(f.directory, 'outside'); await mkdir(outside);
  const link = join(f.root, 'projects', 'escape'); await symlink(outside, link);
  for (const provider of ['codex', 'claude', 'mistral']) {
    for (const cwd of [outside, join(outside, 'missing'), join(f.root, 'codex'), join(link, 'missing')]) {
      await assert.rejects(f.workspace.create({ provider, goal: 'Inspect', cwd }), { status: 400 });
    }
  }
  assert.deepEqual(f.calls, []); assert.deepEqual(f.sent, []);
  await assert.rejects(stat(join(outside, 'missing')), { code: 'ENOENT' });
});

test('managed startup selects profiles before provider discovery and authenticated HTTP creates shared projects', async t => {
  const f = await fixture(t), paths = layoutPaths(f.root);
  const envKeys = ['CODEX_HOME', 'CLAUDE_CONFIG_DIR', 'VIBE_HOME', 'GEMINI_CLI_HOME', 'BEADS_DIR'];
  const previous = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
  t.after(() => { for (const key of envKeys) previous[key] === undefined ? delete process.env[key] : process.env[key] = previous[key]; });
  delete process.env.BEADS_DIR;
  const originalHome = process.env.HOME, beadsDir = join(f.directory, 'selected-tracker', '.beads');
  let discoveries = 0;
  for (const [provider, key] of [['claude', 'CLAUDE_CONFIG_DIR'], ['mistral', 'VIBE_HOME']]) {
    f.workspace[provider].initialize = async () => {
      discoveries++; assert.equal(process.env[key], paths[provider]);
      assert.equal(process.env.CODEX_HOME, paths.codex);
      assert.ok((await stat(process.env[key])).isDirectory());
    };
  }
  f.workspace.snapshot = () => ({ connected: true, agents: [], fixture: true });
  const authFile = join(f.directory, 'auth.json'), password = randomBytes(24).toString('base64url');
  await setPassword(password, authFile);
  const app = await createApp({ rpc: f.rpc, workspace: f.workspace, authFile, workspaceFile: join(f.directory, 'workspace.json'), config: { workspaceRoot: f.root, beadsDir } });
  f.cleanup.close = () => app.close();
  assert.equal(discoveries, 2); assert.equal(process.env.BEADS_DIR, beadsDir);
  assert.equal(process.env.HOME, originalHome); assert.equal(app.settings.cwd, paths.projects);
  await app.persistence.restore();
  await new Promise((resolve, reject) => { app.server.once('error', reject); app.server.listen(0, '127.0.0.1', resolve); });
  const port = app.server.address().port, origin = `http://127.0.0.1:${port}`;
  const request = (path, data, cookie) => new Promise((resolve, reject) => {
    const client = httpRequest({ hostname: '127.0.0.1', port, path, agent: false, method: data === undefined ? 'GET' : 'POST', headers: { origin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) } }, response => {
      let text = ''; response.setEncoding('utf8'); response.on('data', chunk => { text += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, json: JSON.parse(text) }));
    });
    client.setTimeout(5000, () => client.destroy(new Error('Fixture HTTP request timed out.')));
    client.on('error', reject); client.end(data === undefined ? undefined : JSON.stringify(data));
  });
  const cwd = join(paths.projects, 'new shared project');
  assert.equal((await request('/api/agents', { provider: 'codex', goal: 'Inspect', cwd })).status, 403);
  await assert.rejects(stat(cwd), { code: 'ENOENT' });
  const login = await request('/api/login', { password }); assert.equal(login.status, 200);
  const cookie = login.headers['set-cookie'][0].split(';')[0];
  const snapshot = await request('/api/state', undefined, cookie);
  assert.equal(snapshot.json.defaultCwd, paths.projects); assert.equal(snapshot.json.projectsRoot, paths.projects);
  assert.equal((await request('/api/agents', { provider: 'codex', goal: 'Inspect', cwd }, cookie)).status, 201);
  assert.equal((await request('/api/agents', { provider: 'claude', goal: 'Continue', cwd }, cookie)).status, 201);
  assert.ok((await stat(cwd)).isDirectory());
  assert.equal((await request('/api/agents', { provider: 'codex', goal: 'Inspect', cwd: paths.codex }, cookie)).status, 400);
  assert.equal(f.sent.length, 2);
});

test('managed handover creates nested project paths and rejects escapes before preparation', async t => {
  const f = await fixture(t), cwd = join(f.root, 'projects', 'source'); await mkdir(cwd);
  const source = { id: 'source', cwd, provider: 'codex', canSend: true, questions: [], thread: { status: { type: 'idle' } } };
  f.workspace.agents.set(source.id, source); f.workspace.readyFor = () => true;
  let preparations = 0;
  f.workspace.handoverTaskProject = async () => { preparations++; throw new Error('Reached valid destination preparation boundary'); };
  const outside = join(f.directory, 'outside'); await mkdir(outside);
  const escape = join(f.root, 'projects', 'escape'); await symlink(outside, escape);
  const missing = join(f.root, 'projects', 'missing', 'nested');
  for (const destination of [outside, join(f.root, 'codex'), escape, join(escape, 'child'), missing + '/../other']) {
    await assert.rejects(f.workspace.createHandover(source.id, { provider: 'codex', cwd: destination }), { status: 400 });
  }
  assert.equal(preparations, 0); assert.deepEqual(f.calls, []); assert.deepEqual(f.sent, []);
  assert.equal(f.workspace.handoverJobs.size, 0);
  await assert.rejects(stat(join(outside, 'child')), { code: 'ENOENT' });
  f.workspace.workerSlots = () => Infinity;
  await assert.rejects(f.workspace.createHandover(source.id, { cwd: missing }), { status: 409 });
  await assert.rejects(stat(join(f.root, 'projects', 'missing')), { code: 'ENOENT' });
  f.workspace.workerSlots = () => 1;
  await assert.rejects(f.workspace.createHandover(source.id, { cwd: missing }), /Reached valid destination preparation boundary/);
  assert.ok((await stat(missing)).isDirectory());
  assert.equal((await stat(missing)).mode & 0o777, 0o700);
  await assert.rejects(f.workspace.createHandover(source.id, { provider: 'codex', cwd }), /Reached valid destination preparation boundary/);
  assert.equal(preparations, 2);
});
