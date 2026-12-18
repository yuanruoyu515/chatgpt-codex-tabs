// Subthread groups in the tab bar: run with `node --test tests/`.
// src/renderer.js returns its pure helpers when called with { test: true }, before it touches the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const source = readFileSync(new URL('src/renderer.js', root), 'utf8');
function load(web = {}) {
  const store = new Map();
  const sandbox = {
    window: {}, location: { href: 'http://127.0.0.1/' }, URL,
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
  };
  return vm.runInNewContext(source, sandbox)(null, { test: true, web });
}
// Values made in the renderer's context have that context's prototypes: compare them as plain data.
const plain = v => JSON.parse(JSON.stringify(v));
const eq = (actual, expected, msg) => assert.deepEqual(plain(actual), plain(expected), msg);
const m = load();
const L = edges => new Map(Object.entries(edges));
const T = (...ids) => ids.map(id => (typeof id === 'string' ? { id, title: id.toUpperCase() } : id));
const ids = list => list.map(x => x.id);
// The same steps webRefresh() runs: lineage, missing main thread tabs, grouping, then what shows.
function pipeline(tabs, { rows = new Map(), tree = null, learned = new Map(), active = '', expanded = {} } = {}) {
  m.learn(learned, rows);
  const lineage = m.lineageFrom(rows, tree, tabs, learned);
  for (const t of tabs) { const p = lineage.get(t.id); if (p) t.parent = p; else delete t.parent; }
  const all = m.arrange(m.addHeads(tabs, lineage, r => ({ id: r, title: r.toUpperCase() })), lineage);
  return { tabs: all, lineage, entries: m.shown(all, lineage, active, r => expanded[r] === true) };
}

test('ancestors and roots, cycle safe', () => {
  const lineage = L({ c: 'b', b: 'a', x: 'y', y: 'x' });
  eq(m.ancestors('c', lineage), ['b', 'a']);
  assert.equal(m.rootOf('c', lineage), 'a');
  assert.equal(m.rootOf('a', lineage), 'a');
  // A cycle of parents never loops: its threads count as main threads.
  assert.equal(m.rootOf('x', lineage), 'x');
  assert.equal(m.rootOf('y', lineage), 'y');
});

test('subthread tabs group under their main thread, in tab order', () => {
  const lineage = L({ a1: 'a', a2: 'a', b1: 'b' });
  const tabs = T('a', 'b', 'a1', 'b1', 'c', 'a2');
  eq(ids(m.arrange(tabs, lineage)), ['a', 'a1', 'a2', 'b', 'b1', 'c']);
});

test('a subthread opened on its own gets its main thread as a tab, placed where it was', () => {
  const lineage = L({ a1: 'a' });
  const out = m.addHeads(T('x', 'a1'), lineage, r => ({ id: r, title: 'Main' }));
  eq(ids(out), ['x', 'a', 'a1']);
  // A main thread that may not come back (just closed) is left out.
  eq(ids(m.addHeads(T('a1'), lineage, () => null)), ['a1']);
});

test('acceptance: A has 3 subthreads; switching to B hides them, back on A they return', () => {
  const lineage = L({ a1: 'a', a2: 'a', a3: 'a' });
  const tabs = m.arrange(T('a', 'a1', 'a2', 'a3', 'b'), lineage);
  // On B: none of A's subthread tabs show, A's tab says it has three.
  let shown = m.shown(tabs, lineage, 'b', () => true);
  eq(ids(shown), ['a', 'b']);
  assert.equal(shown[0].kids, 3);
  assert.equal(shown[0].open, false);
  // Back on A, collapsed by default: only A shows.
  shown = m.shown(tabs, lineage, 'a', () => false);
  eq(ids(shown), ['a', 'b']);
  // Expanded: A's subthreads follow it, each can be picked.
  shown = m.shown(tabs, lineage, 'a', r => r === 'a');
  eq(ids(shown), ['a', 'a1', 'a2', 'a3', 'b']);
  assert.ok(shown.slice(1, 4).every(e => !e.head && e.root === 'a' && e.parent === 'a'));
  assert.equal(shown[0].open, true);
});

