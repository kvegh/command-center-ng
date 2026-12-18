import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { ClaudeSessions, addClaudeMessage, CLAUDE_APPROVAL, CLAUDE_QUESTION, CLAUDE_ELICITATION } from '../server/claude.mjs';
import { Workspace } from '../server/workspace.mjs';
import { WorkspacePersistence, workspaceRecord } from '../server/workspace-store.mjs';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const nativeId = '11111111-2222-4333-8444-555555555555';
const workerId = 'claude-' + nativeId;
const imageData = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWmQAAAAASUVORK5CYII=';
const imageUrl = 'data:image/png;base64,' + imageData;
const tick = () => new Promise(resolve => setImmediate(resolve));
async function until(check) { for (let n = 0; n < 30; n++) { if (check()) return; await tick(); } assert.ok(check(), 'Expected SDK event was not handled.'); }

class Events {
  values = []; waiting = null; ended = false;
  push(value) { if (this.waiting) { this.waiting({ value, done: false }); this.waiting = null; } else this.values.push(value); }
  next() { if (this.values.length) return Promise.resolve({ value: this.values.shift(), done: false }); if (this.ended) return Promise.resolve({ done: true }); return new Promise(resolve => { this.waiting = resolve; }); }
  close() { this.ended = true; this.waiting?.({ done: true }); this.waiting = null; }
  [Symbol.asyncIterator]() { return this; }
}

async function fixture({ active = [], history = [] } = {}) {
  const calls = [], queries = [], controls = [];
  const info = { sessionId: nativeId, cwd: '/example/project', summary: 'Review local project', firstPrompt: 'Review local project' };
  const sdk = {
    listSessions: async options => { calls.push(['listSessions', options]); return [info]; },
    getSessionInfo: async id => { calls.push(['getSessionInfo', id]); return id === nativeId ? info : undefined; },
    getSessionMessages: async (id, options) => { calls.push(['getSessionMessages', id, options]); return history; },
    query(params) {
      const query = new Events(); query.params = params; queries.push(query);
      query.interrupt = async () => { controls.push(['interrupt']); };
      query.supportedModels = async () => [{ value: 'native-model', displayName: 'Native model', description: '', supportedEffortLevels: ['medium', 'high'] }];
      query.setModel = async value => { controls.push(['model', value]); };
      query.applyFlagSettings = async value => { controls.push(['settings', value]); };
      query.setPermissionMode = async value => { controls.push(['permissionMode', value]); };
      return query;
    }
  };
  const runtime = new ClaudeSessions({ loadSdk: async () => sdk, executable: async () => '/example/bin/claude', activeSessions: async () => active });
  assert.equal(await runtime.initialize(), true);
  return { runtime, sdk, calls, queries, controls, info, close: () => runtime.shutdown() };
}

test('new Claude sessions wait for persisted history without starting a native query', async () => {
  const f = await fixture();
  try {
    const agent = f.runtime.create('/example/new-project', 'Import a prepared handover');
    f.sdk.getSessionMessages = async () => { assert.fail('An unpersisted session has no history to read.'); };
    const messages = agent.messages;
    await f.runtime.refresh(agent);
    assert.equal(agent.messages, messages); assert.equal(agent.newSession, true);
    assert.equal(agent.canSend, true); assert.equal(agent.thread.status.type, 'idle');
    assert.equal(agent.observeError ?? null, null); assert.equal(agent.historyVersion, undefined);
    assert.equal(f.queries.length, 0); assert.deepEqual(f.controls, []);
  } finally { await f.close(); }
});

test('persisted Claude sessions still report missing history without replacing their messages', async () => {
  const history = [{ type: 'assistant', uuid: 'saved-reply', message: { content: 'Saved native reply.' } }];
  const f = await fixture({ history });
  try {
    const agent = await f.runtime.open(workerId), messages = agent.messages;
    const reads = f.calls.filter(([name]) => name === 'getSessionMessages').length;
    f.sdk.getSessionInfo = async () => undefined;
    await assert.rejects(f.runtime.refresh(agent), error => error.status === 404);
    assert.equal(agent.canSend, false); assert.equal(agent.messages, messages);
    assert.equal(agent.messages[0].text, 'Saved native reply.');
    assert.equal(f.calls.filter(([name]) => name === 'getSessionMessages').length, reads);
    assert.equal(f.queries.length, 0); assert.deepEqual(f.controls, []);
  } finally { await f.close(); }
});

test('matching live Claude progress clears a stale refresh error without resolving native input', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId);
    const receipt = await f.runtime.send(agent, 'Continue the handover.');
    const query = f.queries[0], turnId = agent.turnId;
    let permissionResolved = false;
    void query.params.options.canUseTool('Bash', { command: 'read-project-metadata' }, { requestId: 'pending-approval', toolUseID: 'pending-tool', signal: new AbortController().signal }).then(() => { permissionResolved = true; });
    const question = agent.questions[0], queuedInput = agent.messages.find(message => message.nativeMessageId === receipt.messageId);
    agent.permissionMode = 'default';
    agent.observeError = 'Session was not found during its first history refresh.';
    agent.runError = 'An unrelated earlier run failed.';
    const staleError = agent.observeError;
    query.push({ type: 'system', subtype: 'status' }); await tick();
    assert.equal(agent.observeError, staleError, 'an event without session identity is not recovery evidence');
    await f.runtime.refresh(agent);
    assert.equal(agent.observeError, staleError, 'skipping a managed refresh is not recovery evidence');
    query.push({ type: 'assistant', uuid: 'native-progress', session_id: nativeId, message: { content: 'I am continuing the existing work.' } });
    await until(() => agent.messages.some(message => message.nativeMessageId === 'native-progress'));
    assert.equal(agent.observeError, null); assert.equal(Number.isFinite(Date.parse(agent.lastNativeEventAt)), true);
    assert.equal(f.runtime.runs.has(agent.id), true); assert.equal(agent.turnId, turnId);
    assert.equal(agent.questions[0], question); assert.equal(question.responding, undefined);
    assert.equal(f.runtime.requests.size, 1); assert.equal(permissionResolved, false); assert.equal(agent.permissionMode, 'default');
    assert.equal(agent.runError, 'An unrelated earlier run failed.');
    assert.equal(agent.messages.find(message => message.nativeMessageId === receipt.messageId), queuedInput);
    assert.equal(queuedInput.inputState, 'queued', 'assistant activity is not acknowledgement of queued user input');
    assert.equal(f.queries.length, 1); assert.deepEqual(f.controls, []);
  } finally { await f.close(); }
});

test('foreign Claude session activity cannot clear a refresh error or continue the managed run', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId); await f.runtime.send(agent, 'Continue existing work.');
    const staleError = 'The current session history could not be read.';
    agent.observeError = staleError;
    f.queries[0].push({ type: 'assistant', uuid: 'foreign-progress', session_id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', message: { content: 'A different session is working.' } });
    await until(() => !f.runtime.runs.has(agent.id));
    assert.equal(agent.observeError, staleError); assert.equal(agent.lastNativeEventAt, undefined);
    assert.equal(agent.messages.some(message => message.nativeMessageId === 'foreign-progress'), false);
    assert.equal(agent.thread.status.type, 'systemError'); assert.match(agent.runError, /different session identity/);
  } finally { await f.close(); }
});

test('delayed Claude session metadata cannot disable a managed conversation that started meanwhile', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId);
    let finishInfo;
    f.sdk.getSessionInfo = () => new Promise(resolve => { finishInfo = resolve; });
    const refresh = f.runtime.refresh(agent);
    await until(() => !!finishInfo);
    const receipt = await f.runtime.send(agent, 'Continue after restoring this conversation.');
    f.queries[0].push({ type: 'system', subtype: 'init', session_id: nativeId, permissionMode: 'default' });
    await until(() => agent.permissionMode === 'default');
    finishInfo(undefined); await refresh;
    assert.equal(agent.canSend, true); assert.equal(agent.observeError, null);
    assert.equal(agent.thread.status.type, 'active'); assert.equal(agent.turnId, receipt.turnId);
    assert.equal(agent.messages.some(message => message.nativeMessageId === receipt.messageId), true);
    assert.equal(f.queries.length, 1); assert.deepEqual(f.controls, []);
  } finally { await f.close(); }
});

test('a delayed Claude history failure cannot restore a refresh banner after native activity', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId), rpc = new EventEmitter(); rpc.ready = false;
    const workspace = new Workspace(rpc, { beads: null, claude: f.runtime });
    workspace.agents.set(agent.id, agent);
    let failHistory;
    f.sdk.getSessionMessages = () => new Promise((_resolve, reject) => { failHistory = reject; });
    const refresh = workspace.refreshObserved(agent.id);
    await until(() => !!failHistory);
    const receipt = await f.runtime.send(agent, 'Keep the current work.');
    f.queries[0].push({ type: 'assistant', uuid: 'new-live-reply', session_id: nativeId, message: { content: 'Native work is continuing.' } });
    await until(() => agent.messages.some(message => message.nativeMessageId === 'new-live-reply'));
    const messages = agent.messages;
    failHistory(new Error('The earlier history read could not find the session.')); await refresh;
    assert.equal(agent.observeError, null); assert.equal(agent.canSend, true);
    assert.equal(agent.messages, messages); assert.equal(agent.turnId, receipt.turnId);
    assert.equal(agent.messages.some(message => message.nativeMessageId === receipt.messageId), true);
    assert.equal(agent.thread.status.type, 'active'); assert.equal(f.runtime.runs.has(agent.id), true);
    assert.equal(f.queries.length, 1); assert.deepEqual(f.controls, []);
  } finally { await f.close(); }
});

test('a delayed Claude process listing cannot mark newer managed work idle or replace its history', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId);
    let finishActive;
    f.runtime.active = async force => force ? new Set() : new Promise(resolve => { finishActive = resolve; });
    const refresh = f.runtime.refresh(agent);
    await until(() => !!finishActive);
    const receipt = await f.runtime.send(agent, 'Continue with the same conversation.');
    f.queries[0].push({ type: 'assistant', uuid: 'current-live-reply', session_id: nativeId, message: { content: 'The current turn is still running.' } });
    await until(() => agent.messages.some(message => message.nativeMessageId === 'current-live-reply'));
    const messages = agent.messages;
    finishActive(new Set()); await refresh;
    assert.equal(agent.thread.status.type, 'active'); assert.equal(agent.turnId, receipt.turnId);
    assert.equal(agent.messages, messages); assert.equal(agent.canSend, true);
    assert.equal(agent.observeError, null); assert.equal(f.runtime.runs.has(agent.id), true);
    assert.equal(f.queries.length, 1); assert.deepEqual(f.controls, []);
  } finally { await f.close(); }
});

