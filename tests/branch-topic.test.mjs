import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { Workspace } from '../server/workspace.mjs';
import { ClaudeSessions } from '../server/claude.mjs';
import { Coordinator } from '../server/coordinator.mjs';
import { branchTopic, branchTopicPrompt, branchWaitingForUser, isBranchTopicInitialization, waitForBranchDirection } from '../server/branch-topic.mjs';
import { isBranchControlMessage } from '../server/branch-summary.mjs';

const nativeId = '11111111-2222-4333-8444-555555555555';
const replyId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const nativeMessage = (type, uuid, text) => ({ type, uuid, session_id: nativeId, message: { content: [{ type: 'text', text }], ...(type === 'assistant' ? { stop_reason: 'end_turn' } : {}) } });
const nativeHistory = [nativeMessage('user', randomUUID(), 'Discuss login and layout.'), nativeMessage('assistant', replyId, 'Login is one topic. Layout is another.'), nativeMessage('user', randomUUID(), 'LATER PRIVATE TOPIC')];

class Events {
  waiting = null;
  next() { return new Promise(resolve => { this.waiting = resolve; }); }
  close() { this.waiting?.({ done: true }); }
  [Symbol.asyncIterator]() { return this; }
}

async function fixture(t, provider = 'codex') {
  const calls = [], forks = [], queries = [], controls = [], renames = [];
  const rpc = new EventEmitter(); rpc.ready = true;
  const threads = new Map();
  rpc.call = async (method, params) => {
    calls.push({ method, params });
    if (method === 'thread/fork') {
      const thread = { id: 'child-' + forks.length, name: 'Branch', cwd: '/example/project', status: { type: 'idle' }, forkedFromId: params.threadId };
      threads.set(thread.id, thread); forks.push(params); return { thread };
    }
    if (method === 'thread/name/set') { threads.get(params.threadId).name = params.name; return {}; }
    if (['thread/read', 'thread/resume'].includes(method)) return { thread: threads.get(params.threadId) };
    if (method === 'thread/turns/list') return { data: [], nextCursor: null };
    if (method === 'turn/start') return { turn: { id: 'setup-turn' } };
    throw new Error('Unexpected native call ' + method);
  };
  const sessions = new Map([[nativeId, { info: { sessionId: nativeId, cwd: '/example/project', summary: 'Parent topic' }, messages: nativeHistory }]]);
  const sdk = {
    listSessions: async () => [], getSessionInfo: async id => sessions.get(id)?.info,
    getSessionMessages: async id => structuredClone(sessions.get(id)?.messages || []),
    forkSession: async (id, options) => {
      forks.push({ id, options }); const sessionId = randomUUID();
      const source = sessions.get(id), end = options.upToMessageId ? source.messages.findIndex(row => row.uuid === options.upToMessageId) + 1 : source.messages.length;
      sessions.set(sessionId, { info: { ...source.info, sessionId, customTitle: options.title }, messages: source.messages.slice(0, end).map(row => ({ ...structuredClone(row), uuid: randomUUID(), session_id: sessionId })) });
      return { sessionId };
    },
    renameSession: async (...args) => { renames.push(args); },
    query: params => { const query = new Events(); query.params = params; query.interrupt = async () => controls.push('interrupt'); queries.push(query); return query; }
  };
  const claude = new ClaudeSessions({ loadSdk: async () => sdk, executable: async () => '/example/claude', activeSessions: async () => [] });
  await claude.initialize(); t.after(() => claude.shutdown());
  const workspace = new Workspace(rpc, { claude, beads: null });
  workspace.instructionContext = async () => ({});
  const source = provider === 'claude' ? await workspace.open('claude-' + nativeId) : {
    id: 'parent', name: 'Parent topic', goal: 'Parent goal', cwd: '/example/project', canSend: true,
    messages: [{ id: 'u1', turnId: 'original', type: 'user', text: 'Discuss login and layout.' },
      { id: 'a1', turnId: 'selected', type: 'assistant', text: 'Login is one topic. Layout is another.', state: 'completed', branchable: true },
      { id: 'u2', turnId: 'later', type: 'user', text: 'LATER PRIVATE TOPIC' }],
    tasks: [], workers: [], questions: [], thread: { id: 'parent', status: { type: 'active' } }, turnId: 'parent-live'
  };
  workspace.agents.set(source.id, source);
  source.questions = [{ id: 'parent-pending' }];
  const cutoff = source.messages.find(row => row.type === 'assistant').turnId;
  return { workspace, source, cutoff, calls, forks, queries, controls, renames, claude };
}