test('a collapsed group still shows the subthread on screen and its ancestors', () => {
  const lineage = L({ a1: 'a', a2: 'a', deep: 'a1' });
  const tabs = m.arrange(T('a', 'a1', 'a2', 'deep'), lineage);
  const shown = m.shown(tabs, lineage, 'deep', () => false);
  eq(ids(shown), ['a', 'a1', 'deep']);
  assert.equal(shown.find(e => e.id === 'deep').depth, 2);
});

test('collapsed groups sum up the state of their hidden subthreads; shown ones keep their own', () => {
  const lineage = L({ a1: 'a', a2: 'a', a3: 'a' });
  const tabs = m.arrange([{ id: 'a', title: 'A' }, { id: 'a1', title: '', status: 'done' },
    { id: 'a2', title: '', status: 'running' }, { id: 'a3', title: '', status: 'waiting' }, { id: 'b', title: 'B' }], lineage);
  assert.equal(m.shown(tabs, lineage, 'b', () => false)[0].summary, 'waiting');
  // a3 on screen shows its own orange dot; the badge sums up the others.
  const shown = m.shown(tabs, lineage, 'a3', () => false);
  assert.equal(shown[0].summary, 'running');
  assert.equal(shown.find(e => e.id === 'a3').tab.status, 'waiting');
  assert.equal(m.shown(tabs, lineage, 'a', () => true)[0].summary, '');
  assert.equal(m.urgent('error', 'running'), 'error');
});

test('threads without subthreads, drafts and group chats behave as before', () => {
  const tabs = [{ id: 'x', title: 'X' }, { id: 'group:room1', title: 'Room' }, { id: 'draft-1', title: '', draft: true }];
  const { tabs: out, entries } = pipeline(tabs.slice(), { tree: { parents: { 'group:room1': 'x' }, nodes: {} }, active: 'x' });
  eq(ids(out), ['x', 'group:room1', 'draft-1']);
  assert.ok(entries.every(e => e.head && e.kids === 0));
});

test('lineage: sidebar rows win over the tree, which wins over what tabs remember', () => {
  const rows = new Map([
    ['a1', m.rowFacts('session:a1', 'a', '1', null)],
    ['b', m.rowFacts('session:b', null, '0', 'false')],
  ]);
  const tree = { revision: 1, parents: { a1: 'zz', t1: 't' }, handoffs: { h1: { sourceThreadId: 'h', createdAtMs: 1 } }, nodes: {}, truncated: false };
  const tabs = [{ id: 'b', title: '', parent: 'old' }, { id: 'r1', title: '', parent: 'r' }];
  const lineage = m.lineageFrom(rows, tree, tabs, new Map());
  assert.equal(lineage.get('a1'), 'a');     // sidebar row
  assert.equal(lineage.get('t1'), 't');     // delegation from the tree
  assert.equal(lineage.get('h1'), 'h');     // context handoff from the tree
  assert.equal(lineage.get('r1'), 'r');     // remembered: nothing says otherwise
  assert.equal(lineage.has('b'), false);    // shown at the top level of its project: a main thread now
});

test('lineage: falls back to the tree and to what the sidebar showed when rows are gone', () => {
  const learned = new Map();
  // Sidebar expanded: child rows carry their parent.
  pipeline(T('a', 'f1'), { rows: new Map([['f1', m.rowFacts('session:f1', 'a', '1', null)]]), learned });
  // Sidebar collapsed (no child rows), the fork is not in the tree: still grouped.
  let r = pipeline(T('a', 'f1'), { learned, tree: { parents: {}, nodes: {}, truncated: false } });
  assert.equal(r.lineage.get('f1'), 'a');
  // A delegation known only to the tree.
  r = pipeline(T('d1', 'x'), { tree: { parents: { d1: 'p' }, nodes: { d1: {}, p: {} }, truncated: false }, active: 'd1' });
  eq(ids(r.tabs), ['p', 'd1', 'x']);
  // After a reload, before tree or sidebar arrive: the saved parent.
  const saved = JSON.parse(JSON.stringify(r.tabs.map(m.stored)));
  assert.equal(saved.find(t => t.id === 'd1').parent, 'p');
  r = pipeline(saved, { active: 'x' });
  eq(ids(r.entries), ['p', 'x']);
});

