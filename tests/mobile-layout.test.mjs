import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import postcss from 'postcss';
import ts from 'typescript';
import React from 'react';

const sheet = postcss.parse(await readFile(new URL('../src/style.css', import.meta.url), 'utf8'));
const main = ts.createSourceFile('main.tsx', await readFile(new URL('../src/main.tsx', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function findNodes(predicate) {
  const found = [];
  const visit = node => { if (predicate(node)) found.push(node); ts.forEachChild(node, visit); };
  visit(main); return found;
}
const compactQuery = findNodes(node => ts.isVariableDeclaration(node) && node.name.getText(main) === 'compactLayoutQuery')[0]?.initializer?.text;
const desktopQuery = '(min-width: 901px)';

// Only resolve the exact selectors and explicit media blocks under test, in
// source order. This is a bounded cascade check, not browser layout emulation.
function declarations(selector, media = []) {
  const result = {};
  const collect = rule => {
    if (rule.type === 'rule' && rule.selectors.includes(selector)) {
      for (const declaration of rule.nodes.filter(node => node.type === 'decl')) result[declaration.prop] = declaration.value;
    }
  };
  for (const node of sheet.nodes) {
    if (node.type === 'atrule' && node.name === 'media' && media.includes(node.params)) node.nodes.forEach(collect);
    else collect(node);
  }
  return result;
}
function properties(selector, names, media) {
  const values = declarations(selector, media);
  return Object.fromEntries(names.map(name => [name, values[name]]));
}

// Expand only the vertical overscroll declarations on the explicit nested
// scrollers below, in source order. This checks CSS, not physical gestures.
function verticalOverscroll(selectors, media = []) {
  let value = 'auto';
  const collect = rule => {
    if (rule.type !== 'rule' || !rule.selectors.some(selector => selectors.includes(selector))) return;
    for (const declaration of rule.nodes.filter(node => node.type === 'decl')) {
      if (declaration.prop === 'overscroll-behavior') value = declaration.value.trim().split(/\s+/).at(-1);
      if (declaration.prop === 'overscroll-behavior-y') value = declaration.value;
    }
  };
  for (const node of sheet.nodes) {
    if (node.type === 'atrule' && node.name === 'media' && media.includes(node.params)) node.nodes.forEach(collect);
    else collect(node);
  }
  return value;
}

test('Tasks allows vertical boundary scrolling through its nested regions while the desktop sidebar contains it', () => {
  const list = ['.task-summary > .task-scroll', '.overview-section[data-section="tasks"] .overview-section-body.sized .task-scroll'];
  const taskBody = ['.overview-section-body.sized', '.overview-section[data-section="tasks"] > .overview-section-body.sized'];
  assert.equal(verticalOverscroll(list, [desktopQuery]), 'auto', 'short lists and list edges must not trap native sidebar scrolling');
  assert.equal(verticalOverscroll(taskBody, [desktopQuery]), 'auto', 'saved Tasks section height must not add another barrier');
  assert.equal(verticalOverscroll(['.overview-scroll-sections'], [desktopQuery]), 'contain', 'desktop scrolling remains inside its overview');
  assert.equal(verticalOverscroll(['.overview-section-body.sized'], [desktopQuery]), 'contain', 'other resized sections keep their own behavior');
  assert.equal(verticalOverscroll(['.conversation'], [desktopQuery]), 'contain', 'desktop chat keeps its independent scrolling');
  for (const media of [[compactQuery], [desktopQuery, compactQuery]]) {
    assert.equal(verticalOverscroll(list, media), 'auto', 'mobile task boundaries may hand off to the overview scroller');
  }
});

test('mobile CSS and composer share the width/coarse-pointer query and responsive state', async () => {
  assert.equal(compactQuery, '(max-width: 900px), (hover: none) and (pointer: coarse)');
  const entry = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(entry, /interactive-widget=resizes-content/, 'supporting browsers resize the layout viewport for the keyboard');
  assert.doesNotMatch(entry, /user-scalable=no|maximum-scale=1(?:[,"\s])/, 'native pinch zoom remains available');
  assert.equal(sheet.nodes.filter(node => node.type === 'atrule' && node.name === 'media' && node.params === compactQuery).length, 1);
  for (const name of ['ResizableComposer', 'ChatDraft', 'WorkerSettings', 'CoordinatorContext']) {
    const elements = findNodes(node => (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(main) === name);
    assert.equal(elements.length, 1, `${name} has one responsive entry point`);
    const compact = elements[0].attributes.properties.find(attribute => ts.isJsxAttribute(attribute) && attribute.name.text === 'compact');
    assert.equal(compact?.initializer?.expression?.getText(main), 'compactLayout', `${name} uses the shared responsive state`);
  }
  const matchingQueries = findNodes(node => ts.isCallExpression(node) && node.expression.getText(main) === 'window.matchMedia'
    && node.arguments[0]?.getText(main) === 'compactLayoutQuery');
  assert.equal(matchingQueries.length, 2, 'initial state and responsive updates use the same query');
});

test('persistent mobile sections replace the floating document-jump layer', () => {
  const jumps = [];
  sheet.walkRules(rule => { if (rule.selector.includes('.mobile-chat-jump')) jumps.push(rule.selector); });
  assert.deepEqual(jumps, [], 'obsolete fixed controls must not cover the persistent overview or input');
  assert.ok(declarations('button:focus-visible').outline, 'native keyboard focus remains visible');
});

test('compact layout bounds three native swipe regions and keeps one scrollable tab row', () => {
  const attribute = (element, name) => element.attributes.properties.find(value => ts.isJsxAttribute(value) && value.name.text === name)?.initializer;
  const panel = findNodes(node => ts.isJsxElement(node) && attribute(node.openingElement, 'id')?.text === 'agent-panel')[0];
  const historyIndex = panel.children.findIndex(node => ts.isJsxElement(node) && attribute(node.openingElement, 'className')?.text === 'conversation');
  const overviewIndex = panel.children.findIndex(node => ts.isJsxExpression(node) && ts.isConditionalExpression(node.expression)
    && node.expression.whenTrue.getText(main).startsWith('<CoordinatorContext')
    && ts.isJsxElement(node.expression.whenFalse) && attribute(node.expression.whenFalse.openingElement, 'id')?.text === 'overview-panel');
  assert.ok(overviewIndex >= 0 && historyIndex > overviewIndex, 'worker and coordinator overview branches precede bounded history');
  for (const media of [[compactQuery], [desktopQuery, compactQuery]]) {
    assert.deepEqual(properties('.app-shell', ['height', 'min-height', 'overflow'], media), { height: '100dvh', 'min-height': '0', overflow: 'hidden' });
    assert.deepEqual(properties('.workspace', ['flex', 'min-height'], media), { flex: '1', 'min-height': '0' });
    assert.deepEqual(properties('.topbar', ['min-height', 'max-height', 'overflow-y'], media), { 'min-height': '0', 'max-height': '30%', 'overflow-y': 'auto' }, 'wrapped navigation leaves room for work on short keyboard-sized windows');
    assert.deepEqual(properties('.workspace-frame', ['flex', 'min-height', 'overflow'], media), { flex: '1', 'min-height': '0', overflow: 'hidden' });
    assert.deepEqual(properties('.workspace-frame .agent-panel', ['display', 'grid-template-columns', 'height', 'min-height', 'max-height'], media), { display: 'grid', 'grid-template-columns': 'minmax(0, 1fr)', height: '100%', 'min-height': '0', 'max-height': 'none' });
    assert.deepEqual(properties('.context', ['width', 'min-height', 'max-height', 'overflow', 'grid-column', 'grid-row'], media), { width: '100%', 'min-height': '0', 'max-height': 'none', overflow: 'auto', 'grid-column': '1', 'grid-row': '1' });
    assert.equal(verticalOverscroll(['.context'], media), 'contain', 'overview swipes stay in their own section');
    assert.equal(declarations('.task-summary', media)['flex-direction'], 'column', 'task header, list and notification controls stack without competing for mobile width');
    assert.deepEqual(properties('.topbar > .tabs-row .tabs', ['display', 'width', 'flex-wrap', 'overflow'], media), { display: 'flex', width: 'auto', 'flex-wrap': 'nowrap', overflow: 'auto hidden' });
    assert.equal(declarations('.topbar > .tabs-row', media).display, 'flex', 'Coordinator remains beside the same scrolling row');
    assert.equal(declarations('.coordinator-tab-group', media)['margin-left'], '4px', 'compact navigation retains a smaller visual gap before Coordinator');
    assert.equal(declarations('.coordinator-tab-group', media)['padding-left'], '6px', 'the independent Coordinator separator does not consume desktop spacing on phones');
    assert.equal(declarations('.topbar .tabs .tab-wrap', media).flex, '0 0 170px', 'touch tabs keep a stable width instead of shrinking or wrapping');
    assert.match(declarations('.tab-wrap[data-worker-tab] > .agent-tab', media)['touch-action'], /pan-x/, 'finger swipes can scroll the tabs horizontally');
    for (const selector of ['.overview-section[data-section="recap"]', '.sidebar-divider', '.overview-section-divider', '.composer-divider']) {
      assert.equal(declarations(selector, media).display, 'none', `${selector} stays hidden on narrow and wide coarse-pointer devices`);
    }
  }
});

test('mobile history scrolls independently while a focused composer gets more of the bounded pane', () => {
  for (const media of [[compactQuery], [desktopQuery, compactQuery]]) {
    assert.deepEqual(properties('.conversation', ['min-height', 'max-height', 'overflow', 'grid-column', 'grid-row'], media), {
      'min-height': '0', 'max-height': 'none', overflow: 'auto', 'grid-column': '1', 'grid-row': '2',
    });
    assert.deepEqual(properties('.composer', ['min-height', 'max-height', 'overflow', 'grid-column', 'grid-row'], media), {
      'min-height': '0', 'max-height': 'none', overflow: 'auto', 'grid-column': '1', 'grid-row': '3',
    });
    const rows = declarations('.workspace-frame .agent-panel', media)['grid-template-rows'];
    const focused = declarations('.workspace-frame .agent-panel:has(.composer textarea:focus)', media)['grid-template-rows'];
    const tracks = value => {
      const match = value.match(/^minmax\(0, (\d+)%\) minmax\(0, 1fr\) minmax\(0, (\d+)%\)$/);
      assert.ok(match, 'row floors must remain zero rather than forcing short panes to overflow');
      return match.slice(1).map(Number);
    };
    const normal = tracks(rows), typing = tracks(focused);
    assert.ok(normal[0] > 0 && normal[0] <= 25 && normal[1] > 0 && normal[1] <= 30, 'small persistent sections leave most space to chat');
    assert.ok(typing[0] > 0 && typing[1] >= 50 && typing[1] <= 55, 'typing gets more input space without removing overview');
    // Verify only CSS track budgets, not physical viewport or keyboard geometry.
    for (const available of [80, 160, 320, 640]) for (const [upper, lower] of [normal, typing]) {
      const history = available * (100 - upper - lower) / 100;
      assert.ok(history > 0 && available * upper / 100 > 0 && available * lower / 100 > 0);
      assert.equal(available * upper / 100 + history + available * lower / 100, available);
    }
    assert.equal(verticalOverscroll(['.conversation'], media), 'contain');
    assert.equal(verticalOverscroll(['.composer'], media), 'contain');
  }
  assert.equal(declarations('.conversation', [desktopQuery]).overflow, 'auto', 'desktop keeps its independent history scroller');
  assert.equal(declarations('.workspace-frame .agent-panel:has(.composer textarea:focus)', [desktopQuery])['grid-template-rows'], undefined, 'desktop rows never change on draft focus');
  const input = declarations('.composer textarea', [compactQuery]);
  assert.ok(Math.abs(parseFloat(input['max-height']) / Number(input['line-height']) - 6) < 1e-9);
  assert.ok(Math.abs(parseFloat(input['min-height']) / Number(input['line-height']) - 1) < 1e-9);
  assert.equal(input.height, input['max-height']);
  assert.equal(input.flex, '1 1 auto');
  assert.equal(input['overflow-y'], 'auto');
  assert.equal(input.resize, 'none');
  assert.equal(declarations('.composer-box', [compactQuery]).display, 'flex');
  assert.equal(declarations('.composer-controls', [compactQuery])['flex-shrink'], '0', 'short input panes keep actions reachable by native overflow');
});

test('crowded mobile actions keep Send on the first row without changing native submission order', () => {
  const classes = node => node.attributes?.properties.find(attribute => ts.isJsxAttribute(attribute)
    && attribute.name.text === 'className')?.initializer?.text;
  const submit = findNodes(node => ts.isJsxElement(node) && classes(node.openingElement) === 'send-button')[0];
  const group = submit.parent;
  assert.equal(group.openingElement.tagName.getText(main), 'div');
  const source = ts.transpileModule(`return (${group.getText(main)});`, {
    fileName: 'composer-actions.tsx', compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const base = { React, ImageAttachmentPicker: () => null, Icon: () => null, draftLocked: false,
    pasteImages() {}, activeConnected: true, state: { agents: [] }, limits: { maxWorkers: 16 },
    busy: null, activeNative: {}, canInterrupt: () => true };
  for (const [role, canBranch, status, expectedAuxiliary] of [
    ['worker', true, 'running', 3], ['worker', true, 'idle', 2],
    ['worker', false, 'attention', 2], ['coordinator', true, 'idle', 1],
  ]) {
    for (const readyToSend of [false, true]) {
      const environment = { ...base, active: { id: 'test-worker', name: 'Test worker', role, canBranch, messages: [{}] },
        activeOwnStatus: status, readyToSend };
      const element = new Function(...Object.keys(environment), source)(...Object.values(environment));
      const controls = React.Children.toArray(element.props.children);
      const send = controls.at(-1);
      assert.equal(controls.length - 1, expectedAuxiliary);
      assert.equal(send.type, 'button'); assert.equal(send.props.type, 'submit');
      assert.equal(send.props['aria-label'], 'Send message');
      assert.equal(send.props.disabled, !readyToSend, 'layout never bypasses the existing send gate');
      for (const media of [[compactQuery], [desktopQuery, compactQuery]]) {
        const actions = declarations('.composer-controls > div', media);
        const primary = declarations('.composer-controls .send-button', media);
        const auxiliary = declarations('.composer-controls > div > .button', media);
        assert.equal(actions.display, 'grid'); assert.equal(actions.width, '100%');
        const tracks = actions['grid-template-columns'].match(/^repeat\((\d+), minmax\((\d+)px, 1fr\)\) (\d+)px$/);
        assert.ok(tracks, 'auxiliary tracks and a reserved primary-action track must be bounded');
        const [, slots, minimum, reserved] = tracks.map(Number);
        assert.ok(expectedAuxiliary <= slots, 'every rendered auxiliary action fits the first grid row');
        assert.equal(Number(primary['grid-column']), slots + 1); assert.equal(primary['grid-row'], '1');
        assert.ok(Number(reserved) >= 44); assert.ok(parseFloat(primary.height) >= 44);
        const gap = parseFloat(actions.gap);
        // Check the actual track budget at narrow action widths. This is a CSS
        // constraint check, not physical browser/Android keyboard emulation.
        for (const available of [200, 240, 280, 360]) {
          const flexibleWidth = (available - reserved - slots * gap) / slots;
          assert.ok(flexibleWidth >= minimum, `${available}px keeps all action cells on one row`);
        }
        assert.equal(auxiliary['white-space'], 'normal'); assert.equal(auxiliary['flex-wrap'], 'wrap');
        assert.equal(auxiliary['overflow-wrap'], 'anywhere', 'long action labels cannot spill into the reserved Send cell');
        assert.equal(auxiliary['min-width'], '0'); assert.ok(parseFloat(auxiliary['min-height']) >= 44);
        assert.equal(declarations('.composer', media).overflow, 'auto', 'short keyboard panes can swipe through input and controls');
        assert.equal(declarations('.composer', media)['max-height'], 'none');
      }
    }
  }
  assert.equal(declarations('.composer-controls > div', [desktopQuery]).display, 'flex', 'desktop action layout is retained');
  assert.equal(declarations('.send-button', [desktopQuery]).width, '34px');
});

test('wide coarse phones override saved section sizes while desktop sizing remains available', () => {
  const tasks = '.overview-section[data-section="tasks"] .overview-section-body.sized .task-scroll';
  const section = '.overview-section-body.sized';
  assert.equal(declarations(section, [desktopQuery]).height, 'var(--section-height)');
  assert.equal(declarations(tasks, [desktopQuery])['max-height'], 'none');
  assert.equal(declarations('.workspace-frame .agent-panel', [desktopQuery]).display, 'grid');
  assert.equal(declarations('.app-shell', [desktopQuery]).height, '100dvh');
  assert.equal(declarations('.composer.sized textarea', [desktopQuery]).flex, '1');
  for (const media of [[compactQuery], [desktopQuery, compactQuery]]) {
    assert.deepEqual(properties(section, ['height', 'overflow'], media), { height: 'auto', overflow: 'visible' });
    assert.deepEqual(properties(tasks, ['max-height', 'flex'], media), { 'max-height': 'var(--task-viewport-height)', flex: 'none' });
    assert.deepEqual(properties('.context', ['display', 'height'], media), { display: 'block', height: 'auto' });
    assert.deepEqual(properties('.overview-sections', ['flex', 'overflow'], media), { flex: 'none', overflow: 'visible' });
    assert.equal(declarations('.overview-scroll-sections', media).display, 'contents', 'the desktop scrolling group does not add a separate mobile scroll region');
    assert.deepEqual(properties('.overview-section-bottom', ['display', 'flex', 'max-height', 'overflow'], media), { display: 'block', flex: 'none', 'max-height': 'none', overflow: 'visible' });
    assert.deepEqual(properties('.overview-section-bottom > .overview-section-body', ['flex', 'overflow'], media), { flex: 'none', overflow: 'visible' });
  }
  assert.equal(declarations('.task-summary > .task-scroll')['overflow-y'], 'auto', 'the existing measured three-task viewport keeps its own scrolling');
});

test('desktop bounds both overview scroll regions and pins settings without losing coordinator content', () => {
  assert.deepEqual(properties('.context', ['display', 'height', 'min-height', 'overflow'], [desktopQuery]), {
    display: 'flex', height: '100%', 'min-height': '0', overflow: 'hidden',
  });
  assert.deepEqual(properties('.overview-sections', ['flex', 'min-height', 'overflow'], [desktopQuery]), {
    flex: '1 1 0', 'min-height': '0', overflow: 'hidden',
  });
  assert.deepEqual(properties('.overview-scroll-sections', ['display', 'flex', 'min-height', 'overflow-y'], [desktopQuery]), {
    display: 'flex', flex: '1 1 0', 'min-height': '0', 'overflow-y': 'auto',
  });
  assert.equal(declarations('.overview-scroll-sections > .overview-section', [desktopQuery]).flex, '0 0 auto', 'oversized saved content scrolls instead of shrinking or removing sections');
  assert.deepEqual(properties('.overview-section-bottom', ['flex', 'min-height', 'max-height', 'overflow'], [desktopQuery]), {
    flex: '0 1 auto', 'min-height': '0', 'max-height': '55%', overflow: 'hidden',
  });
  assert.deepEqual(properties('.overview-section-bottom > .overview-section-body', ['flex', 'min-height', 'overflow-y'], [desktopQuery]), {
    flex: '1 1 auto', 'min-height': '0', 'overflow-y': 'auto',
  });
  const calls = findNodes(node => (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(main) === 'OverviewSections');
  assert.equal(calls.length, 2, 'worker and coordinator each retain one overview');
  const footer = node => node.attributes.properties.find(attribute => ts.isJsxAttribute(attribute) && attribute.name.text === 'bottomSection')?.initializer?.text;
  const worker = calls.find(node => footer(node) === 'settings');
  assert.ok(worker, 'worker settings are assigned to the bounded bottom section');
  assert.equal(calls.filter(node => footer(node) === undefined).length, 1, 'coordinator remains wholly inside its scrolling group');
});

test('mobile overview reduces spacing while desktop retains its existing layout', () => {
  assert.equal(declarations('.context', [desktopQuery]).padding, '22px 18px');
  assert.equal(declarations('.goal-row', [desktopQuery]).display, 'grid');
  assert.equal(declarations('.task-summary > .task-heading', [desktopQuery])['flex-direction'], 'column');
  assert.equal(declarations('.coordinator-worker', [desktopQuery]).padding, '12px 0');
  assert.equal(declarations('.worker-settings-summary', [desktopQuery]).display, 'none');
  for (const media of [[compactQuery], [desktopQuery, compactQuery]]) {
    assert.equal(declarations('.context', media).padding, '8px 12px');
    assert.equal(declarations('.overview-sections', media).gap, '8px');
    assert.equal(declarations('.goal-row', media).display, 'flex');
    assert.deepEqual(properties('.task-summary > .task-heading', ['flex-direction', 'flex-wrap'], media), { 'flex-direction': 'row', 'flex-wrap': 'wrap' });
    assert.equal(declarations('.coordinator-worker', media).padding, '6px 0');
    assert.equal(declarations('.coordinator-guidance', media).display, 'none');
    assert.equal(declarations('.worker-settings.compact .worker-settings-summary', media).display, 'list-item');
  }
  for (const selector of ['.coordinator-worker-summary .coordinator-input-label', '.coordinator-worker-summary .coordinator-input-task']) {
    assert.equal(declarations(selector, [desktopQuery, compactQuery]).display, 'block', 'input needs remain visible when coordinator cards are compacted');
  }
});

test('responsive settings expose one Report now button and a focusable mobile disclosure', () => {
  assert.equal(declarations('.worker-report-mobile', [desktopQuery]).display, 'none', 'desktop hides the duplicate mobile button from layout and keyboard navigation');
  assert.equal(declarations('.button', [desktopQuery]).display, 'inline-flex');
  assert.notEqual(declarations('.worker-settings.compact .worker-report-desktop', [desktopQuery]).display, 'none');
  for (const media of [[compactQuery], [desktopQuery, compactQuery]]) {
    assert.equal(declarations('.worker-settings.compact .worker-report-desktop', media).display, 'none', 'opening mobile settings does not reveal a second Report now button');
    assert.deepEqual(properties('.worker-settings.compact .worker-report-mobile', ['display', 'position', 'margin-top'], media), {
      display: 'flex', position: undefined, 'margin-top': '6px',
    });
    assert.equal(declarations('.worker-settings.compact', media).position, 'relative');
    const summary = declarations('.worker-settings.compact .worker-settings-summary', media);
    assert.equal(summary.display, 'list-item');
    assert.equal(summary['min-height'], '36px');
    assert.equal(summary.padding, '7px 0', 'the report row follows in normal flow without reserving overlapping header space');
    assert.ok(declarations('.worker-settings.compact .worker-settings-summary:focus-visible', media).outline, 'keyboard focus remains visible on the disclosure');
  }
});

test('empty native questions disappear only on mobile; pending and undelivered attention remain visible', () => {
  const ownStatus = findNodes(node => ts.isVariableDeclaration(node) && node.name.getText(main) === 'activeOwnStatus')[0];
  const evaluateOwnStatus = new Function('active', `return (${ownStatus.initializer.getText(main)});`);
  for (const id of ['questions', 'coordinator-questions']) {
    const sections = findNodes(node => ts.isObjectLiteralExpression(node) && node.properties.some(property =>
      ts.isPropertyAssignment(property) && property.name.getText(main) === 'id' && property.initializer.text === id));
    assert.equal(sections.length, 1, `one ${id} section`);
    const visible = sections[0].properties.find(property => ts.isPropertyAssignment(property) && property.name.getText(main) === 'visible');
    assert.ok(visible, `${id} has a visibility condition`);
    // Evaluate the actual bounded JSX condition rather than copying its logic.
    const evaluate = new Function('compact', 'compactLayout', 'agent', 'active', 'activeOwnStatus', `return (${visible.initializer.getText(main)});`);
    for (const compact of [false, true]) {
      for (const [status, questions, mobileVisible] of [
        ['idle', [], false], ['running', [], false],
        ['attention', [], true], ['idle', [{ id: 'pending-question' }], true],
        ['attention', [{ id: 'pending-question' }], true],
      ]) {
        const worker = { status, questions };
        assert.equal(evaluate(compact, compact, worker, worker, evaluateOwnStatus(worker)), !compact || mobileVisible,
          `${id}: compact=${compact}, status=${status}, requests=${questions.length}`);
      }
      if (id === 'coordinator-questions') assert.equal(evaluate(compact, compact, undefined, undefined), false, 'missing coordinator does not create a questions section');
      if (id === 'questions') {
        const worker = { status: 'attention', ownStatus: 'idle', questions: [] };
        assert.equal(evaluate(compact, compact, worker, worker, evaluateOwnStatus(worker)), !compact,
          'child-only attention does not create a missing parent request on mobile');
      }
    }
  }
});


test('bounded mobile history preserves separate desktop chat positions across tab changes', () => {
  const restore = findNodes(node => ts.isCallExpression(node) && node.expression.getText(main) === 'useLayoutEffect'
    && node.arguments[0]?.getText(main).includes('node.scrollTop'))[0];
  const chooseHook = findNodes(node => ts.isVariableDeclaration(node) && node.name.getText(main) === 'choose')[0].initializer;
  const choose = ts.isCallExpression(chooseHook) ? chooseHook.arguments[0] : chooseHook;
  const history = findNodes(node => ts.isJsxOpeningElement(node) && node.attributes.properties.some(attribute =>
    ts.isJsxAttribute(attribute) && attribute.name.text === 'className' && attribute.initializer?.text === 'conversation'))[0];
  const onScroll = history.attributes.properties.find(attribute => ts.isJsxAttribute(attribute) && attribute.name.text === 'onScroll').initializer.expression;
  const compile = (node, environment) => {
    const scope = { ...environment, activeId: environment.active?.id };
    return new Function(...Object.keys(scope), ts.transpile(`return (${node.getText(main)});`, { target: ts.ScriptTarget.ES2022 }))(...Object.values(scope));
  };
  const positions = { current: { first: 240, second: 480 } }, bottom = { current: { first: false, second: false } };
  const node = { scrollTop: 0, scrollHeight: 1200, clientHeight: 600 };
  const mobilePositions = { current: { first: 80, second: 160 } }, mobileBottom = { current: { first: false, second: false } };
  const previousCompactLayout = { current: true };
  const previous = { current: '' }, nearBottom = { current: false }, focusTarget = { current: null };
  let selected, saves = 0;
  const environment = { compactLayout: true, scroll: { current: node }, active: { id: 'first' }, positions, bottom, mobilePositions, mobileBottom, previous, nearBottom, focusTarget, previousCompactLayout,
    flushSync: callback => callback(), setSelected: id => { selected = id; }, focusComposer() {}, scheduleBrowserSave: () => { saves++; } };
  compile(restore.arguments[0], environment)();
  assert.equal(previous.current, 'first', 'mobile keeps current-chat tracking for branch return');
  assert.equal(node.scrollTop, 80, 'mobile restores its own position');
  environment.compactLayout = false; compile(restore.arguments[0], environment)();
  assert.equal(node.scrollTop, 240, 'same chat restores after desktop to mobile to desktop rotation');
  environment.compactLayout = true; node.scrollTop = 0; compile(restore.arguments[0], environment)();
  assert.equal(node.scrollTop, 80, 'returning to mobile does not use a desktop offset');
  node.scrollTop = 120; compile(onScroll, environment)({ currentTarget: node });
  compile(choose, environment)('second');
  assert.deepEqual(positions.current, { first: 240, second: 480 });
  assert.deepEqual(bottom.current, { first: false, second: false });
  assert.equal(saves, 0); assert.equal(selected, 'second'); assert.equal(node.scrollTop, 120);
  assert.equal(mobilePositions.current.first, 120);
  environment.active = { id: 'second' }; compile(restore.arguments[0], environment)();
  assert.equal(previous.current, 'second', 'mobile branch return follows the actual current chat');
  assert.equal(node.scrollTop, 160, 'mobile restores the selected chat independently');
  environment.compactLayout = false; environment.active = { id: 'second' };
  compile(restore.arguments[0], environment)();
  assert.equal(node.scrollTop, 480, 'desktop restores its saved position after mobile use');
  node.scrollTop = 520; compile(onScroll, environment)({ currentTarget: node });
  assert.equal(positions.current.second, 520); assert.equal(saves, 1);
  node.scrollTop = 100; compile(onScroll, environment)({ currentTarget: node });
  environment.active = { id: 'second', messages: [], questions: [] };
  node.scrollHeight = 1600; compile(restore.arguments[0], environment)();
  assert.equal(node.scrollTop, 100, 'background snapshots preserve older desktop reading positions');
  node.scrollTop = 1000; compile(onScroll, environment)({ currentTarget: node });
  node.scrollHeight = 1800; compile(restore.arguments[0], environment)();
  assert.equal(node.scrollTop, 1800, 'desktop still follows new content when already at the end');
});
