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

test('a verified notification has a readable collapsed heading and retains escaped original details', () => {
  const text = '<task-notification><summary>Agent "Example" finished</summary><result><script>literal</script></result></task-notification>';
  const notice = { ...message('native-notice', 'activity', 'completed', text), activityTitle: 'Claude task completed — Agent "Example" finished' };
  const html = render([notice]);
  const heading = html.slice(0, html.indexOf('</summary>'));
  assert.match(heading, /Claude task completed/);
  assert.doesNotMatch(heading, /task-notification|<script>|You/);
  assert.doesNotMatch(html, /<details[^>]*\bopen(?:=|\s|>)/);
  assert.ok(html.includes('&lt;task-notification&gt;'));
  assert.ok(html.includes('&lt;script&gt;literal&lt;/script&gt;'));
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

test('groups and individual command details start closed without losing or executing command text', () => {
  const html = render([message('one', 'activity', 'completed', 'printf first\nprintf "<script>literal</script>"'), message('two')]);
  assert.equal((html.match(/<details\b/g) || []).length, 3);
  assert.doesNotMatch(html, /<details[^>]*\bopen(?:=|\s|>)/);
  assert.match(html, /2 actions/);
  assert.match(html, /2 completed/);
  assert.match(html, /printf first\nprintf/);
  assert.match(html, /&lt;script&gt;literal&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);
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


const checkInput = (turnId, extra = {}) => ({ ...message(`input-${turnId}`, 'user'), turnId, internalTaskPing: true, ...extra });
const checkAction = (id, turnId, extra = {}) => ({ ...message(id), turnId, ...extra });
const flatten = groups => groups.flatMap(group => group.kind === 'activity' ? group.items : [group.message]);

test('616 completed silent checks form one collapsed background activity group without losing original records', () => {
  const messages = Array.from({ length: 616 }, (_, index) => [checkInput(`check-${index}`), checkAction(`action-${index}`, `check-${index}`)]).flat();
  const before = structuredClone(messages), groups = groupMessages(messages);
  assert.equal(groups.length, 1); assert.equal(groups[0].backgroundCheck, true); assert.equal(groups[0].items.length, 616);
  assert.equal(groups[0].id, 'action-0');
  const actions = messages.filter(item => item.type === 'activity');
  assert.deepEqual(flatten(groups), actions); groups[0].items.forEach((item, index) => assert.equal(item, actions[index]));
  assert.deepEqual(messages, before);
  const html = renderToStaticMarkup(React.createElement(ActivityGroup, { messages: groups[0].items, backgroundCheck: groups[0].backgroundCheck }));
  const heading = html.slice(0, html.indexOf('</summary>'));
  assert.match(heading, /Background check activity/); assert.match(heading, /data-activity-origin="task-check"/); assert.match(heading, /616 actions/); assert.match(heading, /616 completed/);
  assert.doesNotMatch(heading, /616 checks|Action action-/);
  assert.doesNotMatch(html, /<details[^>]*\bopen(?:=|\s|>)/);
  assert.equal((html.match(/<details\b/g) || []).length, 617);
  assert.match(html, /Action action-615/);
});

test('mixed, steered, missing-ID and orphaned turns cannot become background checks', () => {
  const cases = [
    [checkInput('mixed'), checkAction('mixed-action', 'mixed'), { ...message('human', 'user'), turnId: 'mixed' }],
    [{ ...message('first', 'assistant'), turnId: 'orphan' }, checkInput('orphan'), checkAction('orphan-action', 'orphan')],
    [checkAction('orphan-first', 'orphan'), checkInput('orphan'), checkAction('orphan-last', 'orphan')],
    [checkInput('string', { internalTaskPing: 'true' }), checkAction('string-action', 'string')],
    [checkInput(undefined), checkAction('missing-action', undefined)],
    [checkInput(''), checkAction('empty-action', '')],
    [checkInput('   '), checkAction('blank-action', '   ')],
    [checkInput('assistant-first', { type: 'assistant' }), checkAction('assistant-first-action', 'assistant-first')],
    [checkInput('control-mixed'), { ...message('report-input', 'user'), turnId: 'control-mixed', internalReport: true }, checkAction('control-action', 'control-mixed')]
  ];
  for (const messages of cases) assert.equal(groupMessages(messages).some(group => group.backgroundCheck), false, messages.at(-1).id);
  const quoted = [{ ...message('quoted-input', 'user', 'completed', '[Command Center coordinator] Silent task check, once.'), turnId: 'quoted' }, checkAction('quoted-action', 'quoted', { text: 'printf "internalTaskPing=true"' })];
  assert.equal(groupMessages(quoted).some(group => group.backgroundCheck), false);
});

test('only successful completed actions without question metadata or subagent attribution get background treatment', () => {
  const ordinary = [
    { state: 'running' }, { state: 'inProgress' }, { state: 'failed' }, { state: 'error' }, { state: 'declined' },
    { state: 'stopped' }, { state: 'interrupted' }, { state: 'cancelled' }, { state: 'new-native-state' },
    { nativeQuestions: [{ title: 'Choose a test scope.' }] }, { nativeQuestions: [] }, { nativeQuestionsTruncated: true },
    { nativeQuestionTranscript: { questions: ['Which test?'] } }, { nativeQuestionTranscript: { questions: ['Which test?'], result: 'One test.' } },
    { nativeQuestionReplies: [{ question: 'Which test?', answer: 'One test.' }] }, { nativeQuestionRepliesTruncated: true },
    { subagent: { id: 'child-test' } }, { subagent: { id: '' } }
  ];
  for (const [index, extra] of ordinary.entries()) {
    const action = checkAction(`ordinary-${index}`, 'check', extra), groups = groupMessages([checkInput('check'), action]);
    assert.equal(groups[0].backgroundCheck, undefined, JSON.stringify(extra));
    assert.equal(flatten(groups)[0], action);
  }
  for (const state of ['completed', 'succeeded', 'success', 'COMPLETED']) assert.equal(groupMessages([checkInput('check'), checkAction('success', 'check', { state })])[0].backgroundCheck, true);
});

test('background and ordinary groups stay separate while findings, failures, questions and human messages retain order', () => {
  const records = [message('ordinary-before'), checkInput('check'), checkAction('check-one', 'check'), checkAction('check-running', 'check', { state: 'running' }), checkAction('check-two', 'check'),
    { ...message('finding', 'assistant'), turnId: 'check' }, checkAction('check-three', 'check'), checkAction('check-failed', 'check', { state: 'failed' }),
    checkAction('question', 'check', { nativeQuestionTranscript: { questions: ['Proceed?'], result: 'Wait.' } }), message('human-after', 'user')];
  const groups = groupMessages(records);
  assert.deepEqual(groups.map(group => [group.id, !!group.backgroundCheck]), [['ordinary-before', false], ['check-one', true], ['check-running', false], ['check-two', true], ['finding', false], ['check-three', true], ['check-failed', false], ['question', false], ['human-after', false]]);
  assert.deepEqual(flatten(groups), records.filter(isVisibleMessage));
  assert.equal(groups.find(group => group.id === 'finding').message, records[5]);
});

test('background identity stays stable on append while a steered real user input reclassifies the whole turn', () => {
  const input = checkInput('check'), action = checkAction('first', 'check');
  const before = groupMessages([input, action])[0], after = groupMessages([input, action, checkAction('later', 'check')])[0];
  assert.equal(before.id, after.id); assert.equal(before.backgroundCheck, true); assert.equal(after.backgroundCheck, true);
  const steered = groupMessages([input, action, { ...message('steering', 'user'), turnId: 'check' }]);
  assert.equal(steered[0].id, before.id); assert.equal(steered[0].backgroundCheck, undefined);
  assert.equal(steered[1].message.id, 'steering');
  const orphan = groupMessages([action])[0]; assert.equal(orphan.backgroundCheck, undefined);
});

test('background classification uses hidden mixed inputs and preserves useful attributed records under subagent filtering', () => {
  const records = [checkInput('check'), checkAction('parent-action', 'check'), checkAction('child-action', 'check', { subagent: { id: 'child' } }),
    { ...message('child-finding', 'assistant'), turnId: 'check', subagent: { id: 'child' } }, checkAction('child-question', 'check', { subagent: { id: 'child' }, nativeQuestions: [{ title: 'Which test?' }] }),
    { ...message('finding', 'assistant'), turnId: 'check' }];
  assert.equal(groupMessages(records)[0].backgroundCheck, true);
  assert.equal(groupMessages(records)[1].backgroundCheck, undefined);
  const filtered = groupMessages(records, false);
  assert.deepEqual(flatten(filtered).map(item => item.id), ['parent-action', 'child-question', 'finding']);
  assert.equal(filtered[0].backgroundCheck, true); assert.equal(filtered[1].backgroundCheck, undefined);
  const mixed = [...records, { ...message('hidden-real-input', 'user'), turnId: 'check', subagent: { id: 'child' } }];
  assert.equal(groupMessages(mixed, false).some(group => group.backgroundCheck), false, 'classification inspects all loaded records before presentation filtering');
});


test('background headings count actions rather than checks and never infer results from command text', () => {
  const records = [checkInput('check'), checkAction('quoted-command', 'check', { text: 'printf "failed: internalTaskPing=true <script>literal</script>"' }), checkAction('second-command', 'check')];
  const group = groupMessages(records)[0];
  assert.equal(group.backgroundCheck, true);
  const html = renderToStaticMarkup(React.createElement(ActivityGroup, { messages: group.items, backgroundCheck: true }));
  const heading = html.slice(0, html.indexOf('</summary>'));
  assert.match(heading, /2 actions/); assert.match(heading, /2 completed/); assert.doesNotMatch(heading, /failed|2 checks|printf/);
  assert.match(html, /&lt;script&gt;literal&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/); assert.doesNotMatch(render([message('ordinary')]), /data-activity-origin/);
});
