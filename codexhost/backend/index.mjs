// Backend of the Codex Tabs extension. Only the local build has it (python3 build_extension.py --windows):
// the extension registry rejects packages that start processes, and this one starts window-helper.js.
//
// CodexHost's desktop shell does not let a page open a second window, so a tab popped out there is
// shown in a window this backend opens.
// macOS: a native window from window-helper.js, run with the system's osascript. One helper holds
// every popped-out window; it starts with the first one and quits with the last, so nothing runs
// while no tab is popped out. It belongs to this process group, which CodexHost ends when the
// extension stops.
// Windows: an Edge (or Chrome) app window with its own profile; see browser-windows.mjs.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createBrowserWindows, findBrowser } from './browser-windows.mjs';

const THREAD = /^[\w.:-]{1,256}$/;
const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);

export function activate(ctx) {
  let helper = null;
  const mac = process.platform === 'darwin';
  const browser = process.platform === 'win32' ? findBrowser() : null;
  const browserWindows = browser
    ? createBrowserWindows({ browser, profile: path.join(ctx.dataDir, 'window-browser') }) : null;
  // ctx.dataDir is $CODEXHOST_DATA_DIR/host-extension-data/<id>.
  const ready = path.resolve(ctx.dataDir, '..', '..', 'web-service-ready.json');

  // The address of the local Web UI and its sign-in link, as written by the CodexHost web service.
  // The new window has its own empty cookie store, so it signs in through that link. The link goes
  // to the helper over stdin, never on a command line or into a log.
  async function signIn() {
    const { loginUrl } = JSON.parse(await readFile(ready, 'utf8'));
    const url = new URL(loginUrl);
    if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1') throw new Error('Unexpected Web UI address');
    return url;
  }

  function start() {
    if (helper) return helper;
    const child = spawn('/usr/bin/osascript', ['-l', 'JavaScript', path.join(ctx.extensionDir, 'backend', 'window-helper.js')],
      { stdio: ['pipe', 'ignore', 'ignore'] });
    child.stdin.on('error', () => {});
    child.on('exit', () => { if (helper === child) helper = null; });
    child.on('error', () => { if (helper === child) helper = null; });
    helper = child;
    return child;
  }

  ctx.handle('windows/status', () => ({ available: mac || !!browserWindows }));

  ctx.handle('windows/open', async (params) => {
    if (!mac && !browserWindows) return { ok: false };
    const { origin, threadId, title, frame } = params ?? {};
    if (typeof threadId !== 'string' || !THREAD.test(threadId)) throw new Error('Invalid thread id');
    const url = await signIn();
    // Only the page served by this machine's CodexHost may ask; a remote browser has no window here.
    if (origin !== url.origin) return { ok: false };
    url.searchParams.set('session', threadId);
    url.searchParams.set('cxTabsWindow', '1');
    const [x, y, w, h] = Array.isArray(frame) && frame.length === 4 && frame.every(Number.isFinite)
      ? frame.map(Math.round) : [160, 120, 900, 760];
    const box = [x, y, clamp(w, 420, 4000), clamp(h, 320, 4000)];
    if (browserWindows) return { ok: await browserWindows.open(threadId, url.href, box) };
    const command = { op: 'open', key: threadId, url: url.href,
      title: (typeof title === 'string' && title.trim().slice(0, 200)) || 'CodexHost', frame: box };
    start().stdin.write(JSON.stringify(command) + '\n');
    return { ok: true };
  });

  // "Move back to main window": bring CodexHost's main window forward, then close the popped-out
  // window. The page can't close it itself: browsers only let script close windows script opened.
  // On Windows the main window takes focus itself when it gets the tab back.
  ctx.handle('windows/return', async (params) => {
    const threadId = params?.threadId;
    if (typeof threadId !== 'string' || !THREAD.test(threadId)) return { ok: false };
    if (browserWindows) return { ok: await browserWindows.close(threadId) };
    if (!helper) return { ok: false };
    helper.stdin.write(JSON.stringify({ op: 'activate', bundle: 'com.codexhost.shell' }) + '\n');
    helper.stdin.write(JSON.stringify({ op: 'close', key: threadId }) + '\n');
    return { ok: true };
  });

  return () => { helper?.kill(); helper = null; browserWindows?.dispose(); };
}
