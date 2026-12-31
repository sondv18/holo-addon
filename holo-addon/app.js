import { buildIndex, search, highlight, parseQuery, fold, hostOf, urlKey } from './lib/search.js';
import { loadLibrary, loadSettings, saveSettings, watchLibrary, UNFILED } from './lib/store.js';
import { paintFavicon, waves, previewFor } from './lib/covers.js';

const isPopup = location.search === '?popup';
document.documentElement.classList.toggle('popup', isPopup);

const PAGE = 60;
const ORIGINS = { origins: ['https://*/*', 'http://*/*'] };
const $ = (id) => document.getElementById(id);
const ui = { q: $('q'), list: $('list'), dialog: $('dialog'), toast: $('toast') };
const state = { view: 'all', sub: null, active: -1, shown: PAGE, results: [], index: [], lib: null, settings: null, tab: null };

const VIEWS = {
  all: { label: 'Tất cả', heading: 'Tất cả liên kết', icon: 'layers' },
  starred: { label: 'Yêu thích', icon: 'star' },
  recent: { label: 'Gần đây', icon: 'clock' },
  unfiled: { label: UNFILED, icon: 'inbox' },
};
const ICONS = {
  layers: 'M8 1.8l6.3 3.1L8 8 1.7 4.9zM1.7 8L8 11.1 14.3 8M1.7 11L8 14.1l6.3-3.1',
  star: 'M8 1.6l1.95 4.05 4.45.6-3.25 3.1.8 4.4L8 11.6l-3.95 2.15.8-4.4L1.6 6.25l4.45-.6z',
  clock: 'M8 4.3V8l2.4 1.5M14.3 8A6.3 6.3 0 1 1 1.7 8a6.3 6.3 0 0 1 12.6 0Z',
  inbox: 'M1.8 9.2h3.6l1 1.8h3.2l1-1.8h3.6M3.6 2.6h8.8l1.8 6.6v3.2a1.2 1.2 0 0 1-1.2 1.2H3a1.2 1.2 0 0 1-1.2-1.2V9.2z',
  folder: 'M1.5 4.2A1.4 1.4 0 0 1 2.9 2.8h2.9l1.6 1.7h5.7a1.4 1.4 0 0 1 1.4 1.4v5.9a1.4 1.4 0 0 1-1.4 1.4H2.9a1.4 1.4 0 0 1-1.4-1.4z',
  plus: 'M8 2.5v11M2.5 8h11', check: 'M2.8 8.6l3.4 3.4 7-7.6', close: 'M4 4l8 8M12 4l-8 8', chevron: 'M6 3.5L10.5 8 6 12.5',
  edit: 'M3 13l.7-3L11 2.7 13.3 5 6 12.3z', trash: 'M3 4.5h10M6 4.5V3h4v1.5M4.3 4.5l.6 8.5h6.2l.6-8.5',
  grid: 'M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h4v4h-4z', list: 'M2 4h12M2 8h12M2 12h12',
  expand: 'M9.5 2.5h4v4M13.5 2.5l-4.6 4.6M6.5 13.5h-4v-4M2.5 13.5l4.6-4.6', search: 'M10.8 10.8L14 14M12.2 7.1a5.1 5.1 0 1 1-10.2 0 5.1 5.1 0 0 1 10.2 0Z',
  gear: 'M6.7 1.8h2.6l.4 1.8 1.3.75 1.75-.55 1.3 2.25L12.7 7.3v1.4l1.35 1.25-1.3 2.25-1.75-.55-1.3.75-.4 1.8H6.7l-.4-1.8-1.3-.75-1.75.55-1.3-2.25L3.3 8.7V7.3L1.95 6.05l1.3-2.25L5 4.35l1.3-.75zM10 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
};
function icon(name, className = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', className);
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}
/** Tạo phần tử; nội dung luôn là text node nên tiêu đề link không thể chèn HTML. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node && !k.includes('-') && k !== 'style') node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children.filter((c) => c != null));
  return node;
}
const iconButton = (name, label, onclick) => el('button', { type: 'button', className: 'icon', title: label, 'aria-label': label, onclick }, icon(name));
function folderIcon(color, className) {
  const svg = icon('folder', className);
  if (color) svg.style.setProperty('--c', color);
  return svg;
}
const ALT = navigator.platform.startsWith('Mac') ? '⌥' : 'Alt';
const topFolders = () => state.lib.roots.flatMap((r) => r.children);
const folderNow = () => state.lib.folderById.get(state.view);
/** Thư mục con đang lọc. Trả về chính thư mục đang xem nghĩa là chỉ lấy link nằm trực tiếp trong đó. */
function subNow() {
  const folder = folderNow();
  return folder && [folder, ...folder.children].find((f) => f.id === state.sub);
}
const directCount = (f) => f.count - f.children.reduce((n, c) => n + c.count, 0);
function applyTheme() {
  document.documentElement.style.colorScheme = { light: 'light', dark: 'dark' }[state.settings.theme] ?? 'light dark';
}

