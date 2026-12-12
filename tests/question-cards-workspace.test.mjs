import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Workspace } from '../server/workspace.mjs';
import { hasOpenAsyncQuestions, currentAsyncQuestion, setAsyncQuestionDelivery } from '../server/async-question-replies.mjs';

const copy = value => structuredClone(value);
function fixture(rows = new Map()) {
  const rpc = new EventEmitter(); rpc.ready = true;
  const calls = [];
  rpc.call = async (method, params) => { calls.push({ method, params }); return method === 'turn/start' ? { turn: { id: 'answer-turn' } } : { turnId: params.expectedTurnId }; };
  rpc.respond = () => assert.fail('Saved cards must never answer native approvals.');
  const workspace = new Workspace(rpc, { beads: null });
  const agent = { id: 'worker', name: 'Example', role: 'worker', cwd: '/example', canSend: true, messages: [], questions: [], tasks: [], workers: [], turnId: 'original-turn', thread: { status: { type: 'active', activeFlags: [] } } };
  workspace.agents.set(agent.id, agent);
  workspace.activate = async () => agent; workspace.instructionContext = async () => ({});
  workspace.questionCards = {
    async capture(cwd, threadId, message) {
      for (const question of message.nativeQuestions || []) {
        const id = 'sample-q-' + question.questionIndex;
        if (!rows.has(id)) rows.set(id, { ...question, id, threadId, turnId: message.turnId, messageId: message.id, state: 'blocked', delivery: 'pending' });
      }
    },
    async list() { return [...rows.values()].map(copy); },
    async delivery(cwd, threadId, id, state, detail) {
      const card = rows.get(id); assert.equal(card.threadId, threadId);
      assert.notEqual(card.state, 'closed');
      if (state === 'submitting') assert.equal(card.delivery, 'pending');
      else { assert.equal(card.delivery, 'submitting'); assert.equal(card.attemptId, detail.attemptId); }
      Object.assign(card, { delivery: state, attemptId: detail.attemptId });
    },
    async dismiss(cwd, threadId, id) { const card = rows.get(id); assert.equal(card.threadId, threadId); card.state = 'closed'; return copy(card); }
  };
  const emit = () => workspace.addItem(agent, { id: 'question-message', type: 'agentMessage', text: '', questions: [{ title: 'Choose a harmless test colour.', options: ['Blue', 'Green'] }] }, 'original-turn', false, { live: true, completed: true });
  const card = () => [...rows.values()][0];
  return { workspace, agent, rpc, calls, rows, emit, card };
}

test('live questions survive terminal completion, lost history and workspace restart', async () => {
  const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
  assert.equal(f.card().delivery, 'pending');
  f.workspace.notification({ method: 'turn/completed', params: { threadId: 'worker', turn: { id: 'original-turn', status: 'completed' } } });
  f.agent.messages = []; await f.workspace.refreshQuestionCards('worker');
  assert.equal(f.workspace.snapshot().agents[0].questionCards.length, 1);
  const restarted = fixture(f.rows); restarted.agent.messages = [];
  await restarted.workspace.refreshQuestionCards('worker');
  assert.equal(restarted.workspace.snapshot().agents[0].questionCards[0].title, f.card().title);
  assert.deepEqual(restarted.calls, []);
});

test('ordinary history does not invent unanswered cards and saved live questions retain their inline identity', async () => {
  const f = fixture();
  f.workspace.addItem(f.agent, { id: 'old', type: 'agentMessage', text: 'Old question', questions: [{ title: 'Old choice', options: null }] }, 'old-turn');
  await f.workspace.refreshQuestionCards('worker'); assert.equal(f.rows.size, 0);
  f.emit(); await f.workspace.refreshQuestionCards('worker');
  const message = f.workspace.snapshot().agents[0].messages.find(message => message.id === 'question-message');
  assert.equal(message.nativeQuestions.length, 1, 'saving keeps the original inline question mounted');
  assert.equal(message.nativeQuestions[0].savedCardId, f.card().id);
  assert.equal(message.nativeQuestions[0].answerState, 'available');
});

