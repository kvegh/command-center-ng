// Review evidence belongs to a single live child result. Symbols keep message
// bindings and native paths out of the public roster and saved workspace.
export const childTaskName = Symbol('native child task name');
const reviewMessage = Symbol('parent review message');
const reviewedResult = Symbol('reviewed result');

export function reviewStatus(child) {
  const turn = child.finishedTurn;
  if (!turn?.id || turn.status !== 'completed' || child.turnId) return undefined;
  const review = child[reviewedResult];
  return review?.parentId === child.thread.parentThreadId && review?.turnId === turn.id ? 'reviewed' : 'awaiting';
}

// Only a standalone line in a normal update counts. Ignore Markdown quotes
// and fenced code blocks. Never use a tool result or a user message as a receipt.
function reviewedNames(text) {
  const names = new Set();
  if (typeof text !== 'string' || !text.includes('Reviewed ')) return names;
  let fence;
  for (const line of text.split(/\r?\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (marker?.startsWith(fence) && line.trim() === marker) fence = undefined;
    } else if (marker) fence = marker;
    else {
      const match = /^Reviewed `([a-z0-9_]+)` — \S/.exec(line);
      if (match) names.add(match[1]);
    }
  }
  return names;
}

function completedChildren(parent) {
  const children = new Map();
  for (const worker of parent.workers) {
    const child = worker.requestContext;
    const name = worker[childTaskName];
    if (!name || !child) continue;
    const eligible = child.thread.parentThreadId === parent.id && !child.lineageNeedsRefresh
      && child.thread.status?.type === 'idle' && reviewStatus(child) === 'awaiting';
    // Even an inactive namesake makes a short task name ambiguous.
    children.set(name, eligible && !children.has(name) ? child : null);
  }
  return children;
}

export function observeParentMessage(parent, item, turnId, completed) {
  if (!turnId || parent.turnId !== turnId || !item.id || !parent.workers?.length) return;
  if (!completed) {
    // Bind before streaming starts. A replacement child run cannot inherit
    // an acknowledgement intended for a previous result.
    const turns = new Map();
    for (const [name, child] of completedChildren(parent)) {
      if (child) turns.set(name, child.finishedTurn);
    }
    parent[reviewMessage] = { turnId, itemId: item.id, turns };
    return;
  }
  const message = parent[reviewMessage];
  if (message?.turnId !== turnId || message.itemId !== item.id) return;
  delete parent[reviewMessage];
  const names = reviewedNames(item.text);
  if (!names.size) return;
  const children = completedChildren(parent);
  for (const name of names) {
    const child = children.get(name);
    if (child && child.finishedTurn === message.turns.get(name)) {
      child[reviewedResult] = { parentId: parent.id, turnId: child.finishedTurn.id };
    }
  }
}
