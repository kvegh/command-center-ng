import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { displayedMessages, isDisplayedMessage, isVisibleMessage } from '../server/message-visibility.mjs';
import { Workspace } from '../server/workspace.mjs';

const clientId = 'ccng-task-ping-12345678-1234-1234-1234-123456789abc';
const ping = (turnId = 'check', patch = {}) => ({ id: 'input-' + turnId, turnId, type: 'user', nativeType: 'userMessage', internalTaskPing: true, nativeTurnStatus: 'completed', state: 'completed', text: 'Synthetic status check.', ...patch });
const action = (turnId = 'check', patch = {}) => ({ id: 'tool-' + turnId, turnId, type: 'activity', nativeType: 'commandExecution', nativeToolOutcome: 'succeeded', nativeTurnStatus: 'completed', state: 'completed', text: 'Synthetic action details.', ...patch });
const ordinary = rows => rows.filter(row => isDisplayedMessage(row));

function fixture() {
  const rpc = new EventEmitter(); rpc.ready = true;
  rpc.call = async method => { assert.equal(method, 'thread/turns/list'); return { data: [], nextCursor: null }; };
  const workspace = new Workspace(rpc, { beads: null });
  const agent = { id: 'worker', name: 'Example', role: 'worker', cwd: '/example', canSend: true, messages: [], questions: [], tasks: [], workers: [], turnId: null, thread: { id: 'worker', status: { type: 'idle' } } };
  workspace.agents.set(agent.id, agent); workspace.watched.add(agent.id);
  workspace.refreshTasks = async () => {};
  const emit = (method, params) => workspace.notification({ method, params: { threadId: agent.id, ...params } });
  const input = { id: 'input', type: 'userMessage', clientId, content: [{ type: 'text', text: 'Synthetic status check.', text_elements: [] }] };
  const tool = { id: 'tool', type: 'commandExecution', command: 'Synthetic action details.', status: 'completed', exitCode: 0 };
  const put = (item, turnId = 'turn', options) => workspace.addItem(agent, item, turnId, false, options);
  const page = (status, id = 'turn') => ({ data: [{ id, status, items: [input, tool] }], nextCursor: null });
  return { workspace, agent, rpc, emit, input, tool, put, page };
}

test('616 verified successful check turns leave no activity or placeholder while native records remain untouched', () => {
  const records = Array.from({ length: 616 }, (_, index) => [ping('check-' + index), action('check-' + index)]).flat();
  const before = structuredClone(records);
  assert.deepEqual(displayedMessages(records), []);
  assert.deepEqual(records, before); assert.equal(records.length, 1232);
  assert.equal(isVisibleMessage(records[1]), true, 'the single-message predicate does not guess turn context');
  assert.equal(isDisplayedMessage(records[1]), true);
});

test('all records require exact successful native turn status before a check can be silent', () => {
  for (const nativeTurnStatus of [undefined, null, '', 'inProgress', 'failed', 'interrupted', 'unknown', 'COMPLETED', true]) {
    for (const index of [0, 1]) {
      const records = [ping(), action()]; records[index] = { ...records[index], nativeTurnStatus };
      assert.deepEqual(displayedMessages(records), ordinary(records), String(nativeTurnStatus));
    }
  }
  for (const state of ['running', 'inProgress', 'failed', 'error', 'declined', 'stopped', 'interrupted', 'cancelled', 'unknown', undefined]) {
    const records = [ping(), action(), action('check', { id: 'other', state })];
    assert.deepEqual(displayedMessages(records), ordinary(records), String(state));
  }
  for (const state of ['completed', 'succeeded', 'success', 'COMPLETED']) assert.deepEqual(displayedMessages([ping(), action('check', { state })]), []);
});

