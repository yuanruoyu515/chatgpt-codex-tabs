# AGENTS.md: setting up chatgpt-codex-tabs

For coding agents (Claude Code, Codex, Cursor and the like) installing this on a user's Mac. Human docs: [README.md](README.md), [README.zh-CN.md](README.zh-CN.md).

The project adds a tab bar to the Codex desktop app by injecting `src/renderer.js` into the running app over a local DevTools port. A per-user LaunchAgent does the injecting. Nothing in `/Applications` is modified.

There are two install modes. They share files and the LaunchAgent label, so re-running `install.py` with or without the flag switches between them:

- **With CodexHost** (`python3 install.py`): CodexHost opens the debug port; the injector only injects. Tabs get agent logos.
- **Standalone** (`python3 install.py --standalone`): no CodexHost needed. When the app process is under 20 s old and has no debug port, the injector quits it (SIGTERM) and reopens it with `open -a <app> --args --remote-debugging-address=127.0.0.1 --remote-debugging-port=<free port>`. Older processes are never touched. If a `codexhost launch` process is running, it yields to CodexHost. A relaunch that still has no port pauses takeover for 10 minutes. Tabs show titles only.

A third way skips the LaunchAgent: the **CodexHost extension** (`codexhost/`, built by `build_extension.py`). CodexHost loads the same `src/renderer.js` and `src/tabs.css` through its desktop extension API. The user installs it from CodexHost's plugin market (Settings → Plugins, **Codex Tabs**) or imports `chatgpt-codex-tabs.zip` from the latest GitHub Release (or `dist/release/` after a build). If the LaunchAgent is also installed, the injector sees `window.__ruoyuTabs.host === 'codexhost'` and leaves the bar alone.

The same extension has a `web` entry for CodexHost's own UI (CH Web in a browser, and the CodexHost desktop app that wraps it). There tabs can be popped out into their own window. Browsers need nothing extra. The CodexHost desktop app needs the extension's backend (`codexhost/backend/`) for that; it supports macOS and Windows. The backend starts processes, so the registry lists each release only after a maintainer's manual review.

Pick the mode by what the user has: CodexHost installed and in use → with CodexHost (LaunchAgent or extension; ask which); otherwise → standalone. Ask if unsure.

