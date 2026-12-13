import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('./verify-deployed-background-activity.js', import.meta.url), 'utf8');
function fixture(options = {}) {
  const turnId = 'synthetic-check-turn', workerId = 'synthetic-worker';
  const input = { id: 'check-input', turnId, type: 'user', nativeType: 'userMessage', internalTaskPing: true, nativeTurnStatus: 'completed', text: 'Synthetic task check.' };
  const action = { id: 'check-action', turnId, type: 'activity', nativeType: 'commandExecution', nativeTurnStatus: 'completed', nativeToolOutcome: 'succeeded', state: 'completed', text: 'Retained synthetic action details.' };
  const ordinary = { id: 'ordinary-reply', turnId: 'ordinary-turn', type: 'assistant', text: 'An ordinary result must remain visible.' };
  const state = { agents: [{ id: workerId, provider: 'codex', role: 'worker', messages: [input, action, ordinary] }] };
  options.mutateInitial?.({ state, input, action, ordinary });
  const attributes = values => ({ getAttribute: name => values[name] ?? null });
  const ordinaryNode = { ...attributes({ 'data-native-item-id': ordinary.id, 'data-native-turn-id': ordinary.turnId }), getBoundingClientRect: () => ({ width: options.hiddenOrdinary ? 0 : 160, height: 40 }) };
  const leaked = attributes({ 'data-native-item-id': action.id, 'data-native-turn-id': action.turnId });
  const controls = [ordinaryNode, { type: 'question' }, { type: 'input' }];
  const focus = { type: 'retained-focus' }, disclosure = { open: true }, output = [], calls = [];
  let protectedReads = 0, selectedReads = 0;
  const tab = { closest: () => attributes({ 'data-worker-tab': options.changedWorker && ++selectedReads > 1 ? 'other-worker' : workerId }) };
  const chat = { scrollLeft: 17, scrollTop: 290, querySelectorAll(selector) {
    if (selector === '[data-native-item-id][data-native-turn-id]') return options.leakedAction ? [ordinaryNode, leaked] : [ordinaryNode];
    assert.equal(selector, '.message.user, .message.assistant'); return [ordinaryNode];
  }, querySelector(selector) { assert.equal(selector, 'details.activity-group[data-activity-origin="task-check"]'); return options.oldBucket ? {} : null; } };
  const panel = { querySelectorAll() { protectedReads++; return options.changedNodes && protectedReads > 1 ? [ordinaryNode, {}, controls[2]] : controls; } };
  const document = { activeElement: focus, querySelectorAll(selector) { assert.equal(selector, 'details'); return [disclosure]; }, querySelector(selector) {
    if (selector === '#agent-panel') return panel;
    if (selector === '#agent-panel > .conversation') return options.missingChat ? null : chat;
    assert.equal(selector, '.agent-tab[aria-selected="true"]'); return options.missingWorker ? null : tab;
  } };
  const window = { location: { protocol: options.http ? 'http:' : 'https:' }, scrollX: 11, scrollY: 123 };
  const run = () => vm.runInNewContext(options.noTurnId ? source : source.replace("})('REPLACE_WITH_EXISTING_COMPLETED_CHECK_TURN_ID');", "})('synthetic-check-turn');"), {
    document, window, AbortSignal: { timeout: value => { assert.equal(value, 10000); return 'bounded-read'; } },
    async fetch(path, request) {
      calls.push({ path, request });
      assert.equal(path, '/api/state'); assert.equal(request.method, 'GET'); assert.equal(request.credentials, 'same-origin'); assert.equal(request.redirect, 'error'); assert.equal(request.cache, 'no-store'); assert.equal(request.body, undefined);
      if (calls.length === 2) options.mutateSecond?.({ state, input, action, ordinary });
      return { status: options.unauthenticated ? 403 : 200, json: async () => structuredClone(state) };
    }, console: { log: row => output.push(JSON.parse(row)), error: row => output.push(JSON.parse(row)) }
  }, { timeout: 1000 });
  const preserved = () => {
    assert.equal(disclosure.open, true); assert.equal(window.scrollX, 11); assert.equal(window.scrollY, 123); assert.equal(chat.scrollLeft, 17); assert.equal(chat.scrollTop, 290); assert.equal(document.activeElement, focus);
    assert.deepEqual(state.agents[0].messages, [input, action, ordinary]);
  };
  return { run, preserved, output, calls, state };
}

