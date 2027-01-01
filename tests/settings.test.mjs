// Settings panel, preferences parsing, Row 1 project grouping, and 3-host strict-DOM tests.
// Run with `node --test tests/`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const source = readFileSync(new URL('src/renderer.js', root), 'utf8');
function loadPure(web = {}) {
  const store = new Map();
  const sandbox = {
    window: {}, location: { href: 'http://127.0.0.1/' }, URL,
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
  };
  return vm.runInNewContext(source, sandbox)(null, { test: true, web });
}
const plain = v => JSON.parse(JSON.stringify(v));
const eq = (actual, expected, msg) => assert.deepEqual(plain(actual), plain(expected), msg);
const m = loadPure();
const L = edges => new Map(Object.entries(edges));
const T = (...items) => items.map(x => (typeof x === 'string' ? { id: x, title: x.toUpperCase() } : x));
const ids = list => list.map(x => x.id);

// ---- Strict DOM test harness (real insertBefore errors, capture/bubble propagation, AbortSignal) ----
function matchSimple(el, sel) {
  let s = sel.trim();
  if (!s) return false;
  // Support :is(a, b)
  const isM = s.match(/^(.*):is\(([^)]+)\)(.*)$/);
  if (isM) return isM[2].split(',').some(p => matchSimple(el, isM[1] + p.trim() + isM[3]));
  // Support :not(...)
  const nots = [];
  s = s.replace(/:not\(([^)]+)\)/g, (_, inner) => { nots.push(inner.trim()); return ''; });
  for (const n of nots) if (matchSimple(el, n)) return false;
  // Extract [attr...]
  const attrRe = /\[([^\]=^$*]+)(?:(\^=|=)["']?([^"'\]]*)["']?)?\]/g;
  const attrs = [];
  s = s.replace(attrRe, (_, name, op, val) => { attrs.push([name.trim(), op || '', val ?? '']); return ''; });
  for (const [name, op, val] of attrs) {
    if (name === 'hidden') { if (!el.hidden) return false; continue; }
    if (!el.hasAttribute(name)) return false;
    const got = el.getAttribute(name) ?? '';
    if (op === '=' && got !== val) return false;
    if (op === '^=' && !got.startsWith(val)) return false;
  }
  // Extract :disabled
  if (s.includes(':disabled')) { if (!el.disabled) return false; s = s.replace(/:disabled/g, ''); }
  // Tag, #id, .classes
  const tagM = s.match(/^([a-zA-Z][a-zA-Z0-9-]*)/);
  if (tagM) { if (el.tagName !== tagM[1].toUpperCase()) return false; s = s.slice(tagM[0].length); }
  const idM = s.match(/#([\w-]+)/);
  if (idM) { if (el.id !== idM[1]) return false; s = s.replace(idM[0], ''); }
  for (const cm of s.matchAll(/\.([\w-]+)/g)) if (!el.classList.contains(cm[1])) return false;
  return true;
}

function matchCompound(el, sel) {
  const parts = [];
  let buf = '', depth = 0;
  for (let i = 0; i < sel.length; i++) {
    const ch = sel[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) { parts.push(buf.trim()); buf = ''; }
    else buf += ch;
  }
  if (buf.trim()) parts.push(buf.trim());
  return parts.some(branch => {
    const tokens = [];
    let cur = '', d = 0;
    for (let i = 0; i < branch.length; i++) {
      const ch = branch[i];
      if (ch === '(' || ch === '[') d++;
      else if (ch === ')' || ch === ']') d--;
      if (/\s/.test(ch) && d === 0) { if (cur) { tokens.push(cur); cur = ''; } }
      else cur += ch;
    }
    if (cur) tokens.push(cur);
    if (!tokens.length || !matchSimple(el, tokens[tokens.length - 1])) return false;
    let node = el.parentElement;
    for (let i = tokens.length - 2; i >= 0; i--) {
      let ok = false;
      while (node) {
        if (matchSimple(node, tokens[i])) { ok = true; node = node.parentElement; break; }
        node = node.parentElement;
      }
      if (!ok) return false;
    }
    return true;
  });
}

function createStrictEnv({ host = 'injector', initialStore = {}, sharedStore = null, throwStorage = false, hasCodexHostIcons = false, harnesses = null, animations = null, platform = 'MacIntel' } = {}) {
  const store = sharedStore || new Map();
  for (const [k, v] of Object.entries(initialStore)) store.set(k, v);
  let failNextSet = 0, activeListeners = 0;
  function makeEmitter(target) {
    const map = new Map();
    return {
      addEventListener(type, fn, opts) {
        const capture = typeof opts === 'boolean' ? opts : !!opts?.capture;
        const signal = typeof opts === 'object' ? opts?.signal : undefined;
        if (signal?.aborted) return;
        const entry = { fn, capture };
        if (!map.has(type)) map.set(type, []);
        map.get(type).push(entry);
        activeListeners++;
        if (signal) {
          signal.addEventListener('abort', () => {
            const arr = map.get(type);
            if (!arr) return;
            const i = arr.indexOf(entry);
            if (i >= 0) { arr.splice(i, 1); activeListeners--; }
          }, { once: true });
        }
      },
      removeEventListener(type, fn, opts) {
        const capture = typeof opts === 'boolean' ? opts : !!opts?.capture;
        const arr = map.get(type);
        if (!arr) return;
        const i = arr.findIndex(e => e.fn === fn && e.capture === capture);
        if (i >= 0) { arr.splice(i, 1); activeListeners--; }
      },
      _entries(type, capture) { return (map.get(type) || []).filter(e => e.capture === capture).slice(); },
    };
  }
  const winEm = makeEmitter('win'), docEm = makeEmitter('doc');
  const makeEl = tag => {
    const attrs = new Map(), classes = new Set(), children = [], em = makeEmitter(tag);
    let parent = null, inner = '', text = '', hiddenVal = false, checkedVal = false, val = '', disabledVal = false;
    let box = { left: 200, top: 0, width: 120, height: 28 };
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      type: '',
      tabIndex: 0,
      dataset: {},
      style: { setProperty(k, v) { this[k] = v; } },
      children,
      get childElementCount() { return children.length; },
      scrollLeft: 0,
      scrollWidth: 900,
      clientWidth: 900,
      get offsetLeft() { return box.left; },
      get offsetWidth() { return box.width; },
      setRect(r) { box = { ...box, ...r }; },
      get firstElementChild() { return children[0] || null; },
      get nextElementSibling() {
        if (!parent) return null;
        const i = parent.children.indexOf(el);
        return i >= 0 ? parent.children[i + 1] || null : null;
      },
      get previousSibling() {
        if (!parent) return null;
        const i = parent.children.indexOf(el);
        return i > 0 ? parent.children[i - 1] : null;
      },
      get parentElement() { return parent; },
      get isConnected() {
        let cur = el;
        while (cur) { if (cur === body || cur === head || cur === docEl) return true; cur = cur.parentElement; }
        return false;
      },
      get hidden() { return hiddenVal; },
      set hidden(v) { hiddenVal = !!v; },
      get checked() { return checkedVal; },
      set checked(v) { checkedVal = !!v; },
      get value() { return val; },
      set value(v) { val = String(v); },
      get disabled() { return disabledVal; },
      set disabled(v) { disabledVal = !!v; if (disabledVal) attrs.set('disabled', ''); else attrs.delete('disabled'); },
      get className() { return [...classes].join(' '); },
      set className(s) { classes.clear(); for (const c of String(s).split(/\s+/).filter(Boolean)) classes.add(c); },
      classList: {
        add: (...cs) => cs.forEach(c => classes.add(c)),
        remove: (...cs) => cs.forEach(c => classes.delete(c)),
        contains: c => classes.has(c),
        toggle: (c, on) => { const next = on === undefined ? !classes.has(c) : !!on; next ? classes.add(c) : classes.delete(c); return next; },
      },
      get innerHTML() { return inner; },
      set innerHTML(v) { inner = String(v); },
      get textContent() {
        if (children.length) return children.map(c => c.textContent).join('');
        return text;
      },
      set textContent(v) {
        while (children.length) children[0].remove();
        text = String(v);
      },
      setAttribute(k, v) {
        const s = String(v);
        attrs.set(k, s);
        if (k === 'id') el.id = s;
        if (k === 'tabindex') el.tabIndex = Number(s);
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); if (k === 'id') el.id = ''; },
      hasAttribute(k) { return attrs.has(k); },
      append(...nodes) {
        for (const n of nodes) {
          if (!n || typeof n === 'string') continue;
          if (n.parentElement) n.remove();
          n._setParent(el);
          children.push(n);
        }
      },
      prepend(...nodes) {
        for (const n of nodes.reverse()) {
          if (!n || typeof n === 'string') continue;
          if (n.parentElement) n.remove();
          n._setParent(el);
          children.unshift(n);
        }
      },
      insertBefore(n, ref) {
        // Strict real-DOM check: throws NotFoundError if ref is not a direct child of el!
        if (ref != null && ref.parentElement !== el) {
          const err = new Error('The node before which the new node is to be inserted is not a child of this node.');
          err.name = 'NotFoundError';
          throw err;
        }
        if (n.parentElement) n.remove();
        n._setParent(el);
        const i = ref ? children.indexOf(ref) : -1;
        if (i < 0) children.push(n); else children.splice(i, 0, n);
      },
      insertAdjacentHTML(_pos, html) { inner += html; },
      replaceChildren(...nodes) { while (children.length) children[0].remove(); el.append(...nodes); },
      cloneNode(deep) {
        const c = makeEl(tag);
        for (const [k, v] of attrs) c.setAttribute(k, v);
        c.className = el.className; Object.assign(c.dataset, el.dataset);
        for (const k of ['src', 'alt', 'width', 'height', 'draggable']) if (k in el) c[k] = el[k];
        c.textContent = text; c.innerHTML = inner;
        if (deep) for (const ch of children) c.append(ch.cloneNode(true));
        return c;
      },
      remove() {
        if (!parent) return;
        const i = parent.children.indexOf(el);
        if (i >= 0) parent.children.splice(i, 1);
        parent = null;
      },
      _setParent(p) { parent = p; },
      contains(target) {
        if (target === el) return true;
        return children.some(c => c.contains(target));
      },
      closest(sel) {
        let cur = el;
        while (cur) { if (cur.matches(sel)) return cur; cur = cur.parentElement; }
        return null;
      },
      matches(sel) { return matchCompound(el, sel); },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = node => {
          for (const c of node.children) {
            if (c.matches(sel)) out.push(c);
            walk(c);
          }
        };
        walk(el);
        return out;
      },
      getBoundingClientRect() {
        return { left: box.left, top: box.top, right: box.left + box.width, bottom: box.top + box.height, width: box.width, height: box.height };
      },
      setPointerCapture() {},
      releasePointerCapture() {},
      after(n) { const p = el.parentElement; if (!p) return; const next = el.nextSibling; if (next) p.insertBefore(n, next); else p.append(n); },
      ...(animations ? { animate(keyframes, options) {
        const a = { el, keyframes, options, currentTime: 0, cancelled: false, finished: false,
          cancel() { this.cancelled = true; this.oncancel?.(); },
          finish() { this.finished = true; this.onfinish?.(); } };
        animations.push(a);
        return a;
      } } : {}),
      focus() {
        if (disabledVal) return;
        const prev = doc.activeElement;
        if (prev === el) return;
        doc.activeElement = el;
        if (prev && prev.dispatchEvent) prev.dispatchEvent({ type: 'focusout', bubbles: true, relatedTarget: el });
      },
      click() { el.dispatchEvent({ type: 'click', bubbles: true, detail: 1 }); },
      addEventListener: em.addEventListener,
      removeEventListener: em.removeEventListener,
      _entries: em._entries,
      dispatchEvent(raw) {
        const path = [];
        for (let cur = el; cur; cur = cur.parentElement) path.push(cur);
        const full = [win, doc, ...path.reverse()];
        const ev = {
          target: el, bubbles: true, cancelable: true, defaultPrevented: false,
          _stopped: false, _immediate: false,
          preventDefault() { this.defaultPrevented = true; },
          stopPropagation() { this._stopped = true; },
          stopImmediatePropagation() { this._stopped = true; this._immediate = true; },
          ...raw,
        };
        // Capture phase
        for (let i = 0; i < full.length - 1 && !ev._stopped; i++) {
          for (const h of full[i]._entries(ev.type, true)) { h.fn(ev); if (ev._immediate) break; }
        }
        // Target phase
        if (!ev._stopped) {
          for (const cap of [true, false]) {
            for (const h of el._entries(ev.type, cap)) { h.fn(ev); if (ev._immediate) break; }
            if (ev._immediate) break;
          }
        }
        // Bubble phase
        if (ev.bubbles && !ev._stopped) {
          for (let i = full.length - 2; i >= 0 && !ev._stopped; i--) {
            for (const h of full[i]._entries(ev.type, false)) { h.fn(ev); if (ev._immediate) break; }
          }
        }
        return !ev.defaultPrevented;
      },
    };
    return el;
  };
  const body = makeEl('body'), head = makeEl('head'), docEl = makeEl('html');
  docEl.lang = 'en';
  docEl.append(head, body);
  const doc = {
    documentElement: docEl, body, head, activeElement: body,
    createElement: makeEl,
    querySelector: sel => docEl.querySelector(sel),
    querySelectorAll: sel => docEl.querySelectorAll(sel),
    addEventListener: docEm.addEventListener,
    removeEventListener: docEm.removeEventListener,
    _entries: docEm._entries,
    dispatchEvent(ev) { return body.dispatchEvent(ev); },
  };
  const win = {
    innerWidth: 1200, innerHeight: 800, screenX: 0, screenY: 0,
    electronBridge: { sendMessageFromView() {} },
    addEventListener: winEm.addEventListener,
    removeEventListener: winEm.removeEventListener,
    _entries: winEm._entries,
  };
  let storageDown = false;
  Object.defineProperty(win, 'localStorage', {
    get() {
      if (throwStorage || storageDown) { const e = new Error('Access denied'); e.name = 'SecurityError'; throw e; }
      return {
        getItem: k => store.get(k) ?? null,
        setItem: (k, v) => {
          if (failNextSet > 0) { failNextSet--; const e = new Error('Quota exceeded'); e.name = 'QuotaExceededError'; throw e; }
          store.set(k, v);
        },
      };
    },
  });
  let navCalls = [], popoutCalls = [], activeWebSession = null, webSessionCb = null, webTreeCb = null;
  const hostSignal = new AbortController();
  const makeMount = (parent, pos) => {
    const container = makeEl('div');
    if (pos === 'prepend') parent.prepend(container); else parent.append(container);
    return { container, dispose: () => container.remove() };
  };
  let runOpts = { css: '' };
  if (host === 'ext') {
    runOpts = {
      ext: {
        signal: hostSignal.signal,
        dom: {
          mount: (node, parent) => parent.append(node),
          mark: (el, name) => el.setAttribute('data-cx-chatgpt-codex-tabs-' + name, ''),
          unmark: (el, name) => el.removeAttribute('data-cx-chatgpt-codex-tabs-' + name),
        },
        navigate: { openThread: async id => { navCalls.push(id); } },
      },
    };
  } else if (host === 'web') {
    const app = makeEl('div'); app.setAttribute('data-cx-region', 'app');
    const sidebar = makeEl('div'); sidebar.setAttribute('data-cx-region', 'sidebar');
    const conv = makeEl('div'); conv.setAttribute('data-cx-region', 'conversation');
    const topbar = makeEl('div'); topbar.setAttribute('data-cx-region', 'topbar');
    conv.append(topbar); app.append(sidebar, conv); body.append(app);
    win.__CODEXHOST_DESKTOP_SHELL__ = false;
    win.open = (...args) => { popoutCalls.push(args); return {}; };
    runOpts = {
      web: {
        signal: hostSignal.signal,
        dom: {
          mount: makeMount,
          mark: (el, name) => el.setAttribute('data-cx-ext-chatgpt-codex-tabs-' + name, ''),
          unmark: (el, name) => el.removeAttribute('data-cx-ext-chatgpt-codex-tabs-' + name),
        },
        session: {
          getActive: () => activeWebSession,
          onChange: cb => { webSessionCb = cb; return () => { webSessionCb = null; }; },
        },
        threads: {
          watchTree: cb => { webTreeCb = cb; return () => { webTreeCb = null; }; },
        },
        navigate: { openThread: async id => { navCalls.push(id); } },
        harnesses: { describe: k => harnesses ? harnesses[k] || null : { name: 'Codex', icon: 'data:image/png;base64,AA==' } },
        storage: { onChange: () => () => {}, set: async () => ({}) },
        backend: { invoke: async () => ({ ok: true }) },
      },
    };
  } else {
    win.electronBridge = { sendMessageFromView: msg => popoutCalls.push(msg) };
  }
  if (host !== 'web') {
    const main = makeEl('main'); main.setAttribute('data-app-shell-main-surface', '');
    main.setRect({ left: 200, top: 40, width: 960, height: 760 });
    body.append(main);
    if (hasCodexHostIcons) {
      const sp = makeEl('span'); sp.setAttribute('data-codexhost-sidebar-agent-icon', 'codex');
      body.append(sp);
    }
  }
  const observers = [];
  class Obs {
    constructor(cb) { this.cb = cb; this.live = false; observers.push(this); }
    observe() { this.live = true; }
    disconnect() { this.live = false; }
  }
  const timers = [], frames = new Map();
  let nextFrame = 0;
  let nowMs = 1000, computedOverride = {};
  const sandbox = {
    window: win, document: doc, navigator: { language: 'en', platform, userAgent: platform.startsWith('Mac') ? 'Mozilla/5.0 (Macintosh)' : 'Mozilla/5.0' },
    location: { href: host === 'web' ? 'http://127.0.0.1/' : 'app://-/index.html', origin: 'http://127.0.0.1' },
    URL, AbortController, MutationObserver: Obs, ResizeObserver: Obs, atob, TextDecoder,
    get localStorage() { return win.localStorage; },
    sessionStorage: { getItem: () => null, setItem: () => {} },
    getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)', direction: 'ltr', ...computedOverride }),
    requestAnimationFrame(fn) { frames.set(++nextFrame, fn); return nextFrame; },
    cancelAnimationFrame(id) { frames.delete(id); },
    setTimeout: fn => { timers.push(fn); return timers.length; }, clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
    performance: { now: () => nowMs },
    innerWidth: 1200, innerHeight: 800,
    CSS: { escape: s => s },
  };
  const navigate = path => { navCalls.push(path); };
  const start = () => vm.runInNewContext(source, sandbox)(navigate, runOpts);
  return {
    start, makeEl, doc, win, body, store, navCalls, popoutCalls, observers,
    get activeListeners() { return activeListeners; },
    failSetItem(times = 1) { failNextSet = times; },
    setStorageDown(on) { storageDown = !!on; },
    setComputed(o) { computedOverride = o; },
    advanceTime(ms) { nowMs += ms; },
    frame() {
      const callbacks = [...frames.values()];
      frames.clear();
      for (const fn of callbacks) fn(nowMs);
    },
    triggerMutation(target) {
      const t = target || doc.querySelector('[data-cx-region="sidebar"]') || body;
      for (const o of observers) if (o.live) o.cb([{ type: 'childList', target: t }]);
      const q = timers.splice(0);
      for (const fn of q) fn();
    },
    dispatchWindow(ev) {
      for (const h of winEm._entries(ev.type, false)) h.fn(ev);
    },
    setWebSession(s) { activeWebSession = s; },
    emitWebTree(t) { webTreeCb?.(t); },
    triggerWebChange() { webSessionCb?.(); },
  };
}