for (const provider of ['codex', 'claude']) test(`${provider}: focused branch preserves cutoff/parent and sends only child acknowledgment instructions`, async t => {
  const f = await fixture(t, provider), before = structuredClone(f.source);
  const childId = await f.workspace.fork(f.source.id, f.cutoff, 'Login issue'), child = f.workspace.agent(childId);
  assert.equal(child.name, 'Branch Login issue'); assert.equal(child.goal, 'Login issue'); assert.equal(child.freshBranch, false);
  assert.equal(child.parentId, f.source.id); assert.equal(branchWaitingForUser(child), true);
  assert.deepEqual(f.source, before); assert.deepEqual(f.controls, []); assert.deepEqual(f.renames, []);
  let prompt;
  if (provider === 'codex') {
    assert.deepEqual(f.forks[0], { threadId: 'parent', lastTurnId: f.cutoff, excludeTurns: true, deferGoalContinuation: true, approvalsReviewer: 'auto_review' });
    const starts = f.calls.filter(call => call.method === 'turn/start'); assert.equal(starts.length, 1);
    assert.equal(starts[0].params.threadId, childId); prompt = starts[0].params.input[0].text;
    assert.equal(f.calls.filter(call => call.method === 'thread/name/set').length, 1);
  } else {
    assert.equal(f.forks[0].options.title, 'Branch Login issue'); assert.equal(f.forks[0].options.upToMessageId, replyId);
    assert.equal(f.queries.length, 1); const query = f.queries[0];
    assert.equal(query.params.options.resume, child.nativeSessionId); assert.equal(query.params.options.permissionMode, 'auto');
    for (const key of ['allowedTools', 'allowDangerouslySkipPermissions', 'settings']) assert.equal(Object.hasOwn(query.params.options, key), false);
    prompt = (await query.params.prompt.next()).value.message.content;
    assert.deepEqual(f.calls, []);
  }
  assert.match(prompt, /Historical reference context/); assert.doesNotMatch(prompt, /LATER PRIVATE TOPIC/);
  assert.match(prompt, /no[t]? investigate|do not investigate/); assert.match(prompt, /Wait for a later explicit user direction/);
  assert.ok(prompt.endsWith('This is a branch chat for Login issue'));
  assert.equal(isBranchTopicInitialization(prompt), true); assert.equal(isBranchControlMessage(prompt), true);
});

test('topic validation and cutoff checks reject before creating a native branch', async t => {
  const f = await fixture(t);
  for (const topic of ['', ' ', null, {}, ['Login'], 'x'.repeat(61), 'Login\nRun', 'Login\tRun', '\u202eLogin', '\u200bLogin']) {
    await assert.rejects(f.workspace.fork(f.source.id, f.cutoff, topic), /single-line branch topic/);
  }
  await assert.rejects(f.workspace.fork(f.source.id, undefined, 'Login'), /completed reply/);
  await assert.rejects(f.workspace.fork(f.source.id, 'missing', 'Login'), /completed reply/);
  assert.deepEqual(f.forks, []); assert.equal(branchTopic(' Login '), 'Login');
});

test('ordinary Branch chat still forks without a setup turn or a selected cutoff', async t => {
  const f = await fixture(t);
  const child = f.workspace.agent(await f.workspace.fork(f.source.id));
  assert.deepEqual(f.forks[0], { threadId: f.source.id, excludeTurns: true, deferGoalContinuation: true, approvalsReviewer: 'auto_review' });
  assert.equal(f.calls.some(call => call.method === 'turn/start'), false);
  assert.equal(child.name, 'Branch · Parent goal'); assert.equal(child.freshBranch, true);
});

test('an unconfirmed setup keeps its one created child and does not resend or create another branch', async t => {
  const f = await fixture(t); let sends = 0;
  f.workspace.send = async () => { sends++; throw new Error('Native acknowledgment lost'); };
  const childId = await f.workspace.fork(f.source.id, f.cutoff, 'Login'), child = f.workspace.agent(childId);
  assert.equal(f.forks.length, 1); assert.equal(sends, 1); assert.equal(child.name, 'Branch Login');
  assert.match(child.branchInitializationError, /Do not create the branch again/);
  assert.equal(branchWaitingForUser(child), true);
});

