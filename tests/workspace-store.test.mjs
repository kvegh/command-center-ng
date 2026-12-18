import limits from '../server/limits.json' with { type: 'json' };
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, writeFile, chmod, stat, symlink, readlink, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { WorkspaceStore, WorkspacePersistence, emptyWorkspace } from '../server/workspace-store.mjs';
import { Workspace } from '../server/workspace.mjs';
import { ClaudeSessions, MAX_CLAUDE_BRANCH_LINKS } from '../server/claude.mjs';

const record = (workerIds = ['one'], coordinatorId = null, coordinatorPaused = false) => ({ version: 1, workerIds, coordinatorId, coordinatorPaused });
async function fixture() { const dir = await mkdtemp(join(tmpdir(), 'ccng-workspace-')); return { dir, store: new WorkspaceStore(join(dir, 'config', 'workspace.json')), close: () => rm(dir, { recursive: true, force: true }) }; }
class Rpc extends EventEmitter {
  constructor(cwd) { super(); this.ready = true; this.calls = []; this.cwd = cwd; this.missing = new Set(); this.threads = new Map(); this.nextThreadId = 1; }
  async call(method, params) {
    this.calls.push({ method, params });
    if (method === 'thread/start' || method === 'thread/fork') {
      const thread = { id: 'created-' + this.nextThreadId++, name: 'New worker', cwd: params.cwd || this.cwd, status: { type: 'idle' }, canAcceptDirectInput: true, turns: [], ...(method === 'thread/fork' ? { forkedFromId: params.threadId } : {}) };
      this.threads.set(thread.id, thread); return { thread };
    }
    if (method === 'thread/name/set') { this.threads.get(params.threadId).name = params.name; return {}; }
    if (method === 'thread/read' || method === 'thread/resume') {
      if (this.missing.has(params.threadId)) throw new Error('Conversation temporarily unavailable');
      return { thread: this.threads.get(params.threadId) || { id: params.threadId, name: params.threadId === 'coordinator' ? 'Command Center coordinator' : params.threadId, cwd: this.cwd, status: { type: 'notLoaded' }, canAcceptDirectInput: true, turns: [], model: 'saved-model' }, instructionSources: [], sandbox: { type: 'readOnly' } };
    }
    if (method === 'thread/turns/list') return { data: [], nextCursor: null };
    if (method === 'config/read') return { config: { mcp_servers: {} } };
    if (method === 'turn/start') return { turn: { id: 'new-turn' } };
    throw new Error('Unexpected native mutation: ' + method);
  }
  respond() { throw new Error('Restoration must not answer approvals'); }
}
async function restored(saved, { dashboard = false } = {}) {
  const f = await fixture(); await f.store.save(saved); const rpc = new Rpc(f.dir);
  const workspace = new Workspace(rpc, { beads: null, coordinator: { debounceMs: 1000000 } });
  const startupSnapshots = [];
  // State-only cases isolate orchestration; the final integration case enables it.
  if (!dashboard) workspace.coordinator.refreshStartupDashboard = () => {
    startupSnapshots.push({ restoring: workspace.restoring, status: workspace.restoration.status,
      workers: workspace.coordinator.list().map(worker => ({ id: worker.id, interval: worker.reportIntervalMinutes })) });
  };
  const persistence = new WorkspacePersistence(workspace, f.store); await persistence.initialize(); await persistence.restore(); await persistence.queue;
  return { ...f, rpc, workspace, persistence, startupSnapshots, close: async () => { workspace.coordinator.stop(); await persistence.close(); await f.close(); } };
}

test('workspace writes are private, atomic and contain only selected metadata', async () => {
  const f = await fixture();
  try {
    assert.deepEqual(await f.store.load(), emptyWorkspace());
    await Promise.all(Array.from({ length: 8 }, (_, i) => f.store.save({ ...record(['worker-' + i]), password: 'synthetic-not-to-save', approvalAnswers: ['not-to-save'] })));
    assert.deepEqual(await f.store.load(), record(['worker-7']));
    assert.equal((await stat(f.store.file)).mode & 0o777, 0o600);
    assert.equal((await stat(join(f.dir, 'config'))).mode & 0o777, 0o700);
    const data = await readFile(f.store.file, 'utf8'); assert.ok(!data.includes('not-to-save'));
    assert.deepEqual(Object.keys(JSON.parse(data)).sort(), ['coordinatorId', 'coordinatorPaused', 'version', 'workerIds']);
  } finally { await f.close(); }
});

test('invalid, unsafe and linked workspace files are rejected without overwrite', async () => {
  const f = await fixture();
  try {
    await f.store.save(record()); await chmod(f.store.file, 0o644);
    await assert.rejects(f.store.load(), /private file/); await assert.rejects(f.store.save(record(['two'])), /private file/);
    await chmod(f.store.file, 0o600); await writeFile(f.store.file, '{invalid synthetic-marker');
    await assert.rejects(f.store.load(), error => error.message === 'Saved workspace contains invalid JSON.');
    await assert.rejects(f.store.save(record(['two'])), /invalid JSON/);
    assert.equal(await readFile(f.store.file, 'utf8'), '{invalid synthetic-marker');
    await rm(f.store.file); const target = join(f.dir, 'original.json'); await writeFile(target, JSON.stringify(record()), { mode: 0o600 }); await symlink(target, f.store.file);
    await assert.rejects(f.store.load(), error => error.code === 'ELOOP');
    await assert.rejects(f.store.save(record(['two'])), error => error.code === 'ELOOP'); assert.equal(await readlink(f.store.file), target);
  } finally { await f.close(); }
});

