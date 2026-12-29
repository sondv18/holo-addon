// Chạy: jsc -m dev/search.test.js
import { fold, urlKey, nearPrefix, buildIndex, search, highlight } from '../holo-addon/lib/search.js';
let failed = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  print(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` got ${JSON.stringify(got)}`}`);
};
const L = (id, title, url, path = '', tags = []) => ({ id, title, url, path, tags, dateAdded: 0 });
const idx = buildIndex([
  L('gh', 'GitHub', 'https://github.com/'), L('gl', 'GitLab', 'https://gitlab.com/', '', ['Mã nguồn']),
  L('tl', 'Tài liệu lập trình', 'https://docs.vn/x'), L('fi', 'Figma', 'https://www.figma.com/', 'Thiết kế'),
  L('dt', 'Đồ án tốt nghiệp', 'https://a.vn/%E1%BB%8Bx%'), L('nt', 'Ghi chú', 'https://notion.so/git', 'Công việc'),
]);
const ids = (q, o) => search(idx, q, o).map((l) => l.id);
eq('fold', fold('Đường DẪN ở Huế'), 'duong dan o hue');
eq('git', ids('git'), ['gh', 'gl', 'nt']);
eq('ưu tiên hay mở', ids('git', { gl: 9 })[0], 'gl');
eq('không dấu', ids('tai lieu'), ['tl']);
eq('có dấu', ids('đồ án'), ['dt']);
eq('sai chính tả', ids('gihtub'), ['gh']);
eq('thiếu ký tự', ids('fgma'), ['fi']);
eq('@thư mục', ids('@thiet'), ['fi']);
eq('@thư mục + từ', ids('@cong ghi'), ['nt']);
eq('#thẻ', ids('#ma'), ['gl']);
eq('không có', ids('zzzz'), []);
eq('token ngắn không đoán', nearPrefix('fi', 'ga'), false);
eq('khóa trùng', urlKey('http://www.a.com/b/'), urlKey('https://a.com/b'));
eq('tô đậm giữ dấu', highlight('Tài liệu', ['lieu']), [{ text: 'Tài ', hit: false }, { text: 'liệu', hit: true }]);
const big = buildIndex(Array.from({ length: 10000 }, (_, i) => L(`${i}`, `Bài viết số ${i} về lập trình giao diện`, `https://site${i}.com/bai/${i}`)));
const t = Date.now(); search(big, 'lap trinh giaodien'); print(`10.000 link: ${Date.now() - t} ms`);
print(failed ? `${failed} FAILED` : 'ALL PASS');
