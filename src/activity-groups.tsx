import React, { useState } from 'react';
import { displayedMessages } from '../server/message-visibility.mjs';
export { isVisibleMessage } from '../server/message-visibility.mjs';

type ActivityMessage = {
  nativeMessageId?: string;
  inputState?: 'queued' | 'received' | 'unconfirmed';
  nativeTool?: { name: string };
  id: string; turnId?: string; nativeTurnStatus?: string; nativeToolOutcome?: 'succeeded' | 'failed' | 'unknown'; nativeType?: string; type: 'user' | 'assistant' | 'activity'; text: string; state: string; subagent?: { id: string }; nativeQuestions?: unknown[]; nativeQuestionsTruncated?: boolean; nativeQuestionReplies?: unknown[]; nativeQuestionRepliesTruncated?: boolean; nativeQuestionTranscript?: { questions: string[]; result?: string }; activityTitle?: string; internalReport?: boolean; internalReportControl?: boolean; internalCoordinatorEvent?: boolean; internalTaskPing?: boolean };
type MessageGroup<T> = { kind: 'message'; id: string; message: T; duringTurn?: boolean } | { kind: 'activity'; id: string; items: T[] };

export function groupMessages<T extends ActivityMessage>(messages: T[], showSubagentMessages = true, provider?: string): MessageGroup<T>[] {
  const groups: MessageGroup<T>[] = [];
  const followUps: T[] = [];
  function flushFollowUps() {
    for (const message of followUps) groups.push({ kind: 'message', id: message.id, message, duringTurn: true });
    followUps.length = 0;
  }
  for (const message of displayedMessages(messages, showSubagentMessages)) {
    // Claude starts a live turn with the first input UUID. Later sends share
    // that turn even when the SDK immediately echoes their own distinct UUIDs.
    const followUp = provider === 'claude' && message.type === 'user' && !message.subagent
      && message.turnId && message.nativeMessageId && message.nativeMessageId !== message.turnId
      && (message.inputState === 'queued' || message.inputState === 'received');
    if (followUps.length) {
      // Group only the adjacent tools of that turn. A reply, question, notice
      // or different turn ends the group. Never reorder the underlying records.
      const turn = followUps[0].turnId;
      const tool = message.type === 'activity' && !message.subagent && !message.nativeQuestionTranscript
        && (message.nativeTool || message.id === 'thinking:' + turn);
      if (message.turnId !== turn || (!followUp && !tool)) flushFollowUps();
    }
    if (followUp) {
      followUps.push(message);
      continue;
    }
    const last = groups.at(-1);
    if (message.type !== 'activity' || message.nativeQuestionTranscript?.result !== undefined) groups.push({ kind: 'message', id: message.id, message });
    else if (last?.kind === 'activity' && (!followUps.length || last.items.at(-1)?.turnId === message.turnId)) last.items.push(message);
    else groups.push({ kind: 'activity', id: message.id, items: [message] });
  }
  flushFollowUps();
  return groups;
}

function activityStatus(messages: ActivityMessage[]) {
  const counts = { failed: 0, running: 0, stopped: 0, completed: 0, other: 0 };
  for (const message of messages) {
    const state = message.state.replace(/[ _-]/g, '').toLowerCase();
    if (['failed', 'error', 'declined'].includes(state)) counts.failed++;
    else if (['inprogress', 'running', 'started', 'pending'].includes(state)) counts.running++;
    else if (['stopped', 'interrupted', 'cancelled', 'canceled'].includes(state)) counts.stopped++;
    else if (['completed', 'succeeded', 'success'].includes(state)) counts.completed++;
    else counts.other++;
  }
  const tone = counts.failed ? 'failed' : counts.running ? 'running' : counts.stopped ? 'stopped' : counts.other ? 'neutral' : 'completed';
  const labels = Object.entries(counts).filter(([, count]) => count).map(([state, count]) => `${count} ${state === 'other' ? 'updates' : state}`);
  return { tone, label: labels.join(' · ') };
}

export function ActivityGroup({ messages }: { messages: ActivityMessage[] }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  if (!messages.length) return null;
  const status = activityStatus(messages);
  // Keep disclosure choices when native snapshots replace message objects. Hidden
  // outputs can be megabytes; build them only when the reader opens them.
  return <details className={`activity-group ${status.tone}`} open={open} onToggle={event => {
    if (event.target === event.currentTarget) setOpen(event.currentTarget.open);
  }}>
    <summary>
      <svg className="activity-chevron" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" aria-hidden="true"><path d="m4 2 4 4-4 4" /></svg>
      <span className="activity-dot" aria-hidden="true" />
      <span>{messages.length === 1 && messages[0].activityTitle ? messages[0].activityTitle : `${messages.length} ${messages.length === 1 ? 'action' : 'actions'}`}</span>
      <small>{status.label}</small>
    </summary>
    {open && <div className="activity-entries">{messages.map(message => <details key={message.id} className="activity-message" data-native-item-id={message.id} data-native-turn-id={message.turnId} open={expanded.has(message.id)} onToggle={event => {
      if (event.target !== event.currentTarget) return;
      const entryOpen = event.currentTarget.open;
      setExpanded(previous => {
        const next = new Set(previous);
        if (entryOpen) next.add(message.id); else next.delete(message.id);
        return next;
      });
    }}>
      <summary><span className="activity-dot" aria-hidden="true" /><span>{message.activityTitle || message.text.split('\n', 1)[0] || 'Action'}</span><small>{message.state}</small></summary>
      {expanded.has(message.id) && <pre><code>{message.text}</code></pre>}
    </details>)}</div>}
  </details>;
}
