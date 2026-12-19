<a href="https://github.com/BytePioneer-AI/codex-host"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark.png">
  <img alt="ChatGPT Codex Tabs: a row of tabs above the chat, each with its agent's logo, next to a works-with-CodexHost badge (links to CodexHost) and the Codex Tabs duck" src="assets/banner-light.png">
</picture></a>

<p align="center">
  <a href="https://github.com/yuanruoyu515/chatgpt-codex-tabs/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/yuanruoyu515/chatgpt-codex-tabs?style=flat-square&label=release&labelColor=24292F&color=1F6FEB"></a>
  <img alt="macOS" src="https://img.shields.io/badge/macOS-only-1F6FEB?style=flat-square&logo=apple&logoColor=white&labelColor=24292F">
  <a href="#as-a-codexhost-plugin"><img alt="CodexHost plugin" src="https://img.shields.io/badge/CodexHost-plugin-1F6FEB?style=flat-square&labelColor=24292F"></a>
  <img alt="Python 3, standard library only" src="https://img.shields.io/badge/Python_3-stdlib_only-1F6FEB?style=flat-square&logo=python&logoColor=white&labelColor=24292F">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-1F6FEB?style=flat-square&labelColor=24292F"></a>
  <a href="https://linux.do/"><img alt="LINUX DO community" src="https://img.shields.io/badge/community-LINUX_DO-1F6FEB?style=flat-square&labelColor=24292F"></a>
</p>

<p align="center">
  <a href="#install"><b>Install</b></a> &nbsp;·&nbsp;
  <a href="#what-you-get">Features</a> &nbsp;·&nbsp;
  <a href="#troubleshooting">Troubleshooting</a> &nbsp;·&nbsp;
  <a href="AGENTS.md">Guide for AI agents</a> &nbsp;·&nbsp;
  <a href="README.zh-CN.md">简体中文</a>
</p>

<br>

Codex keeps every thread in the sidebar. With four or five going at once, I kept scrolling that sidebar to find the one I had open a minute ago. So this adds a row of tabs above the chat, like a browser, with each thread's agent logo on its tab: Codex, Claude Code, DeepSeek, WorkBuddy and the rest.

It runs in three places: the Codex desktop app, CodexHost's Web UI in a browser, and the CodexHost desktop app. Nothing in `/Applications` is modified.

> [!NOTE]
> **New in 1.9:** Subthreads in CodexHost now expand **downward as a second row** under the main tab bar so Row 1 stays strictly main tabs and `⌘1`–`⌘9` never shift. Live subthreads are discovered automatically—even before you click them open—showing a count badge, urgent state dot, and clickable dashed bubbles in Row 2 with drag reordering. Popped-out windows now place **Move back to main window** in-flow inside the conversation header (no overlap with header icons or the right sidebar), and the plugin automatically stays off on CodexHost's phone remote so the built-in mobile switcher stays clean. Since 1.7–1.8: group chat tabs, subthread grouping, archived/deleted thread recovery pages with one-click unarchive, **Thread options…**, and pop-out windows. Every [release](https://github.com/yuanruoyu515/chatgpt-codex-tabs/releases/latest) carries a ready-made plugin zip and standalone package.

<p align="center">
  <img alt="CodexHost's app with the tab bar under the conversation header; a thread popped out into its own window sits beside it, showing only that conversation" src="assets/web-windows-cutout.png" width="860">
</p>

<a id="what-you-get"></a>

## <img src="assets/icons/cursor-click.svg" width="22" height="22" align="top"> What you get

