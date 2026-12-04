/* Independent implementation inspired by codexplusplus-horizontal-tabs. */
// Three loaders run this function. The standalone injector (src/inject.py) passes the stylesheet in
// `css`. The CodexHost extension passes its extension API: `ext` in the Codex desktop app
// (codexhost/activate.js), `web` in CodexHost's own Web UI and desktop shell (codexhost/web.mjs).
// CodexHost then installs the stylesheet itself and removes everything when the extension is off.
// In the Codex desktop app the bar reads the sidebar's DOM; in CodexHost Web it reads the
// extension API (active session, thread tree) and does not touch the sidebar at all.
(function installTabs(navigate, options) {
  'use strict';
  const { css, ext, web, version = '' } = options || {};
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
    const slot = web.dom.mount(document.body);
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
    slot?.container.append(back);
    const dispose = () => {
      langWatch.disconnect(); slot?.dispose();
      try { web.dom.unmark(document.documentElement, 'window'); } catch {}
    };
    web.signal.addEventListener('abort', dispose, { once: true });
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
  // marketNote, marketLink, gotIt.
  const STRINGS = {
    en: ['Open threads', 'New chat', 'Close tab (the thread is kept)', 'Close tab: ', 'Untitled thread', 'Close tab', 'Close other tabs', 'Close tabs to the right', 'Thread options…', 'Not in the sidebar', 'Open in new window', 'Move back to main window', 'The plugin market version has no backend, so in the CodexHost desktop app tabs can’t open in their own windows. The local build from the repository can (macOS and Windows).', 'How to install it', 'Got it'],
    'zh-CN': ['打开的对话', '新建对话', '关闭标签（不会删除对话）', '关闭标签：', '未命名对话', '关闭标签', '关闭其他标签', '关闭右侧标签', '对话选项…', '侧栏里没有这个对话', '在新窗口中打开', '放回主窗口', '插件市场版没有后端，在 CodexHost 桌面版里不能把标签拆成独立窗口。要用这个功能，请装仓库里带后端的本地构建版（支持 macOS 和 Windows）。', '安装说明', '知道了'],
    'zh-TW': ['已開啟的對話', '新增對話', '關閉分頁（不會刪除對話）', '關閉分頁：', '未命名對話', '關閉分頁', '關閉其他分頁', '關閉右側分頁', '對話選項…', '側邊欄裡沒有這個對話', '在新視窗中開啟', '放回主視窗', '外掛市集版沒有後端，在 CodexHost 桌面版裡不能把分頁拆成獨立視窗。要用這個功能，請安裝儲存庫裡附後端的本機建置版（支援 macOS 和 Windows）。', '安裝說明', '知道了'],
    ja: ['開いているスレッド', '新しいチャット', 'タブを閉じる（スレッドは削除されません）', 'タブを閉じる：', '無題のスレッド', 'タブを閉じる', '他のタブを閉じる', '右側のタブを閉じる', 'スレッドのオプション…', 'サイドバーにありません', '新しいウインドウで開く', 'メインウインドウに戻す', 'プラグインマーケット版にはバックエンドがないため、CodexHost デスクトップアプリではタブを別ウインドウで開けません。リポジトリのバックエンド付きローカルビルド（macOS・Windows 対応）なら開けます。', 'インストール方法', 'OK'],
    ko: ['열린 스레드', '새 채팅', '탭 닫기(스레드는 삭제되지 않음)', '탭 닫기: ', '제목 없는 스레드', '탭 닫기', '다른 탭 닫기', '오른쪽 탭 닫기', '스레드 옵션…', '사이드바에 없음', '새 창에서 열기', '메인 창으로 되돌리기', '플러그인 마켓 버전에는 백엔드가 없어 CodexHost 데스크톱 앱에서는 탭을 별도 창으로 열 수 없습니다. 저장소의 백엔드 포함 로컬 빌드(macOS, Windows 지원)에서는 열 수 있습니다.', '설치 방법', '확인'],
    es: ['Conversaciones abiertas', 'Nuevo chat', 'Cerrar pestaña (la conversación no se elimina)', 'Cerrar pestaña: ', 'Conversación sin título', 'Cerrar pestaña', 'Cerrar las demás pestañas', 'Cerrar pestañas a la derecha', 'Opciones de la conversación…', 'No está en la barra lateral', 'Abrir en una ventana nueva', 'Devolver a la ventana principal', 'La versión del mercado de plugins no tiene backend, así que en la app de escritorio de CodexHost las pestañas no pueden abrirse en su propia ventana. La compilación local del repositorio sí puede (macOS y Windows).', 'Cómo instalarla', 'Entendido'],
    fr: ['Conversations ouvertes', 'Nouveau chat', 'Fermer l’onglet (la conversation est conservée)', 'Fermer l’onglet : ', 'Conversation sans titre', 'Fermer l’onglet', 'Fermer les autres onglets', 'Fermer les onglets à droite', 'Options de la conversation…', 'Absente de la barre latérale', 'Ouvrir dans une nouvelle fenêtre', 'Remettre dans la fenêtre principale', 'La version du marché des plugins n’a pas de backend : dans l’app de bureau CodexHost, les onglets ne peuvent pas s’ouvrir dans leur propre fenêtre. La version locale du dépôt le permet (macOS et Windows).', 'Comment l’installer', 'Compris'],
    de: ['Geöffnete Threads', 'Neuer Chat', 'Tab schließen (Thread bleibt erhalten)', 'Tab schließen: ', 'Unbenannter Thread', 'Tab schließen', 'Andere Tabs schließen', 'Tabs rechts schließen', 'Thread-Optionen…', 'Nicht in der Seitenleiste', 'In neuem Fenster öffnen', 'Zurück ins Hauptfenster', 'Die Version aus dem Plugin-Markt hat kein Backend, daher lassen sich Tabs in der CodexHost-Desktop-App nicht in eigenen Fenstern öffnen. Der lokale Build aus dem Repository kann das (macOS und Windows).', 'Installationsanleitung', 'Verstanden'],
    it: ['Conversazioni aperte', 'Nuova chat', 'Chiudi scheda (la conversazione resta)', 'Chiudi scheda: ', 'Conversazione senza titolo', 'Chiudi scheda', 'Chiudi le altre schede', 'Chiudi le schede a destra', 'Opzioni conversazione…', 'Non presente nella barra laterale', 'Apri in una nuova finestra', 'Riporta nella finestra principale', 'La versione del marketplace non ha un backend, quindi nell’app desktop di CodexHost le schede non si aprono in finestre separate. La build locale del repository lo permette (macOS e Windows).', 'Come installarla', 'Ok'],
    pt: ['Conversas abertas', 'Novo chat', 'Fechar aba (a conversa não é excluída)', 'Fechar aba: ', 'Conversa sem título', 'Fechar aba', 'Fechar outras abas', 'Fechar abas à direita', 'Opções da conversa…', 'Não está na barra lateral', 'Abrir em nova janela', 'Voltar para a janela principal', 'A versão do mercado de plugins não tem backend, então no app para desktop do CodexHost as abas não abrem em janelas próprias. A build local do repositório abre (macOS e Windows).', 'Como instalar', 'Entendi'],
    'pt-PT': ['Conversas abertas', 'Novo chat', 'Fechar separador (a conversa não é eliminada)', 'Fechar separador: ', 'Conversa sem título', 'Fechar separador', 'Fechar os outros separadores', 'Fechar separadores à direita', 'Opções da conversa…', 'Não está na barra lateral', 'Abrir numa nova janela', 'Voltar à janela principal', 'A versão do mercado de plugins não tem backend, por isso na aplicação de ambiente de trabalho do CodexHost os separadores não abrem em janelas próprias. A build local do repositório abre (macOS e Windows).', 'Como instalar', 'Percebi'],
    nl: ['Geopende gesprekken', 'Nieuwe chat', 'Tabblad sluiten (gesprek blijft bewaard)', 'Tabblad sluiten: ', 'Naamloos gesprek', 'Tabblad sluiten', 'Andere tabbladen sluiten', 'Tabbladen rechts sluiten', 'Gespreksopties…', 'Niet in de zijbalk', 'Openen in nieuw venster', 'Terug naar hoofdvenster', 'De versie uit de pluginmarkt heeft geen backend, dus in de CodexHost-desktopapp kunnen tabbladen niet in een eigen venster openen. De lokale build uit de repository kan dat wel (macOS en Windows).', 'Installatie-instructies', 'Begrepen'],
    pl: ['Otwarte wątki', 'Nowy czat', 'Zamknij kartę (wątek pozostaje)', 'Zamknij kartę: ', 'Wątek bez tytułu', 'Zamknij kartę', 'Zamknij pozostałe karty', 'Zamknij karty po prawej', 'Opcje wątku…', 'Brak na pasku bocznym', 'Otwórz w nowym oknie', 'Przenieś do głównego okna', 'Wersja z rynku wtyczek nie ma backendu, więc w aplikacji desktopowej CodexHost karty nie otworzą się w osobnych oknach. Lokalna kompilacja z repozytorium to potrafi (macOS i Windows).', 'Jak ją zainstalować', 'Rozumiem'],
    ru: ['Открытые чаты', 'Новый чат', 'Закрыть вкладку (чат не удаляется)', 'Закрыть вкладку: ', 'Чат без названия', 'Закрыть вкладку', 'Закрыть другие вкладки', 'Закрыть вкладки справа', 'Параметры чата…', 'Нет на боковой панели', 'Открыть в новом окне', 'Вернуть в главное окно', 'В версии из маркета плагинов нет бэкенда, поэтому в настольном приложении CodexHost вкладки нельзя открыть в отдельных окнах. Локальная сборка из репозитория это умеет (macOS и Windows).', 'Как установить', 'Понятно'],
    uk: ['Відкриті чати', 'Новий чат', 'Закрити вкладку (чат не видаляється)', 'Закрити вкладку: ', 'Чат без назви', 'Закрити вкладку', 'Закрити інші вкладки', 'Закрити вкладки праворуч', 'Параметри чату…', 'Немає на бічній панелі', 'Відкрити в новому вікні', 'Повернути в головне вікно', 'У версії з маркету плагінів немає бекенду, тож у настільному застосунку CodexHost вкладки не відкриваються в окремих вікнах. Локальна збірка з репозиторію це вміє (macOS і Windows).', 'Як встановити', 'Зрозуміло'],
    tr: ['Açık sohbetler', 'Yeni sohbet', 'Sekmeyi kapat (sohbet silinmez)', 'Sekmeyi kapat: ', 'Adsız sohbet', 'Sekmeyi kapat', 'Diğer sekmeleri kapat', 'Sağdaki sekmeleri kapat', 'Sohbet seçenekleri…', 'Kenar çubuğunda yok', 'Yeni pencerede aç', 'Ana pencereye geri taşı', 'Eklenti pazarındaki sürümde arka uç yok; bu yüzden CodexHost masaüstü uygulamasında sekmeler ayrı pencerede açılamaz. Depodaki yerel derleme bunu yapabilir (macOS ve Windows).', 'Nasıl kurulur', 'Anladım'],
    vi: ['Cuộc trò chuyện đang mở', 'Cuộc trò chuyện mới', 'Đóng thẻ (không xóa cuộc trò chuyện)', 'Đóng thẻ: ', 'Cuộc trò chuyện chưa đặt tên', 'Đóng thẻ', 'Đóng các thẻ khác', 'Đóng các thẻ bên phải', 'Tùy chọn cuộc trò chuyện…', 'Không có trong thanh bên', 'Mở trong cửa sổ mới', 'Đưa về cửa sổ chính', 'Bản trên chợ plugin không có backend nên trong ứng dụng máy tính CodexHost không thể mở thẻ ra cửa sổ riêng. Bản dựng cục bộ trong kho mã làm được việc này (macOS và Windows).', 'Cách cài đặt', 'Đã hiểu'],
    id: ['Percakapan terbuka', 'Chat baru', 'Tutup tab (percakapan tidak dihapus)', 'Tutup tab: ', 'Percakapan tanpa judul', 'Tutup tab', 'Tutup tab lain', 'Tutup tab di sebelah kanan', 'Opsi percakapan…', 'Tidak ada di bilah samping', 'Buka di jendela baru', 'Kembalikan ke jendela utama', 'Versi dari pasar plugin tidak punya backend, jadi di aplikasi desktop CodexHost tab tidak bisa dibuka di jendela sendiri. Build lokal dari repositori bisa (macOS dan Windows).', 'Cara memasangnya', 'Mengerti'],
    th: ['แชทที่เปิดอยู่', 'แชทใหม่', 'ปิดแท็บ (แชทจะไม่ถูกลบ)', 'ปิดแท็บ: ', 'แชทที่ไม่มีชื่อ', 'ปิดแท็บ', 'ปิดแท็บอื่น', 'ปิดแท็บทางขวา', 'ตัวเลือกแชท…', 'ไม่อยู่ในแถบด้านข้าง', 'เปิดในหน้าต่างใหม่', 'ย้ายกลับไปหน้าต่างหลัก', 'เวอร์ชันจากตลาดปลั๊กอินไม่มีแบ็กเอนด์ จึงเปิดแท็บเป็นหน้าต่างแยกในแอปเดสก์ท็อป CodexHost ไม่ได้ บิลด์ภายในเครื่องจากที่เก็บโค้ดทำได้ (macOS และ Windows)', 'วิธีติดตั้ง', 'รับทราบ'],
  };
  const KEYS = ['bar', 'add', 'closeTip', 'closeLabel', 'untitled', 'close', 'closeOthers', 'closeRight', 'options', 'noRow', 'newWindow', 'moveBack', 'marketNote', 'marketLink', 'gotIt'];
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
  // A thread started in this session keeps a client-side id ("client-new-thread:<uuid>") on its row.
  // CodexHost Web ids can also carry a prefix such as "web-remote:".
  const ID = web ? /^[\w.:-]{1,256}$/ : /^(?:client-new-thread:)?[\w-]{1,100}$/, CLIENT = 'client-new-thread:';
  const abort = new AbortController();
  const opts = { signal: abort.signal };
  // active: the tab shown as selected. appActive: what the app itself reports.
  // pending: a tab the user just picked, shown as selected before the app catches up.
  let tabs = [], active = '', appActive = '', pending = null, scrolledTo = '';
  let disposed = false, timer = 0, suppressed = '', saved = '';
  const AGENT = /^[\w.-]{1,64}$/;
  try { tabs = JSON.parse(store.getItem(key) || '[]').filter(valid).slice(-MAX_TABS).map(stored); } catch {}
  for (const tab of tabs) if (OLD_UNTITLED.has(tab.title)) tab.title = '';
  function valid(t) { return t && typeof t.id === 'string' && ID.test(t.id) && typeof t.title === 'string' && (t.agent === undefined || AGENT.test(t.agent)); }
  function stored({ id, title, agent }) { return agent ? { id, title, agent } : { id, title }; }
  function visible(el) { return el && !el.closest('[data-app-shell-active-page="false"], [inert]') && el.getBoundingClientRect().width > 0; }
  function isLocal(r) { return ['', 'local'].includes(r.getAttribute(attr + 'host-id') || ''); }
  function rowId(r) { return (r.getAttribute(attr + 'id') || '').replace(/^local:/, ''); }
  function sidebarRows() { return document.querySelectorAll(`[${attr}row]`); }
  // A visible local row for this thread, or (with anyRow) a hidden one, e.g. in a collapsed sidebar.
  function rowFor(id, anyRow = false) {
    let fallback = null;
    for (const r of sidebarRows()) {
      if (rowId(r) !== id || !isLocal(r)) continue;
      if (visible(r)) return r;
      fallback ??= r;
    }
    return anyRow ? fallback : null;
  }
  function routeId() {
    const url = new URL(location.href);
    const path = url.searchParams.get('initialRoute') || url.pathname;
    return /^\/local\/([\w-]+)(?:[/?#]|$)/.exec(path)?.[1] || '';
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
  // A draft (CodexHost Web's new chat before its first message) has a tab but is never saved.
  function persist() { try { const value = JSON.stringify(tabs.filter(t => !t.draft).map(stored)); if (value !== saved) { store.setItem(key, value); saved = value; } } catch {} }
  const icon = {
    close: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    plus: '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 2.5v9M2.5 7h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
  };
  const style = css ? Object.assign(document.createElement('style'), { textContent: css }) : null;
  const bar = document.createElement('nav');
  bar.id = 'ruoyu-chat-tabs';
  const list = document.createElement('div'); list.className = 'rt-list'; list.setAttribute('role','tablist'); bar.append(list);
  const add = document.createElement('button'); add.className = 'rt-add'; add.innerHTML = icon.plus;
  add.addEventListener('click', () => newChat(), opts); bar.append(add);
  const menu = document.createElement('div'); menu.id = 'ruoyu-chat-tabs-menu'; menu.setAttribute('role', 'menu'); menu.hidden = true;
  // Shown under the pointer while a tab is dragged out of the bar to open it in its own window.
  const ghost = document.createElement('div'); ghost.id = 'ruoyu-chat-tabs-ghost'; ghost.hidden = true;
  if (style) document.head.append(style);
  // CodexHost Web mounts the bar into the conversation column (see webLayout); menus go in a body container.
  let slot = null, overlay = null;
  if (web) { overlay = web.dom.mount(document.body); overlay?.container.append(menu, ghost); }
  else { dom.mount(bar, document.body); dom.mount(menu, document.body); dom.mount(ghost, document.body); }
  function newChat() {
    if (!web) return navigate('/');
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
  else web.backend.invoke('windows/status').then(r => { if (!disposed && r?.available) popper = shellPopout; }, () => { if (!disposed) marketNote(); });
  // The plugin market only takes packages without a backend, so its version cannot pop tabs out in
  // CodexHost's desktop app. Say so once for each installed version, until the user dismisses it.
  function marketNote() {
    const noteKey = key + ':market-note', seen = version || 'unknown';
    try { if (store.getItem(noteKey) === seen) return; } catch {}
    const note = document.createElement('div'); note.id = 'ruoyu-chat-tabs-note'; note.setAttribute('role', 'status');
    const head = document.createElement('strong'); head.textContent = 'Codex Tabs' + (version ? ' ' + version : '');
    const text = document.createElement('p'); text.textContent = str.marketNote;
    const link = document.createElement('a'); link.textContent = str.marketLink; link.target = '_blank'; link.rel = 'noopener noreferrer';
    link.href = 'https://github.com/yuanruoyu515/chatgpt-codex-tabs/blob/main/' + (lang.startsWith('zh') ? 'README.zh-CN.md' : 'README.md') + '#local-build';
    const ok = document.createElement('button'); ok.type = 'button'; ok.textContent = str.gotIt;
    ok.addEventListener('click', () => { try { store.setItem(noteKey, seen); } catch {} note.remove(); });
    const row = document.createElement('div'); row.append(link, ok);
    note.append(head, text, row);
    overlay?.container.append(note);
  }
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
    const tab = tabs.find(t => t.id === id); if (!tab || !popper || !canPop(tab)) return;
    const w = Math.round(Math.min(Math.max(innerWidth * 0.7, 560), 1000));
    const h = Math.round(Math.min(Math.max(innerHeight * 0.85, 480), 900));
    const x = Math.round(at ? at.x - Math.min(160, w / 4) : window.screenX + 48);
    const y = Math.round(at ? at.y - 14 : window.screenY + 48);
    // The thread moves to the new window, as a browser tab dragged out of its window does.
    popper(tab, { x, y, w, h }).then(ok => { if (ok && !disposed) close(id); });
  }
  // A new chat has no thread yet; in the Codex app, neither has one started in this session
  // until it gets its real id.
  function canPop(tab) { return !tab.draft && !(!web && tab.id.startsWith(CLIENT)); }
  function labels() {
    bar.setAttribute('aria-label', str.bar); add.title = str.add; add.setAttribute('aria-label', str.add);
  }
  labels();
  // Follow a language change in the app's settings without a reload.
  const langWatch = new MutationObserver(() => { if (localize()) { labels(); hideMenu(); render(); } });
  langWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  let spaced, background = '';
  // Follows the main surface when the sidebar is dragged or toggled, without waiting for the next poll.
  const resized = new ResizeObserver(() => layout());
  function layout() {
    if (disposed) return;
    if (web) return webLayout();
    const main = Array.from(document.querySelectorAll('[data-app-shell-main-surface], main')).find(visible);
    const titlebar = Array.from(document.querySelectorAll('[data-app-shell-main-titlebar], header')).find(visible);
    const body = main?.querySelector('[data-app-shell-main-content-layout]');
    const rect = (body || main)?.getBoundingClientRect();
    // If the app layout cannot be identified, fail closed instead of covering the composer.
    const hide = !rect || /(?:\/|^)settings(?:\/|$)/.test(location.href) || !tabs.length;
    if (bar.hidden !== hide) bar.hidden = hide;
    if (hide) { unmark(spaced, 'space'); spaced = null; resized.disconnect(); return; }
    const target = body || main;
    if (spaced !== target) { unmark(spaced, 'space'); spaced = target; resized.disconnect(); resized.observe(target); }
    if (!spaced.hasAttribute(MARK + 'space')) dom.mark(spaced, 'space');
    const top = Math.max(rect.top, titlebar?.getBoundingClientRect().bottom || 0);
    bar.style.left = `${Math.max(0, rect.left)}px`; bar.style.top = `${top}px`;
    bar.style.width = `${rect.width}px`;
    const bg = getComputedStyle(main).backgroundColor;
    if (bg !== background) { background = bg; bar.style.background = bg; bar.style.setProperty('--rt-bg', bg); menu.style.setProperty('--rt-bg', bg); }
  }
  // CodexHost Web: the bar is a row of the conversation column, right under its header, so the
  // conversation below simply gets shorter. Nothing is positioned over the app.
  function webLayout() {
    const conv = document.querySelector('[data-cx-region="conversation"]');
    const hide = !conv || !tabs.length;
    if (bar.hidden !== hide) bar.hidden = hide;
    if (!conv) return;
    if (!slot || !slot.container.isConnected || slot.container.parentElement !== conv) {
      slot?.dispose();
      slot = web.dom.mount(conv, 'prepend');
      if (!slot) return;
      slot.container.className = 'rt-web-slot';
      slot.container.append(bar);
    }
    let header = conv.querySelector('[data-cx-region="topbar"]');
    while (header && header.parentElement !== conv) header = header.parentElement;
    if (header && slot.container.previousSibling !== header) conv.insertBefore(slot.container, header.nextSibling);
  }
  function go(id) {
    if (!id) return;
    if (id === appActive && !pending) return;
    // Select the tab right away; the app's own navigation finishes a moment later.
    if (id !== active) { pending = { id, at: performance.now() }; active = id; render(); }
    const row = web ? null : rowFor(id);
    if (row) row.click(); else openThread(id);
  }
  function close(id) {
    const at = tabs.findIndex(t => t.id === id); if (at < 0) return;
    suppressed = id; tabs.splice(at, 1); persist();
    if (id === active) { active = ''; pending = null; if (tabs.length) go(tabs[Math.min(at, tabs.length - 1)].id); else newChat(); }
    render(); layout();
  }
  // Close several tabs at once; if the selected one goes, `keep` becomes the selection.
  function closeOthers(keep, gone) {
    const ids = new Set(gone.map(t => t.id)); if (!ids.size) return;
    tabs = tabs.filter(t => !ids.has(t.id)); persist();
    if (ids.has(active)) { suppressed = active; active = ''; pending = null; go(keep); }
    render(); layout();
  }
  // One element set per tab, kept across renders: a refresh only touches what changed.
  const nodes = new Map();
  function node(id) {
    let n = nodes.get(id); if (n) return n;
    const item = document.createElement('div'); item.className = 'rt-item'; item.dataset.id = id;
    const open = document.createElement('button'); open.className = 'rt-open'; open.setAttribute('role','tab'); open.dataset.id = id;
    const dot = document.createElement('span'); dot.className = 'rt-dot'; dot.hidden = true;
    const label = document.createElement('span'); label.className = 'rt-label';
    open.append(dot, label);
    const x = document.createElement('button'); x.className = 'rt-close'; x.innerHTML = icon.close;
    item.append(open, x);
    n = { item, open, dot, label, x, title: null, lang: '', kind: null, agentName: '' }; nodes.set(id, n);
    return n;
  }
  function shortcut(i) { return i < 8 ? `⌘${i + 1}` : i === tabs.length - 1 ? '⌘9' : ''; }
  function render() {
    const ids = new Set(tabs.map(t => t.id));
    for (const [id, n] of nodes) if (!ids.has(id)) { n.item.remove(); nodes.delete(id); }
    tabs.forEach((tab, i) => {
      const n = node(tab.id), title = tab.draft ? str.add : tab.title || str.untitled, on = tab.id === active;
      if (n.title !== title || n.lang !== lang) {
        n.title = title; n.lang = lang; n.label.textContent = title; n.x.title = str.closeTip;
        n.open.setAttribute('aria-label', title); n.x.setAttribute('aria-label', str.closeLabel + title);
      }
      const kind = tab.agent || '';
      if (n.kind !== kind) {
        n.open.querySelector('.rt-agent')?.remove();
        const logo = agentIcon(kind); if (logo) n.open.prepend(logo);
        // A logo that is not available yet is looked up again on the next render.
        n.kind = logo || !kind ? kind : null;
        n.agentName = logo?.getAttribute('aria-label') || logo?.dataset.name || '';
      }
      // running: spinner; waiting: needs the user; error; done: finished and not read yet.
      const status = tab.status || '';
      if (n.dot.hidden === !!status) n.dot.hidden = !status;
      if ((n.dot.dataset.state || '') !== status) { if (status) n.dot.dataset.state = status; else delete n.dot.dataset.state; }
      if (n.item.classList.contains('rt-active') !== on) {
        n.item.classList.toggle('rt-active', on);
        n.open.setAttribute('aria-selected', String(on));
        if (on) n.open.setAttribute('aria-current', 'page'); else n.open.removeAttribute('aria-current');
      }
      const tip = [title, n.agentName, shortcut(i)].filter(Boolean).join(' · ');
      if (n.item.title !== tip) n.item.title = tip;
    });
    let ref = list.firstElementChild;
    for (const tab of tabs) {
      const item = nodes.get(tab.id).item;
      if (item === ref) ref = ref.nextElementSibling; else list.insertBefore(item, ref);
    }
    // Scroll only when the selection changes, so a manually scrolled bar stays where the user left it.
    if (active !== scrolledTo) { scrolledTo = active; reveal(nodes.get(active)?.item); }
  }
  function reveal(item) {
    if (!item) return;
    const left = item.offsetLeft, right = left + item.offsetWidth;
    if (left < list.scrollLeft) list.scrollLeft = left - 4;
    else if (right > list.scrollLeft + list.clientWidth) list.scrollLeft = right - list.clientWidth + 4;
  }
  function refresh() {
    if (disposed) return;
    clearTimeout(timer); timer = 0;
    if (drag?.moved) return;  // endDrag() refreshes once the tab is dropped
    if (web) return webRefresh();
    const byId = new Map(); let selected = null;
    for (const r of sidebarRows()) {
      if (!isLocal(r)) continue;
      const id = rowId(r);
      if (!selected && r.getAttribute(attr + 'active') === 'true' && visible(r)) { selected = r; byId.set(id, r); }
      else if (!byId.has(id)) byId.set(id, r);
    }
    appActive = (selected && rowId(selected)) || routeId();
    if (pending && (pending.id === appActive || performance.now() - pending.at > 1500)) pending = null;
    const id = pending ? pending.id : appActive;
    // Keep a just-closed tab suppressed until the app itself has left it: the optimistic
    // selection (pending) can time out while the app still shows the closed thread.
    active = id; if (appActive !== suppressed) suppressed = '';
    for (const t of tabs) {
      let row = byId.get(t.id);
      // After a reload the row carries the thread's real id; follow it by title, once the sidebar has loaded.
      if (!row && t.title && t.id.startsWith(CLIENT) && byId.size) {
        row = [...byId.values()].find(r => r.getAttribute(attr + 'title') === t.title && !tabs.some(x => x.id === rowId(r)));
        if (row) t.id = rowId(row);
      }
      if (row) { t.title = row.getAttribute(attr+'title') || t.title; t.agent = agentOf(row) || t.agent; }
      t.status = deskStatus(row);
    }
    if (id && id !== suppressed && ID.test(id) && !tabs.some(t => t.id === id)) {
      const agent = agentOf(selected), title = selected?.getAttribute(attr+'title') || '';
      tabs.push(agent ? { id, title, agent } : { id, title });
      if (tabs.length > MAX_TABS) tabs.shift();
    }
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
  // When a thread is listed twice, the more urgent state wins.
  const RANK = { '': 0, done: 1, running: 2, error: 3, waiting: 4 };
  const urgent = (a, b) => RANK[b] > RANK[a] ? b : a;
  // CodexHost Web: the selection comes from the active session (extension API). Title, harness and
  // status come from the sidebar row while it is rendered, else from the thread tree (which
  // only holds threads with delegations or handoffs), else from the active session. A tab whose
  // row is in a collapsed folder keeps what it last knew. Rows are only read, never changed.
  // Threads in a project have "session:<id>" rows; the sidebar's Recent list uses "recent:<id>".
  let tree = null;
  const ROW_KEY = /^(?:session|recent):/;
  const WEB_STATUS = { ongoing: 'running', warning: 'waiting', done: 'done' };
  function webRows() {
    const rows = new Map();
    for (const r of document.querySelectorAll('[data-cx-region="sidebar"] :is([data-row-key^="session:"], [data-row-key^="recent:"])')) {
      const id = r.getAttribute('data-row-key').replace(ROW_KEY, '');
      const status = r.querySelector('[data-session-status]')?.getAttribute('data-session-status') || '';
      const info = { title: r.querySelector('[data-session-title]')?.textContent.trim() || '',
        agent: r.querySelector('[data-harness-id]')?.getAttribute('data-harness-id') || '',
        // The row's state: ongoing (a spinner), warning (orange: approval, an answer or a plan
        // review), done (green: finished) or no attribute (idle, the row shows its time).
        status: WEB_STATUS[status] || '' };
      // The same thread can be listed twice (its project and Recent): fill in what the first row lacked.
      const seen = rows.get(id);
      if (!seen) rows.set(id, info);
      else { for (const k of ['title', 'agent']) if (!seen[k]) seen[k] = info[k]; seen.status = urgent(seen.status, info.status); }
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
  // A new chat is a draft until its first message: it gets a "New chat" tab right away, as a new
  // browser tab does. When the message is sent the app replaces the draft with a new thread, and
  // that thread takes over the draft's tab. Leaving the draft unsent drops its tab.
  let lastActive = '';
  function webRefresh() {
    const session = web.session.getActive(), rows = webRows();
    const current = session && ID.test(session.id) ? session.id : '', blank = !!session?.isBlank;
    appActive = current;
    if (pending && (pending.id === appActive || performance.now() - pending.at > 1500)) pending = null;
    const id = pending ? pending.id : appActive;
    active = id; if (appActive !== suppressed) suppressed = '';
    const draft = tabs.find(t => t.draft);
    if (draft && draft.id !== current) {
      if (current && blank && current !== suppressed) draft.id = current;
      else if (current && !blank && lastActive === draft.id && !tabs.some(t => t.id === current)) { delete draft.draft; draft.id = current; draft.title = ''; }
      else tabs.splice(tabs.indexOf(draft), 1);
    } else if (!draft && current && blank && current !== suppressed && !pending) tabs.push({ id: current, title: '', draft: true });
    lastActive = current;
    for (const t of tabs) {
      if (t.draft) { t.status = ''; continue; }
      const info = webInfo(t.id, rows, session); if (!info) continue;
      t.title = info.title || t.title; if (AGENT.test(info.agent)) t.agent = info.agent;
      t.status = info.status;
    }
    if (id && id === appActive && !blank && id !== suppressed && !tabs.some(t => t.id === id)) {
      const info = webInfo(id, rows, session), agent = AGENT.test(info?.agent) ? info.agent : '';
      const title = info?.title || '';
      tabs.push(agent ? { id, title, agent } : { id, title });
      if (tabs.length > MAX_TABS) tabs.shift();
    }
    render(); persist(); layout();
  }
  // A popped-out window asked to move its thread back: it becomes a tab here again and opens.
  // Only fresh requests count, so an old one left in the settings is never replayed.
  const taken = new Set();
  function takeBack(values) {
    const r = values?.[RETURN_KEY];
    if (!r || typeof r.id !== 'string' || !ID.test(r.id) || !(Math.abs(Date.now() - r.at) < 20000)) return;
    const key = r.id + '@' + r.at; if (taken.has(key)) return; taken.add(key);
    if (!tabs.some(t => t.id === r.id)) {
      tabs.push({ id: r.id, title: typeof r.title === 'string' ? r.title.slice(0, 300) : '' });
      if (tabs.length > MAX_TABS) tabs.shift();
      persist();
    }
    if (suppressed === r.id) suppressed = '';
    render(); layout(); go(r.id);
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
  const unsubscribe = [];
  if (web) {
    unsubscribe.push(web.session.onChange(schedule));
    if (web.threads) unsubscribe.push(web.threads.watchTree(next => { tree = next; schedule(); }));
    unsubscribe.push(web.storage.onChange(takeBack));
    // Switching threads rebuilds the conversation column and drops the bar with it. Put it back in
    // the same task, before the next paint, so the conversation never jumps up and down.
    const placed = new MutationObserver(() => {
      if (!tabs.length) return;
      const conv = document.querySelector('[data-cx-region="conversation"]');
      const c = slot?.container;
      if (conv && (!c?.isConnected || c.parentElement !== conv || !c.previousElementSibling?.querySelector?.('[data-cx-region="topbar"]') && !c.previousElementSibling?.matches('[data-cx-region="topbar"]'))) webLayout();
    });
    placed.observe(document.body, { childList: true, subtree: true });
    unsubscribe.push(() => placed.disconnect());
  } else observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:[attr+'active',attr+'title','data-app-shell-active-page','data-sidebar-indicator']});
  window.addEventListener('resize',layout,opts);
  window.addEventListener('popstate',schedule,opts);
  list.addEventListener('click', e => {
    const item = e.target.closest('.rt-item'); if (!item) return;
    if (e.target.closest('.rt-close')) { e.stopPropagation(); close(item.dataset.id); }
    // Mouse presses were handled on pointerdown; this is Enter/Space on a focused tab.
    else if (e.detail === 0 && e.target.closest('.rt-open')) go(item.dataset.id);
  }, opts);
  // Drag to reorder, with pointer events rather than HTML drag and drop: no ghost image, the
  // tab follows the pointer, the others slide aside, and nothing can be dropped into the composer.
  // A tab must never stay stuck to the pointer, so a drag also ends when the release is missed:
  // the pointer comes back with no button down, pointer capture is lost, or the window loses focus.
  let drag = null;
  list.addEventListener('pointerdown', e => {
    if (drag) endDrag(true);  // the release of the previous press never arrived
    // Ctrl-click is a right-click on macOS: leave it to the contextmenu handler.
    if (e.button !== 0 || e.ctrlKey || e.target.closest('.rt-close')) return;
    const item = e.target.closest('.rt-item'); if (!item) return;
    // Select on press, as browsers do; dragging still works from here.
    go(item.dataset.id);
    drag = { id: item.dataset.id, item, pointerId: e.pointerId, startX: e.clientX, x: e.clientX, startY: e.clientY, y: e.clientY, moved: false };
    // Capture from the press on, so the release reaches us wherever the pointer is let go.
    try { list.setPointerCapture(e.pointerId); } catch {}
  }, opts);
  list.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (!(e.buttons & 1)) return endDrag(true);
    drag.x = e.clientX; drag.y = e.clientY; drag.sx = e.screenX; drag.sy = e.screenY;
    // Only where tabs can be dragged out does a vertical move start a drag.
    const moved = popper ? Math.hypot(drag.x - drag.startX, drag.y - drag.startY) : Math.abs(drag.x - drag.startX);
    if (!drag.moved) { if (moved < 5) return; startDrag(); }
    if (popper) detachCheck();
    dragUpdate();
  }, opts);
  list.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pointerId) endDrag(true); }, opts);
  list.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.pointerId) endDrag(false); }, opts);
  list.addEventListener('lostpointercapture', e => { if (drag && e.pointerId === drag.pointerId) endDrag(true); }, opts);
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
  function threadMenu(id, x, y) {
    const row = web ? webRow(id) : rowFor(id, true); if (!row) return;
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, view: window,
      clientX: x, clientY: y, screenX: window.screenX + x, screenY: window.screenY + y, button: 2, buttons: 2 }));
  }
  // Where focus returns when the menu closes: what had it before (the composer after a mouse
  // right-click, the tab after Shift+F10), else the tab the menu was for, else the selected tab.
  let menuFrom = null;
  function tabMenu(id, x, y) {
    if (!tabs.some(t => t.id === id)) return;
    const from = menu.hidden ? document.activeElement : menuFrom?.el;
    menuFrom = { id, el: from };
    const at = tabs.findIndex(t => t.id === id), draft = !!tabs[at].draft, hasRow = !draft && !!(web ? webRow(id) : rowFor(id, true));
    // Positions are looked up again when an item runs: the tab list may change while the menu is open.
    const closeRight = () => { const i = tabs.findIndex(t => t.id === id); if (i >= 0) closeOthers(id, tabs.slice(i + 1)); };
    const closeOther = () => { if (tabs.some(t => t.id === id)) closeOthers(id, tabs.filter(t => t.id !== id)); };
    const entries = [
      [str.close, () => close(id), true],
      [str.closeOthers, closeOther, tabs.length > 1],
      [str.closeRight, closeRight, at < tabs.length - 1],
      null,
      ...popper ? [[str.newWindow, () => popout(id), canPop(tabs[at])]] : [],
      // A new chat has no thread yet, so no thread menu either.
      ...draft ? [] : [hasRow ? [str.options, b => openThreadMenu(id, b), true, 'sub'] : [str.noRow, null, false]],
    ];
    menu.replaceChildren(...entries.map(entry => {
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
    menu.hidden = false;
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
    const el = [from?.el, nodes.get(from?.id)?.open, list.querySelector('.rt-active .rt-open')]
      .find(e => e?.isConnected && e !== document.body && !menu.contains(e));
    el?.focus({ preventScroll: true });
  }
  function hideMenu(refocus = false) {
    if (menu.hidden) return;
    const back = refocus && menu.contains(document.activeElement);
    if (sub) closeSub();
    menu.hidden = true; menu.replaceChildren(); nativeAt = 0;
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
  list.addEventListener('contextmenu', e => {
    const item = e.target.closest('.rt-item'); if (!item) return;
    e.preventDefault(); e.stopPropagation();
    if (!drag?.moved) tabMenu(item.dataset.id, e.clientX, e.clientY);
  }, opts);
  function startDrag() {
    const d = drag, items = [...list.children];
    d.moved = true; d.items = items; d.from = d.to = items.indexOf(d.item);
    d.lefts = items.map(it => it.offsetLeft); d.widths = items.map(it => it.offsetWidth);
    d.width = d.widths[d.from]; d.end = d.lefts.at(-1) + d.widths.at(-1);
    d.gap = items.length > 1 ? d.lefts[1] - d.lefts[0] - d.widths[0] : 0;
    d.scroll0 = list.scrollLeft;
    // The titlebar is a window drag region: the system takes mouse events over it, and a
    // release there would never reach the page. Switch drag regions off until the drop.
    dom.mark(document.documentElement, 'dragging');
    bar.classList.add('rt-reordering'); d.item.classList.remove('rt-settle'); d.item.classList.add('rt-lifted');
    const edge = 36, step = () => {
      if (drag !== d) return;
      const r = list.getBoundingClientRect();
      const v = d.x < r.left + edge ? -(r.left + edge - d.x) : d.x > r.right - edge ? d.x - (r.right - edge) : 0;
      if (v && list.scrollWidth > list.clientWidth) { list.scrollLeft += Math.max(-14, Math.min(14, v / 2.5)); dragUpdate(); }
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
        const tab = tabs.find(t => t.id === d.id), logo = agentIcon(tab?.agent);
        ghost.replaceChildren(...(logo ? [logo] : []), Object.assign(document.createElement('span'), { textContent: tab?.title || str.untitled }));
      }
      ghost.hidden = !out;
    }
    if (out) ghost.style.transform = `translate(${Math.round(d.x + 12)}px, ${Math.round(d.y + 8)}px)`;
  }
  function dragUpdate() {
    const d = drag, start = d.lefts[d.from];
    if (d.out) {
      d.item.style.transform = '';
      if (d.to !== d.from) { d.to = d.from; d.items.forEach(it => { if (it !== d.item) it.style.transform = ''; }); }
      return;
    }
    const left = Math.min(Math.max(start + d.x - d.startX + list.scrollLeft - d.scroll0, 0), d.end - d.width);
    d.item.style.transform = `translateX(${left - start}px)`;
    // Swap with a neighbour once the leading edge crosses its midpoint. Testing the dragged tab's
    // centre instead never reaches the last slot: the clamp stops it exactly on the last midpoint.
    let to = 0;
    d.items.forEach((it, k) => {
      const mid = d.lefts[k] + d.widths[k] / 2;
      if (k < d.from ? left >= mid : k > d.from && left + d.width > mid) to++;
    });
    if (to === d.to) return;
    d.to = to;
    const shift = d.width + d.gap;
    d.items.forEach((it, k) => {
      if (k === d.from) return;
      const s = d.from < k && k <= to ? -shift : to <= k && k < d.from ? shift : 0;
      it.style.transform = s ? `translateX(${s}px)` : '';
    });
  }
  function endDrag(commit) {
    const d = drag; drag = null;
    if (!d) return;
    // Clear `drag` first: releasing capture fires lostpointercapture, which must find nothing to end.
    try { list.releasePointerCapture(d.pointerId); } catch {}
    if (!d.moved) return;
    cancelAnimationFrame(d.raf);
    // Released off the bar: put the tab back, then open it in its own window.
    const detach = d.out && commit; d.out = false;
    if (detach) commit = false;
    bar.classList.remove('rt-detaching'); ghost.hidden = true;
    unmark(document.documentElement, 'dragging');
    const moved = commit && d.to !== d.from;
    const before = d.item.getBoundingClientRect().left;
    if (moved) {
      const at = tabs.findIndex(t => t.id === d.id);
      if (at >= 0) { const [t] = tabs.splice(at, 1); tabs.splice(d.to, 0, t); persist(); }
    } else {
      // Cancelled or dropped in place: let the others slide back.
      d.items.forEach(it => { if (it !== d.item) it.classList.add('rt-settle'); });
    }
    bar.classList.remove('rt-reordering');
    // After a move the new DOM order matches where the others already sit, so they snap invisibly.
    d.items.forEach(it => { it.style.transform = ''; });
    render();
    // Slide the dropped tab from under the pointer into its slot.
    d.item.style.transform = `translateX(${before - d.item.getBoundingClientRect().left}px)`;
    d.item.offsetWidth;
    d.item.classList.add('rt-settle'); d.item.style.transform = '';
    // A plain click on the same tab within the settle time must not leave it looking lifted.
    const done = () => d.items.forEach(it => { if (!(drag?.moved && drag.item === it)) it.classList.remove('rt-settle', 'rt-lifted'); });
    setTimeout(done, 220);
    refresh();
    if (detach) popout(d.id, { x: d.sx, y: d.sy });
  }
  list.addEventListener('auxclick', e => {
    const item = e.target.closest('.rt-item');
    if (item && e.button === 1) { e.preventDefault(); close(item.dataset.id); }
  }, opts);
  // The scrollbar is hidden, so let a vertical mouse wheel scroll the tabs sideways.
  list.addEventListener('wheel', e => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || list.scrollWidth <= list.clientWidth) return;
    e.preventDefault(); list.scrollLeft += e.deltaY;
  }, { passive: false, signal: abort.signal });
  // Avoid rebinding the app's default Cmd+W: closing a tab has an explicit control.
  // Cmd+1-8 pick a position, Cmd+9 the last tab, as in browsers.
  document.addEventListener('keydown', e => {
    if (bar.hidden || e.isComposing || e.altKey || e.ctrlKey || !e.metaKey || e.shiftKey || !/^[1-9]$/.test(e.key)) return;
    const tab = e.key === '9' ? tabs[tabs.length - 1] : tabs[Number(e.key) - 1];
    if (tab) { e.preventDefault(); e.stopImmediatePropagation(); go(tab.id); }
  },{capture:true,signal:abort.signal});
  list.addEventListener('keydown', e => {
    const buttons = Array.from(list.querySelectorAll('.rt-open'));
    const i = buttons.indexOf(document.activeElement); if (i < 0) return;
    let next;
    if (e.key === 'ArrowRight') next = (i+1)%buttons.length;
    if (e.key === 'ArrowLeft') next = (i+buttons.length-1)%buttons.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = buttons.length-1;
    if (next != null) { e.preventDefault(); buttons[next].focus(); }
    if (e.key === 'Delete') { e.preventDefault(); close(buttons[i].dataset.id); }
    if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
      e.preventDefault(); const r = buttons[i].getBoundingClientRect(); tabMenu(buttons[i].dataset.id, r.left, r.bottom);
    }
  },opts);
  const interval = setInterval(refresh,1500);
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (drag) cancelAnimationFrame(drag.raf); drag = null;
    clearInterval(interval); clearInterval(subWatch); clearTimeout(timer);
    observer.disconnect(); langWatch.disconnect(); resized.disconnect(); abort.abort();
    for (const stop of unsubscribe) try { stop(); } catch {}
    unmark(document.documentElement, 'dragging'); unmark(spaced, 'space');
    bar.remove(); menu.remove(); ghost.remove(); style?.remove(); slot?.dispose(); overlay?.dispose();
    if (window.__ruoyuTabs === instance) delete window.__ruoyuTabs;
  }
  const instance = { host: ext ? 'codexhost' : web ? 'codexhost-web' : 'injector', dispose };
  window.__ruoyuTabs = instance;
  (ext || web)?.signal.addEventListener('abort', dispose, { once: true });
  refresh();
  return dispose;
})