test('waiting survives native-history restoration and excludes automatic inputs until a direct follow-up', () => {
  const source = { name: 'Parent', cwd: '/example', messages: [{ type: 'assistant', text: 'Reference', turnId: 'cutoff', branchable: true, state: 'completed' }] };
  const prompt = branchTopicPrompt(source, 'cutoff', 'Login');
  const agent = { messages: [{ type: 'user', text: prompt }, { type: 'assistant', text: 'This is a branch chat for Login' }, { type: 'user', text: 'A report only', internalReport: true }] };
  assert.equal(branchWaitingForUser(agent), true);
  agent.messages.push({ type: 'user', text: 'Now investigate the login issue.' });
  assert.equal(branchWaitingForUser(agent), false);
});

test('waiting blocks task pings/scheduled reports, permits Report now without unlocking and unlocks accepted ordinary input', async t => {
  const f = await fixture(t), child = f.workspace.agent(await f.workspace.fork(f.source.id, f.cutoff, 'Login'));
  child.thread.status = { type: 'idle' }; child.turnId = null; child.finishedTurn = { id: 'setup-turn', status: 'completed' };
  assert.equal(Coordinator.prototype.taskPingAllowed(child), false);
  const baseline = f.calls.filter(call => call.method === 'turn/start').length;
  for (const flags of [{ taskPing: true }, { report: true }, { reportSetting: true }, { coordinatorEvent: true }]) {
    await assert.rejects(f.workspace.send(child.id, 'Automatic work', flags), { code: 'branch_topic_waiting_for_user' });
  }
  assert.equal(f.calls.filter(call => call.method === 'turn/start').length, baseline);
  await f.workspace.send(child.id, 'Explicit report only', { report: true, manualReport: true });
  assert.equal(branchWaitingForUser(child), true);
  child.thread.status = { type: 'idle' }; child.turnId = null;
  await f.workspace.send(child.id, 'Now investigate Login.');
  assert.equal(branchWaitingForUser(child), false); assert.equal(child.name, 'Branch Login');
  assert.equal(Coordinator.prototype.taskPingAllowed(child), true);
});


test('new native direction supersedes the transient wait after the setup input is observed', () => {
  const source = { name: 'Parent', cwd: '/example', messages: [{ type: 'assistant', text: 'Reference', turnId: 'cutoff', branchable: true, state: 'completed' }] };
  const prompt = branchTopicPrompt(source, 'cutoff', 'Login');
  const agent = { messages: [{ type: 'user', text: prompt }, { type: 'user', text: 'An explicit direction from the native client.' }] };
  waitForBranchDirection(agent, prompt);
  assert.equal(branchWaitingForUser(agent), false);
});

test('the complete handover remains bounded even with oversized escaped native metadata', () => {
  const source = { name: '\u0000'.repeat(10000), goal: '\u0000'.repeat(10000), cwd: '/' + '\u0000'.repeat(10000), messages: Array.from({ length: 5 }, (_, i) => ({ type: 'assistant', text: '\u0000'.repeat(10000), turnId: 'cutoff', state: 'completed', branchable: i === 4 })) };
  assert.ok(branchTopicPrompt(source, 'cutoff', 'Login').length < 32000);
});

test('a post-fork title failure preserves the created child and warns without claiming a confirmed title', async t => {
  const f = await fixture(t), call = f.workspace.rpc.call;
  f.workspace.rpc.call = async (method, params) => { if (method === 'thread/name/set') throw new Error('Name write unconfirmed'); return call(method, params); };
  const child = f.workspace.agent(await f.workspace.fork(f.source.id, f.cutoff, 'Login'));
  assert.equal(f.forks.length, 1); assert.equal(child.name, 'Branch');
  assert.match(child.branchInitializationError, /native title was not confirmed/);
});

test('a post-fork view failure identifies the existing child and forbids duplicate creation', async t => {
  const f = await fixture(t); f.workspace.open = async () => { throw new Error('View unavailable'); };
  await assert.rejects(f.workspace.fork(f.source.id, f.cutoff, 'Login'), /Branch child-0 was created.*Add agent; do not create the branch again/);
  assert.equal(f.forks.length, 1); assert.equal(f.workspace.creating, 0);
});