test('lineage ignores parents saved on group chats and malformed ids', () => {
  const tabs = [{ id: 'group:room', title: '', parent: 'p' }, { id: 'bad id!', title: '', parent: 'p' }, { id: 'c', title: '', parent: 'p' }];
  const lineage = m.lineageFrom(new Map(), null, tabs, new Map());
  eq([...lineage.entries()], [['c', 'p']]);
});

test('rowFacts reads the sidebar thread tree attributes', () => {
  eq(m.rowFacts('session:c', 'p', '1', null), { parent: 'p', top: false, open: undefined });
  eq(m.rowFacts('session:p', null, '0', 'true'), { parent: '', top: true, open: true });
  // Recent rows are a flat list: they never prove a thread is a main thread.
  assert.equal(m.rowFacts('recent:p', null, '0', null).top, false);
  assert.equal(m.rowFacts('session:p', 'group:x', '1', null).parent, '');
});

test('multi-level subthreads join the topmost thread; unknown parents degrade to main threads', () => {
  const { tabs, entries } = pipeline(T('c'), { tree: { parents: { c: 'b', b: 'a' }, nodes: {} }, active: 'c' });
  eq(ids(tabs), ['a', 'c']);           // only the main thread tab is added, not b
  eq(ids(entries), ['a', 'c']);
  assert.equal(entries[1].parent, 'b');
  const lone = pipeline(T('orphan', 'x'), { active: 'orphan' });
  eq(ids(lone.entries), ['orphan', 'x']);
});

test('following the sidebar: the first state is a baseline, changes win, the bar toggle stays until the next change', () => {
  const expanded = {}, seen = new Map();
  // Loaded with A already expanded in the sidebar: groups still start collapsed.
  assert.equal(m.followSidebar(expanded, seen, new Map([['a', true]])), false);
  assert.equal(Object.hasOwn(expanded, 'a'), false);
  // The user collapses, then expands, A in the sidebar: the bar follows each change.
  assert.equal(m.followSidebar(expanded, seen, new Map([['a', false]])), true);
  assert.equal(expanded.a, false);
  assert.equal(m.followSidebar(expanded, seen, new Map([['a', true]])), true);
  assert.equal(expanded.a, true);
  // The user collapses in the bar; the unchanged sidebar does not undo it.
  expanded.a = false;
  assert.equal(m.followSidebar(expanded, seen, new Map([['a', true]])), false);
  assert.equal(expanded.a, false);
  // The row disappears (project collapsed) and comes back unchanged: nothing moves.
  m.followSidebar(expanded, seen, new Map());
  m.followSidebar(expanded, seen, new Map([['a', true]]));
  assert.equal(expanded.a, false);
  // A saved bar state is never replaced by the sidebar's first state.
  const saved = { b: true }, seen2 = new Map();
  m.followSidebar(saved, seen2, new Map([['b', false]]));
  assert.equal(saved.b, true);
});

test('following the sidebar: main threads without a tab only move their baseline (no race with pruning)', () => {
  const expanded = {}, seen = new Map(), tracked = new Set(['x']);
  m.followSidebar(expanded, seen, new Map([['a', true]]), tracked);
  m.followSidebar(expanded, seen, new Map([['a', false]]), tracked);
  m.followSidebar(expanded, seen, new Map([['a', true]]), tracked);
  assert.equal(Object.hasOwn(expanded, 'a'), false);
  // Once A has a tab, it starts collapsed whatever the sidebar showed, and follows the next change.
  tracked.add('a');
  assert.equal(m.followSidebar(expanded, seen, new Map([['a', true]]), tracked), false);
  assert.equal(Object.hasOwn(expanded, 'a'), false);
  assert.equal(m.followSidebar(expanded, seen, new Map([['a', false]]), tracked), true);
  assert.equal(expanded.a, false);
});