<table>
  <tr>
    <td width="50%" valign="top"><img src="assets/icons/tabs.svg" width="18" height="18" align="top">&nbsp; <b>A tab per thread</b><br><sub>Open a thread and it gets a tab. <kbd>+</kbd> starts a new chat.</sub></td>
    <td width="50%" valign="top"><img src="assets/icons/keyboard.svg" width="18" height="18" align="top">&nbsp; <b>Keyboard switching</b><br><sub>Click a tab, or press <kbd>⌘1</kbd> to <kbd>⌘8</kbd>. <kbd>⌘9</kbd> jumps to the last tab.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/hand-grabbing.svg" width="18" height="18" align="top">&nbsp; <b>Drag to reorder</b><br><sub>The other tabs slide out of the way; <kbd>Esc</kbd> cancels.</sub></td>
    <td valign="top"><img src="assets/icons/list-bullets.svg" width="18" height="18" align="top">&nbsp; <b>Right-click menu</b><br><sub>Close a tab, the others, or the ones to its right. <kbd>Shift</kbd><kbd>F10</kbd> opens it from the keyboard.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/arrow-square-out.svg" width="18" height="18" align="top">&nbsp; <b>Pop a tab out</b><br><sub>Drag a tab off the bar or pick <b>Open in new window</b>. The Codex desktop app opens the thread in a new app window. In CodexHost the window shows just that thread, with no sidebar.</sub></td>
    <td valign="top"><img src="assets/icons/pulse.svg" width="18" height="18" align="top">&nbsp; <b>Status</b><br><sub>Same marks as the sidebar: a spinner while the thread runs, orange when it needs you, red on an error. A finished thread you haven't read gets a blue dot in Codex, a green one in CodexHost.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/robot.svg" width="18" height="18" align="top">&nbsp; <b>Agent logos</b><br><sub>With CodexHost, each tab shows its agent's logo. Hover for the name.</sub></td>
    <td valign="top"><img src="assets/icons/x-circle.svg" width="18" height="18" align="top">&nbsp; <b>Closing is safe</b><br><sub><kbd>×</kbd> or a middle click closes the tab only. The thread is not deleted or archived.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/dots-three-outline.svg" width="18" height="18" align="top">&nbsp; <b>Thread options</b><br><sub>Hover <b>Thread options…</b> in the tab menu and the sidebar's own menu opens beside it: rename, pin, archive and the rest. Works in the Codex desktop app and in CodexHost.</sub></td>
    <td valign="top"><img src="assets/icons/translate.svg" width="18" height="18" align="top">&nbsp; <b>Speaks your language</b><br><sub>Follows the app's language. 20 languages built in; anything else falls back to English.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/tree-structure.svg" width="18" height="18" align="top">&nbsp; <b>Subthread second row</b><br><sub>In CodexHost, delegations and handoffs group under their main thread and expand downward into Row 2, with live status bubbles and drag reorder. <kbd>⌘1</kbd>–<kbd>⌘9</kbd> stay on Row 1.</sub></td>
    <td valign="top"><img src="assets/icons/tabs.svg" width="18" height="18" align="top">&nbsp; <b>Group chats &amp; recovery</b><br><sub>Group chats get tabs with live status and <b>Group chat options…</b>. Archived or deleted tabs show a clear page with one-click unarchive.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/clock-counter-clockwise.svg" width="18" height="18" align="top">&nbsp; <b>Remembers your order</b><br><sub>Main tab order, expanded groups and Row 2 subthread order survive restarts.</sub></td>
    <td valign="top"><img src="assets/icons/shield-warning.svg" width="18" height="18" align="top">&nbsp; <b>App left untouched &amp; desktop-only</b><br><sub>The official signature stays intact and updates keep working. On CodexHost's phone remote, the plugin stays off automatically.</sub></td>
  </tr>
</table>

### In the Codex desktop app

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/tabs-dark.png">
  <img alt="The tab bar with four agents" src="assets/tabs-light.png">
</picture>

Drag a tab and the others slide out of the way. Right-click a tab to close the rest in one go.

<p align="center">
  <img alt="A tab dragged to a new position while the other tabs move aside, then its right-click menu used to close the other tabs" src="assets/drag-reorder.gif" width="820">
</p>

Hover **Thread options…** and the sidebar's own menu opens next to it, while the tab menu stays open.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/tab-menu-en-dark.png">
  <img alt="A tab's right-click menu with close tab, close other tabs, close tabs to the right and Thread options…, and the app's thread menu open beside it with rename, pin, archive and delete" src="assets/tab-menu-en-light.png" width="820">
