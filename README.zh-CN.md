<a href="https://github.com/BytePioneer-AI/codex-host"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark.png">
  <img alt="ChatGPT Codex Tabs：对话区上方的一排标签，每个标签带 Agent logo；旁边是 works with CodexHost 徽章（点击打开 CodexHost）和 Codex Tabs 小鸭子" src="assets/banner-light.png">
</picture></a>

<p align="center">
  <a href="https://github.com/yuanruoyu515/chatgpt-codex-tabs/releases/latest"><img alt="最新版本" src="https://img.shields.io/github/v/release/yuanruoyu515/chatgpt-codex-tabs?style=flat-square&label=release&labelColor=24292F&color=1F6FEB"></a>
  <img alt="macOS" src="https://img.shields.io/badge/macOS-only-1F6FEB?style=flat-square&logo=apple&logoColor=white&labelColor=24292F">
  <a href="#装成-codexhost-插件"><img alt="CodexHost 插件" src="https://img.shields.io/badge/CodexHost-plugin-1F6FEB?style=flat-square&labelColor=24292F"></a>
  <img alt="Python 3，只用标准库" src="https://img.shields.io/badge/Python_3-stdlib_only-1F6FEB?style=flat-square&logo=python&logoColor=white&labelColor=24292F">
  <a href="LICENSE"><img alt="MIT 许可" src="https://img.shields.io/badge/license-MIT-1F6FEB?style=flat-square&labelColor=24292F"></a>
  <a href="https://linux.do/"><img alt="LINUX DO 社区" src="https://img.shields.io/badge/community-LINUX_DO-1F6FEB?style=flat-square&labelColor=24292F"></a>
</p>

<p align="center">
  <a href="#安装"><b>安装</b></a> &nbsp;·&nbsp;
  <a href="#功能">功能</a> &nbsp;·&nbsp;
  <a href="#排查">排查</a> &nbsp;·&nbsp;
  <a href="AGENTS.md">给 AI Agent 的配置说明</a> &nbsp;·&nbsp;
  <a href="README.md">English</a>
</p>

<br>

Codex 把所有对话都放在侧栏里。同时开着四五个对话的时候，我老是在侧栏里上下翻，找一分钟前还开着的那个。所以我在对话上方加了一排浏览器那样的标签，每个标签上带着这个对话的 Agent logo：Codex、Claude Code、DeepSeek、WorkBuddy 等等。

三个地方都能用：Codex 桌面版、浏览器里的 CodexHost 网页版，以及 CodexHost 桌面版。`/Applications` 里的东西一样都不改。

