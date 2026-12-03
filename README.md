<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark.png">
  <img alt="ChatGPT Codex Tabs: a row of tabs above the chat, each with its agent's logo" src="assets/banner-light.png">
</picture>

<p align="center">
  <a href="https://github.com/yuanruoyu515/chatgpt-codex-tabs/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/yuanruoyu515/chatgpt-codex-tabs?label=release&color=4285F4"></a>
  <img alt="macOS" src="https://img.shields.io/badge/platform-macOS-EA4335?logo=apple&logoColor=white">
  <a href="#install-as-a-codexhost-plugin"><img alt="CodexHost plugin" src="https://img.shields.io/badge/CodexHost-plugin-34A853"></a>
  <img alt="Python 3, standard library only" src="https://img.shields.io/badge/Python_3-stdlib_only-F9AB00?logo=python&logoColor=white">
  <img alt="20 languages" src="https://img.shields.io/badge/languages-20-A142F4">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-12B5CB"></a>
  <a href="https://linux.do/"><img alt="LINUX DO community" src="https://img.shields.io/badge/community-LINUX%20DO-FA7B17"></a>
  <a href="https://www.threads.com/@realtimyry"><img alt="Threads @realtimyry" src="https://img.shields.io/badge/Threads-@realtimyry-18181B?logo=threads&logoColor=white"></a>
</p>

<p align="center"><b>English</b> · <a href="README.zh-CN.md">简体中文</a> · <a href="AGENTS.md">Setup guide for AI agents</a></p>

<p align="center">
  <a href="https://github.com/BytePioneer-AI/codex-host">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="assets/brand/works-with-codexhost-dark.svg">
      <img alt="works with CodexHost" src="assets/brand/works-with-codexhost.svg" width="300">
    </picture>
  </a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/brand/logo-dark.svg">
  <img alt="The Codex Tabs duck holding a blue tabbed window" src="assets/brand/logo.svg" width="120" align="right">
</picture>

Codex keeps every thread in the sidebar. With four or five going at once, I kept scrolling that sidebar to find the one I had open a minute ago. So this adds a row of tabs above the chat, like a browser, with each thread's agent logo on its tab: Codex, Claude Code, DeepSeek, WorkBuddy and the rest.

It runs in three places: the Codex desktop app, CodexHost's Web UI in a browser, and the CodexHost desktop app. Nothing in `/Applications` is modified.

## <img src="assets/icons/sparkle.svg" width="20" height="20" align="top"> New in 1.1 and 1.2

<table>
  <tr>
    <td width="50%" valign="top"><img src="assets/icons/globe.svg" width="20" height="20" align="top"> <b>CodexHost's own app and Web UI</b><br>The plugin now runs in CodexHost's Web UI and in the CodexHost desktop app too, not only in Codex. The bar sits under the conversation header and follows the app's colors.</td>
    <td width="50%" valign="top"><img src="assets/icons/arrow-square-out.svg" width="20" height="20" align="top"> <b>Pop a tab out into its own window</b><br>Drag a tab off the bar, or right-click it and pick <b>Open in new window</b>. The window shows just that thread, with no sidebar. <b>Move back to main window</b> at its top right puts it back as a tab.</td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/pulse.svg" width="20" height="20" align="top"> <b>Waiting dot</b><br>Blue means the thread is running. Orange means it's waiting for you.</td>
    <td valign="top"><img src="assets/icons/package.svg" width="20" height="20" align="top"> <b>Ready-made downloads</b><br>Every <a href="https://github.com/yuanruoyu515/chatgpt-codex-tabs/releases/latest">release</a> carries the plugin zip and a standalone package. No clone needed.</td>
  </tr>
</table>

<img alt="CodexHost's app with the tab bar under the conversation header; a thread popped out into its own window sits beside it, showing only that conversation" src="assets/web-windows.png" width="800">

<img alt="The tab bar in CodexHost's app, with a tab's right-click menu: close tab, close other tabs, close tabs to the right, open in new window" src="assets/web-menu.png" width="800">

## <img src="assets/icons/cursor-click.svg" width="20" height="20" align="top"> What you get

