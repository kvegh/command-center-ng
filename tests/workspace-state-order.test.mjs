import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

async function compiledModule(source) {
  const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
}

const main = await readFile(new URL('../src/main.tsx', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.tsx', main, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const effects = [];
let sessionApplier, runtimeReadiness, sendReadiness;
function hasInitialStateRead(node) {
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'api'
    && ts.isStringLiteral(node.arguments[0]) && node.arguments[0].text === 'state') return true;
  return ts.forEachChild(node, hasInitialStateRead) || false;
}
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'applySession') sessionApplier = node.initializer;
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'runtimeReady') runtimeReadiness = node.initializer;
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'readyToSend') sendReadiness = node.initializer;
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'useEffect'
    && ts.isArrowFunction(node.arguments[0]) && hasInitialStateRead(node.arguments[0])) effects.push(node.arguments[0]);
  ts.forEachChild(node, visit);
}
visit(ast);
assert.equal(effects.length, 1, 'test the actual authenticated workspace initialization effect');
assert.ok(sessionApplier, 'test the actual session state application too');
const { makeEffect, makeSessionApplier, runtimeReady, sendReady } = await compiledModule(`
export const runtimeReady = ${runtimeReadiness.getText(ast)};
export function sendReady({ active, activeConnected, draftText, draftImages, busy, draftLocked, activeOwnStatus, hasReadyDraft }) { return ${sendReadiness.getText(ast)}; }
export function makeEffect({ authenticated, api, EventSource, observeWorkspaceStream, setState, setError, setStreamHealth, setWorkspaceReconnecting, applySession, apiAuthentication, document, window, AbortController }) { return ${effects[0].getText(ast)}; }
export function makeSessionApplier({ setLoginSession, setAuthenticated, setSessionReadError, apiAuthentication, browserSave }) { return ${sessionApplier.getText(ast)}; }
`);

const statusSource = await readFile(new URL('../src/worker-status.tsx', import.meta.url), 'utf8');
const statusAst = ts.createSourceFile('worker-status.tsx', statusSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const observer = statusAst.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'observeWorkspaceStream');
const { observeWorkspaceStream } = await compiledModule(observer.getText(statusAst));

const snapshot = (name, questionIds = []) => ({ name, connected: true, codexConnected: true, agents: [{ id: 'worker', canSend: true, status: 'idle', questions: questionIds.map(id => ({ id })) }] });
const imageSource = await readFile(new URL('../src/image-drafts.tsx', import.meta.url), 'utf8');
const imageAst = ts.createSourceFile('image-drafts.tsx', imageSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const draftReadiness = imageAst.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'hasReadyDraft');
const { hasReadyDraft } = await compiledModule(draftReadiness.getText(imageAst));
const checkpoint = () => new Promise(resolve => setImmediate(resolve));
function fixture({ authenticated = true, draft = { text: 'Retained draft', images: [] }, state = { value: null, writes: [], errors: [], health: [], authentication: [], setup: [], flushed: 0 }, session = Promise.resolve({ authenticated: true }), apiAuthentication = { generation: 0 } } = {}) {
  const streams = [], requests = [], reads = [], timers = new Map();
  const document = new EventTarget(), window = new EventTarget();
  document.visibilityState = 'visible';
  let clock = 0, nextTimer = 0;
  window.setTimeout = (callback, delay = 0) => { const id = ++nextTimer; timers.set(id, { callback, at: clock + delay }); return id; };
  window.clearTimeout = id => timers.delete(id);
  const advance = milliseconds => {
    const end = clock + milliseconds;
    for (;;) {
      const due = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      clock = due[1].at; timers.delete(due[0]); due[1].callback();
    }
    clock = end;
  };
  const visibility = value => { document.visibilityState = value; document.dispatchEvent(new Event('visibilitychange')); };
  const pageshow = (persisted = true) => { const event = new Event('pageshow'); Object.defineProperty(event, 'persisted', { value: persisted }); window.dispatchEvent(event); };
  state.error ??= '';
  class Stream extends EventTarget {
    constructor(url) { super(); this.url = url; this.closed = false; this.readyState = 0; streams.push(this); }
    close() { this.closed = true; this.readyState = 2; }
  }
  const cleanup = makeEffect({
    authenticated, EventSource: Stream, observeWorkspaceStream, apiAuthentication, document, window, AbortController,
    api: (route, data, signal) => {
      assert.equal(data, undefined, 'browser recovery must never write, resume or replay native input');
      requests.push(route);
      if (route === 'state') return new Promise((resolve, reject) => {
        const aborted = () => reject(new DOMException('The operation was aborted.', 'AbortError'));
        const finish = callback => value => { signal?.removeEventListener('abort', aborted); callback(value); };
        reads.push({ resolve: finish(resolve), reject: finish(reject), signal });
        if (signal?.aborted) aborted();
        else signal?.addEventListener('abort', aborted, { once: true });
      });
      if (route === 'session') return session;
      throw new Error('Unexpected route: ' + route);
    },
    setState: update => { state.value = typeof update === 'function' ? update(state.value) : update; state.writes.push(state.value); },
    setError: update => {
      const message = typeof update === 'function' ? update(state.error) : update;
      if (message && message !== state.error) state.errors.push(message);
      state.error = message;
    },
    setStreamHealth: value => state.health.push(value),
    setWorkspaceReconnecting: value => { state.reconnecting = value; },
    applySession: makeSessionApplier({ setAuthenticated: value => state.authentication.push(value), setLoginSession: value => state.setup.push(value), setSessionReadError() {}, apiAuthentication, browserSave: { current: () => { state.flushed++; } } }),
  })();
  return {
    state, requests, reads, apiAuthentication, draft, stream: streams[0], streams, cleanup, document, window, timers, advance, visibility, pageshow,
    online: () => window.dispatchEvent(new Event('online')),
    resolveInitial: value => reads[0].resolve(value), rejectInitial: error => reads[0].reject(error),
    publish: value => streams[0].dispatchEvent(new MessageEvent('message', { data: JSON.stringify(value) })),
    canSend() {
      const active = state.value?.agents[0];
      return !!state.value && sendReady({ active, activeConnected: runtimeReady(state.value), draftText: draft.text, draftImages: draft.images, busy: '', draftLocked: false, activeOwnStatus: active?.status, hasReadyDraft });
    },
  };
}

