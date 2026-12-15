import React from 'react';
import { MemoizedMarkdown as Markdown } from './markdown';
import type { InputReceipt } from './worker-status';

// getRandomValues also works on the supported plain-HTTP installation.
export function createInputId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function PendingInput({ receipt, messages }: { receipt?: InputReceipt; messages: { nativeMessageId?: string }[] }) {
  const input = receipt?.input;
  // Match identity, never text: identical consecutive messages are separate inputs.
  // This is temporary browser feedback, not a native transcript or delivery proof.
  if (!input || messages.some(message => message.nativeMessageId === input.messageId)) return null;
  const label = receipt.state === 'sending' ? 'Sending…' : receipt.state === 'unconfirmed' ? 'Input not confirmed' : 'Queued for Claude';
  return <article className="message user pending-input" aria-label="Submitted message">
    <div className="message-avatar">Y</div>
    <div className="message-body"><div className="message-author">You <span className="writing" role="status">{label}</span></div>
      {!!input.text && <Markdown value={input.text} preserveHtmlText />}
      {!!input.imageCount && <p className="field-note">{input.imageCount} attached {input.imageCount === 1 ? 'image' : 'images'}</p>}
    </div>
  </article>;
}
