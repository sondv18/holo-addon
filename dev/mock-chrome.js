// Giả lập API Chrome để xem giao diện ngoài addon. Không nằm trong gói addon.
const day = 864e5; let seq = 100;
const F = (title, ...children) => ({ id: `${seq++}`, title, children });
const B = (title, url) => ({ id: `${seq++}`, title, url, dateAdded: Date.now() - seq * day });
const big = Number(new URLSearchParams(location.search).get('big') || 0);
const root = { id: '0', title: '', children: [
  { id: '1', title: 'Thanh dấu trang', folderType: 'bookmarks-bar', children: [
    F('Công việc', B('Linear', 'https://linear.app/'), B('Notion', 'https://www.notion.so/'), B('Gmail', 'https://mail.google.com/')),
    F('Lập trình', B('Vercel', 'https://vercel.com/'), B('Tailwind CSS', 'https://tailwindcss.com/'), B('GitHub', 'https://github.com/'),
      F('Frontend', B('Tài liệu React tiếng Việt', 'https://vi.react.dev/')), F('Backend', B('PostgreSQL: Documentation', 'https://www.postgresql.org/docs/'))),
    F('Thiết kế', B('Dribbble', 'https://dribbble.com/'), B('Unsplash', 'https://unsplash.com/'), B('Figma', 'https://www.figma.com/'), B('Một tiêu đề rất dài để kiểm tra việc cắt chữ <b>x</b>', 'https://example.com/')),
    F('Công cụ AI', B('Supabase', 'https://supabase.com/'), B('ChatGPT', 'https://chatgpt.com/')),
    F('Trống'), ...Array.from({ length: big }, (_, i) => B(`Bài viết số ${i}`, `https://site${i}.com/bai`)) ] },
  { id: '2', title: 'Dấu trang khác', folderType: 'other', children: [B('YouTube', 'https://www.youtube.com/'), B('Claude', 'https://claude.ai/')] } ] };
const find = (id, n = root, p = null) => { if (n.id === id) return [n, p]; for (const c of n.children ?? []) { const r = find(id, c, n); if (r) return r; } };
const ev = { addListener() {} }; const store = {}; window.opened = [];
const detach = (id) => { const [n, p] = find(id); p.children.splice(p.children.indexOf(n), 1); return n; };
window.chrome = {
  runtime: { getURL: (p) => p.includes('_favicon') ? `${location.origin}/_favicon/` : p },
  storage: { local: { get: async (d) => ({ ...structuredClone(d), ...store }), set: async (o) => { Object.assign(store, structuredClone(o)); } } },
  permissions: { contains: async () => false, request: async () => window.grant ?? false },
  tabs: { create: async (o) => { opened.push(o); }, query: async () => [window.mockTab ?? { title: 'Hacker News', url: 'https://news.ycombinator.com/' }] },
  bookmarks: { getTree: async () => { const c = structuredClone(root); (function ix(n) { n.children?.forEach((x, i) => { x.index = i; ix(x); }); })(c); return [c]; },
    create: async ({ parentId, index, title, url }) => { const n = { id: `${seq++}`, title, ...(url ? { url, dateAdded: Date.now() } : { children: [] }) }; const k = find(parentId)[0].children; k.splice(index ?? k.length, 0, n); return n; },
    remove: async (id) => { detach(id); }, removeTree: async (id) => { detach(id); }, update: async (id, d) => Object.assign(find(id)[0], d),
    // Như Chrome: index tính theo danh sách trước khi gỡ node ra.
    move: async (id, { parentId, index }) => {
      const [n, p] = find(id), to = find(parentId)[0], old = p.children.indexOf(n);
      let k = index ?? to.children.length;
      if (k > to.children.length) throw new Error('Index out of bounds.');
      if (to === p && k > old) k--;
      detach(id); to.children.splice(k, 0, n);
    },
    onCreated: ev, onRemoved: ev, onChanged: ev, onMoved: ev, onChildrenReordered: ev, onImportEnded: ev },
};