test('a delayed initial state read cannot replace newer streamed native questions', async () => {
  const f = fixture();
  try {
    const fresh = snapshot('newer stream', ['one', 'two', 'three', 'four']);
    f.stream.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(fresh) }));
    f.resolveInitial(snapshot('older initial read')); await checkpoint();
    assert.deepEqual(f.state.value, fresh);
    assert.equal(f.state.writes.length, 1, 'the stale empty request list is never presented');
  } finally { f.cleanup(); }
});

test('initial state still seeds the workspace before its first snapshot, including after open or heartbeat', async () => {
  const f = fixture();
  try {
    f.stream.dispatchEvent(new Event('open')); f.stream.dispatchEvent(new Event('heartbeat'));
    const initial = snapshot('initial read', ['initial-request']);
    f.resolveInitial(initial); await checkpoint();
    assert.deepEqual(f.state.value, initial);
    const fresh = snapshot('later stream', ['next-request']);
    f.stream.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(fresh) }));
    assert.deepEqual(f.state.value, fresh);
    assert.equal(f.state.health.at(-1).state, 'connected');
  } finally { f.cleanup(); }
});

test('cleanup closes the stream and a prior login cannot replace the next login with a late state read', async () => {
  const old = fixture(); old.cleanup();
  const current = fixture({ state: old.state });
  try {
    assert.equal(old.stream.closed, true);
    const fresh = snapshot('new login', ['current-request']);
    current.stream.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(fresh) }));
    old.resolveInitial(snapshot('old login')); await checkpoint();
    old.stream.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(snapshot('closed stream')) }));
    assert.deepEqual(current.state.value, fresh);
    assert.equal(current.state.writes.length, 1);
  } finally { current.cleanup(); }
});

test('late initial-read errors after cleanup are ignored, while a current initial-read error remains visible', async () => {
  const old = fixture(); old.cleanup();
  const current = fixture({ state: old.state });
  try {
    old.rejectInitial(new Error('Obsolete login error')); await checkpoint();
    assert.deepEqual(current.state.errors, []);
    current.rejectInitial(new Error('Current connection error')); await checkpoint();
    assert.deepEqual(current.state.errors, ['Current connection error']);
  } finally { current.cleanup(); }
});

test('an unauthenticated view opens neither an initial state request nor an event stream', () => {
  const f = fixture({ authenticated: false });
  assert.deepEqual(f.requests, []); assert.deepEqual(f.streams, []); assert.equal(f.cleanup, undefined);
});

