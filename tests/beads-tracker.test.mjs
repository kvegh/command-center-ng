import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, symlink, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BeadsTasks } from '../server/beads.mjs';

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'ccng-beads-tracker-'));
  const tracker = join(directory, 'shared-tracker');
  const otherTracker = join(directory, 'other-tracker');
  const sourceOrigin = join(directory, 'source-redirect');
  const targetOrigin = join(directory, 'target-redirect');
  await Promise.all([tracker, otherTracker, sourceOrigin, targetOrigin].map(path => mkdir(path)));
  const previous = process.env.BEADS_DIR;
  delete process.env.BEADS_DIR;
  t.after(async () => {
    if (previous === undefined) delete process.env.BEADS_DIR;
    else process.env.BEADS_DIR = previous;
    await rm(directory, { recursive: true, force: true });
  });
  const identity = { path: tracker, database_path: join(tracker, 'dolt') };
  const responses = new Map([['/source-project', identity], ['/receiving-project', identity]]);
  const calls = [];
  const beads = new BeadsTasks({ run: async (binary, args, options) => {
    calls.push({ binary, args, ...options });
    const response = responses.get(options.cwd);
    if (response instanceof Error) throw response;
    return { stdout: typeof response === 'string' ? response : JSON.stringify(response) };
  } });
  return { directory, tracker, otherTracker, sourceOrigin, targetOrigin, identity, responses, calls, beads,
    same: () => beads.sameTracker('/source-project', '/receiving-project') };
}

test('different working directories can select the same tracker without a local Dolt data directory', async t => {
  const f = await fixture(t);
  await assert.rejects(stat(f.identity.database_path), { code: 'ENOENT' });
  assert.equal(await f.same(), true);
  assert.deepEqual(f.calls.map(call => call.cwd), ['/source-project', '/receiving-project']);
  assert(f.calls.every(call => call.binary === 'bd'));
  assert(f.calls.every(call => JSON.stringify(call.args) === JSON.stringify(['--sandbox', '--readonly', 'where', '--json'])));
});

test('canonical tracker and redirect-origin aliases identify the same selected tracker', async t => {
  const f = await fixture(t), alias = join(f.directory, 'tracker-alias'), originAlias = join(f.directory, 'origin-alias');
  await symlink(f.tracker, alias, 'dir');
  await symlink(f.sourceOrigin, originAlias, 'dir');
  f.responses.set('/source-project', { ...f.identity, redirected_from: f.sourceOrigin });
  f.responses.set('/receiving-project', { ...f.identity, path: alias, redirected_from: originAlias });
  assert.equal(await f.same(), true);
});

test('different native tracker locations do not become equal through a shared database path', async t => {
  const f = await fixture(t);
  f.responses.set('/receiving-project', { ...f.identity, path: f.otherTracker });
  assert.equal(await f.same(), false);
});

test('different native database paths remain distinct even beneath the same tracker selection', async t => {
  const f = await fixture(t);
  f.responses.set('/receiving-project', { ...f.identity, database_path: join(f.tracker, 'another-database') });
  assert.equal(await f.same(), false);
});

for (const [name, response] of [
  ['malformed JSON', '{'],
  ['null JSON', null],
  ['array JSON', []],
  ['missing database path', { path: '/synthetic/tracker' }],
  ['relative tracker path', { path: 'relative/tracker', database_path: '/synthetic/database' }],
  ['relative database path', { path: '/synthetic/tracker', database_path: 'relative/database' }],
  ['relative redirect origin', { path: '/synthetic/tracker', database_path: '/synthetic/database', redirected_from: 'relative/origin' }],
]) test(`unverifiable tracker identity fails closed: ${name}`, async t => {
  const f = await fixture(t);
  f.responses.set('/receiving-project', response);
  await assert.rejects(f.same(), error => error.status === 503 && /tracker identity/.test(error.message));
  assert(f.calls.every(call => call.args.includes('--readonly')));
});

test('failed native identity reads remain failures rather than assuming a shared tracker', async t => {
  const f = await fixture(t);
  f.responses.set('/receiving-project', new Error('Synthetic native identity failure.'));
  await assert.rejects(f.same(), error => error.status === 503 && /could not be verified/.test(error.message));
});

test('different redirect origins are ambiguous even when resolved paths match', async t => {
  const f = await fixture(t);
  f.responses.set('/source-project', { ...f.identity, redirected_from: f.sourceOrigin });
  f.responses.set('/receiving-project', { ...f.identity, redirected_from: f.targetOrigin });
  assert.equal(await f.same(), false);
});

test('one redirected origin cannot be equated with direct selection without a shared override', async t => {
  const f = await fixture(t);
  f.responses.set('/receiving-project', { ...f.identity, redirected_from: f.targetOrigin });
  assert.equal(await f.same(), false);
});

test('a common redirect origin selects the same tracker without an environment override', async t => {
  const f = await fixture(t);
  for (const cwd of f.responses.keys()) f.responses.set(cwd, { ...f.identity, redirected_from: f.sourceOrigin });
  assert.equal(await f.same(), true);
});

test('the existing absolute shared BEADS_DIR resolves incidental per-project redirect origins', async t => {
  const f = await fixture(t), alias = join(f.directory, 'shared-environment-alias');
  await symlink(f.tracker, alias, 'dir');
  process.env.BEADS_DIR = alias;
  f.responses.set('/source-project', { ...f.identity, redirected_from: f.sourceOrigin });
  f.responses.set('/receiving-project', { ...f.identity, redirected_from: f.targetOrigin });
  assert.equal(await f.same(), true);
  assert(f.calls.every(call => call.env.BEADS_DIR === alias));
});

test('a different or relative BEADS_DIR cannot override ambiguous tracker identity', async t => {
  const f = await fixture(t);
  f.responses.set('/source-project', { ...f.identity, redirected_from: f.sourceOrigin });
  f.responses.set('/receiving-project', { ...f.identity, redirected_from: f.targetOrigin });
  process.env.BEADS_DIR = f.otherTracker;
  assert.equal(await f.same(), false);
  process.env.BEADS_DIR = 'relative/tracker';
  assert.equal(await f.same(), false);
});