test('deployed quiet-check verifier proves absence of selected status rows while raw state and ordinary messages remain', async () => {
  const f = fixture(); const result = await f.run();
  assert.equal(result.result, 'PASS'); assert.equal(result.retainedActions, 1);
  assert.equal(result.stateReads, 2); assert.equal(result.nativeInputSent, false); assert.equal(result.browserWrites, false);
  assert.match(result.scope, /no chat row or background bucket/); assert.match(result.scope, /Native execution and card submission are not verified/);
  assert.deepEqual(f.calls.map(row => row.path), ['/api/state', '/api/state']); f.preserved();
});

test('missing target, insecure origin and missing chat fail without a network or browser write', async () => {
  for (const options of [{ noTurnId: true }, { http: true }, { missingChat: true }, { missingWorker: true }]) {
    const f = fixture(options); await assert.rejects(f.run());
    assert.equal(f.output.at(-1).result, 'FAIL'); assert.equal(f.calls.length, 0); f.preserved();
  }
});

test('unsuitable native turn proof and authentication failures cannot claim silent status checks', async () => {
  for (const options of [
    { unauthenticated: true },
    { mutateInitial: ({ input }) => { input.internalTaskPing = 'true'; } },
    { mutateInitial: ({ action }) => { action.nativeTurnStatus = 'inProgress'; } },
    { mutateInitial: ({ action }) => { action.state = 'failed'; } },
    { mutateInitial: ({ action }) => { delete action.nativeToolOutcome; } },
    { mutateInitial: ({ action }) => { action.nativeToolOutcome = 'failed'; } },
    { mutateInitial: ({ input }) => { input.nativeQuestions = []; } },
    { mutateInitial: ({ action }) => { action.nativeType = 'fileChange'; } },
    { mutateInitial: ({ input }) => { input.type = 'assistant'; } },
    { mutateInitial: ({ action }) => { action.nativeQuestions = [{ title: 'A real question stays visible.' }]; } }
  ]) {
    const f = fixture(options); await assert.rejects(f.run());
    assert.equal(f.output.at(-1).result, 'FAIL'); assert.equal(f.calls.length, 1); f.preserved();
  }
});

test('a leaked status row, old bucket or fully hidden chat fails deployed DOM verification', async () => {
  for (const options of [{ leakedAction: true }, { oldBucket: true }, { hiddenOrdinary: true }]) {
    const f = fixture(options); await assert.rejects(f.run());
    assert.equal(f.output.at(-1).result, 'FAIL'); f.preserved();
  }
});

test('native state changes, worker switches and replaced controls fail instead of claiming preservation', async () => {
  for (const options of [
    { changedWorker: true }, { changedNodes: true },
    { mutateSecond: ({ action }) => { action.text = 'Changed actual result.'; } },
    { mutateSecond: ({ ordinary }) => { ordinary.text = 'Changed ordinary result.'; } }
  ]) {
    const f = fixture(options); await assert.rejects(f.run());
    assert.equal(f.output.at(-1).result, 'FAIL'); f.preserved();
  }
});

test('a status row introduced during the state read cannot escape the final DOM check', async () => {
  const options = { mutateSecond: () => { options.leakedAction = true; } };
  const f = fixture(options); await assert.rejects(f.run());
  assert.equal(f.output.at(-1).result, 'FAIL'); assert.equal(f.calls.length, 2); f.preserved();
});

test('deployed verifier output excludes actual command text, input content and native IDs', async () => {
  const f = fixture(); await f.run();
  assert.doesNotMatch(JSON.stringify(f.output), /Retained synthetic action details|Synthetic task check|synthetic-worker|synthetic-check-turn/);
  assert.doesNotMatch(source, /\.click\(|\.focus\(|scrollTo\(|\.open\s*=(?!=)/);
});