test('a prior login session check cannot log out a newer login after its stream is cleaned up', async () => {
  let resolveOldSession;
  const old = fixture({ session: new Promise(resolve => { resolveOldSession = resolve; }) });
  old.stream.dispatchEvent(new Event('error'));
  assert.deepEqual(old.requests, ['state', 'session']);
  old.cleanup();
  const current = fixture({ state: old.state, session: Promise.resolve({ authenticated: false }) });
  try {
    const fresh = snapshot('new login', ['current-request']);
    current.stream.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(fresh) }));
    resolveOldSession({ authenticated: false }); await checkpoint();
    assert.deepEqual(current.state.authentication, [], 'an expired old session cannot log out the newer effect');
    assert.equal(current.state.flushed, 0);
    assert.deepEqual(current.state.value, fresh);
    current.stream.dispatchEvent(new Event('error')); await checkpoint();
    assert.deepEqual(current.state.authentication, [false], 'the current effect still detects an expired session');
    assert.equal(current.state.flushed, 1, 'save pending text preferences before leaving the authenticated view');
  } finally { current.cleanup(); }
});

test('old setup flags cannot replace the newer login while a current session recheck still detects first-password setup', async () => {
  let resolveOldSession;
  const old = fixture({ session: new Promise(resolve => { resolveOldSession = resolve; }) });
  old.stream.dispatchEvent(new Event('error')); old.cleanup();
  const current = fixture({ state: old.state, session: Promise.resolve({ authenticated: false, setupRequired: true, setupAllowed: true }) });
  try {
    resolveOldSession({ authenticated: false, setupRequired: true, setupAllowed: false }); await checkpoint();
    assert.deepEqual(current.state.authentication, []);
    assert.deepEqual(current.state.setup, [], 'a stale session cannot display an obsolete operator-only setup view');
    current.stream.dispatchEvent(new Event('error')); await checkpoint();
    assert.deepEqual(current.state.authentication, [false]);
    assert.deepEqual(current.state.setup, [{ setupRequired: true, setupAllowed: true }], 'the current effect preserves the exact first-password mode');
  } finally { current.cleanup(); }
});

test('current authentication-storage failures are visible and never interpreted as an expired session', async () => {
  const failure = Object.assign(new Error('Authentication storage is unavailable.'), { status: 503, code: 'authentication_unavailable' });
  const f = fixture({ session: Promise.reject(failure) });
  try {
    f.stream.dispatchEvent(new Event('error')); await checkpoint();
    assert.deepEqual(f.state.errors, ['Authentication storage is unavailable.']);
    assert.deepEqual(f.state.authentication, []);
    assert.deepEqual(f.state.setup, []);
  } finally { f.cleanup(); }
});

test('a delayed storage error from the old stream cannot replace a newer login with an obsolete warning', async () => {
  let rejectOldSession;
  const old = fixture({ session: new Promise((_resolve, reject) => { rejectOldSession = reject; }) });
  old.stream.dispatchEvent(new Event('error')); old.cleanup();
  const current = fixture({ state: old.state });
  try {
    rejectOldSession(Object.assign(new Error('Obsolete authentication storage error.'), { status: 503 })); await checkpoint();
    assert.deepEqual(current.state.errors, []); assert.deepEqual(current.state.authentication, []);
  } finally { current.cleanup(); }
});

test('browser recovery restores Send from a fresh read without reconnecting native sessions or replaying input', async () => {
  const f = fixture();
  try {
    f.resolveInitial(snapshot('before interruption')); await checkpoint();
    assert.equal(f.canSend(), true);
    f.stream.dispatchEvent(new Event('open'));
    f.stream.dispatchEvent(new Event('heartbeat'));
    assert.equal(f.reads.length, 1, 'ordinary transport signals need no additional read');

    f.stream.dispatchEvent(new Event('error'));
    assert.equal(f.canSend(), false);
    assert.equal(f.state.reconnecting, true);
    f.stream.dispatchEvent(new Event('open'));
    assert.equal(f.reads.length, 2);
    assert.equal(f.canSend(), false, 'opening browser transport alone is not authoritative native state');
    assert.equal(f.state.reconnecting, true, 'retain browser recovery feedback until state is refreshed');
    f.stream.dispatchEvent(new Event('heartbeat'));
    assert.equal(f.reads.length, 2, 'heartbeats do not repeatedly read the workspace');

    f.reads[1].resolve(snapshot('recovered')); await checkpoint();
    assert.equal(f.canSend(), true);
    assert.equal(f.state.reconnecting, false);
    assert.deepEqual(f.requests, ['state', 'session', 'state']);
  } finally { f.cleanup(); }
});