/* ---------- Hiển thị ---------- */

const usedAt = (l) => Math.max(l.dateAdded, l.lastUsed, state.settings.openedAt[l.id] ?? 0);
const opensOf = (l) => state.settings.opens[l.id] ?? 0;
const SORTS = {
  new: (a, b) => b.dateAdded - a.dateAdded,
  name: (a, b) => a.title.localeCompare(b.title, 'vi'),
  opens: (a, b) => opensOf(b) - opensOf(a) || usedAt(b) - usedAt(a),
};

function compute() {
  const { lib, view, index, settings } = state;
  const query = ui.q.value.trim();
  if (query) return search(index, query, settings.opens);
  if (view === 'recent') return [...lib.links].sort((a, b) => usedAt(b) - usedAt(a)).slice(0, 50);
  let links = lib.links;
  if (view === 'starred') links = links.filter((l) => l.starred);
  else if (view === 'unfiled') links = links.filter((l) => l.unfiled);
  else if (view !== 'all') {
    const inside = new Set();
    const only = subNow();
    if (only === folderNow()) inside.add(only.id);
    else (function add(f) { inside.add(f.id); f.children.forEach(add); })(only ?? folderNow());
    links = links.filter((l) => inside.has(l.parentId));
  }
  return [...links].sort(SORTS[settings.sort] ?? SORTS.new);
}

function render() {
  if (!VIEWS[state.view] && !folderNow()) state.view = 'all';
  state.results = compute();
  state.active = Math.min(state.active, state.results.length - 1);
  renderNav();
  renderMain();
  renderSave();
}

function refresh() {
  state.shown = PAGE;
  state.results = compute();
  state.active = ui.q.value.trim() && state.results.length ? 0 : -1;
  renderNav();
  renderMain();
  $('scroll').scrollTop = 0;
}

function select(view) {
  state.view = view;
  state.sub = null;
  $('subs').scrollTop = 0;
  ui.q.value = '';
  refresh();
  ui.q.focus();
}

function renderNav() {
  const { lib, settings } = state;
  const searching = Boolean(ui.q.value.trim());
  const isOn = (v) => !searching && state.view === v;
  const counts = { all: lib.links.length, starred: lib.links.filter((l) => l.starred).length, unfiled: lib.links.filter((l) => l.unfiled).length };
  $('views').replaceChildren(...Object.entries(VIEWS).map(([id, v]) =>
    el('button', { type: 'button', className: `view${isOn(id) ? ' on' : ''}`, 'aria-current': isOn(id), onclick: () => select(id) },
      icon(v.icon), el('span', { className: 'cut' }, v.label),
      counts[id] ? el('span', { className: 'num' }, counts[id].toLocaleString('vi')) : null)));

  const collapsed = new Set(settings.collapsed);
  const branch = (folders) => el('ul', {}, ...folders.map((f) => {
    const open = !collapsed.has(f.id);
    const twist = f.children.length ? el('button', {
      type: 'button', className: 'twist', 'aria-expanded': String(open), 'aria-label': `${open ? 'Thu gọn' : 'Mở'} ${f.title}`,
      onclick: () => {
        open ? collapsed.add(f.id) : collapsed.delete(f.id);
        settings.collapsed = [...collapsed];
        saveSettings({ collapsed: settings.collapsed });
        renderNav();
      } }, icon('chevron')) : null;
    return el('li', {},
      el('div', { className: `row${isOn(f.id) ? ' on' : ''}`, 'data-id': f.id, draggable: !f.locked }, twist,
        el('button', { type: 'button', className: 'go', title: `${f.path}: ${f.count} liên kết${f.locked ? '' : `\nKéo để sắp xếp, hoặc ${ALT}+↑ ↓`}`,
          'aria-keyshortcuts': 'Alt+ArrowUp Alt+ArrowDown', 'aria-current': isOn(f.id), onclick: () => select(f.id) },
          folderIcon(f.color, 'solid'), el('span', { className: 'cut' }, f.title))),
      open && f.children.length ? branch(f.children) : null);
  }));
  const top = topFolders();
  // Vẽ lại cây làm mất focus, nên nhớ nút đang chọn để trả lại.
  const focused = $('tree').contains(document.activeElement) ? document.activeElement : null;
  const focusId = focused?.closest('.row')?.dataset.id;
  $('tree').replaceChildren(top.length ? branch(top) : el('p', { className: 'hint' }, 'Bấm dấu + để tạo thư mục đầu tiên.'));
  if (focusId) {
    const row = $('tree').querySelector(`[data-id="${CSS.escape(focusId)}"]`);
    (row?.querySelector(focused.classList.contains('twist') ? '.twist' : '.go') ?? row?.querySelector('.go'))?.focus();
  }
}

