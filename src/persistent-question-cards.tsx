import React, { useRef, useState } from 'react';

export type QuestionCard = {
  id: string; threadId: string; turnId: string; messageId: string; questionIndex: number;
  title: string; options: string[] | null; state?: string; unavailableNotice?: string;
  delivery: 'pending' | 'submitting' | 'submitted' | 'unconfirmed';
};
export type PersistentQuestionInput = {
  draft: string; delivery?: QuestionCard['delivery']; error?: string; dismissed?: boolean; dismissing?: boolean;
};
type AnswerResult = { accepted: boolean; turnId?: string; warning?: string };
type CardProps = {
  card: QuestionCard; disabledReason?: string | null; openInline?: () => void;
  input?: PersistentQuestionInput; changeInput?: (patch: Partial<PersistentQuestionInput>) => void;
  answer: (id: string, answer: string) => Promise<AnswerResult>;
  dismiss: (id: string) => Promise<unknown>;
};

function cardDelivery(card: QuestionCard, input?: PersistentQuestionInput, local: QuestionCard['delivery'] = 'pending') {
  if (input?.delivery === 'submitted' || local === 'submitted') return 'submitted';
  return card.delivery !== 'pending' ? card.delivery : input?.delivery || local;
}

const deliveryLabels = {
  pending: 'Needs your answer',
  submitting: 'Awaiting confirmation',
  submitted: 'Answer received',
  unconfirmed: 'Delivery unconfirmed',
};

export function PersistentQuestionCardItem({ card, disabledReason, openInline, input, changeInput, answer, dismiss }: CardProps) {
  const [localDraft, setLocalDraft] = useState('');
  const [localDelivery, setLocalDelivery] = useState<QuestionCard['delivery']>('pending');
  const [localError, setLocalError] = useState('');
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState<'answer' | 'dismiss' | null>(null);
  const operation = useRef<'none' | 'answer' | 'dismiss' | 'submitted' | 'unconfirmed'>('none');
  const draft = input?.draft ?? localDraft;
  const delivery = cardDelivery(card, input, localDelivery);
  const error = input?.error ?? localError;
  const setDraft = (value: string) => {
    setLocalDraft(value); changeInput?.({ draft: value });
  };
  const setDelivery = (value: QuestionCard['delivery'], message = '') => {
    setLocalDelivery(value); setLocalError(message); changeInput?.({ delivery: value, error: message });
  };
  const editable = delivery === 'pending' && !card.unavailableNotice;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editable || disabledReason || busy || input?.dismissing || operation.current !== 'none' || !draft.trim() || draft.length > 8000) return;
    operation.current = 'answer'; setBusy('answer'); setDelivery('submitting');
    try {
      const result = await answer(card.id, draft);
      if (!result?.accepted) throw new Error('Answer acceptance is unconfirmed. Check the conversation before sending again.');
      operation.current = 'submitted'; setDelivery('submitted', result.warning || '');
    } catch (problem) {
      const failure = problem as Error & { code?: string };
      // Only a known rejection before native delivery can unlock Send again.
      // A transport failure may follow accepted input and must not invite replay.
      if (['question_card_not_current', 'invalid_question_card_answer', 'native_input_not_sent'].includes(failure.code || '')) {
        operation.current = 'none'; setDelivery('pending', failure.message);
      } else {
        operation.current = 'unconfirmed'; setDelivery('unconfirmed', failure.message);
      }
    } finally { setBusy(null); }
  };
  const dismissCard = async () => {
    if (busy || input?.dismissing || input?.delivery === 'submitting' || ['answer', 'dismiss'].includes(operation.current)) return;
    const priorOperation = operation.current;
    operation.current = 'dismiss'; setBusy('dismiss'); setLocalError(''); changeInput?.({ dismissing: true, error: '' });
    try {
      const result = await dismiss(card.id);
      if (result === false) throw new Error('Dismissal was not confirmed. The question is still shown.');
      setDismissed(true); changeInput?.({ dismissed: true });
    } catch (problem) {
      const message = problem instanceof Error ? problem.message : 'The question could not be dismissed.';
      setLocalError(message); changeInput?.({ error: message });
    } finally { operation.current = priorOperation; setBusy(null); changeInput?.({ dismissing: false }); }
  };
  if (dismissed || input?.dismissed || card.state === 'closed') return null;
  return <li>
    <p className="field-note">{card.unavailableNotice ? 'Unavailable' : deliveryLabels[delivery]}</p>
    <strong className="question-answer-text">{card.title}</strong>
    {openInline && <div className="button-row"><button type="button" className="button subtle small" onClick={openInline}>Go to question</button></div>}
    {editable && !openInline ? <form className="native-message-question-form" onSubmit={submit} aria-label={`Answer: ${card.title}`}>
      {!!card.options?.length && <div className="choices">{card.options.map((option, index) => <button type="button" className={draft === option ? 'choice selected' : 'choice'} key={index} aria-pressed={draft === option} disabled={!!busy || !!input?.dismissing} onClick={() => setDraft(option)}>{option}</button>)}</div>}
      <label>Your answer<textarea rows={3} maxLength={8000} value={draft} disabled={!!busy || !!input?.dismissing} onChange={event => setDraft(event.target.value)} /></label>
      <button type="submit" className="button subtle small" disabled={!!busy || !!input?.dismissing || !!disabledReason || !draft.trim() || draft.length > 8000}>Send answer</button>
      {disabledReason && <p className="field-note">{disabledReason}</p>}
    </form> : !editable ? <>
      {!!card.options?.length && <ul>{card.options.map((option, index) => <li key={index}>{option}</li>)}</ul>}
      <p className="field-note" role="status">{card.unavailableNotice || (delivery === 'submitted'
        ? 'The answer was accepted as chat input. The worker must still process it and update the task.'
        : delivery === 'submitting' ? busy === 'answer' ? 'An answer is being sent. Acceptance is not confirmed yet.' : 'An earlier answer attempt has no confirmed receipt. Check the conversation before dismissing this record. Dismissal will not cancel input already accepted.'
          : 'Answer delivery is unconfirmed. Check the conversation; this card will not resend automatically.')}</p>
      {!!draft.trim() && <><p className="field-note">Your answer text:</p><pre>{draft}</pre></>}
    </> : !!draft.trim() && <><p className="field-note">Your answer text:</p><pre>{draft}</pre></>}
    <div className="button-row"><button type="button" className="button subtle small" disabled={!!busy || !!input?.dismissing || input?.delivery === 'submitting'} onClick={() => void dismissCard()}>{busy === 'dismiss' || input?.dismissing ? 'Dismissing…' : 'Dismiss question'}</button></div>
    <p className="field-note">Dismissal closes this recorded question. It does not answer or cancel a native approval.</p>
    {error && <p className="error-text" role="alert">{error}</p>}
  </li>;
}

