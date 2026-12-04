// Windows for tabs popped out of the CodexHost desktop shell on Windows.
//
// macOS has window-helper.js; Windows has no scriptable web view in the base system, but it has
// Microsoft Edge. A tab is shown in an Edge app window (`--app=<url>`: no address bar, no tabs),
// or Chrome's if Edge is missing. The browser runs with its own profile under the extension's
// data folder, so it never touches the user's own browser profile, and with a DevTools port on
// 127.0.0.1. The backend uses only that port's plain HTTP endpoints (/json/list, /json/activate,
// /json/close) to find a thread's window again, bring it forward and close it.
//
// The first window starts the browser; later windows go to the running one. The browser is a
// child of the backend, so CodexHost ends it with the extension. A browser left over from an
// earlier run (same profile) is reused.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function findBrowser(env = process.env) {
  const roots = [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean);
  const candidates = [
    ...roots.map((root) => path.win32.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe')),
    ...roots.map((root) => path.win32.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe')),
  ];
  return candidates.find((file) => existsSync(file)) ?? null;
}

export function createBrowserWindows({ browser, profile }) {
  const pages = new Map();   // thread id -> DevTools target id
  let child = null;          // the browser process this backend started, if any
  let queue = Promise.resolve();

  // Port of the browser running on this profile, or 0. The browser writes it to DevToolsActivePort.
  async function port() {
    let value = 0;
    try { value = Number(readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch {}
    if (!Number.isInteger(value) || value <= 0 || value > 65535) return 0;
    // The file stays behind when the browser quits; only a live answer counts.
    try {
      const res = await fetch(`http://127.0.0.1:${value}/json/version`, { signal: AbortSignal.timeout(1500) });
      return res.ok ? value : 0;
    } catch { return 0; }
  }

  async function list(p) {
    const res = await fetch(`http://127.0.0.1:${p}/json/list`, { signal: AbortSignal.timeout(3000) });
    const targets = await res.json();
    return Array.isArray(targets) ? targets.filter((t) => t?.type === 'page' && typeof t.id === 'string') : [];
  }

  async function call(p, verb, id) {
    try {
      const res = await fetch(`http://127.0.0.1:${p}/json/${verb}/${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(3000) });
      return res.ok;
    } catch { return false; }
  }

  function launch(url, frame) {
    mkdirSync(profile, { recursive: true });
    const [x, y, w, h] = frame;
    const args = [
      `--user-data-dir=${profile}`, '--remote-debugging-port=0',
      '--no-first-run', '--no-default-browser-check', '--disable-sync',
      `--window-position=${x},${y}`, `--window-size=${w},${h}`,
      `--app=${url}`,
    ];
    const proc = spawn(browser, args, { stdio: 'ignore', windowsHide: false });
    proc.on('error', () => {});
    // A browser that was already running takes the window over and this process exits at once.
    proc.on('exit', () => { if (child === proc) child = null; });
    if (!child) child = proc;
  }

  // Opens are serialized: each new window is told apart by the page target it adds.
  function open(threadId, url, frame) {
    const run = queue.then(async () => {
      let p = await port();
      if (p && pages.has(threadId)) {
        const id = pages.get(threadId);
        if ((await list(p)).some((t) => t.id === id) && await call(p, 'activate', id)) return true;
        pages.delete(threadId);
      }
      const before = new Set(p ? (await list(p)).map((t) => t.id) : []);
      launch(url, frame);
      for (let i = 0; i < 100; i++) {
        await wait(200);
        if (!p) p = await port();
        if (!p) continue;
        const added = (await list(p).catch(() => [])).find((t) => !before.has(t.id));
        if (added) { pages.set(threadId, added.id); return true; }
      }
      return false;
    });
    queue = run.catch(() => false);
    return run;
  }

  async function close(threadId) {
    const id = pages.get(threadId); if (!id) return false;
    pages.delete(threadId);
    const p = await port();
    return p ? call(p, 'close', id) : false;
  }

  function dispose() {
    const ids = [...pages.values()]; pages.clear();
    if (child) { child.kill(); child = null; return; }
    // A browser from an earlier run: close just the windows this run opened.
    port().then((p) => { if (p) for (const id of ids) call(p, 'close', id); }, () => {});
  }

  return { open, close, has: (threadId) => pages.has(threadId), dispose };
}