function renderQuick(show) {
  const seen = new Set();
  const picks = show ? [...state.lib.links]
    .sort((a, b) => opensOf(b) - opensOf(a) || b.starred - a.starred || usedAt(b) - usedAt(a))
    .filter((l) => { const h = hostOf(l.url); return h && !seen.has(h) && seen.add(h); })
    .slice(0, isPopup ? 6 : 10) : [];
  $('quick').hidden = !picks.length;
  $('tiles').replaceChildren(...picks.map((link) => {
    const tile = el('span', { className: 'tile' });
    tile.append(paintFavicon(link.url, tile));
    return el('a', { ...linkProps(link), className: 'quick' }, tile, el('span', { className: 'cut' }, link.title));
  }));
}

function renderSubs(folder) {
  const focused = $('subs').contains(document.activeElement) ? document.activeElement.dataset.sub : null;
  const current = folder && subNow();
  const { scrollTop } = $('subs');
  const chip = (id, label, count, glyph) => el('button', {
    type: 'button', className: 'chip', 'data-sub': id ?? '', 'aria-pressed': String((current?.id ?? null) === id),
    onclick: () => { state.sub = current?.id === id ? null : id; refresh(); },
  }, glyph, el('span', { className: 'cut' }, label), el('span', { className: 'num' }, count.toLocaleString('vi')));
  const direct = folder ? directCount(folder) : 0;
  $('subs').hidden = !folder?.children.length;
  $('subs').replaceChildren(...($('subs').hidden ? [] : [
    chip(null, 'Tất cả', folder.count),
    ...folder.children.map((f) => chip(f.id, f.title, f.count, folderIcon(f.color, 'solid'))),
    direct || current === folder ? chip(folder.id, 'Không thuộc thư mục con', direct) : null,
  ].filter(Boolean)));
  $('subs').scrollTop = scrollTop;
  if (focused != null) $('subs').querySelector(`[data-sub="${CSS.escape(focused)}"]`)?.focus();
}

function renderMain() {
  const query = ui.q.value.trim();
  const folder = query ? null : folderNow();
  const view = VIEWS[state.view];
  const { terms, folders } = parseQuery(query);
  $('clear').hidden = !query;
  $('kbd').hidden = Boolean(query);
  renderQuick(!query && state.view === 'all');
  $('heading').textContent = query ? 'Kết quả' : folder?.title ?? view.heading ?? view.label;
  $('count').textContent = `${state.results.length.toLocaleString('vi')} liên kết`;
  $('folderActions').replaceChildren(...(folder && !folder.locked ? [
    iconButton('edit', 'Sửa thư mục', () => folderDialog(folder)),
    iconButton('trash', 'Xóa thư mục', () => deleteFolderDialog(folder)),
  ] : []));
  renderSubs(folder);
  const wanted = [...folders, terms.join(' ')].filter((t) => t.length > 1);
  $('folderHits').replaceChildren(...(wanted.length ? state.lib.folders.filter((f) => !f.system && wanted.some((t) => fold(f.title).includes(t))).slice(0, 6) : [])
    .map((f) => el('button', { type: 'button', className: 'chip', title: f.path, onclick: () => select(f.id) }, folderIcon(f.color, 'solid'), f.title)));
  // Khi tìm kiếm luôn dùng dạng danh sách để dò bằng phím mũi tên cho nhanh.
  const layout = query ? 'list' : state.settings.layout;
  $('layout').hidden = Boolean(query);
  $('sort').hidden = Boolean(query) || state.view === 'recent';
  $('layout').replaceChildren(...[['grid', 'Dạng thẻ'], ['list', 'Dạng danh sách']].map(([name, label]) => {
    const b = iconButton(name, label, () => { state.settings.layout = name; saveSettings({ layout: name }); state.active = -1; renderMain(); });
    b.setAttribute('aria-pressed', String(layout === name));
    return b;
  }));
  ui.list.className = state.results.length ? layout : '';
  ui.list.replaceChildren(...(state.results.length
    ? state.results.slice(0, state.shown).map((link, i) => item(link, i, terms))
    : [emptyState(query, folder)]));
}

function showMore() {
  if (state.shown >= state.results.length) return;
  const { terms } = parseQuery(ui.q.value);
  const from = state.shown;
  state.shown += PAGE;
  ui.list.append(...state.results.slice(from, state.shown).map((link, i) => item(link, from + i, terms)));
}

function marked(className, text, terms) {
  return el('span', { className }, ...(terms.length
    ? highlight(text, terms).map((p) => (p.hit ? el('mark', {}, p.text) : p.text)) : [text]));
}

function linkProps(link) {
  return {
    href: /^javascript:/i.test(link.url) ? '#' : link.url, title: `${link.title}\n${link.url}`, draggable: false,
    onclick: (e) => { e.preventDefault(); openLink(link, e.metaKey || e.ctrlKey); },
    onauxclick: (e) => { if (e.button === 1) { e.preventDefault(); openLink(link, true); } },
  };
}