test('Claude history uses native message timestamps and leaves missing or invalid times unknown', async () => {
  const history = [
    { type: 'assistant', uuid: 'timed-history', timestamp: '2026-11-05T10:20:00Z', message: { content: 'Recorded answer.' } },
    { type: 'user', uuid: 'unknown-history', message: { content: 'An older question.' } },
    { type: 'assistant', uuid: 'invalid-history', timestamp: 'not-a-time', message: { content: 'An untimed answer.' } }
  ];
  const f = await fixture({ history });
  try {
    const agent = await f.runtime.open(workerId);
    assert.equal(agent.messages[0].timestamp, '2026-11-05T10:20:00.000Z'); assert.equal(agent.messages[0].timestampSource, 'native');
    assert.equal(agent.messages[1].timestamp, undefined); assert.equal(agent.messages[2].timestamp, undefined);
    agent.messages[1].timestamp = '2026-11-05T10:21:00.000Z'; agent.messages[1].timestampSource = 'received';
    history.push({ type: 'user', uuid: 'another-old-message', message: { content: 'Another older question.' } });
    await f.runtime.refresh(agent);
    assert.equal(agent.messages[1].timestamp, '2026-11-05T10:21:00.000Z'); assert.equal(agent.messages[1].timestampSource, 'received');
    assert.equal(agent.messages.at(-1).timestamp, undefined, 'history refresh must not stamp an old message with the current time');
    assert.equal(f.queries.length, 0, 'reading timestamps does not start a model');
  } finally { await f.close(); }
});

test('Claude subagent authorship comes from an exact session and spawning tool, never copied message text', async () => {
  const call = { type: 'assistant', uuid: 'agent-call', session_id: nativeId, message: { content: [{ type: 'tool_use', id: 'spawn-check', name: 'Agent', input: { name: 'Review\u202ename', description: 'Review project', subagent_type: 'general-purpose' } }] } };
  const child = { type: 'assistant', uuid: 'child-progress', session_id: nativeId, parent_tool_use_id: 'spawn-check', message: { content: 'Now checking the firewall.', model: 'child-model', stop_reason: 'end_turn' } };
  const history = [call, child, { ...child, uuid: 'unnamed-child', parent_tool_use_id: 'unknown-spawn', task_description: undefined },
    { ...child, uuid: 'unbound-child', session_id: undefined },
    { ...child, uuid: 'ordinary-human', type: 'user', parent_tool_use_id: null, message: { content: 'Message from subagent Review name: user-written text' } },
    { ...child, uuid: 'child-input', type: 'user', message: { content: 'Prompt inside the subagent.' } },
    { type: 'assistant', uuid: 'parent-answer', session_id: nativeId, message: { content: 'Parent reply.', model: 'parent-model', stop_reason: 'end_turn' } }];
  const f = await fixture({ history });
  try {
    const agent = await f.runtime.open(workerId);
    const find = id => agent.messages.find(item => item.nativeMessageId === id);
    assert.deepEqual(find('child-progress').subagent, { id: 'spawn-check', name: 'Review name' });
    assert.equal(find('child-progress').text, 'Now checking the firewall.'); assert.equal(find('child-progress').branchable, false);
    assert.deepEqual(find('unnamed-child').subagent, { id: 'unknown-spawn' });
    assert.equal(find('unbound-child').subagent, undefined); assert.equal(find('unbound-child').branchable, false);
    assert.equal(find('ordinary-human').type, 'user'); assert.equal(find('ordinary-human').subagent, undefined);
    assert.equal(find('child-input').type, 'activity'); assert.equal(find('child-input').text, 'Prompt inside the subagent.');
    assert.deepEqual(find('child-input').subagent, { id: 'spawn-check', name: 'Review name' });
    assert.equal(find('child-input').activityTitle, 'Message from subagent Review name');
    assert.equal(find('parent-answer').subagent, undefined); assert.equal(find('parent-answer').branchable, true);
    assert.equal(agent.model, 'parent-model'); assert.equal(agent.currentTurnModel, 'parent-model'); assert.equal(f.queries.length, 0);
    await f.runtime.refresh(agent);
    assert.deepEqual(find('child-progress').subagent, { id: 'spawn-check', name: 'Review name' });
  } finally { await f.close(); }
});

test('Claude interleaved parent and child streams retain separate authors and only parent output advances report hooks', async () => {
  const f = await fixture(), reports = [];
  f.runtime.on('assistantMessageCompleted', (_id, message) => reports.push(message));
  try {
    const agent = await f.runtime.open(workerId); await f.runtime.send(agent, 'Review the project.');
    const query = f.queries[0], turnId = agent.turnId;
    const stream = (parent, event) => ({ type: 'stream_event', session_id: nativeId, parent_tool_use_id: parent, event });
    const start = (parent, id, model) => stream(parent, { type: 'message_start', message: { id, model } });
    const delta = (parent, text) => stream(parent, { type: 'content_block_delta', delta: { type: 'text_delta', text } });
    query.push({ type: 'system', subtype: 'task_started', session_id: nativeId, tool_use_id: 'spawn-a', description: 'Firewall review' });
    query.push(start(null, 'main', 'parent-model')); query.push(delta(null, 'Parent '));
    query.push(start('spawn-a', 'child-a', 'child-model')); query.push(delta('spawn-a', 'Child A '));
    query.push(start('spawn-b', 'child-b', 'other-child-model')); query.push(delta('spawn-b', 'Child B '));
    query.push(delta(null, 'continued.')); query.push(delta('spawn-a', 'continued.'));
    await until(() => agent.messages.some(item => item.text === 'Child A continued.'));
    const partials = agent.messages.filter(item => item.type === 'assistant');
    assert.equal(partials.length, 3);
    assert.equal(partials.find(item => !item.subagent).text, 'Parent continued.');
    assert.deepEqual(partials.find(item => item.text === 'Child A continued.').subagent, { id: 'spawn-a', name: 'Firewall review' });
    assert.deepEqual(partials.find(item => item.text === 'Child B ').subagent, { id: 'spawn-b' });
    assert.equal(agent.model, 'parent-model'); assert.equal(reports.length, 0);
    query.push({ type: 'user', uuid: 'forwarded-input', session_id: nativeId, parent_tool_use_id: 'spawn-b', message: { content: 'Native child input.' } });
    await until(() => agent.messages.some(item => item.nativeMessageId === 'forwarded-input'));
    assert.equal(agent.messages.find(item => item.nativeMessageId === 'forwarded-input').activityTitle, 'Message from subagent spawn-b');
    query.push({ type: 'system', subtype: 'task_progress', session_id: nativeId, tool_use_id: 'spawn-b', description: 'Package review' });
    await until(() => agent.messages.find(item => item.nativeMessageId === 'forwarded-input')?.activityTitle === 'Message from subagent Package review');
    assert.deepEqual(agent.messages.find(item => item.text === 'Child B ').subagent, { id: 'spawn-b', name: 'Package review' });
    query.push({ type: 'assistant', uuid: 'child-a-complete', session_id: nativeId, parent_tool_use_id: 'spawn-a', message: { content: 'Child A result.', model: 'child-model', stop_reason: 'end_turn' } });
    await until(() => agent.messages.some(item => item.nativeMessageId === 'child-a-complete'));
    assert.equal(agent.messages.some(item => item.text === 'Parent continued.'), true, 'child completion retains the parent partial');
    assert.equal(agent.messages.some(item => item.text === 'Child B '), true, 'child completion retains the sibling partial');
    assert.equal(reports.length, 0); assert.equal(agent.turnId, turnId); assert.equal(agent.model, 'parent-model');
    query.push({ type: 'assistant', uuid: 'main-complete', session_id: nativeId, parent_tool_use_id: null, message: { content: 'Parent result.', model: 'parent-model', stop_reason: 'end_turn' } });
    await until(() => reports.length === 1);
    assert.equal(reports[0].text, 'Parent result.'); assert.equal(reports[0].id, 'stream-main');
    query.push({ type: 'assistant', uuid: 'child-b-complete', session_id: nativeId, parent_tool_use_id: 'spawn-b', message: { content: 'Child B result.', stop_reason: 'end_turn' } });
    query.push({ type: 'result', session_id: nativeId, is_error: false });
    await until(() => !agent.turnId);
    assert.equal(agent.messages.find(item => item.nativeMessageId === 'main-complete').branchable, true);
    assert.equal(agent.messages.find(item => item.nativeMessageId === 'child-b-complete').branchable, false);
    assert.equal(reports.length, 1); assert.deepEqual(f.controls, []);
    assert.equal(query.params.options.forwardSubagentText, undefined, 'authorship does not broaden native forwarding');
  } finally { await f.close(); }
});

test('Claude sends image-only and text-plus-image prompts through native SDK content without duplicating echoes', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId);
    await f.runtime.send(agent, '', { images: [{ dataUrl: imageUrl }] });
    const query = f.queries[0], first = (await query.params.prompt.next()).value;
    assert.deepEqual(first.message.content, [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: imageData } }]);
    assert.equal(agent.messages.at(-1).text, ''); assert.equal(agent.messages.at(-1).images[0].dataUrl, imageUrl);
    const sentTime = agent.messages.at(-1).timestamp;
    query.push({ ...first, type: 'user', message: { role: 'user', content: [...first.message.content, { type: 'text', text: '' }] } });
    await tick();
    assert.equal(agent.messages.filter(message => message.nativeMessageId === first.uuid).length, 1);
    assert.equal(agent.messages.at(-1).timestamp, sentTime);
    await f.runtime.send(agent, 'Explain the screenshot.', { images: [{ dataUrl: imageUrl }], priority: 'next' });
    const second = (await query.params.prompt.next()).value;
    assert.equal(second.priority, 'next'); assert.equal(second.message.content[0].type, 'image');
    assert.deepEqual(second.message.content[1], { type: 'text', text: 'Explain the screenshot.' });
    query.push(second); await tick();
    const messages = agent.messages.filter(message => message.nativeMessageId === second.uuid);
    assert.equal(messages.length, 1); assert.equal(messages[0].text, 'Explain the screenshot.'); assert.equal(messages[0].images.length, 1);
    await f.runtime.send(agent, 'Plain follow-up.');
    assert.equal((await query.params.prompt.next()).value.message.content, 'Plain follow-up.', 'text-only reports/controls keep their native string input');
    assert.equal(f.queries.length, 1); assert.equal(f.controls.length, 0, 'image input does not interrupt or change native controls');
  } finally { await f.close(); }
});

