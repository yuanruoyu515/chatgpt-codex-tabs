// Native windows for tabs popped out of the CodexHost desktop shell (macOS, JavaScript for Automation).
// The extension backend runs one helper with `osascript -l JavaScript window-helper.js` and writes
// one JSON command per line to its stdin:
//   {"op":"open","key":"<thread id>","url":"http://127.0.0.1:<port>/...","title":"...","frame":[x,y,w,h]}
//   {"op":"close","key":"<thread id>"}
// It answers on stdout with {"event":"closed","key":...} when the user closes a window.
// All windows share one WebKit process pool and one in-memory website data store, so a second
// window costs one page, not another browser. The helper quits when its last window closes or
// when stdin ends (the backend stopped), so it never outlives the extension.
ObjC.import('Cocoa');
ObjC.import('WebKit');

const app = $.NSApplication.sharedApplication;
// No Dock icon or menu bar of its own: the windows belong to CodexHost from the user's point of view.
app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);

const windows = {};      // key -> { window, view }
let opened = 0;
const store = $.WKWebsiteDataStore.nonPersistentDataStore;
const pool = $.WKProcessPool.alloc.init;

function send(obj) {
  const data = $(JSON.stringify(obj) + '\n').dataUsingEncoding($.NSUTF8StringEncoding);
  $.NSFileHandle.fileHandleWithStandardOutput.writeData(data);
}

// Edit menu: WebKit gets copy, paste, undo and select-all through these key equivalents.
function buildMenu() {
  const main = $.NSMenu.alloc.init;
  const add = (menu, title, action, key, mods) => {
    const item = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent(title, action, key);
    if (mods !== undefined) item.keyEquivalentModifierMask = mods;
    menu.addItem(item);
    return item;
  };
  const appItem = $.NSMenuItem.alloc.init; main.addItem(appItem);
  const appMenu = $.NSMenu.alloc.init;
  add(appMenu, 'Close Window', 'performClose:', 'w');
  appItem.submenu = appMenu;
  const editItem = $.NSMenuItem.alloc.init; main.addItem(editItem);
  const edit = $.NSMenu.alloc.initWithTitle('Edit');
  add(edit, 'Undo', 'undo:', 'z');
  add(edit, 'Redo', 'redo:', 'z', $.NSEventModifierFlagCommand | $.NSEventModifierFlagShift);
  add(edit, 'Cut', 'cut:', 'x');
  add(edit, 'Copy', 'copy:', 'c');
  add(edit, 'Paste', 'paste:', 'v');
  add(edit, 'Select All', 'selectAll:', 'a');
  editItem.submenu = edit;
  const viewItem = $.NSMenuItem.alloc.init; main.addItem(viewItem);
  const view = $.NSMenu.alloc.initWithTitle('View');
  add(view, 'Reload', 'reload:', 'r');
  add(view, 'Zoom In', 'zoomIn:', '=');
  add(view, 'Zoom Out', 'zoomOut:', '-');
  add(view, 'Actual Size', 'zoomReset:', '0');
  viewItem.submenu = view;
  app.mainMenu = main;
}

ObjC.registerSubclass({
  name: 'CXTabsWebView',
  superclass: 'WKWebView',
  methods: {
    'zoomIn:': { types: ['void', ['id']], implementation: function () { this.pageZoom = Math.min(this.pageZoom + 0.1, 3); } },
    'zoomOut:': { types: ['void', ['id']], implementation: function () { this.pageZoom = Math.max(this.pageZoom - 0.1, 0.5); } },
    'zoomReset:': { types: ['void', ['id']], implementation: function () { this.pageZoom = 1; } },
  },
});