test('Windows uses Ctrl+1–9 for tab switching and labels the shortcut accordingly', () => {
  const env = createStrictEnv({ platform: 'Win32', initialStore: {
    'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 't1', title: 'One' }, { id: 't2', title: 'Two' }]),
  } });
  addDeskProject(env, 'proj-a', 'Alpha', [['t1', 'One', true], ['t2', 'Two', false]]);
  const dispose = env.start();
  try {
    const bar = env.doc.querySelector('#ruoyu-chat-tabs');
    env.body.dispatchEvent({ type: 'keydown', key: '2', code: 'Digit2', ctrlKey: true, bubbles: true });
    assert.equal(bar.querySelector('.rt-active')?.dataset.id, 't2');
    env.body.dispatchEvent({ type: 'keydown', key: '1', code: 'Digit1', metaKey: true, bubbles: true });
    assert.equal(bar.querySelector('.rt-active')?.dataset.id, 't2');
    bar.querySelector('.rt-settings').click();
    assert.match(env.doc.querySelector('#ruoyu-chat-tabs-prefs').textContent, /Ctrl\+1–Ctrl\+9 shortcuts/);
  } finally { dispose(); }
});

// ---- Pure function tests ----
test('parsePrefs returns defaults on missing or malformed input and validates every field', () => {
  const defaults = {
    groupByProject: false,
    showAgentIcons: true,
    shortcuts: true,
    dragToPopout: true,
    language: 'auto',
  };
  eq(m.DEFAULT_PREFS, defaults);
  eq(m.parsePrefs(null), defaults);
  eq(m.parsePrefs(''), defaults);
  eq(m.parsePrefs('{bad json'), defaults);
  eq(m.parsePrefs('[]'), defaults);
  eq(m.parsePrefs('"hello"'), defaults);
  eq(m.parsePrefs('42'), defaults);
  eq(m.parsePrefs(JSON.stringify({
    groupByProject: true, showAgentIcons: 'no', shortcuts: false, dragToPopout: 0, language: 'zh-CN', unknown: 123,
  })), {
    groupByProject: true, showAgentIcons: true, shortcuts: false, dragToPopout: true, language: 'zh-CN',
  });
  eq(m.parsePrefs(JSON.stringify({ language: 'xx-YY' })).language, 'auto');
  eq(m.parsePrefs(JSON.stringify({ language: 'ja' })).language, 'ja');
});

test('pickLang follows app language on auto and overrides when a valid language is chosen', () => {
  assert.equal(m.pickLang('en-US', 'auto'), 'en');
  assert.equal(m.pickLang('zh-CN', 'auto'), 'zh-CN');
  assert.equal(m.pickLang('zh-TW', 'auto'), 'zh-TW');
  assert.equal(m.pickLang('zh-Hant-HK', 'auto'), 'zh-TW');
  assert.equal(m.pickLang('pt-BR', 'auto'), 'pt');
  assert.equal(m.pickLang('pt-PT', 'auto'), 'pt-PT');
  assert.equal(m.pickLang('sv-SE', 'auto'), 'en');
  assert.equal(m.pickLang('en-US', 'zh-CN'), 'zh-CN');
  assert.equal(m.pickLang('zh-CN', 'en'), 'en');
  assert.equal(m.pickLang('fr-FR', 'invalid'), 'fr');
});

function remoteWsId(hostId, projectId) {
  const b64 = Buffer.from(JSON.stringify([hostId, projectId]), 'utf8')
    .toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `remote-workspace:${b64}`;
}

test('restoreCollapsedProjects keeps valid boolean entries (including >300 char full IDs) and ignores bad data', () => {
  const longId = remoteWsId('remote-peer:host-1', 'p'.repeat(425));
  eq(m.restoreCollapsedProjects(null), {});
  eq(m.restoreCollapsedProjects('not json'), {});
  eq(m.restoreCollapsedProjects('["a"]'), {});
  eq(m.restoreCollapsedProjects(JSON.stringify({
    'ws-1': true, 'ws-2': false, [longId]: true, '': true, bad: 'yes',
  })), { 'ws-1': true, 'ws-2': false, [longId]: true });
});

test('isRemoteFallbackWorkspaceId identifies remote [hostId, null] fallback containers and ignores real projects', () => {
  assert.equal(m.isRemoteFallbackWorkspaceId(remoteWsId('remote-peer:abc', null)), true);
  assert.equal(m.isRemoteFallbackWorkspaceId(remoteWsId('remote-ssh:中文主机', null)), true);
  assert.equal(m.isRemoteFallbackWorkspaceId(remoteWsId('remote-peer:abc', 'proj-1')), false);
  assert.equal(m.isRemoteFallbackWorkspaceId(remoteWsId('remote-peer:abc', 'p'.repeat(425))), false);
  assert.equal(m.isRemoteFallbackWorkspaceId(remoteWsId('remote-peer:abc', '')), false);
  assert.equal(m.isRemoteFallbackWorkspaceId('ws-1'), false);
  assert.equal(m.isRemoteFallbackWorkspaceId('remote-workspace:not-valid!!!'), false);
  assert.equal(m.isRemoteFallbackWorkspaceId('remote-workspace:e30'), false);
  assert.equal(m.isRemoteFallbackWorkspaceId(null), false);
});

test('projectFromWebSession preserves full long IDs, treats workspaceId: null and remote fallback IDs as explicit ungrouped', () => {
  const longId = remoteWsId('remote-peer:host-1', 'x'.repeat(400) + '-A');
  const fallbackId = remoteWsId('remote-peer:host-1', null);
  const names = new Map([['ws-1', 'My Workspace'], [longId, 'Long Remote']]);
  // Explicit null workspaceId with cwd -> null (explicitly ungrouped, never falls back to cwd!).
  assert.equal(m.projectFromWebSession({ id: 't1', workspaceId: null, cwd: '/Users/a/repo', isBlank: false }, names), null);
  // Remote unmatched fallback workspaceId -> null even with cwd!
  assert.equal(m.projectFromWebSession({ id: 't1r', workspaceId: fallbackId, cwd: '/remote/work', isBlank: false }, names), null);
  // Known workspaceId uses sidebar label and workspaceId as unified key.
  eq(m.projectFromWebSession({ id: 't2', workspaceId: 'ws-1', cwd: '/Users/a/other', isBlank: false }, names),
    { key: 'ws-1', name: 'My Workspace' });
  // Long (>300 char) workspaceId is NOT truncated.
  eq(m.projectFromWebSession({ id: 't2l', workspaceId: longId, cwd: null, isBlank: false }, names),
    { key: longId, name: 'Long Remote' });
  // Unrendered workspaceId falls back to cwd basename ONLY for display name, still keyed by workspaceId!
  eq(m.projectFromWebSession({ id: 't3', workspaceId: 'ws-2', cwd: '/Users/a/fallback-repo/', isBlank: false }, names),
    { key: 'ws-2', name: 'fallback-repo' });
  // No sidebar label and no cwd -> returns { key, name: '' } so ID change evicts stale membership and renders flat until labeled.
  eq(m.projectFromWebSession({ id: 't4', workspaceId: 'ws-3', cwd: null, isBlank: false }, names),
    { key: 'ws-3', name: '' });
  // Drafts have the same workspace metadata as saved sessions.
  eq(m.projectFromWebSession({ id: 'draft-1', workspaceId: 'ws-1', cwd: '/a/b', isBlank: true }, names),
    { key: 'ws-1', name: 'My Workspace' });
  assert.equal(m.projectFromWebSession({ id: 'draft-1', cwd: '/a/b', isBlank: true }, names), undefined);
});

test('visibleOrder and groupHeadsByProject keep tabs untouched, follow visual order for ⌘1-⌘9 and close-next, and summarize collapsed projects', () => {
  const lineage = L({ a1: 'a', d1: 'd' });
  const tabs = m.arrange(T(
    { id: 'a', title: 'A', status: 'done' },
    { id: 'a1', title: 'A1', status: 'waiting' },
    { id: 'b', title: 'B', status: 'running' },
    { id: 'd', title: 'D' },
    { id: 'd1', title: 'D1', status: 'error' },
    { id: 'group:r1', title: 'Group Chat' },
    { id: 'draft-1', title: '', draft: true },
  ), lineage);
  const snapshot = plain(tabs);
  const entries = m.shown(tabs, lineage, 'b', () => false);
  const heads = entries.filter(e => e.head);
  const projMap = new Map([
    ['a', { key: 'p1', name: 'alpha' }],
    ['d', { key: 'p1', name: 'alpha' }],
    ['group:r1', { key: 'p1', name: 'alpha' }],
  ]);
  const res = m.groupHeadsByProject(heads, tabs, id => projMap.get(id) || null, () => false, 'b', lineage);
  eq(tabs, snapshot);
  eq(ids(res.visibleHeads), ['a', 'd', 'b', 'group:r1', 'draft-1']);
  // Visible order puts d next to a, so closing a picks d (not b from underlying storage order!).
  const order = m.visibleOrder(res.visibleHeads, entries);
  assert.equal(m.pickNext(order, new Set(['a', 'a1']), 'a', lineage, new Set(['d', 'b'])), 'd');
  assert.equal(m.shortcutTarget(res.visibleHeads, '1'), 'a');
  assert.equal(m.shortcutTarget(res.visibleHeads, '2'), 'd');
  assert.equal(m.shortcutTarget(res.visibleHeads, '3'), 'b');
  // Collapsed project hides items, shows count & urgent status across subthreads, marks active.
  const collapsed = m.groupHeadsByProject(heads, tabs, id => projMap.get(id) || null, k => k === 'p1', 'a1', lineage);
  assert.equal(collapsed.blocks[0].collapsed, true);
  assert.equal(collapsed.blocks[0].count, 2);
  assert.equal(collapsed.blocks[0].summary, 'waiting');
  assert.equal(collapsed.blocks[0].active, true);
  eq(ids(collapsed.visibleHeads), ['b', 'group:r1', 'draft-1']);
});

test('applyDrop supports in-project subset reorder and move-one preserves other tabs underlying relative order (A1,B1,A2,U,B2)', () => {
  const lineage = L({ a2s: 'a2', u1s: 'u1' });
  const tabs = m.arrange(T('a1', 'b1', 'a2', 'a2s', 'u1', 'u1s', 'b2'), lineage);
  // Reorder inside Project A without disturbing b1, u1, b2.
  const subPlan = { kind: 'subset', units: [['a1'], ['a2']], from: 1, lo: 0, hi: 1 };
  eq(ids(m.applyDrop(tabs, lineage, subPlan, 0)), ['a2', 'a2s', 'b1', 'a1', 'u1', 'u1s', 'b2']);
  // Visual blocks: [ProjA(a1, a2), ProjB(b1, b2), u1]. Drag u1 to front -> ONLY u1(+u1s) moves!
  const blockPlan = { kind: 'move-one', units: [['a1', 'a2'], ['b1', 'b2'], ['u1']], from: 2, lo: 0, hi: 2 };
  // Underlying order of a1, b1, a2, b2 stays strictly preserved (a2 does NOT jump before b1!).
  eq(ids(m.applyDrop(tabs, lineage, blockPlan, 0)), ['u1', 'u1s', 'a1', 'b1', 'a2', 'a2s', 'b2']);
  // Drag u1 between ProjA and ProjB (to = 1, before ProjB's earliest root b1):
  eq(ids(m.applyDrop(tabs, lineage, blockPlan, 1)), ['a1', 'u1', 'u1s', 'b1', 'a2', 'a2s', 'b2']);
  // Drag u1 from front back to end:
  const fromFront = m.arrange(T('u1', 'u1s', 'a1', 'b1', 'a2', 'a2s', 'b2'), lineage);
  const toEndPlan = { kind: 'move-one', units: [['u1'], ['a1', 'a2'], ['b1', 'b2']], from: 0, lo: 0, hi: 2 };
  eq(ids(m.applyDrop(fromFront, lineage, toEndPlan, 2)), ['a1', 'b1', 'a2', 'a2s', 'b2', 'u1', 'u1s']);
});

test('stored never writes project metadata into tabs storage (same schema as 1.9.0)', () => {
  eq(m.stored({ id: 't1', title: 'T1', agent: 'codex', parent: 'p1', project: { key: 'k', name: 'n' } }),
    { id: 't1', title: 'T1', agent: 'codex', parent: 'p1' });
});

// ---- End-to-end strict-DOM tests across all 3 hosts (injector, ext, web) ----
function addDeskProject(env, projectId, label, threads) {
  const { makeEl, body } = env;
  const pRow = makeEl('div');
  pRow.setAttribute('data-app-action-sidebar-project-row', '');
  pRow.setAttribute('data-app-action-sidebar-project-id', projectId);
  pRow.setAttribute('data-app-action-sidebar-project-label', label);
  const pList = makeEl('div');
  pList.setAttribute('data-app-action-sidebar-project-list-id', projectId);
  for (const [id, title, active] of threads) {
    const r = makeEl('div');
    r.setAttribute('data-app-action-sidebar-thread-row', '');
    r.setAttribute('data-app-action-sidebar-thread-id', 'local:' + id);
    r.setAttribute('data-app-action-sidebar-thread-title', title);
    if (active) r.setAttribute('data-app-action-sidebar-thread-active', 'true');
    pList.append(r);
  }
  body.append(pRow, pList);
  return { pRow, pList };
}

function addDeskSection(env, heading, threads) {
  const { makeEl, body } = env;
  const sec = makeEl('div');
  sec.setAttribute('data-app-action-sidebar-section', '');
  sec.setAttribute('data-app-action-sidebar-section-heading', heading);
  sec.setAttribute('aria-label', heading);
  for (const [id, title] of threads) {
    const r = makeEl('div');
    r.setAttribute('data-app-action-sidebar-thread-row', '');
    r.setAttribute('data-app-action-sidebar-thread-id', 'local:' + id);
    r.setAttribute('data-app-action-sidebar-thread-title', title);
    sec.append(r);
  }
  body.append(sec);
  return sec;
}