test('a group whose only subthread is on screen reads as expanded, and collapsing goes back to the main thread', () => {
  const lineage = L({ a1: 'a' });
  const tabs = m.arrange(T('a', 'a1', 'b'), lineage);
  const head = m.shown(tabs, lineage, 'a1', () => false)[0];
  assert.equal(head.open, true);   // the badge offers to hide, with the collapse arrow
  eq(m.toggleAction(tabs, lineage, 'a1', () => false, 'a'), { expand: false, go: 'a' });
  // A chain a -> a1 -> a2 with a2 on screen is the same.
  const chain = L({ a1: 'a', a2: 'a1' }), tabs2 = m.arrange(T('a', 'a1', 'a2'), chain);
  assert.equal(m.shown(tabs2, chain, 'a2', () => false)[0].open, true);
  eq(m.toggleAction(tabs2, chain, 'a2', () => false, 'a'), { expand: false, go: 'a' });
  // On the main thread, the single subthread is hidden and the badge expands it.
  assert.equal(m.shown(tabs, lineage, 'a', () => false)[0].open, false);
  eq(m.toggleAction(tabs, lineage, 'a', () => false, 'a'), { expand: true, go: '' });
  // A group without subthreads is never "open".
  assert.equal(m.shown(T('x'), L({}), 'x', () => true)[0].open, false);
});

test('collapsing with other subthreads to hide keeps the one on screen', () => {
  const lineage = L({ a1: 'a', a2: 'a', a3: 'a' });
  const tabs = m.arrange(T('a', 'a1', 'a2', 'a3', 'b'), lineage);
  eq(m.toggleAction(tabs, lineage, 'a1', () => true, 'a'), { expand: false, go: '' });
  eq(ids(m.shown(tabs, lineage, 'a1', () => false)), ['a', 'a1', 'b']);
  // Collapsed on a1: the badge expands without moving.
  eq(m.toggleAction(tabs, lineage, 'a1', () => false, 'a'), { expand: true, go: '' });
  // From another group: open A, expanded.
  eq(m.toggleAction(tabs, lineage, 'b', () => false, 'a'), { expand: true, go: 'a' });
  assert.equal(m.collapseLeavesAll(tabs, lineage, 'a1', 'a'), false);
});

test('drag gap stays inside the units a tab can swap with', () => {
  // a (head) at 0..100, a1 98..198, a2 196..296 (subthread tabs overlap by the -2px margin
  // that eats the 2px gap), b 298..398.
  const units = [{ left: 0, width: 100 }, { left: 100, width: 98 }, { left: 198, width: 98 }, { left: 298, width: 100 }];
  // Last subthread of the group (from = hi): the gap to b is outside its range; use a1's.
  assert.equal(m.unitGap(units, 2, 1, 2), 0);
  assert.equal(m.unitGap(units, 1, 1, 2), 0);
  // A group unit among groups uses its real neighbour.
  assert.equal(m.unitGap([{ left: 0, width: 296 }, { left: 298, width: 100 }], 0, 0, 1), 2);
  assert.equal(m.unitGap([{ left: 0, width: 100 }], 0, 0, 0), 0);
});

test('close: a main thread tab closes its group, a subthread tab only itself and what hangs from it', () => {
  const lineage = L({ a1: 'a', a2: 'a', deep: 'a1' });
  const tabs = m.arrange(T('a', 'a1', 'deep', 'a2', 'b'), lineage);
  const order = ids(m.shown(tabs, lineage, 'a', () => true));
  eq([...m.closing(tabs, lineage, 'a', 'close', order)].sort(), ['a', 'a1', 'a2', 'deep']);
  eq([...m.closing(tabs, lineage, 'a1', 'close', order)].sort(), ['a1', 'deep']);
  eq([...m.closing(tabs, lineage, 'a2', 'close', order)], ['a2']);
});

