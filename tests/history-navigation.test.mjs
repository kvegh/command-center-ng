import test from 'node:test';
import assert from 'node:assert/strict';
import { loadEarlierHistory, MAX_HISTORY_PAGES } from '../server/history-navigation.mjs';

const message = (id, patch = {}) => ({ id, turnId: 'turn-' + id, type: 'user', text: 'Example message', ...patch });
function fixture(pages) {
  const worker = { id: 'worker', messages: [message('existing')], olderCursor: 'page-1', turnId: 'active', questions: [{ id: 'pending' }] };
  const calls = [];
  const workspace = {
    agent(id) { assert.equal(id, worker.id); return worker; },
    async history(id, cursor) {
      calls.push([id, cursor]);
      const page = pages[cursor];
      if (page instanceof Error) throw page;
      assert.ok(page, 'only supplied native pages may be read');
      worker.messages = [...page.messages, ...worker.messages, ...(page.live || [])];
      worker.olderCursor = page.nextCursor ?? null;
    }
  };
  return { worker, calls, workspace };
}

test('one explicit click crosses internal-only native pages until earlier dialogue is found', async () => {
  const f = fixture({
    'page-1': { messages: [message('ping', { internalTaskPing: true }), message('activity', { type: 'activity' })], nextCursor: 'page-2' },
    'page-2': { messages: [message('report', { internalReport: true })], nextCursor: 'page-3' },
    'page-3': { messages: [message('real-user'), message('reply', { type: 'assistant' })], nextCursor: 'page-4' }
  });
  const result = await loadEarlierHistory(f.workspace, 'worker', 'page-1');
  assert.deepEqual(result, { pagesRead: 3, addedMessages: 3, addedConversationMessages: 2, hasMore: true, limitReached: false });
  assert.deepEqual(f.calls.map(row => row[1]), ['page-1', 'page-2', 'page-3']);
  assert.deepEqual(f.worker.messages.map(row => row.id), ['real-user', 'reply', 'report', 'ping', 'activity', 'existing']);
  assert.equal(f.worker.turnId, 'active'); assert.deepEqual(f.worker.questions, [{ id: 'pending' }]);
});

test('genuine unmarked lookalikes and native question exchanges remain conversation history', async () => {
  for (const earlier of [message('real', { text: '[Command Center coordinator] Silent task check, once.' }),
    message('question', { type: 'activity', subagent: { id: 'child' }, nativeQuestionTranscript: { questions: ['Which target?'], result: 'Selected example target' } })]) {
    const f = fixture({ 'page-1': { messages: [earlier], nextCursor: 'page-2' } });
    const result = await loadEarlierHistory(f.workspace, 'worker', 'page-1', false);
    assert.equal(result.pagesRead, 1); assert.equal(result.addedConversationMessages, 1);
  }
});

test('an unanswered question in collapsed activity cannot stop before visible conversation history', async () => {
  const f = fixture({
    'page-1': { messages: [message('question', { type: 'activity', nativeQuestionTranscript: { questions: ['Which target?'] } })], nextCursor: 'page-2' },
    'page-2': { messages: [message('completed-question', { type: 'activity', nativeQuestionTranscript: { questions: ['Which release?'], result: 'Example release' } })], nextCursor: 'page-3' }
  });
  const result = await loadEarlierHistory(f.workspace, 'worker', 'page-1');
  assert.equal(result.pagesRead, 2);
  assert.equal(result.addedMessages, 2);
  assert.equal(result.addedConversationMessages, 1, 'only the completed exchange renders outside collapsed activity');
});

test('the existing show-subagent choice controls which new dialogue stops paging', async () => {
  for (const shown of [false, true]) {
    const f = fixture({
      'page-1': { messages: [message('child', { type: 'assistant', subagent: { id: 'child' } })], nextCursor: 'page-2' },
      'page-2': { messages: [message('parent')], nextCursor: 'page-3' }
    });
    const result = await loadEarlierHistory(f.workspace, 'worker', 'page-1', shown);
    assert.equal(result.pagesRead, shown ? 1 : 2);
    assert.equal(result.addedConversationMessages, 1);
    assert.ok(f.worker.messages.some(row => row.id === 'child'), 'hiding display never deletes native subagent content');
  }
});

test('a click stops at fifty pages and the next click can continue from its exact boundary', async () => {
  const pages = {};
  for (let i = 1; i <= MAX_HISTORY_PAGES; i++) pages['page-' + i] = { messages: [message('ping-' + i, { internalTaskPing: true })], nextCursor: 'page-' + (i + 1) };
  pages['page-' + (MAX_HISTORY_PAGES + 1)] = { messages: [message('oldest')] };
  const f = fixture(pages);
  const first = await loadEarlierHistory(f.workspace, 'worker', 'page-1');
  assert.equal(first.pagesRead, 50); assert.equal(first.addedConversationMessages, 0);
  assert.equal(first.limitReached, true); assert.equal(first.hasMore, true); assert.equal(f.calls.length, 50);
  const next = await loadEarlierHistory(f.workspace, 'worker', f.worker.olderCursor);
  assert.equal(next.pagesRead, 1); assert.equal(next.addedConversationMessages, 1); assert.equal(next.hasMore, false);
});

test('one click crosses a measured forty-three-page control gap before returning earlier dialogue', async () => {
  const pages = {};
  for (let i = 1; i < 43; i++) pages['page-' + i] = { messages: [message('ping-' + i, { internalTaskPing: true })], nextCursor: 'page-' + (i + 1) };
  pages['page-43'] = { messages: [message('earlier-dialogue')], nextCursor: 'page-44' };
  const f = fixture(pages);
  const result = await loadEarlierHistory(f.workspace, 'worker', 'page-1');
  assert.equal(result.pagesRead, 43); assert.equal(result.addedConversationMessages, 1);
  assert.equal(result.limitReached, false); assert.equal(result.hasMore, true);
  assert.equal(f.calls.length, 43); assert.equal(f.worker.olderCursor, 'page-44');
  assert.equal(f.worker.messages.at(-1).id, 'existing');
});