test('workspace metadata rejects invalid IDs and more than sixteen workers', async () => {
  const f = await fixture();
  try {
    for (const value of [record(['../invalid']), record(['one', 'one']), record(Array.from({ length: limits.maxWorkers + 1 }, (_, i) => 'worker-' + i)), record(['one'], 'one'), { ...record(), coordinatorPaused: 'yes' }]) {
      assert.throws(() => f.store.save(value), /Invalid saved workspace/);
    }
  } finally { await f.close(); }
});

const claudeId = index => 'claude-11111111-2222-4333-8444-' + index.toString(16).padStart(12, '0');

test('private workspace preserves only valid retained Claude Auto or Manual intent', async () => {
  const f = await fixture();
  try {
    const auto = claudeId(10), manual = claudeId(11);
    const saved = { ...record([auto, manual, 'codex-worker']), claudePermissionModes: { [auto]: 'auto', [manual]: 'default' } };
    await f.store.save(saved); assert.deepEqual(await f.store.load(), saved);
    const original = await readFile(f.store.file, 'utf8');
    const invalid = [null, [], 'auto', new Date(), { [auto]: 'bypassPermissions' }, { [auto]: null }, { [auto]: { mode: 'auto' } }, { 'codex-worker': 'auto' }, { [claudeId(3)]: 'auto' }, JSON.parse('{"__proto__":"auto"}')];
    for (const claudePermissionModes of invalid) assert.throws(() => f.store.save({ ...saved, claudePermissionModes }), /Claude permission modes/);
    const alias = 'claude-' + auto.slice(7).toUpperCase();
    assert.throws(() => f.store.save({ ...record([auto, alias]), claudePermissionModes: { [auto]: 'auto', [alias]: 'default' } }), /Claude permission modes/);
    assert.equal(await readFile(f.store.file, 'utf8'), original);
    assert.equal((await stat(f.store.file)).mode & 0o777, 0o600);
    await f.store.save({ ...record(), claudePermissionModes: {} });
    assert.deepEqual(await f.store.load(), record(), 'legacy or empty preferences need no field');
  } finally { await f.close(); }
});

test('saved Claude mode intent loads before observe-only restoration and applies only on explicit resume', async () => {
  for (const mode of ['auto', 'default', undefined]) {
    const expected = mode ?? 'auto';
    const f = await fixture(), id = claudeId(1), rpc = new Rpc(f.dir); rpc.ready = false;
    const saved = mode ? { ...record([id]), claudePermissionModes: { [id]: mode } } : record([id]);
    await f.store.save(saved);
    const queries = [];
    const runtime = new ClaudeSessions({
      executable: async () => '/synthetic/unused/claude', activeSessions: async () => [],
      loadSdk: async () => ({ listSessions: async () => [],
        getSessionInfo: async sessionId => ({ sessionId, cwd: f.dir, summary: 'Synthetic handover' }),
        getSessionMessages: async () => [],
        query(params) { queries.push(params); return { async *[Symbol.asyncIterator]() {} }; }
      })
    });
    await runtime.initialize(); const workspace = new Workspace(rpc, { beads: null, claude: runtime });
    const persistence = new WorkspacePersistence(workspace, f.store);
    try {
      await persistence.initialize(); await persistence.restore(); await persistence.flush();
      assert.equal(runtime.permissionPreferences.get(id), mode);
      assert.equal(queries.length, 0, 'restoring a preference is not native execution');
      assert.equal(runtime.runs.size, 0); assert.equal(runtime.requests.size, 0);
      assert.deepEqual(await f.store.load(), saved);
      const agent = workspace.agent(id);
      assert.equal(runtime.permissionSettings(agent).configuredAuto, expected === 'auto');
      assert.equal(workspace.snapshot().agents.find(agent => agent.id === id).autoReviewConfigured, expected === 'auto');
      await runtime.startRun(agent, '', () => true);
      assert.equal(queries[0].options.permissionMode, expected);
      assert.equal(queries[0].options.resume, id.slice(7));
      assert.equal(agent.permissionMode, null, 'a requested resume mode is not an invented native mode report');
      workspace.close(id); await persistence.flush();
      assert.deepEqual(await f.store.load(), record([]), 'closed preferences do not reopen tabs or grow saved metadata');
    } finally { await persistence.close(); await runtime.shutdown(); await f.close(); }
  }
});