test('close others, to the right and all, by the tabs as shown', () => {
  const lineage = L({ a1: 'a', a2: 'a', b1: 'b' });
  const tabs = m.arrange(T('a', 'a1', 'a2', 'b', 'b1', 'c'), lineage);
  // Expanded A on screen: a, a1, a2, b, c (b1 hidden inside b).
  const order = ids(m.shown(tabs, lineage, 'a1', () => true));
  eq(order, ['a', 'a1', 'a2', 'b', 'c']);
  // Others from a subthread keeps it and its main thread.
  eq([...m.closing(tabs, lineage, 'a1', 'others', order)].sort(), ['a2', 'b', 'b1', 'c']);
  // Others from a main thread keeps its whole group.
  eq([...m.closing(tabs, lineage, 'b', 'others', order)].sort(), ['a', 'a1', 'a2', 'c']);
  // To the right of a1: a2, then b with its hidden subthread, then c.
  eq([...m.closing(tabs, lineage, 'a1', 'right', order)].sort(), ['a2', 'b', 'b1', 'c']);
  // To the right of a collapsed group's tab leaves its hidden subthreads alone.
  const order2 = ids(m.shown(tabs, lineage, 'c', () => false));
  eq([...m.closing(tabs, lineage, 'a', 'right', order2)].sort(), ['b', 'b1', 'c']);
  assert.equal(m.closing(tabs, lineage, 'c', 'right', order2).size, 0);
  assert.equal(m.closing(tabs, lineage, 'a', 'all', order2).size, 6);
});

test('after closing the selected tab, the next one stays in its group if it can', () => {
  const lineage = L({ a1: 'a', a2: 'a' });
  const order = ['a', 'a1', 'a2', 'b'];
  assert.equal(m.pickNext(order, new Set(['a2']), 'a2', lineage), 'a1');
  assert.equal(m.pickNext(order, new Set(['a1']), 'a1', lineage), 'a2');
  assert.equal(m.pickNext(order, new Set(['a', 'a1', 'a2']), 'a', lineage), 'b');
  assert.equal(m.pickNext(['b'], new Set(['b']), 'b', lineage), '');
});

test('drag: a main thread tab moves its group, a subthread tab moves inside its group', () => {
  const lineage = L({ a1: 'a', a2: 'a', b1: 'b' });
  const tabs = m.arrange(T('a', 'a1', 'a2', 'b', 'b1', 'c'), lineage);
  const entries = m.shown(tabs, lineage, 'a', () => true);
  const plan = m.dragPlan(entries, 'a');
  eq(plan.units, [['a', 'a1', 'a2'], ['b'], ['c']]);
  eq(ids(m.applyDrop(tabs, lineage, plan, 2)), ['b', 'b1', 'c', 'a', 'a1', 'a2']);
  // b's hidden subthread travels with it.
  const planB = m.dragPlan(entries, 'b');
  eq(ids(m.applyDrop(tabs, lineage, planB, 0)), ['b', 'b1', 'a', 'a1', 'a2', 'c']);
  const sub = m.dragPlan(entries, 'a2');
  assert.equal(sub.kind, 'member');
  eq([sub.lo, sub.hi, sub.from], [1, 2, 2]);
  eq(ids(m.applyDrop(tabs, lineage, sub, 1)), ['a', 'a2', 'a1', 'b', 'b1', 'c']);
  // Dropped in place: nothing changes.
  assert.equal(m.applyDrop(tabs, lineage, sub, 2), tabs);
});

test('drag inside a collapsed group keeps hidden subthreads in their slots', () => {
  const lineage = L({ a1: 'a', a2: 'a', a3: 'a' });
  const tabs = m.arrange(T('a', 'a1', 'a2', 'a3'), lineage);
  const entries = m.shown(tabs, lineage, 'a2', () => false);   // a, a2 shown
  const plan = m.dragPlan(entries, 'a2');
  eq([plan.lo, plan.hi], [1, 1]);
  eq(ids(m.applyDrop(tabs, lineage, plan, 1)), ['a', 'a1', 'a2', 'a3']);
});

test('shortcuts count the tabs as shown', () => {
  const lineage = L({ a1: 'a', a2: 'a' });
  const tabs = m.arrange(T('a', 'a1', 'a2', 'b', 'c'), lineage);
  const collapsed = m.shown(tabs, lineage, 'b', () => true);
  assert.equal(m.shortcutTarget(collapsed, '2'), 'b');
  assert.equal(m.shortcutTarget(collapsed, '9'), 'c');
  assert.equal(m.shortcutTarget(collapsed, '5'), '');
  const open = m.shown(tabs, lineage, 'a', () => true);
  assert.equal(m.shortcutTarget(open, '2'), 'a1');
  assert.equal(m.shortcutTarget(open, '4'), 'b');
});

