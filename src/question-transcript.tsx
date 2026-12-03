import React from 'react';
import { MemoizedMarkdown as Markdown } from './markdown';

export type QuestionAnswer = { question: string; answer: string };

// Legacy native tool text is not JSON: quoted answers can themselves contain
// commas and quotes. Use the original questions as exact, unique boundaries;
// incomplete or ambiguous output stays literal instead of guessing an answer.
export function nativeQuestionAnswers(questions: string[], result: string): QuestionAnswer[] | null {
  const formats = [
    ['Your questions have been answered: ', '. You can now continue with these answers in mind.'],
    ['The user answered: ', '. Read the answers carefully — they may request clarification, changes, or that you not proceed — and follow what they actually say.']
  ];
  const format = formats.find(([prefix, suffix]) => result.startsWith(prefix) && result.endsWith(suffix));
  if (!format || !questions.length || new Set(questions).size !== questions.length) return null;
  const body = result.slice(format[0].length, -format[1].length);
  const markers = questions.map(question => `"${question}"="`);
  const starts = markers.map(marker => body.indexOf(marker));
  const ends = starts.map((_, index) => index + 1 < questions.length ? starts[index + 1] - 3 : body.length - 1);
  if (starts[0] !== 0 || !body.endsWith('"') || starts.some((start, index) => start < 0
    || ends[index] < start + markers[index].length
    || body.indexOf(markers[index], start + 1) !== -1
    || (index > 0 && body.slice(start - 3, start) !== '", '))) return null;
  return questions.map((question, index) => ({
    question,
    answer: body.slice(starts[index] + markers[index].length, ends[index])
  }));
}

export function QuestionAnswerPairs({ replies }: { replies: QuestionAnswer[] }) {
  return <ol className="question-transcript-list">
    {replies.map((reply, index) => <li key={index}>
      <p className="field-note">Question {index + 1}</p>
      <blockquote>{reply.question}</blockquote>
      <p className="field-note">Answer</p>
      <div className="question-answer-text">{reply.answer ? <Markdown value={reply.answer} preserveHtmlText /> : <em>No answer text.</em>}</div>
    </li>)}
  </ol>;
}

export function QuestionTranscript({ questions, result, failed = false }: { questions: string[]; result: string; failed?: boolean }) {
  const replies = failed ? null : nativeQuestionAnswers(questions, result);
  return <section aria-label="Question and response" className="question-transcript">
    <p><strong>{failed ? 'Question response failed' : 'Question & response'}</strong></p>
    <p className="field-note">Native tool response · read-only</p>
    {replies ? <QuestionAnswerPairs replies={replies} /> : <>
      {questions.map((question, index) => <div key={index}>
        <p className="field-note">Question {index + 1}</p><blockquote>{question}</blockquote>
      </div>)}
      <p className="field-note">Native response</p>
      {result ? <div className="question-answer-text">{result}</div> : <p className="field-note">Claude returned no response text.</p>}
    </>}
    <details className="question-transcript-original"><summary>Original native response</summary><pre>{result}</pre></details>
  </section>;
}
