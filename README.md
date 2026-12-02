<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark.png">
  <img alt="ChatGPT Codex Tabs: a row of tabs above the chat, each with its agent's logo" src="assets/banner-light.png">
</picture>

<p>
  <img alt="macOS" src="https://img.shields.io/badge/platform-macOS-18181B?logo=apple&logoColor=white">
  <img alt="Python 3, standard library only" src="https://img.shields.io/badge/Python_3-stdlib_only-3B82F6?logo=python&logoColor=white">
  <a href="https://github.com/BytePioneer-AI/codex-host"><img alt="Works with or without CodexHost" src="https://img.shields.io/badge/CodexHost-optional-3B82F6"></a>
  <a href="https://linux.do/"><img alt="Recognizes the LINUX DO community" src="https://img.shields.io/badge/community-LINUX%20DO-FFB000"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-18181B"></a>
  <a href="https://www.threads.com/@realtimyry"><img alt="Threads @realtimyry" src="https://img.shields.io/badge/Threads-@realtimyry-18181B?logo=threads&logoColor=white"></a>
</p>

**English** · [简体中文](README.zh-CN.md) · [Setup guide for AI agents](AGENTS.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/brand/logo-dark.svg">
  <img alt="The Codex Tabs duck holding a blue tabbed window" src="assets/brand/logo.svg" width="120" align="right">
</picture>

Codex Desktop keeps every thread in the sidebar. With four or five threads going at once, I kept scrolling that sidebar to get back to the one I had open a minute ago. This adds a tab row above the chat, the way a browser does it, and puts each thread's agent logo (Codex, Claude Code, DeepSeek, WorkBuddy and the rest) on its tab.

Nothing inside the app bundle changes. A small background script adds the tab bar while the app runs, so the official signature stays intact and app updates keep working. You can use it with [CodexHost](https://github.com/BytePioneer-AI/codex-host) or on its own.

<table>
  <tr>
    <td width="33%" valign="top"><img src="assets/icons/sparkle.svg" width="20" height="20" align="top"> <b>3 commands to install</b><br>Copy, paste, done. No packages to install.</td>
    <td width="33%" valign="top"><img src="assets/icons/plug.svg" width="20" height="20" align="top"> <b>CodexHost optional</b><br>Works with it or without it.</td>
    <td width="33%" valign="top"><img src="assets/icons/shield-warning.svg" width="20" height="20" align="top"> <b>App left untouched</b><br>Nothing in <code>/Applications</code> is modified.</td>
  </tr>
</table>

## <img src="assets/icons/cursor-click.svg" width="20" height="20" align="top"> What you get

<table>
  <tr>
    <td width="50%" valign="top"><img src="assets/icons/tabs.svg" width="20" height="20" align="top"> <b>A tab per thread</b><br>Open a thread in the sidebar and it gets a tab. <kbd>+</kbd> starts a new chat.</td>
    <td width="50%" valign="top"><img src="assets/icons/keyboard.svg" width="20" height="20" align="top"> <b>Keyboard switching</b><br>Click a tab, or press <kbd>⌘1</kbd> to <kbd>⌘8</kbd>. <kbd>⌘9</kbd> jumps to the last tab.</td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/hand-grabbing.svg" width="20" height="20" align="top"> <b>Drag to reorder</b><br>The other tabs slide out of the way; <kbd>Esc</kbd> cancels. The tab drops wherever you let go.</td>
    <td valign="top"><img src="assets/icons/list-bullets.svg" width="20" height="20" align="top"> <b>Right-click menu</b><br>Close a tab, the others, or the ones to its right. <kbd>Shift</kbd><kbd>F10</kbd> opens it from the keyboard.</td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/robot.svg" width="20" height="20" align="top"> <b>Agent logos</b><br>With CodexHost, each tab shows the agent's logo. Hover for its name.</td>
    <td valign="top"><img src="assets/icons/pulse.svg" width="20" height="20" align="top"> <b>Running indicator</b><br>A blue dot marks a thread that is still running.</td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/x-circle.svg" width="20" height="20" align="top"> <b>Closing is safe</b><br><kbd>×</kbd> or middle-click closes the tab only. The thread is not deleted or archived.</td>
    <td valign="top"><img src="assets/icons/clock-counter-clockwise.svg" width="20" height="20" align="top"> <b>Remembers your order</b><br>Tab order survives restarts.</td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/dots-three-outline.svg" width="20" height="20" align="top"> <b>Thread options</b><br>Hover <b>Thread options…</b> in the tab menu and the sidebar's own menu opens beside it: rename, pin, archive and the rest.</td>
    <td valign="top"><img src="assets/icons/translate.svg" width="20" height="20" align="top"> <b>Speaks your language</b><br>Follows the language Codex is set to. 20 languages built in; anything else falls back to English.</td>
  </tr>
</table>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/tabs-dark.png">
  <img alt="The tab bar with four agents" src="assets/tabs-light.png">
</picture>

Drag a tab and the others slide out of the way. Right-click a tab to close the rest in one go.

<img alt="A tab dragged to a new position while the other tabs move aside, then its right-click menu used to close the other tabs" src="assets/drag-reorder.gif" width="800">

Right-click a tab for the tab actions. Hover **Thread options…** and the sidebar's own menu opens next to it, while the tab menu stays open.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/tab-menu-en-dark.png">
  <img alt="A tab's right-click menu with close tab, close other tabs, close tabs to the right and Thread options…, and the app's thread menu open beside it with rename, pin, archive and delete" src="assets/tab-menu-en-light.png" width="800">
</picture>

## <img src="assets/icons/puzzle-piece.svg" width="20" height="20" align="top"> Before you start

| You need | How to check |
|---|---|
| A Mac. Tested on macOS 27.0.1 | |
| `ChatGPT.app` (the Electron build with Codex) in `/Applications`. Tested on 26.1027.51404 and 26.1029.61003. `Codex.app` is matched too but untested | Open Finder → Applications |
| `/usr/bin/python3`, from Apple's Command Line Tools | Run `python3 --version` in Terminal. If macOS offers to install the tools, click Install |
| [CodexHost](https://github.com/BytePioneer-AI/codex-host): optional. Tested on 0.17.0 and 0.17.3 | Only needed for the CodexHost install and for agent logos |

> [!TIP]
> **Never used Terminal?** Press <kbd>⌘</kbd><kbd>Space</kbd>, type `Terminal`, press <kbd>Return</kbd>. Paste each command below and press <kbd>Return</kbd>.

## <img src="assets/icons/download-simple.svg" width="20" height="20" align="top"> Install

### <img src="assets/icons/number-circle-one.svg" width="20" height="20" align="top"> Download

```bash
git clone https://github.com/yuanruoyu515/chatgpt-codex-tabs.git
cd chatgpt-codex-tabs
```

### <img src="assets/icons/number-circle-two.svg" width="20" height="20" align="top"> Pick one install

<table>
  <tr>
    <th width="50%"><img src="assets/icons/plug.svg" width="20" height="20" align="top"> I use CodexHost</th>
    <th width="50%"><img src="assets/icons/lightning.svg" width="20" height="20" align="top"> I don't use CodexHost</th>
  </tr>
  <tr>
    <td valign="top">

```bash
python3 install.py
```

Start Codex Desktop through CodexHost, the way its README describes. The tab bar shows up about two seconds after the window loads.

✅ Agent logos on tabs<br>
💡 Add [codexhost-auto-launch](https://github.com/yuanruoyu515/codexhost-auto-launch) so opening from the Dock works too

</td>
    <td valign="top">

```bash
python3 install.py --standalone
```

If the app is open, quit it. Then open it from the Dock as usual. The window shows up, closes, and comes back a few seconds later with the tab bar.

✅ Works from the Dock, Finder and Spotlight<br>
➖ Tabs show titles only, no agent logos

</td>
  </tr>
</table>

Changed your mind? Run `install.py` again, with or without `--standalone`. Both use the same files, so it just switches.

<a id="codexhost-extension"></a>

<details>
<summary><b>On CodexHost: install it as a CodexHost extension instead</b></summary>
<br>

CodexHost can load the tab bar itself, so you don't need the LaunchAgent at all:

- **From the plugin market:** in Codex Desktop open Settings → Plugins (in CH Web, Plugins), find **Codex Tabs** and install it.
- **From this repository:** run `python3 build_extension.py`, then in Settings → Plugins → Import choose `dist/release/chatgpt-codex-tabs-<version>.zip`.

It's the same bar either way, and both read the same saved tab list. If the LaunchAgent is still installed, it steps aside while the extension is on, and `python3 uninstall.py` removes it. Turning the extension off in CodexHost removes the bar straight away. Opening the app from the Dock still needs CodexHost to take over the launch, which is what [codexhost-auto-launch](https://github.com/yuanruoyu515/codexhost-auto-launch) does.

The extension also works in CodexHost's own UI: in the browser (CH Web) and in the CodexHost desktop app, which wraps that same page. There the bar sits under the conversation header, and each tab carries the agent's icon. You can also move a tab into its own window. Drag it off the bar, or right-click it and pick **Open in new window**. The window shows just that thread, with no sidebar, and the tab leaves the bar.

- **In a browser** that opens a popup window. Nothing else is needed.
- **In the CodexHost desktop app** pages may not open windows, so this needs the local build with a small backend: run `python3 build_extension.py --windows` and import `dist/local/chatgpt-codex-tabs-<version>-windows.zip`. The backend is a Node process that CodexHost keeps running while the extension is on (about 40 MB). The windows come from a helper that starts with the first popped-out tab and quits when you close the last one. The plugin market won't accept this build because it starts a process, so the market version hides the option in the desktop app.

</details>

### <img src="assets/icons/number-circle-three.svg" width="20" height="20" align="top"> Check it

```bash
python3 doctor.py
```

Every line should read `[ok]`. Anything marked `[!!]` tells you what's missing; see [Troubleshooting](#troubleshooting). Once it passes you can delete the downloaded folder. Everything needed was copied to `~/Library/Application Support/chatgpt-tabs-inject/` and starts at login.

> [!TIP]
> **Let your AI agent do it.** [AGENTS.md](AGENTS.md) is written for coding agents: preconditions, exact commands, how to verify, and what not to touch. Paste this into Claude Code, Codex or any agent that can run shell commands:
>
> ```text
> Set up https://github.com/yuanruoyu515/chatgpt-codex-tabs on this Mac. Follow AGENTS.md in that repo and stop to ask me before restarting my desktop app.
> ```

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
<summary><b>Opening from the Dock with CodexHost</b></summary>
<br>

Stock CodexHost only takes over when you start the app through CodexHost. Open ChatGPT/Codex straight from the Dock, Finder or Spotlight and there is no debug port, so no tab bar.

My companion [codexhost-auto-launch](https://github.com/yuanruoyu515/codexhost-auto-launch) fixes that: it notices the cold start and hands it to CodexHost, and the tab bar follows. With CodexHost, Auto Launch and Tabs together, you open the app the usual way and get everything back. It needs macOS 13+ and Swift 6 from the Xcode Command Line Tools:

```bash
git clone https://github.com/yuanruoyu515/codexhost-auto-launch.git
cd codexhost-auto-launch
python3 install.py
```

If you installed the older helper from [codex-host#702](https://github.com/BytePioneer-AI/codex-host/pull/702), the installer migrates it. Don't install Auto Launch with the standalone install; that one already handles cold starts on its own.

On each cold start the app restarts once (the window flashes briefly). That restart is CodexHost taking over.

</details>

<a id="troubleshooting"></a>

## <img src="assets/icons/stethoscope.svg" width="20" height="20" align="top"> Troubleshooting

Run `python3 doctor.py` and look at the first `[!!]` line.

| `[!!]` line | What it means | What to do |
|---|---|---|
| `Desktop app` | ChatGPT.app / Codex.app is not in `/Applications` | Install the Codex desktop app first |
| `CodexHost` | You picked the CodexHost install but CodexHost isn't there | Install CodexHost, or switch: `python3 install.py --standalone` |
| `Injector LaunchAgent` | The background script isn't running | Run `python3 install.py` again (add `--standalone` if that's your install) |
| `App started with a debug port` | The app is closed, or was opened without the port | CodexHost: quit and start it through CodexHost, or install [codexhost-auto-launch](https://github.com/yuanruoyu515/codexhost-auto-launch) for Dock launches. Standalone: quit and open it again |
| `Tab bar injected` | The port is there but the bar isn't yet | Wait 5 seconds and run `doctor.py` again. Still failing? The app may have changed; [open an issue](https://github.com/yuanruoyu515/chatgpt-codex-tabs/issues) with the `inject.log` lines `doctor.py` prints |

## <img src="assets/icons/trash.svg" width="20" height="20" align="top"> Uninstall

```bash
python3 uninstall.py
rm -rf ~/Library/Application\ Support/chatgpt-tabs-inject
```

A tab bar that is already on screen goes away on the next reload or app restart.

## <img src="assets/icons/warning-circle.svg" width="20" height="20" align="top"> Limits

- Local Codex threads only. Remote hosts, cloud tasks and plain ChatGPT chats do not get tabs yet.
- **Thread options…** needs the thread's row in the sidebar. If the thread sits in a collapsed project, the tab menu can only close tabs.
- Only the main window has a tab bar. Windows opened with "Open in new window" do not.
- Without CodexHost there are no sidebar agent icons, so tabs show titles only.
- In standalone mode, every cold start costs one extra app launch, a few seconds.
- It depends on the app's DOM attributes. If an update renames `data-app-action-sidebar-thread-*` or the `open-in-main-window` message, the bar stops appearing until the selectors are updated. `doctor.py` will still show the injector running.

> [!WARNING]
> The debug port only listens on `127.0.0.1`, but any program running on your Mac can connect to it and run code inside the app. That holds in both modes; CodexHost opens the same port.

## <img src="assets/icons/tree-structure.svg" width="20" height="20" align="top"> How it works

<details>
<summary><b>The technical part</b></summary>
<br>

1. The app runs with `--remote-debugging-port` bound to `127.0.0.1`. CodexHost passes the flag when it starts the app. In standalone mode, `inject.py` watches for an app process younger than 20 seconds that lacks it, quits that process, and reopens the app with `open -a … --args --remote-debugging-port=<free port>`.
2. `src/inject.py` runs as a LaunchAgent. It watches `ps` for the app process with that flag, reads `http://127.0.0.1:<port>/json` and finds the main window (`app://-/index.html`).
3. It sends `src/renderer.js` and `src/tabs.css` over the DevTools protocol with `Runtime.evaluate`. They are versioned by their hash, so a reload or a changed file gets re-injected within a few seconds and an unchanged one is left alone.
4. `renderer.js` reads the sidebar rows (`data-app-action-sidebar-thread-*`) to build tabs. With CodexHost, it copies the agent logo from CodexHost's `data-codexhost-sidebar-agent-icon` span and caches it per agent in `localStorage`, so a tab keeps its logo while its sidebar row is collapsed or scrolled away.
5. Switching tabs clicks the sidebar row, or falls back to the app's own `open-in-main-window` message. Right-clicking a tab opens the tab bar's own menu. Hovering its **Thread options…** item sends a right-click to that row, so the app opens its own menu. That menu is native, so the tab actions can't be added to it. It opens on hover rather than on click because macOS puts a native menu under the pointer when it opens right after a click, whatever position the app asks for.
6. As a CodexHost extension, the same `renderer.js` runs through CodexHost's desktop extension API. `build_extension.py` wraps it with `codexhost/activate.js` into `desktop.js` and ships `tabs.css` as `desktop.css`. CodexHost injects both. The bar touches the app's own elements only through CodexHost's data-attribute marks, and CodexHost removes the bar, the stylesheet and the marks when the extension is turned off.
7. In CodexHost's own UI the same file runs again, wrapped by `codexhost/web.mjs` into the `web` entry (`web/index.mjs`, with `tabs.css` plus `src/tabs-web.css`). There it doesn't read the app's internals: the selected thread comes from `api.session`. Titles, agent and running state come from the sidebar rows' data attributes, read only, or from `api.threads.watchTree` for threads hidden in a collapsed folder. The bar mounts into the conversation column with `api.dom.mount`. A popped-out window opens `?session=<id>&cxTabsWindow=1`, and in that window the extension hides the sidebar instead of showing a bar. In the desktop app, the local build's backend (`codexhost/backend/`) runs `window-helper.js` with the system's `osascript`. That helper draws native windows with WebKit, all sharing one cookie store kept in memory. It signs in with the local link CodexHost writes to `web-service-ready.json`, sent over stdin, never on a command line.

I tried patching first: copy the app, edit `app.asar`, re-sign it ad hoc. macOS refused to launch it (spawn error 163 from restricted entitlements, then library validation failing on mixed Team IDs), and every official update would have meant doing it all again. Runtime injection skips all of that, and I'd pick it again.

| Path | What it is |
|---|---|
| `src/renderer.js` | The tab bar. Runs inside the app's main window |
| `src/tabs.css` | The tab bar's stylesheet |
| `src/tabs-web.css` | Extra styles for CodexHost's own UI |
| `src/inject.py` | The injector. A minimal DevTools client, standard library only |
| `codexhost/` | The CodexHost extension: manifest, entry wrappers, icon, and the local build's window backend |
| `build_extension.py` | Builds the CodexHost extension package into `dist/` |
| `install.py` / `uninstall.py` | Register or remove the LaunchAgent |
| `doctor.py` | Read-only health check |
| `AGENTS.md` | Setup instructions for AI agents |

</details>

## Credits

- Tab design follows [Horizontal Tabs](https://github.com/b-nnett/codexplusplus-horizontal-tabs). The code here is a separate implementation.
- Agent logos come from [CodexHost](https://github.com/BytePioneer-AI/codex-host) at runtime. None are shipped in this repo.
- Section icons: [Phosphor Icons](https://phosphoricons.com) (MIT).

Made by Ruoyu. Find me on Threads: [@realtimyry](https://www.threads.com/@realtimyry).

[MIT License](LICENSE)
