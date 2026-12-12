import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const source = await readFile(new URL('../src/persistent-question-cards.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
}).outputText;
function components(hooks = {}) {
  const exports = {};
  new Function('require', 'exports', compiled)(name => {
    assert.equal(name, 'react');
    return { ...React, default: React, ...hooks };
  }, exports);
  return exports;
}
const { PersistentQuestionCards } = components();
const card = (values = {}) => ({
  id: 'test-q-123', threadId: 'worker-one', turnId: 'finished-turn', messageId: 'question-message', questionIndex: 2,
  title: 'Choose the remaining test scope.', options: ['One selected test', 'All selected tests'], delivery: 'pending', ...values,
});
const section = props => renderToStaticMarkup(React.createElement(PersistentQuestionCards, { answer: async () => ({ accepted: true }), dismiss: async () => ({}), ...props }));
function descendants(node, predicate) {
  if (!React.isValidElement(node)) return [];
  return [...(predicate(node) ? [node] : []), ...React.Children.toArray(node.props.children).flatMap(child => descendants(child, predicate))];
}
const event = () => ({ preventDefault() {} });
function fixture(extra = {}) {
  const slots = [], calls = [], dismissals = [];
  let cursor = 0;
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current: initial };
      return slots[index];
    },
  };
  const { PersistentQuestionCardItem } = components(hooks);
  const props = {
    card: card(),
    answer: async (...args) => { calls.push(args); return { accepted: true }; },
    dismiss: async id => { dismissals.push(id); return {}; },
    ...extra,
  };
  const f = {
    props, calls, dismissals,
    render() { cursor = 0; return PersistentQuestionCardItem(props); },
    find(predicate) { const result = descendants(f.render(), predicate)[0]; assert.ok(result, 'expected rendered control'); return result; },
    draft(text) { f.find(node => node.type === 'textarea').props.onChange({ target: { value: text } }); },
    form() { return f.find(node => node.type === 'form'); },
    button(label) { return f.find(node => node.type === 'button' && node.props.children === label); },
    html() { return renderToStaticMarkup(f.render()); },
  };
  return f;
}

test('a retained completed-turn card remains answerable with full question and explicit choices', () => {
  const calls = [];
  const html = section({ cards: [card({ title: 'Needed: Choose a test scope.\nWhy: The remaining tests need a defined target.' })], answer: async (...args) => { calls.push(args); return { accepted: true }; } });
  assert.match(html, /aria-label="Unanswered questions"/);
  assert.match(html, /Needed: Choose a test scope/);
  assert.match(html, /Why: The remaining tests need a defined target/);
  assert.match(html, /One selected test/); assert.match(html, /All selected tests/);
  assert.match(html, /<textarea[^>]+maxLength="8000"|<textarea[^>]+maxlength="8000"/);
  assert.match(html, />Send answer<\/button>/); assert.match(html, />Dismiss question<\/button>/);
  assert.doesNotMatch(html, /aria-pressed="true"/);
  assert.deepEqual(calls, [], 'rendering a restored question sends no input');
});

test('an option selects draft text without sending or dismissing the question', () => {
  const f = fixture();
  f.button('All selected tests').props.onClick();
  assert.equal(f.find(node => node.type === 'textarea').props.value, 'All selected tests');
  assert.equal(f.button('All selected tests').props['aria-pressed'], true);
  assert.deepEqual(f.calls, []); assert.deepEqual(f.dismissals, []);
});

test('Send delivers only the exact card ID and user draft once, including a double submit', async () => {
  let finish;
  const calls = [];
  const f = fixture({ answer: (...args) => { calls.push(args); return new Promise(resolve => { finish = resolve; }); } });
  f.draft('Run one selected test.');
  const form = f.form();
  const sent = form.props.onSubmit(event());
  await form.props.onSubmit(event());
  assert.deepEqual(calls, [['test-q-123', 'Run one selected test.']]);
  assert.match(f.html(), /An answer is being sent/);
  assert.equal(f.button('Dismiss question').props.disabled, true);
  finish({ accepted: true }); await sent;
  assert.match(f.html(), /accepted as chat input/);
  assert.match(f.html(), /worker must still process it and update the task/);
  assert.doesNotMatch(f.html(), /<form|<textarea/);
  await form.props.onSubmit(event());
  assert.equal(calls.length, 1, 'accepted input cannot be replayed through a stale handler');
});

