import test from 'node:test';
import assert from 'node:assert/strict';
import { chmod, lstat, mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { initializeWorkspace, layoutPaths, ensureProjectDirectory, workspaceEnvironment } from '../server/workspace-layout.mjs';

const run = promisify(execFile);
const cli = new URL('../server/workspace-layout.mjs', import.meta.url).pathname;
async function fixture(t) {
  const home = await mkdtemp(join(tmpdir(), 'ccng-managed-workspace-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  return { home, root: join(home, 'ccng-wd') };
}

test('application initializes private provider homes separately from shared projects and is idempotent', async t => {
  const f = await fixture(t), first = await initializeWorkspace(f.root);
  assert.equal(first.changed, true);
  assert.deepEqual(Object.keys(first).sort(), ['changed', 'claude', 'codex', 'gemini', 'mistral', 'projects', 'root']);
  for (const [name, path] of Object.entries(layoutPaths(f.root))) {
    assert.equal((await stat(path)).mode & 0o777, 0o700, name);
  }
  await writeFile(join(first.codex, 'preserved.txt'), 'existing profile content');
  await chmod(first.root, 0o750);
  const second = await initializeWorkspace(f.root);
  assert.equal(second.changed, false);
  assert.equal((await stat(f.root)).mode & 0o777, 0o750, 'existing permissions are not repaired or broadened');
  assert.equal(await readFile(join(first.codex, 'preserved.txt'), 'utf8'), 'existing profile content');
});

test('native provider homes change without replacing HOME or unrelated environment settings', () => {
  const env = { HOME: '/example/ordinary-home', OTHER_SETTING: 'preserved' };
  const result = workspaceEnvironment('/example/ordinary-home/ccng-wd', env);
  assert.equal(result.HOME, env.HOME); assert.equal(result.OTHER_SETTING, env.OTHER_SETTING);
  assert.equal(result.CODEX_HOME, '/example/ordinary-home/ccng-wd/codex');
  assert.equal(result.CLAUDE_CONFIG_DIR, '/example/ordinary-home/ccng-wd/claude');
  assert.equal(result.VIBE_HOME, '/example/ordinary-home/ccng-wd/mistral');
  assert.equal(result.GEMINI_CLI_HOME, '/example/ordinary-home/ccng-wd/gemini');
  assert.equal(result.BEADS_DIR, '/example/ordinary-home/ccng-wd/.beads');
  assert.deepEqual(env, { HOME: '/example/ordinary-home', OTHER_SETTING: 'preserved' });
});

test('explicit and configured Beads routing stay ahead of the managed default', () => {
  const root = '/example/ccng-wd', beadsDir = '/example/configured/.beads';
  assert.equal(workspaceEnvironment(root, {}, { beadsDir }).BEADS_DIR, beadsDir);
  assert.equal(workspaceEnvironment(root, { BEADS_DIR: '/example/explicit/.beads' }, { beadsDir }).BEADS_DIR, '/example/explicit/.beads');
  assert.throws(() => workspaceEnvironment(root, {}, { beadsDir: 'relative' }), /absolute/);
});

test('a freely named project is created once and can be shared without profile-state copying', async t => {
  const f = await fixture(t); await initializeWorkspace(f.root);
  const project = join(f.root, 'projects', 'website with spaces', 'source');
  assert.equal(await ensureProjectDirectory(f.root, project), project);
  await writeFile(join(project, 'shared.txt'), 'same working copy');
  assert.equal(await ensureProjectDirectory(f.root, project), project);
  assert.equal(await readFile(join(project, 'shared.txt'), 'utf8'), 'same working copy');
  assert.deepEqual(await readdir(join(f.root, 'codex')), []);
  assert.deepEqual(await readdir(join(f.root, 'claude')), []);
});

test('outside paths, provider homes, parent traversal and invalid input never create a project', async t => {
  const f = await fixture(t); await initializeWorkspace(f.root);
  const outside = join(f.home, 'outside');
  for (const path of [outside, join(f.root, 'codex'), join(f.root, 'claude', 'project'), join(f.root, 'projects') + '/../escape', 'relative', '', '/tmp/example\nproject']) {
    await assert.rejects(ensureProjectDirectory(f.root, path), error => error.status === 400);
  }
  await assert.rejects(lstat(outside), { code: 'ENOENT' });
  await assert.rejects(lstat(join(f.root, 'escape')), { code: 'ENOENT' });
});

test('symlink and dangling-link project components cannot redirect directory creation', async t => {
  const f = await fixture(t); await initializeWorkspace(f.root);
  const outside = join(f.home, 'outside'); await mkdir(outside);
  await symlink(outside, join(f.root, 'projects', 'linked'));
  await symlink(join(f.home, 'absent'), join(f.root, 'projects', 'dangling'));
  for (const name of ['linked', 'dangling']) await assert.rejects(ensureProjectDirectory(f.root, join(f.root, 'projects', name, 'new-child')), /symbolic link/);
  assert.deepEqual(await readdir(outside), []);
  await assert.rejects(lstat(join(f.home, 'absent')), { code: 'ENOENT' });
});

test('workspace roots, their ancestors and provider paths reject symlinks and existing files', async t => {
  const f = await fixture(t), outside = join(f.home, 'outside'); await mkdir(outside);
  await symlink(outside, f.root);
  await assert.rejects(initializeWorkspace(f.root), /symbolic link/);
  assert.deepEqual(await readdir(outside), []);
  await rm(f.root); await mkdir(f.root); await writeFile(join(f.root, 'claude'), 'keep this file');
  await assert.rejects(initializeWorkspace(f.root), /file or symbolic link/);
  assert.equal(await readFile(join(f.root, 'claude'), 'utf8'), 'keep this file');
  const alias = join(f.home, 'alias'); await symlink(outside, alias);
  await assert.rejects(initializeWorkspace(join(alias, 'child')), /symbolic link/);
  assert.deepEqual(await readdir(outside), []);
});

test('missing workspace parents are not recursively created outside the managed root', async t => {
  const f = await fixture(t), parent = join(f.home, 'missing');
  await assert.rejects(initializeWorkspace(join(parent, 'ccng-wd')), /parent directory must already exist/);
  await assert.rejects(lstat(parent), { code: 'ENOENT' });
  for (const root of ['relative', '/', '/tmp/../example', '/tmp/example\0other']) assert.throws(() => layoutPaths(root));
});

test('real filesystem permission denials fail without changing existing permissions', async t => {
  const f = await fixture(t); await initializeWorkspace(f.root);
  const parent = join(f.root, 'projects', 'restricted'); await mkdir(parent); await chmod(parent, 0);
  try {
    try { await readdir(parent); t.skip('Execution account can bypass the mode-000 fixture.'); return; }
    catch (error) { assert.ok(['EACCES', 'EPERM'].includes(error.code)); }
    await assert.rejects(ensureProjectDirectory(f.root, join(parent, 'child')), /cannot access/);
    assert.equal((await lstat(parent)).mode & 0o777, 0);
  } finally { await chmod(parent, 0o700); }
});

test('the application initializer runs unattended and reports changes without native or authentication setup', async t => {
  const f = await fixture(t), env = { ...process.env, HOME: f.home, PATH: '', CODEX_HOME: '/example/unrelated-profile' };
  const first = JSON.parse((await run(process.execPath, [cli, '--initialize', f.root], { env })).stdout);
  assert.equal(first.root, f.root); assert.equal(first.changed, true);
  const second = JSON.parse((await run(process.execPath, [cli, '--initialize', f.root], { env })).stdout);
  assert.equal(second.changed, false);
  assert.deepEqual((await readdir(f.home)).sort(), ['ccng-wd']);
  await assert.rejects(run(process.execPath, [cli], { env }), error => error.code === 1 && /Usage:/.test(error.stderr));
});