test('a newly allocated Claude handover identity saves Auto before input and retains it when query allocation fails', async () => {
  const f = await fixture(), rpc = new Rpc(f.dir); rpc.ready = false;
  let createdId, beforeInput, queries = 0;
  const runtime = new ClaudeSessions({
    executable: async () => '/synthetic/unused/claude', activeSessions: async () => [],
    loadSdk: async () => ({ listSessions: async () => [], getSessionInfo: async () => undefined, getSessionMessages: async () => [],
      query() { queries++; assert.equal(beforeInput.claudePermissionModes[createdId], 'auto'); throw new Error('Synthetic query allocation failed.'); }
    })
  });
  await runtime.initialize(); const workspace = new Workspace(rpc, { beads: null, claude: runtime });
  const persistence = new WorkspacePersistence(workspace, f.store);
  try {
    await persistence.initialize(); await persistence.restore();
    await assert.rejects(workspace.create({ provider: 'claude', cwd: f.dir, goal: 'Import the prepared handover.' }, {
      onCreated: id => { createdId = id; },
      beforeInput: async () => { await persistence.flush(); beforeInput = await f.store.load(); }
    }), /query allocation failed/);
    assert.equal(queries, 1); assert.equal(runtime.runs.size, 0);
    assert.equal(workspace.agent(createdId), runtime.records.get(createdId));
    assert.equal(runtime.permissionSettings(workspace.agent(createdId)).configuredAuto, true);
    assert.equal(workspace.snapshot().agents.find(agent => agent.id === createdId).autoReviewConfigured, true);
    await persistence.flush();
    assert.deepEqual(await f.store.load(), { ...record([createdId]), claudePermissionModes: { [createdId]: 'auto' } });
  } finally { await persistence.close(); await runtime.shutdown(); await f.close(); }
});

test('private workspace roundtrips bounded Claude branch ancestry independently of open tabs', async () => {
  const f = await fixture();
  try {
    const parents = Object.fromEntries(Array.from({ length: MAX_CLAUDE_BRANCH_LINKS }, (_, index) => [claudeId(index + 1), claudeId(index)]));
    const saved = { ...record([claudeId(MAX_CLAUDE_BRANCH_LINKS)]), claudeBranchParents: parents };
    await f.store.save(saved);
    assert.deepEqual(await f.store.load(), saved);
    const bytes = (await stat(f.store.file)).size;
    assert(bytes > 8192 && bytes <= 65_536, 'the supported link capacity must not exceed its own readable file limit');
    assert.equal((await stat(f.store.file)).mode & 0o777, 0o600);
    assert.deepEqual(Object.keys(JSON.parse(await readFile(f.store.file, 'utf8'))).sort(), ['claudeBranchParents', 'coordinatorId', 'coordinatorPaused', 'version', 'workerIds']);
    await f.store.save(record());
    assert.deepEqual(await f.store.load(), record(), 'legacy metadata shape remains unchanged');
    await f.store.save({ ...record(), claudeBranchParents: {} });
    assert.deepEqual(await f.store.load(), record(), 'empty optional links need no new persisted field');
  } finally { await f.close(); }
});

test('malformed, excessive and cyclic Claude parent links fail without overwriting saved metadata', async () => {
  const f = await fixture();
  try {
    await f.store.save(record());
    const original = await readFile(f.store.file, 'utf8');
    const alias = 'claude-' + claudeId(10).slice(7).toUpperCase();
    const invalid = [
      null, [], 'not-links', new Date(),
      { unrelated: claudeId(1) }, { [claudeId(1)]: 'codex-worker' },
      { [claudeId(1)]: { parentId: claudeId(0) } },
      JSON.parse('{"__proto__":"' + claudeId(0) + '"}'),
      { [claudeId(1)]: claudeId(1) }, { [alias]: claudeId(10) },
      { [claudeId(1)]: claudeId(2), [claudeId(2)]: claudeId(1) },
      { [claudeId(1)]: alias, [claudeId(10)]: claudeId(1) },
      { [claudeId(10)]: claudeId(0), [alias]: claudeId(0) },
      Object.fromEntries(Array.from({ length: MAX_CLAUDE_BRANCH_LINKS + 1 }, (_, index) => [claudeId(index + 1), claudeId(0)]))
    ];
    for (const claudeBranchParents of invalid) assert.throws(() => f.store.save({ ...record(), claudeBranchParents }), /Claude branch links/);
    assert.equal(await readFile(f.store.file, 'utf8'), original);
    await writeFile(f.store.file, JSON.stringify({ ...record(), claudeBranchParents: { [claudeId(1)]: claudeId(1) } }));
    await assert.rejects(f.store.load(), /Claude branch links/);
    const malformed = await readFile(f.store.file, 'utf8');
    await assert.rejects(f.store.save(record(['replacement'])), /Claude branch links/);
    assert.equal(await readFile(f.store.file, 'utf8'), malformed);
  } finally { await f.close(); }
});

test('oversized private workspace files are rejected and preserved without replacement', async () => {
  const f = await fixture();
  try {
    await f.store.save(record());
    const oversized = JSON.stringify(record()) + ' '.repeat(65_536);
    await writeFile(f.store.file, oversized);
    await assert.rejects(f.store.load(), /small private file/);
    await assert.rejects(f.store.save(record(['replacement'])), /small private file/);
    assert.equal(await readFile(f.store.file, 'utf8'), oversized);
  } finally { await f.close(); }
});