test('a fresh disconnected native runtime remains unable to Send after browser recovery', async () => {
  const f = fixture();
  try {
    f.publish(snapshot('before interruption'));
    f.stream.dispatchEvent(new Event('error'));
    f.stream.dispatchEvent(new Event('open'));
    const nativeOffline = { ...snapshot('native unavailable'), connected: false, codexConnected: false, error: 'Native runtime unavailable.' };
    f.reads[1].resolve(nativeOffline); await checkpoint();
    assert.deepEqual(f.state.value, nativeOffline);
    assert.equal(f.state.reconnecting, false);
    assert.equal(f.canSend(), false, 'browser recovery cannot claim a native connection');
  } finally { f.cleanup(); }
});

test('a failed recovery read waits for another transport signal and retries without duplicate reads', async () => {
  const f = fixture();
  try {
    f.publish(snapshot('before interruption'));
    f.stream.dispatchEvent(new Event('error'));
    f.stream.dispatchEvent(new Event('open'));
    f.reads[1].reject(Object.assign(new Error('Workspace state is temporarily unavailable.'), { status: 503 }));
    await checkpoint();
    assert.equal(f.canSend(), false);
    assert.equal(f.state.reconnecting, true);
    assert.equal(f.reads.length, 2, 'a failure alone does not start a retry loop');
    assert.deepEqual(f.state.errors, ['Workspace state is temporarily unavailable.']);

    f.stream.dispatchEvent(new Event('heartbeat'));
    assert.equal(f.reads.length, 3);
    f.stream.dispatchEvent(new Event('heartbeat'));
    f.stream.dispatchEvent(new Event('open'));
    assert.equal(f.reads.length, 3, 'transport signals must not duplicate a pending recovery');
    assert.equal(f.canSend(), false);
    f.reads[2].resolve(snapshot('recovered after temporary failure')); await checkpoint();
    assert.equal(f.canSend(), true);
    assert.equal(f.state.reconnecting, false);
    f.stream.dispatchEvent(new Event('heartbeat'));
    assert.equal(f.reads.length, 3, 'successful recovery ends retries');
    assert.deepEqual(f.requests, ['state', 'session', 'state', 'state']);
  } finally { f.cleanup(); }
});

test('fresh streamed native questions win over a delayed recovery read or failure', async () => {
  for (const fails of [false, true]) {
    const f = fixture();
    try {
      f.publish(snapshot('original'));
      f.stream.dispatchEvent(new Event('error'));
      f.stream.dispatchEvent(new Event('open'));
      const current = snapshot('new native request', ['approval-one']);
      f.publish(current);
      if (fails) f.reads[1].reject(new Error('Obsolete recovery failure'));
      else f.reads[1].resolve(snapshot('stale read without requests'));
      await checkpoint();
      assert.deepEqual(f.state.value, current);
      assert.deepEqual(f.state.errors, []);
      assert.equal(f.state.reconnecting, false);
      assert.equal(f.canSend(), false, 'a pending native request must still block ordinary input');
      f.stream.dispatchEvent(new Event('heartbeat'));
      assert.equal(f.reads.length, 2, 'obsolete recovery results must not rearm reads after a current snapshot');
    } finally { f.cleanup(); }
  }
});

test('a snapshot arriving before recovered open repairs state without an unnecessary recovery read', async () => {
  const f = fixture();
  try {
    f.publish(snapshot('original'));
    f.stream.dispatchEvent(new Event('error'));
    f.publish(snapshot('authoritative streamed recovery'));
    f.stream.dispatchEvent(new Event('open'));
    f.stream.dispatchEvent(new Event('heartbeat'));
    assert.equal(f.reads.length, 1);
    assert.equal(f.state.reconnecting, false);
    assert.equal(f.canSend(), true);
    assert.deepEqual(f.requests, ['state', 'session']);
  } finally { f.cleanup(); }
});