<table>
  <tr>
    <td width="50%" valign="top"><img src="assets/icons/tabs.svg" width="20" height="20" align="top"> <b>A tab per thread</b><br>Open a thread and it gets a tab. <kbd>+</kbd> starts a new chat.</td>
    <td width="50%" valign="top"><img src="assets/icons/keyboard.svg" width="20" height="20" align="top"> <b>Keyboard switching</b><br>Click a tab, or press <kbd>⌘1</kbd> to <kbd>⌘8</kbd>. <kbd>⌘9</kbd> jumps to the last tab.</td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/hand-grabbing.svg" width="20" height="20" align="top"> <b>Drag to reorder</b><br>The other tabs slide out of the way; <kbd>Esc</kbd> cancels.</td>
    <td valign="top"><img src="assets/icons/list-bullets.svg" width="20" height="20" align="top"> <b>Right-click menu</b><br>Close a tab, the others, or the ones to its right. <kbd>Shift</kbd><kbd>F10</kbd> opens it from the keyboard.</td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/robot.svg" width="20" height="20" align="top"> <b>Agent logos</b><br>With CodexHost, each tab shows its agent's logo. Hover for the name.</td>
    <td valign="top"><img src="assets/icons/x-circle.svg" width="20" height="20" align="top"> <b>Closing is safe</b><br><kbd>×</kbd> or a middle click closes the tab only. The thread is not deleted or archived.</td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/dots-three-outline.svg" width="20" height="20" align="top"> <b>Thread options</b><br>In the Codex desktop app, hover <b>Thread options…</b> in the tab menu and the sidebar's own menu opens beside it: rename, pin, archive and the rest.</td>
    <td valign="top"><img src="assets/icons/translate.svg" width="20" height="20" align="top"> <b>Speaks your language</b><br>Follows the app's language. 20 languages built in; anything else falls back to English.</td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/clock-counter-clockwise.svg" width="20" height="20" align="top"> <b>Remembers your order</b><br>Tab order survives restarts.</td>
    <td valign="top"><img src="assets/icons/shield-warning.svg" width="20" height="20" align="top"> <b>App left untouched</b><br>The official signature stays intact and app updates keep working.</td>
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

## <img src="assets/icons/download-simple.svg" width="20" height="20" align="top"> Pick your install

<table>
  <tr>
    <th width="33%"><img src="assets/icons/plug.svg" width="20" height="20" align="top"><br>I use CodexHost</th>
    <th width="33%"><img src="assets/icons/package.svg" width="20" height="20" align="top"><br>I want the zip</th>
    <th width="33%"><img src="assets/icons/lightning.svg" width="20" height="20" align="top"><br>I don't use CodexHost</th>
  </tr>
  <tr>
    <td valign="top">Install <b>Codex Tabs</b> from CodexHost's plugin market. Works in Codex, CodexHost's Web UI and the CodexHost desktop app.<br><br><a href="#install-as-a-codexhost-plugin">Plugin market ↓</a></td>
    <td valign="top">Download <a href="https://github.com/yuanruoyu515/chatgpt-codex-tabs/releases/latest/download/chatgpt-codex-tabs.zip"><code>chatgpt-codex-tabs.zip</code></a> and import it in CodexHost.<br><br><a href="#install-as-a-codexhost-plugin">Import the zip ↓</a></td>
    <td valign="top">A background script adds the bar to the Codex desktop app on its own.<br><br><a href="#install-without-codexhost">Standalone install ↓</a></td>
  </tr>
</table>

### Before you start

