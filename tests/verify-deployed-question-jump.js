// Run in a signed-in disposable desktop chat with two distinct, short titles.
// Both original questions must be loaded. Only the sidebar jump buttons are clicked.
(async () => {
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const chat = document.querySelector('#agent-panel > .conversation');
  const title = row => row.querySelector(':scope > strong')?.textContent.trim();
  try {
    check(!matchMedia('(max-width: 900px), (hover: none) and (pointer: coarse)').matches, 'Use the desktop layout.');
    check(chat && chat.scrollHeight > chat.clientHeight, 'Select a scrollable test chat.');
    const saved = [...document.querySelectorAll('section.native-message-questions[aria-label="Saved questions"] > ul > li')];
    const inline = [...chat.querySelectorAll('.native-message-questions > ol > li[id]')];
    for (const status of ['Needs your answer', 'Answer received']) {
      const rows = saved.filter(row => row.querySelector(':scope > .field-note')?.textContent.trim() === status);
      check(rows.length === 1 && title(rows[0]), 'Use one pending and one submitted saved question.');
      const row = rows[0];
      const targets = inline.filter(item => title(item) === title(row));
      check(targets.length === 1, 'Load both original questions with distinct titles.');
      const target = targets[0];
      const jump = [...row.querySelectorAll(':scope > .button-row > button[type="button"]')]
        .find(button => button.textContent.trim() === 'Go to question');
      // Move focus back to the link each time so stale focus cannot pass the repeat check.
      for (let attempt = 0; attempt < 2; attempt++) {
        check(jump?.isConnected && !jump.disabled && jump.textContent.trim() === 'Go to question', 'The jump button is unavailable.');
        jump.focus({ preventScroll: true });
        check(document.activeElement === jump, 'The jump button did not receive focus.');
        jump.click();
        await settle();
        check(target.isConnected && document.activeElement?.closest('li[id]') === target, 'Focus missed the exact inline question.');
        const badge = chat.querySelector('.conversation-status > .worker-status');
        check(badge, 'The conversation status is missing.');
        const bounds = chat.getBoundingClientRect();
        const prompt = target.querySelector(':scope > strong').getBoundingClientRect();
        check(prompt.height > 0 && prompt.top >= Math.max(bounds.top, badge.getBoundingClientRect().bottom) - 1
          && prompt.bottom <= Math.min(innerHeight, bounds.bottom) + 1, 'The prompt is clipped or covered by the status.');
        const style = getComputedStyle(target);
        check(target.matches(':focus-within') && parseFloat(style.outlineWidth) > 0 && !['none', 'hidden'].includes(style.outlineStyle)
          && style.outlineColor !== 'rgba(0, 0, 0, 0)', 'The focused question has no visible outline.');
      }
    }
    const result = { result: 'PASS', scope: 'Desktop saved question jumps and repeat focus', nativeInputSent: false };
    console.log(JSON.stringify(result));
    return result;
  } catch (error) {
    console.error(JSON.stringify({ result: 'FAIL', error: error.message, nativeInputSent: false }));
    throw error;
  }
})();
