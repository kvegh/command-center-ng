import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ClaudeSessions, addClaudeMessage } from '../server/claude.mjs';
import { Workspace } from '../server/workspace.mjs';

const sessionId = '11111111-2222-4333-8444-555555555555';
const workerId = 'claude-' + sessionId;
const row = index => ({ type: 'user', uuid: 'row-' + index, session_id: sessionId, message: { content: 'Native message ' + index } });
async function pendingRead(check) {
  for (let attempt = 0; attempt < 30; attempt++) {
    if (check()) return;
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.ok(check(), 'The expected native history read did not start.');
}

async function fixture(t, count = 1250) {
  let rows = Array.from({ length: count }, (_, index) => row(index)), version = 1;
  const calls = [];
  const sdk = {
    async listSessions() { return []; },
    async getSessionInfo() { return { sessionId, cwd: '/example/project', lastModified: version, fileSize: version }; },
    async getSessionMessages(id, options) { calls.push({ id, options }); return rows; },
    query() { assert.fail('Reading history must not start a native query.'); }
  };
  const runtime = new ClaudeSessions({ loadSdk: async () => sdk, executable: async () => '/example/claude', activeSessions: async () => [] });
  await runtime.initialize();
  t.after(() => { runtime.runs.clear(); return runtime.shutdown(); });
  const agent = await runtime.open(workerId);
  return { runtime, sdk, agent, calls, rows: () => rows, replace(next) { rows = next; version++; } };
}

test('Claude workspace history loads every older page once and preserves the native boundary when new rows arrive', async t => {
  const f = await fixture(t), rpc = new EventEmitter(); rpc.ready = false;
  const workspace = new Workspace(rpc, { beads: null, claude: f.runtime }); workspace.agents.set(workerId, f.agent);
  assert.equal(f.agent.messages.length, 600); assert.equal(f.agent.olderCursor, 'row-650');
  assert.equal(f.agent.messages[0].text, 'Native message 650');
  f.replace([...f.rows(), ...Array.from({ length: 10 }, (_, index) => row(1250 + index))]);
  await workspace.history(workerId, f.agent.olderCursor);
  assert.equal(f.agent.messages.length, 1200); assert.equal(f.agent.olderCursor, 'row-50');
  assert.equal(f.agent.messages[0].text, 'Native message 50');
  await f.runtime.refresh(f.agent);
  assert.equal(f.agent.messages.length, 1210); assert.equal(f.agent.olderCursor, 'row-50');
  await workspace.history(workerId, f.agent.olderCursor);
  assert.equal(f.agent.messages.length, 1260); assert.equal(f.agent.olderCursor, null);
  assert.deepEqual(f.agent.messages.map(message => message.nativeMessageId), Array.from({ length: 1260 }, (_, index) => 'row-' + index));
  assert.ok(f.calls.every(call => call.id === sessionId && call.options.dir === '/example/project'));
});

test('live Claude updates retain loaded history and initial native messages cannot lose their first text block', async t => {
  const f = await fixture(t, 1);
  f.replace([{ ...row(0), message: { content: Array.from({ length: 605 }, (_, index) => ({ type: 'text', text: 'Block ' + index })) } }]);
  await f.runtime.refresh(f.agent);
  assert.equal(f.agent.messages.length, 605); assert.equal(f.agent.messages[0].text, 'Block 0');
  const loaded = f.agent.messages;
  for (let index = 1; index <= 610; index++) addClaudeMessage(f.agent, row(index), 'live-turn', {}, { live: true });
  assert.equal(f.agent.messages.length, 1215); assert.equal(f.agent.messages[0], loaded[0]);
  assert.notEqual(f.agent.messages, loaded); assert.equal(f.agent.olderCursor, null);
});

test('invalid, reused and unavailable native history cursors fail visibly without changing the retained history', async t => {
  const f = await fixture(t), original = f.agent.messages, cursor = f.agent.olderCursor;
  for (const invalid of ['', 'foreign-boundary', 123, null]) {
    await assert.rejects(f.runtime.refresh(f.agent, { cursor: invalid }), error => error.status === 409);
    assert.equal(f.agent.messages, original); assert.equal(f.agent.olderCursor, cursor);
  }
  f.replace(f.rows().filter(message => message.uuid !== cursor));
  await assert.rejects(f.runtime.refresh(f.agent, { cursor }), /boundary is unavailable/);
  assert.equal(f.agent.messages, original); assert.equal(f.agent.olderCursor, cursor);
  f.replace([...f.rows().slice(0, 650), row(650), ...f.rows().slice(650)]);
  await f.runtime.refresh(f.agent, { cursor });
  const current = f.agent.messages;
  await assert.rejects(f.runtime.refresh(f.agent, { cursor }), /no longer current/);
  assert.equal(f.agent.messages, current); assert.equal(f.agent.olderCursor, 'row-50');
});

test('a pending current-history refresh cannot replace an older page that finishes first', async t => {
  const f = await fixture(t); f.replace([...f.rows(), row(1250)]);
  let finish;
  const read = f.sdk.getSessionMessages;
  f.sdk.getSessionMessages = () => new Promise(resolve => { finish = resolve; });
  const refresh = f.runtime.refresh(f.agent);
  await pendingRead(() => !!finish);
  f.sdk.getSessionMessages = read;
  await f.runtime.refresh(f.agent, { cursor: f.agent.olderCursor });
  const retained = f.agent.messages, boundary = f.agent.olderCursor;
  finish(f.rows()); await refresh;
  assert.equal(f.agent.messages, retained); assert.equal(f.agent.olderCursor, boundary);
  assert.equal(f.agent.messages[0].text, 'Native message 50');
});

test('an older page superseded by live work fails without erasing live rows or answering requests', async t => {
  const f = await fixture(t), cursor = f.agent.olderCursor;
  let finish;
  f.sdk.getSessionMessages = () => new Promise(resolve => { finish = resolve; });
  const pending = f.runtime.refresh(f.agent, { cursor });
  await pendingRead(() => !!finish);
  const question = { id: 'existing-native-request' }; f.agent.questions.push(question);
  addClaudeMessage(f.agent, row('live'), 'current-turn', {}, { live: true });
  const retained = f.agent.messages;
  finish(f.rows());
  await assert.rejects(pending, /changed while this page was loading/);
  assert.equal(f.agent.messages, retained); assert.equal(f.agent.messages.at(-1).text, 'Native message live');
  assert.equal(f.agent.questions[0], question); assert.equal(f.agent.olderCursor, cursor);
});

test('older-page reads in a managed Claude process preserve live tool results and current runtime settings', async t => {
  const f = await fixture(t);
  f.runtime.runs.set(workerId, {});
  f.agent.permissionMode = 'auto'; f.agent.model = 'current-model'; f.agent.currentTurnModel = 'current-model';
  f.agent.turnId = 'current-turn'; f.agent.thread.status = { type: 'active' };
  f.agent.activity = { text: 'Current native activity', state: 'inProgress' };
  const questions = [{ id: 'pending-request' }]; f.agent.questions = questions;
  f.replace(f.rows().map((message, index) => index === 600 ? { ...message, type: 'assistant', message: { model: 'older-model', content: [{ type: 'tool_use', id: 'same-tool', name: 'Bash', input: { command: 'example' } }] } } : message));
  addClaudeMessage(f.agent, { type: 'user', uuid: 'current-result', session_id: sessionId, message: { content: [{ type: 'tool_result', tool_use_id: 'same-tool', content: 'Actual completed result' }] } }, 'current-turn', {}, { live: true });
  const result = f.agent.messages.at(-1), activity = f.agent.activity;
  await f.runtime.refresh(f.agent, { cursor: f.agent.olderCursor });
  assert.equal(f.agent.messages.find(message => message.id === 'tool:same-tool'), result);
  assert.equal(result.state, 'completed'); assert.match(result.text, /Actual completed result/);
  assert.equal(f.agent.permissionMode, 'auto'); assert.equal(f.agent.model, 'current-model'); assert.equal(f.agent.currentTurnModel, 'current-model');
  assert.equal(f.agent.turnId, 'current-turn'); assert.equal(f.agent.thread.status.type, 'active');
  assert.equal(f.agent.questions, questions); assert.equal(f.agent.activity, activity);
});

test('native refresh retains already displayed records omitted by a later native projection', async t => {
  const f = await fixture(t, 5), retained = f.agent.messages[2];
  f.replace([...f.rows().filter(message => message.uuid !== 'row-2'), row(5)]);
  await f.runtime.refresh(f.agent);
  assert.deepEqual(f.agent.messages.map(message => message.nativeMessageId), ['row-0', 'row-1', 'row-2', 'row-3', 'row-4', 'row-5']);
  assert.equal(f.agent.messages[2], retained);
});

test('the installed official SDK pages a synthetic native transcript without modifying it or starting Claude', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'ccng-claude-paging-')), cwd = join(directory, 'project'), config = join(directory, 'config');
  const previous = process.env.CLAUDE_CONFIG_DIR; process.env.CLAUDE_CONFIG_DIR = config;
  let runtime;
  t.after(async () => { if (previous === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = previous; await runtime?.shutdown(); await rm(directory, { recursive: true, force: true }); });
  await mkdir(cwd); const folder = join(config, 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-')); await mkdir(folder, { recursive: true });
  const ids = Array.from({ length: 605 }, (_, index) => 'aaaaaaaa-bbbb-4ccc-8ddd-' + index.toString(16).padStart(12, '0'));
  const rows = ids.map((uuid, index) => ({ type: 'user', uuid, parentUuid: index ? ids[index - 1] : null, sessionId, cwd,
    isSidechain: false, timestamp: '2026-12-07T10:00:00.000Z', message: { role: 'user', content: 'Synthetic message ' + index } }));
  const file = join(folder, sessionId + '.jsonl'), original = rows.map(row => JSON.stringify(row)).join('\n') + '\n'; await writeFile(file, original);
  const sdk = await import('@anthropic-ai/claude-agent-sdk');
  runtime = new ClaudeSessions({ loadSdk: async () => ({ ...sdk, query() { assert.fail('No native query is authorized by reading history.'); } }), executable: async () => '/example/claude', activeSessions: async () => [] });
  await runtime.initialize(); const agent = await runtime.open(workerId);
  assert.equal(agent.messages.length, 600); assert.equal(agent.olderCursor, ids[5]);
  await runtime.refresh(agent, { cursor: agent.olderCursor });
  assert.equal(agent.messages.length, 605); assert.equal(agent.messages[0].text, 'Synthetic message 0'); assert.equal(agent.olderCursor, null);
  assert.equal(await readFile(file, 'utf8'), original); assert.deepEqual(agent.questions, []); assert.equal(runtime.runs.size, 0);
});
