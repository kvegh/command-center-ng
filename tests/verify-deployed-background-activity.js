// Paste into the console of an authorized, already loaded deployed test chat.
// Replace the final argument with one existing completed native status-check turn.
// This reads state and DOM only; it sends no input and changes no browser state.
(async turnId => {
  const require = (condition, message) => {
    if (!condition) throw Object.assign(new Error(message), { checkMessage: message });
  };
  const initial = { left: window.scrollX, top: window.scrollY, focus: document.activeElement };
  const selectedWorker = () => document.querySelector('.agent-tab[aria-selected="true"]')?.closest('[data-worker-tab]')?.getAttribute('data-worker-tab');
  const panel = document.querySelector('#agent-panel');
  const chat = document.querySelector('#agent-panel > .conversation');
  const protectedSelector = '.message.user, .message.assistant, .native-message-questions, input, textarea, select, button, form';
  const protectedNodes = panel ? [...panel.querySelectorAll(protectedSelector)] : [];
  const disclosures = [...document.querySelectorAll('details')].map(node => ({ node, open: node.open }));
  const scroll = chat && { left: chat.scrollLeft, top: chat.scrollTop };
  let requests = 0;
  const state = async () => {
    requests++;
    const response = await fetch('/api/state', { method: 'GET', credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000) });
    require(response.status === 200, 'The authenticated state read failed; use the existing protected browser login.');
    return response.json();
  };
  const scope = 'Selected deployed chat DOM/API: one existing completed status-only turn has no chat row or background bucket, its raw records remain intact, and ordinary messages/controls are retained. Native execution and card submission are not verified.';
  try {
    require(window.location.protocol === 'https:', 'Use the protected HTTPS deployment.');
    require(typeof turnId === 'string' && turnId !== 'REPLACE_WITH_EXISTING_COMPLETED_CHECK_TURN_ID' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/.test(turnId), 'Set the final argument to one existing harmless completed native status-check turn ID.');
    const workerId = selectedWorker();
    require(workerId && panel && chat, 'Select an existing Codex worker chat before running this check.');
    const before = await state();
    const worker = before.agents?.find(row => row.id === workerId);
    require(worker && worker.role !== 'coordinator' && (!worker.provider || worker.provider === 'codex'), 'The selected test chat must be a Codex worker.');
    const records = (worker.messages || []).filter(message => message.turnId === turnId);
    const actions = records.filter(message => message.type === 'activity');
    require(records.length && records[0].type === 'user' && records[0].internalTaskPing === true, 'The selected test turn has no loaded marked task-check input.');
    require(actions.length && records.every(message => message.nativeTurnStatus === 'completed'), 'The selected test turn lacks verified successful native completion.');
    require(records.every(message => message.type === 'user' ? message.internalTaskPing === true : message.type === 'activity'), 'The selected test turn has ordinary input or assistant output; choose a status-only test turn.');
    require(records.every(message => message.subagent === undefined && message.nativeQuestions === undefined && message.nativeQuestionReplies === undefined && message.nativeQuestionTranscript === undefined
      && !message.nativeQuestionsTruncated && !message.nativeQuestionRepliesTruncated && !message.images?.length), 'The selected test turn contains useful context or question evidence.');
    require(actions.every(message => message.nativeToolOutcome === 'succeeded' && ['commandExecution', 'mcpToolCall', 'dynamicToolCall'].includes(message.nativeType) && ['completed', 'succeeded', 'success'].includes(message.state?.replace(/[ _-]/g, '').toLowerCase())), 'The selected test turn has work, error or question evidence; it is not a suitable quiet-check fixture.');
    const quietDom = () => {
      const rendered = [...chat.querySelectorAll('[data-native-item-id][data-native-turn-id]')];
      require(!rendered.some(node => records.some(message => node.getAttribute('data-native-item-id') === message.id && node.getAttribute('data-native-turn-id') === turnId)), 'A status-check record still appears in the chat.');
      require(!chat.querySelector('details.activity-group[data-activity-origin="task-check"]'), 'The superseded background-check bucket is still present.');
    };
    quietDom();
    const visible = [...chat.querySelectorAll('.message.user, .message.assistant')].find(node => {
      const message = (worker.messages || []).find(row => row.id === node.getAttribute('data-native-item-id') && row.turnId === node.getAttribute('data-native-turn-id'));
      const box = node.getBoundingClientRect();
      return message && (message.type === 'assistant' || message.type === 'user' && !message.internalTaskPing && !message.internalReport && !message.internalReportControl && !message.internalCoordinatorEvent) && box.width > 0 && box.height > 0;
    });
    require(visible, 'The selected chat has no rendered ordinary human or assistant message to verify.');
    const after = await state();
    const current = after.agents?.find(row => row.id === workerId);
    require(selectedWorker() === workerId && document.querySelector('#agent-panel') === panel && document.querySelector('#agent-panel > .conversation') === chat, 'The selected worker changed during verification.');
    require(current && JSON.stringify(current.messages || []) === JSON.stringify(worker.messages || []), 'The loaded native message records changed during verification; no persistence claim can be made.');
    quietDom();
    const visibleBox = visible.getBoundingClientRect();
    require(visibleBox.width > 0 && visibleBox.height > 0, 'The ordinary message became hidden during verification.');
    const currentNodes = [...panel.querySelectorAll(protectedSelector)];
    require(currentNodes.length === protectedNodes.length && currentNodes.every((node, index) => node === protectedNodes[index]), 'Conversation messages, questions or controls changed during verification.');
    require(disclosures.every(({ node, open }) => node.open === open) && window.scrollX === initial.left && window.scrollY === initial.top && chat.scrollLeft === scroll.left && chat.scrollTop === scroll.top && document.activeElement === initial.focus, 'Browser disclosure, scroll or focus state changed during verification.');
    const result = { result: 'PASS', scope, retainedActions: actions.length, nativeInputSent: false, stateReads: requests, browserWrites: false };
    console.log(JSON.stringify(result)); return result;
  } catch (error) {
    console.error(JSON.stringify({ result: 'FAIL', scope, error: error.checkMessage || 'The read-only DOM/state check could not complete.', nativeInputSent: false, stateReads: requests, browserWrites: false }));
    throw error;
  }
})('REPLACE_WITH_EXISTING_COMPLETED_CHECK_TURN_ID');