test('a known pre-delivery rejection retains editable text for a corrected explicit retry', async () => {
  let count = 0;
  const f = fixture({ answer: async () => {
    if (++count === 1) throw Object.assign(new Error('Restore the connection before sending.'), { code: 'native_input_not_sent' });
    return { accepted: true };
  } });
  f.draft('Keep the selected scope.');
  await f.form().props.onSubmit(event());
  assert.equal(f.find(node => node.type === 'textarea').props.value, 'Keep the selected scope.');
  assert.match(f.html(), /Restore the connection before sending/);
  f.draft('Use only the selected test host.');
  await f.form().props.onSubmit(event());
  assert.equal(count, 2);
  assert.match(f.html(), /accepted as chat input/);
});

test('an uncertain send preserves draft and prevents replay after any snapshot refresh', async () => {
  const calls = [];
  const f = fixture({ answer: async (...args) => { calls.push(args); throw new Error('Connection closed.'); } });
  f.draft('Use the current reviewed scope.');
  const form = f.form();
  await form.props.onSubmit(event());
  f.props.card = { ...f.props.card };
  assert.match(f.html(), /Answer delivery is unconfirmed/);
  assert.match(f.html(), /Use the current reviewed scope/);
  assert.match(f.html(), /Connection closed/);
  assert.doesNotMatch(f.html(), /<form|<textarea/);
  await form.props.onSubmit(event());
  assert.equal(calls.length, 1);
});

test('persisted submitting, submitted and unconfirmed delivery states render read-only after remount', () => {
  for (const delivery of ['submitting', 'submitted', 'unconfirmed']) {
    const html = section({ cards: [card({ delivery })] });
    assert.doesNotMatch(html, /<form|<textarea|>Send answer</);
    assert.match(html, /role="status"/);
  }
});

test('empty, closed and explicitly dismissed card lists do not recreate questions', () => {
  for (const props of [{}, { cards: [] }, { cards: [card({ state: 'closed' })] }, { cards: [card()], inputs: { '["worker-one","test-q-123"]': { draft: '', dismissed: true } } }]) {
    assert.equal(section(props), '');
  }
  assert.match(section({ error: 'Beads is unavailable; retained questions could not be loaded.' }), /role="alert"/);
});

test('dismissal is explicit, closes only the selected record and sends no native answer', async () => {
  let finish;
  const dismissals = [];
  const f = fixture({ dismiss: id => { dismissals.push(id); return new Promise(resolve => { finish = resolve; }); } });
  const button = f.button('Dismiss question');
  button.props.onClick(); button.props.onClick();
  assert.deepEqual(dismissals, ['test-q-123']); assert.deepEqual(f.calls, []);
  assert.match(f.html(), /does not answer or cancel a native approval/);
  finish({}); await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.render(), null);
});

test('failed dismissal leaves the recorded question and answer draft visible', async () => {
  const f = fixture({ dismiss: async () => { throw new Error('The task write failed.'); } });
  f.draft('Preserve this unsent text.');
  f.button('Dismiss question').props.onClick(); await new Promise(resolve => setImmediate(resolve));
  assert.match(f.html(), /The task write failed/);
  assert.equal(f.find(node => node.type === 'textarea').props.value, 'Preserve this unsent text.');
  assert.equal(f.button('Dismiss question').props.disabled, false);
});

test('a native request or handoff guard disables Send but preserves drafting and separate dismissal', async () => {
  const f = fixture({ disabledReason: 'Answer the current native request first.' });
  f.draft('Draft a later reply.');
  assert.equal(f.button('Send answer').props.disabled, true);
  assert.equal(f.button('Dismiss question').props.disabled, false);
  await f.form().props.onSubmit(event());
  assert.deepEqual(f.calls, []);
  assert.match(f.html(), /Answer the current native request first/);
});

test('blank and oversized draft values never reach the worker', async () => {
  const f = fixture();
  for (const value of ['   ', 'x'.repeat(8001)]) {
    f.draft(value);
    assert.equal(f.button('Send answer').props.disabled, true);
    await f.form().props.onSubmit(event());
  }
  assert.deepEqual(f.calls, []);
});

