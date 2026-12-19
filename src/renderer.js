/* Independent implementation inspired by codexplusplus-horizontal-tabs. */
// Three loaders run this function. The standalone injector (src/inject.py) passes the stylesheet in
// `css`. The CodexHost extension passes its extension API: `ext` in the Codex desktop app
// (codexhost/activate.js), `web` in CodexHost's own Web UI and desktop shell (codexhost/web.mjs).
// CodexHost then installs the stylesheet itself and removes everything when the extension is off.
// In the Codex desktop app the bar reads the sidebar's DOM; in CodexHost Web it reads the
// extension API (active session, thread tree) and does not touch the sidebar at all.
(function installTabs(navigate, options) {
  'use strict';
  const { css, ext, web } = options || {};
  // When the CodexHost extension runs the bar, the standalone injector leaves it alone.
  if (!ext && !web && window.__ruoyuTabs?.host === 'codexhost') return;
  window.__ruoyuTabs?.dispose();
  // Only the main window gets a tab bar; overlays and windows opened on a single route do not.
  if (!web && new URL(location.href).searchParams.has('initialRoute')) return;
  const store = localStorage;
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
    back.addEventListener('click', async () => {
      const session = web.session.getActive(); if (!session || session.isBlank) return;
      back.disabled = true;
      try { await web.storage.set({ [RETURN_KEY]: { id: session.id, title: session.title || '', at: Date.now() } }); }
      catch { back.disabled = false; return; }
      // A window from CodexHost's desktop app is closed by the extension's backend, which also brings
      // the main window forward. A browser popup closes itself.
      const r = await web.backend.invoke('windows/return', { threadId: session.id }).catch(() => null);
      if (!r?.ok) window.close();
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
      clearTimeout(reveal); domWatch.disconnect(); langWatch.disconnect();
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
  // UI strings follow the app's own language: it sets <html lang> from the language chosen in
  // its settings. Languages without a table here fall back to English.
  // Keys: bar, add, closeTip, closeLabel, untitled, close, closeOthers, closeRight, options, noRow, newWindow, moveBack,
  // archivedTitle, deletedTitle, archivedNote, deletedNote, unarchive, unarchiveFailed, groupOptions, groupDeleted,
  // closeAll, closeGroup, subsShow, subsHide, subOf. {n} and {t} are filled in by fmt().
  const STRINGS = {
    en: ['Open threads', 'New chat', 'Close tab (the thread is kept)', 'Close tab: ', 'Untitled thread', 'Close tab', 'Close other tabs', 'Close tabs to the right', 'Thread options…', 'Not in the sidebar', 'Open in new window', 'Move back to main window', 'This thread was archived', 'This thread was deleted', 'Archived threads stay out of the sidebar. Unarchive it to pick up where you left off.', 'It can’t be opened anymore. You can close this tab.', 'Unarchive and open', 'Couldn’t unarchive it. Try again.', 'Group chat options…', 'This group chat was deleted', 'Close all tabs', 'Close tab and its subthreads', 'Show subthreads ({n})', 'Hide subthreads ({n})', 'Subthread of {t}'],
    'zh-CN': ['打开的对话', '新建对话', '关闭标签（不会删除对话）', '关闭标签：', '未命名对话', '关闭标签', '关闭其他标签', '关闭右侧标签', '对话选项…', '侧栏里没有这个对话', '在新窗口中打开', '放回主窗口', '这个对话已归档', '这个对话已被删除', '归档的对话不会出现在侧栏里。取消归档就能接着聊。', '它已经打不开了，可以关掉这个标签。', '取消归档并打开', '取消归档没成功，再试一次。', '群聊选项…', '这个群聊已被删除', '关闭所有标签', '关闭标签及其子对话', '展开子对话（{n}）', '收起子对话（{n}）', '{t} 的子对话'],
    'zh-TW': ['已開啟的對話', '新增對話', '關閉分頁（不會刪除對話）', '關閉分頁：', '未命名對話', '關閉分頁', '關閉其他分頁', '關閉右側分頁', '對話選項…', '側邊欄裡沒有這個對話', '在新視窗中開啟', '放回主視窗', '這個對話已歸檔', '這個對話已被刪除', '歸檔的對話不會出現在側邊欄。取消歸檔就能接著聊。', '它已經打不開了，可以關掉這個分頁。', '取消歸檔並開啟', '取消歸檔沒有成功，請再試一次。', '群聊選項…', '這個群聊已被刪除', '關閉所有分頁', '關閉分頁及其子對話', '展開子對話（{n}）', '收合子對話（{n}）', '{t} 的子對話'],
    ja: ['開いているスレッド', '新しいチャット', 'タブを閉じる（スレッドは削除されません）', 'タブを閉じる：', '無題のスレッド', 'タブを閉じる', '他のタブを閉じる', '右側のタブを閉じる', 'スレッドのオプション…', 'サイドバーにありません', '新しいウインドウで開く', 'メインウインドウに戻す', 'このスレッドはアーカイブされています', 'このスレッドは削除されました', 'アーカイブしたスレッドはサイドバーに表示されません。アーカイブを解除すると続きから再開できます。', 'もう開けません。このタブは閉じてかまいません。', 'アーカイブを解除して開く', 'アーカイブを解除できませんでした。もう一度お試しください。', 'グループチャットのオプション…', 'このグループチャットは削除されました', 'すべてのタブを閉じる', 'タブとサブスレッドを閉じる', 'サブスレッドを表示（{n}）', 'サブスレッドを隠す（{n}）', '{t} のサブスレッド'],
    ko: ['열린 스레드', '새 채팅', '탭 닫기(스레드는 삭제되지 않음)', '탭 닫기: ', '제목 없는 스레드', '탭 닫기', '다른 탭 닫기', '오른쪽 탭 닫기', '스레드 옵션…', '사이드바에 없음', '새 창에서 열기', '메인 창으로 되돌리기', '보관된 스레드입니다', '삭제된 스레드입니다', '보관된 스레드는 사이드바에 표시되지 않습니다. 보관을 해제하면 이어서 대화할 수 있습니다.', '더 이상 열 수 없습니다. 이 탭은 닫아도 됩니다.', '보관 해제 후 열기', '보관을 해제하지 못했습니다. 다시 시도해 주세요.', '그룹 채팅 옵션…', '삭제된 그룹 채팅입니다', '모든 탭 닫기', '탭과 하위 스레드 닫기', '하위 스레드 보기({n})', '하위 스레드 숨기기({n})', '{t}의 하위 스레드'],
    es: ['Conversaciones abiertas', 'Nuevo chat', 'Cerrar pestaña (la conversación no se elimina)', 'Cerrar pestaña: ', 'Conversación sin título', 'Cerrar pestaña', 'Cerrar las demás pestañas', 'Cerrar pestañas a la derecha', 'Opciones de la conversación…', 'No está en la barra lateral', 'Abrir en una ventana nueva', 'Devolver a la ventana principal', 'Esta conversación está archivada', 'Esta conversación se eliminó', 'Las conversaciones archivadas no aparecen en la barra lateral. Desarchívala para seguir donde la dejaste.', 'Ya no se puede abrir. Puedes cerrar esta pestaña.', 'Desarchivar y abrir', 'No se pudo desarchivar. Inténtalo de nuevo.', 'Opciones del chat grupal…', 'Este chat grupal se eliminó', 'Cerrar todas las pestañas', 'Cerrar la pestaña y sus subconversaciones', 'Mostrar subconversaciones ({n})', 'Ocultar subconversaciones ({n})', 'Subconversación de {t}'],
    fr: ['Conversations ouvertes', 'Nouveau chat', 'Fermer l’onglet (la conversation est conservée)', 'Fermer l’onglet : ', 'Conversation sans titre', 'Fermer l’onglet', 'Fermer les autres onglets', 'Fermer les onglets à droite', 'Options de la conversation…', 'Absente de la barre latérale', 'Ouvrir dans une nouvelle fenêtre', 'Remettre dans la fenêtre principale', 'Cette conversation est archivée', 'Cette conversation a été supprimée', 'Les conversations archivées n’apparaissent plus dans la barre latérale. Désarchivez-la pour reprendre là où vous en étiez.', 'Elle ne peut plus être ouverte. Vous pouvez fermer cet onglet.', 'Désarchiver et ouvrir', 'Impossible de la désarchiver. Réessayez.', 'Options du chat de groupe…', 'Ce chat de groupe a été supprimé', 'Fermer tous les onglets', 'Fermer l’onglet et ses sous-conversations', 'Afficher les sous-conversations ({n})', 'Masquer les sous-conversations ({n})', 'Sous-conversation de {t}'],
    de: ['Geöffnete Threads', 'Neuer Chat', 'Tab schließen (Thread bleibt erhalten)', 'Tab schließen: ', 'Unbenannter Thread', 'Tab schließen', 'Andere Tabs schließen', 'Tabs rechts schließen', 'Thread-Optionen…', 'Nicht in der Seitenleiste', 'In neuem Fenster öffnen', 'Zurück ins Hauptfenster', 'Dieser Thread ist archiviert', 'Dieser Thread wurde gelöscht', 'Archivierte Threads erscheinen nicht in der Seitenleiste. Hol ihn aus dem Archiv, um weiterzumachen.', 'Er lässt sich nicht mehr öffnen. Du kannst diesen Tab schließen.', 'Aus dem Archiv holen und öffnen', 'Das hat nicht geklappt. Versuch es noch einmal.', 'Gruppenchat-Optionen…', 'Dieser Gruppenchat wurde gelöscht', 'Alle Tabs schließen', 'Tab und seine Unter-Threads schließen', 'Unter-Threads anzeigen ({n})', 'Unter-Threads ausblenden ({n})', 'Unter-Thread von {t}'],
    it: ['Conversazioni aperte', 'Nuova chat', 'Chiudi scheda (la conversazione resta)', 'Chiudi scheda: ', 'Conversazione senza titolo', 'Chiudi scheda', 'Chiudi le altre schede', 'Chiudi le schede a destra', 'Opzioni conversazione…', 'Non presente nella barra laterale', 'Apri in una nuova finestra', 'Riporta nella finestra principale', 'Questa conversazione è archiviata', 'Questa conversazione è stata eliminata', 'Le conversazioni archiviate non compaiono nella barra laterale. Ripristinala per riprendere da dove eri rimasto.', 'Non si può più aprire. Puoi chiudere questa scheda.', 'Ripristina e apri', 'Ripristino non riuscito. Riprova.', 'Opzioni chat di gruppo…', 'Questa chat di gruppo è stata eliminata', 'Chiudi tutte le schede', 'Chiudi la scheda e le sue sottoconversazioni', 'Mostra sottoconversazioni ({n})', 'Nascondi sottoconversazioni ({n})', 'Sottoconversazione di {t}'],
    pt: ['Conversas abertas', 'Novo chat', 'Fechar aba (a conversa não é excluída)', 'Fechar aba: ', 'Conversa sem título', 'Fechar aba', 'Fechar outras abas', 'Fechar abas à direita', 'Opções da conversa…', 'Não está na barra lateral', 'Abrir em nova janela', 'Voltar para a janela principal', 'Esta conversa está arquivada', 'Esta conversa foi excluída', 'Conversas arquivadas não aparecem na barra lateral. Desarquive para continuar de onde parou.', 'Ela não pode mais ser aberta. Você pode fechar esta aba.', 'Desarquivar e abrir', 'Não foi possível desarquivar. Tente de novo.', 'Opções do chat em grupo…', 'Este chat em grupo foi excluído', 'Fechar todas as abas', 'Fechar aba e suas subconversas', 'Mostrar subconversas ({n})', 'Ocultar subconversas ({n})', 'Subconversa de {t}'],
    'pt-PT': ['Conversas abertas', 'Novo chat', 'Fechar separador (a conversa não é eliminada)', 'Fechar separador: ', 'Conversa sem título', 'Fechar separador', 'Fechar os outros separadores', 'Fechar separadores à direita', 'Opções da conversa…', 'Não está na barra lateral', 'Abrir numa nova janela', 'Voltar à janela principal', 'Esta conversa está arquivada', 'Esta conversa foi eliminada', 'As conversas arquivadas não aparecem na barra lateral. Desarquive-a para continuar onde parou.', 'Já não pode ser aberta. Pode fechar este separador.', 'Desarquivar e abrir', 'Não foi possível desarquivar. Tente novamente.', 'Opções do chat de grupo…', 'Este chat de grupo foi eliminado', 'Fechar todos os separadores', 'Fechar separador e as suas subconversas', 'Mostrar subconversas ({n})', 'Ocultar subconversas ({n})', 'Subconversa de {t}'],
    nl: ['Geopende gesprekken', 'Nieuwe chat', 'Tabblad sluiten (gesprek blijft bewaard)', 'Tabblad sluiten: ', 'Naamloos gesprek', 'Tabblad sluiten', 'Andere tabbladen sluiten', 'Tabbladen rechts sluiten', 'Gespreksopties…', 'Niet in de zijbalk', 'Openen in nieuw venster', 'Terug naar hoofdvenster', 'Dit gesprek is gearchiveerd', 'Dit gesprek is verwijderd', 'Gearchiveerde gesprekken staan niet in de zijbalk. Haal het uit het archief om verder te gaan.', 'Het kan niet meer worden geopend. Je kunt dit tabblad sluiten.', 'Uit archief halen en openen', 'Dat lukte niet. Probeer het opnieuw.', 'Groepschatopties…', 'Deze groepschat is verwijderd', 'Alle tabbladen sluiten', 'Tabblad en subgesprekken sluiten', 'Subgesprekken tonen ({n})', 'Subgesprekken verbergen ({n})', 'Subgesprek van {t}'],
    pl: ['Otwarte wątki', 'Nowy czat', 'Zamknij kartę (wątek pozostaje)', 'Zamknij kartę: ', 'Wątek bez tytułu', 'Zamknij kartę', 'Zamknij pozostałe karty', 'Zamknij karty po prawej', 'Opcje wątku…', 'Brak na pasku bocznym', 'Otwórz w nowym oknie', 'Przenieś do głównego okna', 'Ten wątek jest zarchiwizowany', 'Ten wątek został usunięty', 'Zarchiwizowane wątki nie pojawiają się na pasku bocznym. Przywróć go z archiwum, aby kontynuować.', 'Nie można go już otworzyć. Możesz zamknąć tę kartę.', 'Przywróć i otwórz', 'Nie udało się przywrócić. Spróbuj ponownie.', 'Opcje czatu grupowego…', 'Ten czat grupowy został usunięty', 'Zamknij wszystkie karty', 'Zamknij kartę i jej podwątki', 'Pokaż podwątki ({n})', 'Ukryj podwątki ({n})', 'Podwątek: {t}'],
    ru: ['Открытые чаты', 'Новый чат', 'Закрыть вкладку (чат не удаляется)', 'Закрыть вкладку: ', 'Чат без названия', 'Закрыть вкладку', 'Закрыть другие вкладки', 'Закрыть вкладки справа', 'Параметры чата…', 'Нет на боковой панели', 'Открыть в новом окне', 'Вернуть в главное окно', 'Этот чат в архиве', 'Этот чат удалён', 'Архивные чаты не показываются на боковой панели. Верните его из архива, чтобы продолжить.', 'Его больше нельзя открыть. Эту вкладку можно закрыть.', 'Вернуть из архива и открыть', 'Не получилось вернуть из архива. Попробуйте ещё раз.', 'Параметры группового чата…', 'Этот групповой чат удалён', 'Закрыть все вкладки', 'Закрыть вкладку и её подчаты', 'Показать подчаты ({n})', 'Скрыть подчаты ({n})', 'Подчат: {t}'],
    uk: ['Відкриті чати', 'Новий чат', 'Закрити вкладку (чат не видаляється)', 'Закрити вкладку: ', 'Чат без назви', 'Закрити вкладку', 'Закрити інші вкладки', 'Закрити вкладки праворуч', 'Параметри чату…', 'Немає на бічній панелі', 'Відкрити в новому вікні', 'Повернути в головне вікно', 'Цей чат в архіві', 'Цей чат видалено', 'Архівні чати не показуються на бічній панелі. Поверніть його з архіву, щоб продовжити.', 'Його більше не можна відкрити. Цю вкладку можна закрити.', 'Повернути з архіву й відкрити', 'Не вдалося повернути з архіву. Спробуйте ще раз.', 'Параметри групового чату…', 'Цей груповий чат видалено', 'Закрити всі вкладки', 'Закрити вкладку та її підчати', 'Показати підчати ({n})', 'Сховати підчати ({n})', 'Підчат: {t}'],
    tr: ['Açık sohbetler', 'Yeni sohbet', 'Sekmeyi kapat (sohbet silinmez)', 'Sekmeyi kapat: ', 'Adsız sohbet', 'Sekmeyi kapat', 'Diğer sekmeleri kapat', 'Sağdaki sekmeleri kapat', 'Sohbet seçenekleri…', 'Kenar çubuğunda yok', 'Yeni pencerede aç', 'Ana pencereye geri taşı', 'Bu sohbet arşivlendi', 'Bu sohbet silindi', 'Arşivlenen sohbetler kenar çubuğunda görünmez. Kaldığın yerden devam etmek için arşivden çıkar.', 'Artık açılamıyor. Bu sekmeyi kapatabilirsin.', 'Arşivden çıkar ve aç', 'Arşivden çıkarılamadı. Tekrar dene.', 'Grup sohbeti seçenekleri…', 'Bu grup sohbeti silindi', 'Tüm sekmeleri kapat', 'Sekmeyi ve alt sohbetlerini kapat', 'Alt sohbetleri göster ({n})', 'Alt sohbetleri gizle ({n})', '{t} alt sohbeti'],
    vi: ['Cuộc trò chuyện đang mở', 'Cuộc trò chuyện mới', 'Đóng thẻ (không xóa cuộc trò chuyện)', 'Đóng thẻ: ', 'Cuộc trò chuyện chưa đặt tên', 'Đóng thẻ', 'Đóng các thẻ khác', 'Đóng các thẻ bên phải', 'Tùy chọn cuộc trò chuyện…', 'Không có trong thanh bên', 'Mở trong cửa sổ mới', 'Đưa về cửa sổ chính', 'Cuộc trò chuyện này đã được lưu trữ', 'Cuộc trò chuyện này đã bị xóa', 'Cuộc trò chuyện đã lưu trữ không hiện trong thanh bên. Bỏ lưu trữ để tiếp tục.', 'Không thể mở nữa. Bạn có thể đóng thẻ này.', 'Bỏ lưu trữ và mở', 'Không bỏ lưu trữ được. Hãy thử lại.', 'Tùy chọn trò chuyện nhóm…', 'Cuộc trò chuyện nhóm này đã bị xóa', 'Đóng tất cả các thẻ', 'Đóng thẻ và các cuộc trò chuyện con', 'Hiện cuộc trò chuyện con ({n})', 'Ẩn cuộc trò chuyện con ({n})', 'Cuộc trò chuyện con của {t}'],
    id: ['Percakapan terbuka', 'Chat baru', 'Tutup tab (percakapan tidak dihapus)', 'Tutup tab: ', 'Percakapan tanpa judul', 'Tutup tab', 'Tutup tab lain', 'Tutup tab di sebelah kanan', 'Opsi percakapan…', 'Tidak ada di bilah samping', 'Buka di jendela baru', 'Kembalikan ke jendela utama', 'Percakapan ini diarsipkan', 'Percakapan ini sudah dihapus', 'Percakapan yang diarsipkan tidak muncul di bilah samping. Batalkan arsip untuk melanjutkan.', 'Percakapan ini tidak bisa dibuka lagi. Anda bisa menutup tab ini.', 'Batalkan arsip dan buka', 'Gagal membatalkan arsip. Coba lagi.', 'Opsi obrolan grup…', 'Obrolan grup ini sudah dihapus', 'Tutup semua tab', 'Tutup tab beserta subpercakapannya', 'Tampilkan subpercakapan ({n})', 'Sembunyikan subpercakapan ({n})', 'Subpercakapan dari {t}'],
    th: ['แชทที่เปิดอยู่', 'แชทใหม่', 'ปิดแท็บ (แชทจะไม่ถูกลบ)', 'ปิดแท็บ: ', 'แชทที่ไม่มีชื่อ', 'ปิดแท็บ', 'ปิดแท็บอื่น', 'ปิดแท็บทางขวา', 'ตัวเลือกแชท…', 'ไม่อยู่ในแถบด้านข้าง', 'เปิดในหน้าต่างใหม่', 'ย้ายกลับไปหน้าต่างหลัก', 'แชทนี้ถูกเก็บถาวรแล้ว', 'แชทนี้ถูกลบแล้ว', 'แชทที่เก็บถาวรจะไม่แสดงในแถบด้านข้าง เลิกเก็บถาวรเพื่อคุยต่อ', 'เปิดแชทนี้ไม่ได้แล้ว ปิดแท็บนี้ได้เลย', 'เลิกเก็บถาวรและเปิด', 'เลิกเก็บถาวรไม่สำเร็จ ลองอีกครั้ง', 'ตัวเลือกแชทกลุ่ม…', 'แชทกลุ่มนี้ถูกลบแล้ว', 'ปิดแท็บทั้งหมด', 'ปิดแท็บและแชทย่อย', 'แสดงแชทย่อย ({n})', 'ซ่อนแชทย่อย ({n})', 'แชทย่อยของ {t}'],
  };
  const KEYS = ['bar', 'add', 'closeTip', 'closeLabel', 'untitled', 'close', 'closeOthers', 'closeRight', 'options', 'noRow', 'newWindow', 'moveBack', 'archivedTitle', 'deletedTitle', 'archivedNote', 'deletedNote', 'unarchive', 'unarchiveFailed', 'groupOptions', 'groupDeleted',
    'closeAll', 'closeGroup', 'subsShow', 'subsHide', 'subOf'];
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
  // ones. `isOpen(root)`: the group was expanded.
  function shown(tabs, lineage, active, isOpen) {
    const here = active ? rootOf(active, lineage) : null;
    const chain = new Set(active ? [active, ...ancestors(active, lineage)] : []);
    const out = [];
    for (const [root, members] of groupsOf(tabs, lineage)) {
      const lead = members.find(t => t.id === root) || members[0];
      const rest = members.filter(t => t !== lead), wanted = root === here && !!isOpen(root);
      const visible = rest.filter(t => wanted || (root === here && chain.has(t.id)));
      // Expanded as far as the screen goes: also when every subthread tab shows anyway (the one on
      // screen and its ancestors are all there is), so the badge never offers to show nothing more.
      const open = root === here && rest.length > 0 && (wanted || visible.length === rest.length);
      const summary = rest.filter(t => !visible.includes(t)).reduce((s, t) => urgent(s, t.status || ''), '');
      out.push({ id: lead.id, tab: lead, root, head: true, depth: 0, kids: rest.length, open, summary, parent: '' });
      for (const t of visible) out.push({ id: t.id, tab: t, root, head: false, depth: ancestors(t.id, lineage).length,
        kids: 0, open, summary: '', parent: lineage.get(t.id) || '' });
    }
    return out;
  }
  // Collapsing the group on screen hides nothing when all its subthread tabs are the one on screen
  // and its ancestors.
  function collapseLeavesAll(tabs, lineage, active, root) {
    const list = shown(tabs, lineage, active, () => false), lead = list.find(e => e.head && e.root === root);
    return !!lead && lead.kids > 0 && list.filter(e => !e.head && e.root === root).length === lead.kids;
  }
  // What a press on a group's badge does. Group not on screen: open its main thread, expanded.
  // On screen and collapsed: expand. On screen and expanded (or showing everything anyway):
  // collapse, and go back to the main thread when collapsing would hide nothing otherwise.
  function toggleAction(tabs, lineage, active, isOpen, id) {
    const root = rootOf(id, lineage);
    if (!active || rootOf(active, lineage) !== root) return { expand: true, go: id };
    const lead = shown(tabs, lineage, active, isOpen).find(e => e.head && e.root === root);
    if (!lead?.open) return { expand: true, go: '' };
    return { expand: false, go: collapseLeavesAll(tabs, lineage, active, root) ? lead.id : '' };
  }
  // A drag's neighbour gap, taken inside the units it can swap with: inside a group the subthread
  // tabs sit closer together than the group sits to the next tab.
  function unitGap(units, from, lo, hi) {
    const u = units[from], next = from < hi ? units[from + 1] : null, prev = from > lo ? units[from - 1] : null;
    return next ? next.left - u.left - u.width : prev ? u.left - prev.left - prev.width : 0;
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
      const order = [...new Set([...units.map(u => rootOf(u[0], lineage)), ...groups.keys()])];
      return order.flatMap(r => groups.get(r) || []);
    }
    const now = units.slice(plan.lo, plan.hi + 1).flat(), moving = new Set(now);
    const byId = new Map(tabs.map(t => [t.id, t]));
    let k = 0;
    return [...groups.values()].flat().map(t => moving.has(t.id) ? byId.get(now[k++]) : t);
  }
  // The sidebar's own expand or collapse of a main thread wins when it changes; the bar's toggle
  // wins until then, so the two never fight. The first state seen for a main thread is only a
  // baseline: groups start collapsed (or as saved), whatever the sidebar shows on load. Only main
  // threads in `tracked` (those with a tab) take a change; others just update their baseline.
  // `side`: root -> expanded in the sidebar; `seen`: last sidebar states. Returns whether
  // `expanded` changed.
  function followSidebar(expanded, seen, side, tracked) {
    let changed = false;
    for (const [root, open] of side) {
      const before = seen.get(root); seen.set(root, open);
      if (before === undefined || before === open || (tracked && !tracked.has(root))) continue;
      if (expanded[root] !== open) { expanded[root] = open; changed = true; }
    }
    return changed;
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
  // Saved tabs: id, title, and the agent and parent when known.
  function stored({ id, title, agent, parent }) {
    const t = { id, title };
    if (agent) t.agent = agent;
    if (isThread(id) && isThread(parent) && parent !== id) t.parent = parent;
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
  // Align Row 2 directly under the expanded parent tab, clamping so subthread tabs keep room on the right.
  function subIndent(barWidth, desired, count, basePad = 14) {
    if (!(barWidth > 0) || !(count > 0)) return basePad;
    const needed = count * 184 + Math.max(0, count - 1) * 2;
    // Reserve 14px for the L-branch mark + gap, and 12px for trailing padding.
    const maxIndent = Math.max(basePad, Math.floor(barWidth - 26 - needed));
    return Math.max(basePad, Math.min(Math.round(desired), maxIndent));
  }
  // ⌘1–⌘8 pick a main tab in Row 1 by position, ⌘9 the last main tab; expanding subthreads below never shifts them.
  function shortcutTarget(entries, digit) {
    const heads = entries.filter(e => e.head);
    return (digit === '9' ? heads[heads.length - 1] : heads[Number(digit) - 1])?.id || '';
  }
  if (options?.test) return { phoneDevice, phoneView, STRINGS, KEYS, fmt, ancestors, rootOf, arrange, stableDiscovered, discoverFrom, withDiscovered, dropMember, insertTab, addHeads, trimTabs, shown, rowOrder, closing, pickNext,
    dragPlan, applyDrop, followSidebar, toggleAction, collapseLeavesAll, unitGap, rowFacts, lineageFrom, learn, stored, valid, restoreGroups, restoreSubOrder, subIndent, shortcutTarget, urgent };
  if (web && !options.gated) return phoneGate(() => installTabs(navigate, { ...options, gated: true }));
  // Titles stored by older versions for threads without a name; shown in the current language now.
  const OLD_UNTITLED = new Set(['未命名对话']);
  let str = {}, lang = '';
  function localize() {
    const tag = document.documentElement.lang || navigator.language || 'en';
    if (tag === lang) return false;
    lang = tag;
    const [base, region = ''] = tag.split('-'), r = region.toUpperCase();
    const pick = base === 'zh' ? (/^(TW|HK|MO|HANT)$/.test(r) || /hant/i.test(tag) ? 'zh-TW' : 'zh-CN')
      : base === 'pt' && r === 'PT' ? 'pt-PT' : STRINGS[base] ? base : 'en';
    str = Object.fromEntries(KEYS.map((k, i) => [k, STRINGS[pick][i]]));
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
  let tabs = [], active = '', appActive = '', pending = null, scrolledTo = '';
  let disposed = false, timer = 0, subEnterTimer = 0, saved = '', savedGroups = '', savedSubOrder = '';
  const suppressed = new Set();
  try { tabs = JSON.parse(store.getItem(key) || '[]').filter(valid).slice(-MAX_TABS).map(stored); } catch {}
  for (const tab of tabs) if (OLD_UNTITLED.has(tab.title)) tab.title = '';
  // Subthread groups: lineage (thread -> parent), what the sidebar taught us this session, which
  // groups are expanded (saved per main thread; absent means collapsed), custom Row 2 drag order
  // per main thread, stable first-seen discovery sequence, and what the bar shows.
  const groupKey = key + ':groups', subOrderKey = key + ':suborder', learned = new Map(), learnedInfo = new Map(), sideSeen = new Map(), firstSeen = new Map();
  const expanded = restoreGroups(store.getItem(groupKey));
  let subOrder = restoreSubOrder(store.getItem(subOrderKey));
  let lineage = lineageFrom(new Map(), null, tabs, learned), discovered = [], viewTabs = tabs, entries = [], subRoot = '';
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
  try { icons = JSON.parse(store.getItem(iconKey) || '{}') || {}; } catch {}
  function agentOf(row) {
    const span = row?.querySelector(`[${agentAttr}]`); const kind = span?.getAttribute(agentAttr) || '';
    if (!/^[\w-]{1,40}$/.test(kind)) return '';
    // The logo markup embeds a data: URL, so serialize it once per agent per session, not on every refresh.
    if (!iconChecked.has(kind)) {
      iconChecked.add(kind);
      const html = span.outerHTML;
      if (icons[kind] !== html && html.length < 200000 && !/<script|\son\w+=/i.test(html)) {
        icons[kind] = html; iconParsed.delete(kind);
        try { store.setItem(iconKey, JSON.stringify(icons)); } catch {}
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
  function groupIcon() {
    const span = document.createElement('span'); span.className = 'rt-agent rt-group';
    span.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true"><circle cx="5.5" cy="6" r="2.2" stroke="currentColor" stroke-width="1.3"/><circle cx="10.8" cy="6.6" r="1.9" stroke="currentColor" stroke-width="1.3"/><path d="M2.2 12.6c.4-2 1.7-3.1 3.3-3.1s2.9 1.1 3.3 3.1M9.4 12.6c.3-1.4 1.2-2.2 2.4-2.2 1.1 0 1.9.8 2.2 2.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
    return span;
  }
  // A draft (CodexHost Web's new chat before its first message) has a tab but is never saved.
  function persist() {
    try { const value = JSON.stringify(tabs.filter(t => !t.draft).map(stored)); if (value !== saved) { store.setItem(key, value); saved = value; } } catch {}
    // Expand states and custom Row 2 order are kept for main threads that still have a tab.
    const roots = new Set(tabs.map(t => rootOf(t.id, lineage)));
    for (const r of Object.keys(expanded)) if (!roots.has(r)) delete expanded[r];
    for (const r of Object.keys(subOrder)) if (!roots.has(r)) delete subOrder[r];
    try { const value = JSON.stringify(expanded); if (value !== savedGroups) { store.setItem(groupKey, value); savedGroups = value; } } catch {}
    try { const value = JSON.stringify(subOrder); if (value !== savedSubOrder) { store.setItem(subOrderKey, value); savedSubOrder = value; } } catch {}
  }
  // After the tab list or the lineage changed: every tab records its parent, a subthread tab gets
  // its main thread's tab (`make`), groups sit together, and the oldest tabs go over the limit.
  function regroup(make) {
    for (const t of tabs) { const p = t.draft ? '' : lineage.get(t.id); if (p) t.parent = p; else delete t.parent; }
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
    chevron: '<svg class="rt-chev" width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M1.5 3 4 5.5 6.5 3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  const style = css ? Object.assign(document.createElement('style'), { textContent: css }) : null;
  const bar = document.createElement('nav');
  bar.id = 'ruoyu-chat-tabs';
  const mainRow = document.createElement('div'); mainRow.className = 'rt-row rt-main';
  const list = document.createElement('div'); list.className = 'rt-list'; list.setAttribute('role', 'tablist');
  const add = document.createElement('button'); add.className = 'rt-add'; add.type = 'button'; add.innerHTML = icon.plus;
  add.addEventListener('click', () => newChat(), opts);
  mainRow.append(list, add);
  const subBar = document.createElement('div'); subBar.id = 'ruoyu-chat-tabs-sub'; subBar.className = 'rt-row rt-sub'; subBar.hidden = true;
  const subMark = document.createElement('span'); subMark.className = 'rt-sub-mark'; subMark.setAttribute('aria-hidden', 'true');
  const subList = document.createElement('div'); subList.className = 'rt-list rt-sub-list'; subList.setAttribute('role', 'tablist');
  subBar.append(subMark, subList);
  bar.append(mainRow, subBar);
  const menu = document.createElement('div'); menu.id = 'ruoyu-chat-tabs-menu'; menu.hidden = true;
  // role="menu" only while it is open: CodexHost treats any [role="menu"] in the page as an open
  // menu and blocks its keyboard shortcuts and menu bar commands, even when the element is hidden.
  // Shown under the pointer while a tab is dragged out of the bar to open it in its own window.
  const ghost = document.createElement('div'); ghost.id = 'ruoyu-chat-tabs-ghost'; ghost.hidden = true;
  if (style) document.head.append(style);
  // CodexHost Web mounts the bar into the conversation column (see webLayout); menus go in a body container.
  let slot = null, overlay = null;
  if (web) { overlay = web.dom.mount(document.body); overlay?.container.append(menu, ghost); }
  else { dom.mount(bar, document.body); dom.mount(menu, document.body); dom.mount(ghost, document.body); }
  function newChat() {
    if (!web) {
      pending = null; active = ''; appActive = ''; render();
      navigate('/');
      setTimeout(() => { if (!disposed) schedule(); }, 120);
      return;
    }
    // The Web UI's own "new chat" button; it sits in the conversation header at every width.
    const button = document.querySelector('[data-cx-region="topbar"] [data-phone-new-session]')
      || document.querySelector('[data-phone-new-session]');
    if (button) button.click();
    else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', code: 'KeyN', metaKey: true, altKey: true, bubbles: true }));
  }
  function openThread(id) {
    if (!web) return navigate('/local/' + id);
    web.navigate?.openThread(id).catch(() => {});
  }
  // Popping a tab out into its own window: from the tab menu, or by dragging the tab off the bar.
  // The Codex desktop app opens the thread in a new window of its own (macOS and Windows alike).
  // In a browser the page opens a popup window itself. CodexHost's desktop shell refuses new
  // windows, so there the extension's backend opens one, if the installed package has a backend
  // (codexhost/backend/): a native window on macOS, an Edge or Chrome app window on Windows.
  // Otherwise the feature stays hidden.
  let popper = null;
  if (!web) popper = window.electronBridge?.sendMessageFromView ? appPopout : null;
  else if (window.__CODEXHOST_DESKTOP_SHELL__ !== true) popper = browserPopout;
  else web.backend.invoke('windows/status').then(r => { if (!disposed && r?.available) popper = shellPopout; }, () => {});
  // The app's own "open in new window" message; it takes the same thread paths as navigation.
  async function appPopout(tab) {
    window.electronBridge.sendMessageFromView({ type: 'open-in-new-window', path: '/local/' + tab.id });
    return true;
  }
  function popupUrl(id) {
    const url = new URL('./', document.baseURI); url.search = ''; url.hash = '';
    url.searchParams.set('session', id); url.searchParams.set(WINDOW_FLAG, '1');
    return url.href;
  }
  async function browserPopout(tab, f) {
    const win = window.open(popupUrl(tab.id), 'cx-tab-' + tab.id.replace(/\W/g, '_'),
      `popup,width=${f.w},height=${f.h},left=${f.x},top=${f.y}`);
    if (win) try { win.opener = null; } catch {}
    return !!win;
  }
  async function shellPopout(tab, f) {
    const r = await web.backend.invoke('windows/open', { origin: location.origin, threadId: tab.id,
      title: tab.title || str.untitled, frame: [f.x, f.y, f.w, f.h] }).catch(() => null);
    return !!r?.ok;
  }
  // `at`: the screen point where a dragged tab was dropped. The window opens under it.
  function popout(id, at) {
    const tab = tabById(id); if (!tab || !popper || !canPop(tab)) return;
    const w = Math.round(Math.min(Math.max(innerWidth * 0.7, 640), 1000));
    const h = Math.round(Math.min(Math.max(innerHeight * 0.85, 480), 900));
    const x = Math.round(at ? at.x - Math.min(160, w / 4) : window.screenX + 48);
    const y = Math.round(at ? at.y - 14 : window.screenY + 48);
    // The thread moves to the new window, as a browser tab dragged out of its window does.
    popper(tab, { x, y, w, h }).then(ok => { if (ok && !disposed) close(id); });
  }
  // A new chat has no thread yet; in the Codex app, neither has one started in this session
  // until it gets its real id.
  // A group chat has no window of its own.
  function canPop(tab) { return !tab.draft && !isGroup(tab.id) && !(!web && tab.id.startsWith(CLIENT)); }
  function labels() {
    bar.setAttribute('aria-label', str.bar);
    add.title = str.add; add.setAttribute('aria-label', str.add);
  }
  labels();
  // Follow a language change in the app's settings without a reload.
  const langWatch = new MutationObserver(() => { if (localize()) { labels(); hideMenu(); render(); if (web) fillGone(); } });
  langWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  let spaced, background = '', observed = null;
  // Follows the main surface when the sidebar is dragged or toggled, without waiting for the next poll.
  const resized = new ResizeObserver(() => {
    if (web) { alignSub(); if (goneId) placeGone(); } else layout();
  });
  function layout() {
    if (disposed) return;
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
    if (hide) { unmark(spaced, 'space'); spaced = null; resized.disconnect(); return; }
    if (spaced !== target) { unmark(spaced, 'space'); spaced = target; resized.disconnect(); resized.observe(target); }
    if (!spaced.hasAttribute(MARK + 'space')) dom.mark(spaced, 'space');
    const top = surface ? rect.top : Math.max(rect.top, titlebar?.getBoundingClientRect().bottom || 0);
    bar.style.left = `${Math.max(0, rect.left)}px`; bar.style.top = `${top}px`;
    bar.style.width = `${rect.width}px`;
    if (!main) return;
    const bg = getComputedStyle(main).backgroundColor;
    if (bg !== background) { background = bg; bar.style.background = bg; bar.style.setProperty('--rt-bg', bg); menu.style.setProperty('--rt-bg', bg); }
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
  // Closing an opened tab closes the opened tabs that hang from it (a main tab: its whole group).
  // Closing an opened subthread demotes it back to a discovered bubble rather than hiding it forever.
  function close(id) {
    if (tabs.some(t => t.id === id)) return closeIds(closing(tabs, lineage, id, 'close', rowOrder(entries, id)));
    if (id === goneId) {
      gone.delete(id); learnedInfo.delete(id); hideGone();
      active = appActive;
      discovered = discovered.filter(d => !goneIds.has(d.id));
      syncView(); render(); layout();
    }
  }
  function closeKind(id, kind) { closeIds(closing(tabs, lineage, id, kind, rowOrder(entries, id)), kind === 'all' ? '' : id); }
  // Close several opened tabs at once; if the selected one goes, `prefer` (else an opened neighbour) becomes the selection.
  function closeIds(ids, prefer = '') {
    if (!ids.size) return;
    const order = entries.map(e => e.id), was = active;
    for (const x of ids) { suppressed.add(x); gone.delete(x); }
    tabs = tabs.filter(t => !ids.has(t.id));
    syncView(); persist();
    if (ids.has(goneId)) hideGone();
    if (ids.has(was)) {
      active = ''; pending = null;
      const opened = new Set(tabs.map(t => t.id));
      const next = prefer && !ids.has(prefer) && opened.has(prefer) ? prefer : pickNext(order, ids, was, lineage, opened) || tabs[0]?.id;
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
  function shortcut(i, total) { return i < 8 ? `⌘${i + 1}` : i === total - 1 ? '⌘9' : ''; }
  function flag(el, cls, on) { if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on); }
  function setDot(dot, status) {
    if (dot.hidden === !!status) dot.hidden = !status;
    if ((dot.dataset.state || '') !== status) { if (status) dot.dataset.state = status; else delete dot.dataset.state; }
  }
  function reconcile(box, items) {
    let ref = box.firstElementChild;
    for (const e of items) {
      const item = nodes.get(e.id).item;
      if (item === ref) ref = ref.nextElementSibling; else box.insertBefore(item, ref);
    }
  }
  function render() {
    entries = shown(viewTabs, lineage, active, r => expanded[r] === true);
    const ids = new Set(entries.map(e => e.id));
    for (const [id, n] of nodes) if (!ids.has(id)) { n.item.remove(); nodes.delete(id); }
    // Row 1 holds main tabs; Row 2 expands downward with the open group's subthread tabs.
    const heads = entries.filter(e => e.head), subs = entries.filter(e => !e.head);
    const nextSubRoot = subs[0]?.root || '';
    subRoot = nextSubRoot;
    const wasSubHidden = subBar.hidden;
    const titleOf = id => { const t = tabById(id); return t ? t.title || str.untitled : ''; };
    const headIndex = new Map(heads.map((e, i) => [e.id, i]));
    const focused = document.activeElement;
    const headFocused = list.contains(focused) ? focused.dataset?.id : '';
    const subFocused = subList.contains(focused) ? focused.dataset?.id : '';
    const headFocusId = (headFocused && heads.some(e => e.id === headFocused)) ? headFocused
      : heads.find(e => e.id === active)?.id || heads.find(e => e.root === subRoot)?.id || heads[0]?.id || '';
    const subFocusId = (subFocused && subs.some(e => e.id === subFocused)) ? subFocused
      : subs.find(e => e.id === active)?.id || subs[0]?.id || '';
    for (const e of entries) {
      const tab = e.tab, n = node(tab.id), title = tab.draft ? str.add : tab.title || str.untitled, on = tab.id === active;
      const isGroupOpen = e.head && e.root === subRoot, ancestorOn = isGroupOpen && !on, isDisc = !!tab.discovered;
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
      const kind = isGroup(tab.id) ? GROUP : tab.agent || '';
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
      const of = e.head ? '' : fmt(str.subOf, { t: titleOf(e.parent) || titleOf(e.root) });
      if ((n.open.getAttribute('aria-description') || '') !== of) { if (of) n.open.setAttribute('aria-description', of); else n.open.removeAttribute('aria-description'); }
      const keyHint = e.head ? shortcut(headIndex.get(e.id), heads.length) : '';
      const tip = [title, of, n.agentName, keyHint].filter(Boolean).join(' · ');
      if (n.item.title !== tip) n.item.title = tip;
    }
    reconcile(list, heads);
    reconcile(subList, subs);
    const focusInSub = !subs.length && subBar.contains(document.activeElement);
    subBar.hidden = !subs.length;
    if (subs.length) {
      bar.dataset.rows = '2';
      subList.setAttribute('aria-label', fmt(str.subOf, { t: titleOf(subRoot) }));
      if (wasSubHidden) {
        subBar.classList.add('rt-sub-enter');
        clearTimeout(subEnterTimer);
        subEnterTimer = setTimeout(() => subBar.classList.remove('rt-sub-enter'), 180);
      }
    } else {
      delete bar.dataset.rows;
      clearTimeout(subEnterTimer);
      subBar.classList.remove('rt-sub-enter');
      if (focusInSub) (nodes.get(active)?.open || list.querySelector('.rt-open[tabindex="0"]') || list.querySelector('.rt-open'))?.focus({ preventScroll: true });
    }
    if (goneId && wasSubHidden !== subBar.hidden) placeGone();
    // Scroll only when the selection changes, so a manually scrolled bar stays where the user left it.
    if (active !== scrolledTo) {
      scrolledTo = active;
      reveal(nodes.get(active)?.item);
      if (subRoot && active !== subRoot) reveal(nodes.get(subRoot)?.item);
    }
    alignSub();
  }
  let lastSubIndent = '';
  function alignSub() {
    if (subBar.hidden || !subRoot) return;
    const headEl = nodes.get(subRoot)?.item; if (!headEl) return;
    const br = subBar.getBoundingClientRect(), pr = headEl.getBoundingClientRect();
    if (!(br.width > 0) || !(pr.width > 0)) return;
    const rtl = getComputedStyle(subBar).direction === 'rtl';
    const offset = rtl ? br.right - pr.right : pr.left - br.left;
    // +8px aligns the vertical stem of the └ branch directly under the parent tab's icon/label start.
    const px = `${subIndent(br.width, offset + 8, subList.childElementCount)}px`;
    if (px !== lastSubIndent) { lastSubIndent = px; subBar.style.setProperty('--rt-sub-indent', px); }
  }
  function reveal(item) {
    const box = item?.closest('.rt-list'); if (!box) return;
    const left = item.offsetLeft, right = left + item.offsetWidth;
    if (left < box.scrollLeft) box.scrollLeft = left - 4;
    else if (right > box.scrollLeft + box.clientWidth) box.scrollLeft = right - box.clientWidth + 4;
  }
  function refresh() {
    if (disposed) return;
    clearTimeout(timer); timer = 0;
    if (drag?.moved) return;  // endDrag() refreshes once the tab is dropped
    if (web) return webRefresh();
    const byId = new Map(), byRaw = new Map(); let selected = null, hiddenSelected = null;
    for (const r of sidebarRows()) {
      if (!isLocal(r)) continue;
      const id = rowId(r), raw = rawRowId(r);
      if (r.getAttribute(attr + 'active') === 'true') {
        if (!selected && visible(r)) { selected = r; byId.set(id, r); }
        else if (!hiddenSelected && !r.closest('[data-app-shell-active-page="false"]')) hiddenSelected = r;
      }
      if (!byId.has(id)) byId.set(id, r);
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
    lineage = lineageFrom(new Map(), null, tabs, learned);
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
  function webRows(overflowParents) {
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
      const info = { title: r.querySelector('[data-session-title]')?.textContent.trim() || '',
        agent: r.querySelector('[data-harness-id]')?.getAttribute('data-harness-id') || '',
        // The row's state: ongoing (a spinner), warning (orange: approval, an answer or a plan
        // review), done (green: finished) or no attribute (idle, the row shows its time).
        status: WEB_STATUS[status] || '',
        // Its place in the thread tree: parent, top level of a project, expanded or collapsed.
        ...rowFacts(key, r.getAttribute('data-thread-parent'), r.getAttribute('data-thread-depth'), r.getAttribute('aria-expanded')) };
      // The same thread can be listed twice (its project and Recent): fill in what the first row lacked.
      const seen = rows.get(id);
      if (!seen) rows.set(id, info);
      else {
        for (const k of ['title', 'agent', 'parent']) if (!seen[k]) seen[k] = info[k];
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
    const session = web.session.getActive(), rows = webRows(overflowParents), groups = groupRows(), group = openGroup();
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
      if (info.parent) learnedInfo.set(rid, { title: info.title, agent: info.agent });
      else if (info.top) learnedInfo.delete(rid);
    }
    lineage = lineageFrom(rows, tree, tabs, learned);
    active = id; release();
    const draft = tabs.find(t => t.draft);
    if (draft && draft.id !== current) {
      if (current && blank && !blocked(current)) draft.id = current;
      else if (current && !blank && !group && lastActive === draft.id && !tabs.some(t => t.id === current)) { delete draft.draft; draft.id = current; draft.title = ''; }
      else tabs.splice(tabs.indexOf(draft), 1);
    } else if (!draft && current && blank && !blocked(current) && !pending) tabs.push({ id: current, title: '', draft: true });
    lastActive = current;
    for (const t of tabs) {
      if (t.draft) { t.status = ''; continue; }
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
    const disc = discoverFrom(rows, tree, learnedInfo, lineage, goneIds, goneId, overflowParents, nid => webInfo(nid, rows, session));
    discovered = stableDiscovered(disc, firstSeen);
    syncView();
    // The sidebar's expand and collapse of a main thread's row (rows without children have no state).
    const side = new Map();
    for (const [rid, r] of rows) if (r.open !== undefined && !lineage.has(rid)) side.set(rid, r.open);
    followSidebar(expanded, sideSeen, side, new Set(tabs.map(t => t.id)));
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
      tabs = insertTab(tabs, { id: r.id, title: typeof r.title === 'string' ? r.title.slice(0, 300) : '' }, entries, lineage);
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
  bar.addEventListener('pointerdown', e => {
    if (drag) endDrag(true);  // the release of the previous press never arrived
    // Ctrl-click is a right-click on macOS: leave it to the contextmenu handler.
    if (e.button !== 0 || e.ctrlKey || e.target.closest('.rt-close, .rt-kids')) return;
    const item = e.target.closest('.rt-item'), rowList = item?.closest('.rt-list'); if (!item || !rowList) return;
    // Select on press, as browsers do; dragging still works from here.
    go(item.dataset.id);
    drag = { id: item.dataset.id, item, list: rowList, pointerId: e.pointerId, startX: e.clientX, x: e.clientX, startY: e.clientY, y: e.clientY, moved: false };
    // Capture from the press on, so the release reaches us wherever the pointer is let go.
    try { bar.setPointerCapture(e.pointerId); } catch {}
  }, opts);
  bar.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (!(e.buttons & 1)) return endDrag(true);
    drag.x = e.clientX; drag.y = e.clientY; drag.sx = e.screenX; drag.sy = e.screenY;
    // Only where tabs can be dragged out does a vertical move start a drag.
    const moved = popper ? Math.hypot(drag.x - drag.startX, drag.y - drag.startY) : Math.abs(drag.x - drag.startX);
    if (!drag.moved) { if (moved < 5) return; startDrag(); if (!drag.moved) return; }
    if (popper) detachCheck();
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
  let menuFrom = null;
  function tabMenu(id, x, y) {
    const tab = tabById(id); if (!tab) return;
    const from = menu.hidden ? document.activeElement : menuFrom?.el;
    menuFrom = { id, el: from };
    const draft = !!tab.draft, hasRow = !draft && !!rowOf(id);
    // Close takes the tabs that hang from this one too; "others" keeps this tab's own group; "to the
    // right" goes by the tabs shown in the same row. Targets are worked out again when an item runs.
    const order = rowOrder(entries, id), entry = entries.find(e => e.id === id), kids = entry?.head ? entry.kids : 0;
    const opened = !tab.discovered;
    const actions = [
      [kids ? str.closeGroup : str.close, () => close(id), opened || id === goneId],
      [str.closeOthers, () => closeKind(id, 'others'), closing(tabs, lineage, id, 'others', order).size > 0],
      [str.closeRight, () => closeKind(id, 'right'), closing(tabs, lineage, id, 'right', order).size > 0],
      [str.closeAll, () => closeKind(id, 'all'), tabs.length > 0],
      null,
      ...kids ? [[fmt(entry.open ? str.subsHide : str.subsShow, { n: kids }), () => toggleGroup(id), true], null] : [],
      ...popper && !isGroup(id) ? [[str.newWindow, () => popout(id), canPop(tab)]] : [],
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
    menu.setAttribute('role', 'menu'); menu.hidden = false;
    const r = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(4, Math.min(x, innerWidth - r.width - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(y, innerHeight - r.height - 4))}px`;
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
    const el = [from?.el, nodes.get(from?.id)?.open, bar.querySelector('.rt-active .rt-open')]
      .find(e => e?.isConnected && e !== document.body && !menu.contains(e));
    el?.focus({ preventScroll: true });
  }
  function hideMenu(refocus = false) {
    if (menu.hidden) return;
    const back = refocus && menu.contains(document.activeElement);
    if (sub) closeSub();
    menu.hidden = true; menu.removeAttribute('role'); menu.replaceChildren(); nativeAt = 0;
    if (back) restoreFocus(); else menuFrom = null;
  }
  // A press in the thread menu is left to it: it runs the item and closes, and the tab menu follows.
  document.addEventListener('pointerdown', e => { if (!menu.contains(e.target) && !sub?.contains(e.target)) hideMenu(); }, { capture: true, signal: abort.signal });
  // The app's native menu may take focus from the window: that blur must not close the tab menu.
  window.addEventListener('blur', () => { if (!nativeAt) hideMenu(); }, opts);
  window.addEventListener('resize', () => hideMenu(), opts);
  // Pressing an item must not move focus first: that would close the menu before the click lands.
  menu.addEventListener('mousedown', e => e.preventDefault(), opts);
  // Focus that leaves the menu some other way closes it, so it is never left open and unreachable.
  menu.addEventListener('focusout', e => { if (!menu.hidden && !nativeAt && !menu.contains(e.relatedTarget)) hideMenu(); }, opts);
  menu.addEventListener('keydown', e => {
    const items = [...menu.querySelectorAll('button:not(:disabled)')], i = items.indexOf(document.activeElement);
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); hideMenu(true); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus(); }
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); items.at(e.key === 'Home' ? 0 : -1)?.focus(); }
  }, opts);
  bar.addEventListener('contextmenu', e => {
    const item = e.target.closest('.rt-item'); if (!item) return;
    e.preventDefault(); e.stopPropagation();
    if (!drag?.moved) tabMenu(item.dataset.id, e.clientX, e.clientY);
  }, opts);
  // A drag moves a unit within its own row: a main tab moves its group in Row 1; a subthread tab
  // moves with its shown descendants among siblings in Row 2 (see dragPlan).
  function startDrag() {
    const d = drag, plan = dragPlan(entries, d.id, lineage);
    if (!plan) return;
    d.moved = true; d.plan = plan; d.items = [...d.list.children];
    d.units = plan.units.map(ids => {
      const els = ids.map(i => nodes.get(i)?.item).filter(Boolean);
      const left = Math.min(...els.map(el => el.offsetLeft)), right = Math.max(...els.map(el => el.offsetLeft + el.offsetWidth));
      return { els, left, width: right - left };
    });
    d.from = d.to = plan.from;
    const u = d.units[d.from];
    d.els = u.els; d.width = u.width;
    d.min = d.units[plan.lo].left; d.end = d.units[plan.hi].left + d.units[plan.hi].width;
    d.gap = unitGap(d.units, d.from, plan.lo, plan.hi);
    d.scroll0 = d.list.scrollLeft;
    // The titlebar is a window drag region: the system takes mouse events over it, and a
    // release there would never reach the page. Switch drag regions off until the drop.
    dom.mark(document.documentElement, 'dragging');
    bar.classList.add('rt-reordering');
    for (const el of d.els) { el.classList.remove('rt-settle'); el.classList.add('rt-lifted'); }
    const edge = 36, step = () => {
      if (drag !== d) return;
      const r = d.list.getBoundingClientRect();
      const v = d.x < r.left + edge ? -(r.left + edge - d.x) : d.x > r.right - edge ? d.x - (r.right - edge) : 0;
      if (v && d.list.scrollWidth > d.list.clientWidth) { d.list.scrollLeft += Math.max(-14, Math.min(14, v / 2.5)); dragUpdate(); }
      d.raf = requestAnimationFrame(step);
    };
    d.raf = requestAnimationFrame(step);
  }
  // A tab dragged well above or below the bar is about to leave it: the others slide back, and a
  // chip with its title follows the pointer. Releasing there opens the thread in a new window.
  function detachCheck() {
    const d = drag, r = bar.getBoundingClientRect();
    const out = d.y > r.bottom + 32 || d.y < r.top - 32;
    if (out !== !!d.out) {
      d.out = out;
      bar.classList.toggle('rt-detaching', out);
      if (out) {
        const tab = tabById(d.id), logo = agentIcon(tab?.agent);
        ghost.replaceChildren(...(logo ? [logo] : []), Object.assign(document.createElement('span'), { textContent: tab?.title || str.untitled }));
      }
      ghost.hidden = !out;
    }
    if (out) ghost.style.transform = `translate(${Math.round(d.x + 12)}px, ${Math.round(d.y + 8)}px)`;
  }
  function dragUpdate() {
    const d = drag, start = d.units[d.from].left, move = s => { for (const el of d.els) el.style.transform = s; };
    if (d.out) {
      move('');
      if (d.to !== d.from) { d.to = d.from; d.units.forEach((u, k) => { if (k !== d.from) for (const el of u.els) el.style.transform = ''; }); }
      return;
    }
    const left = Math.min(Math.max(start + d.x - d.startX + d.list.scrollLeft - d.scroll0, d.min), d.end - d.width);
    move(`translateX(${left - start}px)`);
    // Swap with a neighbour once the leading edge crosses its midpoint. Testing the dragged tab's
    // centre instead never reaches the last slot: the clamp stops it exactly on the last midpoint.
    let to = d.plan.lo;
    d.units.forEach((u, k) => {
      if (k < d.plan.lo || k > d.plan.hi || k === d.from) return;
      const mid = u.left + u.width / 2;
      if (k < d.from ? left >= mid : left + d.width > mid) to++;
    });
    if (to === d.to) return;
    d.to = to;
    const shift = d.width + d.gap;
    d.units.forEach((u, k) => {
      if (k === d.from) return;
      const s = d.from < k && k <= to ? -shift : to <= k && k < d.from ? shift : 0;
      for (const el of u.els) el.style.transform = s ? `translateX(${s}px)` : '';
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
    const moved = commit && d.to !== d.from;
    const before = d.els.map(el => el.getBoundingClientRect().left);
    if (moved) {
      if (d.plan.kind === 'member') {
        const res = dropMember(tabs, viewTabs, lineage, d.plan, d.to, subOrder);
        tabs = res.tabs; subOrder = res.subOrder;
      } else {
        tabs = arrange(applyDrop(tabs, lineage, d.plan, d.to), lineage);
      }
      syncView(); persist();
    }
    else {
      // Cancelled or dropped in place: let the others slide back.
      d.items.forEach(it => { if (!d.els.includes(it)) it.classList.add('rt-settle'); });
    }
    bar.classList.remove('rt-reordering');
    // After a move the new DOM order matches where the others already sit, so they snap invisibly.
    d.items.forEach(it => { it.style.transform = ''; });
    render();
    // Slide the dropped tabs from under the pointer into their slots.
    d.els.forEach((el, i) => { el.style.transform = `translateX(${before[i] - el.getBoundingClientRect().left}px)`; });
    d.els[0]?.offsetWidth;
    for (const el of d.els) { el.classList.add('rt-settle'); el.style.transform = ''; }
    // A plain click on the same tab within the settle time must not leave it looking lifted.
    const done = () => d.items.forEach(it => { if (!(drag?.moved && drag.els?.includes(it))) it.classList.remove('rt-settle', 'rt-lifted'); });
    setTimeout(done, 220);
    refresh();
    if (detach) popout(d.id, { x: d.sx, y: d.sy });
  }
  bar.addEventListener('auxclick', e => {
    const item = e.target.closest('.rt-item');
    if (item && e.button === 1) { e.preventDefault(); close(item.dataset.id); }
  }, opts);
  // Keep Row 2 aligned directly under its parent tab when Row 1 scrolls horizontally.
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
    for (const el of document.querySelectorAll(MODAL)) {
      if (el === menu || menu.contains(el) || bar.contains(el)) continue;
      if (el.checkVisibility ? el.checkVisibility() : el.getClientRects().length) return true;
    }
    return false;
  }
  function tabKey(e) {
    if (bar.hidden || e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || !e.metaKey || e.shiftKey) return;
    // e.code, not e.key: keyboard layouts that put symbols on the digit row still switch tabs.
    const digit = /^Digit([1-9])$/.exec(e.code)?.[1] || (/^[1-9]$/.test(e.key) ? e.key : ''); if (!digit) return;
    if (appModalOpen()) return;
    // Positions count the main tabs in Row 1 so expanding subthreads never shifts ⌘1–⌘9.
    const id = shortcutTarget(entries, digit);
    if (id) { e.preventDefault(); if (!web) e.stopImmediatePropagation(); go(id); }
  }
  // CodexHost (Web UI and its desktop app) has a configurable shortcut registry and a native menu
  // bar. Listen after it, in the bubble phase on window, and leave every key it took (or a shortcut
  // being recorded) alone. The Codex desktop app binds nothing to ⌘1–⌘9 that we must yield to.
  if (web) window.addEventListener('keydown', tabKey, opts);
  else document.addEventListener('keydown', tabKey, { capture: true, signal: abort.signal });
  function focusTab(el) {
    const box = el?.closest('.rt-list'); if (!box) return;
    for (const b of box.querySelectorAll('.rt-open')) b.tabIndex = b === el ? 0 : -1;
    el.focus();
  }
  bar.addEventListener('keydown', e => {
    const focused = document.activeElement, rowList = focused?.closest?.('.rt-list');
    if (!rowList || !focused.classList.contains('rt-open')) return;
    const buttons = Array.from(rowList.querySelectorAll('.rt-open'));
    const i = buttons.indexOf(focused); if (i < 0) return;
    let next;
    if (e.key === 'ArrowRight') next = (i + 1) % buttons.length;
    if (e.key === 'ArrowLeft') next = (i + buttons.length - 1) % buttons.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = buttons.length - 1;
    if (next != null) { e.preventDefault(); focusTab(buttons[next]); return; }
    if (e.key === 'ArrowDown' && rowList === list && !subBar.hidden && focused.dataset.id === subRoot) {
      e.preventDefault(); focusTab(subList.querySelector('.rt-active .rt-open') || subList.querySelector('.rt-open')); return;
    }
    if (e.key === 'ArrowUp' && rowList === subList && subRoot) {
      e.preventDefault(); focusTab(nodes.get(subRoot)?.open); return;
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
    if (drag) cancelAnimationFrame(drag.raf); drag = null;
    clearInterval(interval); clearInterval(subWatch); clearTimeout(timer); clearTimeout(subEnterTimer);
    observer.disconnect(); groupWatch.disconnect(); langWatch.disconnect(); resized.disconnect(); abort.abort();
    for (const stop of unsubscribe) try { stop(); } catch {}
    unmark(document.documentElement, 'dragging'); unmark(spaced, 'space');
    hideGone(); bar.remove(); menu.remove(); ghost.remove(); style?.remove(); slot?.dispose(); overlay?.dispose();
    (ext || web)?.signal.removeEventListener('abort', dispose);
    if (window.__ruoyuTabs === instance) delete window.__ruoyuTabs;
  }
  const instance = { host: ext ? 'codexhost' : web ? 'codexhost-web' : 'injector', dispose };
  window.__ruoyuTabs = instance;
  (ext || web)?.signal.addEventListener('abort', dispose, { once: true });
  refresh();
  return dispose;
})