test('a completed-turn answer uses new ordinary input and leaves Beads closure to the worker', async () => {
  const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
  f.agent.turnId = null; f.agent.thread.status = { type: 'idle' };
  const receipt = await f.workspace.answerQuestionCard('worker', f.card().id, { answer: 'Green' });
  assert.equal(receipt.accepted, true); assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].method, 'turn/start');
  const text = f.calls[0].params.input[0].text;
  assert.match(text, /My answer:\nGreen/); assert.match(text, /sample-q-0/);
  assert.doesNotMatch(text, /questionItemId|send_user_message_question_reply/);
  assert.equal(f.card().state, 'blocked'); assert.equal(f.card().delivery, 'submitted');
  await assert.rejects(f.workspace.answerQuestionCard('worker', f.card().id, { answer: 'Again' }), error => error.code === 'question_card_not_current');
  assert.equal(f.calls.length, 1);
});

test('native approval waits and a request arriving during context load prevent saved-card delivery', async () => {
  for (const delayed of [false, true]) {
    const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
    const wait = () => { f.agent.questions = [{ id: 'actual-approval', method: 'item/commandExecution/requestApproval', params: {} }]; };
    if (delayed) f.workspace.instructionContext = async () => { wait(); return {}; }; else wait();
    await assert.rejects(f.workspace.answerQuestionCard('worker', f.card().id, { answer: 'Green' }), error => error.code === 'question_card_not_current');
    assert.equal(f.calls.length, 0); assert.equal(f.card().delivery, 'pending'); assert.equal(f.agent.questions[0].id, 'actual-approval');
  }
});

test('lost native acknowledgement persists uncertainty across restart without replay', async () => {
  for (const inline of [false, true]) {
    const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
    const reply = (fixture, answer) => inline
      ? fixture.workspace.answerMessageQuestion('worker', { messageId: 'question-message', questionIndex: 0, answer })
      : fixture.workspace.answerQuestionCard('worker', fixture.card().id, { answer });
    f.rpc.call = async () => { f.calls.push('attempt'); throw new Error('Connection lost after write'); };
    await assert.rejects(reply(f, 'Green'), error => error.code === 'question_card_delivery_unconfirmed');
    assert.equal(f.card().delivery, 'unconfirmed'); assert.equal(f.calls.length, 1);
    const restarted = fixture(f.rows); restarted.emit(); await restarted.workspace.refreshQuestionCards('worker');
    assert.equal(restarted.workspace.snapshot().agents[0].messages[0].nativeQuestions[0].answerState, 'unconfirmed');
    await assert.rejects(reply(restarted, 'Retry'));
    assert.equal(restarted.calls.length, 0);
  }
});

test('simultaneous answers and dismissal cannot race an in-flight input', async () => {
  const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
  let release, entered;
  const writing = new Promise(resolve => { entered = resolve; });
  f.rpc.call = async () => { f.calls.push('attempt'); entered(); await new Promise(resolve => { release = resolve; }); return { turnId: 'original-turn' }; };
  const first = f.workspace.answerQuestionCard('worker', f.card().id, { answer: 'Green' });
  await writing;
  await assert.rejects(f.workspace.answerQuestionCard('worker', f.card().id, { answer: 'Blue' }));
  await assert.rejects(f.workspace.dismissQuestionCard('worker', f.card().id));
  release(); await first; assert.equal(f.calls.length, 1);
});