test('another disconnect invalidates the pending recovery and the next open starts a fresh read', async () => {
  const f = fixture();
  try {
    f.publish(snapshot('original'));
    f.stream.dispatchEvent(new Event('error'));
    f.stream.dispatchEvent(new Event('open'));
    f.stream.dispatchEvent(new Event('error'));
    f.reads[1].resolve(snapshot('already obsolete recovery')); await checkpoint();
    assert.equal(f.canSend(), false);
    assert.equal(f.state.reconnecting, true);
    f.stream.dispatchEvent(new Event('open'));
    assert.equal(f.reads.length, 3);
    f.reads[2].resolve(snapshot('current recovery')); await checkpoint();
    assert.equal(f.canSend(), true);
    assert.equal(f.state.value.name, 'current recovery');
  } finally { f.cleanup(); }
});

test('a newer reconnect read is not held behind an obsolete in-flight read', async () => {
  const f = fixture();
  try {
    f.publish(snapshot('original'));
    f.stream.dispatchEvent(new Event('error'));
    f.stream.dispatchEvent(new Event('open'));
    f.stream.dispatchEvent(new Event('error'));
    f.stream.dispatchEvent(new Event('open'));
    assert.equal(f.reads.length, 3, 'the second recovery proceeds while the first remains pending');
    const current = snapshot('current native request', ['approval-two']);
    f.reads[2].resolve(current); await checkpoint();
    f.reads[1].resolve(snapshot('older recovery without requests')); await checkpoint();
    assert.deepEqual(f.state.value, current);
    assert.equal(f.canSend(), false);
    assert.equal(f.state.reconnecting, false);
  } finally { f.cleanup(); }
});

test('cleanup or changed login generation rejects late recovery results and failures', async () => {
  for (const invalidate of ['cleanup', 'login']) for (const fails of [false, true]) {
    const f = fixture();
    try {
      f.publish(snapshot('original'));
      f.stream.dispatchEvent(new Event('error'));
      f.stream.dispatchEvent(new Event('open'));
      const before = f.state.value;
      if (invalidate === 'cleanup') f.cleanup();
      else f.apiAuthentication.generation++;
      if (fails) f.reads[1].reject(new Error('Prior login recovery error'));
      else f.reads[1].resolve(snapshot('prior login recovery'));
      await checkpoint();
      assert.equal(f.state.value, before);
      assert.deepEqual(f.state.errors, []);
      assert.equal(f.canSend(), false);
      assert.equal(f.state.reconnecting, true);
    } finally { f.cleanup(); }
  }
});


for (const readyState of [1, 2]) test(`returning to a visible page replaces a silent ${readyState === 1 ? 'OPEN' : 'CLOSED'} stream and refreshes Send`, async () => {
  const f = fixture();
  try {
    f.resolveInitial(snapshot('before background')); await checkpoint();
    f.stream.readyState = readyState;
    f.visibility('hidden');
    assert.equal(f.streams.length, 1, 'backgrounding alone does not start recovery');
    f.visibility('visible');
    assert.equal(f.stream.closed, true, 'the stranded transport is closed');
    assert.equal(f.streams.length, 2);
    assert.equal(f.reads.length, 2, 'foreground recovery does not wait for a stranded stream event');
    assert.equal(f.canSend(), false, 'fresh state is required before Send returns');
    f.streams[1].dispatchEvent(new Event('open'));
    assert.equal(f.canSend(), false, 'new transport alone cannot enable Send');
    f.reads[1].resolve(snapshot('fresh foreground state')); await checkpoint();
    assert.equal(f.canSend(), true);
    assert.equal(f.state.reconnecting, false);
    assert.ok(f.requests.every(route => route === 'state' || route === 'session'));
  } finally { f.cleanup(); }
});

test('ordinary pageshow and online while hidden do not replace transport; visible online and persisted pageshow recover', async () => {
  const f = fixture();
  try {
    f.resolveInitial(snapshot('initial')); await checkpoint();
    f.pageshow(false);
    f.visibility('hidden'); f.online();
    assert.equal(f.streams.length, 1); assert.equal(f.reads.length, 1);
    f.visibility('visible');
    f.reads[1].resolve(snapshot('visible again')); await checkpoint();
    f.online();
    assert.equal(f.streams.length, 3);
    f.reads[2].resolve(snapshot('online again')); await checkpoint();
    f.pageshow(true);
    assert.equal(f.streams.length, 4);
    assert.equal(f.canSend(), false);
    f.reads[3].resolve(snapshot('restored page')); await checkpoint();
    assert.equal(f.canSend(), true);
  } finally { f.cleanup(); }
});