export function PersistentQuestionCards({ cards, error, disabledReason, inputs, changeInput, inlineCardIds, openInlineCard, answer, dismiss }: {
  cards?: QuestionCard[]; error?: string | null; disabledReason?: string | null;
  inputs?: Record<string, PersistentQuestionInput>;
  inlineCardIds?: ReadonlySet<string>; openInlineCard?: (id: string) => void;
  changeInput?: (key: string, patch: Partial<PersistentQuestionInput>) => void;
  answer: CardProps['answer']; dismiss: CardProps['dismiss'];
}) {
  // Tracker order can put a receipt ahead of a question that still needs input.
  const visible = (cards || []).flatMap(card => {
    const key = JSON.stringify([card.threadId, card.id]);
    const input = inputs?.[key];
    if (card.state === 'closed' || input?.dismissed) return [];
    const needsAnswer = cardDelivery(card, input) === 'pending' && !card.unavailableNotice;
    return [{ card, key, input, needsAnswer }];
  }).sort((a, b) => Number(b.needsAnswer) - Number(a.needsAnswer));
  if (!visible.length && !error) return null;
  return <section className="native-message-questions" aria-label="Saved questions">
    <h3 className="context-label">Saved questions</h3>
    {error && <p className="error-text" role="alert">{error}</p>}
    {!!visible.length && <ul>{visible.map(({ card, key, input }) =>
      <PersistentQuestionCardItem key={key} card={card} disabledReason={disabledReason} input={input}
        openInline={inlineCardIds?.has(card.id) && openInlineCard ? () => openInlineCard(card.id) : undefined}
        changeInput={changeInput ? patch => changeInput(key, patch) : undefined} answer={answer} dismiss={dismiss} />
    )}</ul>}
  </section>;
}
