// Paste into the console of an authorized, already loaded deployed test chat.
// This checks local DOM disclosure only. It sends no input or network request.
(async () => {
  const require = (condition, message) => {
    if (!condition) throw Object.assign(new Error(message), { checkMessage: message });
  };
  const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const initial = { left: window.scrollX, top: window.scrollY, focus: document.activeElement };
  const disclosures = [...document.querySelectorAll('details')].map(node => ({ node, open: node.open }));
  const panel = document.querySelector('#agent-panel');
  const chat = document.querySelector('#agent-panel > .conversation');
  const scroll = chat && { left: chat.scrollLeft, top: chat.scrollTop };
  const protectedSelector = '.message.user, .message.assistant, .question-card, .native-message-questions, input, textarea, select, button, form';
  const protectedNodes = panel ? [...panel.querySelectorAll(protectedSelector)] : [];
  let failure, checkedGroups = 0;
  try {
    require(panel && chat, 'Select an existing chat before checking background activity.');
    const groups = [...chat.querySelectorAll('details.activity-group[data-activity-origin="task-check"]')];
    checkedGroups = groups.length;
    require(groups.length > 0, 'This loaded chat has no background-check activity group to verify.');
    const group = groups.find(node => !node.open);
    require(group, 'A background-check group must be initially collapsed; reload the selected chat first.');
    const summary = group.querySelector(':scope > summary');
    require(summary && [...summary.querySelectorAll('span')].some(node => node.textContent.trim() === 'Background check activity'), 'The background-check summary label is missing or incorrect.');
    const action = group.querySelector('details.activity-message');
    const code = action?.querySelector('pre > code');
    require(action && code && code.textContent.trim(), 'The background-check group has no retained action details.');
    // Open only native HTML disclosures. Never click chat or approval controls.
    group.open = true; action.open = true;
    await settle();
    const box = code.getBoundingClientRect();
    const style = window.getComputedStyle(code);
    require(group.open && action.open && box.width > 0 && box.height > 0 && style.display !== 'none' && style.visibility !== 'hidden', 'Opening the background-check group did not render its real action details.');
    require(document.querySelector('#agent-panel > .conversation') === chat, 'The selected chat changed during verification.');
    const currentNodes = [...panel.querySelectorAll(protectedSelector)];
    require(currentNodes.length === protectedNodes.length && currentNodes.every((node, index) => node === protectedNodes[index]), 'Conversation messages, questions or controls changed during verification; no persistence claim can be made.');
  } catch (error) { failure = error; }
  finally {
    try {
      for (const { node, open } of disclosures) node.open = open;
      if (scroll) { chat.scrollLeft = scroll.left; chat.scrollTop = scroll.top; }
      if (initial.focus?.isConnected !== false) initial.focus?.focus?.({ preventScroll: true });
      window.scrollTo({ left: initial.left, top: initial.top, behavior: 'instant' });
      require(document.activeElement === initial.focus, 'The original focus could not be restored.');
    } catch (error) { failure ||= error; }
  }
  const scope = 'Selected deployed chat DOM: collapsed background activity, retained disclosure details and unchanged message/question/control node identities. Native behavior, card submission and backend provenance are not verified.';
  if (failure) {
    console.error(JSON.stringify({ result: 'FAIL', scope, error: failure.checkMessage || 'The DOM check could not complete.', nativeInputSent: false, networkRequestsMade: false }));
    throw failure;
  }
  const result = { result: 'PASS', scope, groups: checkedGroups, nativeInputSent: false, networkRequestsMade: false };
  console.log(JSON.stringify(result)); return result;
})();
