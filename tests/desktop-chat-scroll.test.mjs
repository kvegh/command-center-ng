import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const helperSource = await readFile(new URL('../src/desktop-chat-scroll.ts', import.meta.url), 'utf8');
const helperCode = ts.transpileModule(helperSource, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { DesktopChatScrollIntent } = await import(`data:text/javascript;base64,${Buffer.from(helperCode).toString('base64')}`);

const source = await readFile(new URL('../src/main.tsx', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let conversation, restore, noteDirection, endPointer;
const visit = node => {
  if (ts.isJsxOpeningElement(node) && node.attributes.properties.some(attribute =>
    ts.isJsxAttribute(attribute) && attribute.name.text === 'className' && attribute.initializer?.text === 'conversation')) conversation = node;
  if (ts.isCallExpression(node) && node.expression.getText(ast) === 'useLayoutEffect'
    && node.arguments[0]?.getText(ast).includes('node.scrollTop')) restore = node.arguments[0];
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'endDesktopScrollPointer') endPointer = node.initializer;
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'noteDesktopScrollDirection') noteDirection = node.initializer;
  ts.forEachChild(node, visit);
};
visit(ast);
function evaluate(expression, scope) {
  const code = ts.transpileModule(`return (${expression.getText(ast)});`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(scope), code)(...Object.values(scope));
}
function harness() {
  let height = 1200, clientHeight = 600, top = 600;
  // Model the browser's bounded scrollTop, not an impossible top=scrollHeight.
  const node = {
    get clientHeight() { return clientHeight; },
    set clientHeight(value) { clientHeight = value; top = Math.min(top, Math.max(0, height - clientHeight)); },
    clientWidth: 780, clientLeft: 0,
    getBoundingClientRect() { return { left: 0, right: 800 }; },
    get scrollHeight() { return height; },
    set scrollHeight(value) { height = value; top = Math.min(top, Math.max(0, height - this.clientHeight)); },
    get scrollTop() { return top; },
    set scrollTop(value) { top = Math.max(0, Math.min(value, height - this.clientHeight)); }
  };
  const scope = {
    compactLayout: false, scroll: { current: node }, active: { id: 'worker-a' },
    positions: { current: {} }, bottom: { current: {} }, previous: { current: 'worker-a' },
    nearBottom: { current: true }, desktopScrollIntent: { current: new DesktopChatScrollIntent() }, desktopScrollNeedsRestore: { current: false }, scheduleBrowserSave() {}
  };
  scope.desktopScrollIntent.current.reset(node);
  scope.noteDesktopScrollDirection = evaluate(noteDirection, scope);
  scope.endDesktopScrollPointer = evaluate(endPointer, scope);
  return {
    node, scope,
    event(name, values = {}) {
      const expression = conversation.attributes.properties.find(attribute => ts.isJsxAttribute(attribute) && attribute.name.text === name)?.initializer.expression;
      if (expression) evaluate(expression, scope)({ currentTarget: node, target: node, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, clientX: 790, ...values });
    },
    update() { evaluate(restore, scope)(); }
  };
}

test('a short upward scroll remains at its reading position when actions arrive', () => {
  const chat = harness();
  chat.node.scrollTop = 580;
  chat.event('onScroll');
  chat.node.scrollHeight = 1300;
  chat.update();
  assert.equal(chat.node.scrollTop, 580, 'new activity must preserve even a short manual scroll up');
});


test('upward wheel input stops follow before its queued scroll event', () => {
  const chat = harness();
  chat.event('onWheelCapture', { deltaY: -20 });
  chat.node.scrollHeight = 1300;
  chat.update();
  assert.equal(chat.node.scrollTop, 600, 'streaming layout must not outrun the upward gesture');
  assert.equal(chat.scope.bottom.current['worker-a'], false);
  chat.node.scrollTop = 580; chat.event('onScroll');
  for (const height of [1400, 1500, 1650]) {
    chat.node.scrollHeight = height; chat.update();
    assert.equal(chat.node.scrollTop, 580, 'successive answer/action/question snapshots stay held');
  }
});

test('passive layout, anchoring and collapse scroll events cannot resume held output', () => {
  const chat = harness();
  chat.node.scrollTop = 400; chat.event('onScroll');
  // Shrinking a completed action list can clamp the viewport to the new end.
  chat.node.scrollHeight = 1000; chat.event('onScroll');
  assert.equal(chat.scope.nearBottom.current, false);
  chat.node.scrollHeight = 1300; chat.update();
  assert.equal(chat.node.scrollTop, 400);
  // A subsequent anchor adjustment can move down; it is still not user input.
  chat.node.scrollTop = 700; chat.event('onScroll');
  chat.node.scrollHeight = 1400; chat.update();
  assert.equal(chat.node.scrollTop, 700);
  assert.equal(chat.scope.bottom.current['worker-a'], false);
});

test('deliberately scrolling back to the end resumes following subsequent output', () => {
  const chat = harness();
  chat.node.scrollTop = 400; chat.event('onScroll');
  chat.event('onWheelCapture', { deltaY: 200 });
  chat.node.scrollTop = 600; chat.event('onScroll');
  assert.equal(chat.scope.nearBottom.current, true);
  assert.equal(chat.scope.bottom.current['worker-a'], true);
  chat.node.scrollHeight = 1350; chat.update();
  assert.equal(chat.node.scrollTop, 750);
});

test('keyboard reading gestures respect native inputs, interactive controls and shortcuts', () => {
  for (const key of ['ArrowUp', 'PageUp', 'Home', ' ']) {
    const chat = harness();
    chat.event('onKeyDownCapture', { key, shiftKey: key === ' ' });
    chat.node.scrollHeight = 1300; chat.update();
    assert.equal(chat.node.scrollTop, 600, key);
  }
  for (const values of [
    { key: 'Home', ctrlKey: true }, { key: 'ArrowUp', altKey: true }, { key: 'ArrowUp', metaKey: true },
    ...['textarea', 'input', 'button', 'summary'].map(tag => ({ key: 'ArrowUp', target: { closest: () => ({ tag }) } }))
  ]) {
    const chat = harness(); chat.event('onKeyDownCapture', values);
    chat.node.scrollHeight = 1300; chat.update();
    assert.equal(chat.node.scrollTop, 700, 'native input navigation must not alter conversation follow');
  }
});

test('the End key and an intentional scrollbar drag can resume held output', () => {
  for (const input of ['keyboard', 'scrollbar', 'touch']) {
    const chat = harness();
    chat.node.scrollTop = 400; chat.event('onScroll');
    if (input === 'keyboard') chat.event('onKeyDownCapture', { key: 'End' });
    else {
      chat.event('onPointerDownCapture', { clientY: 200, pointerType: input === 'touch' ? 'touch' : 'mouse' });
      chat.event('onPointerMoveCapture', { clientY: input === 'touch' ? 100 : 300 });
      chat.event('onPointerUpCapture');
    }
    chat.node.scrollTop = 600; chat.event('onScroll');
    chat.event('onPointerUpCapture');
    assert.equal(chat.scope.nearBottom.current, true, input);
    chat.node.scrollHeight = 1300; chat.update();
    assert.equal(chat.node.scrollTop, 700, input);
  }
});

test('compact page gestures and scrolling leave desktop preferences intact', () => {
  const chat = harness(); chat.scope.compactLayout = true;
  chat.event('onWheelCapture', { deltaY: -30 });
  chat.event('onKeyDownCapture', { key: 'Home' });
  chat.event('onPointerDownCapture', { clientY: 100, pointerType: 'touch' });
  chat.event('onPointerMoveCapture', { clientY: 200 });
  chat.node.scrollTop = 0; chat.event('onScroll');
  chat.update();
  assert.equal(chat.scope.nearBottom.current, true);
  assert.deepEqual(chat.scope.positions.current, {});
  assert.deepEqual(chat.scope.bottom.current, {});
  assert.equal(chat.node.scrollTop, 0);
});


test('multi-event native scrolling retains downward intent until the scroll ends', () => {
  for (const kind of ['wheel', 'keyboard', 'scrollbar-click', 'touch-cancel']) {
    const chat = harness(); chat.node.scrollTop = 100; chat.event('onScroll');
    if (kind === 'wheel') chat.event('onWheelCapture', { deltaY: 500 });
    else if (kind === 'keyboard') chat.event('onKeyDownCapture', { key: 'End' });
    else {
      chat.event('onPointerDownCapture', { clientY: 200, pointerType: kind === 'touch-cancel' ? 'touch' : 'mouse' });
      if (kind === 'touch-cancel') chat.event('onPointerMoveCapture', { clientY: 100 });
      else chat.node.scrollTop = 350; // Track clicks change the DOM before their queued scroll event.
      chat.event(kind === 'touch-cancel' ? 'onPointerCancelCapture' : 'onPointerUpCapture');
    }
    chat.node.scrollTop = 350; chat.event('onScroll');
    assert.equal(chat.scope.nearBottom.current, false, kind);
    chat.node.scrollTop = 600; chat.event('onScroll');
    assert.equal(chat.scope.nearBottom.current, true, kind);
    chat.event('onScrollEnd');
    chat.node.scrollHeight = 1400; chat.update();
    assert.equal(chat.node.scrollTop, 800, kind);
  }
});

test('finishing a partial downward gesture does not let a later collapse resume follow', () => {
  const chat = harness(); chat.node.scrollTop = 100; chat.event('onScroll');
  chat.event('onWheelCapture', { deltaY: 100 });
  chat.node.scrollTop = 200; chat.event('onScroll'); chat.event('onScrollEnd');
  chat.node.scrollHeight = 800; chat.event('onScroll');
  assert.equal(chat.scope.nearBottom.current, false);
  chat.node.scrollHeight = 1200; chat.update();
  assert.equal(chat.node.scrollTop, 200);
});

test('passive content growth does not turn off an already following conversation', () => {
  const chat = harness();
  chat.node.scrollHeight = 1300; chat.event('onScroll');
  assert.equal(chat.scope.nearBottom.current, true);
  chat.update(); assert.equal(chat.node.scrollTop, 700);
});

test('a native request field consumes its own wheel and touch scrolling', () => {
  const original = globalThis.getComputedStyle;
  globalThis.getComputedStyle = () => ({ overflowY: 'auto' });
  try {
    const field = { nodeType: 1, scrollTop: 50, clientHeight: 100, scrollHeight: 500, parentElement: null };
    for (const input of ['wheel', 'touch']) {
      const chat = harness(); field.parentElement = chat.node;
      if (input === 'wheel') chat.event('onWheelCapture', { target: field, deltaY: -10 });
      else {
        chat.event('onPointerDownCapture', { target: field, clientY: 100, pointerType: 'touch' });
        chat.event('onPointerMoveCapture', { target: field, clientY: 110 });
      }
      assert.equal(chat.scope.nearBottom.current, true, input);
      chat.node.scrollHeight = 1300; chat.update();
      assert.equal(chat.node.scrollTop, 700, input);
    }
    const chat = harness(); field.parentElement = chat.node; field.scrollTop = 0;
    chat.event('onWheelCapture', { target: field, deltaY: -10 });
    chat.node.scrollHeight = 1300; chat.update();
    assert.equal(chat.node.scrollTop, 600, 'at the field boundary, upward input can reach the conversation');
  } finally { globalThis.getComputedStyle = original; }
});


test('browser-clamped automatic follow scroll events keep following active', () => {
  const chat = harness();
  for (const height of [1300, 1400, 1700]) {
    chat.node.scrollHeight = height; chat.update(); chat.event('onScroll'); chat.event('onScrollEnd');
    assert.equal(chat.node.scrollTop, height - chat.node.clientHeight);
    assert.equal(chat.scope.nearBottom.current, true);
  }
});


test('switching workers restores each saved reading position and follow preference independently', () => {
  const chat = harness();
  chat.node.scrollTop = 400; chat.event('onScroll');
  assert.equal(chat.scope.bottom.current['worker-a'], false);
  chat.scope.active = { id: 'worker-b' }; chat.update();
  assert.equal(chat.node.scrollTop, 600, 'a new worker starts at the end');
  chat.node.scrollHeight = 1300; chat.update(); chat.event('onScroll');
  assert.equal(chat.node.scrollTop, 700);
  assert.equal(chat.scope.bottom.current['worker-b'], true);
  chat.scope.active = { id: 'worker-a' }; chat.update(); chat.event('onScroll');
  assert.equal(chat.node.scrollTop, 400, 'the first worker retains the older reading position');
  chat.node.scrollHeight = 1400; chat.update();
  assert.equal(chat.node.scrollTop, 400, 'restoration does not accidentally resume follow');
  chat.scope.active = { id: 'worker-b' }; chat.update();
  assert.equal(chat.node.scrollTop, 800, 'the second worker still follows its latest content');
});


test('clicking conversation background without scrolling does not arm follow', () => {
  const chat = harness(); chat.node.scrollTop = 400; chat.event('onScroll');
  chat.event('onPointerDownCapture', { clientX: 400, clientY: 200, pointerType: 'mouse' });
  chat.event('onPointerUpCapture');
  chat.node.scrollHeight = 1000; chat.event('onScroll');
  assert.equal(chat.scope.nearBottom.current, false, 'a background click is not a scrollbar gesture');
  chat.node.scrollHeight = 1300; chat.update();
  assert.equal(chat.node.scrollTop, 400);
});


test('enlarging the desktop viewport can clamp scrollTop without turning follow off', () => {
  const chat = harness();
  chat.node.clientHeight = 800; chat.event('onScroll');
  assert.equal(chat.node.scrollTop, 400, 'browser clamps to the resized viewport end');
  assert.equal(chat.scope.nearBottom.current, true, 'a resize is not a request to read older output');
  chat.node.scrollHeight = 1300; chat.update(); chat.event('onScroll');
  assert.equal(chat.node.scrollTop, 500);
  assert.equal(chat.scope.nearBottom.current, true);
});


test('a no-motion scrollbar thumb click retains both the following and held preferences', () => {
  for (const following of [true, false]) {
    const chat = harness();
    if (!following) { chat.node.scrollTop = 400; chat.event('onScroll'); }
    const top = chat.node.scrollTop;
    chat.event('onPointerDownCapture', { clientX: 790, clientY: 200, pointerType: 'mouse' });
    chat.event('onPointerUpCapture');
    assert.equal(chat.scope.nearBottom.current, following);
    assert.equal(chat.scope.bottom.current['worker-a'], following);
    assert.equal(chat.scope.positions.current['worker-a'], top);
    if (!following) {
      chat.node.scrollHeight = 1000; chat.event('onScroll');
      assert.equal(chat.scope.nearBottom.current, false, 'a later collapse must not reuse a click as downward intent');
    }
    chat.node.scrollHeight = 1300; chat.update();
    assert.equal(chat.node.scrollTop, following ? 700 : 400);
  }
});

test('releasing an unmoved thumb resumes the current end after content arrived during the press', () => {
  const chat = harness();
  chat.event('onPointerDownCapture', { clientX: 790, clientY: 200, pointerType: 'mouse' });
  chat.node.scrollHeight = 1300; chat.update();
  assert.equal(chat.node.scrollTop, 600, 'the press suspends updates until its outcome is known');
  chat.event('onPointerUpCapture');
  assert.equal(chat.node.scrollTop, 700);
  assert.equal(chat.scope.nearBottom.current, true);
  assert.equal(chat.scope.bottom.current['worker-a'], true);
});