test('explicit dismissal settles only the exact assistant question without native input', async () => {
  const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
  assert.equal(hasOpenAsyncQuestions(f.agent), true);
  f.workspace.beads = { linked: async () => ({ status: 'ready', tasks: [] }) };
  await f.workspace.dismissQuestionCard('worker', f.card().id);
  assert.equal(f.card().state, 'closed'); assert.equal(f.calls.length, 0);
  assert.equal(hasOpenAsyncQuestions(f.agent), false);
  assert.deepEqual(f.workspace.snapshot().agents[0].questionCards, []);
  f.emit(); await f.workspace.refreshQuestionCards('worker');
  assert.equal(f.card().state, 'closed', 'repeat native observation cannot reopen a dismissed card');
});

test('direct card and original current-question replies both settle exact async wait guards', async () => {
  for (const original of [false, true]) {
    const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
    const receipt = original
      ? await f.workspace.answerMessageQuestion('worker', { messageId: 'question-message', questionIndex: 0, answer: 'Blue' })
      : await f.workspace.answerQuestionCard('worker', f.card().id, { answer: 'Blue' });
    assert.equal(receipt.accepted, true); assert.equal(hasOpenAsyncQuestions(f.agent), false);
    assert.equal(f.card().delivery, 'submitted'); assert.equal(f.calls.length, 1);
  }
});

test('storage failure keeps native display visible and prevents unverified saved-card answers', async () => {
  const f = fixture(); f.workspace.questionCards.capture = async () => { throw new Error('Protected detail must not be forwarded'); };
  f.emit(); await f.workspace.refreshQuestionCards('worker');
  const view = f.workspace.snapshot().agents[0];
  assert.match(view.questionCardsError, /could not be saved/); assert.doesNotMatch(view.questionCardsError, /Protected detail/);
  assert.equal(view.messages[0].nativeQuestions.length, 1);
  await assert.rejects(f.workspace.answerMessageQuestion('worker', { messageId: 'question-message', questionIndex: 0, answer: 'Blue' }));
  assert.equal(f.calls.length, 0);
});

test('project changes and handoff races reject before native write', async () => {
  for (const change of [f => { f.agent.cwd = '/other-project'; }, f => { f.workspace.restoring = true; }]) {
    const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
    f.workspace.instructionContext = async () => { change(f); return {}; };
    await assert.rejects(f.workspace.answerQuestionCard('worker', f.card().id, { answer: 'Blue' }), error => error.code === 'native_input_not_sent');
    assert.equal(f.calls.length, 0); assert.equal(f.card().delivery, 'pending');
  }
});

test('native acceptance stays confirmed when Beads receipt fails or the worker already closed its question', async () => {
  for (const close of [false, true]) {
    const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
    const delivery = f.workspace.questionCards.delivery;
    f.workspace.questionCards.delivery = async (...args) => {
      if (args[3] === 'submitted') { if (close) f.card().state = 'closed'; throw new Error('Receipt write unavailable'); }
      return delivery(...args);
    };
    const result = await f.workspace.answerQuestionCard('worker', f.card().id, { answer: 'Green' });
    assert.equal(result.accepted, true); assert.match(result.warning, /accepted as chat input/);
    assert.equal(f.calls.length, 1);
    await assert.rejects(f.workspace.answerQuestionCard('worker', f.card().id, { answer: 'Again' }));
    assert.equal(f.calls.length, 1);
  }
});

test('exact native-client reply metadata records delivery but ordinary follow-ups leave cards unanswered', async () => {
  const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
  const observe = text => f.workspace.addItem(f.agent, { id: 'human-' + f.agent.messages.length, type: 'userMessage', content: [{ type: 'text', text }] }, 'original-turn', false, { live: true, completed: true });
  observe('A follow-up about a different task.');
  await f.workspace.refreshQuestionCards('worker'); assert.equal(f.card().delivery, 'pending');
  observe('<send_user_message_question_reply>\n' + JSON.stringify([{ questionItemId: JSON.stringify(['request_user_input_async', 'question-message', 0]), question: f.card().title, answer: 'Blue' }]) + '\n</send_user_message_question_reply>');
  await f.workspace.refreshQuestionCards('worker');
  assert.equal(f.card().delivery, 'submitted'); assert.equal(f.card().state, 'blocked'); assert.equal(f.calls.length, 0);
});

