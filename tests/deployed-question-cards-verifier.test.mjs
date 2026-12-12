import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyQuestionCards } from './verify-deployed-question-cards.mjs';

function fixture({ version = '2.1.0', action = 'inspect', lostPost = false, failRead = 0, afterAnswerClosed = false, missingWithoutClosure = false, mutateSecond, mutateInitial } = {}) {
  const workerId = 'synthetic-worker', cardId = 'test-q-123';
  const question = { id: cardId, threadId: workerId, turnId: 'old-native-turn', messageId: 'old-native-message', questionIndex: 1, title: 'CCNG question persistence verification: harmless choice.', options: ['A harmless answer'], delivery: 'pending', state: 'blocked' };
  const sibling = { ...question, id: 'test-q-other', title: 'An unrelated question must remain untouched.' };
  const worker = { id: workerId, provider: 'codex', role: 'worker', canSend: true, ownStatus: 'idle', turnId: null, questions: [], messages: [{ id: question.messageId, turnId: question.turnId, nativeType: 'agentMessage', type: 'assistant', nativeQuestions: [{ questionIndex: question.questionIndex, title: question.title, options: [...question.options], savedCardId: cardId }] }], questionCards: [question, sibling] };
  const state = { version, codexConnected: true, agents: [worker, { id: 'unrelated-worker', provider: 'codex', questions: [{ id: 'unrelated-native-approval' }] }] };
  mutateInitial?.({ state, worker, question });
  const calls = [], output = []; let reads = 0;
  const request = async (path, data) => {
    calls.push({ path, data });
    if (path === '/api/state') {
      reads++;
      if (failRead === reads) throw new Error('Synthetic read failed.');
      if (reads === 2) mutateSecond?.({ state, worker, question });
      return structuredClone(state);
    }
    if (data === undefined && path === `/api/agents/${workerId}/tasks/${cardId}`) return { id: cardId, state: missingWithoutClosure ? 'blocked' : 'closed' };
    assert.equal(path, `/api/agents/${workerId}/question-cards/${cardId}/${action}`);
    if (action === 'answer') {
      assert.deepEqual(data, { answer: 'CCNG question persistence verification answer.' });
      question.delivery = 'submitted';
      if (afterAnswerClosed || missingWithoutClosure) worker.questionCards = [sibling];
    } else {
      assert.deepEqual(data, {}); worker.questionCards = [sibling];
    }
    if (lostPost) throw new Error('Synthetic POST receipt unknown.');
    return action === 'answer' ? { accepted: true, turnId: 'accepted-input-turn' } : { dismissed: true };
  };
  return { request, calls, output, worker, question, sibling, state, options: { workerId, cardId, action, output: row => output.push(row) } };
}
const posts = f => f.calls.filter(call => call.data !== undefined);

test('inspection verifies the exact retained card in two snapshots on both supported major versions without writes', async () => {
  for (const version of ['1.54.0', '2.1.0']) {
    const f = fixture({ version });
    const result = await verifyQuestionCards(f.request, f.options);
    assert.equal(result.result, 'PASS'); assert.equal(result.version, version);
    assert.equal(result.inlineRetention.status, 'verified');
    assert.deepEqual(result.inlineRetention.snapshots, ['matched', 'matched']);
    assert.deepEqual(f.calls.map(call => call.path), ['/api/state', '/api/state']);
    assert.equal(posts(f).length, 0); assert.equal(f.worker.questionCards.length, 2);
    assert.equal(result.nativeApprovalsAnswered, false); assert.equal(result.chatsCreated, 0);
  }
});

test('answer verification sends fixed harmless input once and checks its submitted record', async () => {
  const f = fixture({ action: 'answer' });
  const sibling = structuredClone(f.sibling), unrelated = structuredClone(f.state.agents[1]);
  const result = await verifyQuestionCards(f.request, f.options);
  assert.equal(result.result, 'PASS'); assert.match(result.outcome, /processing is not asserted/);
  assert.equal(posts(f).length, 1); assert.equal(f.question.delivery, 'submitted');
  assert.deepEqual(f.sibling, sibling); assert.deepEqual(f.state.agents[1], unrelated);
  assert.ok(f.calls.every(call => !/interrupt|close|permission|\/requests|\/agents$/.test(call.path)));
});