| You need | Notes |
|---|---|
| A Mac | Tested on macOS 27.0.1 |
| `ChatGPT.app` (the Electron build with Codex) in `/Applications` | Tested on 26.1027.51404 and 26.1029.61003. `Codex.app` is matched too but untested |
| [CodexHost](https://github.com/BytePioneer-AI/codex-host), for the plugin | Tested on 0.17 to 0.32. Not needed for the standalone install |
| `/usr/bin/python3`, for the standalone install | Run `python3 --version` in Terminal. If macOS offers to install the tools, click Install |

<a id="install-as-a-codexhost-plugin"></a>

### <img src="assets/icons/number-circle-one.svg" width="20" height="20" align="top"> As a CodexHost plugin

1. **From the plugin market:** open the plugin center (Settings → Plugins in the Codex desktop app, **Plugins** in CodexHost's Web UI and desktop app), search for **Codex Tabs** and install it.
2. **Or from a release:** download [`chatgpt-codex-tabs.zip`](https://github.com/yuanruoyu515/chatgpt-codex-tabs/releases/latest/download/chatgpt-codex-tabs.zip), then in the plugin center choose **Import plugin** and pick the zip.

That's it. Turning the plugin off removes the bar straight away. In the Codex desktop app, CodexHost has to start the app for the bar to appear; to make opening from the Dock work too, add [codexhost-auto-launch](#opening-from-the-dock-with-codexhost).

<details>
<summary><b>Popping tabs out in the CodexHost desktop app</b></summary>
<br>

In a browser, a popped-out tab opens as a popup window, and nothing else is needed. The CodexHost desktop app doesn't let pages open windows, so there the plugin needs a small backend that draws the windows itself. The plugin market won't accept a package that starts processes, so the market version hides **Open in new window** in the desktop app. To get it, build the local package:

```bash
git clone https://github.com/yuanruoyu515/chatgpt-codex-tabs.git
cd chatgpt-codex-tabs
python3 build_extension.py --windows
```

Import `dist/local/chatgpt-codex-tabs-<version>-windows.zip`. The backend is a Node process that CodexHost keeps running while the plugin is on, about 40 MB. The windows come from a helper that starts with the first popped-out tab and quits when you close the last one. A later market update replaces this build; import it again after one.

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

> [!TIP]
> **Let your AI agent do it.** [AGENTS.md](AGENTS.md) is written for coding agents: preconditions, exact commands, how to verify, and what not to touch. Paste this into Claude Code, Codex or any agent that can run shell commands:
>
> ```text
> Set up https://github.com/yuanruoyu515/chatgpt-codex-tabs on this Mac. Follow AGENTS.md in that repo and stop to ask me before restarting my desktop app.
> ```

<a id="troubleshooting"></a>

## <img src="assets/icons/stethoscope.svg" width="20" height="20" align="top"> Troubleshooting

**Plugin:** no bar in CodexHost? Check that **Codex Tabs** is switched on in the plugin center. In the Codex desktop app, the app must have been started by CodexHost.

**Standalone script:** run `python3 doctor.py` and look at the first `[!!]` line.

| `[!!]` line | What it means | What to do |
|---|---|---|
| `Desktop app` | ChatGPT.app / Codex.app is not in `/Applications` | Install the Codex desktop app first |
| `CodexHost` | You picked the CodexHost install but CodexHost isn't there | Install CodexHost, or switch: `python3 install.py --standalone` |
| `Injector LaunchAgent` | The background script isn't running | Run `python3 install.py` again (add `--standalone` if that's your install) |
| `App started with a debug port` | The app is closed, or was opened without the port | CodexHost: quit and start it through CodexHost, or install [codexhost-auto-launch](https://github.com/yuanruoyu515/codexhost-auto-launch). Standalone: quit and open it again |
| `Tab bar injected` | The port is there but the bar isn't yet | Wait 5 seconds and run `doctor.py` again. Still failing? The app may have changed; [open an issue](https://github.com/yuanruoyu515/chatgpt-codex-tabs/issues) with the `inject.log` lines `doctor.py` prints |

## <img src="assets/icons/trash.svg" width="20" height="20" align="top"> Uninstall

**Plugin:** remove **Codex Tabs** in CodexHost's plugin center.

**Standalone script:**

```bash
python3 uninstall.py
rm -rf ~/Library/Application\ Support/chatgpt-tabs-inject
```

A tab bar that is already on screen goes away on the next reload or app restart.

## <img src="assets/icons/warning-circle.svg" width="20" height="20" align="top"> Limits

- In the Codex desktop app, only local Codex threads get tabs. Remote hosts, cloud tasks and plain ChatGPT chats don't yet.
- **Thread options…** needs the thread's row in the sidebar. If the thread sits in a collapsed project, the tab menu can only close tabs. CodexHost's Web UI has no such menu, so it offers **Open in new window** instead.
- Popping tabs out works in CodexHost's Web UI and desktop app, not in the Codex desktop app.
- Without CodexHost there are no agent logos, so tabs show titles only.
- In standalone mode, every cold start costs one extra app launch, a few seconds.
- The bar relies on the app's DOM attributes. If an update renames them, the bar stops appearing until the selectors are updated.

> [!WARNING]
> The standalone script and CodexHost both open the Codex app's debug port on `127.0.0.1`. Only this Mac can reach it, but any program running on it can connect and run code inside the app.

## <img src="assets/icons/tree-structure.svg" width="20" height="20" align="top"> How it works

<details>
<summary><b>The technical part</b></summary>
<br>

1. **One renderer, three hosts.** `src/renderer.js` is a single function. The standalone injector calls it with `{css}`, the CodexHost plugin with `{ext}` in the Codex desktop app and `{web}` in CodexHost's own UI.
2. **Codex desktop app.** The app runs with `--remote-debugging-port` bound to `127.0.0.1`; CodexHost passes the flag, or in standalone mode `inject.py` quits a fresh launch without it and reopens the app with it. `src/inject.py` (a LaunchAgent) finds the main window (`app://-/index.html`) and sends `renderer.js` and `tabs.css` over the DevTools protocol, versioned by their hash. As a CodexHost plugin, the same file runs through CodexHost's desktop extension API instead.
3. **Reading Codex.** Tabs come from the sidebar rows (`data-app-action-sidebar-thread-*`). With CodexHost, the agent logo is copied from its `data-codexhost-sidebar-agent-icon` span and cached per agent. Switching clicks the sidebar row, or falls back to the app's `open-in-main-window` message. **Thread options…** replays a right-click on that row so the app opens its native menu. It opens on hover because macOS puts a native menu under the pointer when it opens right after a click.
4. **CodexHost's own UI.** `codexhost/web.mjs` wraps the renderer into the plugin's `web` entry. The selected thread comes from `api.session`; titles, agents and running state come from the sidebar rows' data attributes (read only) or `api.threads.watchTree`. The bar mounts into the conversation column with `api.dom.mount`.
5. **Pop-out windows.** A popped-out window loads `?session=<id>&cxTabsWindow=1`, where the plugin hides the sidebar. Browsers open it with `window.open`. In the CodexHost desktop app the local build's backend (`codexhost/backend/`) runs `window-helper.js` with the system's `osascript`, which draws native WebKit windows sharing one in-memory cookie store. It signs in with the local link CodexHost writes to `web-service-ready.json`, passed over stdin, never on a command line.
6. **Moving back.** **Move back to main window** writes the thread to the plugin's shared settings (`api.storage`), which reach every CodexHost page, even a window in another process. The main window picks it up, adds the tab and opens it. A browser popup then closes itself; in the desktop app the backend closes the window and brings CodexHost forward, because WebKit only lets a page close windows that script opened.
7. **Clean exits.** The plugin changes the app's own elements only through CodexHost's data-attribute marks, and CodexHost removes the bar, the styles and the marks when the plugin is turned off.

I tried patching first: copy the app, edit `app.asar`, re-sign it ad hoc. macOS refused to launch it (spawn error 163 from restricted entitlements, then library validation failing on mixed Team IDs), and every official update would have meant doing it all again. Runtime injection skips all of that.

| Path | What it is |
|---|---|
| `src/renderer.js` | The tab bar |
| `src/tabs.css` / `src/tabs-web.css` | Its styles; the second one only for CodexHost's own UI |
| `src/inject.py` | The standalone injector, a minimal DevTools client using only the standard library |
| `codexhost/` | The CodexHost plugin: manifest, entry wrappers, icon, and the local build's window backend |
| `build_extension.py` | Builds the plugin zip and the standalone package into `dist/` |
| `install.py` / `uninstall.py` / `doctor.py` | Register, remove and check the LaunchAgent |
| `AGENTS.md` | Setup instructions for AI agents |

</details>

## Credits

- Tab design follows [Horizontal Tabs](https://github.com/b-nnett/codexplusplus-horizontal-tabs). The code here is a separate implementation.
- Agent logos come from [CodexHost](https://github.com/BytePioneer-AI/codex-host) at runtime. The otter in the "works with CodexHost" badge is CodexHost's logo, used to point to that project. This repo is not affiliated with it.
- Section icons: [Phosphor Icons](https://phosphoricons.com) (MIT).

Made by Ruoyu. Find me on Threads: [@realtimyry](https://www.threads.com/@realtimyry).

[MIT License](LICENSE)
