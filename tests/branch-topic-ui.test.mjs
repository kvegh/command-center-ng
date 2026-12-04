import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = await readFile(new URL('../src/branch-topic-dialog.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React } }).outputText
  .replace(/from ['"]react['"]/, `from '${pathToFileURL(require.resolve('react')).href}'`);
const { branchTopicContext, validBranchTopic, BranchTopicDialog, BranchTopicForm } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
const message = (id, type, text, branchable = false) => ({ id, turnId: 'turn-' + id, type, text, branchable, state: 'completed' });
const sourceChat = () => ({ id: 'source-a', name: 'Example project', cwd: '/example/project', provider: 'claude', messages: [
  message('before', 'user', 'Inspect the existing login behavior.'),
  message('selected', 'assistant', '## Login recovery\nKeep authentication.\n\n## Mobile layout\nKeep scrolling.\n```sh\n# Never a suggested command\n```'),
  message('later', 'user', 'A later topic must stay outside the branch.'),
  message('later-reply', 'assistant', '# Future topic', true)
] });
const context = () => { const chat = sourceChat(); chat.messages[1].branchable = true; return branchTopicContext(chat, 'selected'); };
function nodes(value) {
  if (Array.isArray(value)) return value.flatMap(nodes);
  return React.isValidElement(value) ? [value, ...nodes(value.props.children)] : [];
}
function form(overrides = {}) {
  const calls = [];
  const props = { context: context(), topic: 'Login recovery', change: value => calls.push(['change', value]), busy: false, error: '',
    submit: async value => calls.push(['submit', value]), dismiss: () => calls.push(['dismiss']), ...overrides };
  const element = BranchTopicForm(props);
  return { calls, props, element, tree: nodes(element), html: renderToStaticMarkup(element) };
}
function dialog(overrides = {}) {
  let element;
  const calls = [];
  const props = { context: context(), disabled: false, create: async (id, data) => { calls.push(['create', id, data]); return { id: 'new-child' }; },
    created: (id, warning) => calls.push(['created', id, warning]), dismiss: () => calls.push(['dismiss']), ...overrides };
  function Capture() { element = BranchTopicDialog(props); return null; }
  renderToStaticMarkup(React.createElement(Capture));
  return { element, calls, form: nodes(element).find(node => node.type === BranchTopicForm), props };
}

test('topic candidates and captured project context come only from the selected reply and prior conversation', () => {
  const chat = sourceChat(); chat.messages[1].branchable = true;
  const before = structuredClone(chat), result = branchTopicContext(chat, 'selected');
  assert.deepEqual(result.topics.slice(0, 2), ['Login recovery', 'Mobile layout']);
  assert.equal(result.sourceId, 'source-a'); assert.equal(result.lastTurnId, 'turn-selected'); assert.equal(result.provider, 'claude');
  assert.equal(result.cwd, '/example/project'); assert.equal(result.sourceName, 'Example project');
  assert.ok(result.topics.every(topic => topic.length <= 60));
  assert.doesNotMatch(JSON.stringify(result), /Future topic|later topic/i);
  assert.doesNotMatch(JSON.stringify(result.topics), /suggested command/i);
  assert.deepEqual(chat, before);
  chat.messages[0].text = 'Changed parent'; chat.messages[1].text = 'Changed reply'; chat.id = 'different-source';
  assert.equal(result.sourceId, 'source-a'); assert.match(result.reply, /Login recovery/);
});

test('topic context requires the exact completed branchable assistant reply', () => {
  const chat = sourceChat();
  assert.equal(branchTopicContext(chat, 'selected'), null);
  chat.messages[1].branchable = true; chat.messages[1].state = 'inProgress';
  assert.equal(branchTopicContext(chat, 'selected'), null);
  assert.equal(branchTopicContext(chat, 'missing'), null); assert.equal(branchTopicContext(chat, 'before'), null);
});

test('topic names are short, editable plain text and cannot contain control characters', () => {
  for (const value of ['Login recovery', '  Mobile layout  ', 'Český název', '<literal topic>']) assert.equal(validBranchTopic(value), true);
  for (const value of ['', ' ', 'a'.repeat(61), 'Login\nrecovery', 'Login\u0000recovery', 'Login\u202erecovery', 'Login\u2028recovery', 'Login\u2029recovery', 'Login\ud800recovery']) assert.equal(validBranchTopic(value), false);
});

test('the popup form shows separate candidates, an editable title and the acknowledgement-only behavior', async () => {
  const f = form();
  assert.deepEqual(f.calls, []); assert.match(f.html, /Suggested topics/); assert.match(f.html, /Short topic name/);
  assert.match(f.html, /Branch Login recovery/); assert.match(f.html, /This is a branch chat for Login recovery/);
  assert.match(f.html, /wait for your direction/); assert.match(f.html, /Example project · Claude/); assert.match(f.html, /\/example\/project/);
  const radio = f.tree.find(node => node.type === 'input' && node.props.value === 'Mobile layout');
  radio.props.onChange(); assert.deepEqual(f.calls, [['change', 'Mobile layout']]);
  const input = f.tree.find(node => node.type === 'input' && node.props.id === 'branch-topic-name');
  input.props.onChange({ target: { value: 'Login timeout' } }); assert.deepEqual(f.calls.at(-1), ['change', 'Login timeout']);
  await f.element.props.onSubmit({ preventDefault() {} }); assert.deepEqual(f.calls.at(-1), ['submit', 'Login recovery']);
});

test('cancel and unavailable or incomplete forms never request a branch', async () => {
  const f = form(); f.tree.find(node => node.type === 'button' && node.props.type === 'button').props.onClick();
  assert.deepEqual(f.calls, [['dismiss']]);
  for (const value of [{ busy: true }, { disabled: true }, { topic: '' }, { topic: 'a'.repeat(61) }]) {
    const unavailable = form(value);
    await unavailable.element.props.onSubmit({ preventDefault() {} }); assert.deepEqual(unavailable.calls, []);
    assert.equal(unavailable.tree.find(node => node.type === 'button' && node.props.type === 'submit').props.disabled, true);
  }
  const d = dialog(); d.element.props.onCancel({ preventDefault() { assert.fail('idle dialog should cancel'); } });
  assert.deepEqual(d.calls, [['dismiss']]);
});

test('confirmation binds the captured source and cutoff and prevents duplicate creates while pending', async () => {
  let finish;
  const d = dialog({ create: (id, data) => { d.calls.push(['create', id, data]); return new Promise(resolve => { finish = resolve; }); } });
  assert.deepEqual(d.calls, []);
  const first = d.form.props.submit('  Login recovery  '), second = d.form.props.submit('Mobile layout');
  await second;
  assert.deepEqual(d.calls, [['create', 'source-a', { lastTurnId: 'turn-selected', topic: 'Login recovery' }]]);
  let prevented = false; d.element.props.onCancel({ preventDefault() { prevented = true; } }); assert.equal(prevented, true);
  finish({ id: 'new-child' }); await first;
  assert.deepEqual(d.calls.slice(1), [['dismiss'], ['created', 'new-child', undefined]]);
});

test('a created child is selected even if its acknowledgement setup returns a warning', async () => {
  const d = dialog({ create: async () => ({ id: 'existing-child', warning: 'Branch exists; check acknowledgement delivery.' }) });
  await d.form.props.submit('Login recovery');
  assert.deepEqual(d.calls, [['dismiss'], ['created', 'existing-child', 'Branch exists; check acknowledgement delivery.']]);
});

test('errors preserve editable input and do not select a child or retry automatically', async () => {
  const d = dialog({ create: async () => { d.calls.push(['attempt']); throw new Error('Check the existing branch before retrying.'); } });
  await d.form.props.submit('Login recovery');
  assert.deepEqual(d.calls, [['attempt']]);
  const guidance = 'Branch creation was not confirmed; a child may already exist. Check open tabs or native chats before trying again.';
  const f = form({ topic: 'Login recovery', error: guidance + ' Network request failed.' });
  assert.match(f.html, /role="alert"/); assert.match(f.html, /value="Login recovery"/);
  assert.match(f.html, /a child may already exist/); assert.match(f.html, /Check open tabs or native chats before trying again/);
  assert.match(f.html, /Network request failed/);
  assert.ok(source.includes("setError('" + guidance + " ' + (problem as Error).message)"), 'unknown creation failures include duplicate-prevention guidance beside the actual error');
  assert.equal(f.tree.find(node => node.type === 'button' && node.props.type === 'submit').props.disabled, false);
});

test('context, topic and reply text are escaped rather than interpreted as markup', () => {
  const f = form({ topic: '<script>topic</script>', context: { ...context(), sourceName: '<img src=x>', cwd: '/example/<b>project</b>', reply: '<script>never run</script>' } });
  assert.match(f.html, /&lt;script&gt;topic/); assert.match(f.html, /&lt;img src=x&gt;/); assert.match(f.html, /&lt;script&gt;never run/);
  assert.doesNotMatch(f.html, /<script|<img|<b>/);
});

test('main opens topic selection before per-reply forking and leaves composer Branch chat unchanged', async () => {
  const main = await readFile(new URL('../src/main.tsx', import.meta.url), 'utf8');
  assert.match(main, /onClick=\{\(\) => setBranchTopic\(branchTopicContext\(/);
  assert.doesNotMatch(main, /navigate\('fork', \{ lastTurnId: message\.turnId \}\)/);
  assert.match(main, /create=\{\(sourceId, data\) => api\(`agents\/\$\{sourceId\}\/fork`, data\)\}/);
  assert.match(main, /onClick=\{\(\) => void navigate\('fork'\)\}/);
  assert.match(main, /blocked: !!\(dialog \|\| branchTopic/);
  assert.match(main, /if \(!update\.pending[^\n]*\|\| branchTopic/);
});