test('any useful output, human input, question or subagent evidence preserves the whole turn before filtering', () => {
  const vetoes = [
    { type: 'assistant' }, { type: 'user', internalTaskPing: undefined }, { type: 'user', internalReport: true },
    { subagent: { id: 'child' } }, { subagent: { id: '' } }, { subagent: null },
    { nativeQuestions: [] }, { nativeQuestions: [{ title: 'Choose a test scope.' }] }, { nativeQuestionsTruncated: true },
    { nativeQuestionTranscript: { questions: ['Which test?'] } }, { nativeQuestionTranscript: { questions: ['Which test?'], result: 'One.' } },
    { nativeQuestionReplies: [] }, { nativeQuestionReplies: [{ question: 'Which test?', answer: 'One.' }] }, { nativeQuestionRepliesTruncated: true },
    { images: [{}] }, { nativeType: 'fileChange' }, { nativeType: 'collabAgentToolCall' }, { nativeType: 'subAgentActivity' },
    { nativeType: 'plan' }, { nativeType: 'webSearch' }, { nativeType: 'future-native-kind' }, { nativeType: undefined }
  ];
  for (const patch of vetoes) {
    const records = [ping(), action(), action('check', { id: 'evidence', ...patch })];
    const before = structuredClone(records), shown = displayedMessages(records);
    assert.deepEqual(shown, ordinary(records), JSON.stringify(patch));
    assert.equal(shown[0], records[1]); assert.deepEqual(records, before);
  }
  const child = action('check', { id: 'hidden-child', type: 'assistant', subagent: { id: 'child' } });
  const parentAction = action();
  assert.deepEqual(displayedMessages([ping(), parentAction, child], false), [parentAction], 'hidden evidence still prevents suppressing the parent action');
});

test('orphaned, mixed, untyped and lookalike input never establishes quiet-check provenance', () => {
  for (const records of [
    [action(), ping()], [action()], [ping(''), action('')], [ping(undefined, { turnId: undefined }), action(undefined, { turnId: undefined })],
    [ping('check', { internalTaskPing: 'true' }), action()],
    [ping('check', { internalTaskPing: undefined, text: '[Command Center coordinator] Silent task check, once.' }), action()],
    [ping(), action(), ping('check', { id: 'later-human', internalTaskPing: undefined })]
  ]) assert.deepEqual(displayedMessages(records), ordinary(records));
  for (const nativeType of ['commandExecution', 'mcpToolCall', 'dynamicToolCall']) assert.deepEqual(displayedMessages([ping(), action('check', { nativeType })]), []);
  const unrelated = action('other');
  assert.deepEqual(displayedMessages([ping(), action(), unrelated]), [unrelated]);
});

test('meaningful output arriving later restores the original action references in their exact order', () => {
  const input = ping(), first = action(), second = action('check', { id: 'second' });
  const records = [input, first, second]; assert.deepEqual(displayedMessages(records), []);
  const finding = { ...action('check', { id: 'finding' }), type: 'assistant', text: 'A real finding.' };
  records.push(finding);
  assert.deepEqual(displayedMessages(records), [first, second, finding]);
  assert.equal(displayedMessages(records)[0], first);
});

test('live lifecycle status prevents transient silence and survives same-turn item replacement', () => {
  const f = fixture(); f.put(f.input); f.put(f.tool);
  assert.ok(f.agent.messages.every(row => row.nativeTurnStatus === undefined));
  assert.equal(displayedMessages(f.agent.messages).length, 1);
  const original = [...f.agent.messages];
  f.emit('turn/started', { turn: { id: 'turn', status: 'inProgress' } });
  assert.ok(f.agent.messages.every(row => row.nativeTurnStatus === 'inProgress'));
  assert.notEqual(f.agent.messages[0], original[0]);
  f.emit('item/completed', { turnId: 'turn', item: f.tool });
  assert.equal(f.agent.messages[1].nativeTurnStatus, 'inProgress');
  assert.equal(displayedMessages(f.agent.messages).length, 1);
  const active = [...f.agent.messages];
  f.emit('turn/completed', { turn: { id: 'turn', status: 'completed' } });
  assert.ok(f.agent.messages.every(row => row.nativeTurnStatus === 'completed'));
  assert.notEqual(f.agent.messages[0], active[0]); assert.deepEqual(displayedMessages(f.agent.messages), []);
  f.emit('item/completed', { turnId: 'turn', item: { ...f.tool, command: 'Updated retained details.' } });
  assert.equal(f.agent.messages[1].nativeTurnStatus, 'completed');
  assert.equal(f.agent.messages[1].text, 'Updated retained details.');
  assert.deepEqual(displayedMessages(f.agent.messages), []);
  assert.equal(f.workspace.snapshot().agents[0].messages.length, 2, 'snapshots retain every raw native record');
});