test('Claude native history retains bounded inline user images with their caption and ignores remote or unsupported sources', async () => {
  const history = [{ type: 'user', uuid: 'native-image-history', timestamp: '2026-11-05T10:20:00Z', message: { content: [
    { type: 'text', text: 'What is shown?' },
    { type: 'image', source: { type: 'base64', media_type: 'image/png', data: imageData } },
    { type: 'image', source: { type: 'url', url: 'https://untrusted.example/image.png' } },
    { type: 'image', source: { type: 'base64', media_type: 'image/svg+xml', data: 'PHN2Zy8+' } }
  ] } }];
  const f = await fixture({ history });
  try {
    const agent = await f.runtime.open(workerId);
    assert.equal(agent.messages.length, 1); assert.equal(agent.messages[0].id, 'native-image-history:0');
    assert.equal(agent.messages[0].text, 'What is shown?'); assert.equal(agent.messages[0].images.length, 1);
    assert.equal(agent.messages[0].images[0].dataUrl, imageUrl); assert.equal(agent.messages[0].images[0].mimeType, 'image/png');
    assert.equal(agent.messages[0].timestampSource, 'native');
    await f.runtime.refresh(agent);
    assert.equal(agent.messages[0].images[0].dataUrl, imageUrl); assert.equal(f.queries.length, 0);
  } finally { await f.close(); }
});

test('Claude report inputs use native synthetic metadata without displaying prompts or hiding real user text and report output', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId), text = 'Standard Task Report.';
    await f.runtime.send(agent, text, { report: true, priority: 'next' });
    const query = f.queries[0], report = (await query.params.prompt.next()).value;
    assert.equal(report.isSynthetic, true); assert.equal(report.priority, 'next');
    assert.match(report.uuid, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
    assert.equal(report.message.content, text); assert.equal(agent.messages.length, 0, 'no optimistic report prompt');
    query.push({ ...report, isReplay: true }); await tick();
    assert.equal(agent.messages.length, 0, 'native report echo is also silent');
    await f.runtime.send(agent, 'Cancel previous agent-owned schedule.', { reportSetting: true, priority: 'next' });
    const setting = (await query.params.prompt.next()).value;
    assert.equal(setting.isSynthetic, true); query.push(setting); await tick(); assert.equal(agent.messages.length, 0);
    query.push({ type: 'assistant', uuid: 'actual-report', session_id: nativeId, message: { content: [{ type: 'text', text: '🟩 Done: current release published.' }] } });
    await until(() => agent.messages.length === 1);
    assert.equal(agent.messages[0].type, 'assistant'); assert.match(agent.messages[0].text, /current release published/);
    await f.runtime.send(agent, text);
    const user = (await query.params.prompt.next()).value;
    assert.equal(user.isSynthetic, undefined, 'ordinary user text is not classified by matching its content');
    query.push(user); await tick();
    assert.equal(agent.messages.filter(message => message.type === 'user').length, 1);
    assert.equal(agent.messages.at(-1).text, text); assert.deepEqual(f.controls, [], 'report delivery does not interrupt native work or change permissions');
  } finally { await f.close(); }
});

test('Claude synthetic user echoes retain tool-result reconciliation', () => {
  const agent = { messages: [] };
  addClaudeMessage(agent, { type: 'assistant', uuid: 'tool-call', message: { content: [{ type: 'tool_use', id: 'read-project', name: 'Read', input: { file_path: '/example/project/README.md' } }] } });
  addClaudeMessage(agent, { type: 'user', uuid: 'tool-result', isSynthetic: true, message: { content: [{ type: 'text', text: 'Hidden control.' }, { type: 'tool_result', tool_use_id: 'read-project', content: 'Project documentation.' }] } });
  assert.equal(agent.messages.length, 1); assert.equal(agent.messages[0].type, 'activity');
  assert.equal(agent.messages[0].state, 'completed'); assert.match(agent.messages[0].text, /Project documentation/);
});

test('Claude input stays queued until its exact ordinary native echo arrives', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId), receipt = await f.runtime.send(agent, 'Continue the existing review.');
    const query = f.queries[0], nativeInput = (await query.params.prompt.next()).value;
    const queued = () => agent.messages.find(message => message.nativeMessageId === receipt.messageId);
    assert.equal(receipt.messageId, nativeInput.uuid); assert.equal(queued().inputState, 'queued');
    assert.equal(agent.lastNativeEventAt, undefined, 'local stream insertion is not native progress');
    const timestamp = queued().timestamp;
    query.push({ ...nativeInput, isSynthetic: true }); await tick();
    assert.equal(queued().inputState, 'queued', 'synthetic input does not acknowledge an ordinary input');
    query.push({ ...nativeInput, session_id: undefined }); await tick();
    assert.equal(queued().inputState, 'queued', 'an unbound echo cannot acknowledge this session');
    query.push({ ...nativeInput, uuid: 'different-user-message' }); await tick();
    assert.equal(queued().inputState, 'queued', 'a different native user message is not this receipt');
    assert.equal(agent.messages.find(message => message.nativeMessageId === 'different-user-message').inputState, undefined);
    query.push(nativeInput); await until(() => queued().inputState === 'received');
    assert.equal(queued().timestamp, timestamp); assert.equal(queued().text, 'Continue the existing review.');
    assert.equal(Number.isFinite(Date.parse(agent.lastNativeEventAt)), true);
    assert.equal(agent.messages.filter(message => message.nativeMessageId === receipt.messageId).length, 1);
    assert.deepEqual(f.controls, []);
  } finally { await f.close(); }
});

test('Claude failed input-stream insertion leaves its exact optimistic input unconfirmed', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId); await f.runtime.send(agent, 'Initial queued input.');
    const job = f.runtime.runs.get(workerId); job.inputs.close();
    await assert.rejects(f.runtime.send(agent, 'The next input.'), /input stream has ended/);
    assert.equal(agent.messages.at(-1).text, 'The next input.'); assert.equal(agent.messages.at(-1).inputState, 'unconfirmed');
    assert.equal(agent.messages[0].inputState, 'queued'); assert.equal(agent.lastNativeEventAt, undefined);
    assert.equal(f.queries.length, 1, 'a failed push must not start another process or resend');
  } finally { await f.close(); }
});

test('Claude tool progress updates exact requested activity immutably without claiming execution from a request', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId); await f.runtime.send(agent, 'Inspect package metadata.');
    const query = f.queries[0];
    const request = { type: 'assistant', uuid: 'requested-tool', session_id: nativeId, timestamp: '2026-11-17T14:20:00Z', message: { content: [{ type: 'tool_use', id: 'package-query', name: 'Bash', input: { command: 'inspect-package-metadata', description: 'Read package dependencies.' } }] } };
    query.push(request); await until(() => agent.messages.some(message => message.id === 'tool:package-query'));
    const requested = agent.messages.find(message => message.id === 'tool:package-query');
    assert.deepEqual(requested.nativeTool, { name: 'Bash', description: 'Read package dependencies.', requestedAt: '2026-11-17T14:20:00.000Z', requestedAtSource: 'native' });
    assert.equal(requested.nativeTool.lastProgressAt, undefined); assert.equal(requested.nativeTool.elapsedSeconds, undefined);
    const raw = requested.text, count = agent.messages.length;
    query.push({ type: 'tool_progress', session_id: nativeId, tool_use_id: 'unknown', tool_name: 'Bash', elapsed_time_seconds: 99 }); await tick();
    query.push({ type: 'tool_progress', session_id: nativeId, tool_use_id: 'package-query', tool_name: 'DifferentTool', elapsed_time_seconds: 99 }); await tick();
    query.push({ type: 'tool_progress', tool_use_id: 'package-query', tool_name: 'Bash', elapsed_time_seconds: 99 }); await tick();
    assert.equal(agent.messages.length, count); assert.equal(agent.messages.find(message => message.id === requested.id), requested);
    query.push({ type: 'tool_progress', session_id: nativeId, tool_use_id: 'package-query', tool_name: 'Bash', elapsed_time_seconds: 17.5 });
    await until(() => agent.messages.find(message => message.id === requested.id)?.nativeTool.elapsedSeconds === 17.5);
    const progress = agent.messages.find(message => message.id === requested.id);
    assert.notEqual(progress, requested); assert.notEqual(progress.nativeTool, requested.nativeTool);
    assert.equal(requested.nativeTool.lastProgressAt, undefined, 'a prior React snapshot is not mutated');
    assert.equal(progress.text, raw); assert.equal(progress.nativeTool.requestedAt, requested.nativeTool.requestedAt);
    assert.equal(Number.isFinite(Date.parse(progress.nativeTool.lastProgressAt)), true);
    for (const elapsed of [NaN, Infinity, -1, '18']) {
      query.push({ type: 'tool_progress', session_id: nativeId, tool_use_id: 'package-query', tool_name: 'Bash', elapsed_time_seconds: elapsed }); await tick();
      assert.equal(agent.messages.find(message => message.id === requested.id).nativeTool.elapsedSeconds, 17.5);
    }
    query.push(request); await tick();
    assert.equal(agent.messages.find(message => message.id === requested.id).nativeTool.elapsedSeconds, 17.5, 'a duplicate request does not erase observed progress');
    query.push({ type: 'user', uuid: 'completed-query', session_id: nativeId, message: { content: [{ type: 'tool_result', tool_use_id: 'package-query', content: 'Dependency read completed.' }] } });
    await until(() => agent.messages.find(message => message.id === requested.id)?.state === 'completed');
    const completed = agent.messages.find(message => message.id === requested.id);
    assert.equal(completed.nativeTool.elapsedSeconds, 17.5); assert.match(completed.text, /Dependency read completed/);
    const beforeLateProgress = completed;
    query.push({ type: 'tool_progress', session_id: nativeId, tool_use_id: 'package-query', tool_name: 'Bash', elapsed_time_seconds: 999 }); await tick();
    assert.equal(agent.messages.find(message => message.id === requested.id), beforeLateProgress, 'late progress cannot reactivate a completed tool');
  } finally { await f.close(); }
});

test('Claude history has only recorded tool timing and ordinary reads do not fabricate live activity', async () => {
  const history = [{ type: 'assistant', uuid: 'old-tool', message: { content: [{ type: 'tool_use', id: 'old-read', name: 'Read', input: { description: 'd'.repeat(700) } }] } }];
  const f = await fixture({ history });
  try {
    const agent = await f.runtime.open(workerId);
    assert.equal(agent.messages[0].nativeTool.description.length, 500);
    assert.equal(agent.messages[0].nativeTool.requestedAt, undefined); assert.equal(agent.messages[0].nativeTool.lastProgressAt, undefined);
    assert.equal(agent.lastNativeEventAt, undefined); assert.equal(f.queries.length, 0);
    await f.runtime.send(agent, 'Continue.'); const query = f.queries[0];
    agent.lastNativeEventAt = '2026-11-17T10:00:00.000Z';
    query.push({ type: 'system', subtype: 'status', permissionMode: 'default' }); await tick();
    assert.equal(agent.lastNativeEventAt, '2026-11-17T10:00:00.000Z', 'unbound events are not exact-session evidence');
    query.push({ type: 'system', subtype: 'status', session_id: nativeId, permissionMode: 'default' }); await tick();
    assert.notEqual(agent.lastNativeEventAt, '2026-11-17T10:00:00.000Z');
    const last = agent.lastNativeEventAt;
    query.push({ type: 'tool_progress', session_id: '66666666-7777-4888-8999-aaaaaaaaaaaa', tool_use_id: 'old-read', tool_name: 'Read', elapsed_time_seconds: 5 });
    await until(() => !f.runtime.runs.has(workerId));
    assert.equal(agent.lastNativeEventAt, last); assert.equal(agent.messages.find(message => message.id === 'tool:old-read').nativeTool.elapsedSeconds, undefined);
    assert.match(agent.runError, /different session identity/);
  } finally { await f.close(); }
});

