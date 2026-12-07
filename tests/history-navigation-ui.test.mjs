import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const source = await readFile(new URL('../src/history-navigation.tsx', import.meta.url), 'utf8');
const ast = ts.createSourceFile('history-navigation.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const component = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'HistoryNavigation');
const compiled = ts.transpileModule(component.getText(ast).replace(/^export /, ''), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React }
}).outputText;
const tick = () => new Promise(resolve => setImmediate(resolve));
const result = patch => ({ history: { pagesRead: 1, addedMessages: 2, addedConversationMessages: 2, hasMore: true, limitReached: false, ...patch } });
function fixture(load = async () => result()) {
  const slots = [], effects = [];
  let cursor = 0;
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }];
    },
    useRef(initial) { const index = cursor++; if (!(index in slots)) slots[index] = { current: initial }; return slots[index]; },
    useEffect(effect) { const index = cursor++; if (!(index in slots)) { slots[index] = {}; effects.push(() => { slots[index].cleanup = effect(); }); } }
  };
  const Component = new Function('React', 'useState', 'useRef', 'useEffect', compiled + '\nreturn HistoryNavigation;')(
    React, hooks.useState, hooks.useRef, hooks.useEffect
  );
  const props = { cursor: 'page-1', load };
  const f = {
    props,
    render() { cursor = 0; const element = Component(props); effects.splice(0).forEach(effect => effect()); return element; },
    html() { return renderToStaticMarkup(f.render()); },
    button() { return React.Children.toArray(f.render()?.props.children).find(child => child.type === 'button'); },
    unmount() { slots.forEach(slot => slot?.cleanup?.()); }
  };
  return f;
}

test('loading is an explicit single click and feedback distinguishes real earlier dialogue from transport', async () => {
  const calls = [];
  let finish;
  const f = fixture(cursor => { calls.push(cursor); return new Promise(resolve => { finish = resolve; }); });
  const button = f.button();
  assert.equal(button.props.type, 'button'); assert.deepEqual(calls, [], 'rendering does not read or start native work');
  button.props.onClick(); button.props.onClick();
  assert.deepEqual(calls, ['page-1'], 'the synchronous pending gate blocks double taps');
  assert.equal(f.button().props.disabled, true); assert.match(f.html(), /Loading earlier history/);
  finish(result()); await tick();
  assert.match(f.html(), /Loaded 2 earlier conversation messages/);
  assert.equal(f.button().props.disabled, true, 'the completed cursor cannot be reused while its snapshot is still arriving');
  f.props.cursor = 'page-2';
  assert.equal(f.button().props.disabled, false);
});

test('bounded invisible pages explain how to continue and actual exhaustion removes the control', async () => {
  let reads = 0;
  const f = fixture(async () => ++reads === 1
    ? result({ pagesRead: 50, addedMessages: 100, addedConversationMessages: 0, limitReached: true })
    : result({ addedMessages: 1, addedConversationMessages: 1, hasMore: false }));
  f.button().props.onClick(); await tick(); f.props.cursor = 'page-51';
  assert.match(f.html(), /Checked 50 history pages containing no earlier conversation messages/);
  assert.match(f.html(), /Load earlier again to continue/); assert.equal(f.button().props.disabled, false);
  f.button().props.onClick(); await tick();
  assert.equal(f.button(), undefined, 'the result can hide an exhausted control before its SSE cursor update arrives');
  f.props.cursor = null;
  assert.match(f.html(), /Loaded 1 earlier conversation message/);
  assert.match(f.html(), /Reached the beginning of available history/);
  assert.equal(reads, 2);
});

test('history failures remain visible and retry requires another explicit click', async () => {
  let reads = 0;
  const f = fixture(async () => { reads++; throw new Error('Native history unavailable <script>'); });
  f.button().props.onClick(); await tick();
  assert.match(f.html(), /role="alert"/); assert.match(f.html(), /Native history unavailable &lt;script&gt;/);
  assert.equal(f.button().props.disabled, false); await tick(); assert.equal(reads, 1, 'no automatic retry');
  f.button().props.onClick(); await tick(); assert.equal(reads, 2);
});

test('no cursor means no misleading initial control and unmount cannot write a late result into another chat', async () => {
  let finish;
  const f = fixture(() => new Promise(resolve => { finish = resolve; }));
  f.props.cursor = null; assert.equal(f.render(), null);
  f.props.cursor = 'page-1'; f.button().props.onClick(); f.unmount();
  finish(result()); await tick();
  const other = fixture(); other.props.cursor = 'different-chat-page';
  assert.doesNotMatch(other.html(), /Loaded |Reached the beginning/);
  assert.equal(other.button().props.disabled, false);
});
