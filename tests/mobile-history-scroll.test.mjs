import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/main.tsx', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const nodes = [];
const visit = node => { nodes.push(node); ts.forEachChild(node, visit); };
visit(ast);
const effects = nodes.filter(node => ts.isCallExpression(node) && node.expression.getText(ast) === 'useLayoutEffect');
const restore = effects.find(node => node.arguments[0].getText(ast).includes('node.scrollTop'))?.arguments[0];
const resize = effects.find(node => node.arguments[0].getText(ast).includes('new ResizeObserver') && node.arguments[0].getText(ast).includes('node.scrollHeight'))?.arguments[0];
const handoff = effects.find(node => node.arguments[0].getText(ast).includes('handoffDestination(selected'))?.arguments[0];
const chooseVariable = nodes.find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'choose').initializer;
const choose = ts.isCallExpression(chooseVariable) ? chooseVariable.arguments[0] : chooseVariable;
const conversation = nodes.find(node => ts.isJsxOpeningElement(node) && node.attributes.properties.some(attribute =>
  ts.isJsxAttribute(attribute) && attribute.name.text === 'className' && attribute.initializer?.text === 'conversation'));
const onScroll = conversation.attributes.properties.find(attribute => ts.isJsxAttribute(attribute) && attribute.name.text === 'onScroll').initializer.expression;

// Run the actual event/effect bodies with bounded scroll geometry, not a second
// scroll implementation. Physical browser layout and keyboard behavior are separate.
function fixture(compact = true) {
  const node = { scrollTop: 0, scrollHeight: 1600, clientHeight: 400 };
  const observers = [], focused = [], saves = [];
  const environment = {
    compactLayout: compact, activeId: 'first', active: { id: 'first' }, selected: 'first', state: { agents: [], handoffCompletions: [] },
    scroll: { current: node }, positions: { current: { first: 240, second: 480 } }, bottom: { current: { first: false, second: false } },
    mobilePositions: { current: {} }, mobileBottom: { current: {} }, previous: { current: '' }, previousCompactLayout: { current: compact },
    nearBottom: { current: true }, focusTarget: { current: null },
    flushSync: callback => callback(), setSelected: id => { environment.selected = id; }, focusComposer: id => { focused.push(id); },
    scheduleBrowserSave: () => { saves.push(true); }, handoffDestination: () => 'second',
    ResizeObserver: class {
      constructor(callback) { this.callback = callback; this.disconnected = false; observers.push(this); }
      observe(target) { this.target = target; }
      disconnect() { this.disconnected = true; }
    },
  };
  const run = body => {
    assert.ok(body, 'the required history effect exists');
    return new Function(...Object.keys(environment), ts.transpile(`return (${body.getText(ast)});`, { target: ts.ScriptTarget.ES2022 }))(...Object.values(environment))();
  };
  const scrollTo = top => {
    node.scrollTop = top;
    new Function(...Object.keys(environment), ts.transpile(`return (${onScroll.getText(ast)});`, { target: ts.ScriptTarget.ES2022 }))(...Object.values(environment))({ currentTarget: node });
  };
  return { environment, node, observers, focused, saves, run, scrollTo,
    select(id) { environment.activeId = environment.active.id = id; environment.selected = id; },
    choose(id) {
      new Function(...Object.keys(environment), ts.transpile(`return (${choose.getText(ast)});`, { target: ts.ScriptTarget.ES2022 }))(...Object.values(environment))(id);
      this.select(id);
    },
  };
}

test('mobile starts at the latest history and reading intent survives background snapshots', () => {
  const f = fixture();
  f.run(restore);
  assert.equal(f.node.scrollTop, 1600, 'a mobile chat without a saved position opens at the latest message');
  f.scrollTo(1130);
  assert.equal(f.environment.nearBottom.current, false, '70px above the end is reading, not automatic following in a short pane');
  f.node.scrollHeight = 1800; f.run(restore);
  assert.equal(f.node.scrollTop, 1130, 'new snapshot identity/content does not take over a reading position');
  assert.deepEqual(f.environment.positions.current, { first: 240, second: 480 });
  assert.deepEqual(f.environment.bottom.current, { first: false, second: false });
  assert.equal(f.saves.length, 0, 'mobile scrolls do not persist desktop values or trigger disk-save work');
  f.scrollTo(1399.5);
  assert.equal(f.environment.nearBottom.current, true, 'fractional end rounding still follows');
  f.node.scrollHeight = 2000; f.run(restore);
  assert.equal(f.node.scrollTop, 2000);
});

test('mobile and desktop restore their own chat positions across tab and layout changes', () => {
  const f = fixture();
  f.run(restore); f.scrollTo(160);
  f.choose('second'); f.run(restore); f.scrollTo(320);
  f.choose('first'); f.run(restore);
  assert.equal(f.node.scrollTop, 160);
  assert.deepEqual(f.environment.mobilePositions.current, { first: 160, second: 320 });
  assert.deepEqual(f.environment.positions.current, { first: 240, second: 480 });
  assert.equal(f.saves.length, 0);
  assert.deepEqual(f.focused, ['second', 'first']);
  f.environment.compactLayout = false; f.run(restore);
  assert.equal(f.node.scrollTop, 240, 'leaving mobile restores the persisted desktop position');
  f.scrollTo(300);
  assert.equal(f.environment.positions.current.first, 300);
  assert.equal(f.saves.length, 1);
  f.environment.compactLayout = true; f.run(restore);
  assert.equal(f.node.scrollTop, 160, 'returning to mobile restores its independent position');
  assert.equal(f.environment.positions.current.first, 300);
});

test('compact pane resizing follows only at the end and removes its observer', () => {
  const f = fixture(); f.run(restore);
  const cleanup = f.run(resize), observer = f.observers[0];
  assert.equal(observer.target, f.node);
  f.node.clientHeight = 200; f.node.scrollTop = 1200; observer.callback();
  assert.equal(f.node.scrollTop, 1600, 'focused composer or keyboard pane changes keep latest visible when following');
  f.scrollTo(500); f.node.clientHeight = 120; observer.callback();
  assert.equal(f.node.scrollTop, 500, 'viewport or panel resizing does not move older reading');
  cleanup(); assert.equal(observer.disconnected, true);
  const desktop = fixture(false);
  assert.equal(desktop.run(resize), undefined);
  assert.equal(desktop.observers.length, 0, 'desktop keeps its existing resizing behavior');
});

test('handoff return uses the current layout reading state without changing saved desktop preferences', () => {
  const f = fixture();
  f.environment.mobilePositions.current.second = 350; f.environment.mobileBottom.current.second = false;
  f.environment.bottom.current.second = true;
  f.run(handoff);
  assert.equal(f.environment.selected, 'second');
  assert.equal(f.environment.nearBottom.current, false);
  assert.equal(f.environment.focusTarget.current, 'second');
  f.select('second'); f.run(restore);
  assert.equal(f.node.scrollTop, 350);
  assert.equal(f.environment.previous.current, 'second', 'branch return tracking follows the actual current chat');
  assert.equal(f.environment.bottom.current.second, true);
});