test('Claude emits completed assistant output for report bookkeeping before its long-running turn ends', async () => {
  const f = await fixture(), completed = [];
  f.runtime.on('assistantMessageCompleted', (id, message) => completed.push({ id, message }));
  try {
    const agent = await f.runtime.open(workerId);
    await f.runtime.send(agent, 'Standard Task Report.', { report: true });
    const query = f.queries[0], turn = agent.turnId;
    query.push({ type: 'stream_event', event: { type: 'message_start', message: { id: 'report-stream', model: 'native-model' } } });
    query.push({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: '🟩 Done: partial' } } });
    await tick(); assert.equal(completed.length, 0);
    const text = '🟩 Done: release published.\n🟨 In progress: implementation.\n🟥 Blocked: no blocker.\n🟦 Next: continue.';
    query.push({ type: 'assistant', uuid: 'completed-report', session_id: nativeId, message: { content: [{ type: 'text', text }] } });
    await until(() => completed.length === 1);
    assert.equal(completed[0].id, workerId);
    assert.deepEqual(completed[0].message, { id: 'stream-report-stream', turnId: turn, type: 'assistant', state: 'completed', text });
    assert.equal(agent.turnId, turn); assert.equal(agent.thread.status.type, 'active');
  } finally { await f.close(); }
});

test('Claude image inputs are rejected before a model starts when invalid and cannot take over an external session', async () => {
  const f = await fixture(); const external = await fixture({ active: [nativeId] });
  try {
    const agent = await f.runtime.open(workerId);
    await assert.rejects(f.runtime.send(agent, '', { images: [{ dataUrl: 'https://untrusted.example/image.png' }] }));
    await assert.rejects(f.runtime.send(agent, '', { images: [{ dataUrl: 'data:image/svg+xml;base64,PHN2Zy8+' }] }));
    assert.equal(f.queries.length, 0); assert.equal(agent.messages.length, 0);
    const other = await external.runtime.open(workerId);
    await assert.rejects(external.runtime.send(other, '', { images: [{ dataUrl: imageUrl }] }), /another local process/);
    assert.equal(external.queries.length, 0); assert.equal(external.controls.length, 0);
  } finally { await f.close(); await external.close(); }
});

test('Claude live message times remain stable through streaming, final replacement and user echoes', async t => {
  const initial = Date.parse('2026-11-05T10:20:00Z');
  t.mock.timers.enable({ apis: ['Date'], now: initial });
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId); await f.runtime.send(agent, 'Review this change.');
    const query = f.queries[0], sent = (await query.params.prompt.next()).value;
    assert.equal(agent.messages.at(-1).timestamp, '2026-11-05T10:20:00.000Z');
    assert.equal(sent.timestamp, '2026-11-05T10:20:00.000Z');
    t.mock.timers.setTime(initial + 60000);
    query.push({ type: 'user', uuid: sent.uuid, session_id: nativeId, message: { content: 'Review this change.' } });
    query.push({ type: 'stream_event', session_id: nativeId, event: { type: 'message_start', message: { id: 'timestamp-stream', model: 'native-model' } } });
    query.push({ type: 'stream_event', session_id: nativeId, event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'First' } } });
    await until(() => agent.messages.some(message => message.text === 'First'));
    assert.equal(agent.messages.find(message => message.nativeMessageId === sent.uuid).timestamp, '2026-11-05T10:20:00.000Z');
    const streamed = agent.messages.find(message => message.type === 'assistant').timestamp;
    t.mock.timers.setTime(initial + 180000);
    query.push({ type: 'stream_event', session_id: nativeId, event: { type: 'content_block_delta', delta: { type: 'text_delta', text: ' answer.' } } });
    await until(() => agent.messages.some(message => message.text === 'First answer.'));
    assert.equal(agent.messages.find(message => message.type === 'assistant').timestamp, streamed);
    query.push({ type: 'assistant', uuid: 'timestamp-final', session_id: nativeId, message: { content: 'First answer.' } });
    await until(() => agent.messages.some(message => message.nativeMessageId === 'timestamp-final'));
    const final = agent.messages.find(message => message.nativeMessageId === 'timestamp-final');
    assert.equal(final.timestamp, streamed); assert.equal(final.timestampSource, 'received');
    assert.equal(agent.messages.filter(message => message.type === 'assistant').length, 1);
    query.push({ type: 'assistant', uuid: 'timestamp-final', timestamp: '2026-11-05T10:22:00Z', session_id: nativeId, message: { content: 'First answer.' } });
    await until(() => final !== agent.messages.find(message => message.nativeMessageId === 'timestamp-final'));
    assert.equal(agent.messages.find(message => message.nativeMessageId === 'timestamp-final').timestamp, '2026-11-05T10:22:00.000Z');
    assert.equal(agent.messages.find(message => message.nativeMessageId === 'timestamp-final').timestampSource, 'native');
    query.push({ type: 'stream_event', session_id: nativeId, event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Another answer.' } } });
    await until(() => agent.messages.some(message => message.text === 'Another answer.'));
    const withoutStart = agent.messages.find(message => message.text === 'Another answer.').timestamp;
    t.mock.timers.setTime(initial + 240000);
    query.push({ type: 'assistant', uuid: 'timestamp-no-start', session_id: nativeId, message: { content: 'Another answer.' } });
    await until(() => agent.messages.some(message => message.nativeMessageId === 'timestamp-no-start'));
    assert.equal(agent.messages.find(message => message.nativeMessageId === 'timestamp-no-start').timestamp, withoutStart);
    assert.equal(agent.messages.filter(message => message.text === 'Another answer.').length, 1);
  } finally { await f.close(); }
});

test('local Claude discovery and read-only restoration include headless sessions without starting a query', async () => {
  const f = await fixture({ active: [nativeId], history: [
    { type: 'user', uuid: 'first', message: { content: 'Review the project.' } },
    { type: 'assistant', uuid: 'reply', message: { model: 'existing-model', content: [{ type: 'text', text: 'Working on it.' }] } }
  ] });
  try {
    const list = await f.runtime.list(); assert.equal(list.agents[0].id, workerId); assert.equal(list.agents[0].status, 'running');
    assert.equal(f.calls.find(([method]) => method === 'listSessions')[1].includeProgrammatic, true);
    const agent = await f.runtime.open(workerId);
    assert.equal(agent.provider, 'claude'); assert.equal(agent.canSend, false); assert.equal(agent.externalSession, true);
    assert.equal(agent.messages.at(-1).text, 'Working on it.'); assert.equal(agent.model, 'existing-model');
    await assert.rejects(f.runtime.send(agent, 'Continue'), /another local process/);
    await assert.rejects(f.runtime.interrupt(agent), /managed by this Command Center/);
    assert.equal(f.queries.length, 0); assert.equal(f.controls.length, 0);
  } finally { await f.close(); }
});

test('managed Claude resumes with Auto, the installed native executable and SDK streaming input', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId);
    await f.runtime.send(agent, 'Review this change.', { instructions: 'Standard Task Report\nShared instructions' });
    const query = f.queries[0], options = query.params.options;
    assert.equal(options.resume, nativeId); assert.equal(options.pathToClaudeCodeExecutable, '/example/bin/claude');
    assert.deepEqual(options.settingSources, ['user', 'project', 'local']); assert.match(options.systemPrompt.append, /Shared instructions/);
    assert.equal(options.permissionMode, 'auto');
    for (const key of ['allowedTools', 'allowDangerouslySkipPermissions', 'mcpServers', 'settings']) assert.equal(Object.hasOwn(options, key), false, key);
    const input = (await query.params.prompt.next()).value; assert.equal(input.session_id, nativeId); assert.equal(input.message.content, 'Review this change.');
    query.push({ type: 'system', subtype: 'init', session_id: nativeId, model: 'native-model' });
    query.push({ type: 'stream_event', session_id: nativeId, event: { type: 'message_start', message: { id: 'assistant-1', model: 'native-model' } } });
    query.push({ type: 'stream_event', session_id: nativeId, event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'The change ' } } });
    query.push({ type: 'stream_event', session_id: nativeId, event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'looks consistent.' } } });
    await until(() => agent.messages.some(message => message.text === 'The change looks consistent.'));
    query.push({ type: 'assistant', uuid: 'complete-1', session_id: nativeId, message: { model: 'native-model', content: [{ type: 'text', text: 'The change looks consistent.' }] } });
    query.push({ type: 'result', session_id: nativeId, is_error: false });
    await until(() => agent.thread.status.type === 'idle');
    assert.equal(agent.messages.filter(message => message.type === 'assistant').length, 1, 'the streaming draft is replaced by the final native message');
    await f.runtime.send(agent, 'Now check the tests.');
    assert.equal(f.queries.length, 1, 'follow-up input stays in the same SDK process/session');
    assert.equal((await query.params.prompt.next()).value.message.content, 'Now check the tests.');
    await f.runtime.interrupt(agent); assert.deepEqual(f.controls, [['interrupt']]);
  } finally { await f.close(); }
});

test('Claude tool permissions stay tied to independent callbacks, reject injected grants and await native progress', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId); await f.runtime.send(agent, 'Inspect the local project.');
    const query = f.queries[0], callback = query.params.options.canUseTool;
    const first = callback('Bash', { command: 'read-project-metadata' }, { requestId: 'approval-one', toolUseID: 'tool-one', signal: new AbortController().signal });
    const second = callback('Edit', { file_path: '/example/project/source.js', old_string: 'a', new_string: 'b' }, { requestId: 'approval-two', toolUseID: 'tool-two', signal: new AbortController().signal });
    assert.equal(agent.questions.length, 2); assert.equal(agent.questions[0].method, CLAUDE_APPROVAL);
    assert.throws(() => f.runtime.answer(agent, 'approval-one', { decision: 'accept', updatedPermissions: [{ type: 'allowAll' }] }), /only the answer/);
    assert.deepEqual(f.runtime.answer(agent, 'approval-one', { decision: 'accept' }), { submitted: true });
    assert.deepEqual(await first, { behavior: 'allow', updatedInput: { command: 'read-project-metadata' } });
    assert.equal(agent.questions.length, 2); assert.equal(agent.questions[0].responding, true);
    assert.throws(() => f.runtime.answer(agent, 'approval-one', { decision: 'accept' }), /already submitted/);
    query.push({ type: 'user', uuid: 'result-one', session_id: nativeId, message: { content: [{ type: 'tool_result', tool_use_id: 'tool-one', content: 'Metadata read.' }] } });
    await until(() => agent.questions.length === 1); assert.equal(agent.questions[0].id, 'approval-two');
    f.runtime.answer(agent, 'approval-two', { decision: 'decline' }); assert.equal((await second).behavior, 'deny');
    query.push({ type: 'result', session_id: nativeId, is_error: false });
    await until(() => !agent.questions.length);
  } finally { await f.close(); }
});