test('Claude ancestry loads before read-only restoration and survives closed tabs and retries', async () => {
  const f = await fixture(), ancestor = claudeId(0), parent = claudeId(1), child = claudeId(2), closedSibling = claudeId(3);
  const parents = { [parent]: ancestor, [child]: parent, [closedSibling]: parent };
  const saved = { ...record([child]), claudeBranchParents: parents };
  await f.store.save(saved);
  const rpc = new Rpc(f.dir); rpc.ready = false;
  const reads = [];
  const runtime = new ClaudeSessions({
    executable: async () => '/synthetic/unused/claude', activeSessions: async () => [],
    loadSdk: async () => ({
      query() { assert.fail('Workspace restoration must not start a Claude query.'); },
      listSessions: async () => [],
      getSessionInfo: async sessionId => { reads.push(['info', sessionId]); return { sessionId, cwd: f.dir, summary: 'Synthetic restored branch' }; },
      getSessionMessages: async sessionId => { reads.push(['history', sessionId]); return []; }
    })
  });
  await runtime.initialize();
  const workspace = new Workspace(rpc, { beads: null, claude: runtime });
  const open = workspace.open.bind(workspace), opened = [];
  workspace.open = async (id, options) => {
    assert.deepEqual(Object.fromEntries(workspace.claudeBranchParents), parents, 'all ancestry must be loaded before a worker opens');
    opened.push({ id, options }); return open(id, options);
  };
  const persistence = new WorkspacePersistence(workspace, f.store);
  try {
    await persistence.initialize(); await persistence.restore(); await persistence.flush();
    assert.deepEqual(opened, [{ id: child, options: { observeOnly: true } }]);
    assert.equal(workspace.agent(child).parentId, parent);
    assert.equal(workspace.agent(child).observingOnly, true);
    assert(reads.every(([, id]) => id === child.slice(7)), 'restoration does not read closed parents or siblings');
    assert.deepEqual(await f.store.load(), saved);
    workspace.close(child); await persistence.flush();
    assert.deepEqual(await f.store.load(), { ...record([]), claudeBranchParents: parents });
    await persistence.retry();
    assert.deepEqual(Object.fromEntries(workspace.claudeBranchParents), parents);
    assert.equal(workspace.agents.size, 0, 'closed links do not reopen native conversations');
    assert.deepEqual(rpc.calls, []);
    assert.equal(runtime.runs.size, 0); assert.equal(runtime.starts.size, 0); assert.equal(runtime.requests.size, 0);
  } finally { await persistence.close(); await runtime.shutdown(); await f.close(); }
});

test('startup restores sixteen workers and the same paused coordinator with read-only native calls', async () => {
  const ids = Array.from({ length: limits.maxWorkers }, (_, i) => 'worker-' + i);
  const f = await restored(record(ids, 'coordinator', true));
  try {
    assert.equal(f.workspace.workerCount(), limits.maxWorkers); assert.equal(f.workspace.agents.size, limits.maxWorkers + 1);
    assert.equal(f.workspace.coordinator.id, 'coordinator'); assert.equal(f.workspace.coordinator.paused, true);
    assert.equal(f.workspace.restoration.status, 'ready');
    assert.ok(f.rpc.calls.every(call => ['thread/read', 'thread/turns/list'].includes(call.method)));
    assert.ok(f.workspace.snapshot().agents.every(agent => agent.observingOnly && agent.status === 'idle'));
    assert.deepEqual(await f.store.load(), record(ids, 'coordinator', true));
  } finally { await f.close(); }
});

test('restoration refuses swapped worker/coordinator roles without changing native conversations', async () => {
  const f = await fixture(); const saved = record(['one', 'old-coordinator'], 'wrong-coordinator', true);
  await f.store.save(saved); const rpc = new Rpc(f.dir);
  rpc.threads.set('old-coordinator', { id: 'old-coordinator', name: 'Command Center coordinator', cwd: f.dir });
  const workspace = new Workspace(rpc, { beads: null, coordinator: true });
  workspace.coordinator.refreshStartupDashboard = () => {};
  const persistence = new WorkspacePersistence(workspace, f.store);
  try {
    await persistence.initialize(); await persistence.restore(); await persistence.queue;
    assert.deepEqual([...workspace.agents.keys()], ['one']);
    assert.equal(workspace.restoration.warnings.length, 2);
    assert.match(workspace.coordinator.error, /coordinator/i);
    assert.ok(rpc.calls.every(call => ['thread/read', 'thread/turns/list'].includes(call.method)));
    assert.deepEqual(await f.store.load(), saved, 'invalid saved roles stay available for explicit recovery');
  } finally { workspace.coordinator.stop(); await persistence.close(); await f.close(); }
});

test('sending after restore explicitly resumes the worker with only the native reviewer selection', async () => {
  const f = await restored(record(['one']));
  try {
    await f.workspace.send('one', 'Continue the authorized task.');
    const resume = f.rpc.calls.find(call => call.method === 'thread/resume');
    assert.deepEqual(resume.params, { threadId: 'one', excludeTurns: true, approvalsReviewer: 'auto_review' });
    assert.equal(f.rpc.calls.filter(call => call.method === 'turn/start').length, 1);
    assert.equal(f.workspace.agent('one').observingOnly, false);
  } finally { await f.close(); }
});

