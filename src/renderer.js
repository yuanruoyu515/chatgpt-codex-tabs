/* Independent implementation inspired by codexplusplus-horizontal-tabs. */
// Three loaders run this function. The standalone injector (src/inject.py) passes the stylesheet in
// `css`. The CodexHost extension passes its extension API: `ext` in the Codex desktop app
// (codexhost/activate.js), `web` in CodexHost's own Web UI and desktop shell (codexhost/web.mjs).
// CodexHost then installs the stylesheet itself and removes everything when the extension is off.
// CodexHost Web combines the extension API (active session, thread tree) with sidebar rows.
(function installTabs(navigate, options) {
  'use strict';
  const { css, ext, web } = options || {};
  // When the CodexHost extension runs the bar, the standalone injector leaves it alone.
  if (!ext && !web && window.__ruoyuTabs?.host === 'codexhost') return;
  window.__ruoyuTabs?.dispose();
  // Only the main window gets a tab bar; overlays and windows opened on a single route do not.
  if (!web && new URL(location.href).searchParams.has('initialRoute')) return;
  // Safe localStorage access: never touched before phoneGate() and degrades cleanly on SecurityError.
  function safeStore() { try { return window.localStorage; } catch { return null; } }
  function readStore(k) { try { return safeStore()?.getItem(k) ?? null; } catch { return null; } }
  function writeStore(k, v) { try { const s = safeStore(); if (!s) return false; s.setItem(k, v); return true; } catch { return false; } }
  // A tab popped out into its own window (CodexHost Web only) shows just that thread: no tab bar
  // and no sidebar. The flag survives reloads of that window through sessionStorage.
  const WINDOW_FLAG = 'cxTabsWindow';
  // "Move back to main window" goes through the extension's shared settings, which reach every
  // CodexHost page, including a popped-out window in another process: the window writes the thread
  // here, the main window takes it back as a tab.
  const RETURN_KEY = 'returnTab';
  function isPoppedOut() {
    let flag = new URL(location.href).searchParams.get(WINDOW_FLAG) === '1';
    try { if (flag) sessionStorage.setItem(WINDOW_FLAG, '1'); else flag = sessionStorage.getItem(WINDOW_FLAG) === '1'; } catch {}
    return flag;
  }
  function windowMode() {
    try { web.dom.mark(document.documentElement, 'window'); } catch {}
    const back = document.createElement('button'); back.id = 'ruoyu-chat-tabs-back'; back.type = 'button';
    back.innerHTML = '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 4 3 7.5 6.5 11M3.5 7.5H10a3 3 0 0 1 0 6H8.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const label = document.createElement('span'); back.append(label);
    const setLabel = () => { label.textContent = str.moveBack; back.title = str.moveBack; };
    setLabel();
    const langWatch = new MutationObserver(() => { if (localize()) setLabel(); });
    langWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    const onStorage = e => { if (e.key === prefsKey) { prefs = parsePrefs(e.newValue); if (localize()) setLabel(); } };
    window.addEventListener('storage', onStorage);
    let closeGuard = 0;
    back.addEventListener('click', async () => {
      const session = web.session.getActive(); if (!session || session.isBlank) return;
      back.disabled = true;
      try { await web.storage.set({ [RETURN_KEY]: { id: session.id, title: session.title || '', at: Date.now() } }); }
      catch { back.disabled = false; return; }
      if (typeof window.__codexhostWindows?.openSession === 'function') {
        // Electron desktop shell: ask the backend (best-effort) to raise the main window, then close this window.
        await Promise.race([
          web.backend.invoke('windows/return', { origin: location.origin, threadId: session.id }).catch(() => null),
          new Promise(resolve => setTimeout(resolve, 500)),
        ]);
      }
      window.close();
      clearTimeout(closeGuard);
      closeGuard = setTimeout(() => { if (!disposed) back.disabled = false; }, 1000);
    });
    // The button sits in the conversation header's trailing controls, so it never covers the
    // header's own icons (the right sidebar toggle in the corner seat). In a thread's header it goes
    // first in the utilities; in a blank or sessionless header, right before the corner seat. It stays
    // unseen until the header renders; without one it takes the top right corner after a moment.
    let slot = null, mountParent = null, syncQueued = false, disposed = false, reveal = 0;
    const wait = () => { back.dataset.pending = '1'; clearTimeout(reveal); reveal = setTimeout(() => delete back.dataset.pending, 1500); };
    function headerSpot() {
      const corner = document.querySelector('[data-cx-region="conversation"] [data-conversation-header-corner]')
        || document.querySelector('[data-conversation-header-corner]');
      if (!corner?.parentElement) return null;
      const prev = corner.previousElementSibling;
      if (prev?.querySelector('[data-slot="conversation.session.header.utilities"]')) return { parent: prev, before: prev.firstElementChild };
      return { parent: corner.parentElement, before: corner };
    }
    function syncMount() {
      syncQueued = false;
      if (disposed) return;
      const spot = headerSpot(), parent = spot ? spot.parent : document.body;
      if (mountParent !== parent || !slot?.container.isConnected) {
        try { slot?.dispose(); } catch {}
        slot = null; mountParent = null;
        try { slot = web.dom.mount(parent); } catch {}
        if (!slot) return;
        mountParent = parent;
        slot.container.className = 'rt-back-slot';
        slot.container.append(back);
      }
      if (spot) {
        back.dataset.inHeader = '1'; delete back.dataset.pending; clearTimeout(reveal);
        if (spot.before !== slot.container && slot.container.nextElementSibling !== spot.before) parent.insertBefore(slot.container, spot.before);
      } else if (back.dataset.inHeader) { delete back.dataset.inHeader; wait(); }
    }
    const domWatch = new MutationObserver(() => {
      if (syncQueued || disposed) return;
      syncQueued = true;
      queueMicrotask(syncMount);
    });
    domWatch.observe(document.body, { childList: true, subtree: true });
    wait();
    syncMount();
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      clearTimeout(reveal); clearTimeout(closeGuard); domWatch.disconnect(); langWatch.disconnect(); window.removeEventListener('storage', onStorage);
      try { slot?.dispose(); } catch {}
      back.remove(); slot = null;
      web.signal.removeEventListener('abort', dispose);
      try { web.dom.unmark(document.documentElement, 'window'); } catch {}
    };
    web.signal.addEventListener('abort', dispose, { once: true });
    return dispose;
  }
  // CodexHost's phone remote (its Web UI on a phone, the installed PWA, the Android app) has its own
  // thread switcher, and the bar does not fit there. On a phone nothing is installed at all: no bar,
  // no marks, no listeners, no observers. A desktop page narrowed into CodexHost's phone layout
  // (data-phone on its app frame, under 640 px) drops the bar completely and gets it back when widened.
  // Popped-out windows open at least 640 px wide, so they start in the desktop layout.
  function phoneDevice(ua, uaData, androidShell) {
    if (androidShell || uaData?.mobile === true) return true;
    return /\b(iPhone|iPod)\b|Android.+Mobile|Mobile.+Android|Windows Phone|webOS|BlackBerry|Opera Mini/i.test(ua || '');
  }
  // framePhone: whether CodexHost's app frame carries data-phone, or null before the frame renders,
  // when the window width (CodexHost's 640 px breakpoint) stands in for it.
  function phoneView(device, framePhone, width, breakpoint = 640) {
    if (device) return true;
    if (framePhone != null) return framePhone;
    return width > 0 && width < breakpoint;
  }
  function phoneGate(start) {
    if (phoneDevice(navigator.userAgent, navigator.userAgentData, !!window.__codexhostAndroidHostSwitcher)) return () => {};
    // A popped-out window is a desktop feature: only a phone turns it off, not its width.
    if (isPoppedOut()) return start();
    let stop = null, frame = null, done = false;
    const halt = () => { const s = stop; stop = null; try { s?.(); } catch {} };
    function check() {
      if (done) return;
      if (window.__codexhostAndroidHostSwitcher) return dispose();
      if (!frame?.isConnected) frame = document.querySelector('[data-cx-region="app"]');
      if (phoneView(false, frame ? frame.hasAttribute('data-phone') : null, window.innerWidth)) halt();
      else if (!stop) stop = start() || (() => {});
    }
    const watch = new MutationObserver(check);
    watch.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-phone'] });
    window.addEventListener('resize', check);
    function dispose() {
      if (done) return;
      done = true;
      watch.disconnect(); window.removeEventListener('resize', check);
      web.signal.removeEventListener('abort', dispose);
      halt();
    }
    web.signal.addEventListener('abort', dispose, { once: true });
    check();
    return dispose;
  }
  // The bar changes the app's own elements only through data-attribute marks, which tabs.css
  // targets. Under CodexHost these calls go through its extension API.
  const MARK = 'data-cx-chatgpt-codex-tabs-';
  const dom = ext ? ext.dom : web ? web.dom : {
    mount: (node, parent) => parent.append(node),
    mark: (el, name) => el.setAttribute(MARK + name, ''),
    unmark: (el, name) => el.removeAttribute(MARK + name),
  };
  // CodexHost refuses unmark once it has started unloading the extension, and then removes marks itself.
  function unmark(el, name) { try { if (el) dom.unmark(el, name); } catch {} }
  const key = 'ruoyu-horizontal-tabs:v1';
  const attr = 'data-app-action-sidebar-thread-';
  const MAX_TABS = 30;
  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || navigator.userAgent || '');
  // UI strings follow the app's own language: it sets <html lang> from the language chosen in
  // its settings. Languages without a table here fall back to English.
  // Keys: bar, add, closeTip, closeLabel, untitled, close, closeOthers, closeRight, options, noRow, newWindow, moveBack,
  // archivedTitle, deletedTitle, archivedNote, deletedNote, unarchive, unarchiveFailed, groupOptions, groupDeleted,
  // closeAll, closeGroup, subsShow, subsHide, subOf, stash, toMain, toParent (then the settings, project and author strings). {n}, {t} and {s} are filled in by fmt().
  const STRINGS = {
    en: ['Open threads', 'New chat', 'Close tab (the thread is kept)', 'Close tab: ', 'Untitled thread', 'Close tab', 'Close other tabs', 'Close tabs to the right', 'Thread options…', 'Not in the sidebar', 'Open in new window', 'Move back to main window', 'This thread was archived', 'This thread was deleted', 'Archived threads stay out of the sidebar. Unarchive it to pick up where you left off.', 'It can’t be opened anymore. You can close this tab.', 'Unarchive and open', 'Couldn’t unarchive it. Try again.', 'Group chat options…', 'This group chat was deleted', 'Close all tabs', 'Close tab and its subthreads', 'Show subthreads ({n})', 'Hide subthreads ({n})', 'Subthread of {t}', 'Not opened yet ({n})', 'Move to main row', 'Move back under parent thread', 'Tab bar settings', 'Group by project', 'Agent icons', '⌘1–⌘9 shortcuts', 'Drag off to pop out', 'Language', 'Follow app', 'Expand {t} ({n})', 'Collapse {t} ({n})', 'Group color', 'Expand group', 'Collapse group', 'Close group', 'Grey', 'Blue', 'Red', 'Yellow', 'Green', 'Pink', 'Purple', 'Cyan', 'Orange', 'New chat in this project', 'Couldn’t open a new window.', 'Popup blocked. Allow popups for this site and try again.', 'Author', '{t} on {s} (opens in browser)'],
    'zh-CN': ['打开的对话', '新建对话', '关闭标签（不会删除对话）', '关闭标签：', '未命名对话', '关闭标签', '关闭其他标签', '关闭右侧标签', '对话选项…', '侧栏里没有这个对话', '在新窗口中打开', '放回主窗口', '这个对话已归档', '这个对话已被删除', '归档的对话不会出现在侧栏里。取消归档就能接着聊。', '它已经打不开了，可以关掉这个标签。', '取消归档并打开', '取消归档没成功，再试一次。', '群聊选项…', '这个群聊已被删除', '关闭所有标签', '关闭标签及其子对话', '展开子对话（{n}）', '收起子对话（{n}）', '{t} 的子对话', '还没打开（{n}）', '移到第一层', '放回父对话下', '标签栏设置', '按项目分组', '显示 Agent 图标', '⌘1–⌘9 快捷键', '拖出开新窗口', '语言', '跟随应用', '展开 {t}（{n}）', '收起 {t}（{n}）', '分组颜色', '展开分组', '收起分组', '关闭整组', '灰色', '蓝色', '红色', '黄色', '绿色', '粉色', '紫色', '青色', '橙色', '在此项目中新建对话', '新窗口没打开。', '浏览器拦截了新窗口。请允许此站点弹窗后再试。', '作者', '{s}：{t}（在浏览器中打开）'],
    'zh-TW': ['已開啟的對話', '新增對話', '關閉分頁（不會刪除對話）', '關閉分頁：', '未命名對話', '關閉分頁', '關閉其他分頁', '關閉右側分頁', '對話選項…', '側邊欄裡沒有這個對話', '在新視窗中開啟', '放回主視窗', '這個對話已歸檔', '這個對話已被刪除', '歸檔的對話不會出現在側邊欄。取消歸檔就能接著聊。', '它已經打不開了，可以關掉這個分頁。', '取消歸檔並開啟', '取消歸檔沒有成功，請再試一次。', '群聊選項…', '這個群聊已被刪除', '關閉所有分頁', '關閉分頁及其子對話', '展開子對話（{n}）', '收合子對話（{n}）', '{t} 的子對話', '還沒開啟（{n}）', '移到第一層', '放回父對話下', '分頁列設定', '依專案分組', '顯示 Agent 圖示', '⌘1–⌘9 快捷鍵', '拖出開新視窗', '語言', '跟隨應用', '展開 {t}（{n}）', '收合 {t}（{n}）', '分組顏色', '展開分組', '收合分組', '關閉整組', '灰色', '藍色', '紅色', '黃色', '綠色', '粉色', '紫色', '青色', '橙色', '在此專案中新增對話', '無法開啟新視窗。', '瀏覽器攔截了新視窗。請允許此網站彈出視窗後再試。', '作者', '{s}：{t}（在瀏覽器中開啟）'],
    ja: ['開いているスレッド', '新しいチャット', 'タブを閉じる（スレッドは削除されません）', 'タブを閉じる：', '無題のスレッド', 'タブを閉じる', '他のタブを閉じる', '右側のタブを閉じる', 'スレッドのオプション…', 'サイドバーにありません', '新しいウインドウで開く', 'メインウインドウに戻す', 'このスレッドはアーカイブされています', 'このスレッドは削除されました', 'アーカイブしたスレッドはサイドバーに表示されません。アーカイブを解除すると続きから再開できます。', 'もう開けません。このタブは閉じてかまいません。', 'アーカイブを解除して開く', 'アーカイブを解除できませんでした。もう一度お試しください。', 'グループチャットのオプション…', 'このグループチャットは削除されました', 'すべてのタブを閉じる', 'タブとサブスレッドを閉じる', 'サブスレッドを表示（{n}）', 'サブスレッドを隠す（{n}）', '{t} のサブスレッド', 'まだ開いていない（{n}）', 'メインの列に移動', '親スレッドの下に戻す', 'タブバーの設定', 'プロジェクト別にグループ化', 'Agent アイコン', '⌘1–⌘9 ショートカット', 'ドラッグで別ウインドウ', '言語', 'アプリに合わせる', '{t} を展開（{n}）', '{t} を折りたたむ（{n}）', 'グループの色', 'グループを展開', 'グループを折りたたむ', 'グループを閉じる', 'グレー', 'ブルー', 'レッド', 'イエロー', 'グリーン', 'ピンク', 'パープル', 'シアン', 'オレンジ', 'このプロジェクトで新しいチャットを開始', '新しいウインドウを開けませんでした。', 'ポップアップがブロックされました。このサイトでのポップアップを許可してもう一度お試しください。', '作者', '{s}：{t}（ブラウザで開きます）'],
    ko: ['열린 스레드', '새 채팅', '탭 닫기(스레드는 삭제되지 않음)', '탭 닫기: ', '제목 없는 스레드', '탭 닫기', '다른 탭 닫기', '오른쪽 탭 닫기', '스레드 옵션…', '사이드바에 없음', '새 창에서 열기', '메인 창으로 되돌리기', '보관된 스레드입니다', '삭제된 스레드입니다', '보관된 스레드는 사이드바에 표시되지 않습니다. 보관을 해제하면 이어서 대화할 수 있습니다.', '더 이상 열 수 없습니다. 이 탭은 닫아도 됩니다.', '보관 해제 후 열기', '보관을 해제하지 못했습니다. 다시 시도해 주세요.', '그룹 채팅 옵션…', '삭제된 그룹 채팅입니다', '모든 탭 닫기', '탭과 하위 스레드 닫기', '하위 스레드 보기({n})', '하위 스레드 숨기기({n})', '{t}의 하위 스레드', '아직 열지 않음({n})', '메인 줄로 이동', '상위 스레드 아래로 되돌리기', '탭 막대 설정', '프로젝트별 그룹화', 'Agent 아이콘', '⌘1–⌘9 단축키', '드래그해 새 창 열기', '언어', '앱 언어 따르기', '{t} 펼치기({n})', '{t} 접기({n})', '그룹 색상', '그룹 펼치기', '그룹 접기', '그룹 닫기', '회색', '파란색', '빨간색', '노란색', '초록색', '분홍색', '보라색', '청록색', '주황색', '이 프로젝트에서 새 채팅 시작', '새 창을 열지 못했습니다.', '팝업이 차단되었습니다. 이 사이트의 팝업을 허용한 뒤 다시 시도해 주세요.', '제작자', '{s}: {t}(브라우저에서 열림)'],
    es: ['Conversaciones abiertas', 'Nuevo chat', 'Cerrar pestaña (la conversación no se elimina)', 'Cerrar pestaña: ', 'Conversación sin título', 'Cerrar pestaña', 'Cerrar las demás pestañas', 'Cerrar pestañas a la derecha', 'Opciones de la conversación…', 'No está en la barra lateral', 'Abrir en una ventana nueva', 'Devolver a la ventana principal', 'Esta conversación está archivada', 'Esta conversación se eliminó', 'Las conversaciones archivadas no aparecen en la barra lateral. Desarchívala para seguir donde la dejaste.', 'Ya no se puede abrir. Puedes cerrar esta pestaña.', 'Desarchivar y abrir', 'No se pudo desarchivar. Inténtalo de nuevo.', 'Opciones del chat grupal…', 'Este chat grupal se eliminó', 'Cerrar todas las pestañas', 'Cerrar la pestaña y sus subconversaciones', 'Mostrar subconversaciones ({n})', 'Ocultar subconversaciones ({n})', 'Subconversación de {t}', 'Sin abrir ({n})', 'Mover a la fila principal', 'Devolver a su conversación de origen', 'Ajustes de pestañas', 'Agrupar por proyecto', 'Iconos de agente', 'Atajos ⌘1–⌘9', 'Arrastrar a ventana nueva', 'Idioma', 'Seguir la app', 'Expandir {t} ({n})', 'Contraer {t} ({n})', 'Color del grupo', 'Expandir grupo', 'Contraer grupo', 'Cerrar grupo', 'Gris', 'Azul', 'Rojo', 'Amarillo', 'Verde', 'Rosa', 'Morado', 'Cian', 'Naranja', 'Nuevo chat en este proyecto', 'No se pudo abrir una ventana nueva.', 'Se bloqueó la ventana emergente. Permite las ventanas emergentes en este sitio e inténtalo de nuevo.', 'Autor', '{t} en {s} (se abre en el navegador)'],
    fr: ['Conversations ouvertes', 'Nouveau chat', 'Fermer l’onglet (la conversation est conservée)', 'Fermer l’onglet : ', 'Conversation sans titre', 'Fermer l’onglet', 'Fermer les autres onglets', 'Fermer les onglets à droite', 'Options de la conversation…', 'Absente de la barre latérale', 'Ouvrir dans une nouvelle fenêtre', 'Remettre dans la fenêtre principale', 'Cette conversation est archivée', 'Cette conversation a été supprimée', 'Les conversations archivées n’apparaissent plus dans la barre latérale. Désarchivez-la pour reprendre là où vous en étiez.', 'Elle ne peut plus être ouverte. Vous pouvez fermer cet onglet.', 'Désarchiver et ouvrir', 'Impossible de la désarchiver. Réessayez.', 'Options du chat de groupe…', 'Ce chat de groupe a été supprimé', 'Fermer tous les onglets', 'Fermer l’onglet et ses sous-conversations', 'Afficher les sous-conversations ({n})', 'Masquer les sous-conversations ({n})', 'Sous-conversation de {t}', 'Pas encore ouvertes ({n})', 'Déplacer dans la rangée principale', 'Remettre sous sa conversation d’origine', 'Réglages des onglets', 'Grouper par projet', 'Icônes d’agent', 'Raccourcis ⌘1–⌘9', 'Glisser pour détacher', 'Langue', 'Suivre l’app', 'Déplier {t} ({n})', 'Replier {t} ({n})', 'Couleur du groupe', 'Déplier le groupe', 'Replier le groupe', 'Fermer le groupe', 'Gris', 'Bleu', 'Rouge', 'Jaune', 'Vert', 'Rose', 'Violet', 'Cyan', 'Orange', 'Nouveau chat dans ce projet', 'Impossible d’ouvrir une nouvelle fenêtre.', 'Fenêtre bloquée. Autorisez les fenêtres contextuelles sur ce site et réessayez.', 'Auteur', '{t} sur {s} (s’ouvre dans le navigateur)'],
    de: ['Geöffnete Threads', 'Neuer Chat', 'Tab schließen (Thread bleibt erhalten)', 'Tab schließen: ', 'Unbenannter Thread', 'Tab schließen', 'Andere Tabs schließen', 'Tabs rechts schließen', 'Thread-Optionen…', 'Nicht in der Seitenleiste', 'In neuem Fenster öffnen', 'Zurück ins Hauptfenster', 'Dieser Thread ist archiviert', 'Dieser Thread wurde gelöscht', 'Archivierte Threads erscheinen nicht in der Seitenleiste. Hol ihn aus dem Archiv, um weiterzumachen.', 'Er lässt sich nicht mehr öffnen. Du kannst diesen Tab schließen.', 'Aus dem Archiv holen und öffnen', 'Das hat nicht geklappt. Versuch es noch einmal.', 'Gruppenchat-Optionen…', 'Dieser Gruppenchat wurde gelöscht', 'Alle Tabs schließen', 'Tab und seine Unter-Threads schließen', 'Unter-Threads anzeigen ({n})', 'Unter-Threads ausblenden ({n})', 'Unter-Thread von {t}', 'Noch nicht geöffnet ({n})', 'In die Hauptreihe verschieben', 'Zurück unter den übergeordneten Thread', 'Tab-Einstellungen', 'Nach Projekt gruppieren', 'Agent-Symbole', '⌘1–⌘9-Kurzbefehle', 'Herausziehen für neues Fenster', 'Sprache', 'App folgen', '{t} einblenden ({n})', '{t} ausblenden ({n})', 'Gruppenfarbe', 'Gruppe einblenden', 'Gruppe ausblenden', 'Gruppe schließen', 'Grau', 'Blau', 'Rot', 'Gelb', 'Grün', 'Pink', 'Lila', 'Cyan', 'Orange', 'Neuer Chat in diesem Projekt', 'Neues Fenster konnte nicht geöffnet werden.', 'Pop-up blockiert. Erlaube Pop-ups für diese Website und versuch es noch einmal.', 'Autor', '{t} auf {s} (öffnet im Browser)'],
    it: ['Conversazioni aperte', 'Nuova chat', 'Chiudi scheda (la conversazione resta)', 'Chiudi scheda: ', 'Conversazione senza titolo', 'Chiudi scheda', 'Chiudi le altre schede', 'Chiudi le schede a destra', 'Opzioni conversazione…', 'Non presente nella barra laterale', 'Apri in una nuova finestra', 'Riporta nella finestra principale', 'Questa conversazione è archiviata', 'Questa conversazione è stata eliminata', 'Le conversazioni archiviate non compaiono nella barra laterale. Ripristinala per riprendere da dove eri rimasto.', 'Non si può più aprire. Puoi chiudere questa scheda.', 'Ripristina e apri', 'Ripristino non riuscito. Riprova.', 'Opzioni chat di gruppo…', 'Questa chat di gruppo è stata eliminata', 'Chiudi tutte le schede', 'Chiudi la scheda e le sue sottoconversazioni', 'Mostra sottoconversazioni ({n})', 'Nascondi sottoconversazioni ({n})', 'Sottoconversazione di {t}', 'Non ancora aperte ({n})', 'Sposta nella riga principale', 'Riporta sotto la conversazione di origine', 'Impostazioni schede', 'Raggruppa per progetto', 'Icone agente', 'Scorciatoie ⌘1–⌘9', 'Trascina in nuova finestra', 'Lingua', 'Segui l’app', 'Espandi {t} ({n})', 'Comprimi {t} ({n})', 'Colore del gruppo', 'Espandi gruppo', 'Comprimi gruppo', 'Chiudi gruppo', 'Grigio', 'Blu', 'Rosso', 'Giallo', 'Verde', 'Rosa', 'Viola', 'Ciano', 'Arancione', 'Nuova chat in questo progetto', 'Impossibile aprire una nuova finestra.', 'Finestra bloccata. Consenti i popup per questo sito e riprova.', 'Autore', '{t} su {s} (si apre nel browser)'],
    pt: ['Conversas abertas', 'Novo chat', 'Fechar aba (a conversa não é excluída)', 'Fechar aba: ', 'Conversa sem título', 'Fechar aba', 'Fechar outras abas', 'Fechar abas à direita', 'Opções da conversa…', 'Não está na barra lateral', 'Abrir em nova janela', 'Voltar para a janela principal', 'Esta conversa está arquivada', 'Esta conversa foi excluída', 'Conversas arquivadas não aparecem na barra lateral. Desarquive para continuar de onde parou.', 'Ela não pode mais ser aberta. Você pode fechar esta aba.', 'Desarquivar e abrir', 'Não foi possível desarquivar. Tente de novo.', 'Opções do chat em grupo…', 'Este chat em grupo foi excluído', 'Fechar todas as abas', 'Fechar aba e suas subconversas', 'Mostrar subconversas ({n})', 'Ocultar subconversas ({n})', 'Subconversa de {t}', 'Ainda não abertas ({n})', 'Mover para a linha principal', 'Devolver à conversa de origem', 'Configurações das abas', 'Agrupar por projeto', 'Ícones de agente', 'Atalhos ⌘1–⌘9', 'Arrastar para nova janela', 'Idioma', 'Seguir o app', 'Expandir {t} ({n})', 'Recolher {t} ({n})', 'Cor do grupo', 'Expandir grupo', 'Recolher grupo', 'Fechar grupo', 'Cinza', 'Azul', 'Vermelho', 'Amarelo', 'Verde', 'Rosa', 'Roxo', 'Ciano', 'Laranja', 'Novo chat neste projeto', 'Não foi possível abrir uma nova janela.', 'Pop-up bloqueado. Permita pop-ups neste site e tente de novo.', 'Autor', '{t} no {s} (abre no navegador)'],
    'pt-PT': ['Conversas abertas', 'Novo chat', 'Fechar separador (a conversa não é eliminada)', 'Fechar separador: ', 'Conversa sem título', 'Fechar separador', 'Fechar os outros separadores', 'Fechar separadores à direita', 'Opções da conversa…', 'Não está na barra lateral', 'Abrir numa nova janela', 'Voltar à janela principal', 'Esta conversa está arquivada', 'Esta conversa foi eliminada', 'As conversas arquivadas não aparecem na barra lateral. Desarquive-a para continuar onde parou.', 'Já não pode ser aberta. Pode fechar este separador.', 'Desarquivar e abrir', 'Não foi possível desarquivar. Tente novamente.', 'Opções do chat de grupo…', 'Este chat de grupo foi eliminado', 'Fechar todos os separadores', 'Fechar separador e as suas subconversas', 'Mostrar subconversas ({n})', 'Ocultar subconversas ({n})', 'Subconversa de {t}', 'Ainda não abertas ({n})', 'Mover para a linha principal', 'Devolver à conversa de origem', 'Definições dos separadores', 'Agrupar por projeto', 'Ícones de agente', 'Atalhos ⌘1–⌘9', 'Arrastar para nova janela', 'Idioma', 'Seguir a app', 'Expandir {t} ({n})', 'Recolher {t} ({n})', 'Cor do grupo', 'Expandir grupo', 'Recolher grupo', 'Fechar grupo', 'Cinzento', 'Azul', 'Vermelho', 'Amarelo', 'Verde', 'Rosa', 'Roxo', 'Ciano', 'Laranja', 'Novo chat neste projeto', 'Não foi possível abrir uma nova janela.', 'Pop-up bloqueado. Permita pop-ups neste site e tente novamente.', 'Autor', '{t} no {s} (abre no navegador)'],
    nl: ['Geopende gesprekken', 'Nieuwe chat', 'Tabblad sluiten (gesprek blijft bewaard)', 'Tabblad sluiten: ', 'Naamloos gesprek', 'Tabblad sluiten', 'Andere tabbladen sluiten', 'Tabbladen rechts sluiten', 'Gespreksopties…', 'Niet in de zijbalk', 'Openen in nieuw venster', 'Terug naar hoofdvenster', 'Dit gesprek is gearchiveerd', 'Dit gesprek is verwijderd', 'Gearchiveerde gesprekken staan niet in de zijbalk. Haal het uit het archief om verder te gaan.', 'Het kan niet meer worden geopend. Je kunt dit tabblad sluiten.', 'Uit archief halen en openen', 'Dat lukte niet. Probeer het opnieuw.', 'Groepschatopties…', 'Deze groepschat is verwijderd', 'Alle tabbladen sluiten', 'Tabblad en subgesprekken sluiten', 'Subgesprekken tonen ({n})', 'Subgesprekken verbergen ({n})', 'Subgesprek van {t}', 'Nog niet geopend ({n})', 'Naar hoofdrij verplaatsen', 'Terugzetten onder bovenliggend gesprek', 'Tabbladinstellingen', 'Groeperen op project', 'Agentpictogrammen', '⌘1–⌘9-sneltoetsen', 'Wegslepen naar nieuw venster', 'Taal', 'App volgen', '{t} uitklappen ({n})', '{t} inklappen ({n})', 'Groepskleur', 'Groep uitklappen', 'Groep inklappen', 'Groep sluiten', 'Grijs', 'Blauw', 'Rood', 'Geel', 'Groen', 'Roze', 'Paars', 'Cyaan', 'Oranje', 'Nieuwe chat in dit project', 'Kan geen nieuw venster openen.', 'Pop-up geblokkeerd. Sta pop-ups voor deze site toe en probeer het opnieuw.', 'Auteur', '{t} op {s} (opent in browser)'],
    pl: ['Otwarte wątki', 'Nowy czat', 'Zamknij kartę (wątek pozostaje)', 'Zamknij kartę: ', 'Wątek bez tytułu', 'Zamknij kartę', 'Zamknij pozostałe karty', 'Zamknij karty po prawej', 'Opcje wątku…', 'Brak na pasku bocznym', 'Otwórz w nowym oknie', 'Przenieś do głównego okna', 'Ten wątek jest zarchiwizowany', 'Ten wątek został usunięty', 'Zarchiwizowane wątki nie pojawiają się na pasku bocznym. Przywróć go z archiwum, aby kontynuować.', 'Nie można go już otworzyć. Możesz zamknąć tę kartę.', 'Przywróć i otwórz', 'Nie udało się przywrócić. Spróbuj ponownie.', 'Opcje czatu grupowego…', 'Ten czat grupowy został usunięty', 'Zamknij wszystkie karty', 'Zamknij kartę i jej podwątki', 'Pokaż podwątki ({n})', 'Ukryj podwątki ({n})', 'Podwątek: {t}', 'Jeszcze nieotwarte ({n})', 'Przenieś do głównego rzędu', 'Przywróć pod wątek nadrzędny', 'Ustawienia paska kart', 'Grupuj według projektu', 'Ikony agentów', 'Skróty ⌘1–⌘9', 'Przeciągnij do nowego okna', 'Język', 'Jak aplikacja', 'Rozwiń {t} ({n})', 'Zwiń {t} ({n})', 'Kolor grupy', 'Rozwiń grupę', 'Zwiń grupę', 'Zamknij grupę', 'Szary', 'Niebieski', 'Czerwony', 'Żółty', 'Zielony', 'Różowy', 'Fioletowy', 'Cyjan', 'Pomarańczowy', 'Nowy czat w tym projekcie', 'Nie udało się otworzyć nowego okna.', 'Zablokowano wyskakujące okno. Zezwól na wyskakujące okna w tej witrynie i spróbuj ponownie.', 'Autor', '{t} w serwisie {s} (otwiera się w przeglądarce)'],
    ru: ['Открытые чаты', 'Новый чат', 'Закрыть вкладку (чат не удаляется)', 'Закрыть вкладку: ', 'Чат без названия', 'Закрыть вкладку', 'Закрыть другие вкладки', 'Закрыть вкладки справа', 'Параметры чата…', 'Нет на боковой панели', 'Открыть в новом окне', 'Вернуть в главное окно', 'Этот чат в архиве', 'Этот чат удалён', 'Архивные чаты не показываются на боковой панели. Верните его из архива, чтобы продолжить.', 'Его больше нельзя открыть. Эту вкладку можно закрыть.', 'Вернуть из архива и открыть', 'Не получилось вернуть из архива. Попробуйте ещё раз.', 'Параметры группового чата…', 'Этот групповой чат удалён', 'Закрыть все вкладки', 'Закрыть вкладку и её подчаты', 'Показать подчаты ({n})', 'Скрыть подчаты ({n})', 'Подчат: {t}', 'Ещё не открыты ({n})', 'Переместить в основной ряд', 'Вернуть под родительский чат', 'Настройки вкладок', 'Группировать по проектам', 'Значки агентов', 'Клавиши ⌘1–⌘9', 'Перетаскивать в новое окно', 'Язык', 'Как в приложении', 'Развернуть {t} ({n})', 'Свернуть {t} ({n})', 'Цвет группы', 'Развернуть группу', 'Свернуть группу', 'Закрыть группу', 'Серый', 'Синий', 'Красный', 'Жёлтый', 'Зелёный', 'Розовый', 'Фиолетовый', 'Бирюзовый', 'Оранжевый', 'Новый чат в этом проекте', 'Не получилось открыть новое окно.', 'Браузер заблокировал новое окно. Разрешите всплывающие окна для этого сайта и попробуйте ещё раз.', 'Автор', '{t} в {s} (откроется в браузере)'],
    uk: ['Відкриті чати', 'Новий чат', 'Закрити вкладку (чат не видаляється)', 'Закрити вкладку: ', 'Чат без назви', 'Закрыть вкладку', 'Закрити інші вкладки', 'Закрити вкладки праворуч', 'Параметри чату…', 'Немає на бічній панелі', 'Відкрити в новому вікні', 'Повернути в головне вікно', 'Цей чат в архіві', 'Цей чат видалено', 'Архівні чати не показуються на бічній панелі. Поверніть його з архіву, щоб продовжити.', 'Його більше не можна відкрити. Цю вкладку можна закрити.', 'Повернути з архіву й відкрити', 'Не вдалося повернути з архіву. Спробуйте ще раз.', 'Параметри групового чату…', 'Цей груповий чат видалено', 'Закрити всі вкладки', 'Закрити вкладку та її підчати', 'Показати підчати ({n})', 'Сховати підчати ({n})', 'Підчат: {t}', 'Ще не відкриті ({n})', 'Перемістити в основний ряд', 'Повернути під батьківський чат', 'Налаштування вкладок', 'Групувати за проєктами', 'Значки агентів', 'Клавіші ⌘1–⌘9', 'Перетягувати в нове вікно', 'Мова', 'Як у застосунку', 'Розгорнути {t} ({n})', 'Згорнути {t} ({n})', 'Колір групи', 'Розгорнути групу', 'Згорнути групу', 'Закрити групу', 'Сірий', 'Синій', 'Червоний', 'Жовтий', 'Зелений', 'Рожевий', 'Фіолетовий', 'Бірюзовий', 'Помаранчевий', 'Новий чат у цьому проєкті', 'Не вдалося відкрити нове вікно.', 'Браузер заблокував нове вікно. Дозвольте спливні вікна для цього сайту й спробуйте ще раз.', 'Автор', '{t} у {s} (відкриється в браузері)'],
    tr: ['Açık sohbetler', 'Yeni sohbet', 'Sekmeyi kapat (sohbet silinmez)', 'Sekmeyi kapat: ', 'Adsız sohbet', 'Sekmeyi kapat', 'Diğer sekmeleri kapat', 'Sağdaki sekmeleri kapat', 'Sohbet seçenekleri…', 'Kenar çubuğunda yok', 'Yeni pencerede aç', 'Ana pencereye geri taşı', 'Bu sohbet arşivlendi', 'Bu sohbet silindi', 'Arşivlenen sohbetler kenar çubuğunda görünmez. Kaldığın yerden devam etmek için arşivden çıkar.', 'Artık açılamıyor. Bu sekmeyi kapatabilirsin.', 'Arşivden çıkar ve aç', 'Arşivden çıkarılamadı. Tekrar dene.', 'Grup sohbeti seçenekleri…', 'Bu grup sohbeti silindi', 'Tüm sekmeleri kapat', 'Sekmeyi ve alt sohbetlerini kapat', 'Alt sohbetleri göster ({n})', 'Alt sohbetleri gizle ({n})', '{t} alt sohbeti', 'Henüz açılmadı ({n})', 'Ana satıra taşı', 'Üst sohbetin altına geri koy', 'Sekme ayarları', 'Projeye göre grupla', 'Agent simgeleri', '⌘1–⌘9 kısayolları', 'Sürükleyip yeni pencerede aç', 'Dil', 'Uygulamayı izle', '{t} grubunu aç ({n})', '{t} grubunu daralt ({n})', 'Grup rengi', 'Grubu genişlet', 'Grubu daralt', 'Grubu kapat', 'Gri', 'Mavi', 'Kırmızı', 'Sarı', 'Yeşil', 'Pembe', 'Mor', 'Camgöbeği', 'Turuncu', 'Bu projede yeni sohbet', 'Yeni pencere açılamadı.', 'Açılır pencere engellendi. Bu site için açılır pencerelere izin verip tekrar dene.', 'Yazar', '{s}: {t} (tarayıcıda açılır)'],
    vi: ['Cuộc trò chuyện đang mở', 'Cuộc trò chuyện mới', 'Đóng thẻ (không xóa cuộc trò chuyện)', 'Đóng thẻ: ', 'Cuộc trò chuyện chưa đặt tên', 'Đóng thẻ', 'Đóng các thẻ khác', 'Đóng các thẻ bên phải', 'Tùy chọn cuộc trò chuyện…', 'Không có trong thanh bên', 'Mở trong cửa sổ mới', 'Đưa về cửa sổ chính', 'Cuộc trò chuyện này đã được lưu trữ', 'Cuộc trò chuyện này đã bị xóa', 'Cuộc trò chuyện đã lưu trữ không hiện trong thanh bên. Bỏ lưu trữ để tiếp tục.', 'Không thể mở nữa. Bạn có thể đóng thẻ này.', 'Bỏ lưu trữ và mở', 'Không bỏ lưu trữ được. Hãy thử lại.', 'Tùy chọn trò chuyện nhóm…', 'Cuộc trò chuyện nhóm này đã bị xóa', 'Đóng tất cả các thẻ', 'Đóng thẻ và các cuộc trò chuyện con', 'Hiện cuộc trò chuyện con ({n})', 'Ẩn cuộc trò chuyện con ({n})', 'Cuộc trò chuyện con của {t}', 'Chưa mở ({n})', 'Chuyển lên hàng chính', 'Đưa về dưới cuộc trò chuyện gốc', 'Cài đặt thanh thẻ', 'Nhóm theo dự án', 'Biểu tượng Agent', 'Phím tắt ⌘1–⌘9', 'Kéo ra để mở cửa sổ mới', 'Ngôn ngữ', 'Theo ứng dụng', 'Mở rộng {t} ({n})', 'Thu gọn {t} ({n})', 'Màu nhóm', 'Mở rộng nhóm', 'Thu gọn nhóm', 'Đóng nhóm', 'Xám', 'Xanh dương', 'Đỏ', 'Vàng', 'Xanh lá', 'Hồng', 'Tím', 'Xanh ngọc', 'Cam', 'Cuộc trò chuyện mới trong dự án này', 'Không mở được cửa sổ mới.', 'Trình duyệt đã chặn cửa sổ bật lên. Hãy cho phép cửa sổ bật lên cho trang này rồi thử lại.', 'Tác giả', '{t} trên {s} (mở trong trình duyệt)'],
    id: ['Percakapan terbuka', 'Chat baru', 'Tutup tab (percakapan tidak dihapus)', 'Tutup tab: ', 'Percakapan tanpa judul', 'Tutup tab', 'Tutup tab lain', 'Tutup tab di sebelah kanan', 'Opsi percakapan…', 'Tidak ada di bilah samping', 'Buka di jendela baru', 'Kembalikan ke jendela utama', 'Percakapan ini diarsipkan', 'Percakapan ini sudah dihapus', 'Percakapan yang diarsipkan tidak muncul di bilah samping. Batalkan arsip untuk melanjutkan.', 'Percakapan ini tidak bisa dibuka lagi. Anda bisa menutup tab ini.', 'Batalkan arsip dan buka', 'Gagal membatalkan arsip. Coba lagi.', 'Opsi obrolan grup…', 'Obrolan grup ini sudah dihapus', 'Tutup semua tab', 'Tutup tab beserta subpercakapannya', 'Tampilkan subpercakapan ({n})', 'Sembunyikan subpercakapan ({n})', 'Subpercakapan dari {t}', 'Belum dibuka ({n})', 'Pindahkan ke baris utama', 'Kembalikan ke bawah percakapan induk', 'Pengaturan tab', 'Kelompokkan per proyek', 'Ikon Agent', 'Pintasan ⌘1–⌘9', 'Seret keluar ke jendela baru', 'Bahasa', 'Ikuti aplikasi', 'Luaskan {t} ({n})', 'Ciutkan {t} ({n})', 'Warna grup', 'Luaskan grup', 'Ciutkan grup', 'Tutup grup', 'Abu-abu', 'Biru', 'Merah', 'Kuning', 'Hijau', 'Merah muda', 'Ungu', 'Sian', 'Oranye', 'Chat baru di proyek ini', 'Tidak bisa membuka jendela baru.', 'Pop-up diblokir. Izinkan pop-up untuk situs ini lalu coba lagi.', 'Pembuat', '{t} di {s} (terbuka di browser)'],
    th: ['แชทที่เปิดอยู่', 'แชทใหม่', 'ปิดแท็บ (แชทจะไม่ถูกลบ)', 'ปิดแท็บ: ', 'แชทที่ไม่มีชื่อ', 'ปิดแท็บ', 'ปิดแท็บอื่น', 'ปิดแท็บทางขวา', 'ตัวเลือกแชท…', 'ไม่อยู่ในแถบด้านข้าง', 'เปิดในหน้าต่างใหม่', 'ย้ายกลับไปหน้าต่างหลัก', 'แชทนี้ถูกเก็บถาวรแล้ว', 'แชทนี้ถูกลบแล้ว', 'แชทที่เก็บถาวรจะไม่แสดงในแถบด้านข้าง เลิกเก็บถาวรเพื่อคุยต่อ', 'เปิดแชทนี้ไม่ได้แล้ว ปิดแท็บนี้ได้เลย', 'เลิกเก็บถาวรและเปิด', 'เลิกเก็บถาวรไม่สำเร็จ ลองอีกครั้ง', 'ตัวเลือกแชทกลุ่ม…', 'แชทกลุ่มนี้ถูกลบแล้ว', 'ปิดแท็บทั้งหมด', 'ปิดแท็บและแชทย่อย', 'แสดงแชทย่อย ({n})', 'ซ่อนแชทย่อย ({n})', 'แชทย่อยของ {t}', 'ยังไม่ได้เปิด ({n})', 'ย้ายไปแถวหลัก', 'ย้ายกลับไปใต้แชทต้นทาง', 'ตั้งค่าแถบแท็บ', 'จัดกลุ่มตามโปรเจกต์', 'ไอคอน Agent', 'คีย์ลัด ⌘1–⌘9', 'ลากออกเพื่อเปิดหน้าต่างใหม่', 'ภาษา', 'ตามแอป', 'ขยาย {t} ({n})', 'ยุบ {t} ({n})', 'สีกลุ่ม', 'ขยายกลุ่ม', 'ยุบกลุ่ม', 'ปิดทั้งกลุ่ม', 'เทา', 'น้ำเงิน', 'แดง', 'เหลือง', 'เขียว', 'ชมพู', 'ม่วง', 'ฟ้า', 'ส้ม', 'แชทใหม่ในโปรเจกต์นี้', 'เปิดหน้าต่างใหม่ไม่ได้', 'เบราว์เซอร์บล็อกหน้าต่างป๊อปอัปไว้ อนุญาตป๊อปอัปสำหรับเว็บนี้แล้วลองอีกครั้ง', 'ผู้สร้าง', '{t} บน {s} (เปิดในเบราว์เซอร์)'],
  };
  const LANG_NAMES = {
    en: 'English', 'zh-CN': '简体中文', 'zh-TW': '繁體中文', ja: '日本語', ko: '한국어',
    es: 'Español', fr: 'Français', de: 'Deutsch', it: 'Italiano', pt: 'Português',
    'pt-PT': 'Português (PT)', nl: 'Nederlands', pl: 'Polski', ru: 'Русский',
    uk: 'Українська', tr: 'Türkçe', vi: 'Tiếng Việt', id: 'Bahasa Indonesia', th: 'ไทย',
  };
  const KEYS = ['bar', 'add', 'closeTip', 'closeLabel', 'untitled', 'close', 'closeOthers', 'closeRight', 'options', 'noRow', 'newWindow', 'moveBack', 'archivedTitle', 'deletedTitle', 'archivedNote', 'deletedNote', 'unarchive', 'unarchiveFailed', 'groupOptions', 'groupDeleted',
    'closeAll', 'closeGroup', 'subsShow', 'subsHide', 'subOf', 'stash', 'toMain', 'toParent',
    'settings', 'groupByProject', 'showAgentIcons', 'shortcuts', 'dragToPopout', 'language', 'followApp', 'projExpand', 'projCollapse',
    'projColor', 'projMenuExpand', 'projMenuCollapse', 'projMenuClose',
    'colorGrey', 'colorBlue', 'colorRed', 'colorYellow', 'colorGreen', 'colorPink', 'colorPurple', 'colorCyan', 'colorOrange', 'projMenuNewChat', 'popoutFailed', 'popoutBlocked', 'author', 'authorLink'];
  const fmt = (s, vars) => s.replace(/\{(\w)\}/g, (m, k) => vars[k] ?? m);
  // A thread started in this session keeps a client-side id ("client-new-thread:<uuid>") on its row.
  // CodexHost Web ids can also carry a prefix such as "web-remote:".
  // A CodexHost group chat gets the id "group:<roomId>".
  const ID = web ? /^[\w.:-]{1,256}$/ : /^(?:client-new-thread:|group:)?[\w-]{1,100}$/, CLIENT = 'client-new-thread:';
  const AGENT = /^[\w.-]{1,64}$/;
  // A thread id that can take part in parent and child relations: not a group chat.
  const isThread = x => typeof x === 'string' && ID.test(x) && !x.startsWith('group:');

  // ---- Subthreads ----
  // A thread opened from another one (a delegation, a context handoff, a fork: whatever the host
  // reports as its parent) is a subthread. Its tab joins the group of its main thread, the topmost
  // known ancestor. The main thread's tab leads the group and is always shown; the other tabs of a
  // group show only while one of its threads is on screen and the group is expanded (it starts
  // collapsed). The thread on screen and its ancestors always show, so opening a subthread from the
  // sidebar puts it straight into its group. `lineage` maps a thread id to its parent's id.
  // These helpers only take and return values, so tests/ can run them without a page.
  const MAX_DEPTH = 32;
  // When a thread is listed twice, or a group sums up its hidden tabs, the more urgent state wins.
  const RANK = { '': 0, done: 1, running: 2, error: 3, waiting: 4 };
  const urgent = (a, b) => (RANK[b] || 0) > (RANK[a] || 0) ? b : a;
  // Ancestors, nearest first. A thread caught in a cycle of parents counts as a main thread.
  function ancestors(id, lineage) {
    const out = [], seen = new Set([id]);
    for (let p = lineage.get(id); p; p = lineage.get(p)) {
      if (seen.has(p) || out.length >= MAX_DEPTH) return [];
      seen.add(p); out.push(p);
    }
    return out;
  }
  function rootOf(id, lineage) { const a = ancestors(id, lineage); return a.length ? a[a.length - 1] : id; }
  function groupsOf(tabs, lineage) {
    const groups = new Map();
    for (const t of tabs) { const r = rootOf(t.id, lineage); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(t); }
    return groups;
  }
  // Each group's tabs together, main thread first and descendants depth-first under their parent;
  // groups keep the order of their first tab, and siblings keep their relative order.
  function arrange(tabs, lineage) {
    const out = [];
    for (const [root, members] of groupsOf(tabs, lineage)) {
      const head = members.find(t => t.id === root);
      const ids = new Set(members.map(t => t.id)), kids = new Map();
      for (const t of members) {
        if (t === head) continue;
        const p = ancestors(t.id, lineage).find(a => ids.has(a)) || (head ? head.id : '');
        if (!kids.has(p)) kids.set(p, []);
        kids.get(p).push(t);
      }
      const walk = pid => {
        for (const t of kids.get(pid) || []) { out.push(t); walk(t.id); }
      };
      if (head) { out.push(head); walk(head.id); }
      walk('');
    }
    return out;
  }
  const MAX_DISCOVERED = 50;
  // Keep discovered subthread order stable across refreshes (sidebar expand/collapse or recency
  // re-sorting must not shuffle subthreads under the pointer).
  function stableDiscovered(items, seen) {
    let max = 0;
    for (const v of seen.values()) if (v > max) max = v;
    for (const d of items) if (d && isThread(d.id) && !seen.has(d.id)) seen.set(d.id, ++max);
    return items.slice().sort((a, b) => (seen.get(a.id) ?? Infinity) - (seen.get(b.id) ?? Infinity));
  }
  // Collect live discovered subthreads from sidebar rows, the thread tree, and session-learned
  // forks. `goneIds` keeps archived/deleted threads from resurrecting after close, while `goneId`
  // keeps a gone bubble visible while its 404/archived page is on screen. `overflowParents` marks
  // expanded sidebar parents whose children are truncated behind "Show more".
  function discoverFrom(rows, tree, learnedInfo, lineage, goneIds, goneId, overflowParents, infoFor) {
    const disc = [], seenDisc = new Set();
    const addDisc = (did, info) => {
      if (!isThread(did) || seenDisc.has(did) || !lineage.has(did)) return;
      if (goneIds?.has(did) && did !== goneId) return;
      seenDisc.add(did);
      const t = { id: did, title: info?.title || '', status: info?.status || '' };
      if (info?.agent && AGENT.test(info.agent)) t.agent = info.agent;
      disc.push(t);
    };
    for (const [rid, info] of rows) addDisc(rid, info);
    if (tree) {
      const treeNodes = tree.nodes && typeof tree.nodes === 'object' ? tree.nodes : null;
      const hasNodes = treeNodes && Object.keys(treeNodes).length > 0;
      for (const nid of [...Object.keys(tree.parents || {}), ...Object.keys(tree.handoffs || {}), ...Object.keys(treeNodes || {})]) {
        const tn = treeNodes?.[nid];
        if (tn?.archived || tn?.deleted) continue;
        if (hasNodes && !rows.has(nid) && !Object.hasOwn(treeNodes, nid)) continue;
        const info = infoFor ? infoFor(nid) : rows.get(nid) || (tn ? {
          title: tn.title || '', agent: tn.harnessId || '',
          status: tn.status === 'running' || tn.status === 'waiting' ? tn.status : '',
        } : { title: '', agent: '', status: '' });
        addDisc(nid, info);
      }
    }
    for (const [lid, info] of [...learnedInfo]) {
      if (seenDisc.has(lid)) continue;
      if (goneIds?.has(lid) && lid !== goneId) continue;
      const ancs = ancestors(lid, lineage);
      if (!ancs.length) { learnedInfo.delete(lid); continue; }
      // Keep previously seen forks while their parent/project is collapsed OR truncated behind "Show more".
      // If the parent IS expanded without overflow and this child is missing, drop the stale record.
      if (rows.get(ancs[0])?.open === true && !overflowParents?.has(ancs[0]) && lid !== goneId) {
        learnedInfo.delete(lid); continue;
      }
      if (lid === goneId || overflowParents?.has(ancs[0]) || ancs.some(a => rows.get(a)?.open !== true)) addDisc(lid, info);
    }
    return disc;
  }
  // Merge live discovered subthreads (from the sidebar or thread tree) into open groups so every
  // main thread with subthreads shows its badge even before the user opens them. Opened tabs keep
  // their relative order; discovered subthreads slot in without jumping when one is clicked;
  // custom Row 2 drag order (`subOrder[root]`) applies without promoting discovered items into `tabs`.
  function withDiscovered(tabs, lineage, discovered, subOrder) {
    if (!discovered?.length) return tabs;
    const openRoots = new Set(tabs.map(t => rootOf(t.id, lineage)));
    const tabIds = new Set(tabs.map(t => t.id));
    const discIndex = new Map(), extraByRoot = new Map();
    discovered.forEach((d, i) => {
      if (!d || !isThread(d.id)) return;
      if (!discIndex.has(d.id)) discIndex.set(d.id, i);
      const r = rootOf(d.id, lineage);
      if (r === d.id || !openRoots.has(r) || tabIds.has(d.id)) return;
      if (!extraByRoot.has(r)) extraByRoot.set(r, []);
      extraByRoot.get(r).push({ ...d, parent: lineage.get(d.id) || d.parent || '', discovered: true });
    });
    // Cap per root while preferring active-status (waiting/error/running/done) and newest entries.
    for (const [r, list] of extraByRoot) {
      if (list.length <= MAX_DISCOVERED) continue;
      const keep = new Set(list
        .map((d, i) => ({ id: d.id, rank: RANK[d.status || ''] || 0, i }))
        .sort((a, b) => (b.rank - a.rank) || (b.i - a.i))
        .slice(0, MAX_DISCOVERED)
        .map(x => x.id));
      extraByRoot.set(r, list.filter(d => keep.has(d.id)));
    }
    if (!extraByRoot.size && !subOrder) return tabs;
    const out = [];
    for (const [root, members] of groupsOf(tabs, lineage)) {
      const extra = extraByRoot.get(root);
      const custom = subOrder?.[root];
      if (!extra && !custom?.length) { out.push(...members); continue; }
      const head = members.find(t => t.id === root);
      const subs = members.filter(t => t !== head);
      if (extra) {
        for (const d of extra) {
          const idx = discIndex.get(d.id);
          const at = subs.findIndex(s => discIndex.has(s.id) && discIndex.get(s.id) > idx);
          if (at < 0) subs.push(d); else subs.splice(at, 0, d);
        }
      }
      if (custom?.length) {
        const rank = new Map(custom.map((id, i) => [id, i]));
        const ordered = [], tail = [];
        for (const s of subs) (rank.has(s.id) ? ordered : tail).push(s);
        ordered.sort((a, b) => rank.get(a.id) - rank.get(b.id));
        subs.length = 0; subs.push(...ordered, ...tail);
      }
      if (head) out.push(head);
      out.push(...subs);
    }
    return arrange(out, lineage);
  }
  // Reorder a subthread in Row 2 without promoting discovered siblings into `tabs` (and therefore
  // without ever touching MAX_TABS): records the group's Row 2 order in `subOrder` and only reorders
  // already-opened tabs of that group in `tabs`.
  function dropMember(tabs, viewTabs, lineage, plan, to, subOrder) {
    if (!plan || plan.kind !== 'member' || to === plan.from) return { tabs, subOrder };
    const nextView = arrange(applyDrop(viewTabs, lineage, plan, to), lineage);
    const root = rootOf(plan.units[plan.from][0], lineage);
    const order = nextView.filter(t => t.id !== root && rootOf(t.id, lineage) === root).map(t => t.id);
    const rank = new Map(order.map((id, i) => [id, i]));
    const groups = groupsOf(arrange(tabs, lineage), lineage);
    const nextTabs = [];
    for (const [r, members] of groups) {
      if (r !== root) { nextTabs.push(...members); continue; }
      const head = members.find(t => t.id === root);
      const subs = members.filter(t => t !== head);
      const known = [], rest = [];
      for (const s of subs) (rank.has(s.id) ? known : rest).push(s);
      known.sort((a, b) => rank.get(a.id) - rank.get(b.id));
      if (head) nextTabs.push(head);
      nextTabs.push(...known, ...rest);
    }
    return { tabs: arrange(nextTabs, lineage), subOrder: { ...subOrder, [root]: order } };
  }
  // Insert a newly opened tab without jumping past sibling tabs that already sat after it on screen.
  function insertTab(tabs, tab, entries, lineage) {
    const out = tabs.slice();
    const pos = entries.findIndex(e => e.id === tab.id);
    if (pos >= 0) {
      const root = rootOf(tab.id, lineage);
      const after = new Set(entries.slice(pos + 1).filter(e => !e.head && e.root === root).map(e => e.id));
      const at = out.findIndex(t => after.has(t.id));
      if (at >= 0) { out.splice(at, 0, tab); return out; }
    }
    out.push(tab);
    return out;
  }
  // A subthread tab whose main thread has no tab gets one, made by `make` (null: leave it out).
  function addHeads(tabs, lineage, make) {
    const ids = new Set(tabs.map(t => t.id)), out = [];
    for (const t of tabs) {
      const root = rootOf(t.id, lineage);
      if (root !== t.id && !ids.has(root)) { const head = make(root); if (head) { ids.add(root); out.push(head); } }
      out.push(t);
    }
    return out;
  }
  // Over the limit, drop the oldest tab that no other tab hangs from, outside the group on screen if possible.
  function trimTabs(tabs, lineage, active, max) {
    tabs = tabs.slice();
    const here = active ? rootOf(active, lineage) : null;
    while (tabs.length > max) {
      const parents = new Set(tabs.flatMap(t => ancestors(t.id, lineage)));
      const leaf = t => !parents.has(t.id) && t.id !== active;
      let at = tabs.findIndex(t => leaf(t) && rootOf(t.id, lineage) !== here);
      if (at < 0) at = tabs.findIndex(leaf);
      if (at < 0) break;
      tabs.splice(at, 1);
    }
    return tabs;
  }
  // What the bar shows, in order. Every group's lead tab (its main thread; the first tab if the main
  // thread has none) carries the number of its other tabs and the most urgent state among the hidden
  // ones. `isOpen(root)`: the user expanded the group with its badge. Subthreads show only then
  // (and only for the group on screen): selecting one never opens the island by itself.
  function shown(tabs, lineage, active, isOpen) {
    const here = active ? rootOf(active, lineage) : null;
    const out = [];
    for (const [root, members] of groupsOf(tabs, lineage)) {
      const lead = members.find(t => t.id === root) || members[0];
      const rest = members.filter(t => t !== lead);
      const open = root === here && rest.length > 0 && !!isOpen(root);
      const visible = open ? rest : [];
      const summary = rest.filter(t => !visible.includes(t)).reduce((s, t) => urgent(s, t.status || ''), '');
      out.push({ id: lead.id, tab: lead, root, head: true, depth: 0, kids: rest.length, open, summary, parent: '' });
      for (const t of visible) out.push({ id: t.id, tab: t, root, head: false, depth: ancestors(t.id, lineage).length,
        kids: 0, open, summary: '', parent: lineage.get(t.id) || '' });
    }
    return out;
  }
  // What a press on a group's badge does. Group not on screen: open its main thread, expanded.
  // On screen: expand or collapse, staying on the thread shown (a hidden subthread keeps its
  // parent tab marked).
  function toggleAction(tabs, lineage, active, isOpen, id) {
    const root = rootOf(id, lineage);
    if (!active || rootOf(active, lineage) !== root) return { expand: true, go: id };
    const lead = shown(tabs, lineage, active, isOpen).find(e => e.head && e.root === root);
    return { expand: !lead?.open, go: '' };
  }
  // A drag's neighbour gap, taken inside the units it can swap with: inside a group the subthread
  // tabs sit closer together than the group sits to the next tab.
  function unitGap(units, from, lo, hi) {
    const u = units[from], next = from < hi ? units[from + 1] : null, prev = from > lo ? units[from - 1] : null;
    return next ? next.left - u.left - u.width : prev ? u.left - prev.left - prev.width : 0;
  }
  // Work in the row's reading direction, using only the layout measured at pickup.
  // The leading edge must cross the neighbour's midpoint, even for a wide subtree.
  function dragPreview(units, { from, lo, hi }, delta) {
    const start = units[from], last = units[hi];
    const left = Math.min(Math.max(start.left + delta, units[lo].left), last.left + last.width - start.width);
    let to = lo;
    for (let k = lo; k <= hi; k++) {
      if (k === from) continue;
      const mid = units[k].left + units[k].width / 2;
      if (k < from ? left >= mid : left + start.width > mid) to++;
    }
    return { dx: left - start.left, to };
  }
  // Same-row order for "Close tabs to the right": Row 1 has main tabs, Row 2 has the open group's subthreads.
  function rowOrder(entries, id) {
    const e = entries.find(x => x.id === id);
    return e ? entries.filter(x => x.head === e.head).map(x => x.id) : [];
  }
  // The tabs a close action takes. A tab always goes with the tabs that hang from it, so closing a
  // main thread's tab closes its group. `order`: the same-row tabs as shown, for "to the right".
  function closing(tabs, lineage, id, kind, order) {
    const all = tabs.map(t => t.id);
    const under = x => all.filter(y => y === x || ancestors(y, lineage).includes(x));
    if (kind === 'all') return new Set(all);
    if (kind === 'close') return new Set(under(id));
    if (kind === 'others') { const keep = new Set([...under(id), ...ancestors(id, lineage)]); return new Set(all.filter(y => !keep.has(y))); }
    if (kind === 'right') { const at = order.indexOf(id); return new Set(at < 0 ? [] : order.slice(at + 1).flatMap(under)); }
    return new Set();
  }
  // After the selected tab closes: prefer an opened neighbour in its own group (right, then left),
  // else any opened neighbour. Passing `opened` keeps closing a tab from auto-opening a discovered bubble.
  function pickNext(order, removed, from, lineage, opened) {
    const at = order.indexOf(from), root = rootOf(from, lineage);
    const right = at < 0 ? order : order.slice(at + 1), left = order.slice(0, Math.max(at, 0)).reverse();
    const ok = x => !removed.has(x) && (!opened || opened.has(x)), mine = x => ok(x) && rootOf(x, lineage) === root;
    return right.find(mine) || left.find(mine) || right.find(ok) || left.find(ok) || '';
  }
  // Dragging a main tab in Row 1 moves its whole group among the groups; dragging a subthread tab
  // in Row 2 moves it (with any shown descendants) among siblings that share the same shown parent.
  // Units are lists of tab ids that move together within their row.
  function dragPlan(entries, id, lineage) {
    const e = entries.find(x => x.id === id);
    if (!e) return null;
    if (e.head) {
      const heads = entries.filter(x => x.head);
      return { kind: 'group', units: heads.map(x => [x.id]), from: heads.findIndex(x => x.id === id), lo: 0, hi: heads.length - 1 };
    }
    const subs = entries.filter(x => !x.head && x.root === e.root);
    const subSet = new Set(subs.map(x => x.id));
    const parentIn = x => lineage ? (ancestors(x.id, lineage).find(a => subSet.has(a)) || '') : (subSet.has(x.parent) ? x.parent : '');
    const underOf = (x, anc) => x.id === anc || (lineage ? ancestors(x.id, lineage).includes(anc) : x.parent === anc);
    const targetParent = parentIn(e);
    const units = [];
    let lo = -1, hi = -1, from = -1;
    for (let i = 0; i < subs.length; ) {
      const x = subs[i];
      if (parentIn(x) === targetParent) {
        const block = [x.id];
        let j = i + 1;
        while (j < subs.length && underOf(subs[j], x.id)) block.push(subs[j++].id);
        const u = units.length;
        units.push(block);
        if (lo < 0) lo = u;
        hi = u;
        if (x.id === id) from = u;
        i = j;
      } else {
        units.push([x.id]);
        i++;
      }
    }
    return from < 0 ? null : { kind: 'member', units, from, lo, hi };
  }
  // The tab list after a drop of unit `plan.from` at unit index `to`.
  function applyDrop(tabs, lineage, plan, to) {
    if (!plan || to === plan.from) return tabs;
    const units = plan.units.slice(), [moved] = units.splice(plan.from, 1); units.splice(to, 0, moved);
    const groups = groupsOf(arrange(tabs, lineage), lineage);
    if (plan.kind === 'group') {
      const order = [...new Set([...units.flatMap(u => u.map(id => rootOf(id, lineage))), ...groups.keys()])];
      return order.flatMap(r => groups.get(r) || []);
    }
    if (plan.kind === 'subset') {
      const ordered = units.slice(plan.lo, plan.hi + 1).map(u => rootOf(u[0], lineage));
      const moving = new Set(ordered);
      let k = 0;
      return [...groups.keys()].flatMap(r => groups.get(moving.has(r) ? ordered[k++] : r) || []);
    }
    if (plan.kind === 'move-one') {
      const movedRoot = rootOf(plan.units[plan.from][0], lineage);
      const restKeys = [...groups.keys()].filter(r => r !== movedRoot);
      const remaining = plan.units.filter((_, i) => i !== plan.from);
      let at = restKeys.length;
      if (to < remaining.length) {
        const targetRoots = new Set(remaining[to].map(id => rootOf(id, lineage)));
        const first = restKeys.findIndex(r => targetRoots.has(r));
        if (first >= 0) at = first;
      }
      restKeys.splice(at, 0, movedRoot);
      return restKeys.flatMap(r => groups.get(r) || []);
    }
    // A plan from visiblePlan permutes only the units on screen; they go back into the slots they
    // came from, so a hidden unit between subtrees of different sizes stays where it was.
    let full = units, lo = plan.lo, hi = plan.hi;
    if (plan.all) {
      full = plan.all.slice();
      plan.slots.forEach((at, k) => { full[at] = units[k]; });
      lo = plan.allLo; hi = plan.allHi;
    }
    const now = full.slice(lo, hi + 1).flat(), moving = new Set(now);
    const byId = new Map(tabs.map(t => [t.id, t]));
    let k = 0;
    return [...groups.values()].flat().map(t => moving.has(t.id) ? byId.get(now[k++]) : t);
  }
  // CodexHost Web sidebar row: data-row-key "session:<id>" (in a project) or "recent:<id>", with
  // data-thread-parent on a child row, data-thread-depth, and aria-expanded on a row with children.
  function rowFacts(key, parent, depth, expanded) {
    return { parent: isThread(parent) ? parent : '', top: key.startsWith('session:') && !parent && depth === '0',
      open: expanded === 'true' ? true : expanded === 'false' ? false : undefined };
  }
  // Who is whose parent, strongest source last: what the tabs remember (saved with them), what the
  // sidebar showed earlier in this session, CodexHost's thread tree (context handoffs, then
  // delegations), and the sidebar rows on screen now. A row shown at the top level of a project
  // overrides what was only remembered.
  function lineageFrom(rows, tree, tabs, learned) {
    const m = new Map();
    for (const t of tabs) if (isThread(t.id) && isThread(t.parent)) m.set(t.id, t.parent);
    for (const [c, p] of learned) m.set(c, p);
    for (const [id, r] of rows) if (r.top) m.delete(id);
    if (tree) {
      for (const [c, h] of Object.entries(tree.handoffs || {})) if (isThread(c) && isThread(h?.sourceThreadId)) m.set(c, h.sourceThreadId);
      for (const [c, p] of Object.entries(tree.parents || {})) if (isThread(c) && isThread(p)) m.set(c, p);
    }
    for (const [id, r] of rows) if (isThread(id) && r.parent) m.set(id, r.parent);
    for (const [c, p] of m) if (c === p) m.delete(c);
    return m;
  }
  function learn(learned, rows) { for (const [id, r] of rows) { if (r.parent) learned.set(id, r.parent); else if (r.top) learned.delete(id); } }
  // ---- Subthreads moved up to Row 1 ----
  // The user can lift a subthread out of the island into Row 1. That is a mark on its tab
  // (`promoted`), saved with the tab and gone when the tab closes; the host's own parent and child
  // relation is never touched. `kin` is that real relation; the `lineage` everything else works
  // with is `kin` without the links above promoted tabs, so a promoted tab leads a group of its
  // own, its descendants included.
  function cutPromoted(kin, tabs) {
    const cut = tabs.filter(t => t.promoted);
    if (!cut.length) return kin;
    const m = new Map(kin);
    for (const t of cut) m.delete(t.id);
    return m;
  }
  // The tab list with subthread `id` (and the tabs that hang from it) as a main tab, in front of
  // main tab `before`, else right behind `after`, else at the end.
  function promote(tabs, lineage, id, { before = '', after = '' } = {}) {
    if (!lineage.has(id) || !tabs.some(t => t.id === id)) return tabs;
    const next = tabs.map(t => t.id === id ? { ...t, promoted: true } : t), cut = cutPromoted(lineage, next);
    const groups = groupsOf(arrange(next, cut), cut), order = [...groups.keys()].filter(r => r !== id);
    const b = before ? order.indexOf(rootOf(before, cut)) : -1, a = after ? order.indexOf(rootOf(after, cut)) : -1;
    order.splice(b >= 0 ? b : a >= 0 ? a + 1 : order.length, 0, id);
    return order.flatMap(r => groups.get(r));
  }
  function demote(tabs, id) {
    return tabs.map(t => { if (t.id !== id || !t.promoted) return t; const { promoted, ...rest } = t; return rest; });
  }
  // Where a lifted subthread can land in Row 1. With its project's group on screen, only among that
  // group's tabs (a tab always sits with its project); else between the top-level blocks. `units` are
  // what the slot moves between (`key`: a whole project group); a folded group only takes it at its end.
  function liftPlan(blocks, heads, pKey) {
    const one = e => ({ ids: [e.id], key: '' });
    if (!blocks) return { project: '', units: heads.map(one), last: '' };
    const own = pKey && blocks.find(b => b.kind === 'project' && b.key === pKey);
    if (own) return { project: pKey, units: own.collapsed ? [] : own.items.map(one), last: own.items[own.items.length - 1].id };
    return { project: '', units: blocks.map(b => b.kind === 'project' ? { ids: b.items.map(e => e.id), key: b.key } : one(b.entry)), last: '' };
  }
  function liftTarget(plan, at) { return at < plan.units.length ? { before: plan.units[at].ids[0] } : { after: plan.last }; }
  // The slot index for a tab whose leading edge is at `lead`: past every unit whose middle it crossed.
  function slotAt(mids, lead) { return mids.filter(x => x <= lead).length; }
  // What a dragged tab is doing at height `y`: '' (reordering in its row), 'lift' (an island tab over
  // Row 1) or 'out' (off the bar, opens a window). An island tab on its way up gets more room before
  // it counts as out, and below it only leaves past the island itself, not just the bar.
  function dragZone(y, { top, bottom, island = 0 }, { lift, detach }, was) {
    if (detach && (y < top - (lift ? 48 : 32) || y > Math.max(bottom, island) + 32)) return 'out';
    return lift && y < bottom + (was === 'lift' ? 8 : 0) ? 'lift' : '';
  }
  // ---- Preferences & project grouping ----
  const DEFAULT_PREFS = Object.freeze({
    groupByProject: false,
    showAgentIcons: true,
    shortcuts: true,
    dragToPopout: true,
    language: 'auto',
  });
  function parsePrefs(raw) {
    const out = { ...DEFAULT_PREFS };
    if (!raw || typeof raw !== 'string') return out;
    try {
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
      for (const k of ['groupByProject', 'showAgentIcons', 'shortcuts', 'dragToPopout']) {
        if (typeof data[k] === 'boolean') out[k] = data[k];
      }
      if (data.language === 'auto' || (typeof data.language === 'string' && Object.hasOwn(STRINGS, data.language))) {
        out.language = data.language;
      }
    } catch {}
    return out;
  }
  function pickLang(appLang, prefLang) {
    if (prefLang && prefLang !== 'auto' && Object.hasOwn(STRINGS, prefLang)) return prefLang;
    const tag = String(appLang || 'en');
    const [base, region = ''] = tag.split('-'), reg = region.toUpperCase();
    return base === 'zh' ? (/^(TW|HK|MO|HANT)$/.test(reg) || /hant/i.test(tag) ? 'zh-TW' : 'zh-CN')
      : base === 'pt' && reg === 'PT' ? 'pt-PT' : STRINGS[base] ? base : 'en';
  }
  function restoreCollapsedProjects(raw) {
    const out = {};
    try {
      const data = JSON.parse(raw || '{}');
      if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
      for (const [k, v] of Object.entries(data)) {
        if (typeof k === 'string' && k.length > 0 && typeof v === 'boolean') out[k] = v;
      }
    } catch {}
    return out;
  }
  // Chrome-style 9-color palette (grey + 8 chromatic hues). Auto-hashing picks from the 8 chromatic
  // hues via FNV-1a over the full project ID so every group gets a vivid, stable color across
  // windows and restarts; grey remains selectable from the project header menu.
  const PROJECT_COLORS = Object.freeze(['grey', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange']);
  const PROJECT_COLOR_SET = new Set(PROJECT_COLORS);
  const AUTO_PROJECT_COLORS = PROJECT_COLORS.slice(1);
  // Lightness (0–1) of a computed CSS color, or null when it cannot be read or is mostly
  // transparent. Covers rgb()/rgba(), color(srgb …) and the lab/lch/oklab/oklch forms Chromium
  // may return; for the lab families the L channel stands in for luminance.
  function colorLuminance(value) {
    const s = String(value || '').trim().toLowerCase();
    const alphaOk = a => a === undefined || (a.endsWith('%') ? parseFloat(a) / 100 : parseFloat(a)) >= 0.5;
    let m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
    if (m) return alphaOk(m[4]) ? (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) / 255 : null;
    m = s.match(/^color\(\s*(?:srgb|srgb-linear|display-p3)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/);
    if (m) return alphaOk(m[4]) ? 0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3] : null;
    m = s.match(/^(ok)?(?:lab|lch)\(\s*([\d.]+)(%?)[^/)]*(?:\/\s*([\d.]+%?))?\s*\)$/);
    if (m) {
      if (!alphaOk(m[4])) return null;
      const l = parseFloat(m[2]);
      return m[3] ? l / 100 : m[1] ? l : l / 100;
    }
    return null;
  }
  function hashProjectColor(pKey) {
    const s = String(pKey || '');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return AUTO_PROJECT_COLORS[(h >>> 0) % AUTO_PROJECT_COLORS.length];
  }
  function projectColorFor(pKey, overrides) {
    if (overrides && typeof pKey === 'string' && Object.hasOwn(overrides, pKey) && PROJECT_COLOR_SET.has(overrides[pKey])) {
      return overrides[pKey];
    }
    return hashProjectColor(pKey);
  }
  function restoreProjectColors(raw) {
    const out = {};
    try {
      const data = JSON.parse(raw || '{}');
      if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
      for (const [k, v] of Object.entries(data)) {
        if (typeof k === 'string' && k.length > 0 && typeof v === 'string' && PROJECT_COLOR_SET.has(v)) out[k] = v;
      }
    } catch {}
    return out;
  }
  function closingProject(tabs, lineage, headIds) {
    const out = new Set();
    for (const id of headIds) for (const x of closing(tabs, lineage, id, 'close')) out.add(x);
    return out;
  }
  function basenameOfPath(p) {
    if (typeof p !== 'string') return '';
    const cleaned = p.trim().replace(/[\\/]+$/, '');
    if (!cleaned || !/[\\/]/.test(cleaned)) return '';
    return (cleaned.split(/[\\/]/).filter(Boolean).pop() || '').replace(/\s+/g, ' ').slice(0, 120);
  }
  // CodexHost remote fallback ("unmatched") workspace IDs are encoded as
  // `remote-workspace:<base64url(JSON.stringify([hostId, null]))>` (remote-workspaces.ts / remote-peers-pure.ts).
  const B64U = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function isRemoteFallbackWorkspaceId(wid) {
    if (typeof wid !== 'string' || !wid.startsWith('remote-workspace:')) return false;
    const b64 = wid.slice('remote-workspace:'.length);
    if (!b64 || b64.length % 4 === 1) return false;
    try {
      let acc = 0, bits = 0, pct = '';
      for (let i = 0; i < b64.length; i++) {
        const v = B64U.indexOf(b64[i]);
        if (v < 0) return false;
        acc = (acc << 6) | v; bits += 6;
        if (bits >= 8) { bits -= 8; pct += '%' + ((acc >> bits) & 255).toString(16).padStart(2, '0'); }
      }
      if (bits && (acc & ((1 << bits) - 1))) return false;
      const parsed = JSON.parse(decodeURIComponent(pct));
      return Array.isArray(parsed) && parsed.length === 2 && typeof parsed[0] === 'string' && parsed[1] === null;
    } catch {
      return false;
    }
  }
  // Resolve a CodexHost Web active session's workspace membership:
  // returns { key, name } when workspaceId is a non-empty real workspace ID (full ID preserved;
  // name may be '' if not yet known so an ID change immediately evicts stale membership while
  // rendering flat until labeled), null when workspaceId === null or a remote fallback container
  // (explicitly no project), or undefined when unknown. Blank sessions also report workspaceId.
  function projectFromWebSession(session, workspaceNames) {
    if (!session || !isThread(session.id)) return undefined;
    if (session.workspaceId === null) return null;
    if (typeof session.workspaceId !== 'string' || !session.workspaceId.trim()) return undefined;
    const wid = session.workspaceId.trim();
    if (isRemoteFallbackWorkspaceId(wid)) return null;
    const name = (workspaceNames?.get(wid) || basenameOfPath(session.cwd) || '').trim().slice(0, 120);
    return { key: wid, name };
  }
  // Visual tab order used when choosing the neighbour after closing the active tab:
  // follows visible Row 1 heads (grouped when enabled) with Row 2 subthreads under their root,
  // followed by any collapsed-project entries so pickNext stays predictable.
  function visibleOrder(row1Heads, allEntries) {
    const out = [], seen = new Set();
    for (const h of row1Heads) {
      if (!seen.has(h.id)) { seen.add(h.id); out.push(h.id); }
      for (const e of allEntries) {
        if (!e.head && e.root === h.root && !seen.has(e.id)) { seen.add(e.id); out.push(e.id); }
      }
    }
    for (const e of allEntries) if (!seen.has(e.id)) { seen.add(e.id); out.push(e.id); }
    return out;
  }
  // Group Row 1 main tabs by project in first-appearance order without mutating `tabs`.
  // Group chats and tabs without a known project remain ungrouped.
  // Returns `{ blocks, visibleHeads }` where `visibleHeads` is the on-screen Row 1 tab order.
  function groupHeadsByProject(heads, allTabs, projectOf, isCollapsed, activeId, lineage) {
    const activeRoot = activeId ? rootOf(activeId, lineage) : '';
    const statusByRoot = new Map();
    for (const t of allTabs || []) {
      const rt = rootOf(t.id, lineage);
      statusByRoot.set(rt, urgent(statusByRoot.get(rt) || '', t.status || ''));
    }
    const blocks = [], byProject = new Map();
    for (const e of heads) {
      const proj = e.id.startsWith('group:') ? null : projectOf(e.id);
      if (!proj) {
        blocks.push({ kind: 'tab', entry: e });
        continue;
      }
      let blk = byProject.get(proj.key);
      if (!blk) {
        blk = { kind: 'project', key: proj.key, name: proj.name, collapsed: !!isCollapsed(proj.key), active: false, count: 0, summary: '', items: [] };
        byProject.set(proj.key, blk);
        blocks.push(blk);
      }
      blk.items.push(e);
    }
    const visibleHeads = [];
    for (const blk of blocks) {
      if (blk.kind === 'tab') { visibleHeads.push(blk.entry); continue; }
      blk.count = blk.items.length;
      blk.active = !!activeRoot && blk.items.some(e => e.root === activeRoot);
      if (blk.collapsed) {
        blk.summary = blk.items.reduce((s, e) => urgent(urgent(urgent(s, e.tab?.status || ''), e.summary || ''), statusByRoot.get(e.root) || ''), '');
      } else {
        visibleHeads.push(...blk.items);
      }
    }
    return { blocks, visibleHeads };
  }
  // Saved tabs: id, title, the agent and parent when known, and whether the user moved the
  // subthread up to Row 1 (never stores project).
  function stored({ id, title, agent, parent, promoted }) {
    const t = { id, title };
    if (agent) t.agent = agent;
    if (isThread(id) && isThread(parent) && parent !== id) { t.parent = parent; if (promoted === true) t.promoted = true; }
    return t;
  }
  function valid(t) { return t && typeof t.id === 'string' && ID.test(t.id) && typeof t.title === 'string' && (t.agent === undefined || AGENT.test(t.agent)); }
  function restoreGroups(raw) {
    const out = {};
    try { for (const [k, v] of Object.entries(JSON.parse(raw || '{}') || {})) if (isThread(k) && typeof v === 'boolean') out[k] = v; } catch {}
    return out;
  }
  function restoreSubOrder(raw) {
    const out = {};
    try {
      for (const [k, v] of Object.entries(JSON.parse(raw || '{}') || {})) {
        if (!isThread(k) || !Array.isArray(v)) continue;
        const ids = v.filter(x => isThread(x) && x !== k).slice(0, MAX_DISCOVERED + MAX_TABS);
        if (ids.length) out[k] = [...new Set(ids)];
      }
    } catch {}
    return out;
  }
  // Row 2 is a floating island: centred under its parent tab, kept `margin` px inside the bar.
  // `tether` is where the parent's centre falls, measured from the island's left edge.
  function islandPlace(barWidth, center, width, margin = 10) {
    if (!(barWidth > 0) || !(width > 0)) return { left: margin, tether: Math.round((width > 0 ? width : 36) / 2) };
    const left = Math.round(Math.max(margin, Math.min(center - width / 2, barWidth - width - margin)));
    return { left, tether: Math.round(Math.max(16, Math.min(center - left, width - 16))) };
  }
  // The few unopened subthreads the island shows as a stack: most urgent first, then Row 2 order.
  function stashPick(items, max = 3) {
    return items.map((t, i) => ({ t, i, r: RANK[t.status || ''] || 0 }))
      .sort((a, b) => (b.r - a.r) || (a.i - b.i)).slice(0, max).map(x => x.t);
  }
  // A Row 2 drag plan without the units the island keeps out of sight (unopened subthreads in the
  // stack): the dragged tab only trades places with tabs on screen, and hidden ones keep their slots.
  function visiblePlan(plan, isShown) {
    if (!plan) return null;
    const keep = plan.units.map((u, i) => i).filter(i => i === plan.from || plan.units[i].some(isShown));
    const inRange = keep.map((i, k) => (i >= plan.lo && i <= plan.hi ? k : -1)).filter(k => k >= 0);
    return { ...plan, units: keep.map(i => plan.units[i]), from: keep.indexOf(plan.from), lo: inRange[0], hi: inRange[inRange.length - 1],
      all: plan.units, slots: keep, allLo: plan.lo, allHi: plan.hi };
  }
  // The bar's ease-out, cubic-bezier(.22,1,.36,1): progress at time fraction t, and its inverse.
  // A motion turned around halfway starts where the other one has got to, by value.
  function easeOut(t) {
    if (t <= 0) return 0; if (t >= 1) return 1;
    const bx = s => 3 * s * (1 - s) * (1 - s) * .22 + 3 * s * s * (1 - s) * .36 + s * s * s;
    const by = s => 3 * s * (1 - s) * (1 - s) + 3 * s * s * (1 - s) + s * s * s;
    let lo = 0, hi = 1;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (bx(mid) < t) lo = mid; else hi = mid; }
    return by((lo + hi) / 2);
  }
  function easeOutInv(v) {
    if (v <= 0) return 0; if (v >= 1) return 1;
    let lo = 0, hi = 1;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (easeOut(mid) < v) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  // How far the island moves while its parent tab is dragged or slides by `dx`: it follows the
  // parent, but islandPlace still keeps it inside the bar. Also where the tether points then.
  function islandFollow({ width, center, iw, x }, dx) {
    const p = islandPlace(width, center + dx, iw);
    return { dx: p.left - x, tether: p.tether };
  }
  // ⌘1–⌘8 pick a main tab in Row 1 by position, ⌘9 the last main tab; expanding subthreads below never shifts them.
  function shortcutTarget(entries, digit) {
    const heads = entries.filter(e => e.head);
    return (digit === '9' ? heads[heads.length - 1] : heads[Number(digit) - 1])?.id || '';
  }
  // Pure pop-out helpers (also tested directly under { test: true }).
  function sessionRoute(id) {
    return '/?session=' + encodeURIComponent(id) + '&' + WINDOW_FLAG + '=1';
  }
  function popupHref(id, href) {
    const url = new URL(href); url.search = ''; url.hash = '';
    url.searchParams.set('session', id); url.searchParams.set(WINDOW_FLAG, '1');
    return url.href;
  }
  function clampPopoutFrame(frame, avail) {
    const w = Math.round(frame.w), h = Math.round(frame.h);
    let x = Math.round(frame.x), y = Math.round(frame.y);
    if (avail && Number.isFinite(avail.width) && avail.width >= w) {
      const left = Number.isFinite(avail.left) ? avail.left : 0;
      x = Math.round(Math.min(Math.max(x, left), left + avail.width - w));
    }
    if (avail && Number.isFinite(avail.height) && avail.height >= h) {
      const top = Number.isFinite(avail.top) ? avail.top : 0;
      y = Math.round(Math.min(Math.max(y, top), top + avail.height - h));
    }
    return { x, y, w, h };
  }
  function resolvePopoutKind({ isWeb, hasElectronBridge, hasNativeOpenSession, isDesktopShell }) {
    if (!isWeb) return hasElectronBridge ? 'app' : '';
    if (hasNativeOpenSession) return 'native';
    return isDesktopShell ? '' : 'browser';
  }
  if (options?.test) return { phoneDevice, phoneView, STRINGS, LANG_NAMES, KEYS, fmt, ancestors, rootOf, arrange, stableDiscovered, discoverFrom, withDiscovered, dropMember, insertTab, addHeads, trimTabs, shown, rowOrder, closing, pickNext,
    dragPlan, dragPreview, applyDrop, toggleAction, unitGap, rowFacts, lineageFrom, learn, cutPromoted, promote, demote, liftPlan, liftTarget, slotAt, dragZone, stored, valid, restoreGroups, restoreSubOrder, islandPlace, islandFollow, easeOut, easeOutInv, stashPick, visiblePlan, shortcutTarget, urgent,
    DEFAULT_PREFS, parsePrefs, pickLang, restoreCollapsedProjects, PROJECT_COLORS, hashProjectColor, colorLuminance, projectColorFor, restoreProjectColors, closingProject, basenameOfPath, isRemoteFallbackWorkspaceId, projectFromWebSession, visibleOrder, groupHeadsByProject,
    sessionRoute, popupHref, clampPopoutFrame, resolvePopoutKind };
  if (web && !options.gated) return phoneGate(() => installTabs(navigate, { ...options, gated: true }));
  // Titles stored by older versions for threads without a name; shown in the current language now.
  const OLD_UNTITLED = new Set(['未命名对话']);
  const prefsKey = key + ':prefs', projKey = key + ':projects', projColorKey = key + ':project-colors';
  let prefs = parsePrefs(readStore(prefsKey)), savedPrefs = '';
  let collapsedProjects = restoreCollapsedProjects(readStore(projKey));
  let savedProjects = '';
  let projectColors = restoreProjectColors(readStore(projColorKey));
  let str = {}, lang = '';
  function localize() {
    const pick = pickLang(document.documentElement.lang || navigator.language || 'en', prefs.language);
    if (pick === lang) return false;
    lang = pick;
    str = Object.fromEntries(KEYS.map((k, i) => [k, STRINGS[pick][i]]));
    if (!isMac) str.shortcuts = str.shortcuts.replaceAll('⌘', 'Ctrl+');
    return true;
  }
  localize();
  if (web && isPoppedOut()) return windowMode();
  const abort = new AbortController();
  const opts = { signal: abort.signal };
  // active: the tab shown as selected. appActive: what the app itself reports.
  // pending: a tab the user just picked, shown as selected before the app catches up.
  // suppressed: tabs just closed; the app's thread is not added back while it is one of them (or in
  // the group of one), until the app has moved on.
  let tabs = [], active = '', appActive = '', pending = null, scrolledTo = '', lastActiveRoot = '';
  let disposed = false, timer = 0, saved = '', savedGroups = '', savedSubOrder = '';
  const suppressed = new Set();
  try { tabs = JSON.parse(readStore(key) || '[]').filter(valid).slice(-MAX_TABS).map(stored); } catch {}
  for (const tab of tabs) if (OLD_UNTITLED.has(tab.title)) tab.title = '';
  // Subthread groups: lineage (thread -> parent), what the sidebar taught us this session, which
  // groups are expanded (saved per main thread; absent means collapsed), custom Row 2 drag order
  // per main thread, stable first-seen discovery sequence, and what the bar shows.
  const groupKey = key + ':groups', subOrderKey = key + ':suborder', learned = new Map(), learnedInfo = new Map(), learnedProject = new Map(), projectNames = new Map(), firstSeen = new Map();
  const expanded = restoreGroups(readStore(groupKey));
  let subOrder = restoreSubOrder(readStore(subOrderKey));
  let kin = lineageFrom(new Map(), null, tabs, learned), lineage = cutPromoted(kin, tabs), discovered = [], viewTabs = tabs, entries = [], visibleHeads = [], projectBlocks = null, subRoot = '';
  const tabById = id => viewTabs.find(t => t.id === id) || tabs.find(t => t.id === id) || null;
  function syncView() { viewTabs = withDiscovered(tabs, lineage, discovered, subOrder); }
  function blocked(id) { return !!id && (suppressed.has(id) || (suppressed.size > 0 && suppressed.has(rootOf(id, lineage)))); }
  function release() { if (!blocked(appActive)) suppressed.clear(); }
  function visible(el) { return el && !el.closest('[data-app-shell-active-page="false"], [inert]') && el.getBoundingClientRect().width > 0; }
  function isLocal(r) { return ['', 'local'].includes(r.getAttribute(attr + 'host-id') || ''); }
  // Threads created in this session keep "local:client-new-thread:<uuid>" on data-app-action-sidebar-thread-id,
  // while data-sidebar-archive-thread-id (and CodexHost's observeRows) already carry the real conversation id.
  const REAL_ID = /^[\w-]{1,100}$/;
  const archiveAttr = 'data-sidebar-archive-thread-id', extRowIds = new WeakMap(), clientToReal = new Map();
  function rawRowId(r) { return (r.getAttribute(attr + 'id') || '').replace(/^local:/, ''); }
  function rowId(r) {
    const archive = r.getAttribute(archiveAttr) || '';
    if (REAL_ID.test(archive)) return archive;
    const extId = extRowIds.get(r) || '';
    if (REAL_ID.test(extId)) return extId;
    return rawRowId(r);
  }
  function sidebarRows() { return document.querySelectorAll(`[${attr}row]`); }
  // A visible local row for this thread, or (with anyRow) a hidden one, e.g. in a collapsed sidebar.
  function rowFor(id, anyRow = false) {
    let fallback = null;
    for (const r of sidebarRows()) {
      if (!isLocal(r) || (rowId(r) !== id && rawRowId(r) !== id)) continue;
      if (visible(r)) return r;
      fallback ??= r;
    }
    return anyRow ? fallback : null;
  }
  // Desktop's tab router keeps window.location at /index.html; when the sidebar is hidden
  // or unmounted, read the active page's LocationContext so the selected tab stays in sync.
  function pagePath() {
    const roots = [
      ...document.querySelectorAll('[data-app-shell-active-page="true"]'),
      ...document.querySelectorAll('[data-app-shell-main-surface], main'),
    ];
    for (const el of roots) {
      if (!visible(el)) continue;
      const fiberKey = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
      let f = fiberKey ? el[fiberKey] : null;
      for (let i = 0; f && i < 200; i++, f = f.return) {
        const v = f.memoizedProps?.value;
        if ((v?.navigationType === 'POP' || v?.navigationType === 'PUSH' || v?.navigationType === 'REPLACE')
          && typeof v.location?.pathname === 'string') return v.location.pathname;
      }
    }
    return '';
  }
  function routeId(page = pagePath()) {
    const url = new URL(location.href);
    const path = url.searchParams.get('initialRoute') || url.pathname;
    const match = /^\/local\/((?:client-new-thread:)?[\w-]+)(?:[/?#]|$)/.exec(path)
      || /^\/local\/((?:client-new-thread:)?[\w-]+)(?:[/?#]|$)/.exec(page);
    const id = match?.[1] || '';
    return id ? clientToReal.get(id) || id : '';
  }
  // Agent logos come from codexhost: each sidebar row carries a span[data-codexhost-sidebar-agent-icon].
  // Logos are cached per agent so a tab keeps its logo while its sidebar row is hidden or collapsed.
  const agentAttr = 'data-codexhost-sidebar-agent-icon', iconKey = key + ':agent-icons';
  const iconChecked = new Set(), iconParsed = new Map();
  let icons = {};
  try { icons = JSON.parse(readStore(iconKey) || '{}') || {}; } catch {}
  function agentOf(row) {
    const span = row?.querySelector(`[${agentAttr}]`); const kind = span?.getAttribute(agentAttr) || '';
    if (!/^[\w-]{1,40}$/.test(kind)) return '';
    // The logo markup embeds a data: URL, so serialize it once per agent per session, not on every refresh.
    if (!iconChecked.has(kind)) {
      iconChecked.add(kind);
      const html = span.outerHTML;
      if (icons[kind] !== html && html.length < 200000 && !/<script|\son\w+=/i.test(html)) {
        icons[kind] = html; iconParsed.delete(kind);
        writeStore(iconKey, JSON.stringify(icons));
      }
    }
    return kind;
  }
  function agentIcon(kind) {
    if (web) return webAgentIcon(kind);
    if (!kind || !icons[kind]) return null;
    if (!iconParsed.has(kind)) {
      const tpl = document.createElement('template'); tpl.innerHTML = icons[kind];
      const el = tpl.content.firstElementChild;
      if (el?.hasAttribute(agentAttr)) { el.classList.add('rt-agent'); el.removeAttribute('title'); }
      iconParsed.set(kind, el?.hasAttribute(agentAttr) ? el : null);
    }
    return iconParsed.get(kind)?.cloneNode(true) || null;
  }
  // CodexHost Web describes each harness with a name and an icon URL. A harness that is not known
  // yet (its catalog still loading) is looked up again on the next render.
  function webAgentIcon(kind) {
    if (!kind) return null;
    if (!iconParsed.has(kind)) {
      const info = web.harnesses?.describe(kind);
      if (!info?.icon) return null;
      const img = document.createElement('img');
      img.className = 'rt-agent'; img.alt = ''; img.width = img.height = 14; img.draggable = false;
      img.src = info.icon; img.dataset.name = info.name || '';
      iconParsed.set(kind, img);
    }
    return iconParsed.get(kind).cloneNode(true);
  }
  // CodexHost group chats (群聊). CodexHost draws them itself: in its Web UI as a main panel, in the
  // Codex desktop app as a layer over the main pane, with the sidebar rows and the page each in an
  // open shadow root there. Every sidebar row of a room carries data-group-room-id (it can be listed
  // in Group Chats, Pinned and Recent); the room on screen is [data-group-chat-page="<roomId>"].
  const GROUP = 'group:', GROUP_HOST = '[data-codexhost-sidebar-groups-host]', GROUP_SURFACE = '[data-codexhost-desktop-surface-host="groups"]';
  const isGroup = id => id.startsWith(GROUP);
  function groupRoots() {
    if (web) return [document];
    return Array.from(document.querySelectorAll(GROUP_HOST), h => h.shadowRoot).filter(Boolean);
  }
  function groupSurface() { return web ? null : document.querySelector(GROUP_SURFACE); }
  // Each room's row, a visible one first; with its title and its state dot.
  function groupRows() {
    const rows = new Map();
    for (const root of groupRoots()) for (const r of root.querySelectorAll('[data-group-room-id]')) {
      const id = GROUP + r.getAttribute('data-group-room-id'), seen = rows.get(id);
      if (seen && (seen.visible || !(r.getBoundingClientRect().width > 0))) continue;
      // The title is the first span whose tooltip starts with its text (a remote room adds " · host").
      const title = Array.from(r.querySelectorAll('span[title]'), s => [s.textContent.trim(), s.title])
        .find(([text, tip]) => text && tip.startsWith(text))?.[0] || seen?.title || '';
      const state = r.querySelector('[data-group-status]')?.getAttribute('data-group-status');
      rows.set(id, { row: r, visible: r.getBoundingClientRect().width > 0, title, agent: '', status: WEB_STATUS[state] || '' });
    }
    return rows;
  }
  function groupRow(id) { return groupRows().get(id)?.row || null; }
  // The room on screen. While its page is still loading, the sidebar already marks it as selected.
  function openGroup() {
    const surface = groupSurface();
    const root = web ? document : surface?.shadowRoot; if (!root) return '';
    for (const page of root.querySelectorAll('[data-group-chat-page]')) {
      const id = page.getAttribute('data-group-chat-page');
      if (id && page.getBoundingClientRect().width > 0) return GROUP + id;
    }
    if (!web || root.querySelector('[data-group-chat-page]')) {
      for (const r of groupRoots()) {
        const row = r.querySelector('[data-group-room-id][aria-selected="true"]');
        if (row) return GROUP + row.getAttribute('data-group-room-id');
      }
    }
    return '';
  }
  // Tabs for rooms show a group glyph where threads show their agent's logo.
  // The harness logo for a subthread in the island's stack and its menu; a neutral agent glyph
  // when there is none (no harness, catalog not loaded yet, or agent icons switched off).
  // `kind` is what was drawn: a harness id, or '' for the glyph, so the stack knows when to redraw.
  function threadIcon(agent) {
    const logo = prefs.showAgentIcons && agent ? agentIcon(agent) : null;
    if (logo) return { el: logo, kind: agent };
    const span = document.createElement('span'); span.className = 'rt-agent rt-agent-generic'; span.setAttribute('aria-hidden', 'true');
    span.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true"><rect x="2.4" y="3.6" width="11.2" height="9" rx="3" stroke="currentColor" stroke-width="1.3"/><path d="M8 1.6v2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><circle cx="6" cy="8.1" r=".95" fill="currentColor"/><circle cx="10" cy="8.1" r=".95" fill="currentColor"/></svg>';
    return { el: span, kind: '' };
  }
  function groupIcon() {
    const span = document.createElement('span'); span.className = 'rt-agent rt-group';
    span.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true"><circle cx="5.5" cy="6" r="2.2" stroke="currentColor" stroke-width="1.3"/><circle cx="10.8" cy="6.6" r="1.9" stroke="currentColor" stroke-width="1.3"/><path d="M2.2 12.6c.4-2 1.7-3.1 3.3-3.1s2.9 1.1 3.3 3.1M9.4 12.6c.3-1.4 1.2-2.2 2.4-2.2 1.1 0 1.9.8 2.2 2.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
    return span;
  }
  // Project membership is read ONLY when groupByProject is on, using verified page selectors/APIs
  // (never SQLite or ~/.codex). Returns: { key, name } = in project, null = explicitly ungrouped,
  // undefined = no project info on this row/source (keep any previously learned project).
  const DESK_PROJ_LIST = 'data-app-action-sidebar-project-list-id';
  const DESK_PROJ_ROW = 'data-app-action-sidebar-project-row';
  const DESK_PROJ_ID = 'data-app-action-sidebar-project-id';
  const DESK_PROJ_LABEL = 'data-app-action-sidebar-project-label';
  function deskProjectLabels() {
    const map = new Map();
    for (const el of document.querySelectorAll(`[${DESK_PROJ_ROW}]`)) {
      const pid = (el.getAttribute(DESK_PROJ_ID) || '').trim();
      const label = (el.getAttribute(DESK_PROJ_LABEL) || '').trim().replace(/\s+/g, ' ').slice(0, 120);
      if (pid && label) { map.set(pid, label); projectNames.set(pid, label); }
    }
    return map;
  }
  // Walk React fibers upward from the thread row (stopping at/above the project list container) to
  // read the verified inner list component's archiveGroup: { kind: 'codex-project', id, label }.
  function deskArchiveGroupLabel(rowEl, listEl, pid) {
    try {
      const fk = Object.keys(rowEl).find(k => k.startsWith('__reactFiber$'));
      let f = fk ? rowEl[fk] : null;
      for (let i = 0; f && i < 40; i++, f = f.return) {
        const ag = f.memoizedProps?.archiveGroup;
        if (ag?.kind === 'codex-project' && ag.id === pid && typeof ag.label === 'string' && ag.label.trim()) {
          return ag.label.trim().replace(/\s+/g, ' ').slice(0, 120);
        }
        if (f.stateNode === listEl) break;
      }
    } catch {}
    return '';
  }
  function projectFromDeskRow(el, labelsMap) {
    const listEl = el?.closest?.(`[${DESK_PROJ_LIST}]`);
    if (!listEl) return undefined;
    const pid = (listEl.getAttribute(DESK_PROJ_LIST) || '').trim();
    if (!pid) return undefined;
    const name = labelsMap.get(pid) || projectNames.get(pid) || deskArchiveGroupLabel(el, listEl, pid);
    if (!name) return undefined;
    projectNames.set(pid, name);
    return { key: pid, name };
  }
  function webWorkspaceLabel(pRow) {
    if (!pRow) return '';
    for (const child of pRow.children) {
      if (child.hasAttribute?.('data-project-activity')) continue;
      if (child.querySelector?.('button, svg')) continue;
      const first = child.firstElementChild;
      const text = (first ? first.textContent : child.textContent || '').trim();
      if (text) return text.replace(/\s+/g, ' ').slice(0, 120);
    }
    return '';
  }
  function webWorkspaceLabels() {
    const names = new Map();
    for (const el of document.querySelectorAll('[data-cx-region="sidebar"] [data-workspace-drag-row]')) {
      const wid = (el.getAttribute('data-workspace-drag-row') || '').trim();
      if (!wid || isRemoteFallbackWorkspaceId(wid)) continue;
      const name = webWorkspaceLabel(el);
      if (name) { names.set(wid, name); projectNames.set(wid, name); }
    }
    for (const grp of document.querySelectorAll('[data-cx-region="sidebar"] [data-sidebar-group]')) {
      const wid = (grp.getAttribute('data-sidebar-group') || '').trim();
      if (!wid || names.has(wid) || isRemoteFallbackWorkspaceId(wid)) continue;
      const pRow = grp.querySelector(`[data-row-key="workspace:${wid.replace(/["\\]/g, '\\$&')}"]`);
      const name = webWorkspaceLabel(pRow);
      if (name) { names.set(wid, name); projectNames.set(wid, name); }
    }
    return names;
  }
  // CodexHost Web: only session:<id> rows inside a non-empty <div data-sidebar-group="<workspaceId>">
  // establish workspace membership from DOM (remote unmatched fallback containers yield null = flat).
  // Recent rows (recent:<id>), custom sections (Pinned/etc.), and flat-list rows are treated as
  // unknown (undefined) so folding or pagination never drops a group.
  function projectFromWebRow(el, rowKey, wsLabels) {
    if (!el || !rowKey?.startsWith('session:')) return undefined;
    const grp = el.closest?.('[data-sidebar-group]');
    if (!grp) return undefined;
    const wid = (grp.getAttribute('data-sidebar-group') || '').trim();
    if (!wid) return undefined;
    if (isRemoteFallbackWorkspaceId(wid)) return null;
    const name = wsLabels.get(wid) || projectNames.get(wid) || '';
    return { key: wid, name };
  }
  function applyProjectState(id, state) {
    if (!isThread(id) || state === undefined) return;
    if (state === null) { learnedProject.delete(id); return; }
    const prev = learnedProject.get(id);
    if (prev && prev.key === state.key && !state.name && prev.name) return;
    learnedProject.set(id, state);
  }
  function projectOf(id) {
    if (!isThread(id)) return null;
    const tab = tabById(id);
    const p = tab?.draft ? tab.draftProject : learnedProject.get(id);
    if (!p) return null;
    const name = projectNames.get(p.key) || p.name;
    return name ? { key: p.key, name } : null;
  }
  function hasAgentIcons() {
    return !!(ext || web) || Object.keys(icons).length > 0 || !!document.querySelector(`[${agentAttr}]`);
  }
  function savePrefs() {
    const value = JSON.stringify(prefs);
    if (value === savedPrefs) return true;
    if (!writeStore(prefsKey, value)) return false;
    savedPrefs = value;
    return true;
  }
  function saveCollapsedProjects(changedKey, collapsed) {
    if (changedKey !== undefined) {
      const prev = { ...collapsedProjects };
      const raw = readStore(projKey);
      const latest = raw !== null ? restoreCollapsedProjects(raw) : { ...collapsedProjects };
      if (collapsed) latest[changedKey] = true; else delete latest[changedKey];
      const value = JSON.stringify(latest);
      if (!writeStore(projKey, value)) { collapsedProjects = prev; return false; }
      collapsedProjects = latest;
      savedProjects = value;
      return true;
    }
    const value = JSON.stringify(collapsedProjects);
    if (value === savedProjects) return true;
    if (!writeStore(projKey, value)) return false;
    savedProjects = value;
    return true;
  }
  // Merges only this project's color into the latest stored map, so other windows' choices stay.
  function saveProjectColors(changedKey, color) {
    const raw = readStore(projColorKey);
    const latest = raw !== null ? restoreProjectColors(raw) : { ...projectColors };
    if (color && PROJECT_COLOR_SET.has(color)) latest[changedKey] = color;
    else delete latest[changedKey];
    if (!writeStore(projColorKey, JSON.stringify(latest))) return false;
    projectColors = latest;
    return true;
  }
  // Folding or unfolding a project animates both ways and can be turned around halfway: the
  // neighbours slide from where they are painted (FLIP), the group's band is clipped toward or
  // away from its header, and a folding group leaves a ghost of its tabs that fades into the header.
  function toggleProject(pKey) {
    const p = projNodes.get(pKey), collapsing = !collapsedProjects[pKey];
    const animate = !!p && motionOk() && typeof p.wrap.animate === 'function' && !drag?.moved;
    let before = null, w0 = 0, ghost = null, start = 0;
    if (animate) {
      // How far the group looks expanded right now (0 folded, 1 open), so a turn-around starts there.
      const prev = projMotion.get(pKey);
      let open = collapsing ? 1 : 0;
      if (prev) {
        const v = easeOut((prev.anim.currentTime || 0) / GROUP_MS);
        open = prev.kind === 'in' ? v : 1 - v;
        dropProjMotion(pKey);
      }
      start = easeOutInv(collapsing ? 1 - open : open) * GROUP_MS;
      before = new Map(Array.from(list.children).filter(el => !el.classList.contains('rt-proj-ghost'))
        .map(el => [el, el.getBoundingClientRect().left]));
      for (const el of before.keys()) { const sl = settling.get(el); if (sl) { settling.delete(el); sl.animation.cancel(); } }
      w0 = p.wrap.getBoundingClientRect().width;
      if (collapsing) ghost = p.wrap.cloneNode(true);
    }
    if (!saveCollapsedProjects(pKey, collapsing)) return;
    render(); layout();
    if (animate) projectMotion(pKey, collapsing, before, w0, ghost, start);
  }
  const GROUP_MS = 240, ISLAND_IN_MS = 200, ISLAND_OUT_MS = 160, EASE_OUT = 'cubic-bezier(.22,1,.36,1)';
  const projMotion = new Map();
  function motionOk() { return !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches; }
  // A clone that only shows: no ids, no tab ids, unreachable and unclickable.
  function inertClone(el, cls) {
    const c = el.cloneNode(true);
    for (const x of [c, ...c.querySelectorAll('[id],[data-id],[data-project],[tabindex]')]) {
      x.removeAttribute('id'); x.removeAttribute('data-id'); x.removeAttribute('data-project'); x.removeAttribute('tabindex');
    }
    c.classList.add(cls); c.hidden = false; c.setAttribute('aria-hidden', 'true'); c.inert = true;
    return c;
  }
  function dropProjMotion(pKey) {
    const m = projMotion.get(pKey); if (!m) return;
    projMotion.delete(pKey);
    m.anim.cancel(); m.ghost?.remove();
    for (const a of m.fades || []) a.cancel();
  }
  function projectMotion(pKey, collapsing, before, w0, ghostSrc, start) {
    const p = projNodes.get(pKey);
    if (!p?.wrap.isConnected) return;
    const w1 = p.wrap.getBoundingClientRect().width, d = Math.max(0, Math.round(Math.abs(w0 - w1)));
    const rtl = getComputedStyle(list).direction === 'rtl';
    const clip = px => rtl ? `inset(0 0 0 ${px}px round 9px)` : `inset(0 ${px}px 0 0 round 9px)`;
    for (const [el, left] of before) if (el !== p.wrap && el.isConnected) settle(el, left - el.getBoundingClientRect().left);
    let rec;
    if (collapsing) {
      const ghost = inertClone(ghostSrc, 'rt-proj-ghost');
      ghost.classList.remove('rt-proj-entering', 'rt-proj-collapsed');
      ghost.style.left = `${p.wrap.offsetLeft}px`; ghost.style.top = `${p.wrap.offsetTop}px`; ghost.style.width = `${w0}px`;
      list.append(ghost);
      // Eased out like the neighbours' slide, so the band's edge keeps pace with them.
      const anim = ghost.animate([{ clipPath: clip(0), opacity: 1 }, { clipPath: clip(d), opacity: 0 }],
        { duration: GROUP_MS, easing: EASE_OUT, fill: 'both' });
      anim.currentTime = start;
      // The folded header fades in under the ghost, so the two labels never show at once.
      const show = p.wrap.animate([{ opacity: 0 }, { opacity: 1 }], { duration: GROUP_MS, easing: EASE_OUT });
      show.currentTime = start;
      rec = { kind: 'out', anim, ghost, fades: [show] };
      anim.onfinish = () => { if (projMotion.get(pKey) === rec) { projMotion.delete(pKey); ghost.remove(); } };
    } else {
      const anim = p.wrap.animate([{ clipPath: clip(d) }, { clipPath: clip(0) }], { duration: GROUP_MS, easing: EASE_OUT });
      anim.currentTime = start;
      rec = { kind: 'in', anim, fades: [] };
      // Turned around halfway: the tabs carry on from their faded state instead of restarting.
      if (start > 0) {
        clearTimeout(p.enterTimer); p.enterTimer = 0; p.wrap.classList.remove('rt-proj-entering');
        for (const it of p.wrap.querySelectorAll('.rt-item')) {
          const f = it.animate([{ opacity: 0 }, { opacity: 1 }], { duration: GROUP_MS, easing: EASE_OUT });
          f.currentTime = start; rec.fades.push(f);
        }
      }
      anim.onfinish = () => { if (projMotion.get(pKey) === rec) projMotion.delete(pKey); };
    }
    projMotion.set(pKey, rec);
  }
  // The island leaves as it came, toward its parent tab, eased out and a little faster. While it fades out
  // an inert copy stands in its place; opening again halfway turns that motion around.
  let islandIn = null, islandOut = null;
  function islandEnter() {
    let start = 0;
    if (islandOut) {
      start = easeOutInv(1 - easeOut((islandOut.anim.currentTime || 0) / ISLAND_OUT_MS)) * ISLAND_IN_MS;
      dropIslandOut();
    }
    islandIn?.cancel(); islandIn = null;
    if (!motionOk() || typeof subBar.animate !== 'function') return;
    const a = subBar.animate(ISLAND_KEYS, { duration: ISLAND_IN_MS, easing: EASE_OUT });
    a.currentTime = start; islandIn = a;
    a.onfinish = () => { if (islandIn === a) islandIn = null; };
  }
  function islandLeave(copy) {
    let start = 0;
    if (islandIn) {
      start = easeOutInv(1 - easeOut((islandIn.currentTime || 0) / ISLAND_IN_MS)) * ISLAND_OUT_MS;
      islandIn.cancel(); islandIn = null;
    }
    dropIslandOut();
    if (!copy) return;
    const ghost = inertClone(copy, 'rt-sub-leaving');
    subBar.after(ghost);
    bar.dataset.island = 'leaving';
    const anim = ghost.animate([ISLAND_KEYS[1], ISLAND_KEYS[0]], { duration: ISLAND_OUT_MS, easing: EASE_OUT, fill: 'both' });
    anim.currentTime = start;
    const rec = islandOut = { anim, ghost };
    anim.onfinish = () => { if (islandOut === rec) dropIslandOut(); };
  }
  function dropIslandOut() {
    const o = islandOut; if (!o) return;
    islandOut = null;
    o.anim.cancel(); o.ghost.remove();
    if (subBar.hidden && bar.dataset.island === 'leaving') delete bar.dataset.island;
  }
  const ISLAND_KEYS = [{ opacity: 0, transform: 'translateY(-6px) scale(.96)' }, { opacity: 1, transform: 'none' }];
  // A draft (CodexHost Web's new chat before its first message) has a tab but is never saved.
  function persist() {
    const tabValue = JSON.stringify(tabs.filter(t => !t.draft).map(stored));
    if (tabValue !== saved && writeStore(key, tabValue)) saved = tabValue;
    // Expand states and custom Row 2 order are kept for main threads that still have a tab.
    const roots = new Set(tabs.map(t => rootOf(t.id, lineage)));
    for (const r of Object.keys(expanded)) if (!roots.has(r)) delete expanded[r];
    for (const r of Object.keys(subOrder)) if (!roots.has(r)) delete subOrder[r];
    const grpValue = JSON.stringify(expanded);
    if (grpValue !== savedGroups && writeStore(groupKey, grpValue)) savedGroups = grpValue;
    const subValue = JSON.stringify(subOrder);
    if (subValue !== savedSubOrder && writeStore(subOrderKey, subValue)) savedSubOrder = subValue;
    if (prefs.groupByProject) {
      const projKeys = Object.keys(collapsedProjects);
      if (projKeys.length > 100) {
        const live = new Set(tabs.map(t => projectOf(t.id)?.key).filter(Boolean));
        const prev = { ...collapsedProjects };
        let pruned = false;
        for (const k of projKeys) if (!live.has(k)) { delete collapsedProjects[k]; pruned = true; }
        if (pruned && !saveCollapsedProjects()) collapsedProjects = prev;
      }
    }
  }
  // After the tab list or the lineage changed: every tab records its parent, a subthread tab gets
  // its main thread's tab (`make`), groups sit together, and the oldest tabs go over the limit.
  function regroup(make) {
    for (const t of tabs) { const p = t.draft ? '' : kin.get(t.id); if (p) t.parent = p; else delete t.parent; }
    tabs = arrange(addHeads(tabs, lineage, r => blocked(r) || !isThread(r) ? null : make(r)), lineage);
    if (tabs.length > MAX_TABS) tabs = trimTabs(tabs, lineage, active, MAX_TABS);
  }
  // Show or hide a group's subthread tabs below the main row. A group that is not on screen opens its main thread too.
  function toggleGroup(id) {
    const root = rootOf(id, lineage), act = toggleAction(viewTabs, lineage, active || appActive, r => expanded[r] === true, id);
    expanded[root] = act.expand;
    persist();
    if (act.go) go(act.go);
    render(); layout();
    if (expanded[root]) {
      reveal(nodes.get(id)?.item);
      const firstSub = entries.find(e => !e.head && e.root === root);
      reveal(nodes.get(active === root ? firstSub?.id : active)?.item || nodes.get(firstSub?.id)?.item);
    }
  }
  const icon = {
    close: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    plus: '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 2.5v9M2.5 7h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    chevron: '<svg class="rt-chev" width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M1.5 3 4 5.5 6.5 3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    duck: '<svg width="15" height="15" viewBox="90 90 840 840" fill="none" stroke="currentColor" stroke-width="70" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M588 205C580 175 562 152 538 136M598 205C600 175 612 152 632 136"/><path d="M160 525C200 530 220 560 258 578C330 575 410 560 425 505C435 460 405 420 410 340C420 250 495 205 595 205C690 205 760 275 768 380L752 470C745 500 735 525 745 555C790 650 790 760 640 815C520 855 330 850 230 805C130 760 120 660 192 607C165 590 140 560 150 535Z"/><path d="M764 380C812 385 860 402 885 430C852 458 805 470 756 465"/><circle cx="662" cy="348" r="44" fill="currentColor" stroke="none"/></svg>',
    github: '<svg class="rt-author-logo" width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>',
    threads: '<svg class="rt-author-logo" width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.186 24h-.007c-3.581-.024-6.334-1.205-8.184-3.509C2.35 18.44 1.5 15.586 1.472 12.01v-.017c.03-3.579.879-6.43 2.525-8.482C5.845 1.205 8.6.024 12.18 0h.014c2.746.02 5.043.725 6.826 2.098 1.677 1.29 2.858 3.13 3.509 5.467l-2.04.569c-1.104-3.96-3.898-5.984-8.304-6.015-2.91.022-5.11.936-6.54 2.717C4.307 6.504 3.616 8.914 3.589 12c.027 3.086.718 5.496 2.057 7.164 1.43 1.783 3.631 2.698 6.54 2.717 2.623-.02 4.358-.631 5.8-2.045 1.647-1.613 1.618-3.593 1.09-4.798-.31-.71-.873-1.3-1.634-1.75-.192 1.352-.622 2.446-1.284 3.272-.886 1.102-2.14 1.704-3.73 1.79-1.202.065-2.361-.218-3.259-.801-1.063-.689-1.685-1.74-1.752-2.964-.065-1.19.408-2.285 1.33-3.082.88-.76 2.119-1.207 3.583-1.291a13.853 13.853 0 0 1 3.02.142c-.126-.742-.375-1.332-.75-1.757-.513-.586-1.308-.883-2.359-.89h-.029c-.844 0-1.992.232-2.721 1.32L7.734 7.847c.98-1.454 2.568-2.256 4.478-2.256h.044c3.194.02 5.097 1.975 5.287 5.388.108.046.216.094.321.142 1.49.7 2.58 1.761 3.154 3.07.797 1.82.871 4.79-1.548 7.158-1.85 1.81-4.094 2.628-7.277 2.65Zm1.003-11.69c-.242 0-.487.007-.739.021-1.836.103-2.98.946-2.916 2.143.067 1.256 1.452 1.839 2.784 1.767 1.224-.065 2.818-.543 3.086-3.71a10.5 10.5 0 0 0-2.215-.221z"/></svg>',
  };
  const style = css ? Object.assign(document.createElement('style'), { textContent: css }) : null;
  const bar = document.createElement('nav');
  bar.id = 'ruoyu-chat-tabs';
  const mainRow = document.createElement('div'); mainRow.className = 'rt-row rt-main';
  const list = document.createElement('div'); list.className = 'rt-list'; list.setAttribute('role', 'tablist');
  const actionsBox = document.createElement('div'); actionsBox.className = 'rt-actions';
  const settingsBtn = document.createElement('button'); settingsBtn.className = 'rt-settings'; settingsBtn.type = 'button'; settingsBtn.innerHTML = icon.duck;
  settingsBtn.setAttribute('aria-haspopup', 'dialog'); settingsBtn.setAttribute('aria-expanded', 'false'); settingsBtn.setAttribute('aria-controls', 'ruoyu-chat-tabs-prefs');
  const add = document.createElement('button'); add.className = 'rt-add'; add.type = 'button'; add.innerHTML = icon.plus;
  add.addEventListener('click', () => newChat(), opts);
  actionsBox.append(settingsBtn, add);
  mainRow.append(list, actionsBox);
  // Row 2 floats under its parent tab as an island: a stack standing in for the subthreads not
  // opened yet (pressing it lists them), then the opened subthread tabs.
  const subBar = document.createElement('div'); subBar.id = 'ruoyu-chat-tabs-sub'; subBar.className = 'rt-row rt-sub'; subBar.hidden = true;
  const stashBtn = document.createElement('button'); stashBtn.className = 'rt-stash'; stashBtn.type = 'button'; stashBtn.hidden = true; stashBtn.tabIndex = -1;
  stashBtn.setAttribute('aria-haspopup', 'menu'); stashBtn.setAttribute('aria-expanded', 'false'); stashBtn.setAttribute('aria-controls', 'ruoyu-chat-tabs-menu');
  const subSep = document.createElement('span'); subSep.className = 'rt-sub-sep'; subSep.hidden = true; subSep.setAttribute('aria-hidden', 'true');
  const subList = document.createElement('div'); subList.className = 'rt-list rt-sub-list'; subList.setAttribute('role', 'tablist');
  subBar.append(stashBtn, subSep, subList);
  bar.append(mainRow, subBar);
  const menu = document.createElement('div'); menu.id = 'ruoyu-chat-tabs-menu'; menu.hidden = true;
  // role="menu" only while it is open: CodexHost treats any [role="menu"] in the page as an open
  // menu and blocks its keyboard shortcuts and menu bar commands, even when the element is hidden.
  // Settings popover: owned by the tab bar, role="dialog" only while open.
  const prefsEl = document.createElement('div'); prefsEl.id = 'ruoyu-chat-tabs-prefs'; prefsEl.hidden = true;
  const prefsHead = document.createElement('div'); prefsHead.className = 'rt-prefs-head';
  const prefsHeadIcon = document.createElement('span'); prefsHeadIcon.className = 'rt-prefs-icon'; prefsHeadIcon.innerHTML = icon.duck;
  const prefsTitle = document.createElement('span'); prefsTitle.className = 'rt-prefs-title'; prefsTitle.id = 'ruoyu-chat-tabs-prefs-title';
  prefsHead.append(prefsHeadIcon, prefsTitle);
  const prefControls = {}, prefLabels = {}, prefRows = {};
  function makeSwitchRow(prefName) {
    const line = document.createElement('label'); line.className = 'rt-prefs-row';
    const id = 'rt-pref-' + prefName;
    line.setAttribute('for', id);
    const txt = document.createElement('span'); txt.className = 'rt-prefs-label';
    const input = document.createElement('input'); input.id = id; input.type = 'checkbox'; input.className = 'rt-switch';
    input.setAttribute('role', 'switch');
    input.addEventListener('change', () => {
      const prev = { ...prefs };
      prefs[prefName] = input.checked;
      if (!savePrefs()) { prefs = prev; fillPrefs(); return; }
      if (prefName === 'groupByProject') {
        if (prefs.groupByProject) refresh();
        else { render(); layout(); }
      }
      else if (prefName === 'showAgentIcons' || prefName === 'shortcuts') render();
    }, opts);
    line.append(txt, input);
    prefControls[prefName] = input; prefLabels[prefName] = txt; prefRows[prefName] = line;
    return line;
  }
  const prefsGroup1 = document.createElement('div'); prefsGroup1.className = 'rt-prefs-group';
  prefsGroup1.append(makeSwitchRow('groupByProject'), makeSwitchRow('showAgentIcons'));
  const prefsGroup2 = document.createElement('div'); prefsGroup2.className = 'rt-prefs-group';
  prefsGroup2.append(makeSwitchRow('shortcuts'), makeSwitchRow('dragToPopout'));
  const prefsGroup3 = document.createElement('div'); prefsGroup3.className = 'rt-prefs-group';
  const langLine = document.createElement('label'); langLine.className = 'rt-prefs-row'; langLine.setAttribute('for', 'rt-pref-language');
  const langTxt = document.createElement('span'); langTxt.className = 'rt-prefs-label';
  const selectWrap = document.createElement('span'); selectWrap.className = 'rt-select-wrap';
  const langSelect = document.createElement('select'); langSelect.id = 'rt-pref-language'; langSelect.className = 'rt-select';
  const autoOpt = document.createElement('option'); autoOpt.value = 'auto';
  langSelect.append(autoOpt);
  for (const code of Object.keys(STRINGS)) {
    const opt = document.createElement('option'); opt.value = code; opt.textContent = LANG_NAMES[code] || code;
    langSelect.append(opt);
  }
  langSelect.addEventListener('change', () => {
    const prev = { ...prefs };
    const val = langSelect.value;
    prefs.language = val === 'auto' || Object.hasOwn(STRINGS, val) ? val : 'auto';
    if (!savePrefs()) { prefs = prev; fillPrefs(); return; }
    if (localize()) { labels(); fillPrefs(); hideMenu(); render(); if (web) fillGone(); }
  }, opts);
  selectWrap.append(langSelect);
  selectWrap.insertAdjacentHTML('beforeend', icon.chevron);
  langLine.append(langTxt, selectWrap);
  prefControls.language = langSelect; prefLabels.language = langTxt;
  prefsGroup3.append(langLine);
  // The author's links, at the foot of the panel. They are plain target=_blank links: the Codex desktop app,
  // CodexHost's shell and its popped-out windows each hand those to a browser on their own.
  // The names stay as written in every language; `lang` keeps the Chinese one in Traditional glyphs.
  const authorBox = document.createElement('div'); authorBox.className = 'rt-author'; authorBox.setAttribute('role', 'group');
  const authorLinks = [
    { site: 'GitHub', logo: icon.github, name: 'yuanruoyu515', href: 'https://github.com/yuanruoyu515' },
    { site: 'Threads', logo: icon.threads, name: '路過的鹹酥雞', lang: 'zh-Hant', href: 'https://www.threads.com/@emotionalsupportoaster' },
  ].map(({ site, logo, name, lang, href }) => {
    const el = document.createElement('a'); el.className = 'rt-author-link'; el.innerHTML = logo;
    el.setAttribute('href', href); el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer');
    el.setAttribute('draggable', 'false');
    const txt = document.createElement('span'); txt.className = 'rt-author-name'; txt.textContent = name;
    if (lang) txt.setAttribute('lang', lang);
    el.append(txt); authorBox.append(el);
    return { el, site, name };
  });
  prefsEl.append(prefsHead, prefsGroup1, prefsGroup2, prefsGroup3, authorBox);
  const prefItems = () => [...prefsEl.querySelectorAll('input:not(:disabled), select:not(:disabled), button:not(:disabled), a[href]')].filter(el => !el.closest('[hidden]'));
  function fillPrefs() {
    prefsTitle.textContent = 'TabPond';
    for (const k of ['groupByProject', 'showAgentIcons', 'shortcuts', 'dragToPopout']) {
      prefLabels[k].textContent = str[k];
      prefControls[k].checked = !!prefs[k];
    }
    prefRows.showAgentIcons.hidden = !hasAgentIcons();
    prefRows.dragToPopout.hidden = !popoutKind();
    prefLabels.language.textContent = str.language;
    autoOpt.textContent = str.followApp;
    langSelect.value = prefs.language;
    authorBox.setAttribute('aria-label', str.author);
    for (const { el, site, name } of authorLinks) el.setAttribute('aria-label', fmt(str.authorLink, { t: name, s: site }));
  }
  function placePrefs() {
    if (prefsEl.hidden) return;
    const br = settingsBtn.getBoundingClientRect(), pr = prefsEl.getBoundingClientRect();
    const w = pr.width || 288, h = pr.height || 240, gap = 6;
    const left = Math.max(8, Math.min(br.right - w, innerWidth - w - 8));
    const below = br.bottom + gap + h <= innerHeight - 8 || br.top - gap - h < 8;
    const top = below ? Math.min(br.bottom + gap, Math.max(8, innerHeight - h - 8)) : Math.max(8, br.top - gap - h);
    prefsEl.style.left = `${Math.round(left)}px`;
    prefsEl.style.top = `${Math.round(top)}px`;
    const originX = Math.max(12, Math.min(w - 12, Math.round(br.left + br.width / 2 - left)));
    prefsEl.style.transformOrigin = `${originX}px ${below ? 'top' : 'bottom'}`;
  }
  function showPrefs() {
    hideMenu();
    fillPrefs();
    prefsEl.setAttribute('role', 'dialog');
    prefsEl.setAttribute('aria-labelledby', prefsTitle.id);
    prefsEl.classList.remove('rt-prefs-open');
    prefsEl.hidden = false;
    settingsBtn.setAttribute('aria-expanded', 'true');
    placePrefs();
    requestAnimationFrame(() => { if (!disposed && !prefsEl.hidden) prefsEl.classList.add('rt-prefs-open'); });
    prefItems()[0]?.focus({ preventScroll: true });
  }
  function hidePrefs(refocus = false) {
    if (prefsEl.hidden) return;
    prefsEl.classList.remove('rt-prefs-open');
    prefsEl.hidden = true;
    prefsEl.removeAttribute('role');
    prefsEl.removeAttribute('aria-labelledby');
    settingsBtn.setAttribute('aria-expanded', 'false');
    if (refocus && settingsBtn.isConnected) settingsBtn.focus({ preventScroll: true });
  }
  settingsBtn.addEventListener('click', () => {
    if (prefsEl.hidden) showPrefs(); else hidePrefs(true);
  }, opts);
  prefsEl.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hidePrefs(true); return; }
    if (e.key === 'Tab') {
      // Every step is ours, not only the wrap: WebKit's own Tab order skips links.
      const items = prefItems();
      if (!items.length) return;
      const idx = items.indexOf(document.activeElement), last = items.length - 1;
      e.preventDefault();
      items[e.shiftKey ? (idx <= 0 ? last : idx - 1) : (idx >= last ? 0 : idx + 1)].focus();
    }
  }, opts);
  // Non-modal popover: if the host moves focus to another element outside the panel, close it so it
  // does not linger open or intercept Escape. Native <select> popups fire focusout with relatedTarget=null.
  prefsEl.addEventListener('focusout', e => {
    if (prefsEl.hidden || !e.relatedTarget) return;
    if (!prefsEl.contains(e.relatedTarget) && !settingsBtn.contains(e.relatedTarget)) hidePrefs(false);
  }, opts);
  const FOCUSABLE_OUTSIDE = 'button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"]), [contenteditable]:not([contenteditable="false"])';
  document.addEventListener('pointerdown', e => {
    if (prefsEl.hidden || prefsEl.contains(e.target) || settingsBtn.contains(e.target)) return;
    const wasInside = prefsEl.contains(document.activeElement);
    const focusable = !!e.target?.closest?.(FOCUSABLE_OUTSIDE);
    hidePrefs(wasInside && !focusable);
  }, { capture: true, signal: abort.signal });
  document.addEventListener('keydown', e => {
    if (!prefsEl.hidden && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); hidePrefs(true); }
  }, { capture: true, signal: abort.signal });
  window.addEventListener('resize', () => { if (!prefsEl.hidden) placePrefs(); }, opts);
  window.addEventListener('storage', e => {
    if (e.key === null) { saved = savedGroups = savedSubOrder = savedPrefs = savedProjects = ''; }
    if (e.key === null || e.key === projKey) {
      savedProjects = typeof e.newValue === 'string' ? e.newValue : '';
      collapsedProjects = restoreCollapsedProjects(e.newValue);
      if (e.key === projKey) { render(); layout(); return; }
    }
    if (e.key === null || e.key === projColorKey) {
      projectColors = restoreProjectColors(e.newValue);
      if (e.key === projColorKey) { render(); layout(); return; }
    }
    if (e.key !== null && e.key !== prefsKey) return;
    // Sync write cache with the external write so toggling back in this window writes through.
    savedPrefs = typeof e.newValue === 'string' ? e.newValue : '';
    const wasGrouped = prefs.groupByProject;
    prefs = parsePrefs(e.newValue);
    if (localize()) { labels(); hideMenu(); if (web) fillGone(); }
    if (!prefsEl.hidden) fillPrefs();
    if (prefs.groupByProject && !wasGrouped) refresh();
    else { render(); layout(); }
  }, opts);
  // Shown under the pointer while a tab is dragged out of the bar to open it in its own window.
  const ghost = document.createElement('div'); ghost.id = 'ruoyu-chat-tabs-ghost'; ghost.hidden = true;
  // Brief status pill for pop-out errors (e.g. browser popup blocker or window limit).
  const noticeEl = document.createElement('div'); noticeEl.id = 'ruoyu-chat-tabs-notice';
  noticeEl.setAttribute('role', 'status'); noticeEl.setAttribute('aria-live', 'polite'); noticeEl.hidden = true;
  let noticeTimer = 0;
  function hideNotice() {
    clearTimeout(noticeTimer); noticeTimer = 0;
    noticeEl.classList.remove('rt-notice-open');
    noticeEl.hidden = true;
  }
  function showNotice(text) {
    if (disposed || !text) return;
    clearTimeout(noticeTimer);
    noticeEl.textContent = text;
    noticeEl.classList.remove('rt-notice-open');
    noticeEl.hidden = false;
    const br = bar.getBoundingClientRect();
    noticeEl.style.top = `${Math.round(Math.max(8, (br.bottom || 40) + 8))}px`;
    requestAnimationFrame(() => { if (!disposed && !noticeEl.hidden) noticeEl.classList.add('rt-notice-open'); });
    noticeTimer = setTimeout(hideNotice, 4500);
  }
  noticeEl.addEventListener('click', hideNotice, opts);
  if (style) document.head.append(style);
  // CodexHost Web mounts the bar into the conversation column (see webLayout); menus go in a body container.
  let slot = null, overlay = null;
  if (web) { overlay = web.dom.mount(document.body); overlay?.container.append(menu, ghost, prefsEl, noticeEl); }
  else { dom.mount(bar, document.body); dom.mount(menu, document.body); dom.mount(ghost, document.body); dom.mount(prefsEl, document.body); dom.mount(noticeEl, document.body); }
  function webNewChatButton() {
    return document.querySelector('[data-cx-region="topbar"] [data-phone-new-session]')
      || document.querySelector('[data-phone-new-session]');
  }
  // CodexHost binds the same session.new shortcut to the header and each workspace's
  // create button. The workspace button passes its own workspaceId to startSession.
  function projectChatButton(pKey) {
    if (!web || !prefs.groupByProject || !pKey || isRemoteFallbackWorkspaceId(pKey)) return null;
    const shortcut = webNewChatButton()?.getAttribute('aria-keyshortcuts');
    if (!shortcut?.trim()) return null;
    const rows = [...document.querySelectorAll('[data-cx-region="sidebar"] [data-workspace-drag-row]')]
      .filter(row => row.getAttribute('data-workspace-drag-row') === pKey);
    const row = rows[0];
    if (rows.length !== 1 || row.getAttribute('data-row-key') !== 'workspace:' + pKey
      || row.closest('[data-sidebar-group]')?.getAttribute('data-sidebar-group') !== pKey) return null;
    const buttons = row.querySelectorAll('button[aria-keyshortcuts]:not([aria-haspopup])');
    const button = buttons[0];
    if (buttons.length !== 1 || button.closest('[data-row-key]') !== row || button.getAttribute('aria-keyshortcuts') !== shortcut
      || button.matches(':disabled, [aria-disabled="true"]') || button.closest('[hidden], [inert]')) return null;
    return button;
  }
  function newChat() {
    if (!web) {
      pending = null; active = ''; appActive = ''; render();
      navigate('/');
      setTimeout(() => { if (!disposed) schedule(); }, 120);
      return;
    }
    // The Web UI's own "new chat" button; it sits in the conversation header at every width.
    const button = webNewChatButton();
    if (button) button.click();
    else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', code: 'KeyN', metaKey: isMac, ctrlKey: !isMac, altKey: true, bubbles: true }));
  }
  function openThread(id) {
    if (!web) return navigate('/local/' + id);
    web.navigate?.openThread(id).catch(() => {});
  }
  // Popping a tab out into its own window: from the tab menu, or by dragging the tab off the bar.
  // - Codex desktop app: its own open-in-new-window bridge message.
  // - Electron CodexHost desktop shell (macOS/Windows/Linux): native window.__codexhostWindows.openSession.
  // - Browser Web UI: window.open popup.
  function popoutKind() {
    return resolvePopoutKind({
      isWeb: !!web,
      hasElectronBridge: !!window.electronBridge?.sendMessageFromView,
      hasNativeOpenSession: typeof window.__codexhostWindows?.openSession === 'function',
      isDesktopShell: window.__CODEXHOST_DESKTOP_SHELL__ === true,
    });
  }
  const errMsg = e => typeof e?.message === 'string' ? e.message.trim() : '';
  // Promoted tabs in a window of their own: moved back, they return to Row 1.
  const promotedOut = new Set();
  // The app's own "open in new window" message; it takes the same thread paths as navigation.
  async function appPopout(tab) {
    try {
      window.electronBridge.sendMessageFromView({ type: 'open-in-new-window', path: '/local/' + tab.id });
      return { ok: true };
    } catch (e) {
      return { ok: false, message: errMsg(e) };
    }
  }
  async function nativeShellPopout(tab) {
    try {
      await window.__codexhostWindows.openSession(sessionRoute(tab.id), tab.title || str.untitled);
      return { ok: true };
    } catch (e) {
      return { ok: false, message: errMsg(e) };
    }
  }
  async function browserPopout(tab, f) {
    try {
      const win = window.open(popupHref(tab.id, location.href), 'cx-tab-' + tab.id.replace(/\W/g, '_'),
        `popup,width=${f.w},height=${f.h},left=${f.x},top=${f.y}`);
      if (!win || win.closed) return { ok: false, reason: 'blocked' };
      try { win.focus(); } catch {}
      try { win.opener = null; } catch {}
      return { ok: true };
    } catch {
      return { ok: false, reason: 'blocked' };
    }
  }
  const popping = new Set();
  // `at`: the screen point where a dragged tab was dropped. The window opens under it (where supported).
  function popout(id, at) {
    const kind = popoutKind();
    const tab = tabById(id); if (!tab || !kind || !canPop(tab) || popping.has(id)) return;
    const w = Math.round(Math.min(Math.max(innerWidth * 0.7, 640), 1000));
    const h = Math.round(Math.min(Math.max(innerHeight * 0.85, 480), 900));
    const rawX = at ? at.x - Math.min(160, w / 4) : window.screenX + 48;
    const rawY = at ? at.y - 14 : window.screenY + 48;
    const frame = clampPopoutFrame({ x: rawX, y: rawY, w, h }, window.screen && {
      left: window.screen.availLeft, top: window.screen.availTop,
      width: window.screen.availWidth, height: window.screen.availHeight,
    });
    const run = kind === 'app' ? appPopout : kind === 'native' ? nativeShellPopout : browserPopout;
    popping.add(id);
    // The thread moves to the new window, as a browser tab dragged out of its window does.
    run(tab, frame).then(res => {
      popping.delete(id);
      if (disposed) return;
      if (res?.ok) {
        if (tabById(id)?.promoted) promotedOut.add(id); else promotedOut.delete(id);
        close(id);
      }
      else showNotice(res?.reason === 'blocked' ? str.popoutBlocked : res?.message ? `${str.popoutFailed} ${res.message}` : str.popoutFailed);
    }, () => {
      popping.delete(id);
      if (!disposed) showNotice(str.popoutFailed);
    });
  }
  // A new chat has no thread yet; in the Codex app, neither has one started in this session
  // until it gets its real id.
  // A group chat has no window of its own.
  function canPop(tab) { return !tab.draft && !isGroup(tab.id) && !(!web && tab.id.startsWith(CLIENT)); }
  function labels() {
    bar.setAttribute('aria-label', str.bar);
    add.title = str.add; add.setAttribute('aria-label', str.add);
    settingsBtn.title = str.settings; settingsBtn.setAttribute('aria-label', str.settings);
  }
  labels();
  // Follow a language change in the app's settings without a reload.
  const langWatch = new MutationObserver(() => { if (localize()) { labels(); if (!prefsEl.hidden) fillPrefs(); hideMenu(); render(); if (web) fillGone(); } });
  langWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  let spaced, background = '', observed = null;
  // Follows the main surface when the sidebar is dragged or toggled, without waiting for the next poll.
  const resized = new ResizeObserver(() => {
    if (web) { alignSub(); if (goneId) placeGone(); if (!prefsEl.hidden) placePrefs(); } else layout();
  });
  // Light or dark comes from the app itself, never from the bar: the bar's own colors resolve
  // through light-dark() under the color-scheme this sets, so reading them back would lock the
  // first theme in. Explicit theme marks win; else the lightness of the app's own background or
  // text; else the system setting.
  let tone = '';
  const darkQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
  function hostTone() {
    const html = document.documentElement, body = document.body;
    const dsDark = body?.getAttribute('data-ds-dark-theme');
    if (dsDark != null && dsDark !== 'false') return 'dark';
    for (const el of [html, body]) {
      if (!el) continue;
      const theme = el.getAttribute('data-theme');
      if (theme === 'dark' || theme === 'light') return theme;
      if (el.classList.contains('dark')) return 'dark';
      if (el.classList.contains('light')) return 'light';
    }
    if (dsDark === 'false') return 'light';
    const scheme = html && String(getComputedStyle(html).colorScheme || '').trim();
    if (scheme === 'dark' || scheme === 'light') return scheme;
    const main = web ? null : document.querySelector('[data-app-shell-main-surface]');
    for (const el of [main, body, html]) {
      if (!el) continue;
      const lum = colorLuminance(getComputedStyle(el).backgroundColor);
      if (lum != null) return lum < 0.5 ? 'dark' : 'light';
    }
    for (const el of [body, html]) {
      if (!el) continue;
      const lum = colorLuminance(getComputedStyle(el).color);
      if (lum != null) return lum > 0.5 ? 'dark' : 'light';
    }
    return darkQuery?.matches ? 'dark' : 'light';
  }
  function syncTone() {
    if (disposed) return;
    const next = hostTone();
    if (next === tone) return;
    tone = next;
    for (const el of [bar, menu, prefsEl, ghost, noticeEl]) el.dataset.tone = tone;
  }
  const toneWatch = new MutationObserver(syncTone);
  for (const el of [document.documentElement, document.body]) {
    if (el) toneWatch.observe(el, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-ds-dark-theme'] });
  }
  darkQuery?.addEventListener?.('change', syncTone, opts);
  function layout() {
    if (disposed) return;
    syncTone();
    if (web) return webLayout();
    const main = Array.from(document.querySelectorAll('[data-app-shell-main-surface], main')).find(visible);
    const titlebar = Array.from(document.querySelectorAll('[data-app-shell-main-titlebar], header')).find(visible);
    const body = main?.querySelector('[data-app-shell-main-content-layout]');
    // An open group chat covers the main pane; the bar then sits on top of it and pushes it down.
    const surface = groupSurface();
    const target = surface || body || main, rect = target?.getBoundingClientRect();
    // If the app layout cannot be identified, fail closed instead of covering the composer.
    const hide = !rect || /(?:\/|^)settings(?:\/|$)/.test(location.href) || /(?:\/|^)settings(?:\/|$)/.test(pagePath()) || !tabs.length;
    if (bar.hidden !== hide) bar.hidden = hide;
    if (hide) { hidePrefs(false); unmark(spaced, 'space'); spaced = null; resized.disconnect(); return; }
    if (spaced !== target) { unmark(spaced, 'space'); spaced = target; resized.disconnect(); resized.observe(target); }
    if (!spaced.hasAttribute(MARK + 'space')) dom.mark(spaced, 'space');
    const top = surface ? rect.top : Math.max(rect.top, titlebar?.getBoundingClientRect().bottom || 0);
    bar.style.left = `${Math.max(0, rect.left)}px`; bar.style.top = `${top}px`;
    bar.style.width = `${rect.width}px`;
    if (!prefsEl.hidden) placePrefs();
    if (!main) return;
    const bg = getComputedStyle(main).backgroundColor;
    if (bg !== background) {
      background = bg; bar.style.background = bg; bar.style.setProperty('--rt-bg', bg);
      menu.style.setProperty('--rt-bg', bg); prefsEl.style.setProperty('--rt-bg', bg);
    }
  }
  // CodexHost Web: the bar is a row of the conversation column, right under its header, so the
  // conversation below simply gets shorter. Nothing is positioned over the app.
  // A group chat page has its own column: the bar goes right under that page's header.
  function webHost() {
    for (const page of document.querySelectorAll('[data-group-chat-page]')) {
      const header = page.getBoundingClientRect().width > 0 && page.querySelector('header');
      if (header?.parentElement) return { host: header.parentElement, header };
    }
    const conv = document.querySelector('[data-cx-region="conversation"]');
    if (!conv) return null;
    let header = conv.querySelector('[data-cx-region="topbar"]');
    while (header && header.parentElement !== conv) header = header.parentElement;
    return { host: conv, header };
  }
  function webLayout() {
    const at = webHost();
    const hide = !at || !tabs.length;
    if (bar.hidden !== hide) bar.hidden = hide;
    if (hide) hidePrefs(false);
    if (!at) return;
    const { host, header } = at;
    if (!slot || !slot.container.isConnected || slot.container.parentElement !== host) {
      slot?.dispose();
      slot = web.dom.mount(host, 'prepend');
      if (!slot) return;
      slot.container.className = 'rt-web-slot';
      slot.container.append(bar);
    }
    if (header && slot.container.previousSibling !== header) host.insertBefore(slot.container, header.nextSibling);
    if (observed !== host) { observed = host; resized.disconnect(); resized.observe(host); }
    if (goneId) placeGone();
    if (!prefsEl.hidden) placePrefs();
    alignSub();
  }
  function go(id) {
    if (!id) return;
    if (id === goneId) return;
    // Leaving a gone thread's page for the thread the app still shows underneath it.
    // Also after a close left nothing selected while the app still shows this thread.
    if (id === appActive && !pending) { if (goneId) hideGone(); if (active !== id) { active = id; render(); } return; }
    // Select the tab right away; the app's own navigation finishes a moment later.
    if (id !== active) { pending = { id, at: performance.now() }; active = id; render(); }
    if (web) return webGo(id);
    // A room opens from its sidebar row. CodexHost closes an open room when a thread row is
    // clicked, so a thread whose row is hidden (a collapsed project) is opened by that row too.
    if (isGroup(id)) return groupRow(id)?.click();
    const row = rowFor(id) || (groupSurface() && rowFor(id, true));
    if (row) row.click(); else { openThread(id); setTimeout(() => { if (!disposed) schedule(); }, 120); }
  }
  // CodexHost Web: a tab can outlive its thread. An archived thread cannot be opened (CodexHost only
  // shows a toast) and a deleted one opens an error bar, so the tab shows its own page instead: the
  // duck, a 404, what happened, and for an archived thread a button that brings it back.
  // The extension API has no archive state, so this asks the Web UI's own API, as the page does.
  // `goneIds` keeps confirmed archived/deleted threads out of discovery even after their tab is
  // closed, until they reappear in the sidebar or are unarchived.
  const gone = new Map(), goneIds = new Set();
  let goneId = '', goneFrom = '', panel = null, sessionsAt = 0, sessionsReq = null;
  // randomUUID needs a secure context; CodexHost reached over plain http on the LAN is not one.
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  async function rpc(method, args) {
    const r = await fetch('api/' + method, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'client-request', rpcId: uuid(), method, payload: { args } }) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const body = await r.json();
    if (!body?.result?.ok) throw new Error(body?.result?.error?.message || 'failed');
    return body.result.value;
  }
  // Two lists, with and without archived threads; a thread in neither is gone. Shared for a moment
  // so that clicking through several tabs asks once.
  function sessionLists() {
    if (sessionsReq && performance.now() - sessionsAt < 3000) return sessionsReq;
    sessionsAt = performance.now();
    const ids = includeArchived => rpc('session/list', { _request: { includeArchived } })
      .then(v => new Set((v?.items || []).map(i => i.sessionId)));
    sessionsReq = Promise.all([ids(true), ids(false)]);
    sessionsReq.catch(() => { sessionsReq = null; });
    return sessionsReq;
  }
  async function threadState(id) {
    try {
      const [all, live] = await sessionLists();
      // A remote thread ("web-remote:…") is not in this host's lists; leave it to the app.
      if (live.has(id) || !all.size || id.includes(':')) return '';
      return all.has(id) ? 'archived' : 'deleted';
    } catch { return ''; }
  }
  // A room without a sidebar row was deleted, unless its host could not be reached.
  async function groupState(id) {
    try {
      const v = await rpc('codexhost/groups/list', {});
      if (!Array.isArray(v?.rooms) || v.failedHostIds?.length) return '';
      return v.rooms.some(r => GROUP + r.roomId === id) ? '' : 'deleted';
    } catch { return ''; }
  }
  async function webGo(id) {
    if (goneId) hideGone();
    if (isGroup(id)) {
      const row = groupRow(id);
      if (row) { gone.delete(id); return row.click(); }
      const state = await groupState(id);
      if (disposed || (pending ? pending.id : active) !== id) return;
      if (state) { gone.set(id, state); showGone(id); }
      return;
    }
    // A thread with a sidebar row is alive; others (collapsed project, archived, deleted) are checked.
    if (!webRows().has(id)) {
      const state = await threadState(id);
      if (disposed || (pending ? pending.id : active) !== id) return;
      if (state) { gone.set(id, state); goneIds.add(id); return showGone(id); }
    }
    gone.delete(id); goneIds.delete(id);
    openThread(id);
  }
  const duck = '<svg class="rt-gone-duck" viewBox="70 120 884 800" aria-hidden="true"><g transform="translate(150 40) scale(.72)"><g stroke="#30363B" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"><path d="M590 200C585 182 572 170 556 160M596 200C596 182 604 168 616 158" fill="none"/><path d="M160 525C200 530 220 560 258 578C330 575 410 560 425 505C435 460 405 420 410 340C420 250 495 205 595 205C690 205 760 275 768 380L752 470C745 500 735 525 745 555C790 650 790 760 640 815C520 855 330 850 230 805C130 760 120 660 192 607C165 590 140 560 150 535Z" fill="#FCFCFC"/><path d="M764 380C812 385 860 402 885 430C852 458 805 470 756 465Z" fill="#FFB547"/><ellipse cx="667" cy="348" rx="13" ry="17" fill="#30363B" stroke="none"/><ellipse cx="640" cy="418" rx="25" ry="13" fill="#FFD5C2" stroke="none"/></g></g><g stroke="#30363B" stroke-width="22" stroke-linejoin="round"><path d="M90 690H934" stroke-linecap="round"/><path d="M110 690L140 610Q148 590 170 590H330Q352 590 360 610L390 690" fill="#E8F1FF"/><path d="M370 690L400 600Q408 578 432 578H640Q664 578 672 600L702 690" fill="#007AFF"/><path d="M682 690L712 610Q720 590 742 590H880Q902 590 910 610L934 690" fill="#E8F1FF"/><rect x="90" y="690" width="844" height="210" rx="34" fill="#fff"/></g><g fill="#E5E8ED"><rect x="150" y="750" width="420" height="26" rx="13"/><rect x="150" y="806" width="300" height="26" rx="13"/></g></svg>';
  function showGone(id) {
    goneId = id; goneFrom = appActive; active = id; pending = null;
    if (!panel) {
      panel = document.createElement('section'); panel.id = 'ruoyu-chat-tabs-gone';
      panel.innerHTML = '<div class="rt-gone-card">' + duck + '<div class="rt-gone-code">404</div><h2></h2><p class="rt-gone-name"></p><p class="rt-gone-note"></p><div class="rt-gone-actions"></div></div>';
      overlay?.container.append(panel);
    }
    fillGone(); render(); placeGone();
  }
  function fillGone() {
    if (!panel || !goneId) return;
    const state = gone.get(goneId), tab = tabById(goneId), archived = state === 'archived';
    panel.dataset.state = state;
    panel.querySelector('h2').textContent = archived ? str.archivedTitle : isGroup(goneId) ? str.groupDeleted : str.deletedTitle;
    const name = panel.querySelector('.rt-gone-name'); name.textContent = tab?.title || ''; name.hidden = !tab?.title;
    panel.querySelector('.rt-gone-note').textContent = archived ? str.archivedNote : str.deletedNote;
    const actions = panel.querySelector('.rt-gone-actions'); actions.textContent = '';
    const button = (label, cls, run) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label;
      b.addEventListener('click', () => run(b)); actions.append(b); return b;
    };
    const id = goneId;
    if (archived) button(str.unarchive, 'rt-gone-primary', b => unarchive(id, b));
    button(str.close, archived ? 'rt-gone-secondary' : 'rt-gone-primary', () => close(id));
  }
  function hideGone() {
    goneId = ''; goneFrom = '';
    if (panel) { panel.remove(); panel = null; }
  }
  // The page covers the conversation column under the tab bar. It lives in our own overlay, so it
  // follows the column's box instead of changing the app's elements.
  function placeGone() {
    if (!panel || !goneId) return;
    const conv = webHost()?.host;
    if (!conv || bar.hidden) { panel.hidden = true; return; }
    panel.hidden = false;
    const r = conv.getBoundingClientRect(), top = Math.max(r.top, bar.getBoundingClientRect().bottom);
    Object.assign(panel.style, { left: r.left + 'px', top: top + 'px', width: r.width + 'px', height: Math.max(0, r.bottom - top) + 'px' });
  }
  async function unarchive(id, b) {
    b.disabled = true;
    const note = panel?.querySelector('.rt-gone-note');
    try { await rpc('workspace/unarchiveSession', { request: { sessionId: id, scope: 'single' } }); }
    catch { b.disabled = false; if (note) note.textContent = str.unarchiveFailed; return; }
    gone.delete(id); goneIds.delete(id); sessionsReq = null;
    // The Web UI learns of the change from its workspace feed a moment later and refuses to open
    // the thread until then: wait for its sidebar row, then open it.
    const until = performance.now() + 4000;
    while (!disposed && goneId === id && !webRows().has(id) && performance.now() < until) await new Promise(r => setTimeout(r, 150));
    if (disposed || goneId !== id) return;
    hideGone(); pending = { id, at: performance.now() }; openThread(id); render();
  }
  // Same-row visual order (respecting Row 1 project grouping when enabled).
  function currentRowOrder(id) {
    if (visibleHeads.some(e => e.id === id)) return visibleHeads.map(e => e.id);
    return rowOrder(entries, id);
  }
  // Closing an opened tab closes the opened tabs that hang from it (a main tab: its whole group).
  // Closing an opened subthread demotes it back to a discovered bubble rather than hiding it forever.
  function close(id) {
    if (tabs.some(t => t.id === id)) return closeIds(closing(tabs, lineage, id, 'close', currentRowOrder(id)));
    if (id === goneId) {
      gone.delete(id); learnedInfo.delete(id); hideGone();
      active = appActive;
      discovered = discovered.filter(d => !goneIds.has(d.id));
      syncView(); render(); layout();
    }
  }
  function closeKind(id, kind) { closeIds(closing(tabs, lineage, id, kind, currentRowOrder(id)), kind === 'all' ? '' : id); }
  // Close several opened tabs at once; if the selected one goes, `prefer` (else an opened neighbour) becomes the selection.
  function closeIds(ids, prefer = '') {
    if (!ids.size) return;
    const order = prefs.groupByProject ? visibleOrder(visibleHeads, entries) : entries.map(e => e.id), was = active;
    for (const x of ids) { suppressed.add(x); gone.delete(x); }
    // A promoted tab that closes stops being promoted: its thread goes back to its parent's stack.
    // The next selection is still picked by the groups as they were on screen.
    const groupedBy = lineage;
    tabs = tabs.filter(t => !ids.has(t.id));
    lineage = cutPromoted(kin, tabs);
    syncView(); persist();
    if (ids.has(goneId)) hideGone();
    if (ids.has(was)) {
      active = ''; pending = null;
      const opened = new Set(tabs.map(t => t.id));
      const next = prefer && !ids.has(prefer) && opened.has(prefer) ? prefer : pickNext(order, ids, was, groupedBy, opened) || tabs[0]?.id;
      if (next) go(next); else newChat();
    }
    render(); layout();
  }
  // One element set per shown tab, kept across renders: a refresh only touches what changed.
  const nodes = new Map();
  function node(id) {
    let n = nodes.get(id); if (n) return n;
    const item = document.createElement('div'); item.className = 'rt-item'; item.dataset.id = id;
    const open = document.createElement('button'); open.className = 'rt-open'; open.setAttribute('role','tab'); open.dataset.id = id;
    const dot = document.createElement('span'); dot.className = 'rt-dot'; dot.hidden = true;
    const label = document.createElement('span'); label.className = 'rt-label';
    open.append(dot, label);
    // On a main thread's tab: how many subthread tabs its group has, the most urgent state among the
    // hidden ones, and a chevron. Pressing it shows or hides them.
    const kids = document.createElement('button'); kids.className = 'rt-kids'; kids.type = 'button'; kids.hidden = true;
    const kidsDot = document.createElement('span'); kidsDot.className = 'rt-dot'; kidsDot.hidden = true;
    const kidsN = document.createElement('span'); kidsN.className = 'rt-kids-n';
    kids.append(kidsDot, kidsN); kids.insertAdjacentHTML('beforeend', icon.chevron);
    const x = document.createElement('button'); x.className = 'rt-close'; x.innerHTML = icon.close;
    item.append(open, kids, x);
    n = { item, open, dot, label, kids, kidsDot, kidsN, x, title: null, lang: '', kind: null, agentName: '', kidsKey: '', closeKey: '' }; nodes.set(id, n);
    return n;
  }
  function shortcut(i, total) { const modifier = isMac ? '⌘' : 'Ctrl+'; return i < 8 ? `${modifier}${i + 1}` : i === total - 1 ? `${modifier}9` : ''; }
  function flag(el, cls, on) { if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on); }
  function setDot(dot, status) {
    if (dot.hidden === !!status) dot.hidden = !status;
    if ((dot.dataset.state || '') !== status) { if (status) dot.dataset.state = status; else delete dot.dataset.state; }
  }
  const projNodes = new Map();
  function projNode(pKey) {
    let p = projNodes.get(pKey); if (p) return p;
    const wrap = document.createElement('div'); wrap.className = 'rt-proj-group'; wrap.dataset.project = pKey;
    const head = document.createElement('button'); head.className = 'rt-proj-head'; head.type = 'button'; head.dataset.project = pKey;
    head.insertAdjacentHTML('beforeend', icon.chevron);
    const name = document.createElement('span'); name.className = 'rt-proj-name';
    const meta = document.createElement('span'); meta.className = 'rt-proj-meta'; meta.hidden = true;
    const dot = document.createElement('span'); dot.className = 'rt-dot'; dot.hidden = true;
    const count = document.createElement('span'); count.className = 'rt-proj-count';
    meta.append(dot, count);
    head.append(name, meta);
    wrap.append(head);
    p = { wrap, head, name, meta, dot, count, stateKey: '', wasCollapsed: null, enterTimer: 0 };
    projNodes.set(pKey, p);
    return p;
  }
  function reconcile(box, items, startAfter = null) {
    let ref = startAfter ? startAfter.nextElementSibling : box.firstElementChild;
    for (const e of items) {
      const item = nodes.get(e.id).item;
      if (item === ref) ref = ref.nextElementSibling; else box.insertBefore(item, ref);
    }
  }
  // The island hangs only from its parent tab; a parent folded into a collapsed project has none.
  function subAnchorEl(forFocus = false) {
    if (!subRoot) return null;
    const n = nodes.get(subRoot);
    return n ? (forFocus ? n.open : n.item) : null;
  }
  function render() {
    if (drag?.moved) return;  // Keep the measured units intact until the drop refresh.
    entries = shown(viewTabs, lineage, active, r => expanded[r] === true);
    const heads = entries.filter(e => e.head);
    let subs = entries.filter(e => !e.head);
    // If navigation switched to a thread inside a collapsed project, expand that project once.
    const activeRoot = active ? rootOf(active, lineage) : '';
    if (activeRoot && activeRoot !== lastActiveRoot) {
      lastActiveRoot = activeRoot;
      if (prefs.groupByProject) {
        const ap = projectOf(activeRoot);
        if (ap && collapsedProjects[ap.key]) saveCollapsedProjects(ap.key, false);
      }
    } else if (!activeRoot) {
      lastActiveRoot = '';
    }
    if (prefs.groupByProject) {
      const grouped = groupHeadsByProject(heads, viewTabs, projectOf, k => collapsedProjects[k] === true, active, lineage);
      projectBlocks = grouped.blocks;
      visibleHeads = grouped.visibleHeads;
    } else {
      projectBlocks = null;
      visibleHeads = heads;
    }
    // The island needs its parent tab on screen: inside a collapsed project it hides, and the
    // group's own expanded state (:groups) comes back with the project.
    const headRoots = new Set(visibleHeads.map(e => e.root));
    if (subs.some(e => !headRoots.has(e.root))) {
      subs = subs.filter(e => headRoots.has(e.root));
      entries = entries.filter(e => e.head || headRoots.has(e.root));
    }
    // The island is about to go: keep a copy of it as painted, for its way out.
    const leaving = !subs.length && !subBar.hidden && motionOk() && typeof subBar.animate === 'function' ? subBar.cloneNode(true) : null;
    const visibleIds = new Set([...visibleHeads.map(e => e.id), ...subs.map(e => e.id)]);
    for (const [id, n] of nodes) if (!visibleIds.has(id)) { n.item.remove(); nodes.delete(id); }
    const nextSubRoot = subs[0]?.root || '';
    const changedRoot = nextSubRoot !== subRoot;
    if (changedRoot) {
      settling.get(subBar)?.animation.cancel();
      settling.delete(subBar);
    }
    subRoot = nextSubRoot;
    const wasSubHidden = subBar.hidden;
    const titleOf = id => { const t = tabById(id); return t ? t.title || str.untitled : ''; };
    const headIndex = new Map(visibleHeads.map((e, i) => [e.id, i]));
    const focused = document.activeElement;
    const headFocused = list.contains(focused) ? focused.dataset?.id : '';
    const subFocused = subList.contains(focused) ? focused.dataset?.id : '';
    // Unopened subthreads wait in the island's stack; one that is selected shows as a tab.
    const shownSubs = subs.filter(e => !e.tab.discovered || e.id === active), stashFocused = focused === stashBtn;
    const headFocusId = (headFocused && visibleHeads.some(e => e.id === headFocused)) ? headFocused
      : visibleHeads.find(e => e.id === active)?.id || visibleHeads.find(e => e.root === (subRoot || activeRoot))?.id || visibleHeads[0]?.id || '';
    const subFocusId = stashFocused ? '' : (subFocused && shownSubs.some(e => e.id === subFocused)) ? subFocused
      : shownSubs.find(e => e.id === active)?.id || shownSubs[0]?.id || '';
    for (const e of [...visibleHeads, ...subs]) {
      const tab = e.tab, n = node(tab.id), title = tab.draft ? str.add : tab.title || str.untitled, on = tab.id === active;
      // The parent tab reads as selected while any thread of its group is on screen, island open or not.
      const isGroupOpen = e.head && e.root === subRoot, ancestorOn = e.head && !on && !!activeRoot && e.root === activeRoot, isDisc = !!tab.discovered;
      if (n.title !== title || n.lang !== lang) {
        n.title = title; n.lang = lang; n.label.textContent = title;
        n.open.setAttribute('aria-label', title); n.closeKey = '';
      }
      const closeKey = (e.kids ? 'g' : 't') + lang + title;
      if (n.closeKey !== closeKey) {
        n.closeKey = closeKey; n.x.title = e.kids ? str.closeGroup : str.closeTip;
        n.x.setAttribute('aria-label', (e.kids ? str.closeGroup + ': ' : str.closeLabel) + title);
      }
      if (n.x.hidden !== isDisc) n.x.hidden = isDisc;
      const kind = isGroup(tab.id) ? GROUP : prefs.showAgentIcons ? (tab.agent || '') : '';
      if (n.kind !== kind) {
        n.open.querySelector('.rt-agent')?.remove();
        const logo = kind === GROUP ? groupIcon() : agentIcon(kind); if (logo) n.open.prepend(logo);
        // A logo that is not available yet is looked up again on the next render.
        n.kind = logo || !kind ? kind : null;
        n.agentName = logo?.getAttribute('aria-label') || logo?.dataset.name || '';
      }
      // running: spinner; waiting: needs the user; error; done: finished and not read yet.
      setDot(n.dot, tab.status || '');
      const kidsKey = e.kids ? [e.kids, e.open, e.summary, isGroupOpen, lang].join('|') : '';
      if (n.kidsKey !== kidsKey) {
        n.kidsKey = kidsKey; n.kids.hidden = !e.kids;
        if (e.kids) {
          const label = fmt(e.open ? str.subsHide : str.subsShow, { n: e.kids });
          n.kidsN.textContent = String(e.kids); n.kids.title = label; n.kids.setAttribute('aria-label', label);
          n.kids.setAttribute('aria-expanded', String(e.open)); setDot(n.kidsDot, e.summary);
          if (isGroupOpen) n.kids.setAttribute('aria-controls', subBar.id); else n.kids.removeAttribute('aria-controls');
        } else n.kids.removeAttribute('aria-controls');
      }
      flag(n.item, 'rt-gone', gone.has(tab.id));
      flag(n.item, 'rt-child', !e.head);
      flag(n.item, 'rt-discovered', isDisc);
      flag(n.item, 'rt-stashed', isDisc && !on);
      flag(n.item, 'rt-nested', !e.head && e.depth >= 2);
      flag(n.item, 'rt-group-open', isGroupOpen);
      flag(n.item, 'rt-ancestor-active', ancestorOn);
      if (!e.head && e.depth >= 2) n.item.dataset.depth = String(e.depth); else delete n.item.dataset.depth;
      if (n.item.classList.contains('rt-active') !== on) n.item.classList.toggle('rt-active', on);
      const wantSel = String(on), wantCur = on ? 'page' : ancestorOn ? 'true' : '';
      const wantTabIndex = e.id === (e.head ? headFocusId : subFocusId) ? 0 : -1;
      if (n.open.tabIndex !== wantTabIndex) n.open.tabIndex = wantTabIndex;
      if (n.open.getAttribute('aria-selected') !== wantSel) n.open.setAttribute('aria-selected', wantSel);
      if ((n.open.getAttribute('aria-current') || '') !== wantCur) {
        if (wantCur) n.open.setAttribute('aria-current', wantCur); else n.open.removeAttribute('aria-current');
      }
      // A subthread moved up to Row 1 still says whose it is, when the parent has a tab.
      const upFrom = e.head && tab.promoted ? titleOf(tab.parent) : '';
      const of = e.head ? upFrom && fmt(str.subOf, { t: upFrom }) : fmt(str.subOf, { t: titleOf(e.parent) || titleOf(e.root) });
      if ((n.open.getAttribute('aria-description') || '') !== of) { if (of) n.open.setAttribute('aria-description', of); else n.open.removeAttribute('aria-description'); }
      const keyHint = prefs.shortcuts && e.head ? shortcut(headIndex.get(e.id), visibleHeads.length) : '';
      const tip = [title, of, n.agentName, keyHint].filter(Boolean).join(' · ');
      if (n.item.title !== tip) n.item.title = tip;
    }
    if (projectBlocks) {
      const liveProj = new Set(projectBlocks.filter(b => b.kind === 'project').map(b => b.key));
      for (const [k, p] of projNodes) if (!liveProj.has(k)) { clearTimeout(p.enterTimer); p.wrap.remove(); projNodes.delete(k); }
      // Pass 1: place top-level project containers and ungrouped tabs in `list` before moving any
      // grouped `.rt-item` out of `list`, so `ref` stays a valid child of `list` for insertBefore.
      const justExpanded = [];
      let ref = list.firstElementChild;
      for (const blk of projectBlocks) {
        let el;
        if (blk.kind === 'tab') {
          el = nodes.get(blk.entry.id).item;
        } else {
          const p = projNode(blk.key);
          const color = projectColorFor(blk.key, projectColors);
          if (p.wasCollapsed === true && !blk.collapsed) justExpanded.push(p);
          if (blk.collapsed && p.enterTimer) { clearTimeout(p.enterTimer); p.enterTimer = 0; p.wrap.classList.remove('rt-proj-entering'); }
          p.wasCollapsed = blk.collapsed;
          const stateKey = [blk.name, blk.collapsed, blk.count, blk.summary, blk.active, color, lang].join('|');
          if (p.stateKey !== stateKey) {
            p.stateKey = stateKey;
            p.wrap.dataset.color = color;
            p.name.textContent = blk.name;
            p.meta.hidden = !blk.collapsed;
            p.count.textContent = String(blk.count);
            setDot(p.dot, blk.collapsed ? blk.summary : '');
            const lbl = fmt(blk.collapsed ? str.projExpand : str.projCollapse, { t: blk.name, n: blk.count });
            p.head.setAttribute('aria-expanded', String(!blk.collapsed));
            p.head.setAttribute('aria-label', lbl);
            p.head.title = lbl;
            flag(p.wrap, 'rt-proj-collapsed', blk.collapsed);
            flag(p.wrap, 'rt-proj-active', blk.collapsed && blk.active);
          }
          el = p.wrap;
        }
        if (el === ref) ref = ref.nextElementSibling; else list.insertBefore(el, ref);
      }
      // Pass 2: move expanded project items into their `.rt-proj-group` containers.
      for (const blk of projectBlocks) {
        if (blk.kind === 'project' && !blk.collapsed) {
          const p = projNode(blk.key);
          reconcile(p.wrap, blk.items, p.head);
        }
      }
      for (const p of justExpanded) {
        p.wrap.classList.add('rt-proj-entering');
        clearTimeout(p.enterTimer);
        p.enterTimer = setTimeout(() => { p.enterTimer = 0; p.wrap.classList.remove('rt-proj-entering'); }, 200);
      }
    } else {
      for (const p of projNodes.values()) { clearTimeout(p.enterTimer); p.wrap.remove(); }
      projNodes.clear();
      reconcile(list, visibleHeads);
    }
    reconcile(subList, subs);
    updateStash(subs, shownSubs.length, stashFocused);
    const subProj = subs.length && prefs.groupByProject ? projectOf(subRoot) : null;
    const subColor = subProj ? projectColorFor(subProj.key, projectColors) : '';
    if ((subBar.dataset.color || '') !== subColor) { if (subColor) subBar.dataset.color = subColor; else delete subBar.dataset.color; }
    const focusInSub = !subs.length && subBar.contains(document.activeElement);
    subBar.hidden = !subs.length;
    if (subs.length) {
      bar.dataset.island = 'open';
      subList.setAttribute('aria-label', fmt(str.subOf, { t: titleOf(subRoot) }));
      if (wasSubHidden) islandEnter();
    } else {
      if (!wasSubHidden) islandLeave(leaving);
      if (!islandOut) delete bar.dataset.island;
      if (focusInSub) (nodes.get(active)?.open || subAnchorEl(true) || list.querySelector('.rt-open[tabindex="0"]') || list.querySelector('.rt-open'))?.focus({ preventScroll: true });
    }
    if (goneId && wasSubHidden !== subBar.hidden) placeGone();
    // Scroll only when the selection changes, so a manually scrolled bar stays where the user left it.
    if (active !== scrolledTo) {
      scrolledTo = active;
      const ap = prefs.groupByProject && activeRoot ? projectOf(activeRoot) : null;
      const targetEl = nodes.get(active)?.item || nodes.get(activeRoot)?.item || (ap ? projNodes.get(ap.key)?.wrap : null);
      reveal(targetEl);
      if (subRoot && active !== subRoot) reveal(subAnchorEl(false));
    }
    const anchor = alignSub();
    // Opening a different thread can reveal Row 2 while its parent is still sliding.
    // Join the same animation at its current time, including a moving project wrapper.
    if (changedRoot && anchor) {
      const slide = settling.get(anchor.headEl) || settling.get(anchor.headEl.parentElement);
      if (slide) {
        settle(subBar, islandFollow(anchor, slide.dx).dx, slide.animation);
      }
    }
    projMenuSync?.();
  }
  // The island's stack: up to three bubbles (the thread's harness logo or a neutral glyph, ringed
  // in the thread's state colour), "+N" for the rest. Rebuilt only when what it shows changes. `stashPressClosed`:
  // the last pointer press landed on the stack and closed its menu, so its click must not reopen it.
  let stashKey = '', stashPressClosed = false, syncingMenu = false;
  function stashed() { return entries.filter(e => !e.head && e.root === subRoot && e.tab.discovered && e.id !== active); }
  function updateStash(subs, shownCount, keepFocus) {
    const hidden = subs.filter(e => e.tab.discovered && e.id !== active);
    if (stashBtn.hidden !== !hidden.length) stashBtn.hidden = !hidden.length;
    if (subSep.hidden !== (!hidden.length || !shownCount)) subSep.hidden = !hidden.length || !shownCount;
    const want = hidden.length && (keepFocus || !shownCount) ? 0 : -1;
    if (stashBtn.tabIndex !== want) stashBtn.tabIndex = want;
    // The stack is going away under focus: hand focus to the subthread on screen (or the first one).
    if (!hidden.length && document.activeElement === stashBtn) {
      const next = subEntry() || bar.querySelector('.rt-active .rt-open') || list.querySelector('.rt-open');
      if (next) { next.tabIndex = 0; next.focus({ preventScroll: true }); }
    }
    // An open menu follows the list by id; it closes only when the stack goes or another group shows.
    if (!menu.hidden && menuFrom?.stash) {
      if (!hidden.length || menuFrom.root !== subRoot) hideMenu(menu.contains(document.activeElement));
      else syncStashMenu(hidden);
    }
    const pick = stashPick(hidden.map(e => e.tab));
    // Each bubble shows the harness logo; a logo still loading counts as the glyph, so the key
    // changes (and the stack redraws) once it arrives.
    const icons = pick.map(t => threadIcon(t.agent));
    const key = hidden.length ? [lang, hidden.length, ...pick.map((t, i) => [t.id, t.status || '', icons[i].kind].join('\u0001'))].join('\u0002') : '';
    if (key === stashKey) return;
    stashKey = key;
    if (!hidden.length) { stashBtn.replaceChildren(); return; }
    const label = fmt(str.stash, { n: hidden.length });
    stashBtn.title = label; stashBtn.setAttribute('aria-label', label);
    const bubbles = pick.map((t, i) => {
      const b = document.createElement('span'); b.className = 'rt-ava'; b.setAttribute('aria-hidden', 'true');
      b.append(icons[i].el);
      if (t.status) b.dataset.state = t.status;
      return b;
    });
    if (hidden.length > pick.length) {
      const more = document.createElement('span'); more.className = 'rt-stash-more'; more.setAttribute('aria-hidden', 'true');
      more.textContent = `+${hidden.length - pick.length}`; bubbles.push(more);
    }
    stashBtn.replaceChildren(...bubbles);
  }
  // Centre the island under its parent tab, inside the bar, and point the tether at the parent.
  // A refresh can land mid-animation. Read the slot, including its positioned project wrapper,
  // so a temporary translation never becomes the island's resting place.
  let lastSubPlace = '';
  function subAnchorLayout() {
    if (subBar.hidden || !subRoot) return;
    const headEl = subAnchorEl(false); if (!headEl) return;
    const br = bar.getBoundingClientRect();
    if (!(br.width > 0) || !(headEl.offsetWidth > 0)) return;
    const parent = headEl.offsetParent;
    const groupX = parent?.classList.contains('rt-proj-group') ? parent.offsetLeft : 0;
    const left = list.getBoundingClientRect().left + groupX + headEl.offsetLeft - list.scrollLeft;
    const center = left - br.left + headEl.offsetWidth / 2, iw = subBar.offsetWidth;
    const { left: x, tether } = islandPlace(br.width, center, iw);
    return { root: subRoot, headEl, left, width: br.width, center, iw, x, tether };
  }
  function alignSub(force) {
    if (drag?.moved && force !== true) return;
    const anchor = subAnchorLayout(); if (!anchor) return;
    // Parent tab scrolled out of Row 1's view: the island waits out of sight instead of pointing at nothing
    // (unless it has focus).
    const lr = list.getBoundingClientRect(), pc = anchor.left + anchor.headEl.offsetWidth / 2;
    const away = lr.width > 0 && (pc < lr.left || pc > lr.right) && !subBar.contains(document.activeElement);
    if ((subBar.dataset.away !== undefined) !== away) { if (away) subBar.dataset.away = ''; else delete subBar.dataset.away; }
    const placed = `${anchor.x}|${anchor.tether}`;
    if (placed !== lastSubPlace) {
      lastSubPlace = placed;
      subBar.style.setProperty('--rt-sub-x', `${anchor.x}px`); subBar.style.setProperty('--rt-sub-tether', `${anchor.tether}px`);
    }
    return anchor;
  }
  // Move the island with its parent by `dx` while a drag previews, the tether still on the parent.
  function followIsland(anchor, dx) {
    const f = islandFollow(anchor, dx);
    subBar.style.translate = f.dx ? `${f.dx}px` : '';
    subBar.style.setProperty('--rt-sub-tether', `${f.tether}px`);
  }
  // Change Row 1 and slide everything on it, the island included, from where it was painted (FLIP).
  // `from`: painted lefts for elements that come from elsewhere.
  function slideRow(change, from = new Map()) {
    const els = new Set([...list.children].filter(el => !el.classList.contains('rt-proj-ghost'))
      .flatMap(el => el.classList.contains('rt-proj-group') ? [el, ...[...el.children].filter(c => !c.classList.contains('rt-proj-head'))] : [el]));
    if (!subBar.hidden) els.add(subBar);
    for (const el of from.keys()) els.add(el);
    const before = new Map([...els].map(el => [el, from.get(el) ?? el.getBoundingClientRect().left]));
    for (const el of els) { const s = settling.get(el); if (s) { settling.delete(el); s.animation.cancel(); } }
    change();
    if (!motionOk()) return;
    const dx = new Map();
    for (const el of els) if (el.isConnected && !(el === subBar && subBar.hidden)) dx.set(el, before.get(el) - el.getBoundingClientRect().left);
    for (const [el, d] of dx) {
      // Inside a container that slides too, only the difference is the element's own.
      let up = el.parentElement;
      while (up && up !== bar && !dx.has(up)) up = up.parentElement;
      settle(el, d - (dx.get(up) || 0));
    }
  }
  // Move a subthread up to Row 1 as a main tab, or back under its parent. Only the bar's own record
  // changes. `paintedAt`: where a dragged tab was let go.
  const canPromote = id => tabs.some(t => t.id === id) && lineage.has(id);
  function promoteTab(id, to, paintedAt) {
    const item = nodes.get(id)?.item; if (!item || !canPromote(id)) return;
    const focused = item.contains(document.activeElement);
    slideRow(() => {
      liftSlot?.remove();
      tabs = promote(tabs, lineage, id, to);
      // The island may fade out now, as a copy of what it shows: the tab that left is not in it.
      item.style.visibility = 'hidden';
      refresh();
      item.style.visibility = '';
      if (paintedAt === undefined) reveal(item);
    }, new Map([[item, paintedAt ?? item.getBoundingClientRect().left]]));
    if (focused && !item.contains(document.activeElement)) nodes.get(id)?.open.focus({ preventScroll: true });
  }
  function demoteTab(id) {
    slideRow(() => {
      tabs = demote(tabs, id);
      // The parent gets its tab back if it was just closed.
      suppressed.delete(id); suppressed.delete(rootOf(id, cutPromoted(kin, tabs)));
      refresh();
    });
  }
  function reveal(item) {
    const box = item?.closest('.rt-list'); if (!box) return;
    const br = box.getBoundingClientRect(), ir = item.getBoundingClientRect();
    const left = box.scrollLeft + (ir.left - br.left), right = left + ir.width;
    if (left < box.scrollLeft) box.scrollLeft = left - 4;
    else if (right > box.scrollLeft + box.clientWidth) box.scrollLeft = right - box.clientWidth + 4;
  }
  function refresh() {
    if (disposed) return;
    clearTimeout(timer); timer = 0;
    if (drag?.moved) return;  // endDrag() refreshes once the tab is dropped
    if (web) return webRefresh();
    const byId = new Map(), byRaw = new Map(), deskLabels = prefs.groupByProject ? deskProjectLabels() : null;
    let selected = null, hiddenSelected = null;
    for (const r of sidebarRows()) {
      if (!isLocal(r)) continue;
      const id = rowId(r), raw = rawRowId(r);
      if (r.getAttribute(attr + 'active') === 'true') {
        if (!selected && visible(r)) { selected = r; byId.set(id, r); }
        else if (!hiddenSelected && !r.closest('[data-app-shell-active-page="false"]')) hiddenSelected = r;
      }
      if (!byId.has(id)) byId.set(id, r);
      if (deskLabels) applyProjectState(id, projectFromDeskRow(r, deskLabels));
      if (raw && raw !== id) {
        if (!byRaw.has(raw)) byRaw.set(raw, r);
        if (raw.startsWith(CLIENT) && REAL_ID.test(id)) clientToReal.set(raw, id);
      }
    }
    // Upgrade client-new-thread: tabs as soon as their row exposes the real conversation id.
    for (let i = 0; i < tabs.length; i++) {
      const t = tabs[i];
      if (!t.id.startsWith(CLIENT)) continue;
      const row = byRaw.get(t.id);
      const real = row ? rowId(row) : clientToReal.get(t.id) || '';
      const old = t.id;
      if (!real || real === old || !REAL_ID.test(real)) continue;
      const existing = tabs.find(x => x.id === real);
      if (existing) {
        if (!existing.title) existing.title = t.title;
        if (!existing.agent) existing.agent = t.agent;
        tabs.splice(i--, 1);
      } else t.id = real;
      if (learnedProject.has(old)) {
        if (!learnedProject.has(real)) learnedProject.set(real, learnedProject.get(old));
        learnedProject.delete(old);
      }
      if (pending?.id === old) pending.id = real;
      if (active === old) active = real;
      if (scrolledTo === old) scrolledTo = real;
      if (suppressed.delete(old)) suppressed.add(real);
    }
    watchGroups();
    // An open group chat covers the thread the app still has selected underneath.
    // Without a visible selected row, prefer the active page's route over a collapsed row's possibly stale active mark.
    const page = pagePath(), fromRoute = routeId(page);
    const activeRow = selected || (!page && !fromRoute ? hiddenSelected : null);
    appActive = openGroup() || (selected && rowId(selected)) || fromRoute || (!page && hiddenSelected ? rowId(hiddenSelected) : '');
    if (pending && (pending.id === appActive || performance.now() - pending.at > 1500)) pending = null;
    const id = pending ? pending.id : appActive;
    // Keep a just-closed tab suppressed until the app itself has left it: the optimistic
    // selection (pending) can time out while the app still shows the closed thread.
    active = id; release();
    const groups = groupRows();
    for (const t of tabs) {
      if (isGroup(t.id)) { const g = groups.get(t.id); if (g?.title) t.title = g.title; t.status = g?.status || ''; continue; }
      let row = byId.get(t.id);
      // After a reload the row carries the thread's real id; follow it by title, once the sidebar has loaded.
      if (!row && t.title && t.id.startsWith(CLIENT) && byId.size) {
        row = [...byId.values()].find(r => r.getAttribute(attr + 'title') === t.title && !tabs.some(x => x.id === rowId(r)));
        if (row) t.id = rowId(row);
      }
      if (row) { t.title = row.getAttribute(attr+'title') || t.title; t.agent = agentOf(row) || t.agent; }
      t.status = deskStatus(row);
    }
    if (id && !blocked(id) && ID.test(id) && !tabs.some(t => t.id === id)) {
      const row = activeRow || byId.get(id);
      const agent = isGroup(id) ? '' : agentOf(row);
      const title = isGroup(id) ? groups.get(id)?.title || '' : row?.getAttribute(attr+'title') || '';
      tabs.push(agent ? { id, title, agent } : { id, title });
    }
    // The Codex desktop app's sidebar reports no parents: tabs only group by what they remember.
    kin = lineageFrom(new Map(), null, tabs, learned); lineage = cutPromoted(kin, tabs);
    regroup(r => ({ id: r, title: byId.get(r)?.getAttribute(attr + 'title') || '' }));
    discovered = []; syncView();
    render(); persist(); layout();
  }
  // Codex desktop app: the row carries the indicator it shows, by priority, in data-sidebar-indicator:
  // input / approval (a pill), error, working (spinner), unread (blue dot); none when idle. Older
  // versions only have the spinner, marked [data-loading-indicator].
  const DESK_STATUS = { input: 'waiting', approval: 'waiting', suspended: 'error', error: 'error', working: 'running', unread: 'done' };
  function deskStatus(row) {
    if (!row) return '';
    const kind = (row.matches('[data-sidebar-indicator]') ? row : row.querySelector('[data-sidebar-indicator]'))?.getAttribute('data-sidebar-indicator');
    if (kind != null) return DESK_STATUS[kind] || '';
    return row.querySelector('[data-loading-indicator]') ? 'running' : '';
  }
  // CodexHost Web: the selection comes from the active session (extension API). Title, harness and
  // status come from the sidebar row while it is rendered, else from the thread tree (which
  // only holds threads with delegations or handoffs), else from the active session. A tab whose
  // row is in a collapsed folder keeps what it last knew. Rows are only read, never changed.
  // Threads in a project have "session:<id>" rows; the sidebar's Recent list uses "recent:<id>".
  let tree = null;
  const ROW_KEY = /^(?:session|recent):/;
  const WEB_STATUS = { ongoing: 'running', warning: 'waiting', done: 'done' };
  function webRows(overflowParents, wsLabels = null) {
    const rows = new Map();
    for (const r of document.querySelectorAll('[data-cx-region="sidebar"] :is([data-row-key^="session:"], [data-row-key^="recent:"])')) {
      const key = r.getAttribute('data-row-key');
      // A parent's "Show more" button under its children has the key "session:overflow-children:<id>".
      if (r.hasAttribute('data-thread-children-more') || key.includes('overflow-children:')) {
        if (overflowParents) {
          const pid = r.getAttribute('data-thread-parent') || key.replace(/^session:overflow-children:/, '');
          if (isThread(pid)) overflowParents.add(pid);
        }
        continue;
      }
      const id = key.replace(ROW_KEY, '');
      const status = r.querySelector('[data-session-status]')?.getAttribute('data-session-status') || '';
      const project = wsLabels ? projectFromWebRow(r, key, wsLabels) : undefined;
      const info = { title: r.querySelector('[data-session-title]')?.textContent.trim() || '',
        agent: r.querySelector('[data-harness-id]')?.getAttribute('data-harness-id') || '',
        // The row's state: ongoing (a spinner), warning (orange: approval, an answer or a plan
        // review), done (green: finished) or no attribute (idle, the row shows its time).
        status: WEB_STATUS[status] || '',
        project,
        // Its place in the thread tree: parent, top level of a project, expanded or collapsed.
        ...rowFacts(key, r.getAttribute('data-thread-parent'), r.getAttribute('data-thread-depth'), r.getAttribute('aria-expanded')) };
      // The same thread can be listed twice (its project and Pinned/Recent): fill in what the first row lacked.
      // For project: a real workspace object wins over explicit ungrouped (null), which wins over unknown (undefined).
      const seen = rows.get(id);
      if (!seen) rows.set(id, info);
      else {
        for (const k of ['title', 'agent', 'parent']) if (!seen[k]) seen[k] = info[k];
        if (!seen.project && info.project !== undefined) seen.project = info.project;
        seen.status = urgent(seen.status, info.status);
        seen.top = (seen.top || info.top) && !seen.parent; seen.open ??= info.open;
      }
    }
    return rows;
  }
  function webInfo(id, rows, session) {
    const row = rows.get(id), node = tree?.nodes[id];
    if (row) return row;
    if (node) return { title: node.title || '', agent: node.harnessId, status: node.status === 'running' || node.status === 'waiting' ? node.status : '' };
    if (session?.id === id) return { title: session.title || '', agent: '', status: session.running ? 'running' : '' };
    // Nothing reports this thread right now (its row is in a collapsed project or scrolled out of
    // Recent): keep its title and logo, but do not leave an old status on it.
    return { title: '', agent: '', status: '' };
  }
  function tabInfo(id, rows, groups, session) {
    return isGroup(id) ? groups.get(id) || { title: '', agent: '', status: '' } : webInfo(id, rows, session);
  }
  // A new chat is a draft until its first message: it gets a "New chat" tab right away, as a new
  // browser tab does. When the message is sent the app replaces the draft with a new thread, and
  // that thread takes over the draft's tab. Leaving the draft unsent drops its tab.
  let lastActive = '';
  function webRefresh() {
    const overflowParents = new Set();
    const wsLabels = prefs.groupByProject ? webWorkspaceLabels() : null;
    const session = web.session.getActive(), rows = webRows(overflowParents, wsLabels), groups = groupRows(), group = openGroup();
    // A group chat is a main panel of its own: no session is active while it shows.
    const current = group || (session && ID.test(session.id) ? session.id : ''), blank = !group && !!session?.isBlank;
    appActive = current;
    if (pending && (pending.id === appActive || performance.now() - pending.at > 1500)) pending = null;
    let id = pending ? pending.id : appActive;
    // The page of a gone thread stays up until the app itself moves (the sidebar, a new chat).
    if (goneId) { if (appActive !== goneFrom || (!tabById(goneId) && !gone.has(goneId))) hideGone(); else id = goneId; }
    // Parents first: they decide which tabs are closed groups and which thread is in whose group.
    learn(learned, rows);
    for (const [rid, info] of rows) {
      goneIds.delete(rid);
      if (gone.delete(rid) && rid === goneId) { hideGone(); id = active = appActive; }
      if (wsLabels) applyProjectState(rid, info.project);
      if (info.parent) learnedInfo.set(rid, { title: info.title, agent: info.agent });
      else if (info.top) learnedInfo.delete(rid);
    }
    if (wsLabels && session && !session.isBlank) {
      const fromApi = projectFromWebSession(session, projectNames);
      if (fromApi !== undefined) applyProjectState(session.id, fromApi);
    }
    kin = lineageFrom(rows, tree, tabs, learned); lineage = cutPromoted(kin, tabs);
    active = id; release();
    const draft = tabs.find(t => t.draft);
    if (draft && current && !blank && !group && lastActive === draft.id && !tabs.some(t => t !== draft && t.id === current)) {
      delete draft.draft; delete draft.draftProject; draft.id = current; draft.title = '';
    } else if (draft && draft.id !== current) {
      if (current && blank && !blocked(current)) draft.id = current;
      else tabs.splice(tabs.indexOf(draft), 1);
    } else if (!draft && current && blank && !blocked(current) && !pending) tabs.push({ id: current, title: '', draft: true });
    lastActive = current;
    for (const t of tabs) {
      if (t.draft) {
        // A draft can be reused. Trust only its current workspace, never the last menu choice.
        const project = wsLabels ? projectFromWebSession(session, projectNames) : null;
        // The workspace can arrive one refresh after the draft. Reveal it in a folded group.
        if (project?.name && (!t.draftProject?.name || project.key !== t.draftProject.key)) lastActiveRoot = scrolledTo = '';
        t.draftProject = project;
        t.status = '';
        continue;
      }
      if (isGroup(t.id) && groups.has(t.id) && gone.delete(t.id) && t.id === goneId) { hideGone(); id = active = appActive; }
      const info = tabInfo(t.id, rows, groups, session); if (!info) continue;
      t.title = info.title || t.title; if (info.agent && AGENT.test(info.agent)) t.agent = info.agent;
      t.status = info.status;
    }
    const make = r => {
      const info = tabInfo(r, rows, groups, session), t = { id: r, title: info?.title || '', status: info?.status || '' };
      if (info?.agent && AGENT.test(info.agent)) t.agent = info.agent;
      return t;
    };
    // A subthread opened from the sidebar (or a link) joins its main thread's group, which gets a
    // tab for the main thread if it has none.
    if (id && id === appActive && !blank && !blocked(id) && !tabs.some(t => t.id === id)) {
      tabs = insertTab(tabs, make(id), entries, lineage);
    }
    regroup(make);
    // Live subthreads known from the sidebar or thread tree, so main tabs carry their badge even
    // before any subthread is clicked open. Keep discovery order stable via `firstSeen`.
    const disc = discoverFrom(rows, tree, learnedInfo, kin, goneIds, goneId, overflowParents, nid => webInfo(nid, rows, session));
    discovered = stableDiscovered(disc, firstSeen);
    syncView();
    // The island opens only from the badge: the sidebar's expand and collapse of a row is not followed.
    render(); persist(); layout();
  }
  // A popped-out window asked to move its thread back: it becomes a tab here again and opens.
  // Only fresh requests count, so an old one left in the settings is never replayed.
  const taken = new Set();
  function takeBack(values) {
    const r = values?.[RETURN_KEY];
    if (!r || typeof r.id !== 'string' || !ID.test(r.id) || !(Math.abs(Date.now() - r.at) < 20000)) return;
    const key = r.id + '@' + r.at; if (taken.has(key)) return; taken.add(key);
    // Clear first: a main thread popped out a moment ago must get its tab back with its subthread.
    suppressed.clear();
    if (!tabs.some(t => t.id === r.id)) {
      const back = { id: r.id, title: typeof r.title === 'string' ? r.title.slice(0, 300) : '' };
      if (promotedOut.delete(r.id)) back.promoted = true;
      tabs = insertTab(tabs, back, entries, lineage);
      lineage = cutPromoted(kin, tabs);
      regroup(x => ({ id: x, title: '' }));
      syncView();
      persist();
    } else syncView();
    render(); layout(); go(r.id); schedule();
    try { window.focus(); } catch {}
  }
  // Throttle rather than debounce: a steady stream of mutations must not postpone the refresh forever.
  function schedule() { if (!timer) timer = setTimeout(refresh, 80); }
  const observer = new MutationObserver(ms => {
    for (const m of ms) {
      if (m.target === bar || bar.contains(m.target)) continue;
      // Streaming replies rewrite the conversation constantly; no sidebar row lives there.
      if (m.type === 'childList' && spaced?.contains(m.target)) continue;
      schedule(); return;
    }
  });
  // Codex desktop app: CodexHost's group rows and room page live in shadow roots, which the observer
  // above does not see into. Watch them for the room switching and for state changes, not for the
  // room's own messages streaming in.
  const groupWatch = new MutationObserver(schedule), watched = new WeakSet();
  function watchGroups() {
    for (const root of groupRoots()) if (!watched.has(root)) {
      watched.add(root);
      groupWatch.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected', 'data-group-status', 'title'] });
    }
    const page = groupSurface()?.shadowRoot;
    if (page && !watched.has(page)) { watched.add(page); groupWatch.observe(page, { subtree: true, attributes: true, attributeFilter: ['data-group-chat-page'] }); }
  }
  const unsubscribe = [];
  let shownPage = '';
  if (web) {
    unsubscribe.push(web.session.onChange(schedule));
    if (web.threads) unsubscribe.push(web.threads.watchTree(next => { tree = next; schedule(); }));
    unsubscribe.push(web.storage.onChange(takeBack));
    // Switching threads rebuilds the conversation column and drops the bar with it. Put it back in
    // the same task, before the next paint, so the conversation never jumps up and down.
    // The sidebar's thread tree: a parent expanded or collapsed, child rows added or removed.
    // Streaming replies send many batches: look the sidebar up once per batch, then only compare nodes.
    const placed = new MutationObserver(ms => {
      const sidebar = document.querySelector('[data-cx-region="sidebar"]');
      if (sidebar) for (const m of ms) if (sidebar.contains(m.target)) { schedule(); break; }
      if (!tabs.length) return;
      const at = webHost(), c = slot?.container;
      if (at && (!c?.isConnected || c.parentElement !== at.host || at.header && c.previousElementSibling !== at.header)) webLayout();
      // Opening a group chat swaps the main panel; pick it up without waiting for the next poll.
      const page = document.querySelector('[data-group-chat-page]')?.getAttribute('data-group-chat-page') || '';
      if (page !== shownPage) { shownPage = page; schedule(); }
    });
    placed.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-expanded', 'data-thread-parent'] });
    unsubscribe.push(() => placed.disconnect());
  } else {
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:[attr+'active',attr+'title',archiveAttr,'data-app-shell-active-page','data-sidebar-indicator']});
    if (ext?.sidebar?.observeRows) {
      unsubscribe.push(ext.sidebar.observeRows(rows => {
        if (disposed) return;
        for (const r of rows) {
          if (!r.isLocal || !r.threadId || !REAL_ID.test(r.threadId)) continue;
          extRowIds.set(r.element, r.threadId);
          if (r.draftId) clientToReal.set(r.draftId, r.threadId);
        }
        schedule();
      }));
    }
  }
  window.addEventListener('resize',layout,opts);
  // Picking a thread in the sidebar leaves a gone thread's page, even the thread already shown under it.
  if (web) document.addEventListener('click', e => {
    if (goneId && e.target.closest?.('[data-cx-region="sidebar"] [data-row-key]')) { hideGone(); active = appActive; render(); schedule(); }
  }, { capture: true, signal: abort.signal });
  window.addEventListener('popstate',schedule,opts);
  bar.addEventListener('click', e => {
    // A press that just closed the stash's own menu must not open it again.
    // Enter or Space (detail 0) always opens it.
    if (e.target.closest('.rt-stash')) {
      e.stopPropagation();
      const swallow = e.detail !== 0 && stashPressClosed; stashPressClosed = false;
      if (!swallow) stashMenu();
      return;
    }
    const pHead = e.target.closest('.rt-proj-head');
    if (pHead) { e.stopPropagation(); toggleProject(pHead.dataset.project); return; }
    const item = e.target.closest('.rt-item'); if (!item) return;
    if (e.target.closest('.rt-close')) { e.stopPropagation(); close(item.dataset.id); }
    else if (e.target.closest('.rt-kids')) { e.stopPropagation(); toggleGroup(item.dataset.id); }
    // Mouse presses were handled on pointerdown; this is Enter/Space on a focused tab.
    else if (e.detail === 0 && e.target.closest('.rt-open')) go(item.dataset.id);
  }, opts);
  // Drag to reorder, with pointer events rather than HTML drag and drop: no ghost image, the
  // tab follows the pointer, the others slide aside, and nothing can be dropped into the composer.
  // A tab must never stay stuck to the pointer, so a drag also ends when the release is missed:
  // the pointer comes back with no button down, pointer capture is lost, or the window loses focus.
  let drag = null;
  const settling = new Map();
  function settle(el, dx, syncWith) {
    if (!el.isConnected || !el.animate || Math.abs(dx) < 0.5) return;
    const animation = el.animate({ translate: [`${dx}px`, '0px'] },
      { duration: 240, easing: 'cubic-bezier(.22,1,.36,1)' });
    if (syncWith?.currentTime != null) animation.currentTime = syncWith.currentTime;
    settling.set(el, { animation, dx });
    animation.onfinish = animation.oncancel = () => {
      if (settling.get(el)?.animation !== animation) return;
      settling.delete(el);
      el.classList.remove('rt-lifted');
    };
  }
  function stopSettling(next) {
    // On a quick re-grab, let the neighbours start their next CSS transition where
    // their previous drop animation was interrupted.
    const carry = [];
    if (next && settling.size) {
      for (const [i, u] of next.units.entries()) {
        if (i === next.from) continue;
        for (const el of u.els) if (settling.has(el)) carry.push([el, getComputedStyle(el).translate]);
      }
    }
    const affected = next && new Set(next.items);
    for (const [el, { animation }] of settling) {
      // A drag inside a project or Row 2 must not snap its moving container into place.
      if (affected && !affected.has(el)) continue;
      settling.delete(el);
      animation.cancel();
      el.classList.remove('rt-lifted');
    }
    if (carry.length) {
      for (const [el, translate] of carry) el.style.translate = translate;
      void bar.offsetWidth;  // Commit the starting values before .rt-reordering enables transitions.
      next.to = -1;  // Retarget every neighbour even when the pointer hasn't crossed a midpoint.
    }
  }
  // An island tab dragged up over Row 1: a slot opens where it would land and follows the pointer,
  // the tabs around it make room, and a chip with the title is in hand. The slot is an unseen copy
  // of the tab, so it is as wide as the tab will be and nothing moves on release.
  let liftSlot = null;
  function liftEnter(d) {
    liftSlot = inertClone(d.item, 'rt-slot');
    liftSlot.classList.remove('rt-child', 'rt-nested', 'rt-lifted'); liftSlot.style.translate = '';
    const plan = liftPlan(projectBlocks, visibleHeads, prefs.groupByProject ? projectOf(d.id)?.key || '' : '');
    const box = plan.project ? projNodes.get(plan.project).wrap : list;
    const els = plan.units.map(u => u.key ? projNodes.get(u.key).wrap : nodes.get(u.ids[0]).item);
    const dir = getComputedStyle(list).direction === 'rtl' ? -1 : 1;
    slideRow(() => {
      // Measured with the slot at the end: the tabs already have the widths they keep, and the
      // places they take without it.
      box.append(liftSlot);
      const shift = box === list ? 0 : box.offsetLeft;
      d.lift = { plan, box, els, dir, at: els.length, mids: els.map(el => dir * (shift + el.offsetLeft + el.offsetWidth / 2)), width: liftSlot.offsetWidth };
      const at = liftAt(d);
      if (at !== d.lift.at) { d.lift.at = at; box.insertBefore(liftSlot, els[at]); }
      alignSub(true);
    });
  }
  function liftAt(d) {
    const x = d.x - list.getBoundingClientRect().left + list.scrollLeft;
    return slotAt(d.lift.mids, d.lift.dir * x - d.lift.width / 2);
  }
  function liftMove(d) {
    const at = liftAt(d); if (at === d.lift.at) return;
    d.lift.at = at;
    slideRow(() => { d.lift.box.insertBefore(liftSlot, d.lift.els[at] || null); alignSub(true); });
  }
  function liftLeave(d) {
    d.lift = null;
    slideRow(() => { liftSlot?.remove(); alignSub(true); });
  }
  bar.addEventListener('pointerdown', e => {
    if (drag) endDrag(true);  // the release of the previous press never arrived
    // Ctrl-click is a right-click on macOS: leave it to the contextmenu handler.
    if (e.button !== 0 || e.ctrlKey || e.target.closest('.rt-close, .rt-kids, .rt-proj-head')) return;
    const item = e.target.closest('.rt-item'), rowList = item?.closest('.rt-list'); if (!item || !rowList) return;
    // Select on press, as browsers do; dragging still works from here.
    const grabX = e.clientX - item.getBoundingClientRect().left;
    go(item.dataset.id);
    drag = { grabX, id: item.dataset.id, item, list: rowList, pointerId: e.pointerId, startX: e.clientX, x: e.clientX, startY: e.clientY, y: e.clientY, moved: false };
    // Capture from the press on, so the release reaches us wherever the pointer is let go.
    try { bar.setPointerCapture(e.pointerId); } catch {}
  }, opts);
  bar.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (!(e.buttons & 1)) return endDrag(true);
    drag.x = e.clientX; drag.y = e.clientY; drag.sx = e.screenX; drag.sy = e.screenY;
    // Only where a tab can be dragged out, or up to Row 1, does a vertical move start a drag.
    const can = { detach: !!popoutKind() && prefs.dragToPopout, lift: drag.list === subList && canPromote(drag.id) };
    const moved = can.detach || can.lift ? Math.hypot(drag.x - drag.startX, drag.y - drag.startY) : Math.abs(drag.x - drag.startX);
    if (!drag.moved) { if (moved < 5) return; startDrag(); if (!drag.moved) return; }
    if (can.detach || can.lift) zoneCheck(can);
    dragUpdate();
  }, opts);
  bar.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pointerId) endDrag(true); }, opts);
  bar.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.pointerId) endDrag(false); }, opts);
  bar.addEventListener('lostpointercapture', e => { if (drag && e.pointerId === drag.pointerId) endDrag(true); }, opts);
  // Fallback for a release that bypasses the list despite capture.
  window.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pointerId) endDrag(true); }, { capture: true, signal: abort.signal });
  document.addEventListener('keydown', e => {
    if (drag?.moved && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); endDrag(false); }
  }, { capture: true, signal: abort.signal });
  window.addEventListener('blur', () => drag && endDrag(false), opts);
  // Right-click opens a tab menu: tab actions first, then the app's own thread menu (rename, pin,
  // archive, ...). That menu is native, so it cannot take extra items; "对话选项…" opens it by
  // replaying the event on the thread's sidebar row, and the app shows it at the given coordinates.
  // CodexHost Web: the thread's row in the sidebar, under its project or in Recent; a visible one first.
  function webRow(id) {
    let fallback = null;
    for (const r of document.querySelectorAll('[data-cx-region="sidebar"] [data-row-key]')) {
      const key = r.getAttribute('data-row-key');
      if (!ROW_KEY.test(key) || key.replace(ROW_KEY, '') !== id) continue;
      if (r.getBoundingClientRect().width > 0) return r;
      fallback ??= r;
    }
    return fallback;
  }
  function rowOf(id) { return isGroup(id) ? groupRow(id) : web ? webRow(id) : rowFor(id, true); }
  function threadMenu(id, x, y) {
    const row = rowOf(id); if (!row) return;
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, view: window,
      clientX: x, clientY: y, screenX: window.screenX + x, screenY: window.screenY + y, button: 2, buttons: 2 }));
  }
  // Where focus returns when the menu closes: what had it before (the composer after a mouse
  // right-click, the tab after Shift+F10), else the tab the menu was for, else the selected tab.
  let menuFrom = null, projMenuSync = null;
  // Anchor menu transform-origin to the pointer/trigger point so it emerges from where clicked.
  function placeMenu(x, y) {
    menu.classList.remove('rt-menu-open');
    menu.setAttribute('role', 'menu');
    menu.hidden = false;
    // Layout size, not the box: the menu may still be scaled down from its last opening.
    const w = menu.offsetWidth || 180, h = menu.offsetHeight || 120;
    const left = Math.max(4, Math.min(x, innerWidth - w - 4));
    const top = Math.max(4, Math.min(y, innerHeight - h - 4));
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
    const ox = Math.max(8, Math.min(w - 8, Math.round(x - left)));
    const oy = Math.max(8, Math.min(h - 8, Math.round(y - top)));
    menu.style.transformOrigin = `${ox}px ${oy}px`;
    requestAnimationFrame(() => { if (!disposed && !menu.hidden) menu.classList.add('rt-menu-open'); });
  }
  function projectMenu(pKey, x, y) {
    hidePrefs(false);
    const blk = projectBlocks?.find(b => b.kind === 'project' && b.key === pKey);
    if (!blk) return;
    const from = menu.hidden ? document.activeElement : menuFrom?.el;
    menuFrom = { project: pKey, el: from };
    const current = projectColorFor(pKey, projectColors);
    const colorNames = {
      grey: str.colorGrey, blue: str.colorBlue, red: str.colorRed, yellow: str.colorYellow,
      green: str.colorGreen, pink: str.colorPink, purple: str.colorPurple, cyan: str.colorCyan, orange: str.colorOrange,
    };
    const swatches = document.createElement('div');
    swatches.className = 'rt-color-row';
    swatches.setAttribute('role', 'group');
    swatches.setAttribute('aria-label', str.projColor);
    for (const c of PROJECT_COLORS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rt-swatch';
      b.dataset.color = c;
      b.setAttribute('role', 'menuitemradio');
      b.setAttribute('aria-checked', String(c === current));
      b.setAttribute('aria-label', colorNames[c]);
      b.title = colorNames[c];
      b.tabIndex = -1;
      b.addEventListener('click', () => {
        if (!saveProjectColors(pKey, c)) return;
        for (const sw of swatches.querySelectorAll('.rt-swatch')) sw.setAttribute('aria-checked', String(sw.dataset.color === c));
        render(); layout();
      });
      swatches.append(b);
    }
    const hr = document.createElement('hr'); hr.setAttribute('role', 'separator');
    const mkBtn = (label, run) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.textContent = label;
      b.tabIndex = -1;
      b.addEventListener('click', () => {
        if (!menu.contains(b)) return;
        const back = menu.contains(document.activeElement), fromSnap = menuFrom;
        hideMenu();
        run();
        // Keep focus in the composer if the host moved it there.
        const focused = document.activeElement;
        if (back && (focused === document.body || !focused?.isConnected)) {
          menuFrom = fromSnap;
          restoreFocus();
        }
      });
      return b;
    };
    const newBtn = projectChatButton(pKey) && mkBtn(str.projMenuNewChat, () => {
      // The sidebar can remount while the menu is open. Never fall back to global New chat.
      const button = projectChatButton(pKey);
      if (!button) return;
      pending = null;
      if (goneId) hideGone();
      // CodexHost can reuse the draft already on screen, without a session change.
      if (collapsedProjects[pKey] && tabById(appActive)?.draft && projectOf(appActive)?.key === pKey) toggleProject(pKey);
      button.click();
    });
    const toggleBtn = mkBtn(blk.collapsed ? str.projMenuExpand : str.projMenuCollapse, () => toggleProject(pKey));
    const closeBtn = mkBtn(str.projMenuClose, () => {
      const liveBlk = projectBlocks?.find(b => b.kind === 'project' && b.key === pKey);
      if (!liveBlk) return;
      closeIds(closingProject(tabs, lineage, liveBlk.items.map(e => e.id)));
    });
    menu.replaceChildren(swatches, hr, ...(newBtn ? [newBtn] : []), toggleBtn, closeBtn);
    // Kept in step with the bar while open: another window may recolor, collapse or remove the group.
    projMenuSync = () => {
      const live = prefs.groupByProject && projectBlocks?.find(b => b.kind === 'project' && b.key === pKey);
      if (!live || !projNodes.get(pKey)?.head?.isConnected) {
        hideMenu(menu.contains(document.activeElement)); return;
      }
      if (newBtn) {
        const unavailable = !projectChatButton(pKey);
        // Disabling the focused item first would blur it and dismiss the entire menu.
        if (unavailable && document.activeElement === newBtn) toggleBtn.focus({ preventScroll: true });
        if (newBtn.disabled !== unavailable) newBtn.disabled = unavailable;
      }
      const now = projectColorFor(pKey, projectColors);
      // Writes only on change: the bar watches the page, so a needless write would re-render it again.
      for (const sw of swatches.querySelectorAll('.rt-swatch')) {
        const want = String(sw.dataset.color === now);
        if (sw.getAttribute('aria-checked') !== want) sw.setAttribute('aria-checked', want);
      }
      const label = live.collapsed ? str.projMenuExpand : str.projMenuCollapse;
      if (toggleBtn.textContent !== label) toggleBtn.textContent = label;
    };
    placeMenu(x, y);
    (swatches.querySelector('[aria-checked="true"]') || toggleBtn)?.focus();
  }
  // The subthreads not opened yet, from the island's stack. Picking one opens it in its Row 2 slot.
  function stashMenu() {
    hidePrefs(false);
    projMenuSync = null;
    const items = stashed(); if (!items.length) return;
    const from = menu.hidden ? document.activeElement : menuFrom?.el;
    menuFrom = { stash: true, root: subRoot, el: from && from !== document.body ? from : stashBtn };
    const head = document.createElement('div'); head.className = 'rt-menu-head'; head.setAttribute('role', 'presentation');
    head.textContent = fmt(str.stash, { n: items.length });
    menu.replaceChildren(head, ...items.map(stashItem));
    menu.dataset.kind = 'stash';
    const r = stashBtn.getBoundingClientRect();
    placeMenu(r.left, r.bottom + 6);
    stashBtn.setAttribute('aria-expanded', 'true');
    menu.querySelector('.rt-menu-thread')?.focus();
  }
  function stashItem(e) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'rt-menu-thread'; b.setAttribute('role', 'menuitem'); b.tabIndex = -1;
    b.dataset.id = e.id;
    // The harness logo leads the row, aligned with the text; the state sits on it as a small badge.
    const ico = document.createElement('span'); ico.className = 'rt-menu-ico'; ico.setAttribute('aria-hidden', 'true');
    const dot = document.createElement('span'); dot.className = 'rt-dot'; dot.hidden = true;
    ico.append(dot);
    const label = document.createElement('span'); label.className = 'rt-menu-label';
    b.append(ico, label);
    fillStashItem(b, e);
    b.addEventListener('click', () => {
      // The list may have changed since the menu was drawn: only open what still waits in the stack.
      const id = b.dataset.id, ok = stashed().some(x => x.id === id), back = menu.contains(document.activeElement);
      if (!ok) { hideMenu(true); return; }
      hideMenu(); go(id);
      if (back) nodes.get(id)?.open?.focus({ preventScroll: true });
    });
    return b;
  }
  function fillStashItem(b, e) {
    const title = e.tab.title || str.untitled, label = b.querySelector('.rt-menu-label'), dot = b.querySelector('.rt-dot');
    if (b.title !== title) b.title = title;
    if (label.textContent !== title) label.textContent = title;
    setDot(dot, e.tab.status || '');
    // Same logo as the stack, redrawn only when the harness (or its availability) changes.
    const want = prefs.showAgentIcons && e.tab.agent ? e.tab.agent : '';
    if (b.iconFor !== want || b.iconKind !== want) {
      const icon = threadIcon(e.tab.agent);
      const ico = b.querySelector('.rt-menu-ico');
      ico.querySelector('.rt-agent')?.remove(); ico.prepend(icon.el);
      b.iconFor = want; b.iconKind = icon.kind;
    }
  }
  // Bring an open stack menu up to date in place: titles, states and members by id, focus kept on
  // the same thread (or its neighbour when that one left the stack).
  function syncStashMenu(items) {
    const head = menu.querySelector('.rt-menu-head');
    const text = fmt(str.stash, { n: items.length });
    if (head && head.textContent !== text) head.textContent = text;
    const old = [...menu.querySelectorAll('.rt-menu-thread')], byId = new Map(old.map(b => [b.dataset.id, b]));
    const focused = document.activeElement, at = old.indexOf(focused);
    const next = items.map(e => { const b = byId.get(e.id); if (b) { fillStashItem(b, e); return b; } return stashItem(e); });
    if (next.length === old.length && next.every((b, i) => b === old[i])) return;
    // Moving or removing the focused item must not read as focus leaving the menu.
    syncingMenu = true;
    try {
      for (const b of old) if (!next.includes(b)) b.remove();
      let ref = head ? head.nextSibling : menu.firstChild;
      for (const b of next) { if (b !== ref) menu.insertBefore(b, ref); else ref = ref.nextSibling; }
      if (at >= 0) {
        const to = focused.isConnected ? focused : next[Math.min(at, next.length - 1)];
        if (to && document.activeElement !== to) to.focus({ preventScroll: true });
      }
    } finally { syncingMenu = false; }
  }
  function tabMenu(id, x, y) {
    hidePrefs(false);
    projMenuSync = null;
    const tab = tabById(id); if (!tab) return;
    const from = menu.hidden ? document.activeElement : menuFrom?.el;
    menuFrom = { id, el: from };
    const draft = !!tab.draft, hasRow = !draft && !!rowOf(id);
    // Close takes the tabs that hang from this one too; "others" keeps this tab's own group; "to the
    // right" goes by the tabs shown in the same row. Targets are worked out again when an item runs.
    const order = currentRowOrder(id), entry = entries.find(e => e.id === id), kids = entry?.head ? entry.kids : 0;
    const opened = !tab.discovered;
    // Between the island and Row 1: a subthread goes up right behind its main thread's tab, and back.
    const level = !entry?.head && canPromote(id) ? [str.toMain, () => promoteTab(id, { after: rootOf(id, lineage) }), true]
      : tab.promoted && kin.has(id) ? [str.toParent, () => demoteTab(id), true] : null;
    const actions = [
      [kids ? str.closeGroup : str.close, () => close(id), opened || id === goneId],
      [str.closeOthers, () => closeKind(id, 'others'), closing(tabs, lineage, id, 'others', order).size > 0],
      [str.closeRight, () => closeKind(id, 'right'), closing(tabs, lineage, id, 'right', order).size > 0],
      [str.closeAll, () => closeKind(id, 'all'), tabs.length > 0],
      null,
      ...kids ? [[fmt(entry.open ? str.subsHide : str.subsShow, { n: kids }), () => toggleGroup(id), true]] : [],
      ...level ? [level] : [], ...kids || level ? [null] : [],
      ...popoutKind() && !isGroup(id) ? [[str.newWindow, () => popout(id), canPop(tab)]] : [],
      // A new chat has no thread yet, so no thread menu either.
      ...draft ? [] : [!hasRow ? [str.noRow, null, false]
        // A room's menu (pin, rename, delete) opens at its sidebar row. In the Codex desktop app it
        // lives in CodexHost's shadow root, out of reach for the submenu handling, so the tab menu closes.
        : isGroup(id) && !web ? [str.groupOptions, () => threadMenu(id, x, y), true]
        : [isGroup(id) ? str.groupOptions : str.options, b => openThreadMenu(id, b), true, 'sub']],
    ];
    menu.replaceChildren(...actions.map(entry => {
      if (!entry) { const hr = document.createElement('hr'); hr.setAttribute('role', 'separator'); return hr; }
      const [label, run, enabled, kind] = entry;
      const b = document.createElement('button'); b.setAttribute('role', 'menuitem'); b.textContent = label; b.disabled = !enabled; b.tabIndex = -1;
      if (kind === 'sub') { b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); b.append(Object.assign(document.createElement('span'), { className: 'rt-chevron', textContent: '›' })); }
      if (run && kind === 'sub') {
        // macOS puts a native menu under the pointer when it is opened right after a mouse click,
        // whatever position is asked for. So it opens on hover only, as submenus do, and sits
        // beside the item. A press cancels the pending open; the next pointer move restarts it.
        let hover = 0;
        b.addEventListener('pointermove', () => { if (!hover) hover = setTimeout(() => { hover = 0; if (!nativeAt && b.isConnected) run(b); }, 120); });
        b.addEventListener('pointerleave', () => { clearTimeout(hover); hover = 0; });
        b.addEventListener('pointerdown', () => { clearTimeout(hover); hover = 0; });
        // Mouse clicks do nothing here; Enter or Space (a click with detail 0) still opens it.
        // The Web UI's menu is part of the page, so there a click opens it too.
        b.addEventListener('click', e => { if ((web || e.detail === 0) && !nativeAt) run(b); });
        b.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { e.preventDefault(); if (!nativeAt) run(b); } });
      }
      else if (run) b.addEventListener('click', () => {
        const back = menu.contains(document.activeElement), from = menuFrom;
        hideMenu(); run(); if (back) { menuFrom = from; restoreFocus(); }
      });
      return b;
    }));
    placeMenu(x, y);
    menu.querySelector('button:not(:disabled)')?.focus();
  }
  // The app's menu opens beside "对话选项…" like a submenu, and the tab menu stays up meanwhile.
  // A native menu takes all input while it is open, so the first pointer move the page sees
  // again means it has closed: then the tab menu closes too, unless the pointer is back on it.
  let nativeAt = 0;
  // CodexHost Web draws its thread menu in the page: `sub` is that menu while it is open. It closes
  // itself when an item is chosen, on Escape or on a click outside; the tab menu then closes too,
  // unless the pointer is on it. Moving to another item of the tab menu closes the thread menu.
  let sub = null, subWatch = 0;
  function openThreadMenu(id, b) {
    const m = menu.getBoundingClientRect(), r = b.getBoundingClientRect();
    b.setAttribute('aria-expanded', 'true'); b.classList.add('rt-expanded');
    nativeAt = performance.now();
    if (!web) return threadMenu(id, m.right + 2, r.top - 5);
    const before = new Set(document.querySelectorAll('[role="menu"]'));
    threadMenu(id, m.right + 2, r.top - 5);
    requestAnimationFrame(() => {
      if (disposed) return;
      sub = [...document.querySelectorAll('[role="menu"]')].find(el => el !== menu && !before.has(el)) || null;
      if (!sub) return nativeClosed();
      clearInterval(subWatch);
      subWatch = setInterval(() => {
        if (sub?.isConnected) return;
        // The thread menu had focus: give it back to the item that opened it, so keys work again.
        const opener = menu.querySelector('.rt-expanded');
        nativeClosed();
        if (!menu.matches(':hover')) hideMenu(true);
        else if (!menu.contains(document.activeElement)) opener?.focus({ preventScroll: true });
      }, 100);
    });
  }
  function closeSub() {
    if (sub?.isConnected) sub.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    nativeClosed();
  }
  function nativeClosed() {
    nativeAt = 0; sub = null; clearInterval(subWatch); clearTimeout(subLeave); subLeave = 0;
    menu.querySelector('.rt-expanded')?.classList.remove('rt-expanded');
    menu.querySelector('[aria-expanded="true"]')?.setAttribute('aria-expanded', 'false');
  }
  // Web: only resting on another item closes the thread menu. The menu's padding, its separators
  // and a quick pass over a neighbouring item on the way across do not.
  let subLeave = 0, overOther = false;
  document.addEventListener('pointermove', e => {
    if (web) {
      if (!sub) return;
      const item = menu.contains(e.target) ? e.target.closest('button') : null;
      overOther = !!item && !item.classList.contains('rt-expanded');
      if (!overOther) { clearTimeout(subLeave); subLeave = 0; }
      else if (!subLeave) subLeave = setTimeout(() => { subLeave = 0; if (overOther && sub) closeSub(); }, 250);
      return;
    }
    // Ignore moves that arrive before the app has had time to show its menu.
    if (!nativeAt || performance.now() - nativeAt < 200) return;
    nativeClosed();
    if (!menu.contains(e.target)) hideMenu();
  }, { capture: true, signal: abort.signal });
  function restoreFocus() {
    const from = menuFrom; menuFrom = null;
    const el = [from?.el, nodes.get(from?.id)?.open, projNodes.get(from?.project)?.head, bar.querySelector('.rt-active .rt-open'),
      bar.querySelector('.rt-ancestor-active .rt-open')]
      .find(e => e?.isConnected && e !== document.body && !menu.contains(e));
    el?.focus({ preventScroll: true });
  }
  function hideMenu(refocus = false) {
    if (menu.hidden) return;
    const back = refocus && menu.contains(document.activeElement);
    if (menuFrom?.stash) stashBtn.setAttribute('aria-expanded', 'false');
    delete menu.dataset.kind;
    if (sub) closeSub();
    menu.classList.remove('rt-menu-open');
    menu.hidden = true; menu.removeAttribute('role'); menu.replaceChildren(); nativeAt = 0; projMenuSync = null;
    if (back) restoreFocus(); else menuFrom = null;
  }
  // A press in the thread menu is left to it: it runs the item and closes, and the tab menu follows.
  document.addEventListener('pointerdown', e => {
    stashPressClosed = !menu.hidden && !!menuFrom?.stash && stashBtn.contains(e.target);
    if (!menu.contains(e.target) && !sub?.contains(e.target)) hideMenu();
  }, { capture: true, signal: abort.signal });
  // The app's native menu may take focus from the window: that blur must not close the tab menu.
  window.addEventListener('blur', () => { if (!nativeAt) hideMenu(); }, opts);
  window.addEventListener('resize', () => hideMenu(), opts);
  // Pressing an item must not move focus first: that would close the menu before the click lands.
  menu.addEventListener('mousedown', e => e.preventDefault(), opts);
  // Focus that leaves the menu some other way closes it, so it is never left open and unreachable.
  menu.addEventListener('focusout', e => { if (!menu.hidden && !nativeAt && !syncingMenu && !menu.contains(e.relatedTarget)) hideMenu(); }, opts);
  menu.addEventListener('keydown', e => {
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); hideMenu(true); return; }
    const swatches = [...menu.querySelectorAll('.rt-swatch:not(:disabled)')];
    const items = [...menu.querySelectorAll('button:not(.rt-swatch):not(:disabled)')];
    const activeEl = document.activeElement;
    const si = swatches.indexOf(activeEl);
    if (si >= 0) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault(); swatches[(si + (e.key === 'ArrowRight' ? 1 : swatches.length - 1)) % swatches.length]?.focus(); return;
      }
      if (e.key === 'ArrowDown') { e.preventDefault(); items[0]?.focus(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); items.at(-1)?.focus(); return; }
      if (e.key === 'Home') { e.preventDefault(); swatches[0]?.focus(); return; }
      if (e.key === 'End') { e.preventDefault(); swatches.at(-1)?.focus(); return; }
      return;
    }
    const i = items.indexOf(activeEl);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (swatches.length && i === items.length - 1) (swatches.find(s => s.getAttribute('aria-checked') === 'true') || swatches[0])?.focus();
      else items[(i + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (swatches.length && i <= 0) (swatches.find(s => s.getAttribute('aria-checked') === 'true') || swatches[0])?.focus();
      else items[(i + items.length - 1) % items.length]?.focus();
    } else if (e.key === 'Home') { e.preventDefault(); (swatches[0] || items[0])?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); items.at(-1)?.focus(); }
    // A long stack menu scrolls: keep the item that took focus in view.
    const now = document.activeElement;
    if (now !== activeEl && menu.contains(now)) now.scrollIntoView?.({ block: 'nearest' });
  }, opts);
  bar.addEventListener('contextmenu', e => {
    if (e.target.closest('.rt-stash')) { e.preventDefault(); e.stopPropagation(); if (menu.hidden && !stashPressClosed) stashMenu(); return; }
    const pHead = e.target.closest('.rt-proj-head');
    if (pHead) {
      e.preventDefault(); e.stopPropagation();
      if (!drag?.moved) projectMenu(pHead.dataset.project, e.clientX, e.clientY);
      return;
    }
    const item = e.target.closest('.rt-item'); if (!item) return;
    e.preventDefault(); e.stopPropagation();
    if (!drag?.moved) tabMenu(item.dataset.id, e.clientX, e.clientY);
  }, opts);
  // A drag moves a unit within its own row: when grouped by project, a grouped tab reorders within
  // its project (`subset`), while an ungrouped tab moves across all Row 1 top-level blocks (including
  // past project groups); a subthread tab moves with its shown descendants among siblings in Row 2.
  function rowDragPlan(d) {
    if (d.list === list && prefs.groupByProject && projectBlocks) {
      for (let i = 0; i < projectBlocks.length; i++) {
        const blk = projectBlocks[i];
        if (blk.kind === 'project') {
          const at = blk.items.findIndex(x => x.id === d.id);
          if (at >= 0) return { kind: 'subset', units: blk.items.map(x => [x.id]), from: at, lo: 0, hi: blk.items.length - 1 };
        } else if (blk.entry.id === d.id) {
          return {
            kind: 'move-one',
            units: projectBlocks.map(b => b.kind === 'project' ? b.items.map(x => x.id) : [b.entry.id]),
            from: i, lo: 0, hi: projectBlocks.length - 1,
            blockEls: projectBlocks.map(b => b.kind === 'project' ? projNodes.get(b.key)?.wrap : nodes.get(b.entry.id)?.item),
          };
        }
      }
      return null;
    }
    return dragPlan(entries, d.id, lineage);
  }
  function startDrag() {
    const d = drag, onScreen = id => { const it = nodes.get(id)?.item; return !!it && !it.classList.contains('rt-stashed'); };
    // In Row 2 the stacked (unopened) subthreads take no part: tabs trade places only with tabs on screen.
    const plan = d.list === subList ? visiblePlan(rowDragPlan(d), onScreen) : rowDragPlan(d);
    if (!plan || !d.item.isConnected) return;
    const style = getComputedStyle(d.item.parentElement);
    d.direction = style.direction === 'rtl' ? -1 : 1;
    const built = plan.units.map((ids, idx) => {
      const els = plan.blockEls ? [plan.blockEls[idx]].filter(Boolean) : ids.filter(onScreen).map(i => nodes.get(i).item);
      if (!els.length) return null;
      const left = Math.min(...els.map(el => el.offsetLeft)), right = Math.max(...els.map(el => el.offsetLeft + el.offsetWidth));
      return { els, left: d.direction === 1 ? left : -right, width: right - left };
    });
    if (built.some(u => !u)) return;
    d.moved = true; d.plan = plan; d.units = built;
    d.items = d.units.flatMap(u => u.els);
    if (d.list === list && subRoot) {
      d.sub = subAnchorLayout();
      if (d.sub) d.items.push(subBar);
    }
    d.from = d.to = plan.from;
    const u = d.units[d.from];
    d.els = u.els; d.width = u.width;
    // The margins around a project belong to the wrapper, not to a passing tab.
    const gap = parseFloat(style.columnGap);
    d.gap = Number.isFinite(gap) ? gap : unitGap(d.units, d.from, plan.lo, plan.hi);
    // A leading project has no start margin. Its end margin gives us the normal
    // spacing even while :first-child is in effect.
    const firstOther = plan.blockEls?.[d.from === 0 ? 1 : 0];
    d.projectMargin = firstOther?.classList.contains('rt-proj-group')
      ? parseFloat(getComputedStyle(firstOther).marginInlineEnd) || 0 : 0;
    d.scroll0 = d.list.scrollLeft;
    // The titlebar is a window drag region: the system takes mouse events over it, and a
    // release there would never reach the page. Switch drag regions off until the drop.
    dom.mark(document.documentElement, 'dragging');
    stopSettling(d);
    const parent = d.item.parentElement;
    if (settling.has(parent)) d.movingParent = parent;
    // A group that just opened stops fading in: the lifted tabs must show at full strength.
    for (const p of projNodes.values()) if (p.enterTimer) { clearTimeout(p.enterTimer); p.enterTimer = 0; p.wrap.classList.remove('rt-proj-entering'); }
    for (const el of d.els) el.classList.add('rt-lifted');
    bar.classList.add('rt-reordering');
    // A quick re-grab can catch a tab between slots. Keep the same point under the pointer.
    d.startX = d.item.getBoundingClientRect().left + d.grabX - parentTranslation(d);
    const edge = 36, step = () => {
      if (drag !== d) return;
      const box = d.lift ? list : d.list, r = box.getBoundingClientRect();
      const v = d.x < r.left + edge ? -(r.left + edge - d.x) : d.x > r.right - edge ? d.x - (r.right - edge) : 0;
      const scrolling = v && box.scrollWidth > box.clientWidth;
      if (scrolling) box.scrollLeft += Math.max(-14, Math.min(14, v / 2.5));
      if (scrolling || d.movingParent) dragUpdate();
      if (scrolling && d.lift) alignSub(true);
      // Selection can change between the press and the drag threshold. Follow the
      // actual slide of the other tab or its project, even with the pointer at rest.
      if (d.sub && d.id !== d.sub.root) {
        followIsland(d.sub, d.sub.headEl.getBoundingClientRect().left - d.sub.left);
      }
      d.raf = requestAnimationFrame(step);
    };
    d.raf = requestAnimationFrame(step);
  }
  // A tab dragged well above or below the bar is about to leave it: the others slide back, and a
  // chip with its title follows the pointer. Releasing there opens the thread in a new window.
  // An island tab over Row 1 gets the same chip, and a slot in the row instead of a window.
  function zoneCheck(can) {
    const d = drag, r = bar.getBoundingClientRect(), was = d.zone || '';
    const zone = dragZone(d.y, { top: r.top, bottom: r.bottom, island: d.list === subList ? subBar.getBoundingClientRect().bottom : 0 }, can, was);
    if (zone !== was) {
      d.zone = zone; d.out = zone === 'out';
      if (was === 'lift') liftLeave(d);
      if (zone === 'lift') liftEnter(d);
      bar.classList.toggle('rt-detaching', !!zone);
      if (zone) {
        const tab = tabById(d.id), logo = prefs.showAgentIcons ? agentIcon(tab?.agent) : null;
        ghost.replaceChildren(...(logo ? [logo] : []), Object.assign(document.createElement('span'), { textContent: tab?.title || str.untitled }));
      }
      ghost.hidden = !zone;
    }
    if (zone) ghost.style.transform = `translate(${Math.round(d.x + 12)}px, ${Math.round(d.y + 8)}px)`;
  }
  // The pointer is in viewport coordinates, but the drag limits move with the container.
  function parentTranslation(d) {
    if (!d.movingParent) return 0;
    if (!settling.has(d.movingParent)) { d.movingParent = null; return 0; }
    return parseFloat(getComputedStyle(d.movingParent).translate) || 0;
  }
  function dragUpdate() {
    const d = drag;
    if (d.out || d.lift) {
      if (d.lift) liftMove(d);
      for (const el of d.items) el.style.translate = '';
      if (d.sub) subBar.style.setProperty('--rt-sub-tether', `${d.sub.tether}px`);
      d.to = d.from;
      return;
    }
    const scroll = d.list.scrollLeft - d.scroll0;
    const parentX = parentTranslation(d);
    const { dx, to } = dragPreview(d.units, d.plan, d.direction * (d.x - d.startX + scroll - parentX));
    const move = d.direction * dx;
    for (const el of d.els) el.style.translate = `${move}px`;
    // The island sits outside the scrolling list: it follows its parent tab, and the drop
    // refresh commits its new place.
    if (d.sub && d.id === d.sub.root) followIsland(d.sub, move + parentX - scroll);
    if (to === d.to) return;
    d.to = to;
    const shift = d.width + d.gap;
    // Gaining or losing the leading margin shifts the rest of the row as well.
    const margin = ((to === 0) - (d.from === 0)) * d.projectMargin;
    d.units.forEach((u, k) => {
      if (k === d.from) return;
      const crossed = d.from < k && k <= to ? -shift : to <= k && k < d.from ? shift : 0;
      const s = d.direction * (crossed + margin);
      for (const el of u.els) el.style.translate = s ? `${s}px` : '';
    });
  }
  function endDrag(commit) {
    const d = drag; drag = null;
    if (!d) return;
    // Clear `drag` first: releasing capture fires lostpointercapture, which must find nothing to end.
    try { bar.releasePointerCapture(d.pointerId); } catch {}
    if (!d.moved) return;
    cancelAnimationFrame(d.raf);
    // Released off the bar: put the tab back, then open it in its own window.
    const detach = d.out && commit; d.out = false;
    if (detach) commit = false;
    bar.classList.remove('rt-detaching'); ghost.hidden = true;
    unmark(document.documentElement, 'dragging');
    // Let go over Row 1: the slot becomes the tab. Cancelled there: the row closes up again.
    const lift = d.lift, landing = lift && commit ? { to: liftTarget(lift.plan, lift.at), left: liftSlot.getBoundingClientRect().left } : null;
    if (lift && !landing) liftLeave(d);
    const moved = commit && d.to !== d.from;
    // A neighbour may still be sliding. Record each unit as painted, including project
    // wrappers (never their children too) and each member of a Row 2 subtree.
    const before = d.items.map(el => el.getBoundingClientRect().left);
    if (moved) {
      if (d.plan.kind === 'member') {
        const res = dropMember(tabs, viewTabs, lineage, d.plan, d.to, subOrder);
        tabs = res.tabs; subOrder = res.subOrder;
      } else {
        tabs = arrange(applyDrop(tabs, lineage, d.plan, d.to), lineage);
      }
    }
    // Only .rt-reordering transitions translate. Remove it before clearing the preview
    // so the one refresh below measures the final slots without any residual motion.
    bar.classList.remove('rt-reordering');
    for (const el of d.items) el.style.translate = '';
    if (landing) {
      for (const el of d.els) el.classList.remove('rt-lifted');
      return promoteTab(d.id, landing.to, landing.left);
    }
    lastSubPlace = '';  // The preview moved the tether: let the refresh write the island's place again.
    refresh();
    if (!detach && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      const offsets = d.items.map((el, i) => before[i] - el.getBoundingClientRect().left);
      d.items.forEach((el, i) => {
        if (el === subBar && d.sub.root !== subRoot) return;
        settle(el, offsets[i]);
      });
    }
    for (const el of d.els) if (!settling.has(el)) el.classList.remove('rt-lifted');
    if (detach) popout(d.id, { x: d.sx, y: d.sy });
  }
  bar.addEventListener('auxclick', e => {
    const item = e.target.closest('.rt-item');
    if (item && e.button === 1) { e.preventDefault(); close(item.dataset.id); }
  }, opts);
  // Keep the island under its parent tab when Row 1 scrolls horizontally.
  list.addEventListener('scroll', alignSub, { passive: true, signal: abort.signal });
  // The scrollbar is hidden, so let a vertical mouse wheel scroll whichever row the pointer is over.
  for (const box of [list, subList]) box.addEventListener('wheel', e => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || box.scrollWidth <= box.clientWidth) return;
    e.preventDefault(); box.scrollLeft += e.deltaY;
  }, { passive: false, signal: abort.signal });
  // Avoid rebinding the app's default Cmd+W: closing a tab has an explicit control.
  // Cmd+1-8 pick a position, Cmd+9 the last tab, as in browsers.
  // The app's own dialogs and menus get the keys first: CodexHost's settings, where shortcuts are
  // recorded, and any modal or open menu. The tab menu is ours and does not count.
  const MODAL = '[role="dialog"][aria-modal="true"], [role="menu"], [data-menu-popup], [data-shortcut-modal]';
  function appModalOpen() {
    if (!prefsEl.hidden) return true;
    for (const el of document.querySelectorAll(MODAL)) {
      if (el === menu || menu.contains(el) || el === prefsEl || prefsEl.contains(el) || bar.contains(el)) continue;
      if (el.checkVisibility ? el.checkVisibility() : el.getClientRects().length) return true;
    }
    return false;
  }
  function tabKey(e) {
    const primary = isMac ? e.metaKey : e.ctrlKey, secondary = isMac ? e.ctrlKey : e.metaKey;
    if (!prefs.shortcuts || bar.hidden || e.defaultPrevented || e.isComposing || e.altKey || !primary || secondary || e.shiftKey) return;
    // e.code, not e.key: keyboard layouts that put symbols on the digit row still switch tabs.
    const digit = /^Digit([1-9])$/.exec(e.code)?.[1] || (/^[1-9]$/.test(e.key) ? e.key : ''); if (!digit) return;
    if (appModalOpen()) return;
    // Positions count the visible main tabs in Row 1 in on-screen order.
    const id = shortcutTarget(visibleHeads, digit);
    if (id) { e.preventDefault(); if (!web) e.stopImmediatePropagation(); go(id); }
  }
  // CodexHost (Web UI and its desktop app) has a configurable shortcut registry and a native menu
  // bar. Listen after it, in the bubble phase on window, and leave every key it took (or a shortcut
  // being recorded) alone. The Codex desktop app binds nothing to ⌘1–⌘9 that we must yield to.
  if (web) window.addEventListener('keydown', tabKey, opts);
  else document.addEventListener('keydown', tabKey, { capture: true, signal: abort.signal });
  function focusTab(el) {
    if (!el) return;
    const box = el === stashBtn ? subList : el.closest('.rt-list'); if (!box) return;
    for (const b of box.querySelectorAll('.rt-open')) b.tabIndex = b === el ? 0 : -1;
    if (box === subList) stashBtn.tabIndex = el === stashBtn ? 0 : -1;
    el.focus();
  }
  // Row 2's keyboard stops: the stack (when it shows), then the subthread tabs on screen.
  function subStops() {
    const tabsShown = Array.from(subList.querySelectorAll('.rt-open')).filter(b => !b.closest('.rt-item')?.classList.contains('rt-stashed'));
    return stashBtn.hidden ? tabsShown : [stashBtn, ...tabsShown];
  }
  function subEntry() {
    const stops = subStops();
    return stops.find(b => b !== stashBtn && b.closest('.rt-item')?.classList.contains('rt-active')) || stops.find(b => b !== stashBtn) || stops[0];
  }
  bar.addEventListener('keydown', e => {
    const focused = document.activeElement, rowList = focused === stashBtn ? subList : focused?.closest?.('.rt-list');
    if (focused?.classList?.contains('rt-proj-head')) {
      if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
        e.preventDefault(); const r = focused.getBoundingClientRect(); projectMenu(focused.dataset.project, r.left, r.bottom); return;
      }
      return;
    }
    if (!rowList || !(focused === stashBtn || focused.classList.contains('rt-open'))) return;
    const buttons = rowList === subList ? subStops() : Array.from(rowList.querySelectorAll('.rt-open'));
    const i = buttons.indexOf(focused); if (i < 0) return;
    let next;
    if (e.key === 'ArrowRight') next = (i + 1) % buttons.length;
    if (e.key === 'ArrowLeft') next = (i + buttons.length - 1) % buttons.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = buttons.length - 1;
    if (next != null) { e.preventDefault(); focusTab(buttons[next]); return; }
    if (focused === stashBtn) {
      if (e.key === 'ArrowDown') { e.preventDefault(); stashMenu(); return; }
      if (e.key !== 'ArrowUp') return;
    }
    if (e.key === 'ArrowDown' && rowList === list && !subBar.hidden && focused.dataset.id === subRoot) {
      e.preventDefault(); focusTab(subEntry()); return;
    }
    if (e.key === 'ArrowUp' && rowList === subList && subRoot) {
      const target = subAnchorEl(true);
      if (target) { e.preventDefault(); if (target.classList.contains('rt-open')) focusTab(target); else target.focus(); }
      return;
    }
    if (e.key === 'Delete') { e.preventDefault(); close(focused.dataset.id); }
    if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
      e.preventDefault(); const r = focused.getBoundingClientRect(); tabMenu(focused.dataset.id, r.left, r.bottom);
    }
  }, opts);
  const interval = setInterval(refresh,1500);
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (drag) cancelAnimationFrame(drag.raf); drag = null; liftSlot?.remove();
    stopSettling();
    for (const p of projNodes.values()) clearTimeout(p.enterTimer);
    clearInterval(interval); clearInterval(subWatch); clearTimeout(timer); dropIslandOut(); islandIn?.cancel(); for (const k of [...projMotion.keys()]) dropProjMotion(k);
    observer.disconnect(); groupWatch.disconnect(); langWatch.disconnect(); toneWatch.disconnect(); resized.disconnect(); abort.abort();
    for (const stop of unsubscribe) try { stop(); } catch {}
    unmark(document.documentElement, 'dragging'); unmark(spaced, 'space');
    hideGone(); hidePrefs(false); hideNotice(); bar.remove(); menu.remove(); ghost.remove(); prefsEl.remove(); noticeEl.remove(); style?.remove(); slot?.dispose(); overlay?.dispose();
    (ext || web)?.signal.removeEventListener('abort', dispose);
    if (window.__ruoyuTabs === instance) delete window.__ruoyuTabs;
  }
  const instance = { host: ext ? 'codexhost' : web ? 'codexhost-web' : 'injector', dispose };
  window.__ruoyuTabs = instance;
  (ext || web)?.signal.addEventListener('abort', dispose, { once: true });
  refresh();
  return dispose;
})
