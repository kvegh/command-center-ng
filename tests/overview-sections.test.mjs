import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = await readFile(new URL('../src/overview-sections.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React } }).outputText.replace(/from ['"]react['"]/, `from '${pathToFileURL(require.resolve('react')).href}'`);
const { OverviewSections, sectionPairHeights } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));

test('moving a horizontal boundary transfers height between adjacent sections, including the final section', () => {
  assert.deepEqual(sectionPairHeights(180, 220, 50), { before: 230, after: 170 });
  assert.deepEqual(sectionPairHeights(180, 220, -40), { before: 140, after: 260 });
  assert.deepEqual(sectionPairHeights(180, 220, 2400), { before: 1200, after: 64 });
  assert.deepEqual(sectionPairHeights(180, 220, -2400), { before: 64, after: 336 });
  assert.deepEqual(sectionPairHeights(64, 64, 200), { before: 264, after: 64 }, 'a short following section must not prevent Tasks growing into unused space');
  for (const [before, after] of [[64, 64], [1200, 1200], [100, 1200], [200.25, 190.25]]) {
    for (const delta of [-3000, -16, 0, 16, 3000]) {
      const result = sectionPairHeights(before, after, delta);
      assert.ok(result.before >= 64 && result.before <= 1200);
      assert.ok(result.after >= 64 && result.after <= 1200);
      if (before + delta >= 64 && before + delta <= 1200 && after - delta >= 64 && after - delta <= 1200) {
        assert.ok(Math.abs(result.before + result.after - before - after) <= 1);
      }
    }
  }
});

test('overview section boundaries are named keyboard-accessible horizontal separators without a trailing handle', () => {
  const sections = ['Goal', 'Tasks', 'Settings'].map(label => ({ id: label.toLowerCase(), label, content: React.createElement('p', null, label + ' content') }));
  const html = renderToStaticMarkup(React.createElement(OverviewSections, { sections, heights: {}, change: () => {} }));
  assert.equal((html.match(/role="separator"/g) || []).length, 2);
  assert.equal((html.match(/aria-orientation="horizontal"/g) || []).length, 2);
  assert.equal((html.match(/tabindex="0"/g) || []).length, 2);
  assert.match(html, /aria-label="Resize Goal and Tasks"/);
  assert.match(html, /aria-label="Resize Tasks and Settings"/);
  assert.match(html, /aria-valuetext="Automatic height"/);
  assert.doesNotMatch(html, /--section-height/);
  for (const count of [0, 1]) {
    const single = renderToStaticMarkup(React.createElement(OverviewSections, { sections: sections.slice(0, count), heights: {}, change: () => {} }));
    assert.doesNotMatch(single, /role="separator"/);
  }
  const resized = renderToStaticMarkup(React.createElement(OverviewSections, { sections, heights: { tasks: 240, settings: 180 }, change: () => {} }));
  assert.match(resized, /data-section="tasks"[^]*?overview-section-body sized[^]*?--section-height:240px/);
  assert.match(resized, /aria-valuenow="240"/);
});

function captureOverview(props) {
  let element;
  function Capture() { element = OverviewSections(props); return null; }
  renderToStaticMarkup(React.createElement(Capture));
  return element;
}
function descendants(element, predicate) {
  const found = [];
  const visit = node => {
    if (!React.isValidElement(node)) return;
    if (predicate(node)) found.push(node);
    React.Children.forEach(node.props.children, visit);
  };
  visit(element); return found;
}
const sectionsFor = ids => ids.map(id => ({ id, label: id, content: React.createElement('p', null, id + ' content') }));

test('worker settings stay outside the scrolling group with their resize boundary, including without questions', () => {
  for (const ids of [['goal', 'tasks', 'questions', 'settings'], ['goal', 'tasks', 'settings'], ['settings']]) {
    const sections = sectionsFor(ids); const changes = [];
    const heights = Object.fromEntries(ids.map(id => [id, 1200]));
    const element = captureOverview({ sections, heights, bottomSection: 'settings', change: (...args) => changes.push(args) });
    const [scrolling, bottom] = React.Children.toArray(element.props.children);
    assert.equal(scrolling.props.className, 'overview-scroll-sections');
    assert.deepEqual(descendants(scrolling, node => node.type === 'section').map(node => node.props['data-section']), ids.slice(0, -1));
    assert.equal(descendants(scrolling, node => node.type === 'section' && node.props['data-section'] === 'settings').length, 0);
    const footer = descendants(bottom, node => node.type === 'section')[0];
    assert.equal(footer.props.className, 'overview-section overview-section-bottom');
    assert.equal(footer.props['data-section'], 'settings');
    assert.deepEqual(descendants(element, node => node.type === 'section').map(node => node.props['data-section']), ids, 'grouping preserves section order and content');
    assert.equal(descendants(element, node => node.props.role === 'separator').length, ids.length - 1);
    assert.equal(descendants(bottom, node => node.props.role === 'separator').length, ids.length > 1 ? 1 : 0);
    assert.equal(descendants(footer, node => node.props.className?.includes('overview-section-body'))[0].props.style['--section-height'], '1200px');
    assert.deepEqual(heights, Object.fromEntries(ids.map(id => [id, 1200])), 'layout constraints do not erase saved sizes');
    assert.deepEqual(changes, [], 'rendering oversized saved sections does not write preferences');
  }
});