test('too many tabs: the oldest leaf outside the group on screen goes first', () => {
  const lineage = L({ a1: 'a', a2: 'a' });
  const tabs = m.arrange(T('a', 'a1', 'a2', 'x', 'y'), lineage);
  eq(ids(m.trimTabs(tabs, lineage, 'a1', 4)), ['a', 'a1', 'a2', 'y']);
  // Only the group on screen is left: its oldest subthread goes, never its main thread or the selection.
  eq(ids(m.trimTabs(m.arrange(T('a', 'a1', 'a2'), lineage), lineage, 'a2', 2)), ['a', 'a2']);
});

test('persistence: parents and expand states survive a reload, bad values do not', () => {
  eq((m.stored({ id: 'c', title: 'C', agent: 'codex', parent: 'p', status: 'running' })), { id: 'c', title: 'C', agent: 'codex', parent: 'p' });
  eq((m.stored({ id: 'c', title: 'C', parent: 'c' })), { id: 'c', title: 'C' });
  eq((m.stored({ id: 'c', title: 'C', parent: 'group:x' })), { id: 'c', title: 'C' });
  // Odd storage: a group chat or a malformed id never gets a parent.
  eq((m.stored({ id: 'group:room', title: 'R', parent: 'p' })), { id: 'group:room', title: 'R' });
  eq((m.stored({ id: 'bad id!', title: 'X', parent: 'p' })), { id: 'bad id!', title: 'X' });
  assert.ok(m.valid({ id: 'c', title: 'C', parent: 'p' }));
  eq((m.restoreGroups('{"a":true,"b":false,"c":"yes","group:x":true}')), { a: true, b: false });
  eq((m.restoreGroups('not json')), {});
  eq((m.restoreGroups(null)), {});
});

test('every language has every string, and placeholders survive translation', () => {
  for (const [lang, row] of Object.entries(m.STRINGS)) {
    assert.equal(row.length, m.KEYS.length, lang);
    const at = k => row[m.KEYS.indexOf(k)];
    assert.match(at('subsShow'), /\{n\}/, lang);
    assert.match(at('subsHide'), /\{n\}/, lang);
    assert.match(at('subOf'), /\{t\}/, lang);
  }
  assert.equal(m.fmt('Show subthreads ({n})', { n: 3 }), 'Show subthreads (3)');
});

test('the Codex desktop app ids still parse (no web API)', () => {
  const desk = load(null);
  assert.ok(desk.valid({ id: 'client-new-thread:abc', title: '' }));
  assert.ok(!desk.valid({ id: 'web-remote:abc', title: '' }));
});

test('renderer stays one function expression without patterns the CodexHost registry blocks', () => {
  assert.match(source.trim(), /^\/\*[\s\S]*?\*\/\s*(\/\/.*\n\s*)*\(function installTabs\(navigate, options\) \{/);
  assert.ok(source.trim().endsWith('})'));
  for (const bad of [/\beval\s*\(/, /\bnew\s+Function\b/, /\bchild_process\b/, /\bdocument\.cookie\b/, /\bsendBeacon\b/, /\bnew\s+WebSocket\b/])
    assert.doesNotMatch(source, bad);
  // The app's own elements change only through marks: no style or class writes on them.
  assert.doesNotMatch(source, /\b(?:row|r|header|conv|host|page|spaced|main)\.(?:style|className|classList)\b/);
});

test('styles cover the group band and badge, in both themes', () => {
  const css = readFileSync(new URL('src/tabs.css', root), 'utf8');
  const webCss = readFileSync(new URL('src/tabs-web.css', root), 'utf8');
  for (const sel of ['.rt-kids', '.rt-child', '.rt-band', '.rt-band-end']) assert.ok(css.includes(sel), sel);
  // Colours come from the theme tokens, so light and dark both work.
  assert.match(css, /--rt-band:color-mix\(in srgb,var\(--rt-fg\)/);
  assert.ok(webCss.includes('.rt-kids'));
});