function addWebWorkspace(env, workspaceId, label, sessions, { expanded = true } = {}) {
  const { makeEl, doc } = env;
  const sidebar = doc.querySelector('[data-cx-region="sidebar"]');
  const grp = makeEl('div');
  grp.setAttribute('data-sidebar-group', workspaceId);
  if (workspaceId) {
    const pRow = makeEl('div');
    pRow.setAttribute('data-row-key', 'workspace:' + workspaceId);
    pRow.setAttribute('data-workspace-drag-row', workspaceId);
    pRow.setAttribute('aria-expanded', String(expanded));
    const slot = makeEl('span'); slot.append(makeEl('svg'));
    const txt = makeEl('span');
    const titleSpan = makeEl('span'); titleSpan.textContent = label;
    txt.append(titleSpan);
    pRow.append(slot, txt);
    grp.append(pRow);
  }
  const sWrap = makeEl('div');
  for (const s of sessions) {
    const r = makeEl('div');
    // Match CodexHost WorkspaceBrowser.tsx#L1348-L1353: ungrouped bucket (workspaceId === "") uses `recent:<id>`.
    r.setAttribute('data-row-key', (workspaceId ? 'session:' : 'recent:') + s.id);
    if (s.parent) r.setAttribute('data-thread-parent', s.parent);
    r.setAttribute('data-thread-depth', s.parent ? '1' : '0');
    const tSpan = makeEl('span'); tSpan.setAttribute('data-session-title', ''); tSpan.textContent = s.title;
    r.append(tSpan);
    if (s.agent) { const h = makeEl('span'); h.setAttribute('data-harness-id', s.agent); r.append(h); }
    sWrap.append(r);
  }
  grp.append(sWrap);
  sidebar.append(grp);
  return grp;
}

for (const host of ['injector', 'ext', 'web']) {
  test(`Blocking 1 + 3-host lifecycle (${host}): strict insertBefore group toggle round-trip, shortcuts, and clean dispose`, () => {
    const initialTabs = JSON.stringify([
      { id: 't1', title: 'One' },
      { id: 't2', title: 'Two' },
      { id: 't3', title: 'Three' },
    ]);
    const env = createStrictEnv({ host, initialStore: { 'ruoyu-horizontal-tabs:v1': initialTabs } });
    if (host === 'web') {
      addWebWorkspace(env, 'ws-a', 'Alpha', [{ id: 't1', title: 'One' }, { id: 't3', title: 'Three' }]);
      addWebWorkspace(env, '', '', [{ id: 't2', title: 'Two' }]);
      env.setWebSession({ id: 't1', title: 'One', workspaceId: 'ws-a', cwd: '/a', isBlank: false, isRemote: false, running: false });
    } else {
      addDeskProject(env, 'proj-a', 'Alpha', [['t1', 'One', true], ['t3', 'Three', false]]);
      addDeskSection(env, 'Pinned', [['t2', 'Two']]);
    }
    const dispose = env.start();
    try {
      const bar = env.doc.querySelector('#ruoyu-chat-tabs');
      const list = bar.querySelector('.rt-list');
      const prefsEl = env.doc.querySelector('#ruoyu-chat-tabs-prefs');
      const settingsBtn = bar.querySelector('.rt-settings');
      const actions = bar.querySelector('.rt-actions');
      // Settings button sits left of + with outline duck SVG and no visible text.
      assert.equal(actions.children[0], settingsBtn);
      assert.ok(actions.children[1].classList.contains('rt-add'));
      assert.match(settingsBtn.innerHTML, /fill="none"/);
      assert.match(settingsBtn.innerHTML, /stroke="currentColor"/);
      assert.equal(settingsBtn.textContent, '');
      // Default: groupByProject is OFF -> flat [t1, t2, t3] and tabs storage has no project field.
      eq(list.children.map(c => c.dataset.id), ['t1', 't2', 't3']);
      const savedBefore = JSON.parse(env.store.get('ruoyu-horizontal-tabs:v1'));
      assert.ok(savedBefore.every(t => !('project' in t)));
      // Open panel -> check showAgentIcons visibility (hidden in standalone injector, shown in ext & web).
      settingsBtn.click();
      assert.equal(prefsEl.hidden, false);
      assert.equal(prefsEl.getAttribute('role'), 'dialog');
      const agentRow = prefsEl.querySelector('#rt-pref-showAgentIcons').parentElement;
      assert.equal(agentRow.hidden, host === 'injector');
      // Enable groupByProject (first tab t1 belongs to Alpha -> triggers Blocking 1 path under strict insertBefore!).
      const groupInput = prefsEl.querySelector('#rt-pref-groupByProject');
      groupInput.checked = true;
      groupInput.dispatchEvent({ type: 'change', bubbles: true });
      assert.equal(list.children.length, 2);
      assert.ok(list.children[0].classList.contains('rt-proj-group'));
      assert.equal(list.children[0].querySelector('.rt-proj-name').textContent, 'Alpha');
      eq(list.children[0].children.slice(1).map(c => c.dataset.id), ['t1', 't3']);
      assert.equal(list.children[1].dataset.id, 't2');
      // Close panel with Esc -> returns focus to settingsBtn.
      prefsEl.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
      assert.equal(prefsEl.hidden, true);
      assert.ok(env.doc.activeElement === settingsBtn);
      // ⌘2 follows on-screen Row 1 order (t3, not t2!).
      env.navCalls.length = 0;
      env.body.dispatchEvent({ type: 'keydown', key: '2', code: 'Digit2', metaKey: true, bubbles: true });
      assert.equal(bar.querySelector('.rt-active')?.dataset.id, 't3');
      if (host === 'web') assert.equal(env.navCalls.at(-1), 't3');
      // Disabling shortcuts suppresses ⌘1–⌘9 immediately.
      settingsBtn.click();
      const scInput = prefsEl.querySelector('#rt-pref-shortcuts');
      scInput.checked = false;
      scInput.dispatchEvent({ type: 'change', bubbles: true });
      prefsEl.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
      env.body.dispatchEvent({ type: 'keydown', key: '1', code: 'Digit1', metaKey: true, bubbles: true });
      assert.equal(bar.querySelector('.rt-active')?.dataset.id, 't3');
      // Disabling dragToPopout prevents dragging a tab off the bar from popping out a new window.
      settingsBtn.click();
      const popInput = prefsEl.querySelector('#rt-pref-dragToPopout');
      popInput.checked = false;
      popInput.dispatchEvent({ type: 'change', bubbles: true });
      prefsEl.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
      const t2Item = list.children[1];
      t2Item.setRect({ left: 260, top: 0, width: 100, height: 28 });
      env.popoutCalls.length = 0;
      t2Item.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 9, clientX: 300, clientY: 14, bubbles: true });
      t2Item.dispatchEvent({ type: 'pointermove', buttons: 1, pointerId: 9, clientX: 300, clientY: 200, screenX: 300, screenY: 200, bubbles: true });
      t2Item.dispatchEvent({ type: 'pointerup', pointerId: 9, clientX: 300, clientY: 200, bubbles: true });
      assert.equal(env.popoutCalls.length, 0);
      // Toggle groupByProject OFF -> immediately returns to flat [t1, t2, t3] without NotFoundError.
      settingsBtn.click();
      groupInput.checked = false;
      groupInput.dispatchEvent({ type: 'change', bubbles: true });
      eq(list.children.map(c => c.dataset.id), ['t1', 't2', 't3']);
      // Toggle back ON once more to verify repeated round-trips.
      groupInput.checked = true;
      groupInput.dispatchEvent({ type: 'change', bubbles: true });
      eq(list.children[0].children.slice(1).map(c => c.dataset.id), ['t1', 't3']);
    } finally {
      dispose();
    }
    // Dispose removes all owned DOM nodes and cleans up all window/document listeners via AbortSignal.
    assert.equal(env.doc.querySelector('#ruoyu-chat-tabs'), null);
    assert.equal(env.doc.querySelector('#ruoyu-chat-tabs-prefs'), null);
    assert.equal(env.activeListeners, 0);
  });
}

test('Blocking 2 (Desktop): same-name projects keep distinct IDs, sidebar sections ignored, and real inner archiveGroup fiber hierarchy works without project header row', () => {
  const initialTabs = JSON.stringify([
    { id: 't1', title: 'App One' },
    { id: 't2', title: 'App Two' },
    { id: 't3', title: 'Pinned Chat' },
    { id: 't4', title: 'Fiber Only' },
    { id: 't5', title: 'Wrong Fiber ID' },
  ]);
  const env = createStrictEnv({
    host: 'ext',
    initialStore: {
      'ruoyu-horizontal-tabs:v1': initialTabs,
      'ruoyu-horizontal-tabs:v1:prefs': JSON.stringify({ groupByProject: true }),
    },
  });
  // Two distinct projects sharing the exact same display label "app".
  addDeskProject(env, 'proj-1', 'app', [['t1', 'App One', true]]);
  addDeskProject(env, 'proj-2', 'app', [['t2', 'App Two', false]]);
  // A sidebar section with aria-label="Favorites" must NEVER become a project!
  addDeskSection(env, 'Favorites', [['t3', 'Pinned Chat']]);
  // Real asar component hierarchy (951485.d18754857a.js @198920): NO project header row mounted,
  // outer div[data-app-action-sidebar-project-list-id] wraps inner list component holding archiveGroup,
  // which wraps the thread row (so rowFiber.return -> innerListFiber -> outerListDivFiber).
  const outerList = env.makeEl('div');
  outerList.setAttribute('data-app-action-sidebar-project-list-id', 'proj-fiber');
  const t4Row = env.makeEl('div');
  t4Row.setAttribute('data-app-action-sidebar-thread-row', '');
  t4Row.setAttribute('data-app-action-sidebar-thread-id', 'local:t4');
  t4Row.setAttribute('data-app-action-sidebar-thread-title', 'Fiber Only');
  const outerListFiber = { stateNode: outerList, memoizedProps: {}, return: null };
  const innerListFiber = {
    stateNode: null,
    memoizedProps: { archiveGroup: { kind: 'codex-project', id: 'proj-fiber', label: 'Fiber Project' } },
    return: outerListFiber,
  };
  t4Row.__reactFiber$test = { stateNode: t4Row, memoizedProps: {}, return: innerListFiber };
  outerList.append(t4Row);
  env.body.append(outerList);
  // Mismatched archiveGroup.id must be rejected even inside a project list container.
  const badList = env.makeEl('div');
  badList.setAttribute('data-app-action-sidebar-project-list-id', 'proj-bad');
  const t5Row = env.makeEl('div');
  t5Row.setAttribute('data-app-action-sidebar-thread-row', '');
  t5Row.setAttribute('data-app-action-sidebar-thread-id', 'local:t5');
  t5Row.setAttribute('data-app-action-sidebar-thread-title', 'Wrong Fiber ID');
  t5Row.__reactFiber$test = {
    stateNode: t5Row,
    memoizedProps: {},
    return: {
      stateNode: null,
      memoizedProps: { archiveGroup: { kind: 'codex-project', id: 'proj-other', label: 'Wrong' } },
      return: { stateNode: badList, memoizedProps: {}, return: null },
    },
  };
  badList.append(t5Row);
  env.body.append(badList);
  const dispose = env.start();
  try {
    const list = env.doc.querySelector('#ruoyu-chat-tabs .rt-list');
    // proj-1, proj-2, t3 (ungrouped), proj-fiber (from inner archiveGroup fiber), t5 (ungrouped: id mismatch).
    assert.equal(list.children.length, 5);
    assert.equal(list.children[0].dataset.project, 'proj-1');
    assert.equal(list.children[1].dataset.project, 'proj-2');
    assert.equal(list.children[2].dataset.id, 't3');
    assert.equal(list.children[3].dataset.project, 'proj-fiber');
    assert.equal(list.children[3].querySelector('.rt-proj-name').textContent, 'Fiber Project');
    assert.equal(list.children[4].dataset.id, 't5');
  } finally {
    dispose();
  }
});

test('Blocking 3 & 4 (Web): recent rows are unknown (alongside project, parent-ws fold, pagination), API ID change without label evicts old group and renders flat, workspaceId:null ungroups, and collapsing a project hides the island until it opens again', () => {
  const initialTabs = JSON.stringify([
    { id: 'p1', title: 'Parent' },
    { id: 's1', title: 'Child', parent: 'p1' },
    { id: 'x1', title: 'Custom Section Thread' },
    { id: 'c1', title: 'Nested Child WS Thread' },
  ]);
  const env = createStrictEnv({
    host: 'web',
    initialStore: {
      'ruoyu-horizontal-tabs:v1': initialTabs,
      'ruoyu-horizontal-tabs:v1:prefs': JSON.stringify({ groupByProject: true }),
      'ruoyu-horizontal-tabs:v1:groups': JSON.stringify({ p1: true }),
    },
  });
  const sidebar = env.doc.querySelector('[data-cx-region="sidebar"]');
  // Scenario A: Recent (data-sidebar-group="") appears BEFORE workspace groups with the same threads.
  const recentBefore = addWebWorkspace(env, '', '', [
    { id: 'p1', title: 'Parent' },
    { id: 'c1', title: 'Nested Child WS Thread' },
  ]);
  const wsAlpha = addWebWorkspace(env, 'ws-alpha', 'Alpha', [
    { id: 'p1', title: 'Parent' },
    { id: 's1', title: 'Child', parent: 'p1' },
  ]);
  // Nested workspace: ws-parent wraps ws-child (matching WorkspaceBrowser.tsx nested workspace groups).
  const wsParent = addWebWorkspace(env, 'ws-parent', 'Parent WS', []);
  const wsChild = addWebWorkspace(env, 'ws-child', 'Child WS', [
    { id: 'c1', title: 'Nested Child WS Thread' },
  ]);
  wsChild.remove();
  wsParent.append(wsChild);
  // Custom section (like PinnedSection.tsx) carries role="group" + aria-label, outside [data-sidebar-group].
  const customSec = env.makeEl('div');
  customSec.setAttribute('role', 'group');
  customSec.setAttribute('aria-label', 'My Custom Section');
  customSec.setAttribute('data-sidebar-custom-section', 'sec-1');
  const xRow = env.makeEl('div');
  xRow.setAttribute('data-row-key', 'session:x1');
  const xTitle = env.makeEl('span'); xTitle.setAttribute('data-session-title', ''); xTitle.textContent = 'Custom Section Thread';
  xRow.append(xTitle);
  customSec.append(xRow);
  sidebar.append(customSec);
  env.setWebSession({ id: 's1', title: 'Child', workspaceId: 'ws-alpha', cwd: '/alpha', isBlank: false, isRemote: false, running: false });
  const dispose = env.start();
  try {
    const bar = env.doc.querySelector('#ruoyu-chat-tabs');
    const list = bar.querySelector('.rt-list');
    const subBar = bar.querySelector('#ruoyu-chat-tabs-sub');
    // Scenario A verified: p1 in Alpha (despite Recent appearing first), x1 ungrouped (custom section), c1 in Child WS; Row 2 shows s1.
    assert.equal(list.children.length, 3);
    assert.equal(list.children[0].dataset.project, 'ws-alpha');
    assert.equal(list.children[1].dataset.id, 'x1');
    assert.equal(list.children[2].dataset.project, 'ws-child');
    assert.equal(subBar.hidden, false);
    // Collapsing Alpha while child s1 is active folds the parent tab away, and the island with it.
    const subOpen = subBar.querySelector('.rt-open');
    subOpen.focus();
    const projHead = list.children[0].querySelector('.rt-proj-head');
    projHead.click();
    assert.ok(list.children[0].classList.contains('rt-proj-collapsed'));
    assert.equal(subBar.hidden, true);
    assert.equal(bar.dataset.island, undefined);
    // ArrowDown on the collapsed project's header does not reach into the hidden island.
    projHead.focus();
    projHead.dispatchEvent({ type: 'keydown', key: 'ArrowDown', bubbles: true });
    assert.ok(env.doc.activeElement === projHead);
    // Expanding Alpha brings the island back as the group was (:groups still says expanded).
    projHead.click();
    assert.equal(subBar.hidden, false);
    assert.equal(JSON.parse(env.store.get('ruoyu-horizontal-tabs:v1:groups')).p1, true);
    projHead.click();
    assert.equal(subBar.hidden, true);

    // Scenario B (parent workspace folded) + Scenario C (project row paginated out while workspace stays expanded):
    // 1. Fold ws-parent -> ws-child (and its session:c1 row) disappears from DOM completely while recent:c1 stays in Recent!
    // 2. Paginate p1 out of expanded ws-alpha -> ws-alpha stays expanded with no session:p1 row while recent:p1 stays in Recent!
    // 3. Also test Recent appearing AFTER workspace groups.
    recentBefore.remove();
    wsAlpha.remove();
    wsParent.remove();
    addWebWorkspace(env, 'ws-alpha', 'Alpha', []); // expanded, p1 paginated out
    addWebWorkspace(env, 'ws-parent', 'Parent WS', [], { expanded: false }); // parent folded, ws-child unmounted
    addWebWorkspace(env, '', '', [{ id: 'p1', title: 'Parent' }, { id: 'c1', title: 'Nested Child WS Thread' }]);
    env.setWebSession({ id: 'x1', title: 'Custom Section Thread', workspaceId: null, cwd: '/x', isBlank: false, isRemote: false, running: false });
    env.triggerWebChange();
    env.triggerMutation();
    // Neither p1 nor c1 may drop out of their workspaces!
    assert.equal(list.children.length, 3);
    assert.equal(list.children[0].dataset.project, 'ws-alpha');
    assert.equal(list.children[1].dataset.id, 'x1');
    assert.equal(list.children[2].dataset.project, 'ws-child');

    // Scenario D: API confirms p1 moved to a NEW workspaceId ('ws-new') whose title is NOT yet known (no header, cwd: null).
    // Even though ws-alpha is folded in the bar, p1 MUST immediately leave ws-alpha and render flat!
    env.setWebSession({ id: 'p1', title: 'Parent', workspaceId: 'ws-new', cwd: null, isBlank: false, isRemote: false, running: false });
    env.triggerWebChange();
    env.triggerMutation();
    assert.equal(list.children.length, 3);
    assert.equal(list.children[0].dataset.id, 'p1');
    assert.equal(list.children[1].dataset.id, 'x1');
    assert.equal(list.children[2].dataset.project, 'ws-child');
    // Once ws-new's header appears in the sidebar, p1 immediately groups under ws-new!
    addWebWorkspace(env, 'ws-new', 'Gamma', []);
    env.triggerMutation();
    assert.equal(list.children.length, 3);
    assert.equal(list.children[0].dataset.project, 'ws-new');
    assert.equal(list.children[0].querySelector('.rt-proj-name').textContent, 'Gamma');
    // Explicit workspaceId: null on active session (even with cwd) ungroups p1 immediately!
    env.setWebSession({ id: 'p1', title: 'Parent', workspaceId: null, cwd: '/gamma', isBlank: false, isRemote: false, running: false });
    env.triggerWebChange();
    env.triggerMutation();
    assert.equal(list.children[0].dataset.id, 'p1');
  } finally {
    dispose();
  }
});

