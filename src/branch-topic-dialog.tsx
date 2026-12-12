import React, { useEffect, useRef, useState } from 'react';

type SourceMessage = {
  id: string; turnId: string; type: string; text: string; state: string; branchable?: boolean;
  internalReport?: boolean; internalReportControl?: boolean; internalCoordinatorEvent?: boolean;
  internalTaskPing?: boolean; subagent?: { id: string; name?: string };
};
export type BranchTopicContext = {
  sourceId: string; sourceName: string; cwd: string; provider: string;
  lastTurnId: string; reply: string; topics: string[];
};

export function validBranchTopic(value: string) {
  return value.trim().length > 0 && value.trim().length <= 60 && !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(value);
}

function topicText(value: string) {
  return value.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`#]/g, '')
    .replace(/^\s*(?:[-+] |\d+[.)]\s*)/, '').replace(/\s+/g, ' ').trim();
}

function genericTopic(value: string) {
  const label = value.replace(/\s*\([^)]*\)/g, '').replace(/[:;,.!?]+$/g, '').trim();
  return /^(?:yes|no|ok(?:ay)?|ready|thanks?|thank you|summary|overview|details|next steps|recommendations|caveats?|what (?:then )?changes|(?:my )?memory note|proposal|alternative|context|notes?|needed|conclusion|i agree(?: with (?:the )?goal)?)$/i.test(label);
}

function shortTopic(value: string) {
  let plain = topicText(value);
  const labelled = /^([^:]{1,80}):\s*(.+)$/.exec(plain);
  if (labelled && genericTopic(labelled[1])) plain = labelled[2];
  plain = plain.replace(/[:;,.!?]+$/g, '').trim();
  if (genericTopic(plain)) return '';
  // Keep the distinguishing words beyond the old seven-word prefix without
  // cutting a word or code identifier in half to meet the title limit.
  let topic = '';
  for (const word of plain.split(' ')) {
    const next = topic ? topic + ' ' + word : word;
    if (next.length > 60) break;
    topic = next;
  }
  return topic;
}

function prose(value: string) {
  let fence = '';
  return value.split('\n').filter(line => {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = '';
      return false;
    }
    return !fence;
  }).join('\n');
}

function topicSentences(value: string) {
  return prose(value).split(/\n+|[.!?](?:\s+|$)/).map(shortTopic).filter(topic => validBranchTopic(topic));
}

function conversationMessage(message: SourceMessage) {
  return ['user', 'assistant'].includes(message.type) && !message.subagent && !message.internalReport
    && !message.internalReportControl && !message.internalCoordinatorEvent && !message.internalTaskPing
    && !message.text.startsWith('[Command Center coordinator]');
}

// Suggestions are local candidates from the selected reply, not new model work.
// Keep later parent messages out of this completed-reply branch's context.
export function branchTopicContext(source: { id: string; name: string; cwd: string; provider?: string; messages: SourceMessage[] }, messageId: string): BranchTopicContext | null {
  const index = source.messages.findIndex(message => message.id === messageId);
  const selected = source.messages[index];
  if (!selected || selected.type !== 'assistant' || !selected.branchable || selected.state !== 'completed') return null;
  const plain = conversationMessage(selected) ? prose(selected.text.slice(0, 12_000)) : '';
  const headings = plain.split('\n').flatMap(line => {
    const heading = /^\s*#{1,6}\s+(.+)|^\s*(?:[-*+]\s+|\d+[.)]\s+)?\*\*([^*]+)\*\*(?::|\s*$)/.exec(line);
    return heading ? [heading[1] || heading[2]] : [];
  });
  const nearby = source.messages.slice(Math.max(0, index - 12), index).filter(conversationMessage).reverse();
  const userTopics = nearby.filter(message => message.type === 'user').map(message => topicSentences(message.text.slice(0, 2000)));
  // A short acknowledgment must not erase the request after it or the earlier
  // issue. Keep specific headings first and diversify across nearby requests.
  const candidates = [...headings.map(shortTopic), ...userTopics.map(topics => topics[0] || ''),
    ...topicSentences(plain), ...userTopics.flatMap(topics => topics.slice(1)),
    ...nearby.filter(message => message.type === 'assistant').map(message => topicSentences(message.text.slice(0, 2000))[0] || '')];
  const topics: string[] = [], seen = new Set<string>();
  for (const topic of candidates) {
    const key = topic.toLowerCase();
    if (!validBranchTopic(topic) || seen.has(key)) continue;
    seen.add(key); topics.push(topic);
    if (topics.length === 4) break;
  }
  return { sourceId: source.id, sourceName: source.name, cwd: source.cwd, provider: source.provider || 'codex',
    lastTurnId: selected.turnId, reply: selected.text.slice(0, 1600), topics };
}

type FormProps = {
  context: BranchTopicContext; topic: string; change: (topic: string) => void; busy: boolean;
  disabled?: boolean; error: string; submit: (topic: string) => Promise<void>; dismiss: () => void;
};
export function BranchTopicForm({ context, topic, change, busy, disabled = false, error, submit, dismiss }: FormProps) {
  const ready = validBranchTopic(topic) && !busy && !disabled;
  return <form className="new-agent branch-topic-form" onSubmit={async event => {
    event.preventDefault();
    if (ready) await submit(topic.trim());
  }}>
    <p className="field-note">Suggestions come from this reply and the preceding conversation. Choose or edit the topic.</p>
    {!!context.topics.length && <fieldset disabled={busy} className="branch-topic-options"><legend>Suggested topics</legend>
      {context.topics.map(candidate => <label key={candidate}><input type="radio" name="branch-topic" value={candidate}
        checked={topic === candidate} onChange={() => change(candidate)} />{candidate}</label>)}
    </fieldset>}
    {!context.topics.length && <p className="field-note">No clear topic found in this context. Enter a short topic name.</p>}
    <label htmlFor="branch-topic-name">Short topic name</label>
    <input id="branch-topic-name" value={topic} autoFocus required maxLength={60} disabled={busy}
      onChange={event => change(event.target.value)} aria-describedby="branch-topic-preview" />
    <p id="branch-topic-preview" className="field-note">Tab title: <strong>Branch {topic.trim() || '…'}</strong></p>
    <p>The new chat will only say “This is a branch chat for {topic.trim() || '…'}” and wait for your direction.</p>
    <details className="branch-topic-context"><summary>Selected reply and project context</summary>
      <p>{context.sourceName} · {context.provider === 'claude' ? 'Claude' : 'Codex'}</p><p className="mono">{context.cwd}</p>
      <blockquote>{context.reply || 'This reply contains no text.'}</blockquote>
    </details>
    {error && <p className="error-text" role="alert">{error}</p>}
    {disabled && <p className="field-note" role="status">The source or runtime is unavailable, or all worker tabs are open.</p>}
    <div className="button-row"><button type="button" className="button subtle" disabled={busy} onClick={dismiss}>Cancel</button>
      <button type="submit" className="button primary" disabled={!ready}>{busy ? 'Creating branch…' : 'Create branch'}</button></div>
  </form>;
}

export function BranchTopicDialog({ context, disabled, create, created, dismiss }: {
  context: BranchTopicContext; disabled: boolean;
  create: (sourceId: string, value: { lastTurnId: string; topic: string }) => Promise<{ id: string; warning?: string }>;
  created: (id: string, warning?: string) => void; dismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null), pending = useRef(false);
  const [topic, setTopic] = useState(context.topics.length === 1 ? context.topics[0] : '');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);
  const cancel = () => { if (!pending.current) dismiss(); };
  return <dialog ref={dialog} className="agent-dialog branch-topic-dialog" aria-labelledby="branch-topic-heading"
    onCancel={event => { if (pending.current) event.preventDefault(); else dismiss(); }}>
    <div className="dialog-heading"><div><div className="eyebrow">BRANCH HERE</div><h2 id="branch-topic-heading">Choose the branch topic</h2></div>
      <button type="button" className="icon-button" aria-label="Close" disabled={busy} onClick={cancel}>×</button></div>
    <BranchTopicForm context={context} topic={topic} change={setTopic} busy={busy} disabled={disabled} error={error} dismiss={cancel}
      submit={async value => {
        if (pending.current || disabled || !validBranchTopic(value)) return;
        pending.current = true; setBusy(true); setError('');
        try {
          const result = await create(context.sourceId, { lastTurnId: context.lastTurnId, topic: value.trim() });
          dismiss(); created(result.id, result.warning);
        } catch (problem) {
          setError('Branch creation was not confirmed; a child may already exist. Check open tabs or native chats before trying again. ' + (problem as Error).message);
        }
        finally { pending.current = false; setBusy(false); }
      }} />
  </dialog>;
}