test('coordinator activation reapplies restrictions and reuses its saved history', async () => {
  const f = await restored(record(['one'], 'coordinator', true));
  try {
    await f.workspace.send('coordinator', 'Summarize the existing context only.');
    const resume = f.rpc.calls.find(call => call.method === 'thread/resume');
    assert.equal(resume.params.threadId, 'coordinator'); assert.equal(resume.params.sandbox, 'read-only');
    assert.equal(resume.params.config['features.shell_tool'], false);
    assert.equal(resume.params.approvalsReviewer, undefined);
    assert.equal(f.rpc.calls.find(call => call.method === 'turn/start').params.approvalsReviewer, undefined);
    assert.equal(resume.params.model, undefined); assert.equal(f.rpc.calls.some(call => call.method === 'thread/start'), false);
    assert.equal(f.workspace.coordinator.paused, true);
  } finally { await f.close(); }
});

test('one unavailable conversation does not prevent restoration and can be retried', async () => {
  const f = await fixture(); await f.store.save(record(['one', 'two'])); const rpc = new Rpc(f.dir); rpc.missing.add('two');
  const workspace = new Workspace(rpc, { beads: null }); const persistence = new WorkspacePersistence(workspace, f.store);
  try {
    await persistence.initialize(); await persistence.restore(); await persistence.queue;
    assert.equal(workspace.agents.size, 1); assert.equal(workspace.restoration.warnings.length, 1);
    assert.deepEqual((await f.store.load()).workerIds, ['one', 'two']);
    rpc.missing.clear(); await persistence.retry(); assert.equal(workspace.agents.size, 2);
    workspace.close('one'); await persistence.queue; assert.deepEqual((await f.store.load()).workerIds, ['two']);
  } finally { await persistence.close(); await f.close(); }
});

test('lifecycle flush saves create, open, fork and close before read-only restart of the same workspace', async () => {
  const f = await restored(record([], 'coordinator', true)); let restarted;
  try {
    const created = await f.workspace.create({ goal: 'Synthetic persistence task', cwd: f.dir });
    assert.equal(await f.persistence.flush(), null);
    assert.deepEqual(await f.store.load(), record([created], 'coordinator', true));
    await f.workspace.open('existing-worker');
    assert.equal(await f.persistence.flush(), null);
    assert.deepEqual((await f.store.load()).workerIds, [created, 'existing-worker']);
    const branch = await f.workspace.fork('existing-worker');
    assert.equal(await f.persistence.flush(), null);
    assert.deepEqual((await f.store.load()).workerIds, [created, 'existing-worker', branch]);
    f.workspace.close('existing-worker');
    assert.equal(await f.persistence.flush(), null);
    assert.deepEqual(await f.store.load(), record([created, branch], 'coordinator', true));
    f.workspace.coordinator.stop(); await f.persistence.close();

    const rpc = new Rpc(f.dir);
    const workspace = new Workspace(rpc, { beads: null, coordinator: true });
    workspace.coordinator.refreshStartupDashboard = () => {};
    const persistence = new WorkspacePersistence(workspace, new WorkspaceStore(f.store.file));
    restarted = { rpc, workspace, persistence };
    await persistence.initialize(); await persistence.restore(); await persistence.flush();
    assert.deepEqual([...workspace.agents.keys()], [created, branch, 'coordinator']);
    assert.equal(workspace.coordinator.id, 'coordinator'); assert.equal(workspace.coordinator.paused, true);
    assert.ok(rpc.calls.every(call => ['thread/read', 'thread/turns/list'].includes(call.method)), 'restoration never replays create, fork, messages or approvals');
  } finally {
    restarted?.workspace.coordinator.stop(); await restarted?.persistence.close(); await f.close();
  }
});

test('flush keeps unavailable saved IDs when another worker is opened and closed', async () => {
  const f = await fixture(); await f.store.save(record(['missing-worker']));
  const rpc = new Rpc(f.dir); rpc.missing.add('missing-worker');
  const workspace = new Workspace(rpc, { beads: null }); const persistence = new WorkspacePersistence(workspace, f.store);
  try {
    await persistence.initialize(); await persistence.restore();
    await workspace.open('available-worker'); await persistence.flush();
    assert.deepEqual((await f.store.load()).workerIds, ['available-worker', 'missing-worker']);
    workspace.close('available-worker'); await persistence.flush();
    assert.deepEqual((await f.store.load()).workerIds, ['missing-worker']);
  } finally { await persistence.close(); await f.close(); }
});