test('an already processed answer requires independent closed-task evidence if the card disappears', async () => {
  const f = fixture({ action: 'answer', afterAnswerClosed: true });
  assert.equal((await verifyQuestionCards(f.request, f.options)).result, 'PASS');
  assert.equal(f.calls.at(-1).path, '/api/agents/synthetic-worker/tasks/test-q-123');
  const missing = fixture({ action: 'answer', missingWithoutClosure: true });
  await assert.rejects(verifyQuestionCards(missing.request, missing.options), /disappeared without a submitted receipt or processed task closure/);
  assert.equal(posts(missing).length, 1, 'a failed readback cannot trigger another answer');
});

test('explicit dismissal removes only the harmless selected record and performs no native answer', async () => {
  const f = fixture({ action: 'dismiss' });
  const result = await verifyQuestionCards(f.request, f.options);
  assert.equal(result.result, 'PASS'); assert.equal(posts(f).length, 1);
  assert.deepEqual(f.worker.questionCards.map(card => card.id), ['test-q-other']);
  assert.ok(posts(f).every(call => call.path.endsWith('/dismiss')));
});

test('native requests, unrelated cards and non-Codex workers prevent test writes', async () => {
  const mutations = [
    ({ worker }) => { worker.questions = [{ id: 'manual-native-request' }]; },
    ({ worker }) => { worker.ownStatus = 'attention'; },
    ({ worker }) => { worker.provider = 'claude'; },
    ({ worker }) => { worker.role = 'coordinator'; },
    ({ worker }) => { worker.handoff = { state: 'waiting' }; },
    ({ worker }) => { worker.canSend = false; },
    ({ question }) => { question.title = 'An actual unrelated decision.'; },
    ({ question }) => { question.threadId = 'another-worker'; },
    ({ state }) => { state.codexConnected = false; },
    ({ worker }) => { delete worker.questionCards; },
    ({ worker }) => { worker.questionCardsError = 'Beads unavailable'; },
  ];
  for (const mutateInitial of mutations) {
    const f = fixture({ action: 'answer', mutateInitial });
    await assert.rejects(verifyQuestionCards(f.request, f.options));
    assert.equal(posts(f).length, 0);
  }
});

test('a changing prompt or delivery state aborts before any answer or dismissal', async () => {
  for (const mutateSecond of [({ question }) => { question.title += ' Changed.'; }, ({ question }) => { question.delivery = 'unconfirmed'; }]) {
    const f = fixture({ action: 'answer', mutateSecond });
    await assert.rejects(verifyQuestionCards(f.request, f.options), /changed/);
    assert.equal(posts(f).length, 0);
  }
});

test('read failure reports a machine-detectable failure and preserves all test resources', async () => {
  const f = fixture({ action: 'dismiss', failRead: 2 });
  await assert.rejects(verifyQuestionCards(f.request, f.options), /Synthetic read failed/);
  assert.equal(posts(f).length, 0); assert.equal(f.worker.questionCards.length, 2);
  assert.equal(f.output.at(-1).result, 'FAIL'); assert.equal(f.output.at(-1).pendingOperation, null);
});

test('a lost POST receipt is never retried, compensated for or claimed as success', async () => {
  for (const action of ['answer', 'dismiss']) {
    const f = fixture({ action, lostPost: true });
    await assert.rejects(verifyQuestionCards(f.request, f.options), /POST receipt unknown/);
    assert.equal(posts(f).length, 1); assert.equal(f.calls.length, 3, 'no second POST or speculative cleanup follows the uncertain write');
    assert.equal(f.output.at(-1).result, 'FAIL'); assert.match(f.output.at(-1).pendingOperation, new RegExp(action));
    assert.match(f.output.at(-1).next, /unconfirmed POST may have succeeded/);
  }
});

test('a submitted or uncertain question cannot receive the harmless answer again', async () => {
  for (const delivery of ['submitting', 'submitted', 'unconfirmed']) {
    const f = fixture({ action: 'answer', mutateInitial: ({ question }) => { question.delivery = delivery; } });
    await assert.rejects(verifyQuestionCards(f.request, f.options), /awaiting an answer/);
    assert.equal(posts(f).length, 0);
  }
});

