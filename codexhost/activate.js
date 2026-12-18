// CodexHost desktop entry. build_extension.py places src/renderer.js before this file as `installTabs`.
define({
  activate(api) {
    // New chats, and threads CodexHost cannot open, go through the app's own route message.
    // ChatGPT Desktop 26.1212+ ignores open-in-main-window IPC and navigates via navigate-to-route.
    const bridge = (path) => {
      const origin = location.origin && location.origin !== 'null' ? location.origin : '*';
      window.postMessage({ type: 'navigate-to-route', path }, origin);
    };
    const navigate = (path) => {
      const id = /^\/local\/([\w-]+)$/.exec(path)?.[1];
      if (!id) return bridge(path);
      api.navigate.openThread(id).catch(() => bridge(path));
    };
    return installTabs(navigate, { ext: api });
  },
});