test('save failure remains separate from native open success and retries only on explicit flush', async () => {
  const f = await restored(record(['one']));
  const save = f.store.save.bind(f.store); let attempts = 0;
  f.store.save = value => { attempts++; return save(value); };
  try {
    await chmod(f.store.file, 0o644);
    const agent = await f.workspace.open('two'); await f.persistence.queue;
    assert.equal(agent.id, 'two'); assert.equal(f.workspace.agents.has('two'), true);
    assert.equal(attempts, 1, 'the save-error notification does not schedule another failing write');
    const warning = await f.persistence.flush();
    assert.match(warning, /Workspace could not be saved: .*private file/);
    assert.equal(f.workspace.restoration.error, warning); assert.equal(attempts, 2);
    assert.deepEqual(JSON.parse(await readFile(f.store.file, 'utf8')).workerIds, ['one'], 'the unsafe file is preserved');
    const nativeCalls = f.rpc.calls.length;
    await chmod(f.store.file, 0o600);
    assert.equal(await f.persistence.flush(), null);
    assert.equal(attempts, 3); assert.equal(f.workspace.restoration.error, null);
    assert.deepEqual((await f.store.load()).workerIds, ['one', 'two']);
    assert.equal(f.rpc.calls.length, nativeCalls, 'saving never repeats a native lifecycle action');
  } finally { await chmod(f.store.file, 0o600); await f.close(); }
});

test('lifecycle flush and graceful shutdown wait for pending membership writes', async () => {
  const f = await restored(record(['one', 'two']));
  const save = f.store.save.bind(f.store); let release;
  const gate = new Promise(resolve => { release = resolve; });
  f.store.save = async value => { await gate; return save(value); };
  try {
    f.workspace.close('one');
    let flushed = false, closed = false;
    const flushing = f.persistence.flush().then(error => { flushed = true; return error; });
    const closing = f.persistence.close().then(() => { closed = true; });
    await Promise.resolve();
    assert.equal(flushed, false); assert.equal(closed, false);
    assert.deepEqual((await f.store.load()).workerIds, ['one', 'two']);
    release(); assert.equal(await flushing, null); await closing;
    assert.deepEqual((await f.store.load()).workerIds, ['two']);
  } finally { release(); await f.close(); }
});

test('disconnected startup retains saved IDs until native connection is available', async () => {
  const f = await fixture(); await f.store.save(record(['one'])); const rpc = new Rpc(f.dir); rpc.ready = false;
  const workspace = new Workspace(rpc, { beads: null }); const persistence = new WorkspacePersistence(workspace, f.store);
  try {
    await persistence.initialize(); await persistence.restore();
    assert.equal(workspace.agents.size, 0); assert.deepEqual((await f.store.load()).workerIds, ['one']);
    rpc.ready = true; rpc.emit('connected'); await persistence.restore(); assert.ok(workspace.agents.has('one'));
  } finally { await persistence.close(); await f.close(); }
});

test('an unavailable saved coordinator is retried by ID without creating a replacement', async () => {
  const f = await fixture(); await f.store.save(record(['one'], 'coordinator', true)); const rpc = new Rpc(f.dir); rpc.missing.add('coordinator');
  const workspace = new Workspace(rpc, { beads: null, coordinator: true }); workspace.coordinator.refreshStartupDashboard = () => {}; const persistence = new WorkspacePersistence(workspace, f.store);
  try {
    await persistence.initialize(); await persistence.restore(); await persistence.queue;
    assert.equal(workspace.workerCount(), 1); assert.equal(workspace.coordinator.id, 'coordinator');
    await assert.rejects(workspace.coordinator.ensure(), /unavailable/);
    assert.equal(rpc.calls.some(call => call.method === 'thread/start'), false);
    rpc.missing.clear(); await persistence.retry();
    assert.equal(workspace.agent('coordinator').role, 'coordinator'); assert.equal(workspace.coordinator.paused, true);
    assert.ok(rpc.calls.every(call => ['thread/read', 'thread/turns/list'].includes(call.method)));
  } finally { workspace.coordinator.stop(); await persistence.close(); await f.close(); }
});


test('saved report intervals arm silently after restoration and stay queued while the coordinator is paused', async () => {
  const saved = { ...record(['one', 'two'], 'coordinator', true), workerReportIntervals: { one: 5, two: 60 } };
  const f = await restored(saved);
  try {
    assert.deepEqual(await f.store.load(), saved);
    assert.equal(f.workspace.agent('one').reportIntervalMinutes, 5); assert.equal(f.workspace.agent('two').reportIntervalMinutes, 60);
    assert.equal('nextReportAt' in f.workspace.agent('one'), false);
    assert.equal(f.workspace.coordinator.deliveries.size, 2);
    assert.ok([...f.workspace.coordinator.deliveries.values()].every(rows => rows.length === 1 && rows[0].scheduledReport));
    assert.equal(f.workspace.coordinator.reportSchedules.size, 2);
    assert.ok(f.rpc.calls.every(call => ['thread/read', 'thread/turns/list'].includes(call.method)));
    const restoredInstructions = (await f.workspace.instructionContext(f.workspace.agent('one')))['command-center-worker-instructions'].value;
    assert.match(restoredInstructions, /Current saved Standard Task Report interval: 5 minutes/);
    assert.match(restoredInstructions, /Command Center owns this timer/);
    f.workspace.coordinator.setReportInterval('one', 15); await f.persistence.queue;
    assert.deepEqual((await f.store.load()).workerReportIntervals, { one: 15, two: 60 });
    assert.match((await f.workspace.instructionContext(f.workspace.agent('one')))['command-center-worker-instructions'].value, /Current saved Standard Task Report interval: 15 minutes/);
    f.workspace.coordinator.setReportInterval('one', 0);
    assert.match((await f.workspace.instructionContext(f.workspace.agent('one')))['command-center-worker-instructions'].value, /Current saved Standard Task Report interval: Never/);
    assert.deepEqual([...f.workspace.coordinator.deliveries.keys()], ['two'], 'changing/canceling one schedule leaves the other startup report queued');
    assert.ok(f.rpc.calls.every(call => ['thread/read', 'thread/turns/list'].includes(call.method)), 'reading restored timing does not wake the native session');
    f.workspace.coordinator.setReportInterval('one', 15);
    f.workspace.close('two'); await f.persistence.queue;
    assert.deepEqual((await f.store.load()).workerReportIntervals, { one: 15 });
  } finally { await f.close(); }
});