test('CLI preflight rejects HTTP without reading protected inputs or opening a connection', async () => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const { fileURLToPath } = await import('node:url');
  const script = fileURLToPath(new URL('./verify-deployed-question-cards.mjs', import.meta.url));
  await assert.rejects(promisify(execFile)(process.execPath, [script, 'http://example.test', '/unused-private-input', 'synthetic-worker', 'test-q-123', 'inspect'], { timeout: 5000 }), error => {
    assert.equal(error.code, 1);
    const result = JSON.parse(error.stderr); assert.equal(result.result, 'FAIL'); assert.match(result.error, /protected HTTPS/);
    assert.match(result.next, /No verification action was started/); return true;
  });
});


test('inspect verifies retained exact inline question metadata and saved binding in both fresh API snapshots', async () => {
  const f = fixture();
  const result = await verifyQuestionCards(f.request, f.options);
  assert.equal(result.inlineRetention.status, 'verified');
  assert.deepEqual(result.inlineRetention.snapshots, ['matched', 'matched']);
  assert.match(result.inlineRetention.scope, /API.*browser visibility.*not verified/);
  assert.equal(posts(f).length, 0);
});

test('inspect fails when the question disappears from its still-loaded original message on the second snapshot', async () => {
  const f = fixture({ mutateSecond: ({ worker }) => { worker.messages[0].nativeQuestions = []; } });
  await assert.rejects(verifyQuestionCards(f.request, f.options), /original inline question.*missing/);
  assert.equal(f.output.at(-1).result, 'FAIL'); assert.equal(posts(f).length, 0);
  assert.deepEqual(f.calls.map(call => call.path), ['/api/state', '/api/state']);
});

test('inspect rejects a wrong saved-card binding or changed original metadata in either snapshot', async () => {
  const changes = [
    question => { question.savedCardId = 'another-card'; },
    question => { delete question.savedCardId; },
    question => { question.questionIndex = 0; },
    question => { question.title = 'Different prompt'; },
    question => { question.options = ['Different choice']; },
  ];
  for (const change of changes) for (const snapshot of ['mutateInitial', 'mutateSecond']) {
    const f = fixture({ [snapshot]: ({ worker }) => { change(worker.messages[0].nativeQuestions[0]); } });
    await assert.rejects(verifyQuestionCards(f.request, f.options), /inline question|saved-card binding/);
    assert.equal(posts(f).length, 0);
  }
});

test('inspect marks absent or paged-out original messages unverified without inventing question metadata', async () => {
  for (const snapshot of ['mutateInitial', 'mutateSecond']) {
    const f = fixture({ [snapshot]: ({ worker }) => { worker.messages = []; } });
    const result = await verifyQuestionCards(f.request, f.options);
    assert.equal(result.result, 'PASS', 'the saved-card persistence check is still valid');
    assert.equal(result.inlineRetention.status, 'unverified');
    assert.deepEqual(result.inlineRetention.snapshots, snapshot === 'mutateInitial' ? ['not-loaded', 'not-loaded'] : ['matched', 'not-loaded']);
    assert.match(result.inlineRetention.scope, /browser visibility.*not verified/);
    assert.deepEqual(f.worker.messages, []); assert.equal(posts(f).length, 0);
  }
});

test('inspect refuses to verify incomplete or ambiguous loaded original question metadata', async () => {
  for (const mutateInitial of [
    ({ worker }) => { worker.messages[0].nativeQuestionsTruncated = true; },
    ({ worker }) => { worker.messages.push(structuredClone(worker.messages[0])); },
    ({ worker }) => { worker.messages[0].nativeType = 'userMessage'; },
    ({ worker }) => { worker.messages[0].nativeQuestions.push(structuredClone(worker.messages[0].nativeQuestions[0])); },
  ]) {
    const f = fixture({ mutateInitial });
    await assert.rejects(verifyQuestionCards(f.request, f.options), /original.*incomplete|original.*ambiguous|original.*assistant|inline question.*ambiguous/);
    assert.equal(f.output.at(-1).result, 'FAIL'); assert.equal(posts(f).length, 0);
  }
});