test('question text and options remain escaped literal text', () => {
  const html = section({ cards: [card({ title: '<script>literal question</script>', options: ['<img src=x onerror=alert(1)>', '[not a link](javascript:alert(1))'] })] });
  assert.match(html, /&lt;script&gt;literal question/);
  assert.match(html, /&lt;img src=x/);
  assert.doesNotMatch(html, /<script|<img|<a /);
});

test('browser-memory inputs retain the exact card draft and delivery latch across remounts', async () => {
  const saved = { draft: 'Answer retained before switching tabs.' };
  const f = fixture({ input: saved, changeInput: patch => Object.assign(saved, patch) });
  await f.form().props.onSubmit(event());
  assert.equal(saved.delivery, 'submitted');
  const remounted = fixture({ input: saved });
  assert.match(remounted.html(), /accepted as chat input/);
  assert.match(remounted.html(), /Answer retained before switching tabs/);
  assert.doesNotMatch(remounted.html(), /<form|<textarea/);
  const otherWorker = section({ cards: [card({ threadId: 'worker-two' })], inputs: { '["worker-one","test-q-123"]': saved } });
  assert.doesNotMatch(otherWorker, /Answer retained before switching tabs/);
  assert.match(otherWorker, /<textarea/);
});

// Exercise the App's actual request identity expression, including tab changes.
const appSource = await readFile(new URL('../src/main.tsx', import.meta.url), 'utf8');
const revealExpression = appSource.slice(appSource.indexOf('  const overviewQuestionIds ='), appSource.indexOf('  const nativeWorkers ='));
assert.match(revealExpression, /const overviewQuestionKey =/);
const revealIdentity = new Function('active', 'questionCardInputs', 'activeOwnStatus', ts.transpileModule(revealExpression, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText + '\nreturn overviewQuestionKey;');

test('selected worker and exact retained questions drive sidebar reveal without snapshot churn', () => {
  const worker = { id: 'worker-one', questions: [], questionCards: [card()] };
  const identity = revealIdentity(worker, {}, 'idle');
  assert.ok(identity);
  assert.equal(revealIdentity({ ...worker, name: 'Updated name', questionCards: [{ ...card() }] }, {}, 'running'), identity);
  const other = { ...worker, id: 'worker-two', questionCards: [card({ id: 'other-card', threadId: 'worker-two' })] };
  assert.notEqual(revealIdentity(other, {}, 'idle'), identity);
  assert.equal(revealIdentity(worker, {}, 'idle'), identity, 'returning to the original tab restores its exact identity');
  assert.notEqual(revealIdentity({ ...worker, questionCards: [card(), card({ id: 'new-card' })] }, {}, 'idle'), identity);
  assert.equal(revealIdentity({ ...worker, questionCards: [card({ id: 'new-card' }), card()] }, {}, 'idle'),
    revealIdentity({ ...worker, questionCards: [card(), card({ id: 'new-card' })] }, {}, 'idle'));
});

test('closed and explicitly dismissed questions do not request reveal; native waits and load errors remain discoverable', () => {
  const worker = { id: 'worker-one', questions: [], questionCards: [] };
  assert.equal(revealIdentity(worker, {}, 'idle'), undefined);
  assert.equal(revealIdentity({ ...worker, questionCards: [card({ state: 'closed' })] }, {}, 'idle'), undefined);
  assert.equal(revealIdentity({ ...worker, questionCards: [card()] }, { '["worker-one","test-q-123"]': { draft: '', dismissed: true } }, 'idle'), undefined);
  assert.ok(revealIdentity({ ...worker, questionCardsError: 'Question records unavailable.' }, {}, 'idle'));
  assert.ok(revealIdentity(worker, {}, 'attention'));
  const native = { ...worker, questions: [{ id: 'native-request', reviewToken: 'review-one' }] };
  assert.ok(revealIdentity(native, {}, 'attention'));
  assert.notEqual(revealIdentity(native, {}, 'attention'), revealIdentity({ ...native, questions: [{ id: 'native-request', reviewToken: 'review-two' }] }, {}, 'attention'));
});

test('worker sidebar passes the stable identity and mobile layout gate to its existing sections', () => {
  assert.match(appSource, /<OverviewSections[^>]*compact=\{compactLayout\}[^>]*revealSection="questions"[^>]*revealKey=\{overviewQuestionKey\}/);
});