test('saved reporting rejects unsupported intervals, unknown workers and prototype-shaped data', async () => {
  const f = await fixture();
  try {
    for (const intervals of [{ one: 1 }, { one: '5' }, { absent: 5 }, [], null, JSON.parse('{"__proto__":5}')]) assert.throws(() => f.store.save({ ...record(), workerReportIntervals: intervals }), /report settings/);
  } finally { await f.close(); }
});


test('startup triggers one silent report for each enabled saved worker without coordinator LLM turns or restore duplicates', async () => {
  const saved = { ...record(['one', 'two', 'never']), workerReportIntervals: { one: 5, two: 15 } };
  const f = await restored(saved);
  try {
    const waitUntil = Date.now() + 2000;
    while (f.workspace.coordinator.workers().some(agent => agent.coordinatorSending) && Date.now() < waitUntil) await new Promise(resolve => setTimeout(resolve, 5));
    const reports = f.rpc.calls.filter(call => call.method === 'turn/start');
    assert.deepEqual(reports.map(call => call.params.threadId).sort(), ['one', 'two']);
    assert.ok(reports.every(call => /^ccng-report-/.test(call.params.clientUserMessageId)));
    assert.ok(reports.every(call => /Standard Task Report, once/.test(call.params.input[0].text)));
    assert.equal(f.rpc.calls.some(call => call.method === 'thread/start'), false);
    assert.equal(f.workspace.agent('never').observingOnly, true);
    const count = f.rpc.calls.length;
    f.workspace.coordinator.reconcileReportSchedules({ startup: true });
    await f.persistence.restore();
    assert.equal(f.rpc.calls.length, count, 'reconciliation/reconnect does not replay the startup report');
    assert.deepEqual((await f.store.load()).workerReportIntervals, saved.workerReportIntervals);
  } finally { await f.close(); }
});


test('restoration hands current task/report state to startup refresh only after saved workers and intervals are loaded', async () => {
  const f = await restored({ ...record(['one', 'two'], 'coordinator', true), workerReportIntervals: { one: 15 } });
  try {
    assert.deepEqual(f.startupSnapshots, [{ restoring: false, status: 'ready', workers: [{ id: 'one', interval: 15 }, { id: 'two', interval: 0 }] }]);
    await f.persistence.restore();
    assert.equal(f.startupSnapshots.length, 1);
  } finally { await f.close(); }
});

test('startup refresh combines fresh worker reports, restored intervals and coordinator sidebar publication', async () => {
  const f = await restored({ ...record(['one', 'two'], 'coordinator'), workerReportIntervals: { one: 15 } }, { dashboard: true });
  try {
    const deadline = Date.now() + 2000;
    while (f.workspace.coordinator.workers().some(agent => agent.coordinatorSending) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 5));
    const reports = f.rpc.calls.filter(call => call.method === 'turn/start' && call.params.threadId !== 'coordinator');
    assert.deepEqual(reports.map(call => call.params.threadId), ['one'], 'only enabled saved intervals receive a startup report');
    await f.workspace.coordinator.pump();
    assert.equal(f.rpc.calls.filter(call => call.method === 'turn/start' && call.params.threadId === 'coordinator').length, 1);
    const metadata = f.workspace.coordinator.list();
    assert.equal(metadata.find(row => row.id === 'one').reportIntervalMinutes, 15);
    assert.equal(metadata.find(row => row.id === 'two').reportIntervalMinutes, 0);
    assert.equal(metadata.find(row => row.id === 'two').startupDashboard.status, 'skipped');
    assert.equal(f.workspace.agent('two').observingOnly, true, 'Never stays a read-only restored view');
    const coordinator = f.workspace.agent('coordinator');
    await f.workspace.coordinator.call({ threadId: 'coordinator', turnId: coordinator.turnId, tool: 'ccng_publish_progress', arguments: { agentId: 'one', summary: 'Current release is published; deployment is being checked.', blocker: '', nextStep: 'Verify the running deployment.' } });
    assert.equal(f.workspace.snapshot().agents.find(agent => agent.id === 'one').progress.summary, 'Current release is published; deployment is being checked.');
  } finally { await f.close(); }
});