test('a burst of lifecycle events shares one current recovery', async () => {
  const f = fixture();
  try {
    f.resolveInitial(snapshot('initial')); await checkpoint();
    f.visibility('hidden'); f.visibility('visible');
    f.online(); f.pageshow(true); f.visibility('visible');
    assert.equal(f.streams.length, 2, 'overlapping lifecycle signals reuse the pending transport');
    assert.equal(f.reads.length, 2);
    f.streams[1].dispatchEvent(new Event('open'));
    f.streams[1].dispatchEvent(new Event('heartbeat'));
    assert.equal(f.reads.length, 2);
    f.reads[1].resolve(snapshot('recovered')); await checkpoint();
    assert.equal(f.canSend(), true);
  } finally { f.cleanup(); }
});

test('another real background cycle supersedes a hanging recovery and obsolete transport cannot erase questions', async () => {
  const f = fixture();
  try {
    f.resolveInitial(snapshot('initial')); await checkpoint();
    f.visibility('hidden'); f.visibility('visible');
    const obsoleteStream = f.streams[1], obsoleteRead = f.reads[1];
    f.visibility('hidden'); f.visibility('visible'); await checkpoint();
    assert.equal(f.streams.length, 3);
    assert.equal(obsoleteStream.closed, true);
    assert.equal(obsoleteRead.signal.aborted, true);
    assert.equal(f.reads.length, 3);
    const current = snapshot('new native question', ['must-answer']);
    f.streams[2].dispatchEvent(new MessageEvent('message', { data: JSON.stringify(current) }));
    obsoleteStream.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(snapshot('obsolete no questions')) }));
    obsoleteRead.resolve(snapshot('obsolete read')); await checkpoint();
    assert.deepEqual(f.state.value, current);
    assert.equal(f.canSend(), false);
    assert.deepEqual(f.state.errors, [], 'superseded aborts remain silent');
  } finally { f.cleanup(); }
});

test('a hanging recovery read times out once and retries only after a later transport signal', async () => {
  const f = fixture();
  try {
    f.resolveInitial(snapshot('initial')); await checkpoint();
    f.visibility('hidden'); f.visibility('visible');
    const current = f.streams[1], read = f.reads[1];
    f.advance(14_999); await checkpoint();
    assert.equal(read.signal.aborted, false);
    f.advance(1); await checkpoint();
    assert.equal(read.signal.aborted, true);
    assert.equal(f.canSend(), false);
    assert.equal(f.state.reconnecting, true);
    assert.equal(f.reads.length, 2);
    assert.ok(f.state.error, 'timeout leaves useful recovery feedback');
    f.advance(60_000); await checkpoint();
    assert.equal(f.reads.length, 2, 'timeout creates no polling loop');
    current.dispatchEvent(new Event('heartbeat'));
    assert.equal(f.reads.length, 3);
    f.reads[2].resolve(snapshot('recovered after timeout')); await checkpoint();
    assert.equal(f.canSend(), true);
    assert.equal(f.state.error, '', 'successful recovery removes its own obsolete error');
  } finally { f.cleanup(); }
});

test('a current snapshot aborts its pending read and removes its deadline', async () => {
  const f = fixture();
  try {
    f.resolveInitial(snapshot('initial')); await checkpoint();
    f.visibility('hidden'); f.visibility('visible');
    const fresh = snapshot('fresh question', ['approval']);
    f.streams[1].dispatchEvent(new MessageEvent('message', { data: JSON.stringify(fresh) })); await checkpoint();
    assert.equal(f.reads[1].signal.aborted, true);
    assert.equal(f.timers.size, 0);
    f.advance(30_000); await checkpoint();
    assert.deepEqual(f.state.value, fresh);
    assert.deepEqual(f.state.errors, []);
    assert.equal(f.canSend(), false);
  } finally { f.cleanup(); }
});