test('Web drafts follow the active workspace without saving or passing it on to another thread', () => {
  const key = 'ruoyu-horizontal-tabs:v1';
  const env = createStrictEnv({ host: 'web', initialStore: {
    [key]: JSON.stringify(T('a', 'b')),
    [key + ':prefs']: JSON.stringify({ groupByProject: true }),
    [key + ':projects']: JSON.stringify({ beta: true }),
  } });
  addWebWorkspace(env, 'alpha', 'Alpha', T('a'));
  addWebWorkspace(env, 'beta', 'Beta', T('b'));
  const draft = { id: 'draft-1', isBlank: true, cwd: '/beta' };
  env.setWebSession(draft);
  const dispose = env.start();
  try {
    const list = env.doc.querySelector('.rt-list');
    const update = session => {
      env.setWebSession(session);
      env.triggerWebChange();
      env.triggerMutation();
    };
    const active = () => list.querySelector('.rt-active');
    assert.equal(active().parentElement, list);
    update({ ...draft, workspaceId: 'beta' });
    assert.equal(active().parentElement.dataset.project, 'beta');
    assert.equal(active().dataset.id, draft.id);
    assert.equal(active().querySelector('.rt-open').getAttribute('aria-label'), 'New chat');
    assert.deepEqual(ids(JSON.parse(env.store.get(key))), ['a', 'b']);
    update({ ...draft, workspaceId: null });
    assert.equal(active().parentElement, list);
    update({ ...draft, id: 'draft-2', workspaceId: 'alpha' });
    assert.equal(active().parentElement.dataset.project, 'alpha');
    update({ id: 'saved', workspaceId: 'beta', isBlank: false, title: 'Sent' });
    assert.equal(active().parentElement.dataset.project, 'beta');
    assert.deepEqual(ids(JSON.parse(env.store.get(key))), ['a', 'b', 'saved']);
    update({ ...draft, workspaceId: 'alpha' });
    update({ id: 'a', workspaceId: 'alpha', isBlank: false });
    assert.equal(list.querySelectorAll('.rt-item').length, 3);
    update({ ...draft, workspaceId: 'alpha' });
    update({ ...draft, workspaceId: 'alpha', isBlank: false, title: 'Sent in place' });
    assert.equal(JSON.parse(env.store.get(key)).at(-1).title, 'Sent in place');
  } finally { dispose(); }
});

test('Blocking 3 (Web): >300-char remote workspace IDs never collide, and remote fallback [hostId, null] stays ungrouped in DOM and API', () => {
  const sharedPrefix = 'project/' + 'a'.repeat(350) + '/';
  const longA = remoteWsId('remote-peer:devbox', sharedPrefix + 'alpha');
  const longB = remoteWsId('remote-peer:devbox', sharedPrefix + 'beta');
  const longC = remoteWsId('remote-peer:devbox', sharedPrefix + 'gamma');
  const fallbackWs = remoteWsId('remote-peer:devbox', null);
  assert.ok(longA.length > 425 && longB.length > 425 && longA.slice(0, 300) === longB.slice(0, 300));
  const initialTabs = JSON.stringify([
    { id: 'ra', title: 'Remote A' },
    { id: 'rb', title: 'Remote B' },
    { id: 'rf1', title: 'Remote Unmatched 1' },
    { id: 'rf2', title: 'Remote Unmatched 2' },
  ]);
  const env = createStrictEnv({
    host: 'web',
    initialStore: {
      'ruoyu-horizontal-tabs:v1': initialTabs,
      'ruoyu-horizontal-tabs:v1:prefs': JSON.stringify({ groupByProject: true }),
    },
  });
  addWebWorkspace(env, longA, 'Remote Alpha', [{ id: 'ra', title: 'Remote A' }]);
  addWebWorkspace(env, longB, 'Remote Beta', [{ id: 'rb', title: 'Remote B' }]);
  // Remote fallback ("unmatched") container holds two session: rows — MUST NOT group them together!
  addWebWorkspace(env, fallbackWs, 'Devbox', [
    { id: 'rf1', title: 'Remote Unmatched 1' },
    { id: 'rf2', title: 'Remote Unmatched 2' },
  ]);
  env.setWebSession({ id: 'ra', title: 'Remote A', workspaceId: longA, cwd: '/srv/alpha', isBlank: false, isRemote: true, running: false });
  const dispose = env.start();
  try {
    const list = env.doc.querySelector('#ruoyu-chat-tabs .rt-list');
    // longA and longB are TWO distinct groups; rf1 and rf2 stay ungrouped (flat)!
    assert.equal(list.children.length, 4);
    assert.equal(list.children[0].dataset.project, longA);
    assert.equal(list.children[1].dataset.project, longB);
    assert.equal(list.children[2].dataset.id, 'rf1');
    assert.equal(list.children[3].dataset.id, 'rf2');
    // Collapsing longA stores full untruncated ID and does NOT collapse longB!
    list.children[0].querySelector('.rt-proj-head').click();
    assert.ok(list.children[0].classList.contains('rt-proj-collapsed'));
    assert.ok(!list.children[1].classList.contains('rt-proj-collapsed'));
    assert.equal(JSON.parse(env.store.get('ruoyu-horizontal-tabs:v1:projects'))[longA], true);
    // API switches ra from longA to longC (shares 300-char prefix, no label yet) -> MUST leave longA and render flat!
    env.setWebSession({ id: 'ra', title: 'Remote A', workspaceId: longC, cwd: null, isBlank: false, isRemote: true, running: false });
    env.triggerWebChange();
    env.triggerMutation();
    assert.equal(list.children[0].dataset.id, 'ra');
    // API switches rb from longB to remote fallback workspace -> MUST ungroup rb immediately even with cwd!
    env.setWebSession({ id: 'rb', title: 'Remote B', workspaceId: fallbackWs, cwd: '/srv/beta', isBlank: false, isRemote: true, running: false });
    env.triggerWebChange();
    env.triggerMutation();
    assert.equal(list.children[1].dataset.id, 'rb');
  } finally {
    dispose();
  }
});

test('Should-fix 2, 3, 4, 6: A1,B1,A2,U,B2 drag preserves flat order, visible close-next, disabled/focusout dismiss, writeStore retry, and cross-window storage sync', () => {
  // 1. Storage SecurityError degrades gracefully to defaults without throwing.
  const secEnv = createStrictEnv({ host: 'injector', throwStorage: true });
  const secDispose = secEnv.start();
  try {
    assert.ok(secEnv.doc.querySelector('#ruoyu-chat-tabs'));
  } finally {
    secDispose();
  }
  // 2. Exact reviewer repro: stored A1, B1, A2, U, B2 -> drag U to front -> flat order MUST be U, A1, B1, A2, B2!
  const initialTabs = JSON.stringify([
    { id: 'a1', title: 'A1' },
    { id: 'b1', title: 'B1' },
    { id: 'a2', title: 'A2' },
    { id: 'u1', title: 'Solo' },
    { id: 'b2', title: 'B2' },
  ]);
  const env = createStrictEnv({
    host: 'ext',
    initialStore: {
      'ruoyu-horizontal-tabs:v1': initialTabs,
      'ruoyu-horizontal-tabs:v1:prefs': JSON.stringify({ groupByProject: true }),
    },
  });
  addDeskProject(env, 'pa', 'Alpha', [['a1', 'A1', true], ['a2', 'A2', false]]);
  addDeskProject(env, 'pb', 'Beta', [['b1', 'B1', false], ['b2', 'B2', false]]);
  const dispose = env.start();
  try {
    const bar = env.doc.querySelector('#ruoyu-chat-tabs');
    const list = bar.querySelector('.rt-list');
    const prefsEl = env.doc.querySelector('#ruoyu-chat-tabs-prefs');
    const settingsBtn = bar.querySelector('.rt-settings');
    // Screen Row 1: [Alpha(a1, a2), Beta(b1, b2), u1].
    assert.equal(list.children.length, 3);
    assert.equal(list.children[0].dataset.project, 'pa');
    assert.equal(list.children[1].dataset.project, 'pb');
    assert.equal(list.children[2].dataset.id, 'u1');
    // Drag u1 to front (before Alpha).
    list.children[0].setRect({ left: 0, width: 220 });
    list.children[1].setRect({ left: 224, width: 220 });
    list.children[2].setRect({ left: 448, width: 100 });
    const u1Item = list.children[2];
    u1Item.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 1, clientX: 490, clientY: 14, bubbles: true });
    u1Item.dispatchEvent({ type: 'pointermove', buttons: 1, pointerId: 1, clientX: 20, clientY: 14, screenX: 20, screenY: 14, bubbles: true });
    u1Item.dispatchEvent({ type: 'pointerup', pointerId: 1, clientX: 20, clientY: 14, bubbles: true });
    // Grouped Row 1: [u1, Alpha(a1, a2), Beta(b1, b2)].
    assert.equal(list.children[0].dataset.id, 'u1');
    assert.equal(list.children[1].dataset.project, 'pa');
    assert.equal(list.children[2].dataset.project, 'pb');
    // Turn grouping OFF -> underlying flat order MUST be [u1, a1, b1, a2, b2] (b1 stayed before a2!).
    const grpIn = prefsEl.querySelector('#rt-pref-groupByProject');
    grpIn.checked = false; grpIn.dispatchEvent({ type: 'change', bubbles: true });
    eq(list.children.map(c => c.dataset.id), ['u1', 'a1', 'b1', 'a2', 'b2']);
    // Turn grouping back ON -> click a1, then close a1 -> next active must be a2 (visible neighbour), not b1!
    grpIn.checked = true; grpIn.dispatchEvent({ type: 'change', bubbles: true });
    const a1Item = list.children[1].children[1];
    a1Item.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 2, clientX: 150, clientY: 14, bubbles: true });
    a1Item.dispatchEvent({ type: 'pointerup', pointerId: 2, clientX: 150, clientY: 14, bubbles: true });
    a1Item.querySelector('.rt-close').click();
    assert.equal(bar.querySelector('.rt-active')?.dataset.id, 'a2');
    // Should-fix 3a: clicking a disabled external button closes prefsEl and restores focus to settingsBtn.
    const disabledExtBtn = env.makeEl('button');
    disabledExtBtn.disabled = true;
    env.body.append(disabledExtBtn);
    settingsBtn.click();
    assert.equal(prefsEl.hidden, false);
    disabledExtBtn.dispatchEvent({ type: 'pointerdown', bubbles: true });
    assert.equal(prefsEl.hidden, true);
    assert.ok(env.doc.activeElement === settingsBtn);
    // Should-fix 3b: host moving focus outside prefsEl closes it via focusout so Escape is no longer intercepted.
    const hostInput = env.makeEl('input');
    env.body.append(hostInput);
    settingsBtn.click();
    assert.equal(prefsEl.hidden, false);
    hostInput.focus();
    assert.equal(prefsEl.hidden, true);
    const escEv = { type: 'keydown', key: 'Escape', bubbles: true, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    hostInput.dispatchEvent(escEv);
    assert.equal(escEv.defaultPrevented, false);
    // Should-fix 4: transient writeStore failure must NOT advance saved / savedPrefs caches, so next attempt persists!
    env.advanceTime(2000);
    const beforeTabs = env.store.get('ruoyu-horizontal-tabs:v1');
    for (const r of env.doc.querySelectorAll('[data-app-action-sidebar-thread-active="true"]')) r.removeAttribute('data-app-action-sidebar-thread-active');
    addDeskProject(env, 'pb', 'Beta', [['b3', 'B3', true]]);
    env.failSetItem(1);
    env.triggerMutation();
    assert.equal(env.store.get('ruoyu-horizontal-tabs:v1'), beforeTabs, 'first tab persist threw');
    // Next refresh with no new changes must retry because saved cache did NOT advance!
    env.triggerMutation();
    assert.ok(JSON.parse(env.store.get('ruoyu-horizontal-tabs:v1')).some(t => t.id === 'b3'), 'tab persisted on retry');

    // Should-fix 4b: failed pref write reverts control & in-memory prefs to stored value so UI and storage never drift!
    settingsBtn.click();
    assert.equal(prefsEl.hidden, false);
    const beforePref = env.store.get('ruoyu-horizontal-tabs:v1:prefs');
    env.failSetItem(1);
    const scIn = prefsEl.querySelector('#rt-pref-shortcuts');
    assert.equal(scIn.checked, true);
    scIn.checked = false; scIn.dispatchEvent({ type: 'change', bubbles: true });
    assert.equal(env.store.get('ruoyu-horizontal-tabs:v1:prefs'), beforePref, 'first pref write threw');
    assert.equal(scIn.checked, true, 'switch reverted to stored value on write failure');
    // Even after subsequent refreshes, UI and storage remain consistent (both true).
    env.triggerMutation();
    env.triggerMutation();
    assert.equal(scIn.checked, true);
    assert.equal(JSON.parse(env.store.get('ruoyu-horizontal-tabs:v1:prefs')).shortcuts, true);
    // Language select write failure also reverts to stored value.
    const langSel = prefsEl.querySelector('#rt-pref-language');
    assert.equal(langSel.value, 'auto');
    env.failSetItem(1);
    langSel.value = 'zh-CN'; langSel.dispatchEvent({ type: 'change', bubbles: true });
    assert.equal(langSel.value, 'auto', 'select reverted to stored value on write failure');
    assert.equal(JSON.parse(env.store.get('ruoyu-horizontal-tabs:v1:prefs')).language, 'auto');
    // Once storage succeeds again, set shortcuts=false and language='zh-CN' (UI becomes Chinese).
    scIn.checked = false; scIn.dispatchEvent({ type: 'change', bubbles: true });
    langSel.value = 'zh-CN'; langSel.dispatchEvent({ type: 'change', bubbles: true });
    assert.equal(scIn.checked, false);
    assert.equal(langSel.value, 'zh-CN');
    assert.equal(env.doc.querySelector('.rt-settings').getAttribute('aria-label'), '标签栏设置');
    assert.equal(prefsEl.querySelector('.rt-prefs-title').textContent, 'TabPond');
    // Simultaneous storage READ + WRITE failure: toggling dragToPopout MUST revert only dragToPopout
    // from the pre-edit in-memory snapshot, NEVER resetting shortcuts or language!
    const popIn = prefsEl.querySelector('#rt-pref-dragToPopout');
    assert.equal(popIn.checked, true);
    env.setStorageDown(true);
    popIn.checked = false; popIn.dispatchEvent({ type: 'change', bubbles: true });
    assert.equal(popIn.checked, true, 'failed switch reverted to pre-edit snapshot');
    assert.equal(scIn.checked, false, 'unrelated shortcuts setting preserved despite read+write failure');
    assert.equal(langSel.value, 'zh-CN', 'unrelated language setting preserved despite read+write failure');
    assert.equal(env.doc.querySelector('.rt-settings').getAttribute('aria-label'), '标签栏设置');
    // Changing language during simultaneous read+write failure also restores pre-edit snapshot cleanly.
    langSel.value = 'en'; langSel.dispatchEvent({ type: 'change', bubbles: true });
    assert.equal(langSel.value, 'zh-CN', 'failed language change reverted to snapshot');
    assert.equal(scIn.checked, false);
    assert.equal(env.doc.querySelector('.rt-settings').getAttribute('aria-label'), '标签栏设置');
    env.setStorageDown(false);
    // Reset language back to auto before cross-window storage test below.
    langSel.value = 'auto'; langSel.dispatchEvent({ type: 'change', bubbles: true });

    // Should-fix 6: cross-window storage event updates savedPrefs cache so toggling back writes through!
    const offByOtherWin = JSON.stringify({ groupByProject: false, showAgentIcons: true, shortcuts: false, dragToPopout: true, language: 'auto' });
    env.store.set('ruoyu-horizontal-tabs:v1:prefs', offByOtherWin);
    env.dispatchWindow({ type: 'storage', key: 'ruoyu-horizontal-tabs:v1:prefs', newValue: offByOtherWin });
    assert.equal(grpIn.checked, false);
    // Re-enable groupByProject in this window -> MUST persist true back to localStorage!
    grpIn.checked = true; grpIn.dispatchEvent({ type: 'change', bubbles: true });
    assert.equal(JSON.parse(env.store.get('ruoyu-horizontal-tabs:v1:prefs')).groupByProject, true);
  } finally {
    dispose();
  }
});