test('Claude structured questions and MCP forms retain their exact native callback inputs', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId); await f.runtime.send(agent, 'Work on the requested choice.');
    const query = f.queries[0];
    const request = { questions: [{ question: 'Which target?', header: 'Target', options: [{ label: 'Test', description: 'Use test.' }], multiSelect: false }] };
    const result = query.params.options.canUseTool('AskUserQuestion', request, { requestId: 'choice', toolUseID: 'question-tool', signal: new AbortController().signal });
    assert.equal(agent.questions[0].method, CLAUDE_QUESTION);
    assert.throws(() => f.runtime.answer(agent, 'choice', { answers: {} }), /Answer every/);
    f.runtime.answer(agent, 'choice', { answers: { 'Which target?': 'Test' } });
    assert.deepEqual(await result, { behavior: 'allow', updatedInput: { ...request, answers: { 'Which target?': 'Test' } } });
    const form = query.params.options.onElicitation({ serverName: 'example', message: 'Choose a scope.', requestedSchema: { type: 'object', properties: { scope: { type: 'string', enum: ['test'] } }, required: ['scope'] } }, { signal: new AbortController().signal });
    const pending = agent.questions.find(question => question.method === CLAUDE_ELICITATION); assert.equal(pending.params.mode, 'form');
    assert.throws(() => f.runtime.answer(agent, pending.id, { decision: 'accept', content: { scope: 'other' } }), /Check the answer/);
    f.runtime.answer(agent, pending.id, { decision: 'accept', content: { scope: 'test' } });
    assert.deepEqual(await form, { action: 'accept', content: { scope: 'test' } });
    assert.equal(pending.responding, true, 'the submitted form remains visibly pending until native progress');
    query.push({ type: 'result', session_id: nativeId, is_error: false }); await until(() => !agent.questions.length);
  } finally { await f.close(); }
});

test('Claude question tools retain readable native questions and results after their pending card closes', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId); await f.runtime.send(agent, 'Review the existing choice.');
    const query = f.queries[0];
    const questions = [{ question: 'Keep the source chat?', options: [{ label: 'Yes' }, { label: 'No' }] }, { question: 'Which next version?' }];
    query.push({ type: 'assistant', uuid: 'question-message', message: { content: [{ type: 'tool_use', id: 'question-tool', name: 'AskUserQuestion', input: { questions } }] } });
    await until(() => agent.messages.some(message => message.id === 'tool:question-tool'));
    const pending = query.params.options.canUseTool('AskUserQuestion', { questions }, { requestId: 'question-card', toolUseID: 'question-tool', signal: new AbortController().signal });
    f.runtime.answer(agent, 'question-card', { answers: { 'Keep the source chat?': 'Yes', 'Which next version?': 'v3' } });
    await pending;
    const result = 'Native result: keep the source chat; continue with v3.\nOriginal result details.';
    query.push({ type: 'user', uuid: 'question-result', isSynthetic: true, message: { content: [{ type: 'tool_result', tool_use_id: 'question-tool', content: result }] } });
    await until(() => !agent.questions.length);
    const record = agent.messages.find(message => message.id === 'tool:question-tool');
    assert.equal(record.type, 'activity', 'tool output must not become human authorization');
    assert.equal(record.state, 'completed');
    assert.deepEqual(record.nativeQuestionTranscript, { questions: questions.map(field => field.question), result });
    assert.equal(record.text, 'AskUserQuestion\n' + JSON.stringify({ questions }, null, 2) + '\n\n' + result, 'raw copy retains the native call and result');
    assert.equal(agent.messages.filter(message => message.nativeMessageId === 'question-result').length, 0, 'a tool result must not fabricate a user message');
  } finally { await f.close(); }
});

test('Claude history reconstructs read-only question/result presentation without callbacks or another store', async () => {
  const questions = [{ question: 'Proceed with this version?' }];
  const history = [
    { type: 'assistant', uuid: 'history-question', message: { content: [{ type: 'tool_use', id: 'saved-question', name: 'AskUserQuestion', input: { questions } }] } },
    { type: 'user', uuid: 'history-result', message: { content: [{ type: 'tool_result', tool_use_id: 'saved-question', content: [{ type: 'text', text: 'The user chose yes.' }, { type: 'text', text: 'Native additional context.' }] }] } }
  ];
  const f = await fixture({ history });
  try {
    const agent = await f.runtime.open(workerId);
    assert.equal(agent.messages.length, 1);
    assert.deepEqual(agent.messages[0].nativeQuestionTranscript, { questions: ['Proceed with this version?'], result: 'The user chose yes.\nNative additional context.' });
    assert.equal(agent.messages[0].type, 'activity');
    assert.deepEqual(agent.questions, []); assert.equal(f.runtime.requests.size, 0); assert.equal(f.queries.length, 0);
    await f.runtime.refresh(agent);
    assert.equal(agent.messages.length, 1); assert.equal(agent.messages[0].nativeQuestionTranscript.result, 'The user chose yes.\nNative additional context.');
    assert.equal(f.queries.length, 0);
  } finally { await f.close(); }
});

test('Claude question transcript markers require a known assistant question call and preserve errors literally', () => {
  const agent = { messages: [] };
  for (const [id, type, name, input] of [
    ['other-tool', 'assistant', 'Read', { questions: [{ question: 'Not a question tool?' }] }],
    ['user-shaped', 'user', 'AskUserQuestion', { questions: [{ question: 'Not an assistant call?' }] }],
    ['malformed', 'assistant', 'AskUserQuestion', { questions: [{ question: 3 }] }],
    ['too-many', 'assistant', 'AskUserQuestion', { questions: Array.from({ length: 9 }, () => ({ question: 'Too many?' })) }],
    ['oversized', 'assistant', 'AskUserQuestion', { questions: [{ question: 'x'.repeat(32001) }] }]
  ]) {
    addClaudeMessage(agent, { type, uuid: id, message: { content: [{ type: 'tool_use', id, name, input }] } });
    assert.equal(agent.messages.at(-1).nativeQuestionTranscript, undefined);
  }
  addClaudeMessage(agent, { type: 'user', uuid: 'unknown-result', message: { content: [{ type: 'tool_result', tool_use_id: 'unknown-question', content: 'User has answered your questions: fabricated text.' }] } });
  assert.equal(agent.messages.at(-1).nativeQuestionTranscript, undefined, 'native result wording alone cannot classify a question');
  addClaudeMessage(agent, { type: 'assistant', uuid: 'failed-question', message: { content: [{ type: 'tool_use', id: 'failed', name: 'AskUserQuestion', input: { questions: [{ question: '<literal> **question**?' }] } }] } });
  addClaudeMessage(agent, { type: 'user', uuid: 'failed-result', message: { content: [{ type: 'tool_result', tool_use_id: 'failed', content: 'The user declined this question.', is_error: true }] } });
  assert.equal(agent.messages.at(-1).state, 'failed');
  assert.deepEqual(agent.messages.at(-1).nativeQuestionTranscript, { questions: ['<literal> **question**?'], result: 'The user declined this question.' });
  addClaudeMessage(agent, { type: 'user', uuid: 'large-result', message: { content: [{ type: 'tool_result', tool_use_id: 'failed', content: 'x'.repeat(40000) }] } });
  assert.equal(agent.messages.at(-1).nativeQuestionTranscript.result.length, 32000);
});

test('Claude model controls use SDK catalog/control acknowledgments without adding permissions', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId); await assert.rejects(f.runtime.modelSettings(agent), /does not start a model run/);
    assert.equal(f.queries.length, 0); await f.runtime.send(agent, 'Review the source.');
    const turn = agent.turnId; const settings = await f.runtime.modelSettings(agent); assert.deepEqual(settings.models[0].efforts.map(option => option.value), ['medium', 'high']);
    await assert.rejects(f.runtime.updateModel(agent, { model: 'native-model', effort: 'high', permissionMode: 'bypassPermissions' }), /only a model/);
    const saved = await f.runtime.updateModel(agent, { model: 'native-model', effort: 'high' });
    assert.equal(saved.change.status, 'saved'); assert.equal(agent.turnId, turn);
    assert.deepEqual(f.controls, [['model', 'native-model'], ['settings', { effortLevel: 'high' }]]);
    addClaudeMessage(agent, { type: 'assistant', uuid: 'current-turn', message: { model: 'previous-turn-model', content: [{ type: 'text', text: 'Current work continues.' }] } }, turn);
    assert.equal(agent.model, 'native-model', 'current-turn output cannot overwrite the acknowledged subsequent-turn setting');
    assert.equal(agent.currentTurnModel, 'previous-turn-model');
  } finally { await f.close(); }
});

test('Claude permission settings never start or take over a process and reject wider permission payloads', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId);
    assert.deepEqual(f.runtime.permissionSettings(agent), { available: false, mode: null, change: null, configuredAuto: true });
    await assert.rejects(f.runtime.updatePermissionMode(agent, { mode: 'auto' }), /currently managed/);
    for (const choice of [null, [], {}, { mode: 'bypassPermissions' }, { mode: 'acceptEdits' }, { mode: 'auto', allowedTools: ['Bash'] }, { permissionMode: 'auto' }]) await assert.rejects(f.runtime.updatePermissionMode(agent, choice), /only a Claude permission mode/);
    assert.equal(f.queries.length, 0);
    await f.runtime.send(agent, 'Review this project.');
    delete f.queries[0].setPermissionMode;
    assert.equal(f.runtime.permissionSettings(agent).available, false);
    await assert.rejects(f.runtime.updatePermissionMode(agent, { mode: 'auto' }), /currently managed/);
    assert.deepEqual(f.controls, []);
  } finally { await f.close(); }
});

