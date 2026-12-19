// CodexHost's phone remote gets no tab bar: run with `node --test tests/`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/renderer.js', import.meta.url), 'utf8');
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const ANDROID_TABLET = 'Mozilla/5.0 (Linux; Android 15; SM-X910) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

// A page where anything the bar would touch throws, so a phone run proves it touched nothing.
function run({ ua = MAC, uaData, bridge, frame = null, width = 1280, search = '' } = {}) {
  const touched = [], listeners = [], observers = [];
  const trap = name => new Proxy({}, { get(_, k) { touched.push(`${name}.${String(k)}`); throw new Error(`touched ${name}.${String(k)}`); } });
  const signal = { addEventListener: (t, f) => listeners.push(['signal', f]), removeEventListener: (t, f) => listeners.splice(listeners.findIndex(l => l[1] === f), 1) };
  const window = {
    innerWidth: width,
    addEventListener: (t, f) => listeners.push([t, f]),
    removeEventListener: (t, f) => listeners.splice(listeners.findIndex(l => l[1] === f), 1),
  };
  if (bridge) window.__codexhostAndroidHostSwitcher = {};
  const document = {
    documentElement: {},
    querySelector: sel => (sel === '[data-cx-region="app"]' ? frame : trap('document').x),
  };
  class MutationObserver {
    constructor(cb) { this.cb = cb; observers.push(this); }
    observe(target, opts) { this.opts = opts; this.live = true; }
    disconnect() { this.live = false; }
  }
  const sandbox = {
    window, document, MutationObserver, URL,
    navigator: { userAgent: ua, userAgentData: uaData },
    location: { href: 'http://127.0.0.1/' + search },
    sessionStorage: { getItem: () => null, setItem: () => {} },
    localStorage: trap('localStorage'),
  };
  const api = { signal, dom: trap('dom'), session: trap('session'), threads: trap('threads'), storage: trap('storage') };
  const dispose = vm.runInNewContext(source, sandbox)(() => {}, { web: api });
  return { dispose, touched, listeners, observers };
}

test('phone devices: the bar installs nothing, not even an observer or a listener', () => {
  for (const opts of [{ ua: IPHONE }, { ua: ANDROID }, { uaData: { mobile: true } }, { bridge: true, ua: ANDROID_TABLET }]) {
    const r = run({ ...opts, width: 1280 });
    assert.equal(typeof r.dispose, 'function');
    assert.deepEqual(r.touched, []);
    assert.equal(r.listeners.length, 0);
    assert.equal(r.observers.length, 0);
    r.dispose();
  }
});

test('desktop page in CodexHost phone layout: watches for the layout to widen, installs nothing yet', () => {
  for (const opts of [{ frame: { isConnected: true, hasAttribute: a => a === 'data-phone' } }, { frame: null, width: 390 }]) {
    const r = run(opts);
    assert.deepEqual(r.touched, []);
    assert.equal(r.observers.length, 1);
    assert.deepEqual([...r.observers[0].opts.attributeFilter], ['data-phone']);
    r.dispose();
    assert.equal(r.observers[0].live, false);
    assert.equal(r.listeners.length, 0, 'dispose removes the resize and abort listeners');
  }
});

test('phoneDevice: phones yes; iPad, Android tablets and desktops no', () => {
  const m = vm.runInNewContext(source, { window: {}, location: { href: 'http://127.0.0.1/' }, URL, localStorage: {} })(null, { test: true });
  assert.equal(m.phoneDevice(IPHONE), true);
  assert.equal(m.phoneDevice(ANDROID), true);
  assert.equal(m.phoneDevice(MAC, { mobile: true }), true);
  assert.equal(m.phoneDevice(ANDROID_TABLET, undefined, true), true, 'the Android app counts as a phone');
  assert.equal(m.phoneDevice(ANDROID_TABLET), false);
  assert.equal(m.phoneDevice(IPAD), false);
  assert.equal(m.phoneDevice(MAC, { mobile: false }), false);
});

test('phoneView: data-phone wins once the frame renders; before that, the 640 px breakpoint', () => {
  const m = vm.runInNewContext(source, { window: {}, location: { href: 'http://127.0.0.1/' }, URL, localStorage: {} })(null, { test: true });
  assert.equal(m.phoneView(true, false, 1400), true);
  assert.equal(m.phoneView(false, true, 1400), true);
  assert.equal(m.phoneView(false, false, 500), false, 'a frame without data-phone is desktop');
  assert.equal(m.phoneView(false, null, 639), true, 'cold start on a narrow window');
  assert.equal(m.phoneView(false, null, 640), false);
  assert.equal(m.phoneView(false, null, 0), false, 'no width yet: not a phone');
});
