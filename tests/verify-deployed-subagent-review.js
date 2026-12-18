// Run in a signed-in disposable Codex chat after both named children finish.
// Keep the parent's "Reviewed `review_done` — <outcome>" update loaded.
(async () => {
  const check = (condition, message) => { if (!condition) throw Object.assign(new Error(message), { checkMessage: message }); };
  const selected = () => document.querySelector('.agent-tab[aria-selected="true"]')?.closest('[data-worker-tab]')?.dataset.workerTab;
  const scope = 'Subagent review status in the selected chat and its roster';
  try {
    const id = selected();
    check(id, 'Select the disposable worker chat.');
    const response = await fetch('/api/state', { credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000) });
    check(response.ok, 'The authenticated state read failed.');
    const parent = (await response.json()).agents.find(agent => agent.id === id);
    check(selected() === id && parent && parent.role !== 'coordinator' && (!parent.provider || parent.provider === 'codex'), 'Keep the Codex test chat selected.');
    check(parent.messages.some(item => item.type === 'assistant' && !item.subagent && item.state === 'completed'
      && /^Reviewed `review_done` — \S.*$/m.test(item.text)), 'Load the completed parent update with the explicit review line.');
    const rows = [...document.querySelectorAll('#agent-panel .subagent-roster > .goal-row')];
    const ids = new Set();
    for (const [name, status, label] of [['review_pending', 'awaiting', 'Completed — awaiting review'], ['review_done', 'reviewed', 'Reviewed']]) {
      const children = parent.workers.filter(child => child.name === name && Array.isArray(child.questions));
      check(children.length === 1 && children[0].id && children[0].status === 'completed' && children[0].reviewStatus === status, 'Expected one completed test child in each review state.');
      ids.add(children[0].id);
      const matches = rows.filter(row => row.querySelector(':scope > strong')?.textContent === name);
      const badge = matches[0]?.querySelector(':scope > .status.completed');
      check(matches.length === 1 && badge?.textContent.trim() === label, 'The roster does not match the test child review state.');
      if (status === 'reviewed') check(badge.getAttribute('aria-description')?.includes('parent agent reported'), 'The review source is missing.');
    }
    check(ids.size === 2, 'Use two distinct test children.');
    const result = { result: 'PASS', scope, nativeInputSent: false, browserWrites: false };
    console.log(JSON.stringify(result));
    return result;
  } catch (error) {
    const message = error.checkMessage || 'The read-only state and roster check failed.';
    console.error(JSON.stringify({ result: 'FAIL', scope, error: message, nativeInputSent: false, browserWrites: false }));
    throw new Error(message);
  }
})();