test('coordinator and missing final settings retain every section inside the scrolling group', () => {
  for (const [ids, bottomSection] of [
    [['coordinator', 'workers', 'coordinator-questions', 'decisions'], undefined],
    [['goal', 'tasks'], 'settings'], [['goal', 'tasks', 'settings'], 'tasks'], [[], 'settings'],
  ]) {
    const element = captureOverview({ sections: sectionsFor(ids), heights: {}, bottomSection, change: () => {} });
    const scrolling = React.Children.toArray(element.props.children)[0];
    assert.deepEqual(descendants(scrolling, node => node.type === 'section').map(node => node.props['data-section']), ids);
    assert.equal(descendants(element, node => node.props.className?.includes('overview-section-bottom')).length, 0);
    assert.equal(descendants(element, node => node.props.role === 'separator').length, Math.max(0, ids.length - 1));
  }
});

test('the separated settings boundary retains keyboard resizing and resetting of the adjacent sections', () => {
  const changes = [];
  const element = captureOverview({ sections: sectionsFor(['tasks', 'settings']), heights: { tasks: 240, settings: 180 }, bottomSection: 'settings', change: (...args) => changes.push(args) });
  const boundary = descendants(React.Children.toArray(element.props.children)[1], node => node.props.role === 'separator')[0];
  assert.equal(boundary.props['aria-label'], 'Resize tasks and settings');
  let prevented = false;
  boundary.props.onKeyDown({ key: 'ArrowDown', shiftKey: false, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.deepEqual(changes.splice(0), [['tasks', 256], ['settings', 164]]);
  boundary.props.onKeyDown({ key: 'End', shiftKey: false, preventDefault() {} });
  assert.deepEqual(changes.splice(0), [['tasks', 1200], ['settings', 64]], 'large moves retain bounded saved heights');
  boundary.props.onDoubleClick();
  assert.deepEqual(changes, [['tasks', undefined], ['settings', undefined]]);
});


// Run the component's real layout effect across keyed worker rerenders. Geometry
// models the existing sidebar scrollport, independently of the page viewport.
const compiledHooks = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React } }).outputText;
function revealFixture(extra = {}) {
  const slots = [], dependencies = [], cleanups = [], effects = [];
  const changes = [], writes = [];
  let cursor = 0, effectIndex = 0, reads = 0, scrollTop = 0;
  let contentTop = 720, contentHeight = 100;
  const target = {
    getBoundingClientRect() { reads++; return { top: 102 + contentTop - scrollTop, bottom: 102 + contentTop + contentHeight - scrollTop, height: contentHeight }; },
    focus() { throw new Error('Revealing questions must not take focus.'); },
    scrollIntoView() { throw new Error('Revealing questions must not scroll an ancestor or the page.'); },
  };
  const container = {
    clientTop: 2, clientHeight: 200, scrollHeight: 1600,
    get scrollTop() { return scrollTop; },
    set scrollTop(value) { writes.push(value); scrollTop = value; },
    contains(node) { return node === target; },
    getBoundingClientRect() { reads++; return { top: 100, bottom: 304, height: 204 }; },
    scrollIntoView() { throw new Error('Revealing questions must not scroll the page.'); },
  };
  const hooks = {
    useId: () => 'reveal-overview',
    useRef(initial) { const index = cursor++; if (!(index in slots)) slots[index] = { current: initial }; return slots[index]; },
    useState(initial) { const index = cursor++; if (!(index in slots)) slots[index] = initial; return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }]; },
    useLayoutEffect(callback, values) {
      const index = effectIndex++;
      if (dependencies[index] && values.every((value, position) => Object.is(value, dependencies[index][position]))) return;
      dependencies[index] = values;
      effects.push(() => { cleanups[index]?.(); cleanups[index] = callback(); });
    },
  };
  const exports = {};
  new Function('require', 'exports', compiledHooks)(name => { assert.equal(name, 'react'); return { ...React, default: React, ...hooks }; }, exports);
  const props = { sections: sectionsFor(['goal', 'tasks', 'questions', 'settings']), heights: { tasks: 900 }, change: (...args) => changes.push(args), bottomSection: 'settings', revealSection: 'questions', revealKey: 'worker-a:question-1', compact: false, ...extra };
  const f = {
    props, target, container, changes, writes,
    render(patch = {}, { detach = false } = {}) {
      Object.assign(props, patch); cursor = 0; effectIndex = 0; effects.length = 0;
      const tree = exports.OverviewSections(props);
      for (const node of descendants(tree, node => typeof node.props.ref === 'function' || node.props.ref?.current !== undefined)) {
        const value = detach ? null : node.props.className === 'overview-scroll-sections' ? container : node.props.id === 'reveal-overview-questions' ? target : {};
        if (typeof node.props.ref === 'function') node.props.ref(value); else node.props.ref.current = value;
      }
      effects.forEach(run => run());
      return tree;
    },
    position(value) { scrollTop = value; },
    geometry(top, height = 100) { contentTop = top; contentHeight = height; },
    get reads() { return reads; },
  };
  return f;
}