> [!NOTE]
> **1.9 新功能：**CodexHost 里的子对话现在在标签栏内**向下展开为第二行**，第一行始终只留主对话，`⌘1`–`⌘9` 不会错位；只要主对话下存在实时子对话，即使还没点开也会立刻显示数量、最紧急状态点和可点击的虚线气泡，并支持在第二行拖动排序。弹出窗口的「放回主窗口」改为流式嵌入对话标题栏（不再遮挡右上角图标或右侧栏）；手机遥控端（手机 Web / PWA / Android 客户端 / 窄屏手机布局）自动禁用本插件，不干扰官方移动端切换方案。此前 1.7–1.8 已陆续支持群聊标签、子对话归组、归档/已删对话一键恢复页、「对话选项…」与拆出独立窗口；每个 [Release](https://github.com/yuanruoyu515/chatgpt-codex-tabs/releases/latest) 都附带插件 zip 和独立安装包。

<p align="center">
  <img alt="CodexHost 里的标签栏在对话标题下面；旁边是拆出来的独立窗口，只显示这一个对话" src="assets/web-windows-cutout.png" width="860">
</p>

<a id="功能"></a>

## <img src="assets/icons/cursor-click.svg" width="22" height="22" align="top"> 功能

<table>
  <tr>
    <td width="50%" valign="top"><img src="assets/icons/tabs.svg" width="18" height="18" align="top">&nbsp; <b>一个对话一个标签</b><br><sub>打开一个对话，它就有了自己的标签。<kbd>+</kbd> 新建对话。</sub></td>
    <td width="50%" valign="top"><img src="assets/icons/keyboard.svg" width="18" height="18" align="top">&nbsp; <b>键盘切换</b><br><sub>点标签，或者按 <kbd>⌘1</kbd> 到 <kbd>⌘8</kbd>。<kbd>⌘9</kbd> 跳到最后一个。</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/hand-grabbing.svg" width="18" height="18" align="top">&nbsp; <b>拖动排序</b><br><sub>其他标签会自动让开；按 <kbd>Esc</kbd> 取消。</sub></td>
    <td valign="top"><img src="assets/icons/list-bullets.svg" width="18" height="18" align="top">&nbsp; <b>右键菜单</b><br><sub>关闭这个标签、其他标签或右侧标签。键盘上按 <kbd>Shift</kbd><kbd>F10</kbd> 也能打开。</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/arrow-square-out.svg" width="18" height="18" align="top">&nbsp; <b>拆成独立窗口</b><br><sub>把标签拖出标签栏，或者右键选「在新窗口中打开」。Codex 桌面版会在一个新的 App 窗口里打开这个对话；CodexHost 里的新窗口只显示这一个对话，没有侧栏。</sub></td>
    <td valign="top"><img src="assets/icons/pulse.svg" width="18" height="18" align="top">&nbsp; <b>状态</b><br><sub>和侧栏一样：运行中转圈，等你处理是橙点，出错是红点。跑完还没看的对话，Codex 里是蓝点，CodexHost 里是绿点。</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/robot.svg" width="18" height="18" align="top">&nbsp; <b>Agent logo</b><br><sub>装了 CodexHost，每个标签都带 Agent 的 logo，鼠标停上去能看到名字。</sub></td>
    <td valign="top"><img src="assets/icons/x-circle.svg" width="18" height="18" align="top">&nbsp; <b>放心关</b><br><sub>点 <kbd>×</kbd> 或中键只关标签，对话不会被删除或归档。</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/dots-three-outline.svg" width="18" height="18" align="top">&nbsp; <b>对话选项</b><br><sub>鼠标移到标签菜单的「对话选项…」上，侧栏原本的菜单会在旁边弹出：重命名、置顶、归档都在里面。Codex 桌面版和 CodexHost 里都能用。</sub></td>
    <td valign="top"><img src="assets/icons/translate.svg" width="18" height="18" align="top">&nbsp; <b>跟随语言</b><br><sub>界面语言跟着 App 设置走，内置 20 种语言，其他语言显示英文。</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/tree-structure.svg" width="18" height="18" align="top">&nbsp; <b>子对话第二行展开</b><br><sub>CodexHost 里的委派和交接子对话归在主对话下、向下展开为第二行，实时显示未点开的状态气泡并支持拖动排序；<kbd>⌘1</kbd>–<kbd>⌘9</kbd> 始终只切第一行主对话。</sub></td>
    <td valign="top"><img src="assets/icons/tabs.svg" width="18" height="18" align="top">&nbsp; <b>群聊标签与归档恢复</b><br><sub>群聊也有标签、实时状态和「群聊选项…」。已归档或已删除的标签会显示说明页，归档对话点一下即可恢复。</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="assets/icons/clock-counter-clockwise.svg" width="18" height="18" align="top">&nbsp; <b>记住顺序</b><br><sub>重启后主标签顺序、分组展开状态和第二行子对话排序都在。</sub></td>
    <td valign="top"><img src="assets/icons/shield-warning.svg" width="18" height="18" align="top">&nbsp; <b>不动 App 本体，手机端自动避让</b><br><sub>官方签名完好，App 照常更新；CodexHost 手机遥控端会自动禁用本插件。</sub></td>
  </tr>
</table>

### 在 Codex 桌面版里

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/tabs-dark.png">
  <img alt="带四种 Agent logo 的标签栏" src="assets/tabs-light.png">
</picture>

拖动一个标签，其他标签跟着让开。右键一下，就能把其余标签一次关掉。

<p align="center">
  <img alt="拖动一个标签换位置，其他标签跟着让开，再用右键菜单关掉其他标签" src="assets/drag-reorder.gif" width="820">
</p>

鼠标移到「对话选项…」上，侧栏原本的菜单就在旁边打开，标签菜单也不会消失。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/tab-menu-zh-dark.png">
  <img alt="标签的右键菜单：关闭标签、关闭其他标签、关闭右侧标签、对话选项…；旁边是 App 自己的对话菜单，有重命名、置顶、归档、永久删除等" src="assets/tab-menu-zh-light.png" width="820">
</picture>

### 在 CodexHost 里

标签栏在对话标题下面，颜色跟着 App 走。标签菜单支持「在新窗口中打开」和「关闭所有标签」，「对话选项…」打开的是 CodexHost 自己的会话菜单：置顶、移动到分区、重命名、分叉、复制链接、归档、删除。群聊同样有独立标签、实时状态和「群聊选项…」；已归档或已删除的对话标签会显示专属说明页，归档对话点一下即可取消归档并打开。

子对话（委派和上下文交接出来的对话）归在主对话下面，并在标签栏内**向下展开为第二行**，第一行始终只留主对话，`⌘1`–`⌘9` 不会错位。插件会从侧栏和 `watchTree` 实时发现已打开主标签下的所有子对话：即使还没点开，主标签旁也会立刻显示数量徽章和最紧急状态点，第二行以虚线气泡展示未点开的子对话，点一下即可打开，也支持在第二行拖动排序。关掉已打开的子对话标签会退回成虚线气泡而不会永久隐藏；关掉主对话标签会连同整组一起关，拖动主标签时整组一起移动。

在 CodexHost 手机遥控端（手机浏览器、PWA、Android 客户端以及 `< 640 px` 手机窄屏布局），本插件会自动彻底禁用、零副作用，把切换留给官方移动端界面。拆出的独立窗口将「放回主窗口」流式放进对话标题栏尾随区域，不再遮挡右上角按钮或右侧栏。

<p align="center">
  <img alt="CodexHost 里子对话向下展开为第二行的标签栏，展示已打开子对话、未点开的虚线状态气泡、收起的分组与群聊标签" src="assets/web-subthreads-cutout.png" width="860">
</p>

<p align="center">
  <img alt="CodexHost 里的标签栏和标签右键菜单：关闭标签、关闭其他标签、关闭右侧标签、在新窗口中打开" src="assets/web-menu-cutout.png" width="760">
</p>

<a id="安装"></a>

## <img src="assets/icons/download-simple.svg" width="22" height="22" align="top"> 安装

<table>
  <tr>
    <th width="33%"><img src="assets/icons/plug.svg" width="22" height="22"><br>我用 CodexHost</th>
    <th width="33%"><img src="assets/icons/package.svg" width="22" height="22"><br>我要 zip 包</th>
    <th width="33%"><img src="assets/icons/lightning.svg" width="22" height="22"><br>我不用 CodexHost</th>
  </tr>
  <tr>
    <td valign="top"><sub>在 CodexHost 插件市场装 <b>Codex 标签栏</b>。Codex、CodexHost 网页版和桌面版都能用。</sub><br><br><a href="#装成-codexhost-插件">插件市场 ↓</a></td>
    <td valign="top"><sub>下载 <a href="https://github.com/yuanruoyu515/chatgpt-codex-tabs/releases/latest/download/chatgpt-codex-tabs.zip"><code>chatgpt-codex-tabs.zip</code></a>，在 CodexHost 里导入。</sub><br><br><a href="#装成-codexhost-插件">导入 zip ↓</a></td>
    <td valign="top"><sub>用一个后台脚本，单独给 Codex 桌面版加上标签栏。</sub><br><br><a href="#不用-codexhost独立安装">独立安装 ↓</a></td>
  </tr>
</table>

> [!TIP]
> **让 AI Agent 帮你装。**[AGENTS.md](AGENTS.md) 是写给编程 Agent 看的：前提条件、具体命令、怎么验证、哪些东西不能碰。把下面这段贴给 Claude Code、Codex 或任何能跑命令的 Agent：
>
> ```text
> Set up https://github.com/yuanruoyu515/chatgpt-codex-tabs on this Mac. Follow AGENTS.md in that repo and stop to ask me before restarting my desktop app.
> ```

### 开始之前

| 需要 | 说明 |
|---|---|
| 一台 Mac | 在 macOS 27.0.1 上测过 |
| `/Applications` 里的 `ChatGPT.app`（带 Codex 的 Electron 版） | 测过 26.1027.51404 和 26.1029.61003。`Codex.app` 也能识别，但没测过 |
| [CodexHost](https://github.com/BytePioneer-AI/codex-host)，插件要用 | 测过 0.17 及以上版本。独立安装用不着 |
| `/usr/bin/python3`，独立安装要用 | 在终端运行 `python3 --version`。如果 macOS 提示安装开发者工具，点「安装」 |

<a id="装成-codexhost-插件"></a>

### <img src="assets/icons/number-circle-one.svg" width="20" height="20" align="top"> 装成 CodexHost 插件

1. **从插件市场装：**打开插件中心（Codex 桌面版是「设置 → 插件」，CodexHost 网页版和桌面版是左侧的「插件」），搜 **Codex 标签栏**，安装。
2. **或者用 Release 里的包：**下载 [`chatgpt-codex-tabs.zip`](https://github.com/yuanruoyu515/chatgpt-codex-tabs/releases/latest/download/chatgpt-codex-tabs.zip)，在插件中心点「导入插件」，选这个 zip。

装好就能用。在插件中心关掉它，标签栏马上消失。在 Codex 桌面版里，App 要由 CodexHost 启动才会有标签栏；想从 Dock 直接打开也有，再装 [codexhost-auto-launch](#从-dock-打开-codex-app)。

<a id="local-build"></a>

<details>
<summary><b>在 CodexHost 桌面版里拆出窗口</b></summary>
<br>

在浏览器里，拆出来的标签会开成弹出窗口，不用另外装什么。CodexHost 桌面版不让网页自己开窗口，所以插件带了一个小后端，由它来画窗口。后端是一个 Node 进程，插件开着时 CodexHost 会让它一直运行，约 40 MB。macOS 上，窗口由一个辅助进程画出来，拆出第一个标签时启动，最后一个窗口关掉就退出。Windows 上，拆出来的标签用 Microsoft Edge 的应用窗口打开（没装 Edge 就用 Chrome）。这个浏览器用插件数据目录里的单独配置，不碰你自己的浏览器资料。

</details>

<a id="不用-codexhost独立安装"></a>

### <img src="assets/icons/number-circle-two.svg" width="20" height="20" align="top"> 不用 CodexHost（独立安装）

下载 [`chatgpt-codex-tabs-standalone.tar.gz`](https://github.com/yuanruoyu515/chatgpt-codex-tabs/releases/latest/download/chatgpt-codex-tabs-standalone.tar.gz) 并双击解压，或者 clone 仓库。然后在终端里运行：

```bash
cd ~/Downloads/chatgpt-codex-tabs     # 或者你 clone 下来的文件夹
python3 install.py --standalone
python3 doctor.py
```

如果 App 正开着，先退出，再像平常一样从 Dock 打开。窗口出现后会关掉一次，几秒后带着标签栏重新出现。这种装法标签上只有标题，Agent logo 要 CodexHost 才有。

> [!TIP]
> **没用过终端？**按 <kbd>⌘</kbd><kbd>空格</kbd>，输入 `终端` 或 `Terminal`，回车。每行命令粘贴进去按回车。

`doctor.py` 每一行都应该是 `[ok]`。标着 `[!!]` 的那行会告诉你缺什么，见[排查](#排查)。检查通过后，下载的文件夹可以删掉：需要的文件都复制到了 `~/Library/Application Support/chatgpt-tabs-inject/`，开机自动运行。

<details>
<summary><b>同一个脚本，配合 CodexHost 用（不装插件）</b></summary>
<br>

`python3 install.py`（不带 `--standalone`）装的后台脚本是配合 CodexHost 用的：CodexHost 负责打开 App 的调试端口，脚本只管注入标签栏。按 CodexHost 的 README 通过它启动 App。插件能做同样的事，还不用后台脚本，所以大多数人直接装插件就好。重新运行 `install.py`，带不带 `--standalone` 决定切到哪一种。插件也开着的话，脚本会自己让开。

</details>

<details>
<summary><b>独立安装会重启什么、不会重启什么</b></summary>
<br>

App 打开时没有调试端口，注入器会把刚启动的这个进程退掉，带上端口重新打开。哪些启动它会动，是有分寸的：

- 只重开启动不到 20 秒的 App。已经开了更久的，就算没有端口也不碰。
- 有 CodexHost 启动器在跑时，注入器把启动交给 CodexHost，自己只负责注入。
- 重开后还是没有端口，就暂停 10 分钟不再重开，避免来回循环。

</details>

<a id="从-dock-打开-codex-app"></a>

<details>
<summary><b>配合 CodexHost 时，从 Dock 打开 Codex App</b></summary>
<br>

原版 CodexHost 只在你通过它启动 App 时接管。直接从 Dock、访达或聚焦搜索打开 ChatGPT/Codex，标签栏就没地方加载。

我写的配套工具 [codexhost-auto-launch](https://github.com/yuanruoyu515/codexhost-auto-launch) 解决这个问题：它发现冷启动后交给 CodexHost 接管，标签栏也就跟着出来了。需要 macOS 13 以上，以及 Xcode 命令行工具里的 Swift 6：

```bash
git clone https://github.com/yuanruoyu515/codexhost-auto-launch.git
cd codexhost-auto-launch
python3 install.py
```

如果装过 [codex-host#702](https://github.com/BytePioneer-AI/codex-host/pull/702) 里的旧版辅助程序，安装脚本会帮你迁移。不要和独立安装一起用，独立安装自己就能处理冷启动。每次冷启动 App 会重启一次（窗口闪一下），那是 CodexHost 在接管。

</details>

<a id="排查"></a>

## <img src="assets/icons/stethoscope.svg" width="22" height="22" align="top"> 排查

**插件：**CodexHost 里没有标签栏？先看插件中心里 **Codex 标签栏** 有没有打开。在 Codex 桌面版里，App 必须是由 CodexHost 启动的。

**独立脚本：**运行 `python3 doctor.py`，看第一行 `[!!]`。

| `[!!]` 那一行 | 意思 | 怎么办 |
|---|---|---|
| `Desktop app` | `/Applications` 里没有 ChatGPT.app / Codex.app | 先装 Codex 桌面版 |
| `CodexHost` | 选了配合 CodexHost 的装法，但没装 CodexHost | 装上 CodexHost，或者切换：`python3 install.py --standalone` |
| `Injector LaunchAgent` | 后台脚本没在运行 | 再运行一次 `python3 install.py`（独立安装记得加 `--standalone`） |
| `App started with a debug port` | App 没开，或者打开时没带端口 | CodexHost：退出后通过 CodexHost 启动，或者装 [codexhost-auto-launch](https://github.com/yuanruoyu515/codexhost-auto-launch)。独立安装：退出再重新打开 |
| `Tab bar injected` | 端口有了，标签栏还没出来 | 等 5 秒再运行一次 `doctor.py`。还不行的话，可能是 App 改版了；带上 `doctor.py` 打出来的 `inject.log` 那几行[提个 issue](https://github.com/yuanruoyu515/chatgpt-codex-tabs/issues) |

## <img src="assets/icons/trash.svg" width="22" height="22" align="top"> 卸载

**插件：**在 CodexHost 插件中心里移除 **Codex 标签栏**。

**独立脚本：**

```bash
python3 uninstall.py
rm -rf ~/Library/Application\ Support/chatgpt-tabs-inject
```

已经显示在屏幕上的标签栏，下次页面刷新或 App 重启后消失。

## <img src="assets/icons/warning-circle.svg" width="22" height="22" align="top"> 限制

- 在 Codex 桌面版里，只有本地的 Codex 对话有标签。远程主机、云端任务和普通 ChatGPT 聊天暂时没有。
- 「对话选项…」需要侧栏里有这个对话的那一行。对话在折叠的项目里，或者已经不在 CodexHost 的「最近」列表里时，这一项是灰的。
- 群聊只能留在主窗口，不能拆成独立窗口。
- CodexHost 手机遥控端（手机浏览器、PWA、Android 客户端及 `< 640 px` 手机布局）默认禁用本插件，直接使用官方移动端切换界面。
- CodexHost 原生 Subagent 只在右侧栏查看器中展示，不进入侧栏树和 `watchTree`，因此不会归组到第二行。
- 没有 CodexHost 就没有 Agent logo，标签上只有标题。
- 独立安装模式下，每次冷启动 App 会多启动一次，多花几秒。
- 标签栏依赖 App 页面上的 DOM 属性。App 更新后这些属性改了名，标签栏就不出来，直到选择器跟着改。

> [!WARNING]
> 独立脚本和 CodexHost 都会在 `127.0.0.1` 上打开 Codex App 的调试端口。只有这台 Mac 能连上，但这台 Mac 上运行的任何程序都能连进去，在 App 里执行代码。

## <img src="assets/icons/tree-structure.svg" width="22" height="22" align="top"> 原理

<details>
<summary><b>技术细节</b></summary>
<br>

1. **一份渲染代码，三个宿主。**`src/renderer.js` 是一个函数。独立注入器用 `{css}` 调它；CodexHost 插件在 Codex 桌面版里用 `{ext}`，在 CodexHost 自己的界面里用 `{web}`。
2. **Codex 桌面版。**App 带着绑定在 `127.0.0.1` 的 `--remote-debugging-port` 运行：CodexHost 启动时会加这个参数；独立模式下，`inject.py` 发现刚启动、没带端口的进程，就退掉它再带上端口重开。`src/inject.py`（一个 LaunchAgent）找到主窗口（`app://-/index.html`），用 DevTools 协议送进 `renderer.js` 和 `tabs.css`，按内容哈希判断要不要重新注入。装成 CodexHost 插件时，同一份文件改走 CodexHost 的桌面扩展接口。
3. **读 Codex 的界面。**标签来自侧栏每一行的 `data-app-action-sidebar-thread-*`。有 CodexHost 时，Agent logo 从它的 `data-codexhost-sidebar-agent-icon` 复制，按 Agent 缓存。切换时点侧栏那一行，找不到就发 App 自己的 `open-in-main-window` 消息。「对话选项…」把右键转给侧栏那一行，由 App 弹出原生菜单。之所以悬停打开，是因为刚点过鼠标就弹出的原生菜单，macOS 会放在光标底下。
4. **CodexHost 自己的界面。**`codexhost/web.mjs` 把渲染代码包成插件的 `web` 入口。当前对话来自 `api.session`；标题、Agent 和运行状态从侧栏行的 data 属性只读取得，或者查 `api.threads.watchTree`。标签栏用 `api.dom.mount` 挂进对话那一栏。
5. **拆出窗口。**拆出来的窗口打开 `?session=<id>&cxTabsWindow=1`，插件在那里隐藏侧栏。浏览器里用 `window.open` 打开。CodexHost 桌面版里，插件的后端（`codexhost/backend/`）用系统自带的 `osascript` 运行 `window-helper.js`，由它画原生 WebKit 窗口，所有窗口共用一份只在内存里的 cookie。它用 CodexHost 写在 `web-service-ready.json` 里的本机登录链接登录，链接走 stdin 传，不出现在命令行里。Windows 上，后端用 `--app=<url>` 启动 Edge 或 Chrome，配单独的配置目录和 127.0.0.1 上的 DevTools 端口，再通过这个端口的 HTTP 接口聚焦、关闭各个对话的窗口。Codex 桌面版里，标签栏直接发 App 自己的 `open-in-new-window` 消息。
6. **放回主窗口。**「放回主窗口」把这个对话写进插件的共享设置（`api.storage`），所有 CodexHost 页面都收得到，另一个进程里的窗口也一样。主窗口收到后加回标签并打开它。浏览器弹窗随后自己关掉；桌面版里由后端关窗口，并把 CodexHost 主窗口带到前面，因为 WebKit 只允许网页关闭由脚本打开的窗口。
7. **干净退出。**插件改 App 自己的元素时只用 CodexHost 的 data 属性标记；关掉插件时，CodexHost 会把标签栏、样式和标记一起收走。

我一开始走的是改包的路：复制一份 App，改 `app.asar`，再 ad-hoc 重签名。macOS 直接拒绝启动（先是受限 entitlement 导致 spawn error 163，后来 Team ID 不一致，库校验又过不去），而且每次官方更新都得从头再来。运行时注入没有这些麻烦。

| 路径 | 是什么 |
|---|---|
| `src/renderer.js` | 标签栏本体 |
| `src/tabs.css` / `src/tabs-web.css` | 样式；后一个只给 CodexHost 自己的界面用 |
| `src/inject.py` | 独立注入器，一个只用标准库的最小 DevTools 客户端 |
| `codexhost/` | CodexHost 插件：清单、入口包装、图标，以及窗口后端 |
| `build_extension.py` | 把插件 zip 和独立安装包打到 `dist/` |
| `install.py` / `uninstall.py` / `doctor.py` | 注册、移除和检查 LaunchAgent |
| `AGENTS.md` | 给 AI Agent 的配置说明 |

</details>

## 致谢

- 标签样式参考了 [Horizontal Tabs](https://github.com/b-nnett/codexplusplus-horizontal-tabs)，这里的代码是另外实现的。
- Agent logo 都是运行时从 [CodexHost](https://github.com/BytePioneer-AI/codex-host) 读来的。「works with CodexHost」徽章里的水獭是 CodexHost 的 logo，用来指向那个项目；本仓库和它没有隶属关系。
- 小节图标：[Fluent UI System Icons](https://github.com/microsoft/fluentui-system-icons)（MIT）。

<p align="center"><sub>Ruoyu 做的 · <a href="https://www.threads.com/@realtimyry">Threads 上的 @realtimyry</a> · <a href="LICENSE">MIT 许可</a></sub></p>