function item(link, i, terms) {
  const grid = ui.list.className === 'grid';
  let cover = null;
  if (grid) {
    cover = el('span', { className: 'cover' });
    cover.append(waves(hostOf(link.url)), el('span', { className: 'badge' }, paintFavicon(link.url, cover)));
    if (state.settings.previews) previewFor(link.url, state.settings.covers, saveSettings, cover, (src) => {
      const img = el('img', { className: 'shot', alt: '', src, referrerPolicy: 'no-referrer', onerror: () => img.remove() });
      cover.append(img);
    });
  }
  const star = iconButton('star', link.starred ? 'Bỏ yêu thích' : 'Thêm vào yêu thích', () => toggleStar(link));
  star.classList.add('star');
  star.setAttribute('aria-pressed', String(link.starred));
  return el('div', { className: `item${i === state.active ? ' active' : ''}` },
    el('a', linkProps(link), cover,
      paintFavicon(link.url),
      marked('t cut', link.title, terms),
      marked('u cut', hostOf(link.url) || link.url, terms),
      el('span', { className: 'f', title: link.path },
        folderIcon(link.color, 'soft'), el('span', { className: 'cut' }, [link.folderTitle, ...link.tags.map((t) => `#${t}`)].join(' ')))),
    star,
    link.locked ? null : el('span', { className: 'acts' },
      iconButton('edit', `Sửa ${link.title}`, () => linkDialog({ link })),
      iconButton('trash', `Xóa ${link.title}`, () => removeLink(link))));
}

async function toggleStar(link) {
  const { stars } = state.settings, key = urlKey(link.url);
  if (stars[key]) delete stars[key]; else stars[key] = true;
  await saveSettings({ stars });
  await reload();
}

function emptyState(query, folder) {
  const box = (title, text, action) => el('div', { className: 'empty' }, el('b', {}, title), text, action ? el('div', {}, action) : null);
  if (query) return box(`Không thấy link nào khớp “${query}”`, 'Thử ít từ hơn, gõ @ kèm tên thư mục hoặc # kèm tên thẻ.');
  if (state.view === 'starred') return box('Chưa có link yêu thích', 'Bấm ngôi sao trên một link để thêm vào đây.');
  if (state.view === 'unfiled') return box('Mọi link đều đã có thư mục', 'Link chưa nằm trong thư mục nào sẽ hiện ở đây.');
  return box(folder ? 'Thư mục này chưa có link' : 'Chưa có link nào', 'Link bạn lưu sẽ hiện ở đây.',
    el('button', { type: 'button', className: 'plain', onclick: startSave }, icon('plus'), isPopup ? 'Lưu tab' : 'Thêm link'));
}

/* ---------- Thao tác ---------- */

let toastTimer;
function toast(text, ...actions) {
  clearTimeout(toastTimer);
  ui.toast.replaceChildren(el('span', { className: 'cut' }, text),
    ...actions.map((a) => el('button', { type: 'button', onclick: () => { ui.toast.hidden = true; a.run(); } }, a.label)));
  ui.toast.hidden = false;
  toastTimer = setTimeout(() => { ui.toast.hidden = true; }, actions.length ? 8000 : 3500);
}

async function openLink(link, background = false) {
  try {
    // Ghi trước khi mở: popup sẽ đóng ngay khi tab mới hiện lên.
    state.settings.opens[link.id] = (state.settings.opens[link.id] || 0) + 1;
    state.settings.openedAt[link.id] = Date.now();
    await saveSettings({ opens: state.settings.opens, openedAt: state.settings.openedAt });
    await chrome.tabs.create({ url: link.url, active: !background });
    if (background) toast(`Đã mở “${link.title}” ở tab nền`);
  } catch {
    toast('Chrome không cho addon mở địa chỉ này');
  }
}

async function removeLink(link) {
  try {
    await chrome.bookmarks.remove(link.id);
    await reload();
    toast(`Đã xóa “${link.title}”`, { label: 'Hoàn tác', run: async () => {
      try {
        await chrome.bookmarks.create({ parentId: link.parentId, index: link.index, title: link.title, url: link.url });
        await reload();
      } catch { toast('Không khôi phục được, thư mục cũ đã thay đổi'); }
    } });
  } catch { toast('Không xóa được link này'); }
}

/* ---------- Sắp xếp thư mục ---------- */

const contains = (folder, id) => folder.id === id || folder.children.some((f) => contains(f, id));

