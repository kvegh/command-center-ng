import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = await readFile(new URL('../src/resizable-composer.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React } }).outputText.replace(/from ['"]react['"]/, `from '${pathToFileURL(require.resolve('react')).href}'`);
const { ResizableComposer, composerLimits, composerSize, keepMobileComposerActionsVisible } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));

test('composer bounds preserve history, adapt to short windows and cap saved heights', () => {
  assert.deepEqual(composerLimits(800), { min: 180, max: 680 });
  assert.deepEqual(composerLimits(280), { min: 160, max: 160 });
  assert.deepEqual(composerLimits(1600), { min: 180, max: 1200 });
  assert.equal(composerSize(1100, 600), 480);
  assert.equal(composerSize(200, 280), 160);
  assert.equal(composerSize(100, 800), 180);
  assert.equal(composerSize(320.4, 800), 320);
});

function fixture(height, { compact = false, stacked = false, panelHeight = 800, overviewHeight = 0, captureFails = false } = {}) {
  const changes = []; const captures = []; let form;
  // Capture the real React element/handlers while hooks have a valid renderer.
  function Capture() {
    form = ResizableComposer({ workerId: 'worker', height, compact, change: value => changes.push(value), onSubmit() {}, children: React.createElement('textarea', { defaultValue: 'Unsent draft' }) });
    return null;
  }
  renderToStaticMarkup(React.createElement(Capture));
  const panel = { clientHeight: panelHeight, display: stacked ? 'flex' : 'grid', querySelector: () => ({ getBoundingClientRect: () => ({ height: overviewHeight }) }) };
  form.props.ref.current = { parentElement: panel, getBoundingClientRect: () => ({ height: height ?? 220 }) };
  const target = { setPointerCapture(id) { if (captureFails) throw new Error('unsupported'); captures.push(['set', id]); }, releasePointerCapture(id) { captures.push(['release', id]); }, focus() {} };
  const divider = form.props.children[0];
  const event = values => ({ pointerId: 1, button: 0, isPrimary: true, clientY: 500, currentTarget: target, preventDefault() {}, stopPropagation() {}, ...values });
  return { form, divider, event, panel, changes, captures };
}
const originalComputedStyle = globalThis.getComputedStyle;
test.before(() => { globalThis.getComputedStyle = node => ({ display: node.display }); });
test.after(() => { if (originalComputedStyle) globalThis.getComputedStyle = originalComputedStyle; else delete globalThis.getComputedStyle; });

test('dragging up enlarges the whole composer, down shrinks it, and only the captured pointer moves it', () => {
  const f = fixture(260);
  f.divider.props.onPointerDown(f.event());
  f.divider.props.onPointerMove(f.event({ pointerId: 2, clientY: 400 }));
  assert.deepEqual(f.changes, []);
  f.divider.props.onPointerMove(f.event({ clientY: 400 }));
  f.divider.props.onPointerMove(f.event({ clientY: 540 }));
  f.divider.props.onPointerMove(f.event({ clientY: -2000 }));
  assert.deepEqual(f.changes, [360, 220, 680]);
  f.divider.props.onPointerUp(f.event());
  f.divider.props.onLostPointerCapture();
  f.divider.props.onPointerMove(f.event({ clientY: 300 }));
  assert.deepEqual(f.changes, [360, 220, 680]);
  assert.deepEqual(f.captures, [['set', 1], ['release', 1]]);
  assert.equal(f.form.props.children[1].props.defaultValue, 'Unsent draft');
});

test('pointer cancellation, capture loss and Escape restore the original preference including automatic size', () => {
  for (const height of [undefined, 300]) for (const cancel of ['onPointerCancel', 'onLostPointerCapture', 'escape']) {
    const f = fixture(height);
    f.divider.props.onPointerDown(f.event());
    f.divider.props.onPointerMove(f.event({ clientY: 400 }));
    let stopped = false;
    if (cancel === 'escape') f.divider.props.onKeyDown(f.event({ key: 'Escape', stopPropagation() { stopped = true; } }));
    else f.divider.props[cancel]();
    assert.equal(f.changes.at(-1), height);
    if (cancel === 'escape') assert.equal(stopped, true, 'Escape cancels resizing before native interrupt');
    const count = f.changes.length;
    f.divider.props.onLostPointerCapture();
    f.divider.props.onPointerMove(f.event({ clientY: 300 }));
    assert.equal(f.changes.length, count);
  }
});

test('keyboard sizing and reset use available space excluding a stacked overview', () => {
  const f = fixture(300, { stacked: true, panelHeight: 800, overviewHeight: 250 });
  for (const values of [{ key: 'ArrowUp' }, { key: 'ArrowDown' }, { key: 'ArrowUp', shiftKey: true }, { key: 'Home' }, { key: 'End' }, { key: 'Enter' }]) f.divider.props.onKeyDown(f.event(values));
  assert.deepEqual(f.changes, [316, 284, 364, 180, 430]);
  f.divider.props.onDoubleClick();
  assert.equal(f.changes.at(-1), undefined);
  f.panel.clientHeight = 500;
  f.divider.props.onKeyDown(f.event({ key: 'End' }));
  assert.equal(f.changes.at(-1), 130, 'resize bounds follow current window size');
});

