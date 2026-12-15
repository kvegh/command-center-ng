// Run in the browser console of an authorized, idle deployed test chat with
// a closed tool group. Uses existing login; sends no message or native control.
(async () => {
  const require = (condition, message) => { if (!condition) throw new Error(message); };
  const waitFor = async check => {
    const deadline = performance.now() + 2000;
    while (!check()) {
      require(performance.now() < deadline, 'The deployed disclosure did not update within two seconds.');
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  };
  const group = document.querySelector('#agent-panel details.activity-group:not([open])');
  require(group, 'Select an idle test chat with an existing closed tool group.');
  const chat = document.querySelector('#agent-panel > .conversation');
  const position = { x: window.scrollX, y: window.scrollY, top: chat.scrollTop, left: chat.scrollLeft };
  let entry;
  try {
    require(!group.querySelector('.activity-entries'), 'Closed tool groups still render hidden entries.');
    group.open = true;
    await waitFor(() => group.querySelector('details.activity-message'));
    entry = group.querySelector('details.activity-message');
    require(!entry.open && !entry.querySelector('pre'), 'Closed actions still render output.');
    const id = entry.getAttribute('data-native-item-id');
    const response = await fetch('/api/state', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(10000) });
    require(response.ok, 'The existing authenticated state read failed.');
    const snapshot = await response.json();
    const selected = document.querySelector('.agent-tab[aria-selected="true"]')?.closest('[data-worker-tab]')?.getAttribute('data-worker-tab');
    const message = snapshot.agents?.find(worker => worker.id === selected)?.messages?.find(message => message.id === id);
    require(message?.type === 'activity', 'The selected native tool output could not be verified.');
    entry.open = true;
    await waitFor(() => entry.querySelector('pre code'));
    require(entry.querySelector('pre code').textContent === message.text, 'Opening the action did not restore its exact native output.');
    entry.open = false;
    await waitFor(() => !entry.querySelector('pre'));
    group.open = false;
    await waitFor(() => !group.querySelector('.activity-entries'));
    const result = { result: 'PASS', scope: 'Deployed lazy tool rendering and exact native output', nativeInputSent: false };
    console.log(JSON.stringify(result)); return result;
  } catch (error) {
    console.error(JSON.stringify({ result: 'FAIL', error: error.message, nativeInputSent: false }));
    throw error;
  } finally {
    if (entry?.isConnected) entry.open = false;
    if (group.isConnected) group.open = false;
    chat.scrollTop = position.top; chat.scrollLeft = position.left;
    window.scrollTo(position.x, position.y);
  }
})();