test('selecting a worker reveals its clipped questions only inside the sidebar scrollport', () => {
  const f = revealFixture();
  f.render();
  assert.deepEqual(f.writes, [620]);
  assert.equal(f.container.scrollTop, 620);
  assert.deepEqual(f.changes, [], 'revealing a question does not rewrite saved section heights');
  assert.deepEqual(f.props.heights, { tasks: 900 });
});

test('switching worker A to B and back reveals the retained question without erasing content', () => {
  const f = revealFixture(); const questionContent = f.props.sections.find(section => section.id === 'questions').content;
  f.render();
  f.render({ revealSection: undefined, revealKey: 'worker-b' });
  f.position(0);
  f.render({ revealSection: 'questions', revealKey: 'worker-a:question-1' });
  assert.deepEqual(f.writes, [620, 620]);
  assert.equal(f.props.sections.find(section => section.id === 'questions').content, questionContent);
  assert.deepEqual(f.changes, []);
});

test('ordinary snapshots preserve manual sidebar reading while a new pending question reveals once', () => {
  const f = revealFixture(); f.render(); f.position(0);
  f.render({ sections: sectionsFor(['goal', 'tasks', 'questions', 'settings']) });
  assert.equal(f.container.scrollTop, 0, 'equal reveal identity must not undo the user scroll');
  f.render({ revealKey: 'worker-a:question-2' });
  assert.deepEqual(f.writes, [620, 620]);
  f.position(10); f.render();
  assert.equal(f.container.scrollTop, 10, 'a repeated snapshot is not a continuous follow loop');
});

test('visible questions stay put, clipped upper sections reveal upward and tall sections align their heading', () => {
  const visible = revealFixture(); visible.geometry(50); visible.render();
  assert.deepEqual(visible.writes, []);
  const above = revealFixture(); above.geometry(20); above.position(100); above.render();
  assert.deepEqual(above.writes, [20]);
  const tall = revealFixture(); tall.geometry(500, 700); tall.render();
  assert.deepEqual(tall.writes, [500]);
});

test('revealing questions clamps writes to the selected scrollport range', () => {
  const f = revealFixture(); f.container.scrollHeight = 800; f.geometry(1000); f.render();
  assert.deepEqual(f.writes, [600]);
});

test('compact layout, no pending identity and pinned or unavailable question nodes do not scroll', () => {
  for (const extra of [{ compact: true }, { revealKey: undefined }, { revealSection: undefined }, { revealSection: 'settings' }]) {
    const f = revealFixture(extra); f.render();
    assert.deepEqual(f.writes, []); assert.equal(f.reads, 0);
  }
  const detached = revealFixture(); detached.render({}, { detach: true });
  assert.deepEqual(detached.writes, []); assert.equal(detached.reads, 0, 'detached refs cannot cause a late reveal');
  const hidden = revealFixture(); hidden.container.clientHeight = 0; hidden.render();
  assert.deepEqual(hidden.writes, []); assert.equal(hidden.reads, 0);
  const empty = revealFixture(); empty.geometry(720, 0); empty.render();
  assert.deepEqual(empty.writes, []);
  const resized = revealFixture({ compact: true }); resized.render(); resized.render({ compact: false });
  assert.deepEqual(resized.writes, [620], 'entering desktop layout reveals the pending section once');
});