test('cleanup aborts recovery and prevents later lifecycle events or deadlines from restarting it', async () => {
  const f = fixture();
  f.resolveInitial(snapshot('initial')); await checkpoint();
  f.visibility('hidden'); f.visibility('visible');
  const read = f.reads[1], current = f.streams[1];
  f.cleanup(); await checkpoint();
  assert.equal(current.closed, true); assert.equal(read.signal.aborted, true);
  assert.equal(f.timers.size, 0);
  f.visibility('hidden'); f.visibility('visible'); f.online(); f.pageshow(true); f.advance(30_000); await checkpoint();
  assert.equal(f.streams.length, 2); assert.equal(f.reads.length, 2);
  assert.deepEqual(f.state.errors, []);
});

test('lifecycle events and late state from an old authentication generation cannot replace the current login', async () => {
  const f = fixture();
  try {
    f.resolveInitial(snapshot('initial')); await checkpoint();
    f.visibility('hidden'); f.visibility('visible');
    const before = f.state.value;
    f.apiAuthentication.generation++;
    f.reads[1].resolve(snapshot('old login response')); await checkpoint();
    f.visibility('hidden'); f.visibility('visible'); f.online(); f.pageshow(true);
    assert.equal(f.streams.length, 2); assert.equal(f.reads.length, 2);
    assert.equal(f.state.value, before); assert.equal(f.canSend(), false);
    assert.deepEqual(f.state.errors, []);
  } finally { f.cleanup(); }
});

test('foreground recovery retains the native connection and unanswered request Send gates', async () => {
  for (const nativeState of [
    { ...snapshot('native offline'), codexConnected: false },
    snapshot('native approval', ['approval']),
    { ...snapshot('native request details unavailable'), agents: [{ ...snapshot('worker').agents[0], status: 'attention' }] },
  ]) {
    const f = fixture();
    try {
      f.resolveInitial(snapshot('initial')); await checkpoint();
      f.visibility('hidden'); f.visibility('visible');
      f.reads[1].resolve(nativeState); await checkpoint();
      assert.deepEqual(f.state.value, nativeState);
      assert.equal(f.state.reconnecting, false);
      assert.equal(f.canSend(), false);
    } finally { f.cleanup(); }
  }
});

test('successful recovery clears only its own error and preserves unrelated action failures', async () => {
  const f = fixture();
  try {
    f.resolveInitial(snapshot('initial')); await checkpoint();
    f.visibility('hidden'); f.visibility('visible');
    f.reads[1].reject(new Error('Recovery network failed')); await checkpoint();
    f.state.error = 'A separate manual action failed';
    f.streams[1].dispatchEvent(new Event('heartbeat'));
    f.reads[2].resolve(snapshot('recovered')); await checkpoint();
    assert.equal(f.state.error, 'A separate manual action failed');
    assert.equal(f.canSend(), true);
  } finally { f.cleanup(); }
});


test('foreground recovery supersedes an unfinished initial read without exposing its stale native state', async () => {
  const f = fixture();
  try {
    f.visibility('hidden'); f.visibility('visible'); await checkpoint();
    assert.equal(f.reads[0].signal.aborted, true);
    assert.equal(f.reads.length, 2);
    f.resolveInitial(snapshot('obsolete initial state'));
    const fresh = snapshot('current foreground question', ['approval']);
    f.reads[1].resolve(fresh); await checkpoint();
    assert.deepEqual(f.state.value, fresh);
    assert.equal(f.canSend(), false);
    assert.deepEqual(f.state.errors, []);
  } finally { f.cleanup(); }
});

test('foreground recovery preserves text and image drafts and their readiness gates', async () => {
  const image = { id: 'draft-image', dataUrl: 'data:image/png;base64,AAAA', name: 'draft.png' };
  for (const draft of [
    { text: 'Keep my typed message', images: [image] },
    { text: '', images: [image] },
    { text: 'Image still preparing', images: [{ id: 'preparing', name: 'pending.png' }] },
  ]) {
    const saved = structuredClone(draft), f = fixture({ draft });
    try {
      f.resolveInitial(snapshot('initial')); await checkpoint();
      f.visibility('hidden'); f.visibility('visible');
      assert.deepEqual(f.draft, saved);
      assert.equal(f.canSend(), false);
      f.reads[1].resolve(snapshot('recovered')); await checkpoint();
      assert.deepEqual(f.draft, saved, 'recovery does not clear or recreate pending draft objects');
      assert.equal(f.canSend(), hasReadyDraft(saved.text, saved.images), 'an unfinished attachment still blocks Send');
      assert.ok(f.requests.every(route => route === 'state' || route === 'session'), 'recovery never submits text or attachments');
    } finally { f.cleanup(); }
  }
});
