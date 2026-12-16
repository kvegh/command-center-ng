import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = await readFile(new URL('../src/activity-groups.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React } }).outputText;
const { groupMessages, ActivityGroup, isVisibleMessage } = await import('data:text/javascript;base64,' + Buffer.from(compiled.replace(/from ['"]react['"]/, `from '${pathToFileURL(require.resolve('react')).href}'`).replace(/from ['"]\.\.\/server\/message-visibility\.mjs['"]/g, `from '${new URL('../server/message-visibility.mjs', import.meta.url).href}'`)).toString('base64'));
const message = (id, type = 'activity', state = 'completed', text = `Action ${id}`) => ({ id, type, state, text });
const render = messages => renderToStaticMarkup(React.createElement(ActivityGroup, { messages }));

// Execute the production disclosure handlers with retained hook state. The real
// React renderer verifies the resulting markup; no browser timing is inferred.
function disclosure(messages) {
  const ast = ts.createSourceFile('activity-groups.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const functions = ast.statements.filter(node => ts.isFunctionDeclaration(node) && ['activityStatus', 'ActivityGroup'].includes(node.name?.text));
  const code = ts.transpileModule(functions.map(node => node.getText(ast).replace('export ', '')).join('\n'), { compilerOptions: { jsx: ts.JsxEmit.React } }).outputText;
  const state = []; let slot = 0;
  const useState = initial => { const index = slot++; if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial; return [state[index], update => { state[index] = typeof update === 'function' ? update(state[index]) : update; }]; };
  const Component = new Function('React', 'useState', code + '\nreturn ActivityGroup;')(React, useState);
  return { render(next = messages) { slot = 0; const element = Component({ messages: next }); return { element, html: renderToStaticMarkup(element) }; } };
}
function toggle(element, open, target) {
  const node = { open }; element.props.onToggle({ currentTarget: node, target: target || node });
}


test('a verified notification has a readable collapsed heading and retains escaped original details', () => {
  const text = '<task-notification><summary>Agent "Example" finished</summary><result><script>literal</script></result></task-notification>';
  const notice = { ...message('native-notice', 'activity', 'completed', text), activityTitle: 'Claude task completed — Agent "Example" finished' };
  const html = render([notice]);
  const heading = html.slice(0, html.indexOf('</summary>'));
  assert.match(heading, /Claude task completed/);
  assert.doesNotMatch(heading, /task-notification|<script>|You/);
  assert.doesNotMatch(html, /<details[^>]*\bopen(?:=|\s|>)/);
  assert.doesNotMatch(html, /<pre>|&lt;task-notification&gt;/);
  const view = disclosure([notice]); let expanded = view.render(); toggle(expanded.element, true);
  expanded = view.render(); toggle(expanded.element.props.children[1].props.children[0], true);
  assert.ok(view.render().html.includes('&lt;script&gt;literal&lt;/script&gt;'));
  assert.equal(notice.text, text);
  assert.equal(groupMessages([notice])[0].kind, 'activity');
});

test('user XML stays a user message beside verified notifications and activity summaries retain status', () => {
  const text = '<task-notification><status>failed</status></task-notification>';
  const user = message('user-xml', 'user', 'completed', text);
  const notice = { ...message('verified-failure', 'activity', 'failed', text), activityTitle: 'Claude task failed' };
  const groups = groupMessages([user, notice]);
  assert.equal(groups[0].kind, 'message');
  assert.equal(groups[0].message, user);
  assert.equal(groups[1].kind, 'activity');
  assert.match(render([notice]), /activity-group failed/);
  assert.match(render([notice]), /1 failed/);
  const stopped = render([{ ...notice, state: 'stopped', activityTitle: 'Claude task stopped' }]);
  assert.match(stopped, /activity-group stopped/);
  assert.match(stopped, /1 stopped/);
  assert.equal(user.text, text);
});

test('Claude keeps live turn tools together above a follow-up, including after its receipt', () => {
  const turnId = 'initial';
  const original = { ...message('start', 'user'), turnId, nativeMessageId: turnId, inputState: 'received' };
  const reply = { ...message('plan', 'assistant'), turnId };
  const followUp = { ...message('later', 'user', 'completed', 'A different request'), turnId, nativeMessageId: 'later', inputState: 'queued' };
  const tool = id => ({ ...message(id), turnId, nativeTool: { name: 'Write' } });
  const first = tool('first'), next = tool('next');
  const group = rows => groupMessages(rows, true, 'claude');
  assert.deepEqual(group([original, first]).map(row => row.id), ['start', 'first']);
  assert.deepEqual(group([reply, followUp]).map(row => row.id), ['plan', 'later'], 'show the input immediately');
  for (const inputState of ['queued', 'received']) {
    const rows = [original, reply, first, { ...followUp, inputState }, next, { ...reply, id: 'answer' }, tool('after')];
    const before = structuredClone(rows);
    const groups = group(rows);
    assert.deepEqual(groups.map(row => row.id), ['start', 'plan', 'first', 'later', 'answer', 'after']);
    assert.deepEqual(groups[2].items, [first, next]);
    assert.equal(groups[3].duringTurn, true);
    assert.equal(groups[3].message, rows[3]);
    assert.deepEqual(rows, before);
  }
  const second = { ...followUp, id: 'second', nativeMessageId: 'second' };
  assert.deepEqual(group([reply, followUp, first, second, next]).map(row => row.id), ['plan', 'first', 'later', 'second']);
  assert.deepEqual(group([followUp, { ...first, state: 'failed' }])[0].items[0].state, 'failed');
});

test('Claude action placement needs exact same-turn evidence and respects conversation boundaries', () => {
  const turnId = 'active';
  const followUp = { ...message('follow-up', 'user'), turnId, nativeMessageId: 'later', inputState: 'received' };
  const tool = { ...message('action'), turnId, nativeTool: { name: 'Read' } };
  const order = (rows, provider = 'claude') => groupMessages(rows, true, provider).map(group => group.id);
  for (const provider of ['codex', 'mistral']) assert.deepEqual(order([followUp, tool], provider), ['follow-up', 'action']);
  for (const change of [{ turnId: undefined }, { nativeMessageId: undefined }, { inputState: undefined },
    { inputState: 'unconfirmed' }, { nativeMessageId: turnId }]) {
    assert.deepEqual(order([{ ...followUp, ...change }, tool]), ['follow-up', 'action']);
  }
  for (const change of [{ turnId: 'other' }, { nativeTool: undefined }, { subagent: { id: 'child' } },
    { nativeQuestionTranscript: { questions: ['Continue?'], result: 'Yes' } }]) {
    assert.deepEqual(order([followUp, { ...tool, ...change }]), ['follow-up', 'action']);
  }
  const question = { ...tool, id: 'question', nativeQuestionTranscript: { questions: ['Which?'], result: 'First' } };
  assert.deepEqual(order([followUp, question, tool]), ['follow-up', 'question', 'action']);
});

test('only consecutive activity collapses; conversation order and original records remain intact', () => {
  const messages = [message('user', 'user'), message('one'), message('two'), message('reply', 'assistant'), message('three')];
  const before = structuredClone(messages);
  const groups = groupMessages(messages);
  assert.deepEqual(groups.map(group => [group.kind, group.id]), [['message', 'user'], ['activity', 'one'], ['message', 'reply'], ['activity', 'three']]);
  assert.deepEqual(groups.flatMap(group => group.kind === 'activity' ? group.items : [group.message]), messages);
  assert.deepEqual(messages, before);
  assert.equal(groups[1].items[0], messages[1]);
});

test('subagent visibility filters only attributed messages and restores the untouched conversation', () => {
  const messages = [message('user', 'user', 'completed', 'Message from subagent reviewer: quoted by the user'),
    message('parent-start', 'assistant'), { ...message('child-progress', 'assistant', 'inProgress'), subagent: { id: 'spawn-review' } },
    message('parent-action'), { ...message('child-input'), subagent: { id: 'spawn-review' } },
    message('parent-result', 'assistant')];
  const before = structuredClone(messages);
  const flatten = groups => groups.flatMap(group => group.kind === 'activity' ? group.items : [group.message]);
  assert.deepEqual(flatten(groupMessages(messages)), messages, 'the default shows parent and subagent messages');
  assert.deepEqual(flatten(groupMessages(messages, false)).map(item => item.id), ['user', 'parent-start', 'parent-action', 'parent-result']);
  assert.deepEqual(messages, before, 'filtering never changes transcript records');
  assert.deepEqual(flatten(groupMessages(messages, true)), messages, 'turning messages on restores their native order and content');
  assert.equal(flatten(groupMessages(messages, true))[2], messages[2], 'the original streaming record is retained');
  assert.deepEqual(groupMessages([messages[2], messages[4]], false), []);
});

test('subagent filtering never hides question controls, shortened questions or recorded question exchanges', () => {
  const child = { id: 'spawn-review' };
  const questions = [
    { ...message('question', 'assistant'), subagent: child, nativeQuestions: [{ title: 'Which target?' }] },
    { ...message('shortened', 'assistant'), subagent: child, nativeQuestionsTruncated: true },
    { ...message('exchange'), subagent: child, nativeQuestionTranscript: { questions: ['Proceed?'], result: 'Yes.' } }
  ];
  assert.deepEqual(groupMessages(questions, false).map(group => group.id), questions.map(item => item.id));
  assert.deepEqual(groupMessages([{ ...message('unattributed', 'assistant'), subagent: { id: '' } }], false).map(group => group.id), ['unattributed']);
});

test('a completed native question exchange stays visible between collapsed actions without changing its provenance', () => {
  const exchange = { ...message('question'), nativeQuestionTranscript: { questions: ['Keep the existing settings?'], result: 'User answered: Yes.' } };
  const pending = { ...message('pending', 'activity', 'inProgress'), nativeQuestionTranscript: { questions: ['Another choice?'] } };
  const messages = [message('before'), exchange, message('after'), pending];
  const before = structuredClone(messages), groups = groupMessages(messages);
  assert.deepEqual(groups.map(group => group.kind), ['activity', 'message', 'activity']);
  assert.equal(groups[1].message, exchange);
  assert.equal(exchange.type, 'activity', 'native tool output must not become a human authority message');
  assert.deepEqual(groups[2].items, [messages[2], pending], 'unanswered questions retain their live card and ordinary activity');
  assert.deepEqual(messages, before);
});

test('closed groups omit hidden output, and disclosure preserves exact text and open choices across snapshots', () => {
  const messages = [message('one', 'activity', 'completed', 'printf first\nprintf "<script>literal</script>"'), message('two')];
  const view = disclosure(messages);
  let current = view.render();
  assert.equal((current.html.match(/<details\b/g) || []).length, 1);
  assert.doesNotMatch(current.html, /<pre>|printf first|<script>/);
  assert.match(current.html, /2 actions/); assert.match(current.html, /2 completed/);
  toggle(current.element, true); current = view.render();
  assert.equal((current.html.match(/<details\b/g) || []).length, 3);
  assert.match(current.html, /printf first/); assert.doesNotMatch(current.html, /<pre>/);
  toggle(current.element.props.children[1].props.children[0], true);
  current = view.render(structuredClone(messages));
  assert.match(current.html, /printf first\nprintf/);
  assert.match(current.html, /&lt;script&gt;literal&lt;\/script&gt;/); assert.doesNotMatch(current.html, /<script>/);
  toggle(current.element, false); assert.doesNotMatch(view.render().html, /<pre>|activity-entries/);
  toggle(view.render().element, true); current = view.render([...messages, message('three')]);
  assert.match(current.html, /<pre>/); assert.match(current.html, /3 actions/);
  assert.ok(current.html.indexOf('data-native-item-id="one"') < current.html.indexOf('data-native-item-id="two"'));
  toggle(current.element, false, {}); assert.match(view.render().html, /activity-entries/, 'nested toggle events cannot close the group');
});

test('600 closed actions keep markup bounded without dropping any native output', () => {
  const messages = Array.from({ length: 600 }, (_, index) => message(String(index), 'activity', 'completed', 'Inspect project files\n' + 'x'.repeat(16000)));
  const before = structuredClone(messages), html = render(messages);
  assert.ok(Buffer.byteLength(html) < 1000, 'collapsed markup must not grow with hidden command output');
  assert.doesNotMatch(html, /<pre>|activity-entries/);
  assert.deepEqual(groupMessages(messages)[0].items, before);
});

test('collapsed summaries expose running and failed counts without exposing the command list', () => {
  const html = render([message('one'), message('two', 'activity', 'inProgress', 'Running command'), message('three', 'activity', 'failed', 'Failed command')]);
  const summary = html.slice(0, html.indexOf('</summary>'));
  assert.match(summary, /activity-group failed/);
  assert.match(summary, /1 failed/);
  assert.match(summary, /1 running/);
  assert.match(summary, /1 completed/);
  assert.doesNotMatch(summary, /Running command|Failed command/);
});

test('appended progress retains group identity and stopped or unknown activity is not called completed', () => {
  const first = message('first');
  assert.equal(groupMessages([first])[0].id, groupMessages([first, message('later')])[0].id);
  assert.match(render([message('stopped', 'activity', 'interrupted')]), /1 stopped/);
  const unknown = render([message('unknown', 'activity', 'new-native-state')]);
  assert.doesNotMatch(unknown.slice(unknown.indexOf('<summary>'), unknown.indexOf('</summary>')), /completed/);
  assert.equal(render([]), '');
});

test('only typed internal inputs are silent; report answers, normal summaries and quoted user prompts remain visible', () => {
  const prompt = '[Command Center coordinator]\nStandard Task Report.';
  const hidden = [
    { ...message('scheduled', 'user', 'completed', prompt), internalReport: true },
    { ...message('control', 'user', 'completed', 'Cancel the old reporting loop.'), internalReportControl: true },
    { ...message('coordinator-event', 'user', 'completed', 'Workspace events'), internalCoordinatorEvent: true }
  ];
  const visible = [message('real-user', 'user', 'completed', prompt), message('actual-report', 'assistant', 'completed', '🟩 Done: useful outcome.'), message('summary', 'user', 'completed', '[Command Center coordinator]\nA relevant cross-project finding.')];
  const all = [...hidden, ...visible];
  assert.deepEqual(groupMessages(all).map(group => group.id), visible.map(item => item.id));
  assert.deepEqual(all.filter(isVisibleMessage), visible);
  assert.equal(all.length, 6, 'presentation filtering does not remove native conversation records');
  assert.deepEqual(groupMessages(hidden), []);
  assert.equal(isVisibleMessage({ ...visible[1], internalReport: true }), true, 'an assistant report is never hidden as an input');
});

test('typed silent task-ping inputs are hidden in worker/coordinator views while real replies and quoted prompts remain visible', () => {
  const text = '[Command Center coordinator]\nCheck current task progress.';
  const ping = { ...message('silent-ping', 'user', 'completed', text), internalTaskPing: true };
  const visible = [message('quoted-user-input', 'user', 'completed', text), message('task-update', 'assistant', 'completed', 'The current task is progressing.')];
  const original = [ping, ...visible];
  assert.equal(isVisibleMessage(ping), false);
  assert.deepEqual(groupMessages(original).map(group => group.id), visible.map(item => item.id));
  assert.equal(original.length, 3, 'presentation filtering retains the original native message records');
  assert.equal(isVisibleMessage({ ...visible[1], internalTaskPing: true }), true, 'worker updates remain visible even if a flag is mistakenly attached');
  assert.equal(isVisibleMessage({ ...visible[0], internalTaskPing: 'true' }), true, 'untyped text does not identify a synthetic input');
});


const checkInput = (turnId, extra = {}) => ({ ...message(`input-${turnId}`, 'user'), turnId, nativeType: 'userMessage', nativeTurnStatus: 'completed', internalTaskPing: true, ...extra });
const checkAction = (id, turnId, extra = {}) => ({ ...message(id), turnId, nativeType: 'commandExecution', nativeTurnStatus: 'completed', nativeToolOutcome: 'succeeded', ...extra });
const flatten = groups => groups.flatMap(group => group.kind === 'activity' ? group.items : [group.message]);

test('616 completed silent checks leave no activity row or replacement group and retain raw records', () => {
  const messages = Array.from({ length: 616 }, (_, index) => [checkInput(`check-${index}`), checkAction(`action-${index}`, `check-${index}`)]).flat();
  const before = structuredClone(messages);
  assert.deepEqual(groupMessages(messages), []);
  assert.deepEqual(messages, before);
  assert.equal(messages.length, 1232, 'presentation cannot delete native inputs or actions');
});

test('mixed, unproved, steered and partial turns retain their ordinary action rows', () => {
  const cases = [
    [checkInput('mixed'), checkAction('mixed-action', 'mixed'), { ...message('human', 'user'), turnId: 'mixed' }],
    [{ ...message('first', 'assistant'), turnId: 'orphan' }, checkInput('orphan'), checkAction('orphan-action', 'orphan')],
    [checkAction('orphan-first', 'orphan'), checkInput('orphan'), checkAction('orphan-last', 'orphan')],
    [checkInput('string', { internalTaskPing: 'true' }), checkAction('string-action', 'string')],
    [checkInput(undefined), checkAction('missing-action', undefined)],
    [checkInput(''), checkAction('empty-action', '')],
    [checkInput('   '), checkAction('blank-action', '   ')],
    [checkInput('active', { nativeTurnStatus: 'inProgress' }), checkAction('active-action', 'active')],
    [checkInput('missing-proof'), checkAction('missing-proof-action', 'missing-proof', { nativeTurnStatus: undefined })],
    [checkInput('control-mixed'), { ...message('report-input', 'user'), turnId: 'control-mixed', internalReport: true }, checkAction('control-action', 'control-mixed')]
  ];
  for (const messages of cases) {
    const actions = messages.filter(item => item.type === 'activity');
    const visible = flatten(groupMessages(messages));
    for (const action of actions) assert.ok(visible.includes(action), action.id);
  }
  const quoted = [{ ...message('quoted-input', 'user', 'completed', '[Command Center coordinator] Silent task check, once.'), turnId: 'quoted' }, checkAction('quoted-action', 'quoted')];
  assert.deepEqual(flatten(groupMessages(quoted)), quoted);
});

test('any work, error or question evidence preserves the whole check turn and its successful context', () => {
  const evidence = [
    { state: 'running' }, { state: 'inProgress' }, { state: 'failed' }, { state: 'error' }, { state: 'declined' },
    { state: 'stopped' }, { state: 'interrupted' }, { state: 'cancelled' }, { state: 'new-native-state' },
    { nativeTurnStatus: 'failed' }, { nativeTurnStatus: 'interrupted' },
    { nativeToolOutcome: 'failed' }, { nativeToolOutcome: 'unknown' }, { nativeToolOutcome: undefined },
    { nativeQuestions: [{ title: 'Choose a test scope.' }] }, { nativeQuestions: [] }, { nativeQuestionsTruncated: true },
    { nativeQuestionTranscript: { questions: ['Which test?'] } }, { nativeQuestionTranscript: { questions: ['Which test?'], result: 'One test.' } },
    { nativeQuestionReplies: [{ question: 'Which test?', answer: 'One test.' }] }, { nativeQuestionRepliesTruncated: true },
    { subagent: { id: 'child-test' } }, { subagent: { id: '' } },
    { nativeType: 'fileChange' }, { nativeType: 'collabAgentToolCall' }, { nativeType: 'subAgentActivity' }, { nativeType: undefined }, { nativeType: 'unknownNativeTool' }
  ];
  for (const [index, extra] of evidence.entries()) {
    const records = [checkInput('check'), checkAction('successful-context', 'check'), checkAction(`evidence-${index}`, 'check', extra)];
    assert.deepEqual(flatten(groupMessages(records)), records.filter(isVisibleMessage), JSON.stringify(extra));
  }
});

test('assistant findings and progress preserve all tool context without losing original order or references', () => {
  for (const state of ['inProgress', 'completed']) {
    const records = [message('ordinary-before'), checkInput('check'), checkAction('check-one', 'check'),
      { ...message('finding', 'assistant', state, 'Useful result.'), turnId: 'check', nativeTurnStatus: 'completed' }, checkAction('check-two', 'check'), message('human-after', 'user')];
    const visible = flatten(groupMessages(records));
    assert.deepEqual(visible, records.filter(isVisibleMessage));
    visible.forEach(item => assert.equal(item, records.find(row => row.id === item.id)));
  }
});

test('quiet checks do not split ordinary activity or replace its stable disclosure identity', () => {
  const first = message('ordinary-first'), last = message('ordinary-last');
  const records = [first, checkInput('check'), checkAction('quiet', 'check'), last];
  const groups = groupMessages(records);
  assert.deepEqual(groups, [{ kind: 'activity', id: first.id, items: [first, last] }]);
  assert.equal(groups[0].id, groupMessages([first])[0].id);
  const html = render(groups[0].items);
  assert.doesNotMatch(html, /Background check activity|data-activity-origin|quiet/);
  assert.match(html, /2 actions/);
  assert.doesNotMatch(html, /data-native-item-id/, 'closed groups defer their entry nodes');
});

test('classification sees hidden mixed evidence before the subagent display preference', () => {
  const records = [checkInput('check'), checkAction('parent-action', 'check'), checkAction('child-action', 'check', { subagent: { id: 'child' } }),
    { ...message('child-finding', 'assistant'), turnId: 'check', subagent: { id: 'child' } }, checkAction('child-question', 'check', { subagent: { id: 'child' }, nativeQuestions: [{ title: 'Which test?' }] }),
    { ...message('finding', 'assistant'), turnId: 'check' }];
  assert.deepEqual(flatten(groupMessages(records)), records.filter(isVisibleMessage));
  assert.deepEqual(flatten(groupMessages(records, false)).map(item => item.id), ['parent-action', 'child-question', 'finding']);
});
