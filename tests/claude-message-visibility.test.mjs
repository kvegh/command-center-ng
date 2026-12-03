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
  let compiled = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React
  } }).outputText;
  for (const match of [...compiled.matchAll(/from ['"]([^'"]+)['"]/g)]) {
    const pkg = match[1];
    const url = pkg.startsWith('./') ? await componentUrl(pkg.slice(2)) : pathToFileURL(require.resolve(pkg)).href;
    compiled = compiled.replace(match[0], `from '${url}'`);
  }
  return 'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64');
}

const { Markdown } = await import(await componentUrl('markdown'));
const { QuestionTranscript, nativeQuestionAnswers } = await import(await componentUrl('question-transcript'));
const render = (value, props = {}) => renderToStaticMarkup(React.createElement(Markdown, { value, ...props }));
const renderUser = value => render(value, { preserveHtmlText: true });

test('user task-notification markup and its contents stay visible as literal text', () => {
  const value = '<task-notification>\n<task-id>example-task</task-id>\n<summary>Finished the review.</summary>\n</task-notification>';
  const html = renderUser(value);
  assert.match(html, /&lt;task-notification&gt;/);
  assert.match(html, /&lt;task-id&gt;example-task&lt;\/task-id&gt;/);
  assert.match(html, /&lt;summary&gt;Finished the review\.&lt;\/summary&gt;/);
  assert.match(html, /&lt;\/task-notification&gt;/);
  assert.doesNotMatch(html, /<task-notification|<task-id|<summary/);
});

test('genuine user HTML pastes remain readable without interpreting the tags', () => {
  const html = renderUser('<p>This is my input.</p>\n\nPlease preserve <custom-tag>these words</custom-tag>.');
  assert.match(html, /&lt;p&gt;This is my input\.&lt;\/p&gt;/);
  assert.match(html, /Please preserve &lt;custom-tag&gt;these words&lt;\/custom-tag&gt;\./);
  assert.doesNotMatch(html, /<custom-tag>|<p>This is my input/);
});

test('raw script, iframe, image and event attributes are escaped in user messages', () => {
  const value = '<script>alert("example")</script>\n\n<iframe src="https://example.invalid"></iframe>\n\n<img src="x" onerror="alert(1)">\n\n<a href="javascript:alert(1)" onclick="alert(2)">text</a>';
  const html = renderUser(value);
  for (const tag of ['script', 'iframe', 'img', 'a']) assert.ok(html.includes(`&lt;${tag}`));
  assert.match(html, /onerror=&quot;alert\(1\)&quot;/);
  assert.match(html, /onclick=&quot;alert\(2\)&quot;/);
  assert.doesNotMatch(html, /<(?:script|iframe|img|a)\b/i);
});

test('user Markdown still renders prose, quotes, code, tables and safe links', () => {
  const value = 'First line\nSecond line\n\n**Visible** `inline`\n\n> Quoted\n\n| Task | State |\n| --- | --- |\n| Review | Done |\n\n[Docs](https://example.invalid/docs)\n\n```xml\n<sample>code</sample>\n```';
  const html = renderUser(value);
  for (const pattern of [/<p>First line\nSecond line<\/p>/, /<strong>Visible<\/strong>/, /<code>inline<\/code>/, /<blockquote>/, /<table>/, /<td>Done<\/td>/, /rel="noopener noreferrer"/, /&lt;sample&gt;code&lt;\/sample&gt;/, /Copy code/]) assert.match(html, pattern);
  assert.equal(html, render(value));
});

test('unsafe Markdown links and remote images remain inactive in user messages', () => {
  const html = renderUser('[bad](javascript:alert(1))\n\n![Remote](https://example.invalid/image.png)');
  assert.doesNotMatch(html, /javascript:|<img\b/);
  assert.match(html, /href="https:\/\/example.invalid\/image.png"/);
  assert.match(html, />Remote<\/a>/);
});

test('default assistant policy still omits raw HTML and keeps ordinary prose', () => {
  const value = '<p>HTML text</p>\n\nOrdinary reply.';
  const html = render(value);
  assert.doesNotMatch(html, /HTML text|&lt;p&gt;/);
  assert.match(html, /<p>Ordinary reply\.<\/p>/);
  assert.equal(html, render(value, { preserveHtmlText: false }));
});

test('preserving raw HTML text leaves the original input and code-copy contents intact', () => {
  const code = '  <sample>keep exact spacing</sample>  \n';
  const value = `<p>Original text</p>\n\n\`\`\`xml\n${code}\`\`\``;
  const rendered = Markdown({ value, preserveHtmlText: true }).props.children;
  const originalPre = rendered.props.components.pre;
  const copyTargets = [];
  const observed = React.cloneElement(rendered, { components: { ...rendered.props.components, pre: props => {
    const block = originalPre(props);
    copyTargets.push(block.props.children[0].props.children.props.text);
    return block;
  } } });
  renderToStaticMarkup(observed);
  assert.equal(rendered.props.children, value);
  assert.deepEqual(copyTargets, [code]);
});

