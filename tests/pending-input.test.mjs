import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
async function componentUrl(name) {
  const source = await readFile(new URL(`../src/${name}.tsx`, import.meta.url), 'utf8');
  let compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React } }).outputText;
  for (const match of [...compiled.matchAll(/from ['"]([^'"]+)['"]/g)]) {
    const specifier = match[1];
    const url = specifier.startsWith('./') ? await componentUrl(specifier.slice(2)) : pathToFileURL(require.resolve(specifier)).href;
    compiled = compiled.replace(match[0], `from '${url}'`);
  }
  return 'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64');
}
const { PendingInput, createInputId } = await import(await componentUrl('pending-input'));
const id = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const render = (receipt, messages = []) => renderToStaticMarkup(React.createElement(PendingInput, { receipt, messages }));
const receipt = state => ({ state, at: 1, input: { messageId: id, text: 'Keep <script>literal</script>\n\n**this follow-up**.', imageCount: 1 } });

test('Claude sending feedback is visible before a native receipt and never becomes transcript or model confirmation', () => {
  const current = receipt('sending'), original = structuredClone(current);
  const html = render(current);
  assert.match(html, /Sending…/); assert.match(html, /<strong>this follow-up<\/strong>/);
  assert.match(html, /1 attached image/); assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>|data-native-item-id|Received by Claude/);
  assert.match(render(receipt('queued')), /Queued for Claude/);
  assert.match(render(receipt('unconfirmed')), /Input not confirmed/);
  assert.deepEqual(current, original);
});

test('only the exact native input replaces its local preview, including native events arriving before HTTP acknowledgement', () => {
  for (const state of ['sending', 'queued', 'unconfirmed']) {
    assert.equal(render(receipt(state), [{ nativeMessageId: id }]), '');
    assert.match(render(receipt(state), [{ nativeMessageId: 'earlier-input', text: receipt(state).input.text }]), /Submitted message/);
  }
  assert.equal(render(undefined), ''); assert.equal(render({ state: 'sending', at: 1 }), '');
  const imageOnly = receipt('sending'); imageOnly.input.text = ''; imageOnly.input.imageCount = 2;
  assert.match(render(imageOnly), /2 attached images/);
});

test('composer publishes its exact preview before a delayed HTTP response and keeps newer drafts and other chats', async () => {
  const source = await readFile(new URL('../src/main.tsx', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('main.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let sendNode;
  const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'send') sendNode = node.initializer; ts.forEachChild(node, visit); }; visit(ast);
  const statusSource = await readFile(new URL('../src/worker-status.tsx', import.meta.url), 'utf8');
  const statusAst = ts.createSourceFile('worker-status.tsx', statusSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const statusFunction = statusAst.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'sendWithReceipt');
  const statusCode = ts.transpileModule(statusFunction.getText(statusAst).replace('export ', '') + '\nreturn sendWithReceipt;', {}).outputText;
  const sendWithReceipt = new Function(statusCode)();
  let release, inputs = {}, drafts = { one: 'First input', other: 'Other draft' }, busy;
  const environment = {
    active: { id: 'one', provider: 'claude' }, readyToSend: true, draftText: 'First input', draftImages: [], createInputId: () => id,
    sendWithReceipt, setBusy: value => { busy = value; }, setError() {}, setReceipts: update => { inputs = update(inputs); },
    api: (path, data) => { assert.equal(path, 'agents/one/message'); assert.equal(data.clientMessageId, id); return new Promise(resolve => { release = resolve; }); },
    setDrafts: update => { drafts = update(drafts); }, clearSubmittedDraft: (previous, key, text) => previous[key] === text ? { ...previous, [key]: '' } : previous,
    updateImages() {}, removeImageDrafts() {}
  };
  const code = ts.transpileModule('return (' + sendNode.getText(ast) + ');', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const send = new Function(...Object.keys(environment), code)(...Object.values(environment));
  const pending = send();
  assert.equal(inputs.one.state, 'sending'); assert.match(render(inputs.one), /First input/);
  assert.equal(drafts.one, 'First input'); assert.equal(busy, 'one');
  drafts.one = 'Newer draft'; release({ messageId: id }); await pending;
  assert.equal(inputs.one.state, 'queued'); assert.equal(drafts.one, 'Newer draft'); assert.equal(drafts.other, 'Other draft');
  assert.equal(render(inputs.one, [{ nativeMessageId: id }]), ''); assert.equal(busy, '');
});

test('native message identities use secure browser randomness without requiring HTTPS-only randomUUID', () => {
  for (let index = 0; index < 3; index++) assert.match(createInputId(), /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
});