</picture>

### In CodexHost

The bar sits under the conversation header and follows the app's colors. Its tab menu adds **Open in new window** and **Close all tabs**, and **Thread options…** opens CodexHost's own thread menu: pin, move to a section, rename, fork, copy the link, archive, delete. Group chats get tabs with live status and **Group chat options…**, and archived or deleted tabs show a dedicated recovery page with one-click unarchive.

Subthreads (delegations and context handoffs) group under their main thread and expand **downward into a second row** (`Row 2`), keeping `Row 1` strictly main tabs so `⌘1`–`⌘9` never shift. Live subthreads are discovered automatically from the sidebar and `watchTree` even before you click them open: the main tab immediately displays a count badge and the most urgent state dot, while Row 2 shows unopened subthreads as dashed bubbles you can click to open or drag to reorder. Closing an opened subthread demotes it back to a bubble rather than hiding it permanently; closing the main tab closes its whole group, and dragging a main tab moves the group together.

On CodexHost's phone remote (mobile browsers, PWA, Android app, and `< 640 px` phone layout), the plugin automatically disables itself with zero side effects so the official mobile thread switcher stays unobstructed. Popped-out windows place **Move back to main window** in-flow inside the conversation header so it never overlaps header controls or the right sidebar.

<p align="center">
  <img alt="The tab bar in CodexHost with subthreads expanded downward into Row 2, showing live status bubbles, a collapsed sibling group, and a group chat tab" src="assets/web-subthreads-cutout.png" width="860">
</p>

<p align="center">
  <img alt="The tab bar in CodexHost's app, with a tab's right-click menu: close tab, close other tabs, close tabs to the right, open in new window" src="assets/web-menu-cutout.png" width="760">
</p>

<a id="install"></a>

## <img src="assets/icons/download-simple.svg" width="22" height="22" align="top"> Install

<table>
  <tr>
    <th width="33%"><img src="assets/icons/plug.svg" width="22" height="22"><br>I use CodexHost</th>
    <th width="33%"><img src="assets/icons/package.svg" width="22" height="22"><br>I want the zip</th>
    <th width="33%"><img src="assets/icons/lightning.svg" width="22" height="22"><br>I don't use CodexHost</th>
  </tr>
  <tr>
    <td valign="top"><sub>Install <b>Codex Tabs</b> from CodexHost's plugin market. Works in Codex, CodexHost's Web UI and the CodexHost desktop app.</sub><br><br><a href="#as-a-codexhost-plugin">Plugin market ↓</a></td>
    <td valign="top"><sub>Download <a href="https://github.com/yuanruoyu515/chatgpt-codex-tabs/releases/latest/download/chatgpt-codex-tabs.zip"><code>chatgpt-codex-tabs.zip</code></a> and import it in CodexHost.</sub><br><br><a href="#as-a-codexhost-plugin">Import the zip ↓</a></td>
    <td valign="top"><sub>A background script adds the bar to the Codex desktop app on its own.</sub><br><br><a href="#install-without-codexhost">Standalone install ↓</a></td>
  </tr>
</table>

> [!TIP]
> **Let your AI agent do it.** [AGENTS.md](AGENTS.md) is written for coding agents: preconditions, exact commands, how to verify, and what not to touch. Paste this into Claude Code, Codex or any agent that can run shell commands:
>
> ```text
> Set up https://github.com/yuanruoyu515/chatgpt-codex-tabs on this Mac. Follow AGENTS.md in that repo and stop to ask me before restarting my desktop app.
> ```

### Before you start