/** where: 'before' | 'after' | 'into' so với thư mục đích. */
async function moveFolder(folder, target, where) {
  if (folder.locked || target.locked || contains(folder, target.id)) return;
  // Chrome tính index theo danh sách trước khi gỡ thư mục ra khỏi chỗ cũ.
  const to = where === 'into' ? { parentId: target.id }
    : { parentId: target.parentId, index: target.index + (where === 'after' ? 1 : 0) };
  const { id, title, parentId, index } = folder;
  if (to.parentId === parentId && (where === 'into' || to.index === index || to.index === index + 1)) return;
  try {
    await chrome.bookmarks.move(id, to);
    if (where === 'into' && state.settings.collapsed.includes(target.id)) {
      state.settings.collapsed = state.settings.collapsed.filter((x) => x !== target.id);
      saveSettings({ collapsed: state.settings.collapsed });
    }
    await reload();
    toast(where === 'into' ? `Đã chuyển “${title}” vào “${target.title}”` : `Đã đổi vị trí “${title}”`, { label: 'Hoàn tác', run: async () => {
      try {
        const now = state.lib.folderById.get(id);
        await chrome.bookmarks.move(id, { parentId, index: now.parentId === parentId && now.index < index ? index + 1 : index });
        await reload();
      } catch { toast('Không hoàn tác được, thư mục đã thay đổi'); }
    } });
  } catch { toast('Chrome không cho chuyển thư mục này'); }
}

let dragId = null;
let drop = null;
function clearDrop() {
  drop = null;
  $('tree').querySelectorAll('.before, .after, .into').forEach((n) => n.classList.remove('before', 'after', 'into'));
}

/** Tìm chỗ thả ứng với vị trí chuột; null nếu không thả được. */
function dropAt(e) {
  const dragged = state.lib.folderById.get(dragId);
  if (!dragged) return null;
  const row = e.target.closest('.row');
  let target, where;
  if (row) {
    target = state.lib.folderById.get(row.dataset.id);
    const { top, height } = row.getBoundingClientRect();
    const y = (e.clientY - top) / height;
    where = y < 0.3 ? 'before' : y > 0.7 ? 'after' : 'into';
    // Mép dưới của thư mục đang mở chính là chỗ trước thư mục con đầu tiên.
    if (where === 'after' && target?.children.length && !state.settings.collapsed.includes(target.id)) [target, where] = [target.children[0], 'before'];
  } else {
    const last = topFolders().filter((f) => !f.locked).at(-1);
    const node = last && $('tree').querySelector(`[data-id="${CSS.escape(last.id)}"]`)?.closest('li');
    if (!node || e.clientY < node.getBoundingClientRect().bottom) return null;
    [target, where] = [last, 'after'];
  }
  return target && !target.locked && !contains(dragged, target.id) ? { target, where } : null;
}

$('tree').addEventListener('dragstart', (e) => {
  const row = e.target.closest?.('.row');
  if (!row) return;
  dragId = row.dataset.id;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', state.lib.folderById.get(dragId).title);
  row.classList.add('dragging');
});
$('tree').addEventListener('dragover', (e) => {
  if (!dragId) return;
  clearDrop();
  drop = dropAt(e);
  if (!drop) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  $('tree').querySelector(`[data-id="${CSS.escape(drop.target.id)}"]`)?.classList.add(drop.where);
});
$('tree').addEventListener('dragleave', (e) => { if (!$('tree').contains(e.relatedTarget)) clearDrop(); });
$('tree').addEventListener('drop', (e) => {
  if (!dragId) return;
  e.preventDefault();
  const dragged = state.lib.folderById.get(dragId), at = dropAt(e);
  clearDrop();
  if (at) moveFolder(dragged, at.target, at.where);
});
// Nghe ở document vì cây có thể được vẽ lại trong lúc kéo.
document.addEventListener('dragend', () => {
  dragId = null;
  clearDrop();
  $('tree').querySelector('.dragging')?.classList.remove('dragging');
});
$('tree').addEventListener('keydown', (e) => {
  const step = e.altKey && { ArrowDown: 1, ArrowUp: -1 }[e.key];
  const folder = step && state.lib.folderById.get(e.target.closest('.row')?.dataset.id);
  if (!folder) return;
  e.preventDefault();
  const parent = state.lib.folderById.get(folder.parentId);
  const siblings = parent.system ? topFolders() : parent.children;
  const next = siblings[siblings.indexOf(folder) + step];
  if (next) moveFolder(folder, next, step > 0 ? 'after' : 'before');
});

/* ---------- Hộp thoại ---------- */

function openDialog({ title, body, submit, danger, onsubmit }) {
  const err = el('p', { className: 'err', role: 'alert', hidden: true });
  const form = el('form', { onsubmit: async (e) => {
    e.preventDefault();
    try { await onsubmit(); ui.dialog.close(); await reload(); }
    catch (x) { err.textContent = x.friendly ?? 'Chrome từ chối thay đổi này. Hãy thử lại.'; err.hidden = false; }
  } }, el('h2', {}, title), ...body, err, el('div', { className: 'foot' },
    el('button', { type: 'button', className: 'plain', onclick: () => ui.dialog.close() }, 'Hủy'),
    el('button', { className: `primary${danger ? ' danger' : ''}` }, submit)));
  ui.dialog.replaceChildren(form);
  if (!ui.dialog.open) ui.dialog.showModal();
  const field = form.querySelector('input');
  field?.focus();
  field?.select();
}
const fail = (friendly) => Object.assign(new Error(friendly), { friendly });

