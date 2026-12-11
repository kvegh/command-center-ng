// Run this file in the browser console of an authorized deployed test instance.
// Exercise actual controls without sending input or changing native sessions.
(async () => {
  const require = (condition, message) => { if (!condition) throw new Error(message); };
  const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const initial = { left: window.scrollX, top: window.scrollY, focus: document.activeElement };
  let overflowProbe;
  const viewport = () => {
    const v = window.visualViewport;
    return v && [v.offsetLeft, v.offsetTop, v.width, v.height].every(Number.isFinite) && v.width > 0 && v.height > 0
      ? { left: v.offsetLeft, top: v.offsetTop, right: v.offsetLeft + v.width, bottom: v.offsetTop + v.height, height: v.height }
      : { left: 0, top: 0, right: document.documentElement.clientWidth || window.innerWidth, bottom: window.innerHeight, height: window.innerHeight };
  };
  const button = direction => {
    const node = document.querySelector(`.mobile-chat-jump-${direction}`);
    require(node && !node.disabled, `Jump to ${direction} is missing or disabled.`);
    const box = node.getBoundingClientRect(), view = viewport();
    require(box.width > 0 && box.height > 0 && box.left >= view.left - 2 && box.right <= view.right + 2
      && box.top >= view.top - 2 && box.bottom <= view.bottom + 2, `Jump to ${direction} is outside the visible viewport.`);
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    require(hit === node || node.contains(hit), `Jump to ${direction} is covered by another element.`);
    return node;
  };
  try {
    require(window.matchMedia('(max-width: 900px), (hover: none) and (pointer: coarse)').matches, 'Use a mobile layout.');
    const chat = document.querySelector('#agent-panel > .conversation');
    require(chat && chat.getBoundingClientRect().height > viewport().height * 3, 'Select an existing long test chat.');
    const middle = chat.getBoundingClientRect().top + window.scrollY + chat.getBoundingClientRect().height / 2 - viewport().height / 2;
    window.scrollTo({ left: initial.left, top: middle, behavior: 'instant' });
    await settle();
    button('top'); button('bottom');
    // Reproduce a document wider than the phone without changing chat content.
    overflowProbe = document.createElement('div');
    overflowProbe.setAttribute('aria-hidden', 'true');
    Object.assign(overflowProbe.style, { position: 'absolute', left: '0', top: '0',
      width: `${Math.max(2400, document.documentElement.clientWidth * 4)}px`, height: '1px', pointerEvents: 'none' });
    document.body.appendChild(overflowProbe);
    window.scrollTo({ left: 0, top: middle, behavior: 'instant' });
    await settle(); button('top'); button('bottom');
    window.scrollTo({ left: 120, top: middle, behavior: 'instant' });
    await settle(); button('top'); button('bottom');
    button('top').click(); await settle();
    require(window.scrollY <= 2, 'Jump to top did not reach the page beginning.');
    button('bottom').click(); await settle();
    const composer = document.querySelector('#agent-panel > .composer');
    require(composer, 'The selected chat has no composer.');
    const end = composer.getBoundingClientRect().bottom, view = viewport();
    require(end <= view.bottom + 2 && end >= view.top, 'Jump to bottom did not reveal the composer end.');
    button('top');
    require(document.activeElement === initial.focus, 'Navigation changed focus.');
    console.log(JSON.stringify({ result: 'PASS', scope: 'deployed mobile jump controls with wide content and horizontal panning', nativeInputSent: false }));
  } catch (error) {
    console.error(JSON.stringify({ result: 'FAIL', error: error.message, nativeInputSent: false }));
    throw error;
  } finally {
    overflowProbe?.remove();
    window.scrollTo({ left: initial.left, top: initial.top, behavior: 'instant' });
  }
})();