test('Multi-window collapsed projects: merge-on-save preserves other window folds and storage event syncs live', () => {
  const shared = new Map([
    ['ruoyu-horizontal-tabs:v1', JSON.stringify([
      { id: 'a1', title: 'A1' },
      { id: 'b1', title: 'B1' },
    ])],
    ['ruoyu-horizontal-tabs:v1:prefs', JSON.stringify({ groupByProject: true })],
  ]);
  const envA = createStrictEnv({ host: 'ext', sharedStore: shared });
  const envB = createStrictEnv({ host: 'ext', sharedStore: shared });
  addDeskProject(envA, 'pa', 'Alpha', [['a1', 'A1', false]]);
  addDeskProject(envA, 'pb', 'Beta', [['b1', 'B1', false]]);
  addDeskProject(envB, 'pa', 'Alpha', [['a1', 'A1', false]]);
  addDeskProject(envB, 'pb', 'Beta', [['b1', 'B1', false]]);
  const disposeA = envA.start();
  const disposeB = envB.start();
  let disposeC = null;
  try {
    const listA = envA.doc.querySelector('#ruoyu-chat-tabs .rt-list');
    const listB = envB.doc.querySelector('#ruoyu-chat-tabs .rt-list');
    // Window A collapses project Alpha.
    listA.children[0].querySelector('.rt-proj-head').click();
    assert.ok(listA.children[0].classList.contains('rt-proj-collapsed'));
    eq(JSON.parse(shared.get('ruoyu-horizontal-tabs:v1:projects')), { pa: true });
    // Window B refreshes (idle persist must NOT overwrite pa) and then collapses Beta WITHOUT having received a storage event yet.
    envB.triggerMutation();
    eq(JSON.parse(shared.get('ruoyu-horizontal-tabs:v1:projects')), { pa: true });
    listB.children[1].querySelector('.rt-proj-head').click();
    // Both pa and pb MUST be preserved in shared storage!
    eq(JSON.parse(shared.get('ruoyu-horizontal-tabs:v1:projects')), { pa: true, pb: true });
    assert.ok(listB.children[0].classList.contains('rt-proj-collapsed'));
    assert.ok(listB.children[1].classList.contains('rt-proj-collapsed'));
    // Storage event to Window A syncs both folds live.
    envA.dispatchWindow({ type: 'storage', key: 'ruoyu-horizontal-tabs:v1:projects', newValue: shared.get('ruoyu-horizontal-tabs:v1:projects') });
    assert.ok(listA.children[0].classList.contains('rt-proj-collapsed'));
    assert.ok(listA.children[1].classList.contains('rt-proj-collapsed'));
    // Reload (fresh Window C reading shared storage) restores BOTH pa and pb collapsed!
    const envC = createStrictEnv({ host: 'ext', sharedStore: shared });
    addDeskProject(envC, 'pa', 'Alpha', [['a1', 'A1', false]]);
    addDeskProject(envC, 'pb', 'Beta', [['b1', 'B1', false]]);
    disposeC = envC.start();
    const listC = envC.doc.querySelector('#ruoyu-chat-tabs .rt-list');
    assert.ok(listC.children[0].classList.contains('rt-proj-collapsed'));
    assert.ok(listC.children[1].classList.contains('rt-proj-collapsed'));
    // Window B expands Beta -> storage still keeps Alpha collapsed, and storage event syncs Window A.
    listB.children[1].querySelector('.rt-proj-head').click();
    eq(JSON.parse(shared.get('ruoyu-horizontal-tabs:v1:projects')), { pa: true });
    envA.dispatchWindow({ type: 'storage', key: 'ruoyu-horizontal-tabs:v1:projects', newValue: shared.get('ruoyu-horizontal-tabs:v1:projects') });
    assert.ok(listA.children[0].classList.contains('rt-proj-collapsed'));
    assert.ok(!listA.children[1].classList.contains('rt-proj-collapsed'));
    // Write failure on collapse/expand rolls back both memory and UI to pre-edit snapshot (even if read+write fail).
    envB.failSetItem(1);
    listB.children[1].querySelector('.rt-proj-head').click();
    assert.ok(!listB.children[1].classList.contains('rt-proj-collapsed'), 'failed collapse must not leave UI collapsed');
    eq(JSON.parse(shared.get('ruoyu-horizontal-tabs:v1:projects')), { pa: true });
    envB.setStorageDown(true);
    listB.children[0].querySelector('.rt-proj-head').click();
    assert.ok(listB.children[0].classList.contains('rt-proj-collapsed'), 'failed expand under read+write failure keeps pa collapsed');
    envB.setStorageDown(false);
  } finally {
    disposeC?.();
    disposeB();
    disposeA();
  }
});