test('native status never leaks through a previous record from a different turn', () => {
  const f = fixture(); f.put(f.tool, 'old', { nativeTurnStatus: 'completed' });
  const old = f.agent.messages[0];
  f.put(f.tool, 'new', { previous: old });
  assert.equal(f.agent.messages[1].nativeTurnStatus, undefined);
  assert.equal(f.agent.messages[0].nativeTurnStatus, 'completed');
  f.emit('turn/started', { turn: { id: 'new', status: 'inProgress' } });
  f.emit('turn/completed', { turn: { id: 'old', status: 'failed' } });
  assert.equal(f.agent.messages[0].nativeTurnStatus, 'failed');
  assert.equal(f.agent.messages[1].nativeTurnStatus, 'inProgress');
  assert.equal(f.agent.turnId, 'new');
});

test('history and restart reconstruct exact native terminal status without assuming missing or unknown status succeeded', async () => {
  for (const status of ['completed', 'failed', 'interrupted', 'future-status', undefined]) {
    const f = fixture(); f.rpc.call = async method => { assert.equal(method, 'thread/turns/list'); return f.page(status); };
    await f.workspace.history('worker');
    const expected = status === undefined ? 'unknown' : status;
    assert.ok(f.agent.messages.every(row => row.nativeTurnStatus === expected), String(status));
    assert.equal(displayedMessages(f.agent.messages).length, status === 'completed' ? 0 : 1);
    const restarted = fixture(); restarted.rpc.call = f.rpc.call;
    await restarted.workspace.history('worker');
    assert.deepEqual(restarted.agent.messages.map(row => row.nativeTurnStatus), [expected, expected]);
    assert.equal(restarted.agent.messages.length, 2);
  }
});

test('unknown terminal events invalidate old success evidence and late items retain uncertainty', () => {
  const f = fixture(); f.put(f.input, 'turn', { nativeTurnStatus: 'completed' }); f.put(f.tool, 'turn', { nativeTurnStatus: 'completed' });
  f.emit('turn/completed', { turn: { id: 'turn', status: undefined } });
  assert.ok(f.agent.messages.every(row => row.nativeTurnStatus === 'unknown'));
  f.put(f.tool);
  assert.equal(f.agent.messages[1].nativeTurnStatus, 'unknown');
  assert.equal(displayedMessages(f.agent.messages).length, 1);
});

test('completion during an in-flight history read preserves newer exact-row lifecycle status', async () => {
  const f = fixture(); f.agent.turnId = 'turn'; f.agent.thread.status = { type: 'active' };
  f.put(f.input); f.put(f.tool);
  let release;
  f.rpc.call = async () => new Promise(resolve => { release = resolve; });
  const reading = f.workspace.history('worker');
  f.emit('turn/completed', { turn: { id: 'turn', status: 'failed' } });
  const latest = [...f.agent.messages]; release(f.page('completed'));
  await reading;
  assert.equal(f.agent.messages[0], latest[0]); assert.equal(f.agent.messages[1], latest[1]);
  assert.ok(f.agent.messages.every(row => row.nativeTurnStatus === 'failed'));
  assert.equal(displayedMessages(f.agent.messages).length, 1);
});

test('a lifecycle event before unseen history items prevents stale success projection', async () => {
  for (const kind of ['failed', 'started']) {
    const f = fixture();
    if (kind === 'failed') { f.agent.turnId = 'turn'; f.agent.thread.status = { type: 'active' }; }
    let release; f.rpc.call = async () => new Promise(resolve => { release = resolve; });
    const reading = f.workspace.history('worker');
    f.emit(kind === 'started' ? 'turn/started' : 'turn/completed', { turn: { id: 'turn', status: kind === 'started' ? 'inProgress' : 'failed' } });
    release(f.page('completed')); await reading;
    assert.ok(f.agent.messages.every(row => row.nativeTurnStatus === (kind === 'started' ? 'inProgress' : 'failed')));
    assert.equal(displayedMessages(f.agent.messages).length, 1);
  }
});


test('completed native turns never silence failed or unknown individual tool outcomes', () => {
  for (const nativeToolOutcome of ['failed', 'unknown', undefined, null, '', true]) {
    const records = [ping(), action(), action('check', { id: 'uncertain-tool', nativeToolOutcome })];
    assert.deepEqual(displayedMessages(records), ordinary(records), String(nativeToolOutcome));
  }
});