test('secondary buttons, nonprimary pointers and failed capture cannot start resizing', () => {
  for (const [options, event] of [[{}, { button: 2 }], [{}, { isPrimary: false }], [{ captureFails: true }, {}]]) {
    const f = fixture(260, options);
    f.divider.props.onPointerDown(f.event(event));
    f.divider.props.onPointerMove(f.event({ clientY: 300 }));
    assert.deepEqual(f.changes, []);
  }
});

test('composer separator is keyboard accessible and keeps its form and automatic reset semantics', () => {
  const html = renderToStaticMarkup(React.createElement(ResizableComposer, { workerId: 'worker', onSubmit() {}, change() {}, children: React.createElement('textarea', { defaultValue: 'Draft' }) }));
  assert.match(html, /<form[^>]*id="chat-composer"[^>]*class="composer"/);
  assert.match(html, /role="separator" tabindex="0" aria-label="Resize chat input and history" aria-orientation="horizontal"/);
  assert.match(html, /aria-controls="chat-composer"/);
  assert.match(html, /aria-valuetext="Automatic height"/);
  assert.match(html, /<textarea>Draft<\/textarea>/);
});

test('compact mode ignores desktop height without changing the saved preference or draft', () => {
  for (const height of [undefined, 360, 1100]) {
    const desktop = fixture(height);
    const compact = fixture(height, { compact: true, panelHeight: 250 });
    const restored = fixture(height);
    assert.equal(compact.form.props.className, 'composer');
    assert.equal(compact.form.props.style, undefined, 'mobile page flow has no inline height or maximum');
    assert.equal(compact.divider, false, 'mobile has no resize interaction');
    assert.deepEqual(compact.changes, [], 'entering compact mode does not clear a saved desktop height');
    assert.equal(compact.form.props.children[1].props.defaultValue, 'Unsent draft');
    assert.deepEqual(restored.form.props.style, desktop.form.props.style);
    assert.equal(restored.form.props.className, desktop.form.props.className);
    assert.equal(restored.divider.props.role, 'separator');
    const html = renderToStaticMarkup(compact.form);
    assert.doesNotMatch(html, /role="separator"|class="composer sized"|style=/);
    assert.match(html, /<textarea>Unsent draft<\/textarea>/);
  }
});

// Exercise actual focus/viewport event wiring with bounded DOM stand-ins. These
// establish our behavior and cleanup, not real browser keyboard geometry.
function mobileViewportFixture({ visual = true } = {}) {
  const saved = new Map(['window', 'requestAnimationFrame', 'cancelAnimationFrame'].map(key => [key, globalThis[key]]));
  const viewport = Object.assign(new EventTarget(), { height: 700, scale: 1 });
  const browser = Object.assign(new EventTarget(), { innerHeight: 700, visualViewport: visual ? viewport : null });
  const input = { value: 'Unsent draft', selectionStart: 4, selectionEnd: 4 };
  const ownerDocument = { activeElement: input };
  const reveals = [];
  const actions = { scrollIntoView: options => reveals.push(options) };
  const form = Object.assign(new EventTarget(), { ownerDocument, querySelector: selector => selector === 'textarea[data-agent-id]' ? input : actions });
  const frames = new Map(); let nextFrame = 0;
  globalThis.window = browser;
  globalThis.requestAnimationFrame = callback => { frames.set(++nextFrame, callback); return nextFrame; };
  globalThis.cancelAnimationFrame = id => frames.delete(id);
  const dispatch = (target, type, eventTarget = target) => {
    const event = new Event(type); Object.defineProperty(event, 'target', { value: eventTarget }); target.dispatchEvent(event);
  };
  const cleanup = keepMobileComposerActionsVisible(form);
  return { input, ownerDocument, viewport, browser, form, reveals, frames,
    focus(target = input) { ownerDocument.activeElement = target; dispatch(form, 'focusin', target); },
    gesture(type, target = browser) { dispatch(browser, type, target); },
    flush() { const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback()); },
    resize(height) { if (visual) viewport.height = height; else browser.innerHeight = height; (visual ? viewport : browser).dispatchEvent(new Event('resize')); },
    cleanup,
    restore() { cleanup(); for (const [key, value] of saved) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; } },
  };
}