test('Coordinator report requests stay held while an explicit Report now request can be delivered', async t => {
  const f = await fixture(t), child = f.workspace.agent(await f.workspace.fork(f.source.id, f.cutoff, 'Login'));
  child.thread.status = { type: 'idle' }; child.turnId = null; child.finishedTurn = { id: 'setup-turn', status: 'completed' };
  const coordinator = new Coordinator(f.workspace, { approvalReviewers: false, progressUpdater: false }); t.after(() => coordinator.stop());
  const sends = []; f.workspace.send = async (id, text, options) => { sends.push({ id, text, options }); return { turnId: 'report-turn' }; };
  coordinator.queue(child, 'Coordinator-requested report', 'report');
  await coordinator.flush(child.id);
  assert.equal(sends.length, 0); assert.equal(coordinator.deliveries.get(child.id)[0].userRequestedReport, undefined);
  coordinator.reportPending.add(child.id);
  coordinator.requestUserReport(child.id);
  assert.equal(coordinator.deliveries.get(child.id)[0].userRequestedReport, true, 'manual request retains provenance when coalesced');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sends.length, 1); assert.equal(sends[0].options.manualReport, true); assert.equal(branchWaitingForUser(child), true);
});


test('a branch of a focused branch stays waiting until its own initialization appears', () => {
  const source = { name: 'Parent', cwd: '/example', messages: [{ type: 'assistant', text: 'Reference', turnId: 'cutoff', branchable: true, state: 'completed' }] };
  const oldPrompt = branchTopicPrompt(source, 'cutoff', 'Old topic'), ownPrompt = branchTopicPrompt(source, 'cutoff', 'New topic');
  const agent = { messages: [{ type: 'user', text: oldPrompt }, { type: 'user', text: 'Continue the parent topic.' }] };
  waitForBranchDirection(agent, ownPrompt); assert.equal(branchWaitingForUser(agent), true);
  assert.equal(Object.keys(agent).includes('branchWaitingForUser'), false, 'do not broadcast setup text twice');
  agent.messages.push({ type: 'user', text: ownPrompt }); assert.equal(branchWaitingForUser(agent), true);
  agent.messages.push({ type: 'user', text: 'Now address the new topic.' }); assert.equal(branchWaitingForUser(agent), false);
});


for (const provider of ['codex', 'claude']) test(`${provider}: cold restoration after missing setup conservatively waits on copied parent history`, () => {
  const agent = { provider, parentId: 'parent', name: 'Branch Login', thread: { status: { type: 'idle' } }, messages: [
    { type: 'user', text: 'Continue the parent project.', timestamp: '2026-01-01T10:00:00Z', timestampSource: 'native' },
    { type: 'assistant', text: 'The parent work is ready.', state: 'completed' }
  ] };
  assert.equal(branchWaitingForUser(agent), true);
  assert.equal(branchWaitingForUser({ ...agent, messages: [] }), true);
  assert.equal(branchWaitingForUser({ ...agent, name: 'Branch · Parent' }), false, 'classic branches keep their existing behavior');
});

test('cold branch-of-branch restoration distinguishes its own source from the inherited setup', () => {
  const grandparent = { id: 'grandparent', name: 'Original', cwd: '/example', messages: [{ type: 'assistant', text: 'Reference', turnId: 'cutoff', branchable: true, state: 'completed' }] };
  const parent = { ...grandparent, id: 'parent', name: 'Branch Earlier' };
  const inherited = branchTopicPrompt(grandparent, 'cutoff', 'Earlier'), own = branchTopicPrompt(parent, 'cutoff', 'Login');
  const child = { parentId: parent.id, name: 'Branch Login', messages: [{ type: 'user', text: inherited }, { type: 'user', text: 'Continue the parent.' }] };
  assert.equal(branchWaitingForUser(child), true, 'copied parent continuation is not child direction');
  child.messages.push({ type: 'user', text: own }); assert.equal(branchWaitingForUser(child), true);
  child.messages.push({ type: 'user', text: 'Now analyze Login.' }); assert.equal(branchWaitingForUser(child), false, 'native direction after the exact own setup is sufficient');
  assert.equal(branchWaitingForUser({ ...child, messages: child.messages.slice(-1) }), true, 'unknown lineage after setup leaves loaded history is conservative');
  Object.defineProperty(child, 'branchWaitingForUser', { value: false }); assert.equal(branchWaitingForUser(child), false, 'an accepted ordinary CCNG follow-up unlocks without requiring the old page');
});