test('actual MessageText integration preserves only user markup, including structured answers', async () => {
  // Load the real routing functions without mounting App or starting its browser effects.
  const mainSource = await readFile(new URL('../src/main.tsx', import.meta.url), 'utf8');
  const parsed = ts.createSourceFile('main.tsx', mainSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const functions = parsed.statements.filter(statement => ts.isFunctionDeclaration(statement)
    && ['Text', 'MessageText'].includes(statement.name?.text)).map(statement => statement.getText(parsed));
  assert.equal(functions.length, 2);
  const compiled = ts.transpileModule(functions.join('\n') + '\nexport { MessageText };', { compilerOptions: {
    module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React
  } }).outputText;
  const moduleSource = `import React from '${pathToFileURL(require.resolve('react')).href}';\nimport { Markdown } from '${await componentUrl('markdown')}';\nimport { QuestionTranscript } from '${await componentUrl('question-transcript')}';\n${compiled}`;
  const { MessageText } = await import('data:text/javascript;base64,' + Buffer.from(moduleSource).toString('base64'));
  const message = { type: 'user', text: '<task-notification>Visible source</task-notification>' };
  const before = structuredClone(message);
  const renderMessage = message => renderToStaticMarkup(React.createElement(MessageText, { message }));
  assert.match(renderMessage(message), /&lt;task-notification&gt;Visible source&lt;\/task-notification&gt;/);
  assert.deepEqual(message, before);
  const child = { type: 'assistant', text: 'Now the firewall stage.', subagent: { id: 'tool-child', name: '<builder>' } };
  const childBefore = structuredClone(child), childHtml = renderMessage(child);
  assert.match(childHtml, /Message from subagent <strong title="tool-child">&lt;builder&gt;<\/strong>:/);
  assert.match(childHtml, /Now the firewall stage\./);
  assert.deepEqual(child, childBefore, 'source attribution never rewrites native text or copy contents');
  assert.match(renderMessage({ ...child, subagent: { id: 'tool-unknown' } }), /Message from subagent <strong title="tool-unknown">tool-unknown<\/strong>:/);
  assert.doesNotMatch(renderMessage({ ...child, type: 'user' }), /subagent-message-source/, 'a real user message cannot acquire an assistant source label');
  assert.doesNotMatch(renderMessage({ type: 'assistant', text: 'Message from subagent builder: quoted text' }), /subagent-message-source/, 'text alone cannot establish origin');
  for (const type of ['assistant', 'activity']) assert.equal(renderMessage({ ...message, type }), render(message.text));
  const answers = renderMessage({ ...message, nativeQuestionReplies: [{ question: 'Which <format>?', answer: '<p>My answer</p>' }] });
  assert.match(answers, /<blockquote>Which &lt;format&gt;\?<\/blockquote>/);
  assert.match(answers, /&lt;p&gt;My answer&lt;\/p&gt;/);
  const question = { type: 'activity', state: 'completed', text: 'Original native tool text', nativeQuestionTranscript: {
    questions: ['Keep <existing> settings?', 'Which next step?'], result: 'User answered: **Keep them**.\n<script>literal native output</script>'
  } };
  const original = structuredClone(question), html = renderMessage(question);
  assert.match(html, /aria-label="Question and response"/);
  assert.match(html, /<blockquote>Keep &lt;existing&gt; settings\?<\/blockquote>/);
  assert.match(html, /Which next step\?/);
  assert.match(html, /\*\*Keep them\*\*/);
  assert.match(html, /&lt;script&gt;literal native output&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>|<form|<input|<textarea|Send answer|Original native tool text/);
  assert.deepEqual(question, original, 'visible native output retains original copy and provenance');
  assert.match(renderMessage({ ...question, state: 'failed' }), /Question response failed/);
  assert.match(renderMessage({ ...question, nativeQuestionTranscript: { questions: ['Keep settings?'], result: '' } }), /Claude returned no response text/);
});

const legacyResponse = (replies, current = true) => (current ? 'The user answered: ' : 'Your questions have been answered: ')
  + replies.map(({ question, answer }) => `"${question}"="${answer}"`).join(', ')
  + (current ? '. Read the answers carefully — they may request clarification, changes, or that you not proceed — and follow what they actually say.'
    : '. You can now continue with these answers in mind.');

test('completed native question results render separate numbered question and answer blocks', () => {
  const replies = [
    { question: 'Needed: Keep the old reservation? Why: It may be unused.', answer: 'What does that mean? I thought the main VM had a fixed address.' },
    { question: 'Remove the retired test entry?', answer: 'Remove now (Recommended)' },
    { question: 'Clean up old subscription records?', answer: 'Ignore (Recommended)' }
  ];
  const questions = replies.map(reply => reply.question);
  for (const current of [true, false]) {
    const result = legacyResponse(replies, current);
    assert.deepEqual(nativeQuestionAnswers(questions, result), replies);
    const html = renderToStaticMarkup(React.createElement(QuestionTranscript, { questions, result }));
    assert.equal((html.match(/<li>/g) || []).length, 3);
    assert.match(html, /Question 1/); assert.match(html, /Question 2/); assert.match(html, /Question 3/);
    assert.equal((html.match(/>Answer<\/p>/g) || []).length, 3);
    assert.match(html, /Native tool response · read-only/);
    assert.match(html, /<details[^>]*><summary>Original native response<\/summary><pre>/);
    assert.ok(html.indexOf('What does that mean?') < html.indexOf('Question 2'));
    assert.ok(html.indexOf('Remove now (Recommended)') < html.indexOf('Question 3'));
    assert.doesNotMatch(html, /<form|<input|<button|approved|Approval granted/);
  }
});

test('native pairing retains quotes, commas, equals, empty answers and multiline free text exactly', () => {
  const replies = [
    { question: 'Needed: Use "source=stable", or keep it?\nWhy: Compare first.', answer: 'Use "source=stable", please.\n\nThat is a clarification, not approval.' },
    { question: 'What about the second question?', answer: '' },
    { question: 'Which format?', answer: '<script>literal</script>\n**Keep details**' }
  ];
  const before = structuredClone(replies), questions = replies.map(reply => reply.question);
  const result = legacyResponse(replies);
  assert.deepEqual(nativeQuestionAnswers(questions, result), replies);
  const html = renderToStaticMarkup(React.createElement(QuestionTranscript, { questions, result }));
  assert.match(html, /&lt;script&gt;literal&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script/);
  assert.match(html, /No answer text/);
  assert.match(html, /<strong>Keep details<\/strong>/);
  assert.deepEqual(replies, before);
});

test('ambiguous, unknown, truncated and failed native responses remain literal without guessed answers', () => {
  const replies = [{ question: 'First question?', answer: 'First answer' }, { question: 'Next exact question?', answer: 'Next answer' }];
  const questions = replies.map(reply => reply.question), result = legacyResponse(replies);
  const ambiguous = legacyResponse([{ ...replies[0], answer: 'Quoted marker: ", "Next exact question?"="not a boundary' }, replies[1]]);
  for (const text of [ambiguous, result.slice(0, -5), 'A different native response.', result.replace('Next exact question?', 'A different question?')]) {
    assert.equal(nativeQuestionAnswers(questions, text), null);
    const html = renderToStaticMarkup(React.createElement(QuestionTranscript, { questions, result: text }));
    assert.doesNotMatch(html, /question-transcript-list|>Answer<\/p>/);
    assert.match(html, /Native response/);
    assert.match(html, /Original native response/);
  }
  assert.equal(nativeQuestionAnswers(['Q?'], 'Your questions have been answered: "Q?"=". You can now continue with these answers in mind.'), null, 'the opening answer quote cannot also serve as its closing quote');
  const nestedQuestions = ['First", "Second?"="text', 'Second?'];
  const missingSecondAnswer = legacyResponse([{ question: nestedQuestions[0], answer: 'Only the first response exists.' }]);
  assert.equal(nativeQuestionAnswers(nestedQuestions, missingSecondAnswer), null, 'a marker inside the preceding question cannot fabricate a missing answer');
  assert.equal(nativeQuestionAnswers(['Same?', 'Same?'], legacyResponse([{ question: 'Same?', answer: 'One' }, { question: 'Same?', answer: 'Two' }])), null);
  const html = renderToStaticMarkup(React.createElement(QuestionTranscript, { questions, result, failed: true }));
  assert.match(html, /Question response failed/); assert.doesNotMatch(html, /question-transcript-list/);
});

test('original native response is unchanged in the expandable plain-text view', () => {
  const replies = [{ question: 'Question?', answer: '  exact <text>\n"quoted", value=two\n\nNext paragraph.  ' }];
  const result = legacyResponse(replies), questions = ['Question?'];
  const element = QuestionTranscript({ questions, result });
  const details = React.Children.toArray(element.props.children).find(child => child.type === 'details');
  const pre = React.Children.toArray(details.props.children).find(child => child.type === 'pre');
  assert.equal(pre.props.children, result);
  assert.deepEqual(nativeQuestionAnswers(questions, result), replies);
});