test('mobile focus and visual viewport shrink reveal actions without changing focus, draft or selection', () => {
  const f = mobileViewportFixture();
  try {
    f.flush();
    assert.deepEqual(f.reveals, [{ block: 'nearest', inline: 'nearest', behavior: 'instant' }]);
    f.resize(420); f.resize(350);
    assert.equal(f.frames.size, 1, 'keyboard animation coalesces into one pending frame');
    f.flush();
    assert.equal(f.reveals.length, 2);
    assert.equal(f.ownerDocument.activeElement, f.input);
    assert.deepEqual(f.input, { value: 'Unsent draft', selectionStart: 4, selectionEnd: 4 });
    f.focus(); f.flush();
    assert.equal(f.reveals.length, 3, 'refocusing works even without a new viewport resize');
  } finally { f.restore(); }
});

test('keyboard closing, ordinary scrolling, other focused controls and pinch zoom do not pull back to actions', () => {
  const f = mobileViewportFixture();
  try {
    f.flush(); f.reveals.length = 0;
    f.resize(400); f.resize(720); f.flush();
    assert.equal(f.reveals.length, 0, 'closing the keyboard cancels a queued reveal before the next frame');
    f.browser.dispatchEvent(new Event('scroll')); f.viewport.dispatchEvent(new Event('scroll')); f.flush();
    assert.equal(f.reveals.length, 0);
    f.resize(400); f.focus({}); f.flush();
    assert.equal(f.reveals.length, 0, 'draft must still own focus when the scheduled frame runs');
    f.viewport.scale = 2; f.focus();
    f.resize(300); f.flush();
    assert.equal(f.reveals.length, 0, 'pinch zoom stays under native browser control');
  } finally { f.restore(); }
});

test('mobile fallback observes window resize and cleanup cancels pending work on tab or layout change', () => {
  for (const visual of [true, false]) {
    const f = mobileViewportFixture({ visual });
    try {
      f.flush(); f.reveals.length = 0;
      f.resize(390); f.flush();
      assert.equal(f.reveals.length, 1);
      f.focus();
      f.cleanup(); f.flush();
      assert.equal(f.reveals.length, 1, 'unmount cancels queued movement');
      f.resize(300); f.focus(); f.gesture('pointerdown', f.input); f.flush();
      assert.equal(f.reveals.length, 1, 'no listeners survive cleanup');
    } finally { f.restore(); }
  }
});

test('mobile action visibility listeners are installed only by the compact composer effect', () => {
  const ast = ts.createSourceFile('resizable-composer.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const effects = [];
  const visit = node => { if (ts.isCallExpression(node) && node.expression.getText(ast) === 'useLayoutEffect') effects.push(node); ts.forEachChild(node, visit); };
  visit(ast);
  const effect = effects.find(node => node.arguments[0].getText(ast).includes('keepMobileComposerActionsVisible'));
  assert.ok(effect);
  assert.match(effect.arguments[0].getText(ast), /if \(compact && form.current\) return keepMobileComposerActionsVisible\(form.current\)/);
  assert.equal(effect.arguments[1].getText(ast), '[workerId, compact]', 'worker/layout changes remove the old listeners');
});

test('reading gestures cancel queued keyboard reveals and later toolbar resizes without any chat update', () => {
  for (const gesture of ['pointerdown', 'touchmove', 'wheel']) {
    const f = mobileViewportFixture();
    try {
      f.flush(); f.reveals.length = 0;
      f.resize(420);
      assert.equal(f.frames.size, 1);
      f.gesture(gesture);
      f.resize(390); f.flush();
      assert.equal(f.reveals.length, 0, `${gesture} stops both queued and future viewport-triggered jumps`);
      assert.equal(f.ownerDocument.activeElement, f.input, 'scrolling history can retain textarea focus');
      assert.equal(f.input.value, 'Unsent draft');
      assert.equal(f.input.selectionStart, 4);
    } finally { f.restore(); }
  }
});

test('an intentional tap on the already focused draft restores keyboard action visibility after reading', () => {
  const f = mobileViewportFixture();
  try {
    f.flush(); f.reveals.length = 0;
    f.gesture('touchmove'); f.resize(400); f.flush();
    assert.equal(f.reveals.length, 0);
    f.gesture('pointerdown', f.input); f.flush();
    assert.equal(f.reveals.length, 1, 'a draft tap can reveal actions even without a new focus event');
    f.resize(350); f.flush();
    assert.equal(f.reveals.length, 2, 'the following keyboard resize still reveals Send');
  } finally { f.restore(); }
});

test('new draft focus rearms reveals but focusing another composer control does not', () => {
  for (const visual of [true, false]) {
    const f = mobileViewportFixture({ visual });
    try {
      f.flush(); f.reveals.length = 0;
      f.gesture('wheel'); f.focus({});
      f.ownerDocument.activeElement = f.input;
      f.resize(450); f.flush();
      assert.equal(f.reveals.length, 0, 'unrelated focus must not authorize later automatic scrolling');
      f.focus(); f.flush();
      assert.equal(f.reveals.length, 1);
      f.resize(400); f.flush();
      assert.equal(f.reveals.length, 2);
    } finally { f.restore(); }
  }
});
