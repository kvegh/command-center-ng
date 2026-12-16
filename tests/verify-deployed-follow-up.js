// Run in a signed-in test chat after a follow-up and a same-turn tool call.
// Open the relevant action group first. This only reads the DOM and app state.
(async () => {
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const selected = document.querySelector('.agent-tab[aria-selected="true"]')?.closest('[data-worker-tab]')?.getAttribute('data-worker-tab');
  const response = await fetch('/api/state', { cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(10000) });
  check(response.ok, 'The authenticated state read failed.');
  const worker = (await response.json()).agents.find(agent => agent.id === selected);
  check(worker?.provider === 'claude', 'Select a Claude test chat.');
  const records = worker.messages;
  const index = records.findLastIndex((row, i) => {
    const next = records[i + 1];
    return row.type === 'user' && row.inputState === 'received' && row.turnId && row.nativeMessageId
      && row.turnId !== row.nativeMessageId && next?.turnId === row.turnId && next.type === 'activity'
      && next.nativeTool && !next.nativeQuestionTranscript && !next.subagent;
  });
  check(index >= 0, 'Use a chat with a received follow-up immediately followed by a tool in the same live turn.');
  const nodes = [...document.querySelectorAll('#agent-panel .conversation [data-native-item-id]')];
  function position(record) {
    const matches = nodes.filter(node => node.dataset.nativeItemId === record.id && node.dataset.nativeTurnId === record.turnId);
    check(matches.length === 1, 'Expected one matching row. Expand the action group and check the selected chat.');
    return nodes.indexOf(matches[0]);
  }
  const input = position(records[index]);
  check(position(records[index + 1]) < input, 'The tool appeared below the follow-up.');
  check(nodes[input].querySelector('.message-author')?.textContent.includes('Sent during this turn'), 'The follow-up label is missing.');
  const result = { result: 'PASS', scope: 'Claude follow-up placement', nativeInputSent: false };
  console.log(JSON.stringify(result));
  return result;
})();