ObjC.registerSubclass({
  name: 'CXTabsController',
  methods: {
    'onInput:': {
      types: ['void', ['id']],
      implementation: function (note) {
        const data = note.userInfo.objectForKey($.NSFileHandleNotificationDataItem);
        // Zero bytes means stdin closed: the backend is gone. (The bridge returns NSData's length as a string.)
        if (!data || Number(data.length) === 0) { quit(); return; }
        const text = ObjC.unwrap($.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding));
        buffer += text;
        let nl;
        while ((nl = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, nl); buffer = buffer.slice(nl + 1);
          try { handle(JSON.parse(line)); } catch (e) { send({ event: 'error', message: String(e) }); }
        }
        stdin.readInBackgroundAndNotify;  // the same handle the observer was registered for
      },
    },
    'windowWillClose:': {
      types: ['void', ['id']],
      implementation: function (note) {
        const win = note.object;
        for (const key of Object.keys(windows)) {
          if (windows[key].window.isEqual(win)) {
            const view = windows[key].view;
            delete windows[key];
            view.UIDelegate = null; view.removeFromSuperview;
            send({ event: 'closed', key });
          }
        }
        if (!Object.keys(windows).length) quit();
      },
    },
    // window.open and target=_blank links: open them in the default browser, as the shell does.
    'webView:createWebViewWithConfiguration:forNavigationAction:windowFeatures:': {
      types: ['id', ['id', 'id', 'id', 'id']],
      implementation: function (view, config, action, features) {
        const url = action.request.URL;
        const scheme = url && ObjC.unwrap(url.scheme);
        if (scheme === 'http' || scheme === 'https' || scheme === 'mailto') $.NSWorkspace.sharedWorkspace.openURL(url);
        return null;
      },
    },
  },
});

let buffer = '';
const controller = $.CXTabsController.alloc.init;

function quit() { app.terminate(null); }

// The request comes from the shell, which is the active app. Since macOS 14 an app may not take
// focus on its own, so the window is also ordered front regardless of activation.
function bringToFront(win) {
  if (win.isMiniaturized) win.deminiaturize(null);
  win.makeKeyAndOrderFront(null);
  win.orderFrontRegardless;
  if (app.respondsToSelector('activate')) app.activate; else app.activateIgnoringOtherApps(true);
}

function handle(cmd) {
  if (cmd.op === 'close') { windows[cmd.key]?.window.performClose(null); return; }
  if (cmd.op === 'activate' && /^[\w.-]{1,200}$/.test(cmd.bundle)) {
    const apps = $.NSRunningApplication.runningApplicationsWithBundleIdentifier(cmd.bundle);
    if (apps.count) apps.objectAtIndex(0).activateWithOptions($.NSApplicationActivateAllWindows);
    return;
  }
  if (cmd.op !== 'open') return;
  const url = $.NSURL.URLWithString(cmd.url);
  if (!url || ObjC.unwrap(url.host) !== '127.0.0.1') return;
  const existing = windows[cmd.key];
  if (existing) { bringToFront(existing.window); return; }
  const [x, y, w, h] = cmd.frame;
  // Frames arrive in top-left screen coordinates; AppKit counts from the bottom of the main screen.
  const screenH = $.NSScreen.screens.objectAtIndex(0).frame.size.height;
  const rect = $.NSMakeRect(x, screenH - y - h, w, h);
  const mask = $.NSWindowStyleMaskTitled | $.NSWindowStyleMaskClosable | $.NSWindowStyleMaskMiniaturizable | $.NSWindowStyleMaskResizable;
  const win = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(rect, mask, $.NSBackingStoreBuffered, false);
  win.releasedWhenClosed = false;
  win.title = cmd.title || 'CodexHost';
  win.minSize = $.NSMakeSize(420, 320);
  win.tabbingMode = $.NSWindowTabbingModeDisallowed;
  win.collectionBehavior = $.NSWindowCollectionBehaviorFullScreenPrimary;
  const config = $.WKWebViewConfiguration.alloc.init;
  config.websiteDataStore = store;
  config.processPool = pool;
  const view = $.CXTabsWebView.alloc.initWithFrameConfiguration(win.contentView.bounds, config);
  view.autoresizingMask = $.NSViewWidthSizable | $.NSViewHeightSizable;
  view.UIDelegate = controller;
  view.allowsBackForwardNavigationGestures = false;
  if (cmd.userAgent) view.customUserAgent = cmd.userAgent;
  win.contentView.addSubview(view);
  $.NSNotificationCenter.defaultCenter.addObserverSelectorNameObject(controller, 'windowWillClose:', $.NSWindowWillCloseNotification, win);
  windows[cmd.key] = { window: win, view };
  opened++;
  view.loadRequest($.NSURLRequest.requestWithURL(url));
  bringToFront(win);
  send({ event: 'opened', key: cmd.key });
}

buildMenu();
const stdin = $.NSFileHandle.fileHandleWithStandardInput;
$.NSNotificationCenter.defaultCenter.addObserverSelectorNameObject(controller, 'onInput:', $.NSFileHandleReadCompletionNotification, stdin);
stdin.readInBackgroundAndNotify;
send({ event: 'ready' });
app.run;