function folderSelect(selected, exclude) {
  const skip = new Set();
  if (exclude) (function add(f) { skip.add(f.id); f.children.forEach(add); })(exclude);
  return el('select', {}, ...state.lib.folders.filter((f) => !f.locked && !skip.has(f.id)).map((f) =>
    el('option', { value: f.id, selected: f.id === selected }, f.system ? `${UNFILED} (${f.title})` : '\u2003'.repeat(f.depth) + f.title)));
}

function defaultFolder() {
  const { lib, settings } = state;
  const usable = (f) => f && !f.locked;
  return [subNow(), folderNow(), lib.folderById.get(settings.lastFolder), lib.roots.find((f) => f.folderType === 'bookmarks-bar'), ...lib.roots].find(usable)?.id;
}

function parseUrl(text) {
  const value = text.trim();
  if (!value) throw fail('Hãy nhập địa chỉ link.');
  if (/\s/.test(value)) throw fail('Địa chỉ không được có dấu cách.');
  for (const candidate of [value, `https://${value}`]) {
    // "localhost:3000" cũng parse được như một scheme, nên thử thêm https://
    if (candidate === value && !/^[a-z][a-z\d+.-]*:(\/\/|[^\d])/i.test(value)) continue;
    try { return new URL(candidate).href; } catch { /* thử cách tiếp theo */ }
  }
  throw fail('Địa chỉ này chưa đúng. Ví dụ: https://github.com');
}