for (const host of ['injector', 'ext', 'web']) {
  test(`Settings panel (${host}): author links open outside, stay untranslated and take part in Tab order`, () => {
    const env = createStrictEnv({ host, initialStore: { 'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 't1', title: 'T1' }]) } });
    const dispose = env.start();
    try {
      const panel = env.doc.querySelector('#ruoyu-chat-tabs-prefs');
      const settingsBtn = env.doc.querySelector('.rt-settings');
      settingsBtn.click();
      const box = panel.querySelector('.rt-author'), links = panel.querySelectorAll('.rt-author-link');
      assert.ok(panel.children.at(-1) === box);
      assert.equal(box.getAttribute('role'), 'group');
      eq(links.map(a => a.getAttribute('href')), ['https://github.com/yuanruoyu515', 'https://www.threads.com/@emotionalsupportoaster']);
      for (const a of links) {
        assert.equal(a.getAttribute('target'), '_blank');
        assert.match(a.getAttribute('rel'), /\bnoopener\b/);
        assert.match(a.innerHTML, /^<svg[^>]*aria-hidden="true"/);
      }
      // Names stay as written in every language; the accessible name adds the site and is translated.
      const lang = panel.querySelector('#rt-pref-language'), names = new Set();
      const codes = Object.keys(m.STRINGS);
      assert.equal(codes.length, 19);
      for (const code of codes) {
        lang.value = code;
        lang.dispatchEvent({ type: 'change', bubbles: true });
        eq(links.map(a => a.querySelector('.rt-author-name').textContent), ['yuanruoyu515', '路過的鹹酥雞']);
        const [gh, th] = links.map(a => a.getAttribute('aria-label'));
        assert.ok(gh.includes('GitHub') && gh.includes('yuanruoyu515') && !/[{}]/.test(gh), code + ' ' + gh);
        assert.ok(th.includes('Threads') && th.includes('路過的鹹酥雞') && !/[{}]/.test(th), code + ' ' + th);
        assert.ok(box.getAttribute('aria-label'), code);
        names.add(gh);
      }
      assert.ok(names.size > 15);
      assert.equal(links[1].querySelector('.rt-author-name').getAttribute('lang'), 'zh-Hant');
      // Tab: language -> GitHub -> Threads -> wraps to the first control; Shift+Tab goes back.
      const tab = shiftKey => {
        assert.equal(env.doc.activeElement.dispatchEvent({ type: 'keydown', key: 'Tab', shiftKey, bubbles: true }), false);
        return env.doc.activeElement;
      };
      lang.focus();
      assert.ok(tab(false) === links[0]);
      assert.ok(tab(false) === links[1]);
      assert.equal(tab(false).id, 'rt-pref-groupByProject');
      assert.ok(tab(true) === links[1]);
      assert.equal(panel.hidden, false);
      // Enter on a link is left to the browser; Escape closes the panel and returns focus.
      assert.equal(links[1].dispatchEvent({ type: 'keydown', key: 'Enter', bubbles: true }), true);
      assert.equal(links[1].dispatchEvent({ type: 'click', bubbles: true }), true);
      links[1].dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
      assert.equal(panel.hidden, true);
      assert.ok(env.doc.activeElement === settingsBtn);
    } finally {
      dispose();
    }
  });
}

test('CSS covers settings panel, project groups, and web media queries for reduced-transparency & contrast', () => {
  const css = readFileSync(new URL('src/tabs.css', root), 'utf8');
  const webCss = readFileSync(new URL('src/tabs-web.css', root), 'utf8');
  for (const sel of [
    '#ruoyu-chat-tabs-prefs', '--rt-prefs-bg', '--rt-prefs-blur', '.rt-settings', '.rt-actions',
    '.rt-prefs-group', '.rt-prefs-row', '.rt-author', '.rt-author-link', '.rt-switch', '.rt-select', '.rt-proj-group', '.rt-proj-head',
    '.rt-proj-meta', 'prefers-reduced-motion:reduce', 'prefers-reduced-transparency:reduce', 'prefers-contrast:more',
  ]) {
    assert.ok(css.includes(sel), `tabs.css missing ${sel}`);
  }
  for (const sel of ['#ruoyu-chat-tabs-prefs', '--rt-prefs-bg', '--rt-prefs-blur', 'prefers-reduced-transparency:reduce', 'prefers-contrast:more']) {
    assert.ok(webCss.includes(sel), `tabs-web.css missing ${sel}`);
  }
});

test('Tone follows the app theme after it changes, never the bar\'s own resolved colors', () => {
  const env = createStrictEnv({ host: 'ext', initialStore: { 'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 't1', title: 'T1' }]) } });
  const dispose = env.start();
  try {
    const bar = env.doc.querySelector('#ruoyu-chat-tabs');
    const menu = env.doc.querySelector('#ruoyu-chat-tabs-menu');
    assert.equal(bar.dataset.tone, 'light');
    env.doc.documentElement.setAttribute('data-theme', 'dark');
    env.triggerMutation(env.doc.documentElement);
    assert.equal(bar.dataset.tone, 'dark');
    assert.equal(menu.dataset.tone, 'dark');
    env.doc.documentElement.setAttribute('data-theme', 'light');
    env.triggerMutation(env.doc.documentElement);
    assert.equal(bar.dataset.tone, 'light');
    // No explicit mark: the app's own background decides, in any color syntax Chromium returns.
    env.doc.documentElement.removeAttribute('data-theme');
    env.setComputed({ backgroundColor: 'oklab(0.18 0 0)', color: 'rgb(0, 0, 0)' });
    env.triggerMutation(env.doc.documentElement);
    assert.equal(bar.dataset.tone, 'dark');
    // A transparent background falls through to the app's text color.
    env.setComputed({ backgroundColor: 'rgba(0, 0, 0, 0)', color: 'color(srgb 0.1 0.1 0.1)' });
    env.triggerMutation(env.doc.documentElement);
    assert.equal(bar.dataset.tone, 'light');
  } finally { dispose(); }
});

function projectChatFixture(language = 'en') {
  const key = 'ruoyu-horizontal-tabs:v1';
  const env = createStrictEnv({ host: 'web', initialStore: {
    [key]: JSON.stringify(T('a', 'b')),
    [key + ':prefs']: JSON.stringify({ groupByProject: true, language }),
  } });
  const calls = [];
  const makeButton = id => {
    const b = env.makeEl('button');
    b.setAttribute('aria-keyshortcuts', 'Alt+Meta+N');
    b.addEventListener('click', () => calls.push(id));
    return b;
  };
  const header = makeButton('global');
  header.setAttribute('data-phone-new-session', '');
  env.doc.querySelector('[data-cx-region="topbar"]').append(header);
  const add = (id, sessions) => {
    const group = addWebWorkspace(env, id, 'Same name', sessions);
    const row = group.querySelector('[data-workspace-drag-row]');
    const more = env.makeEl('button');
    more.setAttribute('aria-haspopup', 'menu');
    more.addEventListener('click', () => calls.push('more'));
    const button = makeButton(id);
    row.append(more, button);
    return { group, row, button };
  };
  add('alpha', T('a'));
  const target = add('beta', T('b'));
  env.setWebSession({ id: 'a', workspaceId: 'alpha', isBlank: false });
  const dispose = env.start();
  const head = env.doc.querySelectorAll('.rt-proj-head').find(h => h.dataset.project === 'beta');
  const menu = env.doc.querySelector('#ruoyu-chat-tabs-menu');
  const open = () => {
    head.dispatchEvent({ type: 'contextmenu', clientX: 220, clientY: 20 });
    assert.equal(menu.hidden, false);
    return menu.querySelectorAll('[role="menuitem"]');
  };
  return { env, dispose, head, menu, open, header, calls, makeButton, ...target };
}

test('Web project menu opens the matching workspace draft and leaves focus in the composer', () => {
  const { env, dispose, head, menu, open, calls, button } = projectChatFixture();
  try {
    const composer = env.makeEl('textarea');
    env.body.append(composer);
    button.addEventListener('click', () => {
      composer.focus();
      env.setWebSession({ id: 'draft-b', workspaceId: 'beta', isBlank: true });
      env.triggerWebChange();
    });
    head.click();
    const items = open();
    assert.deepEqual(items.map(b => b.textContent), ['New chat in this project', 'Expand group', 'Close group']);
    env.doc.activeElement.dispatchEvent({ type: 'keydown', key: 'ArrowDown' });
    assert.ok(env.doc.activeElement === items[0]);
    items[0].click();
    assert.equal(menu.hidden, true);
    assert.ok(env.doc.activeElement === composer);
    env.triggerMutation();
    const active = () => env.doc.querySelector('.rt-list .rt-active');
    assert.equal(active().dataset.id, 'draft-b');
    assert.equal(active().parentElement.dataset.project, 'beta');
    // The host may reuse this blank session even when the user folds the group again.
    head.click();
    open()[0].click();
    env.triggerMutation();
    assert.equal(active().dataset.id, 'draft-b');
    assert.deepEqual(calls, ['beta', 'beta']);
    env.setWebSession({ id: 'sent-b', title: 'New thread', workspaceId: 'beta', isBlank: false });
    env.triggerWebChange();
    env.triggerMutation();
    assert.equal(active().dataset.id, 'sent-b');
    assert.equal(active().parentElement.dataset.project, 'beta');
    assert.equal(env.doc.querySelectorAll('.rt-list .rt-item').length, 3);
  } finally { dispose(); }
});

test('Keyboard New chat returns focus to the project if the button vanishes or the host leaves focus unset', () => {
  const { env, dispose, head, menu, calls, button } = projectChatFixture();
  try {
    const selectNewChat = () => {
      head.focus();
      head.dispatchEvent({ type: 'keydown', key: 'F10', shiftKey: true });
      env.doc.activeElement.dispatchEvent({ type: 'keydown', key: 'ArrowDown' });
      assert.equal(env.doc.activeElement.textContent, 'New chat in this project');
      return env.doc.activeElement;
    };
    // The test DOM leaves focus on the detached menu item unless the host moves it.
    selectNewChat().click();
    assert.ok(env.doc.activeElement === head);
    button.addEventListener('click', () => env.body.focus());
    selectNewChat().click();
    assert.ok(env.doc.activeElement === head);
    const item = selectNewChat();
    button.remove(); // Before the sidebar observer gets a chance to disable the item.
    item.click();
    assert.equal(menu.hidden, true);
    assert.ok(env.doc.activeElement === head);
    assert.deepEqual(calls, ['beta', 'beta']);
  } finally { dispose(); }
});

test('Losing the workspace action keeps the project menu open and its other commands usable', () => {
  const { env, dispose, menu, open, head, calls, row, button } = projectChatFixture();
  try {
    const [create, toggle, close] = open();
    create.focus();
    button.remove();
    env.triggerMutation();
    assert.equal(menu.hidden, false);
    assert.equal(create.disabled, true);
    assert.ok(env.doc.activeElement === toggle);
    assert.equal(close.disabled, false);
    toggle.dispatchEvent({ type: 'keydown', key: 'ArrowUp' });
    assert.ok(env.doc.activeElement.classList.contains('rt-swatch'));
    row.append(button);
    env.triggerMutation();
    assert.equal(create.disabled, false);
    assert.ok(env.doc.activeElement.classList.contains('rt-swatch'));
    button.remove();
    env.triggerMutation();
    toggle.click();
    assert.equal(head.getAttribute('aria-expanded'), 'false');
    assert.equal(menu.hidden, true);
    assert.deepEqual(calls, []);
  } finally { dispose(); }
});

test('Clearing session.new hides the project command even when the workspace button still has a label', () => {
  const { dispose, open, header, button } = projectChatFixture();
  try {
    header.removeAttribute('aria-keyshortcuts');
    button.removeAttribute('aria-keyshortcuts');
    button.setAttribute('aria-label', 'New session in Same name');
    assert.deepEqual(open().map(b => b.textContent), ['Collapse group', 'Close group']);
    header.setAttribute('aria-keyshortcuts', 'Meta+N');
    button.setAttribute('aria-keyshortcuts', 'Meta+N');
    assert.equal(open()[0].textContent, 'New chat in this project');
  } finally { dispose(); }
});

test('Web project menu requires a unique live workspace action and never falls back to global New chat', () => {
  const { env, dispose, menu, open, header, calls, group, row, button, makeButton } = projectChatFixture('zh-CN');
  try {
    const unavailable = () => assert.deepEqual(open().map(b => b.textContent), ['收起分组', '关闭整组']);
    const [create] = open();
    assert.equal(create.textContent, '在此项目中新建对话');
    button.disabled = true;
    create.click();
    unavailable();
    button.disabled = false;
    button.setAttribute('aria-disabled', 'true');
    unavailable();
    button.removeAttribute('aria-disabled');
    header.setAttribute('aria-keyshortcuts', 'Meta+N');
    unavailable();
    button.setAttribute('aria-keyshortcuts', 'Meta+N');
    const extra = makeButton('extra');
    row.append(extra);
    unavailable();
    extra.remove();
    row.setAttribute('data-row-key', 'workspace:alpha');
    unavailable();
    row.setAttribute('data-row-key', 'workspace:beta');
    group.setAttribute('data-sidebar-group', 'alpha');
    unavailable();
    group.setAttribute('data-sidebar-group', 'beta');
    const copy = addWebWorkspace(env, 'beta', 'Same name', []);
    unavailable();
    copy.remove();
    button.remove();
    const nested = addWebWorkspace(env, 'child', 'Same name', []);
    nested.querySelector('[data-workspace-drag-row]').append(button);
    row.append(nested);
    unavailable();
    row.append(button);
    nested.remove();
    const [live] = open();
    assert.equal(live.textContent, '在此项目中新建对话');
    group.remove();
    env.triggerMutation();
    assert.equal(menu.hidden, false);
    assert.equal(live.disabled, true);
    unavailable();
    assert.deepEqual(calls, []);
    assert.deepEqual(env.navCalls, []);
  } finally { dispose(); }
});

test('An open project menu follows another window: color, collapse label, and closes when the group goes', () => {
  const shared = new Map([
    ['ruoyu-horizontal-tabs:v1', JSON.stringify([{ id: 'a1', title: 'A1' }, { id: 'b1', title: 'B1' }])],
    ['ruoyu-horizontal-tabs:v1:prefs', JSON.stringify({ groupByProject: true })],
  ]);
  const envA = createStrictEnv({ host: 'ext', sharedStore: shared });
  const envB = createStrictEnv({ host: 'ext', sharedStore: shared });
  for (const env of [envA, envB]) {
    addDeskProject(env, 'pa', 'Alpha', [['a1', 'A1', false]]);
    addDeskProject(env, 'pb', 'Beta', [['b1', 'B1', false]]);
  }
  const disposeA = envA.start(), disposeB = envB.start();
  try {
    const headA = envA.doc.querySelector('#ruoyu-chat-tabs .rt-list').children[0].querySelector('.rt-proj-head');
    headA.dispatchEvent({ type: 'contextmenu', clientX: 220, clientY: 20, bubbles: true, preventDefault() {}, stopPropagation() {} });
    const menu = envA.doc.querySelector('#ruoyu-chat-tabs-menu');
    assert.equal(menu.hidden, false);
    assert.deepEqual(menu.querySelectorAll('[role="menuitem"]').map(b => b.textContent), ['Collapse group', 'Close group']);
    const checked = () => menu.querySelector('.rt-swatch[aria-checked="true"]')?.dataset.color;
    const toggleLabel = () => menu.querySelectorAll('button').filter(b => !b.classList.contains('rt-swatch'))[0].textContent;
    const before = checked();
    const other = before === 'purple' ? 'cyan' : 'purple';
    // Window B recolors and collapses Alpha.
    envB.doc.querySelector('#ruoyu-chat-tabs .rt-list').children[0].querySelector('.rt-proj-head').click();
    shared.set('ruoyu-horizontal-tabs:v1:project-colors', JSON.stringify({ pa: other }));
    envA.dispatchWindow({ type: 'storage', key: 'ruoyu-horizontal-tabs:v1:project-colors', newValue: shared.get('ruoyu-horizontal-tabs:v1:project-colors') });
    assert.equal(menu.hidden, false);
    assert.equal(checked(), other);
    envA.dispatchWindow({ type: 'storage', key: 'ruoyu-horizontal-tabs:v1:projects', newValue: shared.get('ruoyu-horizontal-tabs:v1:projects') });
    assert.equal(toggleLabel(), 'Expand group');
    // Grouping turned off elsewhere: the menu for a group that no longer shows closes.
    shared.set('ruoyu-horizontal-tabs:v1:prefs', JSON.stringify({ groupByProject: false }));
    envA.dispatchWindow({ type: 'storage', key: 'ruoyu-horizontal-tabs:v1:prefs', newValue: shared.get('ruoyu-horizontal-tabs:v1:prefs') });
    assert.equal(menu.hidden, true);
  } finally { disposeB(); disposeA(); }
});

function pointer(el, type, clientX) {
  el.dispatchEvent({ type: 'pointer' + type, clientX, clientY: 14, button: 0, buttons: 1, pointerId: 2, bubbles: true });
}

function projectDrag(t, { rtl = false, reduced = false } = {}) {
  const tabs = T('b', 'q', 'a', 'c', { id: 'b1', title: 'Child', parent: 'b' });
  const env = createStrictEnv({ host: 'web', initialStore: {
    'ruoyu-horizontal-tabs:v1': JSON.stringify(tabs),
    'ruoyu-horizontal-tabs:v1:prefs': JSON.stringify({ groupByProject: true }),
    'ruoyu-horizontal-tabs:v1:groups': JSON.stringify({ b: true }),
  } });
  addWebWorkspace(env, 'p', 'Project', [tabs[0], tabs[1], tabs[4]]);
  addWebWorkspace(env, '', '', tabs.slice(2, 4));
  env.setWebSession(tabs[0]);
  env.setComputed({ direction: rtl ? 'rtl' : 'ltr', columnGap: '2px', marginInlineEnd: '4px' });
  env.win.matchMedia = q => ({ matches: reduced && q === '(prefers-reduced-motion: reduce)' });
  t.after(env.start());
  const list = env.doc.querySelector('.rt-list'), [group, a, c] = list.children;
  const [, b, q] = group.children;
  b.offsetParent = q.offsetParent = group;
  // Row 2 is the island: positioned in the bar, 200px wide here.
  const row = env.doc.querySelector('.rt-sub');
  env.doc.querySelector('#ruoyu-chat-tabs').setRect({ left: 0, width: 920 });
  list.setRect({ left: 10, width: 900 });
  row.setRect({ left: 0, width: 200 });
  group.setRect({ left: rtl ? 640 : 0, width: 260 });
  b.setRect({ left: rtl ? 102 : 58, width: 100 });
  q.setRect({ left: rtl ? 0 : 160, width: 100 });
  a.setRect({ left: rtl ? 534 : 266, width: 100 });
  c.setRect({ left: rtl ? 432 : 368, width: 100 });
  env.triggerMutation();
  return { env, list, group, a, b, q, c, row };
}

test('A project settles as one block even when a member is grabbed mid-slide', t => {
  const { env, list, group, a, b, c, row } = projectDrag(t);
  const frames = [];
  const slide = { currentTime: 36, cancel() { this.cancelled = true; } };
  group.getBoundingClientRect = () => ({ left: list.children[0] === a ? 106 : group.style.translate ? 37 : 0 });
  group.animate = keyframes => { frames.push(keyframes.translate); return slide; };
  pointer(a, 'down', 300);
  assert.equal(row.hidden, true, 'selecting A hides the previous thread’s children before dragging');
  pointer(a, 'move', 20);
  assert.equal(group.style.translate, '106px');
  assert.equal(c.style.translate, '4px');
  assert.ok(!b.style.translate);
  group.setRect({ left: 106 });
  pointer(a, 'up', 20);
  assert.equal(list.children[0], a);
  eq(frames, [['-69px', '0px']]);

  env.setComputed({ translate: '-50px', columnGap: '2px' });
  const joined = [];
  row.animate = frames => {
    const animation = { frames, cancel() { this.cancelled = true; } };
    // The island's own fade-in (opacity and transform) is not part of the slide.
    if (frames.translate) joined.push(animation);
    return animation;
  };
  pointer(b, 'down', 130);
  // The island joins its parent's slide at the same point in time.
  eq(joined.map(anim => [anim.frames.translate, anim.currentTime]), [[['-69px', '0px'], 36]]);
  pointer(b, 'move', 150);
  assert.ok(!slide.cancelled);
  assert.ok(joined.every(anim => anim.cancelled), 'direct dragging takes over the island');
  assert.equal(row.style.translate, '-30px');
  assert.equal(b.style.translate, '20px');
  // The container advances 12px while the pointer stays put.
  env.setComputed({ translate: '-38px' });
  pointer(b, 'move', 150);
  assert.equal(b.style.translate, '8px');
  slide.onfinish();
  pointer(b, 'move', 150);
  assert.equal(b.style.translate, '0px', 'the first tab stays inside its project');
  pointer(b, 'cancel', 150);
});

test('Reduced motion skips drop animations when a project returns to first place', t => {
  const { list, group, a, c } = projectDrag(t, { reduced: true });
  group.getBoundingClientRect = () => ({ left: group.style.translate ? 37 : list.children[0] === a ? 106 : 0 });
  a.animate = group.animate = () => assert.fail('unexpected drop animation');
  pointer(a, 'down', 300);
  pointer(a, 'move', 20);
  a.setRect({ left: 0 });
  group.setRect({ left: 106 });
  c.setRect({ left: 372 });
  pointer(a, 'up', 20);
  assert.equal(list.children[0], a);
  pointer(a, 'down', 20);
  pointer(a, 'move', 280);
  assert.equal(group.style.translate, '-106px');
  assert.equal(c.style.translate, '-4px');
  pointer(a, 'up', 280);
  assert.equal(list.children[0], group);
  assert.equal(group.style.translate, '');
  assert.ok(!a.classList.contains('rt-lifted'));
});

for (const rtl of [false, true]) {
  test(`Row 2 follows a parent dragged inside its project (${rtl ? 'RTL' : 'LTR'})`, t => {
    const { env, list, b, q, group, row } = projectDrag(t, { rtl });
    const sign = rtl ? -1 : 1;
    // The 200px island is centred under B: B starts at 10px list inset + its place in the group.
    assert.equal(row.style['--rt-sub-x'], rtl ? '702px' : '18px');
    assert.equal(row.style['--rt-sub-tether'], '100px');
    const start = b.offsetLeft + 20;
    pointer(b, 'down', start);
    pointer(b, 'move', start + sign * 70);
    assert.equal(b.style.translate, sign * 70 + 'px');
    assert.equal(q.style.translate, -sign * 102 + 'px');
    assert.equal(row.style.translate, sign * 70 + 'px');
    list.scrollLeft = sign * 10;
    pointer(b, 'move', start + sign * 70);
    assert.equal(b.style.translate, sign * 80 + 'px');
    assert.equal(row.style.translate, sign * 70 + 'px', 'the island does not inherit Row 1 scroll');
    b.setRect({ left: q.offsetLeft });
    pointer(b, 'up', start + sign * 70);
    assert.equal(group.children[2], b);
    // Row 1 is still scrolled by 10px, so B's new slot sits 10px further toward the start.
    assert.equal(row.style['--rt-sub-x'], rtl ? '610px' : '110px');
    assert.equal(row.style.translate, '');
    env.frame();
    assert.equal(row.style.translate, '');
  });
}

test('A session change before pickup lets Row 2 follow a neighbouring project through the drop', t => {
  const { env, group, a, b, row } = projectDrag(t);
  pointer(a, 'down', 300);
  assert.ok(row.hidden);
  // The host first confirms A, then switches back to B before the drag starts.
  for (const id of ['a', 'b']) {
    env.setWebSession({ id, title: id.toUpperCase() });
    env.triggerMutation();
  }
  assert.ok(!row.hidden);
  pointer(a, 'move', 20);
  assert.equal(group.style.translate, '106px');
  // The project has moved only 37px. Track its painted position while the pointer rests.
  b.getBoundingClientRect = () => ({ left: 10 + 58 + 37 });
  env.frame();
  assert.equal(row.style.translate, '37px');
  const slides = [];
  row.getBoundingClientRect = () => ({ left: parseFloat(row.style['--rt-sub-x']) + (parseFloat(row.style.translate) || 0) });
  row.animate = frames => { slides.push(frames.translate); return { cancel() {} }; };
  group.setRect({ left: 106 });
  pointer(a, 'up', 20);
  assert.equal(row.style['--rt-sub-x'], '124px');
  eq(slides, [['-69px', '0px']]);
});

test('Dropping mid-slide starts both tabs at their painted positions and clears the preview', () => {
  const env = createStrictEnv({ host: 'ext', initialStore: {
    'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }]),
  } });
  const dispose = env.start();
  try {
    const list = env.doc.querySelector('#ruoyu-chat-tabs .rt-list');
    const [a, b] = list.children;
    const animations = new Map();
    for (const [i, el] of [a, b].entries()) {
      el.setRect({ left: i * 102, width: 100 });
      el.getBoundingClientRect = () => {
        const slot = list.children.indexOf(el) * 102;
        // The pointer has moved 80px, but the neighbour has only slid 30px so far.
        const dx = el.style.translate ? (el === a ? parseFloat(el.style.translate) : -30) : 0;
        return { left: slot + dx, width: 100 };
      };
      el.animate = frames => {
        const animation = { frames, cancel() { this.cancelled = true; } };
        animations.set(el, animation);
        return animation;
      };
    }
    const send = (type, clientX) => a.dispatchEvent({ type, clientX, clientY: 14, button: 0, buttons: 1, pointerId: 1, bubbles: true });
    send('pointerdown', 10);
    send('pointermove', 90);
    assert.equal(a.style.translate, '80px');
    assert.equal(b.style.translate, '-102px');
    send('pointerup', 90);
    eq(list.children.map(el => el.dataset.id), ['b', 'a']);
    eq(animations.get(a).frames.translate, ['-22px', '0px']);
    eq(animations.get(b).frames.translate, ['72px', '0px']);
    assert.equal(a.style.translate, '');
    assert.equal(b.style.translate, '');

    // Grab A again while B still has 51px to travel. Its old finish handler must
    // neither drop the new lift nor snap B to the end of the interrupted slide.
    const old = [...animations.values()];
    a.setRect({ left: 102 });
    b.setRect({ left: 0 });
    env.setComputed({ translate: '51px' });
    const writes = [];
    Object.defineProperty(b.style, 'translate', {
      get() { return writes.at(-1); }, set(value) { writes.push(value); },
    });
    send('pointerdown', 112);
    send('pointermove', 91);
    assert.ok(old.every(animation => animation.cancelled));
    assert.deepEqual(writes, ['51px', '']);
    for (const animation of old) animation.onfinish();
    assert.ok(a.classList.contains('rt-lifted'));
    send('pointercancel', 91);
    eq(list.children.map(el => el.dataset.id), ['b', 'a']);
    animations.get(a).onfinish();
    assert.ok(!a.classList.contains('rt-lifted'));
  } finally { dispose(); }
});

test('Dragging right after a group opens stops its fade-in, and the fade never uses transform', () => {
  const css = readFileSync(new URL('src/tabs.css', root), 'utf8');
  const kf = css.match(/@keyframes rt-proj-in\{([^}]*\})\}/)?.[1] || '';
  assert.ok(kf && !/transform/.test(kf), 'rt-proj-in animates opacity only');
  const env = createStrictEnv({ host: 'ext', initialStore: {
    'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 'a1', title: 'A1' }, { id: 'a2', title: 'A2' }]),
    'ruoyu-horizontal-tabs:v1:prefs': JSON.stringify({ groupByProject: true }),
    'ruoyu-horizontal-tabs:v1:projects': JSON.stringify({ pa: true }),
  } });
  addDeskProject(env, 'pa', 'Alpha', [['a1', 'A1', false], ['a2', 'A2', false]]);
  const dispose = env.start();
  try {
    const group = env.doc.querySelector('#ruoyu-chat-tabs .rt-list').children[0];
    assert.ok(group.classList.contains('rt-proj-collapsed'));
    group.querySelector('.rt-proj-head').click();
    assert.ok(group.classList.contains('rt-proj-entering'));
    const item = group.children[1];
    item.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 4, clientX: 260, clientY: 14, bubbles: true });
    item.dispatchEvent({ type: 'pointermove', buttons: 1, pointerId: 4, clientX: 330, clientY: 14, screenX: 330, screenY: 14, bubbles: true });
    assert.ok(!group.classList.contains('rt-proj-entering'), 'drag start ends the fade-in');
    item.dispatchEvent({ type: 'pointerup', pointerId: 4, clientX: 330, clientY: 14, bubbles: true });
  } finally { dispose(); }
});

test('An idle project menu writes nothing on re-render, so the page observer cannot loop', () => {
  const env = createStrictEnv({ host: 'ext', initialStore: {
    'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 'a1', title: 'A1' }]),
    'ruoyu-horizontal-tabs:v1:prefs': JSON.stringify({ groupByProject: true }),
  } });
  addDeskProject(env, 'pa', 'Alpha', [['a1', 'A1', false]]);
  const dispose = env.start();
  try {
    const head = env.doc.querySelector('#ruoyu-chat-tabs .rt-list').children[0].querySelector('.rt-proj-head');
    head.dispatchEvent({ type: 'contextmenu', clientX: 220, clientY: 20, bubbles: true, preventDefault() {}, stopPropagation() {} });
    const menu = env.doc.querySelector('#ruoyu-chat-tabs-menu');
    assert.equal(menu.hidden, false);
    let writes = 0;
    for (const b of menu.querySelectorAll('button')) {
      let text = b.textContent;
      Object.defineProperty(b, 'textContent', { get: () => text, set: v => { writes++; text = v; }, configurable: true });
      const set = b.setAttribute.bind(b);
      b.setAttribute = (k, v) => { writes++; set(k, v); };
    }
    for (let i = 0; i < 5; i++) env.triggerMutation();
    assert.equal(menu.hidden, false);
    assert.equal(writes, 0);
  } finally { dispose(); }
});

test('Subthread island (Web): unopened subthreads wait in the stack, keyboard reaches it, and its menu opens one', () => {
  // Claude's logo is known; Grok's catalog entry has not loaded yet.
  const harnesses = { claude: { name: 'Claude Code', icon: 'data:image/png;base64,Q0w=' } };
  const env = createStrictEnv({
    host: 'web',
    initialStore: {
      'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 'p1', title: 'Parent' }, { id: 's1', title: 'Opened child', parent: 'p1' }]),
      'ruoyu-horizontal-tabs:v1:groups': JSON.stringify({ p1: true }),
    },
    harnesses,
  });
  addWebWorkspace(env, 'ws-a', 'Alpha', [
    { id: 'p1', title: 'Parent' },
    { id: 's1', title: 'Opened child', parent: 'p1' },
    { id: 's2', title: 'Review styles', parent: 'p1', agent: 'claude' },
    { id: 's3', title: 'check layout', parent: 'p1', agent: 'grok' },
  ]);
  env.setWebSession({ id: 's1', title: 'Opened child', workspaceId: 'ws-a', cwd: '/a', isBlank: false, isRemote: false, running: false });
  const dispose = env.start();
  try {
    const bar = env.doc.querySelector('#ruoyu-chat-tabs');
    const subBar = bar.querySelector('#ruoyu-chat-tabs-sub');
    const stash = subBar.querySelector('.rt-stash');
    const menu = env.doc.querySelector('#ruoyu-chat-tabs-menu');
    assert.equal(subBar.hidden, false);
    assert.equal(bar.dataset.island, 'open');
    // The two unopened ones are in Row 2's list but stacked away; the stack shows their initials.
    const items = subBar.querySelectorAll('.rt-item');
    const byId = id => items.find(i => i.dataset.id === id);
    assert.ok(byId('s2').classList.contains('rt-stashed'));
    assert.ok(byId('s3').classList.contains('rt-stashed'));
    assert.ok(!byId('s1').classList.contains('rt-stashed'));
    assert.equal(stash.hidden, false);
    // Each bubble shows the harness logo, or the neutral glyph while there is none; never a letter.
    const faces = () => stash.querySelectorAll('.rt-ava').map(a => a.querySelector('img.rt-agent')?.src || (a.querySelector('.rt-agent-generic') ? 'generic' : a.textContent));
    eq(faces(), ['data:image/png;base64,Q0w=', 'generic']);
    // Grok's logo arrives: the next render swaps it in.
    harnesses.grok = { name: 'Grok', icon: 'data:image/png;base64,R1I=' };
    env.triggerMutation();
    eq(faces(), ['data:image/png;base64,Q0w=', 'data:image/png;base64,R1I=']);
    assert.match(stash.getAttribute('aria-label'), /2/);
    assert.equal(subBar.querySelector('.rt-sub-sep').hidden, false);
    // Keyboard: ArrowDown from the parent lands on the opened subthread, ArrowLeft reaches the stack,
    // ArrowRight comes back, ArrowUp returns to the parent.
    const parentOpen = bar.querySelector('.rt-list').querySelectorAll('.rt-open').find(b => b.dataset.id === 'p1');
    parentOpen.focus();
    parentOpen.dispatchEvent({ type: 'keydown', key: 'ArrowDown', bubbles: true });
    const s1Open = byId('s1').querySelector('.rt-open');
    assert.ok(env.doc.activeElement === s1Open);
    s1Open.dispatchEvent({ type: 'keydown', key: 'ArrowLeft', bubbles: true });
    assert.ok(env.doc.activeElement === stash);
    assert.equal(stash.tabIndex, 0);
    assert.equal(s1Open.tabIndex, -1);
    stash.dispatchEvent({ type: 'keydown', key: 'ArrowRight', bubbles: true });
    assert.ok(env.doc.activeElement === s1Open);
    s1Open.dispatchEvent({ type: 'keydown', key: 'ArrowLeft', bubbles: true });
    stash.dispatchEvent({ type: 'keydown', key: 'ArrowUp', bubbles: true });
    assert.ok(env.doc.activeElement === parentOpen);
    // Pressing the stack lists the unopened subthreads; picking one opens it.
    stash.click();
    assert.equal(menu.hidden, false);
    assert.equal(stash.getAttribute('aria-expanded'), 'true');
    const picks = menu.querySelectorAll('.rt-menu-thread');
    eq(picks.map(b => b.textContent), ['Review styles', 'check layout']);
    // The menu items carry the same logos.
    eq(picks.map(b => b.querySelector('img.rt-agent')?.src), ['data:image/png;base64,Q0w=', 'data:image/png;base64,R1I=']);
    // The logo leads each row, with the state as a badge on it.
    assert.ok(picks.every(b => b.children[0].classList.contains('rt-menu-ico') && b.children[0].querySelector('.rt-agent') && b.children[0].querySelector('.rt-dot')));
    picks[0].click();
    assert.equal(menu.hidden, true);
    assert.equal(stash.getAttribute('aria-expanded'), 'false');
    assert.ok(env.navCalls.includes('s2'));
    assert.ok(!byId('s2').classList.contains('rt-stashed'));
    eq(faces(), ['data:image/png;base64,R1I=']);
    // Agent icons switched off: the neutral glyph instead.
    env.store.set('ruoyu-horizontal-tabs:v1:prefs', JSON.stringify({ showAgentIcons: false }));
    env.dispatchWindow({ type: 'storage', key: 'ruoyu-horizontal-tabs:v1:prefs', newValue: env.store.get('ruoyu-horizontal-tabs:v1:prefs') });
    eq(faces(), ['generic']);
  } finally { dispose(); }
});

test('Subthread island (Web): an open stack menu follows the list by id, keeps focus, and the stack hands focus on when it empties', () => {
  const kids = ['s2', 's3', 's4', 's5', 's6'];
  const env = createStrictEnv({
    host: 'web',
    initialStore: {
      'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 'p1', title: 'Parent' }, { id: 's1', title: 'Opened child', parent: 'p1' }]),
      'ruoyu-horizontal-tabs:v1:groups': JSON.stringify({ p1: true }),
    },
  });
  const grp = addWebWorkspace(env, 'ws-a', 'Alpha', [
    { id: 'p1', title: 'Parent' },
    { id: 's1', title: 'Opened child', parent: 'p1' },
    ...kids.map(id => ({ id, title: 'Task ' + id, parent: 'p1' })),
  ]);
  const row = id => grp.querySelectorAll('[data-row-key]').find(r => r.getAttribute('data-row-key') === 'session:' + id);
  const rename = (id, title) => { row(id).querySelector('[data-session-title]').textContent = title; env.triggerMutation(); };
  // A thread leaves the stack when it is opened (here: shown by the app).
  const drop = id => {
    env.setWebSession({ id, title: 'Task ' + id, workspaceId: 'ws-a', cwd: '/a', isBlank: false, isRemote: false, running: false });
    env.triggerWebChange(); env.triggerMutation();
  };
  env.setWebSession({ id: 's1', title: 'Opened child', workspaceId: 'ws-a', cwd: '/a', isBlank: false, isRemote: false, running: false });
  const dispose = env.start();
  try {
    const bar = env.doc.querySelector('#ruoyu-chat-tabs');
    const stash = bar.querySelector('.rt-stash');
    const menu = env.doc.querySelector('#ruoyu-chat-tabs-menu');
    const picks = () => menu.querySelectorAll('.rt-menu-thread');
    const ids = () => picks().map(b => b.dataset.id);
    stash.click();
    // No harness known for these threads: every row still leads with the neutral glyph, never a gap.
    assert.ok(picks().every(b => b.querySelector('.rt-menu-ico .rt-agent-generic')));
    assert.equal(menu.hidden, false);
    assert.equal(menu.dataset.kind, 'stash');
    eq(ids(), kids);
    picks()[0].dispatchEvent({ type: 'keydown', key: 'ArrowDown', bubbles: true });
    const s3Btn = picks()[1];
    assert.ok(env.doc.activeElement === s3Btn);
    // A title past the stack's three bubbles, then one inside them: the menu stays open and updates.
    rename('s6', 'Renamed six');
    assert.equal(menu.hidden, false);
    assert.equal(picks().find(b => b.dataset.id === 's6').textContent, 'Renamed six');
    rename('s2', 'Renamed two');
    assert.equal(menu.hidden, false);
    assert.equal(picks()[0].textContent, 'Renamed two');
    assert.ok(env.doc.activeElement === s3Btn);
    // The focused thread leaves the stack: the menu drops it and focus moves to its neighbour.
    drop('s3');
    assert.equal(menu.hidden, false);
    eq(ids(), ['s2', 's4', 's5', 's6']);
    assert.ok(env.doc.activeElement === picks()[1]);
    assert.match(menu.querySelector('.rt-menu-head').textContent, /4/);
    // A button drawn before its thread left opens nothing.
    const stale = picks().find(b => b.dataset.id === 's5');
    drop('s5');
    stale.click();
    assert.ok(!env.navCalls.includes('s5'));
    assert.equal(menu.hidden, true);
    // A press on the stack that closes its menu does not reopen it with its click.
    stash.click();
    assert.equal(menu.hidden, false);
    stash.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 7, bubbles: true });
    assert.equal(menu.hidden, true);
    stash.click();
    assert.equal(menu.hidden, true);
    // Esc then an immediate press opens it again: nothing is swallowed by time.
    stash.click();
    assert.equal(menu.hidden, false);
    picks()[0].dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
    assert.equal(menu.hidden, true);
    stash.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 8, bubbles: true });
    stash.click();
    assert.equal(menu.hidden, false);
    picks()[0].dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
    // The stack empties while it has focus: focus goes to the subthread on screen.
    drop('s2'); drop('s4');
    assert.equal(stash.hidden, false);
    stash.focus();
    drop('s6');
    assert.equal(stash.hidden, true);
    const s6Open = bar.querySelectorAll('.rt-open').find(b => b.dataset.id === 's6');
    assert.ok(env.doc.activeElement === s6Open);
    assert.equal(s6Open.tabIndex, 0);
  } finally { dispose(); }
});