| You need | Notes |
|---|---|
| A Mac | Tested on macOS 27.0.1 |
| `ChatGPT.app` (the Electron build with Codex) in `/Applications` | Tested on 26.1027.51404 and 26.1029.61003. `Codex.app` is matched too but untested |
| [CodexHost](https://github.com/BytePioneer-AI/codex-host), for the plugin | Tested on 0.17+. Not needed for the standalone install |
| `/usr/bin/python3`, for the standalone install | Run `python3 --version` in Terminal. If macOS offers to install the tools, click Install |

<a id="as-a-codexhost-plugin"></a>

### <img src="assets/icons/number-circle-one.svg" width="20" height="20" align="top"> As a CodexHost plugin

1. **From the plugin market:** open the plugin center (Settings → Plugins in the Codex desktop app, **Plugins** in CodexHost's Web UI and desktop app), search for **Codex Tabs** and install it.
2. **Or from a release:** download [`chatgpt-codex-tabs.zip`](https://github.com/yuanruoyu515/chatgpt-codex-tabs/releases/latest/download/chatgpt-codex-tabs.zip), then in the plugin center choose **Import plugin** and pick the zip.

That's it. Turning the plugin off removes the bar straight away. In the Codex desktop app, CodexHost has to start the app for the bar to appear; to make opening from the Dock work too, add [codexhost-auto-launch](#opening-from-the-dock-with-codexhost).

<a id="local-build"></a>

<details>
<summary><b>Popping tabs out in the CodexHost desktop app</b></summary>
<br>

In a browser, a popped-out tab opens as a popup window, and nothing else is needed. The CodexHost desktop app doesn't let pages open windows, so the plugin carries a small backend that draws them itself. It runs as a Node process that CodexHost keeps alive while the plugin is on, about 40 MB. On macOS the windows come from a helper that starts with the first popped-out tab and quits when you close the last one. On Windows each popped-out tab opens as a Microsoft Edge app window (Chrome's, if Edge is missing). That browser uses its own profile in the plugin's data folder and leaves yours alone.

</details>

<a id="install-without-codexhost"></a>

### <img src="assets/icons/number-circle-two.svg" width="20" height="20" align="top"> Without CodexHost (standalone)

Download [`chatgpt-codex-tabs-standalone.tar.gz`](https://github.com/yuanruoyu515/chatgpt-codex-tabs/releases/latest/download/chatgpt-codex-tabs-standalone.tar.gz) and double-click it, or clone the repository. Then in Terminal:

```bash
cd ~/Downloads/chatgpt-codex-tabs     # or the folder you cloned
python3 install.py --standalone
python3 doctor.py
```

If the app is open, quit it, then open it from the Dock as usual. The window shows up, closes, and comes back a few seconds later with the tab bar. Tabs show titles only here; agent logos need CodexHost.

> [!TIP]
> **Never used Terminal?** Press <kbd>⌘</kbd><kbd>Space</kbd>, type `Terminal`, press <kbd>Return</kbd>. Paste each line and press <kbd>Return</kbd>.

`doctor.py` should print `[ok]` on every line. Anything marked `[!!]` tells you what's missing; see [Troubleshooting](#troubleshooting). Once it passes you can delete the downloaded folder: everything needed now lives in `~/Library/Application Support/chatgpt-tabs-inject/` and starts at login.

<details>
<summary><b>The same script, with CodexHost instead of the plugin</b></summary>
<br>

`python3 install.py` (no `--standalone`) installs the background script for use alongside CodexHost: CodexHost opens the app's debug port, the script only injects the bar. Start the app through CodexHost as its README describes. The plugin does the same job without a background script, so most people should pick the plugin. Run `install.py` again, with or without `--standalone`, to switch. If the plugin is on too, the script steps aside.

</details>

<details>
<summary><b>What the standalone install will and won't restart</b></summary>
<br>

When you open the app without a debug port, the injector quits that fresh launch and opens it again with one. It is careful about which launches it touches:

- It only reopens an app that launched less than 20 seconds ago. An app that has been open longer is left alone, even without the port.
- If a CodexHost launcher is running, the injector leaves the launch to CodexHost and only injects.
- If the reopened app still has no port, the injector stops reopening for 10 minutes rather than looping.

</details>

<a id="opening-from-the-dock-with-codexhost"></a>

<details>
<summary><b>Opening the Codex app from the Dock with CodexHost</b></summary>
<br>

Stock CodexHost only takes over when you start the app through CodexHost. Open ChatGPT/Codex straight from the Dock, Finder or Spotlight and the bar has nowhere to load.

My companion [codexhost-auto-launch](https://github.com/yuanruoyu515/codexhost-auto-launch) fixes that: it notices the cold start and hands it to CodexHost, and the tab bar follows. It needs macOS 13+ and Swift 6 from the Xcode Command Line Tools:

```bash
git clone https://github.com/yuanruoyu515/codexhost-auto-launch.git
cd codexhost-auto-launch
python3 install.py
```

If you installed the older helper from [codex-host#702](https://github.com/BytePioneer-AI/codex-host/pull/702), the installer migrates it. Don't combine it with the standalone install, which already handles cold starts. On each cold start the app restarts once (the window flashes briefly); that restart is CodexHost taking over.

</details>

<a id="troubleshooting"></a>

## <img src="assets/icons/stethoscope.svg" width="22" height="22" align="top"> Troubleshooting

**Plugin:** no bar in CodexHost? Check that **Codex Tabs** is switched on in the plugin center. In the Codex desktop app, the app must have been started by CodexHost.

**Standalone script:** run `python3 doctor.py` and look at the first `[!!]` line.

| `[!!]` line | What it means | What to do |
|---|---|---|
| `Desktop app` | ChatGPT.app / Codex.app is not in `/Applications` | Install the Codex desktop app first |
| `CodexHost` | You picked the CodexHost install but CodexHost isn't there | Install CodexHost, or switch: `python3 install.py --standalone` |
| `Injector LaunchAgent` | The background script isn't running | Run `python3 install.py` again (add `--standalone` if that's your install) |
| `App started with a debug port` | The app is closed, or was opened without the port | CodexHost: quit and start it through CodexHost, or install [codexhost-auto-launch](https://github.com/yuanruoyu515/codexhost-auto-launch). Standalone: quit and open it again |
| `Tab bar injected` | The port is there but the bar isn't yet | Wait 5 seconds and run `doctor.py` again. Still failing? The app may have changed; [open an issue](https://github.com/yuanruoyu515/chatgpt-codex-tabs/issues) with the `inject.log` lines `doctor.py` prints |

## <img src="assets/icons/trash.svg" width="22" height="22" align="top"> Uninstall

**Plugin:** remove **Codex Tabs** in CodexHost's plugin center.

**Standalone script:**

```bash
python3 uninstall.py
rm -rf ~/Library/Application\ Support/chatgpt-tabs-inject
```

A tab bar that is already on screen goes away on the next reload or app restart.

## <img src="assets/icons/warning-circle.svg" width="22" height="22" align="top"> Limits

- In the Codex desktop app, only local Codex threads get tabs. Remote hosts, cloud tasks and plain ChatGPT chats don't yet.
- **Thread options…** needs the thread's row in the sidebar. If the thread sits in a collapsed project, or has dropped out of CodexHost's Recent list, the item is greyed out.
- Group chats stay in the main window and cannot be popped out into standalone windows.
- CodexHost's phone remote (phones, PWA, Android app, `< 640 px` layout) disables the tab bar by design, leaving switching to CodexHost's own mobile UI.
- Native Subagents in CodexHost stay in its right-sidebar viewer rather than the sidebar tree or `watchTree`, so they are not grouped into Row 2.
- Without CodexHost there are no agent logos, so tabs show titles only.
- In standalone mode, every cold start costs one extra app launch, a few seconds.
- The bar relies on the app's DOM attributes. If an update renames them, the bar stops appearing until the selectors are updated.

> [!WARNING]
> The standalone script and CodexHost both open the Codex app's debug port on `127.0.0.1`. Only this Mac can reach it, but any program running on it can connect and run code inside the app.

## <img src="assets/icons/tree-structure.svg" width="22" height="22" align="top"> How it works

<details>
<summary><b>The technical part</b></summary>
<br>

1. **One renderer, three hosts.** `src/renderer.js` is a single function. The standalone injector calls it with `{css}`, the CodexHost plugin with `{ext}` in the Codex desktop app and `{web}` in CodexHost's own UI.
2. **Codex desktop app.** The app runs with `--remote-debugging-port` bound to `127.0.0.1`; CodexHost passes the flag, or in standalone mode `inject.py` quits a fresh launch without it and reopens the app with it. `src/inject.py` (a LaunchAgent) finds the main window (`app://-/index.html`) and sends `renderer.js` and `tabs.css` over the DevTools protocol, versioned by their hash. As a CodexHost plugin, the same file runs through CodexHost's desktop extension API instead.
3. **Reading Codex.** Tabs come from the sidebar rows (`data-app-action-sidebar-thread-*`). With CodexHost, the agent logo is copied from its `data-codexhost-sidebar-agent-icon` span and cached per agent. Switching clicks the sidebar row, or falls back to the app's `open-in-main-window` message. **Thread options…** replays a right-click on that row so the app opens its native menu. It opens on hover because macOS puts a native menu under the pointer when it opens right after a click.
4. **CodexHost's own UI.** `codexhost/web.mjs` wraps the renderer into the plugin's `web` entry. The selected thread comes from `api.session`; titles, agents and thread state come from the sidebar rows' data attributes (read only) or `api.threads.watchTree`. The bar mounts into the conversation column with `api.dom.mount`.
5. **Pop-out windows.** A popped-out window loads `?session=<id>&cxTabsWindow=1`, where the plugin hides the sidebar. Browsers open it with `window.open`. In the CodexHost desktop app the plugin's backend (`codexhost/backend/`) runs `window-helper.js` with the system's `osascript`, which draws native WebKit windows sharing one in-memory cookie store. It signs in with the local link CodexHost writes to `web-service-ready.json`, passed over stdin, never on a command line. On Windows the backend starts Edge or Chrome with `--app=<url>`, its own profile and a DevTools port on 127.0.0.1, and uses that port's HTTP endpoints to focus and close each thread's window. In the Codex desktop app the bar sends the app's own `open-in-new-window` message.
6. **Moving back.** **Move back to main window** writes the thread to the plugin's shared settings (`api.storage`), which reach every CodexHost page, even a window in another process. The main window picks it up, adds the tab and opens it. A browser popup then closes itself; in the desktop app the backend closes the window (and on macOS brings CodexHost forward), because browsers only let a page close windows that script opened.
7. **Clean exits.** The plugin changes the app's own elements only through CodexHost's data-attribute marks, and CodexHost removes the bar, the styles and the marks when the plugin is turned off.

I tried patching first: copy the app, edit `app.asar`, re-sign it ad hoc. macOS refused to launch it (spawn error 163 from restricted entitlements, then library validation failing on mixed Team IDs), and every official update would have meant doing it all again. Runtime injection skips all of that.

| Path | What it is |
|---|---|
| `src/renderer.js` | The tab bar |
| `src/tabs.css` / `src/tabs-web.css` | Its styles; the second one only for CodexHost's own UI |
| `src/inject.py` | The standalone injector, a minimal DevTools client using only the standard library |
| `codexhost/` | The CodexHost plugin: manifest, entry wrappers, icon, and the window backend |
| `build_extension.py` | Builds the plugin zip and the standalone package into `dist/` |
| `install.py` / `uninstall.py` / `doctor.py` | Register, remove and check the LaunchAgent |
| `AGENTS.md` | Setup instructions for AI agents |

</details>

## Credits

- Tab design follows [Horizontal Tabs](https://github.com/b-nnett/codexplusplus-horizontal-tabs). The code here is a separate implementation.
- Agent logos come from [CodexHost](https://github.com/BytePioneer-AI/codex-host) at runtime. The otter in the "works with CodexHost" badge is CodexHost's logo, used to point to that project. This repo is not affiliated with it.
- Section icons: [Fluent UI System Icons](https://github.com/microsoft/fluentui-system-icons) (MIT).

<p align="center"><sub>Made by Ruoyu · <a href="https://www.threads.com/@realtimyry">@realtimyry on Threads</a> · <a href="LICENSE">MIT License</a></sub></p>