test('Claude permission changes are per-chat and preserve pending callbacks, model and other workers', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId), other = f.runtime.create('/example/other-project', 'Other work');
    await f.runtime.send(agent, 'Review this project.'); await f.runtime.send(other, 'Review the other project.');
    const [query, otherQuery] = f.queries;
    query.supportedModels = () => assert.fail('Mode changes do not require a model catalog request.');
    query.push({ type: 'system', subtype: 'init', session_id: nativeId, model: 'native-model', permissionMode: 'default' });
    otherQuery.push({ type: 'system', subtype: 'init', session_id: other.nativeSessionId, model: 'other-model', permissionMode: 'default' });
    await until(() => agent.model === 'native-model' && other.model === 'other-model');
    const pending = query.params.options.canUseTool('Bash', { command: 'read-project-metadata' }, { requestId: 'mode-request', toolUseID: 'mode-tool', signal: new AbortController().signal });
    const question = agent.questions[0], turn = agent.turnId;
    const result = await f.runtime.updatePermissionMode(agent, { mode: 'auto' });
    assert.equal(f.runtime.permissionPreferences.get(agent.id), 'auto');
    assert.deepEqual(result, { available: true, mode: 'default', change: { mode: 'auto', status: 'acknowledged' }, configuredAuto: true }, 'native acknowledgement must not invent observed mode');
    assert.deepEqual(f.controls, [['permissionMode', 'auto']]);
    assert.equal(agent.questions[0], question); assert.equal(!!question.responding, false);
    assert.equal(agent.turnId, turn); assert.equal(agent.model, 'native-model');
    assert.deepEqual(f.runtime.permissionSettings(other), { available: true, mode: 'default', change: null, configuredAuto: true });
    assert.equal(f.queries.length, 2, 'no additional query is started');
    query.push({ type: 'system', subtype: 'status', session_id: nativeId, permissionMode: 'auto' });
    await until(() => f.runtime.permissionSettings(agent).mode === 'auto');
    f.runtime.answer(agent, question.id, { decision: 'decline' }); assert.equal((await pending).behavior, 'deny');
  } finally { await f.close(); }
});

test('Claude permission control serializes writes and reports a native refusal without retry or provider changes', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId); await f.runtime.send(agent, 'Review.');
    let rejectMode; const query = f.queries[0]; let calls = 0;
    query.setPermissionMode = () => { calls++; return new Promise((resolve, reject) => { rejectMode = reject; }); };
    const changing = f.runtime.updatePermissionMode(agent, { mode: 'auto' });
    assert.equal(f.runtime.permissionSettings(agent).change.status, 'pending');
    await assert.rejects(f.runtime.updatePermissionMode(agent, { mode: 'default' }), /already pending/);
    rejectMode(new Error('Cannot set permission mode to auto: auto mode unavailable for this model'));
    await assert.rejects(changing, /unavailable for this model/);
    assert.equal(calls, 1); assert.equal(f.queries.length, 1); assert.deepEqual(f.controls, []);
    const state = f.runtime.permissionSettings(agent);
    assert.equal(state.mode, null); assert.equal(state.change.status, 'unconfirmed'); assert.match(state.change.error, /unavailable for this model/);
    assert.equal(f.runtime.permissionPreferences.has(agent.id), false, 'a failed setter does not persist requested mode as successful intent');
  } finally { await f.close(); }
});

test('new native fallback wins over a delayed permission acknowledgement and malformed mode events are ignored', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId); await f.runtime.send(agent, 'Review.');
    const query = f.queries[0]; let acknowledge;
    query.setPermissionMode = () => new Promise(resolve => { acknowledge = resolve; });
    const changing = f.runtime.updatePermissionMode(agent, { mode: 'auto' });
    query.push({ type: 'system', subtype: 'status', session_id: nativeId, permissionMode: 'auto' });
    await until(() => agent.permissionMode === 'auto');
    query.push({ type: 'system', subtype: 'status', session_id: nativeId, permissionMode: 'default' });
    query.push({ type: 'system', subtype: 'status', session_id: nativeId, permissionMode: 'invented-mode' });
    await until(() => agent.permissionMode === 'default');
    acknowledge(); const state = await changing;
    assert.equal(state.mode, 'default'); assert.equal(state.change.status, 'acknowledged');
    query.close(); await until(() => !f.runtime.runs.has(agent.id));
    assert.equal(agent.permissionSettingsAvailable, false); assert.equal(agent.permissionMode, null);
    assert.equal(f.runtime.permissionSettings(agent).available, false);
    assert.equal(f.runtime.permissionSettings(agent).change.status, 'unconfirmed');
  } finally { await f.close(); }
});

test('permission acknowledgements from an ended or replaced query cannot update the new process', async () => {
  for (const replacement of [false, true]) {
    const f = await fixture();
    try {
      const agent = await f.runtime.open(workerId); await f.runtime.send(agent, 'Review.');
      const oldQuery = f.queries[0]; let acknowledge;
      oldQuery.setPermissionMode = () => new Promise(resolve => { acknowledge = resolve; });
      const changing = f.runtime.updatePermissionMode(agent, { mode: 'auto' });
      oldQuery.close(); await until(() => !f.runtime.runs.has(agent.id));
      if (replacement) {
        await f.runtime.send(agent, 'Continue in the replacement process.');
        f.queries[1].push({ type: 'system', subtype: 'init', session_id: nativeId, permissionMode: 'default' });
        await until(() => agent.permissionMode === 'default');
      }
      acknowledge(); await assert.rejects(changing, /changed before confirmation/);
      const state = f.runtime.permissionSettings(agent);
      assert.equal(state.available, replacement); assert.equal(state.mode, replacement ? 'default' : null);
      assert.equal(state.change?.status ?? null, replacement ? null : 'unconfirmed');
      assert.equal(f.runtime.permissionPreferences.has(agent.id), false, 'stale acknowledgements cannot persist a preference');
    } finally { await f.close(); }
  }
});

test('Claude Auto-review selection validates before mutation and configures unloaded sessions without starting work', async () => {
  const f = await fixture();
  try {
    for (const ids of [null, {}, ['invalid'], [nativeId], Array(17).fill(workerId)]) await assert.rejects(f.runtime.configureAutoReviewSessions(ids), /at most sixteen valid/);
    assert.equal(f.runtime.autoReviewSessions.size, 0); assert.equal(f.queries.length, 0);
    assert.deepEqual(await f.runtime.configureAutoReviewSessions([workerId, workerId]), [{ id: workerId, status: 'configured', mode: 'auto', observedMode: null }]);
    assert.equal(f.queries.length, 0);
    const agent = await f.runtime.open(workerId);
    assert.equal(f.runtime.permissionSettings(agent).configuredAuto, true);
    assert.deepEqual(f.runtime.permissionSettings(agent), { available: false, mode: null, change: null, configuredAuto: true });
    assert.deepEqual(await f.runtime.configureAutoReviewSessions([workerId]), []);
    assert.equal(f.queries.length, 0); assert.deepEqual(f.controls, []);
    await f.runtime.configureAutoReviewSessions([]);
    assert.equal(f.runtime.permissionSettings(agent).configuredAuto, false);
    assert.equal(f.queries.length, 0); assert.deepEqual(f.controls, []);
    await f.runtime.send(agent, 'Resume after removing selection.');
    assert.equal(f.queries[0].params.options.permissionMode, 'default');
  } finally { await f.close(); }
});

test('workspace Auto configuration follows requested startup intent without changing native state', async () => {
  const f = await fixture(), rpc = new EventEmitter(); rpc.ready = false;
  rpc.call = async () => assert.fail('Reading Auto intent must not call Codex.');
  const workspace = new Workspace(rpc, { beads: null, claude: f.runtime });
  try {
    const legacy = await f.runtime.open(workerId), fresh = f.runtime.create('/example/project', 'New handover chat');
    workspace.agents.set(legacy.id, legacy); workspace.agents.set(fresh.id, fresh);
    const configured = id => workspace.snapshot().agents.find(agent => agent.id === id).autoReviewConfigured;
    assert.equal(configured(legacy.id), true, 'a legacy chat without a saved choice defaults to Auto');
    assert.equal(configured(fresh.id), true, 'new-chat Auto is visible before a native query starts');
    assert.equal(f.runtime.permissionSettings(fresh).mode, null, 'intent does not invent an observed mode');
    await f.runtime.configureAutoReviewSessions([legacy.id]);
    assert.equal(configured(legacy.id), true);
    f.runtime.permissionPreferences.set(legacy.id, 'default');
    assert.equal(configured(legacy.id), false, 'explicit Manual overrides the operator Auto selection');
    assert.equal(f.runtime.permissionSettings(legacy).configuredAuto, false);
    f.runtime.permissionPreferences.set(legacy.id, 'auto');
    legacy.permissionMode = 'default';
    assert.equal(configured(legacy.id), true, 'a native Manual fallback does not change requested Auto');
    assert.equal(legacy.permissionMode, 'default');
    assert.equal(f.queries.length, 0); assert.deepEqual(f.controls, []);
  } finally { await f.close(); }
});

test('restored Claude sessions request Auto with or without an operator selection', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId), other = f.runtime.create('/example/other-project', 'Other work');
    other.newSession = false; // Model a second existing session, not a new chat.
    f.runtime.permissionPreferences.delete(other.id);
    await f.runtime.configureAutoReviewSessions([workerId]);
    await f.runtime.send(agent, 'Review selected work.'); await f.runtime.send(other, 'Review other work.');
    assert.equal(f.queries[0].params.options.permissionMode, 'auto');
    assert.equal(f.queries[1].params.options.permissionMode, 'auto');
    assert.equal(f.runtime.permissionSettings(agent).mode, null, 'configured startup option is not a native observed mode');
    assert.deepEqual(f.controls, []);
  } finally { await f.close(); }
});

test('new Claude chats default to native Auto and return the exact input turn receipt', async () => {
  const f = await fixture();
  try {
    const agent = f.runtime.create('/example/new-project', 'New requested work');
    assert.equal(f.runtime.permissionPreferences.get(agent.id), 'auto', 'intent exists before query allocation or native input');
    const receipt = await f.runtime.send(agent, 'Prepare the requested handover.');
    const query = f.queries[0], options = query.params.options;
    assert.equal(options.permissionMode, 'auto');
    assert.equal(options.sessionId, agent.nativeSessionId); assert.equal(options.resume, undefined);
    assert.deepEqual(receipt, { turnId: agent.turnId, messageId: agent.messages[0].nativeMessageId });
    assert.ok(receipt.turnId);
    assert.equal(agent.permissionMode, null, 'requested startup mode is not native confirmation');
    for (const key of ['allowedTools', 'allowDangerouslySkipPermissions', 'settings', 'model']) assert.equal(Object.hasOwn(options, key), false, key);
    const input = (await query.params.prompt.next()).value;
    assert.equal(input.uuid, receipt.turnId); assert.equal(input.message.content, 'Prepare the requested handover.');
    query.push({ type: 'system', subtype: 'init', session_id: agent.nativeSessionId, permissionMode: 'auto' });
    await until(() => agent.permissionMode === 'auto');
    assert.equal(agent.newSession, false);
    query.push({ type: 'result', subtype: 'success', is_error: false });
    await until(() => agent.finishedTurn?.id === receipt.turnId);
    assert.equal(agent.finishedTurn.status, 'completed');
    assert.deepEqual(f.controls, [], 'new-chat default needs no permission mutation control');
  } finally { await f.close(); }
});