test('a new live reply is retained but cannot masquerade as fetched earlier dialogue', async () => {
  const f = fixture({
    'page-1': { messages: [message('ping', { internalTaskPing: true })], nextCursor: 'page-2', live: [message('live', { type: 'assistant' })] },
    'page-2': { messages: [message('older')] }
  });
  const result = await loadEarlierHistory(f.workspace, 'worker', 'page-1');
  assert.equal(result.pagesRead, 2); assert.equal(result.addedConversationMessages, 1);
  assert.deepEqual(f.worker.messages.map(row => row.id), ['older', 'ping', 'existing', 'live']);
});

test('cursor and visibility validation happens before any read and backend failures stay visible', async () => {
  const f = fixture({ 'page-1': new Error('Native history unavailable') });
  for (const cursor of [null, '', 1, {}, 'stale']) await assert.rejects(loadEarlierHistory(f.workspace, 'worker', cursor), /cursor|changed/);
  for (const shown of [null, 1, 'false']) await assert.rejects(loadEarlierHistory(f.workspace, 'worker', 'page-1', shown), /subagent/);
  assert.equal(f.calls.length, 0);
  await assert.rejects(loadEarlierHistory(f.workspace, 'worker', 'page-1'), /Native history unavailable/);
  assert.equal(f.calls.length, 1);
});

test('repeated or cycling cursors stop visibly instead of rereading indefinitely', async () => {
  for (const second of ['page-1', 'page-2']) {
    const f = fixture({
      'page-1': { messages: [message('one', { internalTaskPing: true })], nextCursor: second },
      'page-2': { messages: [message('two', { internalTaskPing: true })], nextCursor: 'page-1' }
    });
    await assert.rejects(loadEarlierHistory(f.workspace, 'worker', 'page-1'), /did not advance/);
    assert.equal(f.calls.length, second === 'page-1' ? 1 : 2);
  }
});

test('exhaustion without dialogue reports the actual end and keeps fetched activities', async () => {
  const f = fixture({ 'page-1': { messages: [message('activity', { type: 'activity' }), message('ping', { internalTaskPing: true })] } });
  const result = await loadEarlierHistory(f.workspace, 'worker', 'page-1');
  assert.deepEqual(result, { pagesRead: 1, addedMessages: 1, addedConversationMessages: 0, hasMore: false, limitReached: false });
  assert.ok(f.worker.messages.some(row => row.id === 'activity'));
});

const checkRows = (turnId = 'quiet-check') => [
  message('input-' + turnId, { turnId, internalTaskPing: true, nativeType: 'userMessage', nativeTurnStatus: 'completed', state: 'completed' }),
  message('tool-' + turnId, { turnId, type: 'activity', nativeType: 'commandExecution', nativeToolOutcome: 'succeeded', nativeTurnStatus: 'completed', state: 'completed' })
];

test('successful quiet-check activities are excluded from visible counts while paging still reaches real dialogue', async () => {
  const rows = checkRows();
  const f = fixture({
    'page-1': { messages: rows, nextCursor: 'page-2' },
    'page-2': { messages: [message('earlier-dialogue')], nextCursor: 'page-3' }
  });
  const result = await loadEarlierHistory(f.workspace, 'worker', 'page-1');
  assert.deepEqual(result, { pagesRead: 2, addedMessages: 1, addedConversationMessages: 1, hasMore: true, limitReached: false });
  assert.equal(f.worker.messages.find(row => row.id === rows[1].id), rows[1], 'quiet display preserves native record identity');
  assert.deepEqual(f.calls.map(row => row[1]), ['page-1', 'page-2']);
});

test('visibility uses meaningful turn context beyond the older-page anchor before deciding counts', async () => {
  for (const hiddenChild of [false, true]) {
    const rows = checkRows();
    const f = fixture({
      'page-1': { messages: rows, nextCursor: 'page-2' },
      'page-2': { messages: [message('earlier-dialogue')] }
    });
    const currentFinding = message('existing', { turnId: 'quiet-check', type: 'assistant', nativeTurnStatus: 'completed', ...(hiddenChild ? { subagent: { id: 'child' } } : {}) });
    f.worker.messages = [currentFinding];
    const result = await loadEarlierHistory(f.workspace, 'worker', 'page-1', false);
    assert.equal(result.pagesRead, 2);
    assert.equal(result.addedMessages, 2, 'the completed check command stays ordinary because the same turn has useful output');
    assert.equal(result.addedConversationMessages, 1, 'existing or hidden current output cannot masquerade as fetched earlier dialogue');
    assert.equal(f.worker.messages.at(-1), currentFinding);
  }
});

test('a quiet-only end of history returns zero displayed additions without deleting fetched native activity', async () => {
  const rows = checkRows();
  const f = fixture({ 'page-1': { messages: rows } });
  const result = await loadEarlierHistory(f.workspace, 'worker', 'page-1');
  assert.deepEqual(result, { pagesRead: 1, addedMessages: 0, addedConversationMessages: 0, hasMore: false, limitReached: false });
  assert.ok(f.worker.messages.includes(rows[0])); assert.ok(f.worker.messages.includes(rows[1]));
  assert.equal(f.worker.questions.length, 1, 'history visibility never answers a native request');
});