In CodexHost mode, also ask the user whether to install [codexhost-auto-launch](https://github.com/yuanruoyu515/codexhost-auto-launch) (step 2b). Stock CodexHost only takes over when the app is started through it; this companion hands Dock, Finder and Spotlight cold starts to CodexHost, so the tab bar comes back every time the user opens the app normally.

## Ground rules

- Do not modify, copy, patch or re-sign anything under `/Applications`. If a step seems to need that, stop and ask the user.
- Do not use `sudo`. Everything here is per-user.
- Do not quit, kill or relaunch the user's ChatGPT / Codex / CodexHost processes without asking first. They may have work in progress.
- Do not install CodexHost on the user's behalf without asking. It is a separate project with its own installer. Standalone mode is the alternative when they don't want it.
- Standalone mode restarts the app on every cold start. That is its job and needs no extra permission once the user chose it, but do not quit an app that is already open to trigger it; ask the user to quit and reopen.
- Report the final `python3 doctor.py` output verbatim.
- Do not install codexhost-auto-launch without asking. In CodexHost mode you must ask (step 2b); in standalone mode do not offer it, because it would compete with the standalone injector for cold starts.

## 1. Check preconditions

```bash
sw_vers -productVersion                       # must succeed: macOS only
test -x /usr/bin/python3 && echo python-ok    # else: xcode-select --install (ask the user)
ls -d /Applications/ChatGPT.app /Applications/Codex.app 2>/dev/null
ls -d /Applications/codexhost.app 2>/dev/null; command -v codexhost
```

- No desktop app found: stop. Tell the user the Codex desktop app must be installed in `/Applications`.
- No CodexHost (neither `codexhost.app` nor the `codexhost` command): use standalone mode, or offer CodexHost (https://github.com/BytePioneer-AI/codex-host) if the user wants agent logos on tabs.

Tested: macOS 27.0.1, ChatGPT.app 26.1027.51404 and 26.1029.61003, CodexHost 0.17.0 and 0.17.3. Standalone takeover was tested end to end against an Electron 33 fixture app (cold start, reopen while running, old process left alone, CodexHost yield, relaunch-loop pause).

## 2. Install

```bash
git clone https://github.com/yuanruoyu515/chatgpt-codex-tabs.git
cd chatgpt-codex-tabs
python3 install.py                # with CodexHost
python3 install.py --standalone   # without CodexHost
```

Expected output includes:

```text
Installed com.ruoyu.chatgpt-tabs.inject -> /Users/<user>/Library/Application Support/chatgpt-tabs-inject (with CodexHost)
Check it with: python3 doctor.py
```

Standalone prints `(standalone)` and a line asking the user to quit and reopen an already open app.

`install.py` is idempotent. Run it again after any change to `src/`.

CodexHost mode also prints a `Tip:` about codexhost-auto-launch when no cold-start helper is installed.

## 2b. CodexHost mode: ask about codexhost-auto-launch

Skip this in standalone mode, or if `doctor.py` already prints `[ok] Auto Launch`. Otherwise ask the user, in their language, something like:

> CodexHost only takes over when you start the app through it. Opened from the Dock, Finder or Spotlight, the app gets no tab bar. Install codexhost-auto-launch so those launches go through CodexHost too? Each cold start then restarts the app once (the window flashes briefly). It needs macOS 13+ and Swift 6 from the Xcode Command Line Tools.

If they agree, follow that repository's AGENTS.md; in short:

```bash
xcrun swiftc --version            # Swift 6 required; if missing, ask before running xcode-select --install
git clone https://github.com/yuanruoyu515/codexhost-auto-launch.git
cd codexhost-auto-launch
python3 install.py
python3 doctor.py
```

It runs without `sudo`, leaves the open app session alone, and migrates the older codex-host#702 helper if present. Report its `doctor.py` output too. If they decline, carry on; they can start the app through CodexHost instead.

## 3. Verify

```bash
python3 doctor.py; echo "exit=$?"
```

`exit=0` means the tab bar is live in at least one window. Otherwise read the first `[!!]` line:

| `[!!]` line | Meaning | Action |
|---|---|---|
| `Desktop app` | No ChatGPT.app / Codex.app in `/Applications` | Stop and tell the user |
| `CodexHost` | CodexHost mode but CodexHost not installed | Install CodexHost (ask first), or switch: `python3 install.py --standalone` |
| `Injector LaunchAgent` | LaunchAgent not running | Re-run `python3 install.py`; check `~/Library/Application Support/chatgpt-tabs-inject/service.log` |
| `App started with a debug port` | App is not running, or was opened without the port | CodexHost mode: ask the user to quit and start it through CodexHost; for Dock launches offer codexhost-auto-launch (step 2b). Standalone mode: ask the user to quit and reopen the app normally; `inject.log` should then show `cold start without a debug port; reopened on port N`. Do not restart the app yourself without permission |
| `Tab bar injected` | Port found but nothing injected yet | Wait 5 seconds and rerun. Still failing: read `inject.log` (doctor prints its tail). If the log shows `installed` but the bar is missing, the app's DOM probably changed; see below |

## 4. When the app's DOM changed

`src/renderer.js` relies on these selectors. Check them in the running app before editing anything:

- Sidebar rows: `[data-app-action-sidebar-thread-row]`, with `-id` (`local:<uuid>` or `local:client-new-thread:<uuid>`), `-title`, `-active`, `-host-id`, and `data-sidebar-archive-thread-id` (the real `<uuid>` once created)
- Layout: `[data-app-shell-main-surface]`, `[data-app-shell-main-titlebar]`, `[data-app-shell-main-content-layout]`
- Navigation: `window.postMessage({type: 'navigate-to-route', path}, location.origin)` (CodexHost extension tries `api.navigate.openThread(id)` first); **Open in new window** sends `{type: 'open-in-new-window', path: '/local/<id>'}` (not for `client-new-thread:` ids)
- Active route (when sidebar is hidden): Desktop's tab router keeps `location.pathname` at `/index.html`, so `pagePath()` walks `__reactFiber$` on the visible `[data-app-shell-active-page="true"]` or main surface to read React Router's `LocationContext` (`navigationType` + `location.pathname`) for active-tab tracking and hiding on `/settings`
- Context menu: right-clicking a tab opens the tab bar's own menu (`#ruoyu-chat-tabs-menu`). Hovering its Thread options… item (对话选项… in Chinese) dispatches a `contextmenu` event on the sidebar row, which opens the app's native thread menu at the event's coordinates. It opens on hover, not click: right after a real mouse click, macOS places the native menu under the pointer and ignores the coordinates
- Thread state: the row's `data-sidebar-indicator` (`working`, `input`, `approval`, `error`, `unread`, absent when idle); the tab shows a spinner, orange, red or blue dot. Older app versions without it: `[data-loading-indicator]` inside a row means running
- Thread ids: `local:<uuid>`, or `local:client-new-thread:<uuid>` for threads started in this session
- Agent logo (from CodexHost): `[data-codexhost-sidebar-agent-icon]` inside each row
- Group chats (from CodexHost): its sidebar rows sit in the open shadow root of `[data-codexhost-sidebar-groups-host]`, one `[data-group-room-id]` per row with `aria-selected`, the title in the first `span[title]` and the state in `[data-group-status]` (`ongoing`, `warning`, `done`). An open room is the layer `[data-codexhost-desktop-surface-host="groups"]` over the main pane; its shadow root holds `[data-group-chat-page="<roomId>"]`. The tab id is `group:<roomId>`; the tab opens the room by clicking its row and marks the layer with `space`, so the room starts below the bar. The same `[data-group-room-id]` rows and `[data-group-chat-page]` page exist in CodexHost's Web UI, outside any shadow root; there the bar goes right after the page's `header`
- Language: `document.documentElement.lang`, which the app sets from its language setting. UI strings live in the `STRINGS` table at the top of `src/renderer.js`; add a row there to support another language

To inspect, reuse the injector's own client:

```bash
cd ~/Library/Application\ Support/chatgpt-tabs-inject
python3 -c "import sys; sys.path.insert(0, '.'); import inject; [print(inject.evaluate(u, \"document.querySelectorAll('[data-app-action-sidebar-thread-row]').length\")) for p in inject.ports() for u in inject.targets(p)]"
```

A count of 0 while the sidebar shows threads means the selectors moved. Fix `src/renderer.js`, run `node --test tests/` and `python3 install.py`, and confirm with `doctor.py`. The CodexHost extension needs a new release too (section 6).

Rules for `src/renderer.js`, so it stays valid as a CodexHost extension:

- It stays one function expression, `(function installTabs(navigate, options) {…})`. The injector calls it with `{css}`, the extension with `{ext}` in the Codex desktop app and `{web}` in CodexHost's own UI.
- In `web` mode it uses the Web extension API (`api.session`, `api.threads`, `api.navigate`, `api.harnesses`, `api.dom.mount`) and reads only these sidebar attributes: `[data-row-key="session:<id>"]` (threads in a project), `[data-row-key="recent:<id>"]` (the Recent list), `[data-session-title]`, `[data-harness-id]`, `[data-session-status]`. The bar mounts into `[data-cx-region="conversation"]` right after the header; new chat clicks `[data-phone-new-session]`. Thread options… replays a `contextmenu` event on the thread's sidebar row; CodexHost draws that menu in the page at the event's coordinates, and the tab menu stays open until it closes. A row's `data-session-status` is `ongoing` (spinner), `warning` (orange dot: approval, question or plan review) or `done` (green dot); idle rows have none. The tab copies the sidebar's mark. A new chat is a blank `draft-<uuid>` session until its first message; it gets an unsaved New chat tab, which the real thread takes over when the draft becomes one. Popped-out windows load `?session=<id>&cxTabsWindow=1` and get the `window` mark, which `src/tabs-web.css` uses to hide the sidebar column. Their **Move back to main window** button (`#ruoyu-chat-tabs-back`) writes `{returnTab: {id, title, at}}` with `api.storage.set`; the main window's `storage.onChange` takes requests under 20 s old. The window then closes through the backend's `windows/return` (desktop app) or `window.close()` (browser popup).
- CodexHost's phone remote gets no bar (`web` mode; `phoneGate()`). On a phone (iPhone/iPod or Android `Mobile` user agent, `navigator.userAgentData.mobile`, or the Android app's `window.__codexhostAndroidHostSwitcher`) the renderer installs nothing: no bar, marks, listeners or observers. Elsewhere it follows CodexHost's own phone layout, `data-phone` on `[data-cx-region="app"]` (frame under 640 px), and before that frame renders, `innerWidth < 640`; entering that layout disposes the whole bar, widening installs it again. iPads (desktop user agent) and Android tablets stay desktop. Popped-out windows are exempt from the width check and open at least 640 px wide. The Move back button sits in the conversation header: first in `.headerUtilities` (the parent of `[data-slot="conversation.session.header.utilities"]`), else right before `[data-conversation-header-corner]`; it stays hidden until the header renders and falls back to the fixed top right corner after 1.5 s.
- Subthread groups (`web` mode; the Codex desktop app reports no parents, so its tabs never group). A thread's parent comes from, strongest first: its sidebar row's `data-thread-parent` (rows also carry `data-thread-depth`, and `aria-expanded` when they have children; a collapsed parent renders no child rows, and its **Show more** button `[data-thread-children-more]` has the key `session:overflow-children:<id>`, which is skipped), `api.threads.watchTree` (`parents` for delegations, then `handoffs[child].sourceThreadId`), parents the sidebar showed earlier in the session, and the `parent` saved with the tab. A `session:` row at depth 0 without a parent overrides the remembered ones. CodexHost 0.49 keeps native Subagents out of both the sidebar and `watchTree` (they open in its own right-sidebar viewer), so they cannot be grouped. All tabs of a thread tree form one group under the topmost thread, which gets a tab of its own if it has none. Live subthreads of any open main tab are also discovered from the sidebar and `watchTree` (`withDiscovered`, ordered stably by first-seen order without consuming `MAX_TABS`), so a main tab immediately shows its badge count and urgent status dot even before any subthread is clicked open. Unopened discovered subthreads render in Row 2 with `.rt-discovered` styling and no close button; clicking one opens it into `tabs` at its visual slot without jumping, and closing an opened subthread demotes it back to `.rt-discovered` (never hiding it permanently) while picking an opened neighbour. Subthread groups expand **downward** as a second row (`#ruoyu-chat-tabs-sub`, setting `data-rows="2"` on `#ruoyu-chat-tabs` so `src/tabs-web.css` shifts `[data-floating-summary-island]` to 70 px / 102 px) only while one of the group's threads is on screen; Row 1 stays strictly main tabs. Groups start collapsed and follow the sidebar's expand and collapse of the parent row when that changes. The first sidebar state seen for a parent is only a baseline (a parent already expanded on load stays collapsed in the bar), and parents without a tab only move that baseline; the bar's own toggle holds until the next sidebar change. When every subthread already shows (the one on screen and its ancestors are all there is), the badge reads expanded, and collapsing it goes back to the main thread. Closing a main tab closes its whole group; Close others keeps the tab, its ancestors and its descendants; Close tabs to the right is scoped to the same row (Row 1 main tabs or Row 2 opened subthreads); ⌘1–⌘9 always target Row 1 main tabs so expanding subthreads never shifts them; a popped-out main thread takes its group out of the bar. Dragging a main tab in Row 1 moves its group; dragging a subthread tab in Row 2 moves its subtree among siblings with the same shown parent and saves Row 2 order in `:suborder` without promoting discovered items into `tabs`. Each row uses roving `tabindex` with `ArrowLeft`/`ArrowRight`, plus `ArrowDown`/`ArrowUp` between the open parent tab and Row 2. The grouping logic is pure functions at the top of `src/renderer.js`, tested by `node --test tests/` (`installTabs(null, {test: true})` returns them without touching the page).
- Group chats in `web` mode: the room on screen is the visible `[data-group-chat-page]` (`api.session.getActive()` is `null` then). A tab whose room has no row is checked with `POST api/codexhost/groups/list`; a room missing from it (and no `failedHostIds`) gets the deleted page. Group tabs cannot be popped out.
- ⌘1–⌘9 in `web` mode listen on `window` in the bubble phase, after CodexHost's shortcut registry and native menu bar, and skip any key it already handled (`defaultPrevented`) or that arrives while a dialog, menu, settings or a shortcut recorder (`[data-shortcut-modal]`) is open. The Codex desktop app keeps the capture-phase listener.
- A tab whose thread was archived or deleted (`web` mode only) shows its own page over the conversation column: the duck, a 404, and for an archived thread an **Unarchive and open** button. The extension API has no archive state, so the bar asks the Web UI's own RPC (`POST api/session/list` with and without `includeArchived`, `POST api/workspace/unarchiveSession`). If those change, the tab falls back to plain navigation.
- Change the app's own elements only through `dom.mark` / `dom.unmark` (data attributes `data-cx-chatgpt-codex-tabs-<name>`) and style them from `src/tabs.css`. Do not set `style` or `class` on app elements. The bar's own elements are fine.
- No `eval(`, `new Function`, `child_process`, `document.cookie`, `sendBeacon` or `new WebSocket`, not even in comments: the CodexHost registry blocks or flags them. `build_extension.py` checks this.

## 5. Uninstall

```bash
python3 uninstall.py
rm -rf ~/Library/Application\ Support/chatgpt-tabs-inject
```

## 6. CodexHost extension: build and release

Only for the repository owner, and only when asked. Publishing a release is public: confirm with the user first.

1. Bump `version` in `codexhost/manifest.json` whenever the package changes (`src/renderer.js`, `src/tabs.css`, `src/tabs-web.css`, `codexhost/*`, the screenshots). The registry rejects changed bytes under an old version.
2. `python3 build_extension.py`. It checks the registry's limits and blocked patterns and writes `dist/chatgpt-codex-tabs/` (unpacked) and `dist/release/`: `chatgpt-codex-tabs.zip`, the PNGs, and `chatgpt-codex-tabs-standalone.tar.gz` (the LaunchAgent install). Asset names carry no version so `releases/latest/download/<name>` links in the READMEs keep working.
3. Publish a GitHub Release (not a draft or prerelease) and upload **every** file in `dist/release/` with its name unchanged. Keep exactly one `.zip` on the Release: the registry refuses a Release with two. It compares each PNG with the copy inside the zip.
4. The package has a `backend` that uses `child_process` (osascript on macOS, Edge or Chrome on Windows), so the registry does not merge it automatically. The owner asks for a manual review through https://github.com/BytePioneer-AI/codexhost-extensions-registry/issues/new?template=manual-review.yml ; a maintainer sets `allowChildProcess` in `sources/chatgpt-codex-tabs.json`. Until then the market keeps the last approved release.

## Reference

| Item | Value |
|---|---|
| LaunchAgent label | `com.ruoyu.chatgpt-tabs.inject` |
| Plist | `~/Library/LaunchAgents/com.ruoyu.chatgpt-tabs.inject.plist` |
| Mode | `doctor.py` prints `Mode:`; standalone has `--standalone` in the plist's `ProgramArguments` |
| Runtime files and logs | `~/Library/Application Support/chatgpt-tabs-inject/` (`inject.log`, `service.log`) |
| Page globals | `window.__ruoyuTabs` (`dispose()`, and `host`: `injector` or `codexhost`), `window.__ruoyuTabsVersion` (injector only) |
| App element marks | `data-cx-chatgpt-codex-tabs-space` (content area pushed down 40 px), `data-cx-chatgpt-codex-tabs-dragging` (on `<html>` while a tab is dragged) |
| CodexHost extension | id `chatgpt-codex-tabs`, manifest `codexhost/manifest.json`, built by `build_extension.py`; entries `desktop` (Codex desktop app) and `web` (CodexHost's UI); and `backend` (pop-out windows in CodexHost's desktop app) |
| Popped-out windows | Codex desktop app: its own `open-in-new-window` message. CodexHost: URL flag `cxTabsWindow=1`; desktop app on macOS: helper `codexhost/backend/window-helper.js` (osascript, one process for all windows, quits with the last one); on Windows: `codexhost/backend/browser-windows.mjs` (Edge, else Chrome, `--app` windows, profile `<dataDir>/window-browser`, found again and closed through the DevTools port's `/json/*` HTTP endpoints) |
| Storage keys | `localStorage['ruoyu-horizontal-tabs:v1']` (tabs, with `parent` for subthreads), `localStorage['ruoyu-horizontal-tabs:v1:agent-icons']`, `localStorage['ruoyu-horizontal-tabs:v1:groups']` (expanded or collapsed, per main thread), `localStorage['ruoyu-horizontal-tabs:v1:suborder']` (custom Row 2 order, per main thread) |
| Target page | URL exactly `app://-/index.html`; windows with an `initialRoute` query get no bar |