test('one protected question cannot block subsequent valid cards or their answers', async () => {
  const f = fixture(); const capture = f.workspace.questionCards.capture;
  f.workspace.questionCards.capture = async (...args) => {
    if (args[2].id === 'protected') throw Object.assign(new Error('Do not echo protected text'), { code: 'question_card_protected', status: 400 });
    return capture(...args);
  };
  f.workspace.addItem(f.agent, { id: 'protected', type: 'agentMessage', text: '', questions: [{ title: 'Protected question', options: null }] }, 'original-turn', false, { live: true, completed: true });
  await f.workspace.refreshQuestionCards('worker');
  f.emit(); await f.workspace.refreshQuestionCards('worker');
  assert.equal(f.rows.size, 1); assert.equal(f.workspace.questionCardCandidates.get('worker').size, 0);
  assert.match(f.agent.questionCardsNotice, /protected credential/); assert.equal(f.agent.questionCardsError, null);
  assert.equal((await f.workspace.answerQuestionCard('worker', f.card().id, { answer: 'Blue' })).accepted, true);
});

test('changed native wording stays visible while its older saved version cannot accept an answer', async () => {
  const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
  f.workspace.questionCards.capture = async () => { throw Object.assign(new Error('Changed wording'), { code: 'question_card_changed', status: 409 }); };
  f.workspace.addItem(f.agent, { id: 'question-message', type: 'agentMessage', text: '', questions: [{ title: 'Changed scope: please review.', options: ['A different choice'] }] }, 'original-turn', false, { live: true, completed: true });
  await f.workspace.refreshQuestionCards('worker');
  const view = f.workspace.snapshot().agents[0];
  assert.equal(view.messages[0].nativeQuestions[0].title, 'Changed scope: please review.');
  assert.match(view.questionCards[0].unavailableNotice, /question changed/);
  await assert.rejects(f.workspace.answerQuestionCard('worker', f.card().id, { answer: 'An old choice' }), error => error.code === 'question_card_not_current');
  assert.equal(f.calls.length, 0);
});

test('normal shutdown drains a started card write without submitting native input', async () => {
  const f = fixture(); let release;
  const capture = f.workspace.questionCards.capture;
  f.workspace.questionCards.capture = async (...args) => { await new Promise(resolve => { release = resolve; }); return capture(...args); };
  f.emit(); let drained = false;
  const flushing = f.workspace.flushQuestionCards().then(() => { drained = true; });
  await Promise.resolve(); assert.equal(drained, false);
  release(); await flushing;
  assert.equal(drained, true); assert.equal(f.rows.size, 1); assert.equal(f.calls.length, 0);
});


test('capture, turn completion and history refresh retain the exact inline saved question and its reply path', async () => {
  const f = fixture(); let finishCapture;
  const capture = f.workspace.questionCards.capture;
  f.workspace.questionCards.capture = async (...args) => { await new Promise(resolve => { finishCapture = resolve; }); return capture(...args); };
  f.emit();
  const question = () => f.workspace.snapshot().agents[0].messages[0].nativeQuestions[0];
  assert.equal(question().title, 'Choose a harmless test colour.');
  assert.equal(question().answerState, 'available');
  assert.equal(question().savedCardId, undefined);
  finishCapture(); await f.workspace.refreshQuestionCards('worker');
  assert.equal(question().savedCardId, f.card().id);
  assert.equal(question().answerState, 'available');
  f.agent.turnId = null; f.agent.thread.status = { type: 'idle' };
  assert.equal(question().answerState, 'available', 'saved question survives its native turn');
  f.workspace.addItem(f.agent, { id: 'question-message', type: 'agentMessage', text: 'Updated history', questions: [{ title: f.card().title, options: f.card().options }] }, 'original-turn');
  assert.equal(question().savedCardId, f.card().id);
  assert.equal(question().answerState, 'available');
  const result = await f.workspace.answerMessageQuestion('worker', { messageId: 'question-message', questionIndex: 0, answer: 'Green' });
  assert.equal(result.accepted, true); assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].method, 'turn/start');
  assert.doesNotMatch(f.calls[0].params.input[0].text, /questionItemId|send_user_message_question_reply/);
  assert.equal(question().answerState, 'submitted');
  await assert.rejects(f.workspace.answerMessageQuestion('worker', { messageId: 'question-message', questionIndex: 0, answer: 'Again' }));
  assert.equal(f.calls.length, 1);
});