function linkDialog({ link, title = '', url = '', duplicate = false }) {
  const name = el('input', { value: link?.title ?? title, maxLength: 500 });
  const address = el('input', { value: link?.url ?? url, inputMode: 'url', spellcheck: false });
  const folder = folderSelect(link?.parentId ?? defaultFolder());
  const tags = el('input', { value: (link?.tags ?? []).join(', '), placeholder: 'ai, tài liệu', spellcheck: false });
  openDialog({
    title: duplicate ? 'Link này đã được lưu' : link ? 'Sửa link' : 'Lưu link',
    submit: link ? 'Lưu thay đổi' : 'Lưu',
    body: [
      duplicate ? el('p', { className: 'note' }, `Đang nằm trong ${link.path || UNFILED}. Bạn có thể đổi tên hoặc chuyển thư mục.`) : null,
      el('label', {}, 'Tên', name), el('label', {}, 'Địa chỉ', address), el('label', {}, 'Thư mục', folder),
      el('label', {}, 'Thẻ, cách nhau bằng dấu phẩy', tags),
    ].filter(Boolean),
    onsubmit: async () => {
      const data = { title: name.value.trim(), url: address.value === link?.url ? link.url : parseUrl(address.value) };
      data.title ||= hostOf(data.url) || data.url;
      const twin = state.lib.links.find((l) => l.id !== link?.id && urlKey(l.url) === urlKey(data.url));
      if (!link && twin) throw fail(`Link này đã có trong ${twin.path || UNFILED}.`);
      if (link) {
        await chrome.bookmarks.update(link.id, data);
        if (folder.value !== link.parentId) await chrome.bookmarks.move(link.id, { parentId: folder.value });
      } else {
        await chrome.bookmarks.create({ ...data, parentId: folder.value });
      }
      const s = state.settings, key = urlKey(data.url);
      if (link && urlKey(link.url) !== key && s.stars[urlKey(link.url)]) s.stars[key] = true;
      s.tags[key] = [...new Set(tags.value.split(',').map((t) => t.trim().replace(/^#/, '').replace(/\s+/g, '-')).filter(Boolean))];
      if (!s.tags[key].length) delete s.tags[key];
      s.lastFolder = folder.value;
      await saveSettings({ lastFolder: s.lastFolder, tags: s.tags, stars: s.stars });
      toast(`Đã lưu vào ${state.lib.folderById.get(folder.value).path || UNFILED}`);
    },
  });
}

/** Link đã lưu ứng với tab đang mở, nếu có. */
const savedTab = () => state.tab?.url && state.lib.links.find((l) => !l.locked && urlKey(l.url) === urlKey(state.tab.url));

/** Lưu nhanh vào "Dấu trang khác" để không làm chật thanh dấu trang của Chrome. */
function quickFolder() {
  const roots = state.lib.roots.filter((f) => !f.locked);
  return roots.find((f) => f.folderType === 'other') ?? roots[0];
}

function renderSave() {
  const saved = savedTab();
  const canPick = Boolean(state.tab?.url) && !saved;
  $('save').replaceChildren(icon(saved ? 'check' : 'plus'), saved ? 'Đã lưu' : isPopup ? 'Lưu tab' : 'Thêm link');
  $('save').title = saved ? `Đang nằm trong ${saved.path || UNFILED}. Bấm để sửa hoặc chuyển thư mục.` : '';
  $('save').classList.toggle('done', Boolean(saved));
  $('saveMenu').hidden = !canPick;
}

function startSave() {
  if (!state.tab?.url) return linkDialog({});
  const saved = savedTab();
  return saved ? linkDialog({ link: saved, duplicate: true }) : saveTabTo(quickFolder());
}

let saving = false;
async function saveTabTo(folder) {
  if (saving || savedTab()) return;
  saving = true;
  const { title, url } = state.tab;
  try {
    const { id } = await chrome.bookmarks.create({ parentId: folder.id, title: title || hostOf(url) || url, url });
    await reload();
    toast(`Đã lưu vào ${folder.path || UNFILED}`,
      { label: 'Chuyển thư mục', run: () => { const link = state.lib.links.find((l) => l.id === id); if (link) linkDialog({ link }); } },
      { label: 'Hoàn tác', run: async () => {
        try { await chrome.bookmarks.remove(id); } catch { /* đã bị xóa ở nơi khác */ }
        await reload();
      } });
  } catch { toast('Không lưu được tab này'); }
  finally { saving = false; }
}

function openSaveMenu() {
  const menu = $('menu');
  const pick = (label, glyph, depth, run) => el('button', { type: 'button', role: 'menuitem', style: `padding-left:${10 + depth * 14}px`,
    onclick: () => { menu.hidePopover(); run(); } }, glyph, el('span', { className: 'cut' }, label));
  menu.replaceChildren(
    pick(UNFILED, icon('inbox'), 0, () => saveTabTo(quickFolder())),
    ...state.lib.folders.filter((f) => !f.system && !f.locked).map((f) =>
      pick(f.title, folderIcon(f.color, 'solid'), Math.min(f.depth - 1, 5), () => saveTabTo(f))),
    el('hr'),
    pick('Sửa tên và thẻ trước khi lưu', icon('edit'), 0, () => linkDialog({ title: state.tab.title, url: state.tab.url })),
  );
  menu.showPopover();
  menu.querySelector('button').focus();
}

function folderDialog(folder) {
  const name = el('input', { value: folder?.title ?? '', maxLength: 200 });
  const parent = folderSelect(folder?.parentId ?? defaultFolder(), folder);
  openDialog({
    title: folder ? 'Sửa thư mục' : 'Tạo thư mục', submit: folder ? 'Lưu thay đổi' : 'Tạo thư mục',
    body: [el('label', {}, 'Tên', name), el('label', {}, 'Nằm trong', parent)],
    onsubmit: async () => {
      const title = name.value.trim();
      if (!title) throw fail('Hãy đặt tên cho thư mục.');
      if (folder) {
        await chrome.bookmarks.update(folder.id, { title });
        if (parent.value !== folder.parentId) await chrome.bookmarks.move(folder.id, { parentId: parent.value });
      } else {
        state.view = (await chrome.bookmarks.create({ parentId: parent.value, title })).id;
        ui.q.value = '';
      }
    },
  });
}

function deleteFolderDialog(folder) {
  openDialog({
    title: `Xóa “${folder.title}”?`, submit: 'Xóa thư mục', danger: true,
    body: [el('p', {}, folder.count
      ? `${folder.count} link và mọi thư mục con bên trong cũng bị xóa khỏi bookmark của Chrome. Không hoàn tác được.`
      : 'Thư mục này không có link nào, nhưng thư mục con (nếu có) cũng bị xóa. Không hoàn tác được.')],
    onsubmit: async () => { await chrome.bookmarks.removeTree(folder.id); state.view = 'all'; },
  });
}

function settingsDialog() {
  const s = state.settings;
  const theme = el('select', {}, ...[['system', 'Theo hệ thống'], ['light', 'Sáng'], ['dark', 'Tối']].map(([value, label]) =>
    el('option', { value, selected: s.theme === value }, label)));
  const previews = el('input', { type: 'checkbox', checked: s.previews });
  openDialog({
    title: 'Cài đặt', submit: 'Lưu thay đổi',
    body: [
      el('label', {}, 'Giao diện', theme),
      el('label', { className: 'check' }, previews, 'Lấy ảnh bìa từ trang web'),
      el('p', { className: 'hint' }, 'Khi bật, Holo tự truy cập các trang bạn đã lưu để lấy ảnh giới thiệu, nên Chrome sẽ hỏi quyền đọc trang web. Khi tắt, ảnh bìa được vẽ từ màu biểu tượng của trang.'),
      el('button', { type: 'button', className: 'link', onclick: () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }) }, 'Đổi phím tắt mở Holo'),
    ],
    onsubmit: async () => {
      const wanted = previews.checked;
      s.theme = theme.value;
      applyTheme();
      // Xin quyền trước mọi await khác, vì Chrome chỉ cho hỏi ngay sau cú bấm.
      // Lưu song song: popup có thể đóng khi hộp hỏi quyền hiện ra.
      const saved = saveSettings({ theme: s.theme, previews: wanted });
      const granted = !wanted || await chrome.permissions.request(ORIGINS);
      await saved;
      s.previews = wanted && granted;
      if (!granted) { await saveSettings({ previews: false }); throw fail('Chưa có quyền đọc trang web nên chưa bật được ảnh bìa.'); }
    },
  });
}

/* ---------- Bàn phím ---------- */

function move(step) {
  if (!state.results.length) return;
  const next = state.active < 0 ? 0 : state.active + step;
  state.active = Math.max(0, Math.min(state.results.length - 1, next));
  while (state.active >= state.shown) showMore();
  ui.list.querySelector('.active')?.classList.remove('active');
  const node = ui.list.children[state.active];
  node.classList.add('active');
  node.scrollIntoView({ block: 'nearest' });
}

document.addEventListener('keydown', (e) => {
  if (e.isComposing) return; // đang gõ dở bằng bộ gõ tiếng Việt
  if (e.key === 'Escape') {
    if ($('menu').matches(':popover-open')) { e.preventDefault(); $('menu').hidePopover(); ui.q.focus(); return; }
    if (ui.dialog.open) { e.preventDefault(); ui.dialog.close(); }
    else if (ui.q.value) { e.preventDefault(); ui.q.value = ''; refresh(); ui.q.focus(); }
    return;
  }
  if (ui.dialog.open) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ui.q.focus(); ui.q.select(); return; }
  if (e.key === '/' && e.target !== ui.q) { e.preventDefault(); ui.q.focus(); return; }
  if (e.target !== ui.q) return;
  const grid = ui.list.className === 'grid';
  const columns = grid ? getComputedStyle(ui.list).gridTemplateColumns.split(' ').length : 1;
  const steps = { ArrowDown: columns, ArrowUp: -columns, ...(grid && { ArrowRight: 1, ArrowLeft: -1 }) };
  if (steps[e.key]) { e.preventDefault(); move(steps[e.key]); }
  else if (e.key === 'Enter' && state.results[state.active]) {
    e.preventDefault();
    openLink(state.results[state.active], e.metaKey || e.ctrlKey);
  }
});

/* ---------- Khởi động ---------- */

async function reload() {
  state.lib = await loadLibrary(state.settings.colors);
  if (Object.keys(state.lib.colors).length > Object.keys(state.settings.colors).length) {
    state.settings.colors = state.lib.colors;
    saveSettings({ colors: state.lib.colors });
  }
  for (const link of state.lib.links) {
    const key = urlKey(link.url);
    link.starred = Boolean(state.settings.stars[key]);
    link.tags = state.settings.tags[key] ?? [];
  }
  state.index = buildIndex(state.lib.links);
  render();
}

$('clear').append(icon('close'));
$('newFolder').append(icon('plus'));
$('expand').prepend(icon('expand'));
$('glass').append(icon('search'));
$('settings').prepend(icon('gear'));
$('settings').addEventListener('click', settingsDialog);
$('kbd').textContent = navigator.platform.startsWith('Mac') ? '⌘ K' : 'Ctrl K';
$('sort').addEventListener('change', (e) => { state.settings.sort = e.target.value; saveSettings({ sort: e.target.value }); refresh(); });
$('expand').hidden = !isPopup;
$('saveMenu').append(icon('chevron'));
$('saveMenu').addEventListener('click', openSaveMenu);
$('menu').addEventListener('toggle', (e) => $('saveMenu').setAttribute('aria-expanded', String(e.newState === 'open')));
$('menu').addEventListener('keydown', (e) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const items = [...$('menu').querySelectorAll('button')];
  items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus();
});
$('save').addEventListener('click', startSave);
$('newFolder').addEventListener('click', () => folderDialog());
$('expand').addEventListener('click', () => chrome.tabs.create({ url: chrome.runtime.getURL('app.html') }));
$('clear').addEventListener('click', () => { ui.q.value = ''; refresh(); ui.q.focus(); });
ui.q.addEventListener('input', () => refresh());
ui.dialog.addEventListener('close', () => ui.q.focus());
new IntersectionObserver((entries) => { if (entries[0].isIntersecting && state.lib) showMore(); },
  { root: $('scroll'), rootMargin: '400px' }).observe($('more'));

state.settings = await loadSettings();
applyTheme();
if (isPopup) [state.tab] = await chrome.tabs.query({ active: true, currentWindow: true });
$('sort').value = state.settings.sort;
if (state.settings.previews && !(await chrome.permissions.contains(ORIGINS))) state.settings.previews = false;
await reload();
watchLibrary(reload);
ui.q.focus();
