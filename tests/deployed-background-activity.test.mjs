import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('./verify-deployed-background-activity.js', import.meta.url), 'utf8');
function fixture({ missingChat = false, missingGroup = false, expanded = false, wrongLabel = false, missingAction = false, missingDetails = false, invisible = false, changedNodes = false, changedChat = false } = {}) {
  const output = [], controls = [{ type: 'human' }, { type: 'assistant' }, { type: 'input' }];
  let nodeReads = 0, chatReads = 0, focusCalls = 0;
  const focus = { isConnected: true, focus(options) { assert.deepEqual({ ...options }, { preventScroll: true }); focusCalls++; document.activeElement = focus; } };
  const action = { open: false, querySelector(selector) { assert.equal(selector, 'pre > code'); return missingDetails ? null : code; } };
  const code = { textContent: 'Retained synthetic action details.', getBoundingClientRect() { return { width: invisible ? 0 : 160, height: group.open && action.open ? 40 : 0 }; } };
  const group = { open: expanded, querySelector(selector) {
    if (selector === ':scope > summary') return { querySelectorAll: () => [{ textContent: wrongLabel ? 'Ordinary activity' : 'Background check activity' }] };
    assert.equal(selector, 'details.activity-message'); return missingAction ? null : action;
  } };
  const unrelated = { open: true };
  const chat = { scrollLeft: 17, scrollTop: 290, querySelectorAll(selector) { assert.equal(selector, 'details.activity-group[data-activity-origin="task-check"]'); return missingGroup ? [] : [group]; } };
  const panel = { querySelectorAll() { nodeReads++; return changedNodes && nodeReads > 1 ? [controls[0], {}, controls[2]] : controls; } };
  const document = { activeElement: focus, querySelectorAll(selector) { assert.equal(selector, 'details'); return [group, action, unrelated]; }, querySelector(selector) {
    if (selector === '#agent-panel') return panel;
    assert.equal(selector, '#agent-panel > .conversation'); chatReads++;
    return missingChat ? null : changedChat && chatReads > 1 ? {} : chat;
  } };
  const window = { scrollX: 11, scrollY: 123, getComputedStyle() { return { display: 'block', visibility: 'visible' }; }, scrollTo(options) { window.scrollX = options.left; window.scrollY = options.top; } };
  let frames = 0;
  const run = () => vm.runInNewContext(source, { document, window, requestAnimationFrame(callback) {
    frames++; if (frames === 1) { window.scrollY = 999; chat.scrollTop = 500; unrelated.open = false; document.activeElement = {}; }
    callback();
  }, console: { log: row => output.push(JSON.parse(row)), error: row => output.push(JSON.parse(row)) } }, { timeout: 1000 });
  const restored = () => {
    assert.equal(group.open, expanded); assert.equal(action.open, false); assert.equal(unrelated.open, true);
    assert.equal(window.scrollX, 11); assert.equal(window.scrollY, 123); assert.equal(chat.scrollLeft, 17); assert.equal(chat.scrollTop, 290);
    assert.equal(document.activeElement, focus); assert.ok(focusCalls > 0);
  };
  return { run, restored, output, group, action };
}

test('deployed console check opens real local details and restores disclosures, scroll and focus', async () => {
  const f = fixture(); const result = await f.run();
  assert.equal(result.result, 'PASS'); assert.equal(result.groups, 1);
  assert.match(result.scope, /DOM/); assert.match(result.scope, /Native behavior, card submission and backend provenance are not verified/);
  assert.equal(result.nativeInputSent, false); assert.equal(result.networkRequestsMade, false);
  assert.equal(f.output.length, 1); f.restored();
});

test('missing chat, missing group and already-expanded groups fail without any action', async () => {
  for (const options of [{ missingChat: true }, { missingGroup: true }, { expanded: true }]) {
    const f = fixture(options); await assert.rejects(f.run());
    assert.equal(f.output.at(-1).result, 'FAIL'); f.restored();
  }
});

test('wrong or missing background-check markup fails conservatively and restores all local state', async () => {
  for (const options of [{ wrongLabel: true }, { missingAction: true }, { missingDetails: true }, { invisible: true }]) {
    const f = fixture(options); await assert.rejects(f.run());
    assert.equal(f.output.at(-1).result, 'FAIL'); assert.equal(f.output.at(-1).nativeInputSent, false); f.restored();
  }
});

test('chat updates or replaced message/question/control nodes fail rather than claiming preservation', async () => {
  for (const options of [{ changedNodes: true }, { changedChat: true }]) {
    const f = fixture(options); await assert.rejects(f.run(), /changed during verification/);
    assert.equal(f.output.at(-1).result, 'FAIL'); f.restored();
  }
});

test('console output never includes action details or protected input contents', async () => {
  const f = fixture(); await f.run();
  assert.doesNotMatch(JSON.stringify(f.output), /Retained synthetic action details/);
  assert.doesNotMatch(source, /fetch\(|\.click\(|XMLHttpRequest|sendBeacon/);
});