test('inline saved state reports durable delivery, closure and read failure without losing its position', async () => {
  const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
  const question = () => f.workspace.snapshot().agents[0].messages[0].nativeQuestions[0];
  for (const [delivery, state] of [['pending', 'available'], ['submitting', 'submitting'], ['submitted', 'submitted'], ['unconfirmed', 'unconfirmed']]) {
    f.card().delivery = delivery; await f.workspace.refreshQuestionCards('worker');
    assert.equal(question().savedCardId, f.card().id); assert.equal(question().answerState, state);
  }
  f.card().state = 'closed'; await f.workspace.refreshQuestionCards('worker');
  assert.equal(question().answerState, 'read-only');
  f.card().state = 'blocked'; f.card().delivery = 'pending'; await f.workspace.refreshQuestionCards('worker');
  f.workspace.questionCards.list = async () => { throw new Error('Do not expose private error'); };
  await f.workspace.refreshQuestionCards('worker');
  assert.equal(question().answerState, 'read-only'); assert.match(question().answerNotice, /Beads/);
  assert.doesNotMatch(question().answerNotice, /private error/);
});

test('inline durable binding requires exact worker, turn, message, original index, title and options', async () => {
  for (const [field, value] of [['threadId', 'other-worker'], ['turnId', 'other-turn'], ['messageId', 'other-message'], ['questionIndex', 1], ['title', 'Changed wording'], ['options', ['Changed option']]]) {
    const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
    f.card()[field] = value; await f.workspace.refreshQuestionCards('worker');
    const question = f.workspace.snapshot().agents[0].messages[0].nativeQuestions[0];
    assert.equal(question.savedCardId, undefined, field);
    await assert.rejects(f.workspace.answerMessageQuestion('worker', { messageId: 'question-message', questionIndex: 0, answer: 'Blue' }), undefined, field);
    assert.equal(f.calls.length, 0, field);
  }
});

test('retained inline metadata without current question details cannot bind or submit a saved version', async () => {
  for (const truncated of [false, true]) {
    const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
    if (truncated) f.agent.messages[0].nativeQuestionsTruncated = true;
    else f.agent.messages[0].nativeQuestions = [];
    await f.workspace.refreshQuestionCards('worker');
    await assert.rejects(f.workspace.answerQuestionCard('worker', f.card().id, { answer: 'Blue' }), error => error.code === 'question_card_not_current');
    assert.equal(f.calls.length, 0);
  }
});


test('an inline click waiting on capture survives turn completion and does not send twice', async () => {
  const f = fixture(); let finishCapture;
  const capture = f.workspace.questionCards.capture;
  f.workspace.questionCards.capture = async (...args) => { await new Promise(resolve => { finishCapture = resolve; }); return capture(...args); };
  f.emit();
  const answer = { messageId: 'question-message', questionIndex: 0, answer: 'Green' };
  const first = f.workspace.answerMessageQuestion('worker', answer);
  const duplicate = assert.rejects(f.workspace.answerMessageQuestion('worker', answer));
  f.agent.turnId = null; f.agent.thread.status = { type: 'idle' };
  finishCapture();
  assert.equal((await first).accepted, true); await duplicate;
  assert.equal(f.calls.length, 1); assert.equal(f.calls[0].method, 'turn/start');
  assert.equal(f.card().delivery, 'submitted');
});

