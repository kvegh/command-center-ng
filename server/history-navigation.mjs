import { displayedMessages } from './message-visibility.mjs';

// A measured silent-control gap needed 43 fast native pages. Let one explicit
// click cross it while keeping a finite read bound and unchanged normal paging.
export const MAX_HISTORY_PAGES = 50;
const identity = message => JSON.stringify([message.turnId ?? null, message.id]);
const failure = (message, status = 400) => Object.assign(new Error(message), { status });

// Silent control turns can fill entire native pages. Only an explicit history
// click walks past them; keep the work finite and retain every fetched record.
export async function loadEarlierHistory(workspace, id, cursor, showSubagentMessages = true) {
  if (typeof cursor !== 'string' || !cursor) throw failure('Choose the current earlier-history cursor.');
  if (typeof showSubagentMessages !== 'boolean') throw failure('Choose whether subagent messages are shown.');
  const agent = workspace.agent(id);
  if (cursor !== agent.olderCursor) throw failure('Earlier history changed. Use the current Load earlier messages control.', 409);
  const before = new Set(agent.messages.map(identity));
  let nextCursor = cursor; const seenCursors = new Set();
  for (let pagesRead = 1; pagesRead <= MAX_HISTORY_PAGES; pagesRead++) {
    seenCursors.add(nextCursor);
    await workspace.history(id, nextCursor);
    if (workspace.agent(id) !== agent) throw failure('The chat changed while earlier history was loading.', 409);
    // A concurrent live reply is newer than the existing anchor, not an older-page result.
    const anchor = agent.messages.findIndex(message => before.has(identity(message)));
    const older = anchor < 0 ? agent.messages : agent.messages.slice(0, anchor);
    // Visibility needs the full loaded turn: a row beyond this older-page slice
    // can contain human input, a failure or useful output that keeps it ordinary.
    const displayed = new Set(displayedMessages(agent.messages, showSubagentMessages));
    const added = older.filter(message => !before.has(identity(message)) && displayed.has(message));
    const addedConversationMessages = added.filter(message => message.type !== 'activity' || message.nativeQuestionTranscript?.result !== undefined).length;
    const hasMore = !!agent.olderCursor;
    if (hasMore && seenCursors.has(agent.olderCursor)) throw failure('Earlier history did not advance. Refresh the chat before trying again.', 409);
    if (addedConversationMessages || !hasMore) return { pagesRead, addedMessages: added.length, addedConversationMessages, hasMore, limitReached: false };
    nextCursor = agent.olderCursor;
    if (pagesRead === MAX_HISTORY_PAGES) return { pagesRead, addedMessages: added.length, addedConversationMessages, hasMore, limitReached: true };
  }
}