test('Subthread island (Web): groups stay collapsed until the badge opens them; the sidebar and selection never do', () => {
  const env = createStrictEnv({
    host: 'web',
    initialStore: { 'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 'p1', title: 'Parent' }, { id: 's1', title: 'Child', parent: 'p1' }]) },
  });
  const grp = addWebWorkspace(env, 'ws-a', 'Alpha', [
    { id: 'p1', title: 'Parent' },
    { id: 's1', title: 'Child', parent: 'p1' },
    { id: 's2', title: 'Other child', parent: 'p1' },
  ]);
  const parentRow = grp.querySelectorAll('[data-row-key]').find(r => r.getAttribute('data-row-key') === 'session:p1');
  parentRow.setAttribute('aria-expanded', 'true');
  // Loaded while a subthread is on screen and its parent row is expanded in the sidebar.
  env.setWebSession({ id: 's1', title: 'Child', workspaceId: 'ws-a', cwd: '/a', isBlank: false, isRemote: false, running: false });
  const dispose = env.start();
  try {
    const bar = env.doc.querySelector('#ruoyu-chat-tabs');
    const subBar = bar.querySelector('#ruoyu-chat-tabs-sub');
    const head = () => bar.querySelector('.rt-list').querySelectorAll('.rt-item').find(i => i.dataset.id === 'p1');
    assert.equal(subBar.hidden, true);
    assert.equal(bar.dataset.island, undefined);
    // The parent tab reads as selected: the user is inside its group.
    assert.ok(head().classList.contains('rt-ancestor-active'));
    assert.equal(head().querySelector('.rt-open').getAttribute('aria-current'), 'true');
    // The sidebar collapses and expands the parent: still closed.
    parentRow.setAttribute('aria-expanded', 'false'); env.triggerMutation();
    parentRow.setAttribute('aria-expanded', 'true'); env.triggerMutation();
    assert.equal(subBar.hidden, true);
    // Switching to the other subthread does not open it either.
    env.setWebSession({ id: 's2', title: 'Other child', workspaceId: 'ws-a', cwd: '/a', isBlank: false, isRemote: false, running: false });
    env.triggerWebChange(); env.triggerMutation();
    assert.equal(subBar.hidden, true);
    assert.ok(head().classList.contains('rt-ancestor-active'));
    // The badge opens it, remembered in :groups; pressing it again closes it, staying on s2.
    head().querySelector('.rt-kids').click();
    assert.equal(subBar.hidden, false);
    assert.equal(JSON.parse(env.store.get('ruoyu-horizontal-tabs:v1:groups')).p1, true);
    head().querySelector('.rt-kids').click();
    assert.equal(subBar.hidden, true);
    assert.equal(JSON.parse(env.store.get('ruoyu-horizontal-tabs:v1:groups')).p1, false);
    assert.ok(!env.navCalls.includes('p1'));
  } finally { dispose(); }
});

test('Subthread island (Web): a collapsed project hides the island; expanding it restores the group as saved', () => {
  for (const savedOpen of [true, false]) {
    const env = createStrictEnv({
      host: 'web',
      initialStore: {
        'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 'p1', title: 'Parent' }, { id: 's1', title: 'Child', parent: 'p1' }, { id: 'x', title: 'X' }]),
        'ruoyu-horizontal-tabs:v1:groups': JSON.stringify({ p1: savedOpen }),
        'ruoyu-horizontal-tabs:v1:prefs': JSON.stringify({ groupByProject: true }),
      },
    });
    addWebWorkspace(env, 'ws-a', 'CodexTab 1', [{ id: 'p1', title: 'Parent' }, { id: 's1', title: 'Child', parent: 'p1' }]);
    addWebWorkspace(env, '', '', [{ id: 'x', title: 'X' }]);
    env.setWebSession({ id: 'p1', title: 'Parent', workspaceId: 'ws-a', cwd: '/a', isBlank: false, isRemote: false, running: false });
    const dispose = env.start();
    try {
      const bar = env.doc.querySelector('#ruoyu-chat-tabs'), subBar = bar.querySelector('#ruoyu-chat-tabs-sub');
      const head = () => bar.querySelector('.rt-list').children[0].querySelector('.rt-proj-head');
      assert.equal(subBar.hidden, !savedOpen);
      head().click();   // collapse the project
      assert.equal(subBar.hidden, true, 'never left hanging under a folded parent');
      head().click();   // expand it again
      assert.equal(subBar.hidden, !savedOpen, 'the group comes back as :groups says');
      assert.equal(JSON.parse(env.store.get('ruoyu-horizontal-tabs:v1:groups')).p1, savedOpen);
    } finally { dispose(); }
  }
});

test('Subthread island (Web): closing the parent tab takes the island with it', () => {
  const env = createStrictEnv({
    host: 'web',
    initialStore: {
      'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 'p1', title: 'Parent' }, { id: 's1', title: 'Child', parent: 'p1' }, { id: 'x', title: 'X' }]),
      'ruoyu-horizontal-tabs:v1:groups': JSON.stringify({ p1: true }),
    },
  });
  addWebWorkspace(env, 'ws-a', 'Alpha', [{ id: 'p1', title: 'Parent' }, { id: 's1', title: 'Child', parent: 'p1' }, { id: 'x', title: 'X' }]);
  env.setWebSession({ id: 's1', title: 'Child', workspaceId: 'ws-a', cwd: '/a', isBlank: false, isRemote: false, running: false });
  const dispose = env.start();
  try {
    const bar = env.doc.querySelector('#ruoyu-chat-tabs'), subBar = bar.querySelector('#ruoyu-chat-tabs-sub');
    assert.equal(subBar.hidden, false);
    bar.querySelector('.rt-list').querySelectorAll('.rt-item').find(i => i.dataset.id === 'p1').querySelector('.rt-close').click();
    assert.equal(subBar.hidden, true);
  } finally { dispose(); }
});

test('Subthread island (Web): with its parent scrolled out of Row 1 the island waits out of sight', () => {
  const env = createStrictEnv({
    host: 'web',
    initialStore: {
      'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 'p1', title: 'Parent' }, { id: 's1', title: 'Child', parent: 'p1' }]),
      'ruoyu-horizontal-tabs:v1:groups': JSON.stringify({ p1: true }),
    },
  });
  addWebWorkspace(env, 'ws-a', 'Alpha', [{ id: 'p1', title: 'Parent' }, { id: 's1', title: 'Child', parent: 'p1' }]);
  env.setWebSession({ id: 's1', title: 'Child', workspaceId: 'ws-a', cwd: '/a', isBlank: false, isRemote: false, running: false });
  const dispose = env.start();
  try {
    const bar = env.doc.querySelector('#ruoyu-chat-tabs'), list = bar.querySelector('.rt-list'), subBar = bar.querySelector('#ruoyu-chat-tabs-sub');
    const parent = list.children.find(i => i.dataset.id === 'p1');
    bar.setRect({ left: 0, width: 600 }); list.setRect({ left: 0, width: 600 }); subBar.setRect({ width: 200 });
    parent.setRect({ left: 20, width: 180 });
    list.scrollLeft = 0;
    list.dispatchEvent({ type: 'scroll' });
    assert.equal(subBar.dataset.away, undefined);
    // Row 1 scrolled so the parent sits left of the visible area.
    list.scrollLeft = 300;
    list.dispatchEvent({ type: 'scroll' });
    assert.equal(subBar.dataset.away, '');
    list.scrollLeft = 0;
    list.dispatchEvent({ type: 'scroll' });
    assert.equal(subBar.dataset.away, undefined);
  } finally { dispose(); }
});

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-3, `${a} ≈ ${b}`);
function islandEnv({ reduced = false } = {}) {
  const animations = [];
  const env = createStrictEnv({
    host: 'web', animations,
    initialStore: {
      'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 'p1', title: 'Parent' }, { id: 's1', title: 'Child', parent: 'p1' }]),
      'ruoyu-horizontal-tabs:v1:groups': JSON.stringify({ p1: true }),
    },
  });
  env.win.matchMedia = q => ({ matches: reduced && q === '(prefers-reduced-motion: reduce)' });
  addWebWorkspace(env, 'ws-a', 'Alpha', [{ id: 'p1', title: 'Parent' }, { id: 's1', title: 'Child', parent: 'p1' }]);
  env.setWebSession({ id: 'p1', title: 'Parent', workspaceId: 'ws-a', cwd: '/a', isBlank: false, isRemote: false, running: false });
  return { env, animations };
}

