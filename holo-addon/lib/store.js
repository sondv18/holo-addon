// Đọc cây bookmark của Chrome và cài đặt riêng của Holo.

const COLORS = ['#3b98fb', '#6c3be4', '#ff9d3c', '#34c988', '#ff4d9b', '#13b5c7', '#ef5b4c', '#8a8f2a'];
export const UNFILED = 'Chưa phân loại';

/** colors: thứ tự màu đã gán cho từng thư mục, để đổi vị trí không làm đổi màu. */
export async function loadLibrary(colors = {}) {
  const [root] = await chrome.bookmarks.getTree();
  const folders = [], links = [];
  const used = { ...colors };
  const colorOf = (id) => COLORS[(used[id] ??= Math.max(-1, ...Object.values(used)) + 1) % COLORS.length];

  function walk(node, parent) {
    const folder = {
      id: node.id,
      title: node.title || 'Không tên',
      parentId: parent?.id ?? null,
      index: node.index ?? 0,
      depth: parent ? parent.depth + 1 : 0,
      system: !parent,
      locked: Boolean(node.unmodifiable),
      folderType: node.folderType,
      children: [],
      count: 0,
    };
    // Thư mục gốc của Chrome không tính vào đường dẫn: link nằm thẳng ở đó là "Chưa phân loại".
    folder.path = !parent ? '' : parent.system ? folder.title : `${parent.path} / ${folder.title}`;
    folder.color = !parent ? null : parent.system ? colorOf(node.id) : parent.color;
    folders.push(folder);
    for (const child of node.children ?? []) {
      if (child.url) {
        links.push({
          id: child.id, title: child.title || child.url, url: child.url,
          parentId: node.id, index: child.index, dateAdded: child.dateAdded ?? 0,
          path: folder.path, folderTitle: folder.system ? UNFILED : folder.title,
          color: folder.color, unfiled: folder.system, lastUsed: child.dateLastUsed ?? 0, locked: folder.locked,
        });
        folder.count++;
      } else {
        const sub = walk(child, folder);
        folder.children.push(sub);
        folder.count += sub.count;
      }
    }
    return folder;
  }

  const roots = (root.children ?? []).map((n) => walk(n, null));
  return { roots, folders, links, colors: used, folderById: new Map(folders.map((f) => [f.id, f])) };
}

// stars và tags dùng urlKey làm khóa nên vẫn đúng khi link bị chuyển thư mục hay khôi phục.
const DEFAULTS = {
  layout: 'grid', sort: 'new', theme: 'system', lastFolder: null, collapsed: [], colors: {},
  opens: {}, openedAt: {}, stars: {}, tags: {}, previews: false, covers: {},
};
export const loadSettings = () => chrome.storage.local.get(DEFAULTS);
export const saveSettings = (patch) => chrome.storage.local.set(patch);

export function watchLibrary(callback) {
  let timer;
  const later = () => { clearTimeout(timer); timer = setTimeout(callback, 80); };
  for (const name of ['onCreated', 'onRemoved', 'onChanged', 'onMoved', 'onChildrenReordered', 'onImportEnded']) {
    chrome.bookmarks[name].addListener(later);
  }
}