test('handover assignments save only selected worker metadata and keep legacy workspace shape', async () => {
  const f = await fixture();
  const assignment = { path: '/tmp/synthetic-handover/handoff.md', sourceId: 'original-chat' };
  const saved = { ...record(['receiver']), workerHandoverImports: { receiver: assignment } };
  try {
    await f.store.save({ ...saved, handoverText: 'synthetic-content-must-not-save', approvals: ['synthetic-approval'] });
    assert.deepEqual(await f.store.load(), saved);
    const content = await readFile(f.store.file, 'utf8');
    assert.equal(content.includes('synthetic-content-must-not-save'), false);
    assert.equal(content.includes('synthetic-approval'), false);
    assert.deepEqual(Object.keys(JSON.parse(content).workerHandoverImports.receiver).sort(), ['path', 'sourceId']);
    assert.equal((await stat(f.store.file)).mode & 0o777, 0o600);
    await f.store.save({ ...record(['receiver']), workerHandoverImports: {} });
    assert.deepEqual(await f.store.load(), record(['receiver']), 'empty optional metadata does not alter legacy files');
  } finally { await f.close(); }
});

test('handover assignments reject foreign workers, invalid paths and content-bearing records before writing', async () => {
  const f = await fixture();
  const assignment = { path: '/tmp/synthetic-handover/handoff.md', sourceId: 'original-chat' };
  try {
    await f.store.save(record(['receiver']));
    const before = await readFile(f.store.file, 'utf8');
    const invalid = [null, [], 'invalid', { absent: assignment }, { receiver: null }, { receiver: [] },
      { receiver: { ...assignment, sourceId: '../outside' } },
      { receiver: { ...assignment, sourceId: 'receiver' } },
      { receiver: { ...assignment, sourceId: 'RECEIVER' } },
      { receiver: { path: assignment.path } }, { receiver: { sourceId: assignment.sourceId } },
      { receiver: { ...assignment, contents: 'not-metadata' } },
      ...['relative/handoff.md', '/tmp/wrong.md', '/tmp/handoff.md\n', '/tmp/a\u0000/handoff.md', '/' + 'x'.repeat(1024) + '/handoff.md']
        .map(path => ({ receiver: { ...assignment, path } }))];
    for (const workerHandoverImports of invalid) {
      assert.throws(() => f.store.save({ ...record(['receiver']), workerHandoverImports }), /handover assignments/);
      assert.equal(await readFile(f.store.file, 'utf8'), before);
    }
  } finally { await f.close(); }
});

test('handover assignments are loaded before read-only restoration and retained for failed workers', async () => {
  const f = await fixture();
  const receiver = { path: '/tmp/synthetic-receiver/handoff.md', sourceId: 'original-chat' };
  const missing = { path: '/tmp/synthetic-missing/handoff.md', sourceId: 'another-original' };
  const saved = { ...record(['receiver', 'missing']), workerHandoverImports: { receiver, missing } };
  await f.store.save(saved);
  const rpc = new Rpc(f.dir); rpc.missing.add('missing');
  const workspace = new Workspace(rpc, { beads: null });
  const actualOpen = workspace.open.bind(workspace);
  workspace.open = async (...args) => {
    assert.deepEqual(workspace.handoverImports.get('receiver'), receiver);
    assert.deepEqual(workspace.handoverImports.get('missing'), missing);
    return actualOpen(...args);
  };
  const persistence = new WorkspacePersistence(workspace, f.store);
  try {
    await persistence.initialize(); await persistence.restore(); await persistence.flush();
    assert.deepEqual(await f.store.load(), saved);
    assert.deepEqual([...workspace.agents.keys()], ['receiver']);
    assert.deepEqual(persistence.failedIds, ['missing']);
    assert.ok(rpc.calls.every(call => ['thread/read', 'thread/turns/list'].includes(call.method)));
    workspace.close('receiver'); await persistence.flush();
    assert.deepEqual((await f.store.load()).workerHandoverImports, { missing });
    await workspace.open('receiver', { observeOnly: true }); await persistence.flush();
    assert.deepEqual((await f.store.load()).workerHandoverImports, { receiver, missing });
    assert.ok(rpc.calls.every(call => ['thread/read', 'thread/turns/list'].includes(call.method)), 'restoring defaults never imports or starts a model');
  } finally { await persistence.close(); await f.close(); }
});

test('invalid saved handover assignments remain untouched and prevent implicit replacement', async () => {
  const f = await fixture();
  const saved = { ...record(['receiver']), workerHandoverImports: { absent: { path: '/tmp/synthetic/handoff.md', sourceId: 'original-chat' } } };
  try {
    await f.store.save(record(['receiver']));
    const invalid = JSON.stringify(saved) + '\n'; await writeFile(f.store.file, invalid, { mode: 0o600 });
    await assert.rejects(f.store.load(), /handover assignments/);
    await assert.rejects(f.store.save(record(['receiver'])), /handover assignments/);
    assert.equal(await readFile(f.store.file, 'utf8'), invalid);
  } finally { await f.close(); }
});
