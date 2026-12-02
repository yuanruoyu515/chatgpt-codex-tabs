// CodexHost Web entry (its browser UI and its desktop shell). build_extension.py places
// src/renderer.js before this file as `installTabs`.
export function activate(api) {
  // The renderer navigates through the extension API in Web mode; this fallback is never needed.
  const navigate = () => {};
  return installTabs(navigate, { web: api });
}