test('native tool outcome projection uses explicit success evidence and never exposes results or errors', () => {
  const cases = [
    [{ type: 'commandExecution', command: 'Synthetic action.', status: 'completed', exitCode: 0 }, 'succeeded'],
    [{ type: 'commandExecution', command: 'Synthetic action.', status: 'completed', exitCode: 2 }, 'failed'],
    [{ type: 'commandExecution', command: 'Synthetic action.', status: 'completed' }, 'unknown'],
    [{ type: 'commandExecution', command: 'Synthetic action.', status: 'inProgress', exitCode: 0 }, 'unknown'],
    [{ type: 'dynamicToolCall', tool: 'example', status: 'completed', success: true }, 'succeeded'],
    [{ type: 'dynamicToolCall', tool: 'example', success: true }, 'unknown'],
    [{ type: 'dynamicToolCall', tool: 'example', status: 'completed', success: false }, 'failed'],
    [{ type: 'dynamicToolCall', tool: 'example', status: 'completed' }, 'unknown'],
    [{ type: 'mcpToolCall', server: 'example', tool: 'example', status: 'completed', error: null, result: { content: [{ text: 'Private synthetic result.' }] } }, 'succeeded'],
    [{ type: 'mcpToolCall', server: 'example', tool: 'example', status: 'completed', error: { message: 'Private synthetic error.' }, result: null }, 'failed'],
    [{ type: 'mcpToolCall', server: 'example', tool: 'example', status: 'completed', error: null, result: { isError: true } }, 'failed'],
    [{ type: 'mcpToolCall', server: 'example', tool: 'example', status: 'completed', result: {} }, 'unknown'],
    [{ type: 'mcpToolCall', server: 'example', tool: 'example', status: 'completed', error: null, result: null }, 'unknown'],
    [{ type: 'mcpToolCall', server: 'example', tool: 'example', status: 'inProgress', error: null, result: {} }, 'unknown']
  ];
  for (const [item, outcome] of cases) {
    const f = fixture(); f.put(f.input, 'turn', { nativeTurnStatus: 'completed' });
    f.put({ id: 'tool', ...item }, 'turn', { nativeTurnStatus: 'completed' });
    const record = f.agent.messages[1];
    assert.equal(record.nativeToolOutcome, outcome, JSON.stringify(item));
    assert.equal(record.result, undefined); assert.equal(record.error, undefined);
    assert.ok(!JSON.stringify(record).includes('Private synthetic'));
    assert.equal(displayedMessages(f.agent.messages).length, outcome === 'succeeded' ? 0 : 1);
  }
});

test('history, restart and item replacement reconstruct outcome without carrying forward stale success', async () => {
  for (const exitCode of [0, 3, undefined]) {
    const f = fixture(), expected = exitCode === 0 ? 'succeeded' : exitCode === 3 ? 'failed' : 'unknown';
    const tool = { ...f.tool, exitCode };
    f.rpc.call = async () => ({ data: [{ id: 'turn', status: 'completed', items: [f.input, tool] }], nextCursor: null });
    await f.workspace.history('worker');
    assert.equal(f.agent.messages[1].nativeToolOutcome, expected);
    const restarted = fixture(); restarted.rpc.call = f.rpc.call; await restarted.workspace.history('worker');
    assert.equal(restarted.agent.messages[1].nativeToolOutcome, expected);
    f.emit('item/completed', { turnId: 'turn', item: tool });
    assert.equal(f.agent.messages[1].nativeToolOutcome, expected);
    f.emit('item/completed', { turnId: 'turn', item: { ...tool, exitCode: undefined } });
    assert.equal(f.agent.messages[1].nativeToolOutcome, 'unknown');
    assert.equal(displayedMessages(f.agent.messages).length, 1);
  }
});

test('newer tool failure during an in-flight history read cannot be overwritten by older success', async () => {
  const f = fixture(); f.put(f.input, 'turn', { nativeTurnStatus: 'completed' }); f.put(f.tool, 'turn', { nativeTurnStatus: 'completed' });
  let release; f.rpc.call = async () => new Promise(resolve => { release = resolve; });
  const reading = f.workspace.history('worker');
  f.emit('item/completed', { turnId: 'turn', item: { ...f.tool, exitCode: 9 } });
  const latest = f.agent.messages[1]; release(f.page('completed')); await reading;
  assert.equal(f.agent.messages[1], latest); assert.equal(latest.nativeToolOutcome, 'failed');
  assert.equal(displayedMessages(f.agent.messages).length, 1);
});