test('Island motion: it fades out as an inert copy, hides when done, and turns around halfway without jumping', () => {
  const { env, animations } = islandEnv();
  const dispose = env.start();
  try {
    const bar = env.doc.querySelector('#ruoyu-chat-tabs'), subBar = bar.querySelector('#ruoyu-chat-tabs-sub');
    const badge = () => bar.querySelector('.rt-list').querySelectorAll('.rt-item').find(i => i.dataset.id === 'p1').querySelector('.rt-kids');
    const ghost = () => bar.querySelectorAll('.rt-sub-leaving')[0];
    assert.equal(subBar.hidden, false);
    // Collapse: the island is hidden at once, but a copy stays in place for its way out.
    badge().click();
    assert.equal(subBar.hidden, true);
    assert.ok(ghost(), 'the leaving copy is in the bar');
    assert.equal(ghost().getAttribute('aria-hidden'), 'true');
    assert.equal(ghost().id, '');
    assert.equal(bar.dataset.island, 'leaving', 'the bar still lets it overflow');
    const out = animations.at(-1);
    assert.equal(out.el, ghost());
    assert.equal(out.options.direction, undefined, 'eased out forward, not an entrance played backwards');
    assert.equal(out.keyframes[1].opacity, 0);
    assert.ok(out.options.duration < 200, 'leaving is a little faster than entering');
    out.finish();
    assert.equal(ghost(), undefined, 'gone once the animation ends');
    assert.equal(bar.dataset.island, undefined);
    // Open: the island fades in from the start.
    badge().click();
    let enter = animations.at(-1);
    assert.equal(enter.el, subBar);
    assert.equal(enter.currentTime, 0);
    // Collapse a quarter of the way into opening: the way out starts from that same point.
    enter.currentTime = 50;
    badge().click();
    assert.ok(enter.cancelled);
    const out2 = animations.at(-1);
    // Same look on both sides of the turn: what is shown at 50 ms in equals what is left at the new start.
    near(1 - m.easeOut(out2.currentTime / 160), m.easeOut(50 / 200));
    // And open again a quarter of the way out: the copy goes, the island carries on from there.
    out2.currentTime = 40;
    const leftCopy = ghost();
    badge().click();
    assert.ok(out2.cancelled);
    assert.equal(leftCopy.parentElement, null);
    enter = animations.at(-1);
    assert.equal(enter.el, subBar);
    near(m.easeOut(enter.currentTime / 200), 1 - m.easeOut(40 / 160));
    assert.equal(subBar.hidden, false);
  } finally { dispose(); }
});

test('Island motion: with reduced motion it opens and closes at once', () => {
  const { env, animations } = islandEnv({ reduced: true });
  const dispose = env.start();
  try {
    const bar = env.doc.querySelector('#ruoyu-chat-tabs'), subBar = bar.querySelector('#ruoyu-chat-tabs-sub');
    const badge = () => bar.querySelector('.rt-list').querySelectorAll('.rt-item').find(i => i.dataset.id === 'p1').querySelector('.rt-kids');
    badge().click();
    assert.equal(subBar.hidden, true);
    assert.equal(bar.querySelectorAll('.rt-sub-leaving').length, 0);
    assert.equal(bar.dataset.island, undefined);
    badge().click();
    assert.equal(subBar.hidden, false);
    assert.equal(animations.length, 0);
  } finally { dispose(); }
});

function projectFoldEnv({ reduced = false } = {}) {
  const animations = [];
  const env = createStrictEnv({
    host: 'web', animations,
    initialStore: {
      'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 'p1', title: 'P1' }, { id: 'p2', title: 'P2' }, { id: 'x', title: 'X' }]),
      'ruoyu-horizontal-tabs:v1:prefs': JSON.stringify({ groupByProject: true }),
    },
  });
  env.win.matchMedia = q => ({ matches: reduced && q === '(prefers-reduced-motion: reduce)' });
  addWebWorkspace(env, 'ws-a', 'Alpha', [{ id: 'p1', title: 'P1' }, { id: 'p2', title: 'P2' }]);
  addWebWorkspace(env, '', '', [{ id: 'x', title: 'X' }]);
  env.setWebSession({ id: 'x', title: 'X', workspaceId: '', cwd: '/x', isBlank: false, isRemote: false, running: false });
  const dispose = env.start();
  const list = env.doc.querySelector('#ruoyu-chat-tabs .rt-list');
  const [wrap, x] = list.children;
  // Folded, the group is 100px wide and X sits right after it; open, it is 280px.
  const folded = () => wrap.classList.contains('rt-proj-collapsed');
  wrap.getBoundingClientRect = () => ({ left: 0, width: folded() ? 100 : 280 });
  x.getBoundingClientRect = () => ({ left: folded() ? 106 : 286, width: 100 });
  return { env, animations, dispose, list, wrap, x, head: () => wrap.querySelector('.rt-proj-head') };
}

test('Project motion: folding clips a ghost of the tabs into the header while the neighbours slide, and turns around halfway', () => {
  const { animations, dispose, list, wrap, x, head } = projectFoldEnv();
  try {
    const ghost = () => list.querySelectorAll('.rt-proj-ghost')[0];
    head().click();
    assert.ok(wrap.classList.contains('rt-proj-collapsed'));
    assert.ok(ghost(), 'the folding tabs stay on screen as a ghost');
    assert.equal(ghost().querySelectorAll('[data-id]').length, 0);
    assert.equal(ghost().style.width, '280px');
    const fold = animations.find(a => a.el === ghost());
    eq(fold.keyframes.map(k => k.clipPath), ['inset(0 0px 0 0 round 9px)', 'inset(0 180px 0 0 round 9px)']);
    assert.equal(fold.options.direction, undefined);
    // The folded header fades in under the ghost instead of doubling its label.
    const cross = animations.find(a => a.el === wrap && a.keyframes[0].opacity === 0);
    assert.ok(cross && cross.currentTime === fold.currentTime);
    const slide = animations.find(a => a.el === x);
    eq(slide.keyframes.translate, ['180px', '0px'], 'X slides in from where it was painted');
    fold.finish();
    assert.equal(ghost(), undefined);
    // Unfold: the band opens from the header and X slides back out.
    head().click();
    const unfold = animations.filter(a => a.el === wrap).at(-1);
    eq(unfold.keyframes.map(k => k.clipPath), ['inset(0 180px 0 0 round 9px)', 'inset(0 0px 0 0 round 9px)']);
    assert.equal(unfold.currentTime, 0);
    eq(animations.filter(a => a.el === x).at(-1).keyframes.translate, ['-180px', '0px']);
    // Fold a quarter of the way into unfolding: the ghost starts from that same point.
    unfold.currentTime = 60;
    head().click();
    assert.ok(unfold.cancelled);
    const fold2 = animations.find(a => a.el === ghost());
    near(1 - m.easeOut(fold2.currentTime / 240), m.easeOut(60 / 240));
    // Unfold again a quarter of the way into folding: the ghost goes and the tabs carry on from 75%.
    fold2.currentTime = 60;
    const oldGhost = ghost();
    head().click();
    assert.equal(oldGhost.parentElement, null);
    const unfold2 = animations.filter(a => a.el === wrap).at(-1);
    near(m.easeOut(unfold2.currentTime / 240), 1 - m.easeOut(60 / 240));
    const fades = animations.filter(a => a.el.classList.contains('rt-item') && a.keyframes[0]?.opacity === 0);
    assert.ok(fades.length > 0 && fades.every(a => a.currentTime === unfold2.currentTime));
    assert.ok(!wrap.classList.contains('rt-proj-entering'), 'no restart of the fade-in');
  } finally { dispose(); }
});

test('Project motion: with reduced motion a group folds and unfolds at once', () => {
  const { animations, dispose, list, wrap, head } = projectFoldEnv({ reduced: true });
  try {
    head().click();
    assert.ok(wrap.classList.contains('rt-proj-collapsed'));
    assert.equal(list.querySelectorAll('.rt-proj-ghost').length, 0);
    head().click();
    assert.ok(!wrap.classList.contains('rt-proj-collapsed'));
    assert.equal(animations.length, 0);
  } finally { dispose(); }
});

function promoteEnv(t, extra = {}) {
  const env = createStrictEnv({ host: 'web', initialStore: {
    'ruoyu-horizontal-tabs:v1': JSON.stringify([{ id: 'p1', title: 'Parent' }, { id: 's1', title: 'One', parent: 'p1' }, { id: 's2', title: 'Two', parent: 'p1' }, { id: 'z', title: 'Zed' }]),
    'ruoyu-horizontal-tabs:v1:groups': JSON.stringify({ p1: true }), ...extra } });
  addWebWorkspace(env, 'ws', 'Work', [{ id: 'p1', title: 'Parent' }, { id: 's1', title: 'One', parent: 'p1' }, { id: 's2', title: 'Two', parent: 'p1' }, { id: 'z', title: 'Zed' }]);
  env.setWebSession({ id: 'p1', title: 'Parent' });
  t.after(env.start());
  const [list, subList] = env.doc.querySelectorAll('.rt-list');
  const row = () => list.children.map(i => i.dataset.id), sub = () => subList.children.map(i => i.dataset.id);
  const item = id => env.doc.querySelectorAll('.rt-item').find(i => i.dataset.id === id);
  const saved = () => JSON.parse(env.store.get('ruoyu-horizontal-tabs:v1'));
  const pick = (id, label) => {
    const open = item(id).querySelector('.rt-open'); open.focus();
    open.dispatchEvent({ type: 'keydown', key: 'F10', shiftKey: true, bubbles: true });
    const b = env.doc.querySelector('#ruoyu-chat-tabs-menu').querySelectorAll('button').find(x => x.textContent === label);
    if (b) b.dispatchEvent({ type: 'click', bubbles: true, detail: 0 });
    return !!b;
  };
  return { env, list, row, sub, item, saved, pick };
}

test('Promote (Web): the keyboard menu moves a subthread to Row 1 and back, and it survives a restart', t => {
  const { env, row, sub, item, saved, pick } = promoteEnv(t);
  eq([row(), sub()], [['p1', 'z'], ['s1', 's2']]);
  assert.ok(!pick('p1', 'Move to main row'), 'main tabs have no such command');
  assert.ok(pick('s1', 'Move to main row'));
  eq([row(), sub()], [['p1', 's1', 'z'], ['s2']]);
  assert.ok(env.doc.activeElement === item('s1').querySelector('.rt-open'), 'focus goes with the tab');
  assert.equal(item('p1').querySelector('.rt-kids-n').textContent, '1');
  assert.equal(item('s1').querySelector('.rt-open').getAttribute('aria-description'), 'Subthread of Parent');
  eq(saved().find(x => x.id === 's1'), { id: 's1', title: 'One', parent: 'p1', promoted: true }, 'saved on the tab');
  // Refreshes and a restart keep it, although the sidebar still reports the parent.
  env.triggerMutation();
  eq(row(), ['p1', 's1', 'z']);
  const again = promoteEnv(t, { 'ruoyu-horizontal-tabs:v1': env.store.get('ruoyu-horizontal-tabs:v1') });
  eq([again.row(), again.sub()], [['p1', 's1', 'z'], ['s2']]);
  assert.ok(again.pick('s1', 'Move back under parent thread'));
  eq([again.row(), again.sub().sort()], [['p1', 'z'], ['s1', 's2']]);
  assert.ok(!again.saved().some(x => x.promoted));
});

test('Promote (Web): closing a promoted tab returns the thread to its parent; closing the parent leaves the tab', t => {
  const a = promoteEnv(t);
  a.pick('s1', 'Move to main row');
  a.item('s1').querySelector('.rt-close').click();
  eq([a.row(), a.sub()], [['p1', 'z'], ['s1', 's2']]);
  assert.ok(a.item('s1').classList.contains('rt-stashed'));
  const b = promoteEnv(t);
  b.pick('s1', 'Move to main row');
  b.item('p1').querySelector('.rt-close').click();
  eq(b.row(), ['s1', 'z']);
  // Moving it back then brings the parent's tab back too.
  b.pick('s1', 'Move back under parent thread');
  eq(b.row(), ['p1', 'z']);
});

test('Promote (Web): dragging up opens a slot in Row 1 and drops there; Escape and the island cancel; no window opens', t => {
  const { env, list, row, sub, item, saved } = promoteEnv(t);
  const bar = env.doc.querySelector('#ruoyu-chat-tabs'), island = env.doc.querySelector('.rt-sub');
  const slot = () => env.doc.querySelector('.rt-slot'), chip = env.doc.querySelector('#ruoyu-chat-tabs-ghost');
  bar.setRect({ left: 0, top: 40, width: 920, height: 38 });
  island.setRect({ left: 10, top: 84, width: 200, height: 34 });
  list.setRect({ left: 0, width: 900 });
  item('p1').setRect({ left: 0, width: 200 }); item('z').setRect({ left: 200, width: 200 });
  const at = (el, type, x, y) => el.dispatchEvent({ type: 'pointer' + type, clientX: x, clientY: y, button: 0, buttons: 1, pointerId: 2, bubbles: true });
  const grab = () => { at(item('s1'), 'down', 60, 100); };
  grab();
  at(bar, 'move', 62, 60);
  assert.ok(slot() && !chip.hidden && bar.classList.contains('rt-detaching'));
  at(bar, 'move', 230, 60);
  assert.equal(list.children.indexOf(slot()), 1);
  at(bar, 'move', 62, 100);
  assert.ok(!slot() && chip.hidden, 'back on the island');
  at(bar, 'move', 230, 60);
  env.doc.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
  assert.ok(!slot() && chip.hidden);
  eq([row(), sub()], [['p1', 'z'], ['s1', 's2']]);
  grab();
  at(bar, 'move', 230, 60);
  at(bar, 'move', 230, 0);
  assert.ok(slot(), 'overshooting the row a little still lands in it');
  at(bar, 'up', 230, 0);
  assert.ok(!slot() && chip.hidden && !bar.classList.contains('rt-detaching'));
  eq(row(), ['p1', 's1', 'z']);
  assert.equal(saved().find(x => x.id === 's1').promoted, true);
  assert.equal(env.popoutCalls.length, 0);
  assert.ok(!item('s1').classList.contains('rt-lifted'));
  assert.ok(!item('s1').style.visibility);
});