test('metadata changed while an inline handler waits on capture rejects its stale answer', async () => {
  const f = fixture(); let finishCapture;
  const capture = f.workspace.questionCards.capture;
  f.workspace.questionCards.capture = async (...args) => { await new Promise(resolve => { finishCapture = resolve; }); return capture(...args); };
  f.emit();
  const pending = assert.rejects(f.workspace.answerMessageQuestion('worker', { messageId: 'question-message', questionIndex: 0, answer: 'Blue' }), error => error.code === 'async_question_not_current');
  f.workspace.addItem(f.agent, { id: 'question-message', type: 'agentMessage', text: '', questions: [{ title: 'Changed question', options: ['A different choice'] }] }, 'original-turn');
  finishCapture(); await pending;
  assert.equal(f.calls.length, 0);
});

test('capture cannot offer a second answer while the exact native reply is in flight or uncertain', async () => {
  for (const state of ['submitting', 'unconfirmed', 'submitted']) {
    const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
    const context = currentAsyncQuestion(f.agent, 'question-message', 0);
    setAsyncQuestionDelivery(context, state);
    const question = f.workspace.snapshot().agents[0].messages[0].nativeQuestions[0];
    assert.equal(question.savedCardId, f.card().id); assert.equal(question.answerState, state);
    await assert.rejects(f.workspace.answerMessageQuestion('worker', { messageId: 'question-message', questionIndex: 0, answer: 'Duplicate' }));
    assert.equal(f.calls.length, 0);
  }
});

test('native reply observed during saved-answer context loading prevents a second write', async () => {
  const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
  const context = currentAsyncQuestion(f.agent, 'question-message', 0);
  f.workspace.instructionContext = async () => { setAsyncQuestionDelivery(context, 'submitted'); return {}; };
  await assert.rejects(f.workspace.answerMessageQuestion('worker', { messageId: 'question-message', questionIndex: 0, answer: 'Duplicate' }));
  assert.equal(f.calls.length, 0);
  assert.equal(f.card().delivery, 'submitted', 'only exact observed native metadata records acceptance');
});

test('inline saved replies preserve limits, dismissal and ownership/native/handoff gates', async () => {
  for (const setup of [f => { f.agent.canSend = false; }, f => { f.agent.questions = [{ id: 'manual-request', method: 'item/commandExecution/requestApproval', params: {} }]; }, f => { f.workspace.restoring = true; }, f => { f.workspace.summaryJobs.set('worker', {}); }, f => { f.card().state = 'closed'; }, f => { f.agent.cwd = '/other-project'; f.workspace.questionCards.list = async () => []; }]) {
    const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker'); setup(f);
    await assert.rejects(f.workspace.answerMessageQuestion('worker', { messageId: 'question-message', questionIndex: 0, answer: 'Green' }));
    assert.equal(f.calls.length, 0);
  }
  const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
  await assert.rejects(f.workspace.answerMessageQuestion('worker', { messageId: 'question-message', questionIndex: 0, answer: 'x'.repeat(8001) }), error => error.code === 'invalid_question_card_answer');
  assert.equal(f.calls.length, 0);
});


test('wording changes during saved-answer context loading reject before native write', async () => {
  const f = fixture(); f.emit(); await f.workspace.refreshQuestionCards('worker');
  f.workspace.instructionContext = async () => {
    f.workspace.addItem(f.agent, { id: 'question-message', type: 'agentMessage', text: '', questions: [{ title: 'Review a new scope', options: ['A different choice'] }] }, 'original-turn');
    return {};
  };
  await assert.rejects(f.workspace.answerMessageQuestion('worker', { messageId: 'question-message', questionIndex: 0, answer: 'Old choice' }), error => error.code === 'native_input_not_sent');
  assert.equal(f.calls.length, 0); assert.equal(f.card().delivery, 'pending');
});
