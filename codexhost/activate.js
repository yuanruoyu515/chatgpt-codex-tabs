// CodexHost desktop entry. build_extension.py places src/renderer.js before this file as `installTabs`.
define({
  activate(api) {
    // New chats, and threads CodexHost cannot open, go through the app's own navigation message.
    const bridge = (path) =>
      window.electronBridge?.sendMessageFromView?.({ type: 'open-in-main-window', path });
    const navigate = (path) => {
      const id = /^\/local\/([\w-]+)$/.exec(path)?.[1];
      if (!id) return bridge(path);
      api.navigate.openThread(id).catch(() => bridge(path));
    };
    return installTabs(navigate, { ext: api });
  },
});