test('new-chat Auto survives a managed resume and native fallbacks do not become selected preferences', async () => {
  const f = await fixture();
  try {
    const agent = f.runtime.create('/example/project', 'New handover chat');
    await f.runtime.send(agent, 'Import the prepared handover.');
    const first = f.queries[0];
    first.push({ type: 'system', subtype: 'init', session_id: agent.nativeSessionId, permissionMode: 'auto' });
    first.push({ type: 'system', subtype: 'status', session_id: agent.nativeSessionId, permissionMode: 'default' });
    await until(() => !agent.newSession && agent.permissionMode === 'default');
    assert.equal(f.runtime.permissionPreferences.get(agent.id), 'auto');
    first.close(); await until(() => !f.runtime.runs.has(agent.id));
    await f.runtime.send(agent, 'Explicitly continue the same chat.');
    assert.equal(f.queries[1].params.options.resume, agent.nativeSessionId);
    assert.equal(f.queries[1].params.options.permissionMode, 'auto');
    assert.equal(Object.hasOwn(f.queries[1].params.options, 'sessionId'), false);
  } finally { await f.close(); }
});

test('acknowledged Manual survives resume and an unchanged operator Auto default', async () => {
  const f = await fixture();
  try {
    await f.runtime.configureAutoReviewSessions([workerId]);
    const agent = await f.runtime.open(workerId); await f.runtime.send(agent, 'Review this project.');
    await f.runtime.updatePermissionMode(agent, { mode: 'default' });
    assert.deepEqual(await f.runtime.configureAutoReviewSessions([workerId]), []);
    assert.equal(f.runtime.permissionPreferences.get(agent.id), 'default');
    f.queries[0].close(); await until(() => !f.runtime.runs.has(agent.id));
    await f.runtime.send(agent, 'Explicitly continue in Manual.');
    assert.equal(f.queries[1].params.options.permissionMode, 'default');
  } finally { await f.close(); }
});

test('failed query allocation retains the new-chat Auto intent for its known identity', async () => {
  const f = await fixture();
  try {
    const agent = f.runtime.create('/example/project', 'New handover chat');
    f.sdk.query = () => { throw new Error('Synthetic allocation failure.'); };
    await assert.rejects(f.runtime.send(agent, 'Import the prepared handover.'), /allocation failure/);
    assert.equal(f.runtime.records.get(agent.id), agent);
    assert.equal(f.runtime.permissionPreferences.get(agent.id), 'auto');
    assert.equal(f.runtime.runs.size, 0);
  } finally { await f.close(); }
});

test('Claude selection deltas update only affected managed queries and preserve existing pending callbacks', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId), other = f.runtime.create('/example/other-project', 'Other work');
    await f.runtime.send(agent, 'Review selected work.'); await f.runtime.send(other, 'Review other work.');
    const query = f.queries[0], pending = query.params.options.canUseTool('Bash', { command: 'read-project-metadata' }, { requestId: 'configured-request', toolUseID: 'configured-tool', signal: new AbortController().signal });
    const question = agent.questions[0];
    assert.deepEqual(await f.runtime.configureAutoReviewSessions([workerId]), [{ id: workerId, status: 'acknowledged', mode: 'auto', observedMode: null }]);
    assert.equal(f.runtime.permissionSettings(agent).configuredAuto, true); assert.equal(f.runtime.permissionSettings(other).configuredAuto, true, 'the other new chat keeps its own Auto intent');
    assert.equal(agent.questions[0], question); assert.equal(!!question.responding, false);
    assert.deepEqual(await f.runtime.configureAutoReviewSessions([workerId]), []);
    assert.deepEqual(await f.runtime.configureAutoReviewSessions([]), [{ id: workerId, status: 'acknowledged', mode: 'default', observedMode: null }]);
    assert.deepEqual(f.controls, [['permissionMode', 'auto'], ['permissionMode', 'default']], 'only the previously selected query is reset');
    assert.equal(f.queries.length, 2); assert.equal(other.permissionChange, null);
    f.runtime.answer(agent, question.id, { decision: 'decline' }); assert.equal((await pending).behavior, 'deny');
  } finally { await f.close(); }
});

test('failed live Auto-review selection stays configured for future starts without retrying an unchanged selection', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId); await f.runtime.send(agent, 'Review.');
    await f.runtime.updatePermissionMode(agent, { mode: 'default' });
    assert.equal(f.runtime.permissionPreferences.get(agent.id), 'default');
    let calls = 0; f.queries[0].setPermissionMode = async () => { calls++; throw new Error('Native mode unavailable.'); };
    const [result] = await f.runtime.configureAutoReviewSessions([workerId]);
    assert.equal(result.status, 'unconfirmed'); assert.match(result.error, /Native mode unavailable/);
    assert.equal(f.runtime.permissionSettings(agent).configuredAuto, true);
    assert.equal(f.runtime.permissionSettings(agent).mode, null);
    assert.equal(f.runtime.permissionPreferences.has(agent.id), false, 'new operator intent invalidates the older per-chat choice without pretending native acknowledgement');
    assert.deepEqual(await f.runtime.configureAutoReviewSessions([workerId]), []); assert.equal(calls, 1);
    f.queries[0].close(); await until(() => !f.runtime.runs.has(agent.id));
    await f.runtime.send(agent, 'Explicitly continue.');
    assert.equal(f.queries[1].params.options.permissionMode, 'auto', 'selection applies only when work explicitly starts a new owned query');
  } finally { await f.close(); }
});

test('Claude tool activity is visible while private thinking text is not rendered', () => {
  const agent = { messages: [] };
  addClaudeMessage(agent, { type: 'assistant', uuid: 'assistant', message: { content: [{ type: 'thinking', thinking: 'Private analysis text.' }, { type: 'tool_use', id: 'read', name: 'Read', input: { file_path: '/example/project/source.js' } }] } });
  assert.equal(agent.messages.length, 1); assert.match(agent.messages[0].text, /Read/); assert.equal(agent.messages[0].state, 'inProgress');
  addClaudeMessage(agent, { type: 'user', uuid: 'tool-output', message: { content: [{ type: 'tool_result', tool_use_id: 'read', content: 'Source read.' }] } });
  assert.equal(agent.messages.length, 1); assert.equal(agent.messages[0].state, 'completed'); assert.match(agent.messages[0].text, /Source read/);
  assert.doesNotMatch(JSON.stringify(agent.messages), /Private analysis text/);
});

test('Claude workspace restoration works without Codex and does not start a model or replay instructions', async () => {
  const f = await fixture(), rpc = new EventEmitter(); rpc.ready = false; const calls = []; rpc.call = async (method, params) => { calls.push({ method, params }); throw new Error('Codex is offline.'); };
  const workspace = new Workspace(rpc, { beads: null, claude: f.runtime });
  const saved = workspaceRecord({ version: 1, workerIds: [workerId], coordinatorId: null, coordinatorPaused: false });
  const persistence = new WorkspacePersistence(workspace, { load: async () => saved, save: async () => {} });
  try {
    await persistence.initialize(); await persistence.restore();
    assert.equal(workspace.snapshot().connected, true); assert.equal(workspace.snapshot().codexConnected, false);
    assert.equal(workspace.snapshot().agents[0].provider, 'claude'); assert.equal(f.queries.length, 0); assert.equal(calls.length, 0);
    await workspace.send(workerId, 'Continue here.'); assert.equal(f.queries.length, 1);
    assert.match(f.queries[0].params.options.systemPrompt.append, /Standard Task Report/);
    assert.match(f.queries[0].params.options.systemPrompt.append, /Setup-Agentic-Dev-Environment/);
    const pending = f.queries[0].params.options.canUseTool('Bash', { command: 'inspect-source' }, { requestId: 'native-question', toolUseID: 'native-tool', signal: new AbortController().signal });
    rpc.emit('disconnected', 'Codex disconnected.'); assert.equal(workspace.agent(workerId).questions.length, 1);
    workspace.answer(workerId, 'native-question', { decision: 'decline' }); await pending;
    f.queries[0].push({ type: 'user', uuid: 'native-result', session_id: nativeId, message: { content: [{ type: 'tool_result', tool_use_id: 'native-tool', content: 'Declined.' }] } });
    await until(() => !workspace.agent(workerId).questions.length);
    workspace.close(workerId); assert.equal(f.runtime.runs.has(workerId), true, 'closing the tab leaves the managed process running');
    let published = 0; workspace.on('change', () => published++);
    const closedRequest = f.queries[0].params.options.canUseTool('Bash', { command: 'inspect-more-source' }, { requestId: 'closed-question', toolUseID: 'closed-tool', signal: new AbortController().signal });
    assert.ok(published > 0, 'a native question from a closed tab still publishes workspace state');
    assert.equal(workspace.snapshot().backgroundQuestions, 1);
    assert.deepEqual(workspace.snapshot().backgroundWorkers, [{ id: workerId, name: 'Review local project', provider: 'claude', questionCount: 1 }]);
    await workspace.open(workerId); assert.equal(f.queries.length, 1);
    assert.equal(workspace.snapshot().backgroundQuestions, 0); assert.equal(workspace.agent(workerId).questions[0].id, 'closed-question');
    workspace.answer(workerId, 'closed-question', { decision: 'decline' }); await closedRequest;
  } finally { await persistence.close(); await f.close(); }
});

test('concurrent Claude sends share one initialization and native idle resolves coalesced inputs', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId); let release;
    f.runtime.readActive = () => new Promise(resolve => { release = resolve; });
    const first = f.runtime.send(agent, 'First input.'), second = f.runtime.send(agent, 'Second input.');
    await until(() => release); release([]); await Promise.all([first, second]);
    assert.equal(f.queries.length, 1, 'one session cannot acquire two managed SDK processes');
    const query = f.queries[0];
    assert.equal((await query.params.prompt.next()).value.message.content, 'First input.');
    assert.equal((await query.params.prompt.next()).value.message.content, 'Second input.');
    query.push({ type: 'system', subtype: 'session_state_changed', state: 'running', session_id: nativeId });
    query.push({ type: 'result', session_id: nativeId, is_error: false }); await tick();
    assert.equal(agent.thread.status.type, 'active', 'a result does not override the native running state');
    query.push({ type: 'system', subtype: 'session_state_changed', state: 'idle', session_id: nativeId });
    await until(() => agent.thread.status.type === 'idle'); assert.equal(agent.turnId, null);
  } finally { await f.close(); }
});

