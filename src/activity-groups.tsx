import React from 'react';
import { isDisplayedMessage } from '../server/message-visibility.mjs';
export { isVisibleMessage } from '../server/message-visibility.mjs';

type ActivityMessage = { id: string; turnId?: string; type: 'user' | 'assistant' | 'activity'; text: string; state: string; subagent?: { id: string }; nativeQuestions?: unknown[]; nativeQuestionsTruncated?: boolean; nativeQuestionReplies?: unknown[]; nativeQuestionRepliesTruncated?: boolean; nativeQuestionTranscript?: { questions: string[]; result?: string }; activityTitle?: string; internalReport?: boolean; internalReportControl?: boolean; internalCoordinatorEvent?: boolean; internalTaskPing?: boolean };
type MessageGroup<T> = { kind: 'message'; id: string; message: T } | { kind: 'activity'; id: string; items: T[]; backgroundCheck?: boolean };

export function groupMessages<T extends ActivityMessage>(messages: T[], showSubagentMessages = true): MessageGroup<T>[] {
  // Classify loaded context before filtering: other user input makes it ordinary.
  // The opening marked check gives context, not per-command causal attribution;
  // original action details and all meaningful replies remain accessible.
  const checkTurns = new Map<string, boolean>();
  for (const message of messages) {
    if (typeof message.turnId !== 'string' || !message.turnId.trim()) continue;
    if (!checkTurns.has(message.turnId)) checkTurns.set(message.turnId, message.type === 'user' && message.internalTaskPing === true);
    if (message.type === 'user' && message.internalTaskPing !== true) checkTurns.set(message.turnId, false);
  }
  const groups: MessageGroup<T>[] = [];
  for (const message of messages) {
    if (!isDisplayedMessage(message, showSubagentMessages)) continue;
    const last = groups.at(-1);
    const backgroundCheck = message.type === 'activity' && !!message.turnId && checkTurns.get(message.turnId) === true
      && ['completed', 'succeeded', 'success'].includes(message.state.replace(/[ _-]/g, '').toLowerCase())
      && !message.subagent && message.nativeQuestions === undefined && !message.nativeQuestionsTruncated
      && message.nativeQuestionTranscript === undefined && message.nativeQuestionReplies === undefined && !message.nativeQuestionRepliesTruncated;
    if (message.type !== 'activity' || message.nativeQuestionTranscript?.result !== undefined) groups.push({ kind: 'message', id: message.id, message });
    else if (last?.kind === 'activity' && !!last.backgroundCheck === backgroundCheck) last.items.push(message);
    else groups.push({ kind: 'activity', id: message.id, items: [message], ...(backgroundCheck ? { backgroundCheck: true } : {}) });
  }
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

export function ActivityGroup({ messages, backgroundCheck = false }: { messages: ActivityMessage[]; backgroundCheck?: boolean }) {
  if (!messages.length) return null;
  const status = activityStatus(messages);
  return <details className={`activity-group ${status.tone}`} data-activity-origin={backgroundCheck ? 'task-check' : undefined}>
    <summary>
      <svg className="activity-chevron" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" aria-hidden="true"><path d="m4 2 4 4-4 4" /></svg>
      <span className="activity-dot" aria-hidden="true" />
      <span>{backgroundCheck ? 'Background check activity' : messages.length === 1 && messages[0].activityTitle ? messages[0].activityTitle : `${messages.length} ${messages.length === 1 ? 'action' : 'actions'}`}</span>
      <small>{backgroundCheck && `${messages.length} ${messages.length === 1 ? 'action' : 'actions'} · `}{status.label}</small>
    </summary>
    <div className="activity-entries">{messages.map(message => <details key={message.id} className="activity-message">
      <summary><span className="activity-dot" aria-hidden="true" /><span>{message.activityTitle || message.text.split('\n')[0] || 'Action'}</span><small>{message.state}</small></summary>
      <pre><code>{message.text}</code></pre>
    </details>)}</div>
  </details>;
}