test('shared-instruction loading cannot send into a closed worker or pass a newly arrived native question', async () => {
  for (const change of ['closed', 'question']) {
    const f = await fixture(), rpc = new EventEmitter(); rpc.ready = false;
    const workspace = new Workspace(rpc, { beads: null, claude: f.runtime });
    try {
      const agent = await workspace.open(workerId); let release;
      workspace.instructionContext = () => new Promise(resolve => { release = resolve; });
      const sending = workspace.send(workerId, 'Continue.'); await until(() => release);
      if (change === 'closed') workspace.close(workerId); else agent.thread.status = { type: 'active', activeFlags: ['waitingOnApproval'] };
      release({}); await assert.rejects(sending, change === 'closed' ? /closed before message delivery/ : /pending request/);
      assert.equal(f.queries.length, 0);
    } finally { await f.close(); }
  }
});

test('malformed Claude question keys cannot bypass the question validator and can be explicitly declined', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId); await f.runtime.send(agent, 'Review the decision.');
    const result = f.queries[0].params.options.canUseTool('AskUserQuestion', { questions: [{ question: '__proto__' }] }, { requestId: 'malformed', toolUseID: 'malformed-tool', signal: new AbortController().signal });
    assert.throws(() => f.runtime.answer(agent, 'malformed', { answers: JSON.parse('{"__proto__":"value"}') }), /format is unsupported/);
    f.runtime.answer(agent, 'malformed', { decision: 'decline' }); assert.equal((await result).behavior, 'deny');
  } finally { await f.close(); }
});

test('the installed official SDK reads isolated native headless history without a provider run', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ccng-sdk-read-')), cwd = join(directory, 'project'), config = join(directory, 'config');
  const previous = process.env.CLAUDE_CONFIG_DIR; process.env.CLAUDE_CONFIG_DIR = config;
  try {
    await mkdir(cwd); const folder = join(config, 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-')); await mkdir(folder, { recursive: true });
    const first = { type: 'user', uuid: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', parentUuid: null, sessionId: nativeId, isSidechain: false, cwd, timestamp: new Date().toISOString(), message: { role: 'user', content: [{ type: 'text', text: 'Review synthetic project.' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: imageData } }] } };
    const second = { type: 'assistant', uuid: 'ffffffff-aaaa-4bbb-8ccc-dddddddddddd', parentUuid: first.uuid, sessionId: nativeId, isSidechain: false, cwd, timestamp: new Date().toISOString(), message: { role: 'assistant', model: 'synthetic-model', content: [{ type: 'text', text: 'Synthetic source reviewed.' }] } };
    await writeFile(join(folder, nativeId + '.jsonl'), [first, second].map(row => JSON.stringify(row)).join('\n') + '\n');
    const sdk = await import('@anthropic-ai/claude-agent-sdk');
    const list = await sdk.listSessions({ dir: cwd, includeProgrammatic: true }); assert.equal(list.length, 1);
    assert.equal((await sdk.getSessionInfo(nativeId, { dir: cwd })).sessionId, nativeId);
    const history = await sdk.getSessionMessages(nativeId, { dir: cwd }); assert.equal(history.length, 2);
    assert.equal(history.at(-1).message.content[0].text, 'Synthetic source reviewed.');
    const agent = { messages: [] }; for (const message of history) addClaudeMessage(agent, message);
    assert.equal(agent.messages[0].text, 'Review synthetic project.'); assert.equal(agent.messages[0].images[0].dataUrl, imageUrl);
  } finally { if (previous === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = previous; await rm(directory, { recursive: true, force: true }); }
});

test('official SDK history excludes native synthetic report inputs after reload while keeping user text and assistant reports', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ccng-sdk-report-')), cwd = join(directory, 'project'), config = join(directory, 'config');
  const previous = process.env.CLAUDE_CONFIG_DIR; process.env.CLAUDE_CONFIG_DIR = config;
  try {
    await mkdir(cwd); const folder = join(config, 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-')); await mkdir(folder, { recursive: true });
    const rows = [
      { type: 'user', uuid: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', message: { role: 'user', content: 'Standard Task Report.' } },
      { type: 'user', uuid: 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff', isMeta: true, message: { role: 'user', content: 'Standard Task Report.' } },
      { type: 'assistant', uuid: 'cccccccc-dddd-4eee-8fff-aaaaaaaaaaaa', message: { role: 'assistant', content: [{ type: 'text', text: '🟩 Done: report output remains visible.' }] } },
      { type: 'user', uuid: 'dddddddd-eeee-4fff-8aaa-bbbbbbbbbbbb', isMeta: true, message: { role: 'user', content: 'Cancel previous agent-owned schedule.' } },
      { type: 'assistant', uuid: 'eeeeeeee-ffff-4aaa-8bbb-cccccccccccc', message: { role: 'assistant', content: [{ type: 'text', text: 'Proceeding with authorized work.' }] } }
    ].map((row, index, all) => ({ ...row, parentUuid: index ? all[index - 1].uuid : null, sessionId: nativeId, cwd, isSidechain: false, timestamp: '2026-11-05T10:20:00.000Z' }));
    const file = join(folder, nativeId + '.jsonl'), nativeTranscript = rows.map(row => JSON.stringify(row)).join('\n') + '\n';
    await writeFile(file, nativeTranscript);
    const sdk = await import('@anthropic-ai/claude-agent-sdk');
    const history = await sdk.getSessionMessages(nativeId, { dir: cwd, includeSystemMessages: true });
    assert.deepEqual(history.map(message => message.uuid), [rows[0].uuid, rows[2].uuid, rows[4].uuid]);
    const agent = { messages: [] }; for (const message of history) addClaudeMessage(agent, message);
    assert.deepEqual(agent.messages.map(message => message.type), ['user', 'assistant', 'assistant']);
    assert.equal(agent.messages[0].text, 'Standard Task Report.', 'a real user can say the exact same words');
    assert.match(agent.messages[1].text, /report output remains visible/);
    assert.equal(await readFile(file, 'utf8'), nativeTranscript, 'native transcript is preserved, including hidden inputs');
  } finally { if (previous === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = previous; await rm(directory, { recursive: true, force: true }); }
});

test('Codex connecting during delayed Claude restoration schedules one read-only retry', async () => {
  const f = await fixture(), rpc = new EventEmitter(); rpc.ready = false; const calls = [];
  rpc.call = async (method, params) => {
    calls.push({ method, params });
    if (method === 'thread/read') return { thread: { id: params.threadId, cwd: '/example/project', name: 'Restored Codex', status: { type: 'notLoaded' } }, instructionSources: [] };
    if (method === 'thread/turns/list') return { data: [], nextCursor: null };
    throw new Error('Restoration must not resume a worker or start a turn.');
  };
  let release; f.sdk.getSessionMessages = () => new Promise(resolve => { release = resolve; });
  const workspace = new Workspace(rpc, { beads: null, claude: f.runtime });
  const saved = workspaceRecord({ version: 1, workerIds: ['saved-codex', workerId], coordinatorId: null, coordinatorPaused: false });
  const persistence = new WorkspacePersistence(workspace, { load: async () => saved, save: async () => {} });
  try {
    await persistence.initialize(); await until(() => release);
    assert.equal(workspace.agents.has('saved-codex'), false);
    rpc.ready = true; rpc.emit('connected'); release([]);
    await until(() => workspace.agents.has('saved-codex') && !persistence.job);
    assert.equal(workspace.agents.size, 2); assert.equal(f.queries.length, 0);
    assert.deepEqual(calls.map(call => call.method), ['thread/read', 'thread/turns/list']);
    await tick(); assert.equal(calls.length, 2, 'the event-triggered retry does not become a retry loop');
  } finally { await persistence.close(); await f.close(); }
});

test('unchanged external Claude history is not reread and observation does not erase a run failure', async () => {
  const f = await fixture(); f.info.fileSize = 100; f.info.lastModified = 1000;
  try {
    const agent = await f.runtime.open(workerId); agent.runError = 'Native Claude run failed.';
    const reads = () => f.calls.filter(([method]) => method === 'getSessionMessages').length;
    assert.equal(reads(), 1); await f.runtime.refresh(agent); assert.equal(reads(), 1);
    assert.equal(agent.runError, 'Native Claude run failed.');
    f.info.fileSize = 200; f.info.lastModified = 2000; await f.runtime.refresh(agent); assert.equal(reads(), 2);
  } finally { await f.close(); }
});


test('Claude workspace reads startup instructions once per process, not for follow-up messages', async () => {
  const f = await fixture(), rpc = new EventEmitter(); rpc.ready = false;
  const workspace = new Workspace(rpc, { beads: null, claude: f.runtime });
  let reads = 0;
  workspace.instructionContext = async () => ({ shared: { value: `Shared rules revision ${++reads}` } });
  try {
    const agent = await f.runtime.open(workerId); workspace.agents.set(agent.id, agent);
    await workspace.send(agent.id, 'First message');
    assert.equal(reads, 1); assert.equal(f.queries[0].params.options.systemPrompt.append, 'Shared rules revision 1');
    await workspace.send(agent.id, 'Follow-up');
    assert.equal(reads, 1); assert.equal(f.queries.length, 1);
    f.queries[0].close(); await until(() => !f.runtime.runs.has(agent.id));
    await workspace.send(agent.id, 'Resume after process exit');
    assert.equal(reads, 2); assert.equal(f.queries[1].params.options.systemPrompt.append, 'Shared rules revision 2');
  } finally { await f.close(); }
});


test('deferred startup instructions cannot bypass a newly active external Claude session', async () => {
  const f = await fixture();
  try {
    const agent = await f.runtime.open(workerId); let release;
    const pending = f.runtime.send(agent, 'Preserve external ownership', { instructions: () => new Promise(resolve => { release = resolve; }) });
    await until(() => release);
    f.runtime.readActive = async () => [agent.nativeSessionId];
    release('Current shared rules');
    await assert.rejects(pending, /another local process/);
    assert.equal(f.queries.length, 0); assert.equal(agent.messages.length, 0);
  } finally { await f.close(); }
});

test('deferred Claude startup retains final native request guards', async () => {
  const f = await fixture(), rpc = new EventEmitter(); rpc.ready = false;
  const workspace = new Workspace(rpc, { beads: null, claude: f.runtime });
  try {
    const agent = await f.runtime.open(workerId); workspace.agents.set(agent.id, agent);
    let release; workspace.instructionContext = () => new Promise(resolve => { release = resolve; });
    const pending = workspace.send(agent.id, 'Do not bypass a pending question');
    await until(() => release); agent.questions.push({ id: 'existing-question' });
    release({ shared: { value: 'Shared rules' } });
    await assert.rejects(pending, /pending request/);
    assert.equal(f.queries.length, 0); assert.equal(agent.messages.length, 0);
    assert.equal(agent.questions[0].id, 'existing-question'); agent.questions = [];
  } finally { await f.close(); }
});
