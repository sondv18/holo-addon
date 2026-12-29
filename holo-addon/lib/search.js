// Tìm kiếm thuần, không phụ thuộc API của Chrome.

/** Bỏ dấu tiếng Việt và viết thường: "Tài liệu Đồ án" -> "tai lieu do an" */
export function fold(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();
}

export function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

/** Khóa so trùng: bỏ qua http/https, www và dấu / ở cuối. */
export function urlKey(url) {
  return url.trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
}

const wordsOf = (s) => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export function buildIndex(links) {
  return links.map((link) => {
    const title = fold(link.title);
    const host = fold(hostOf(link.url));
    let url = link.url;
    try { url = decodeURI(url); } catch { /* giữ nguyên URL có mã hóa hỏng */ }
    return {
      link, title, host,
      url: fold(url),
      path: fold(link.path),
      pathWords: wordsOf(fold(link.path)),
      tags: (link.tags ?? []).map(fold),
      titleWords: wordsOf(title),
      fuzzyWords: [...new Set([...wordsOf(title), ...wordsOf(host)])],
    };
  });
}

/** Một lỗi gõ (thừa, thiếu, sai hoặc đảo 2 ký tự liền nhau) so với đầu từ. */
export function nearPrefix(token, word) {
  if (token.length < 4 || word.length < token.length - 1) return false;
  let i = 0;
  while (i < token.length && token[i] === word[i]) i++;
  if (i === token.length) return true;
  const rest = (a, b) => word.startsWith(token.slice(i + a), i + b);
  return rest(1, 1) || rest(1, 0) || rest(0, 1) ||
    (token[i] === word[i + 1] && token[i + 1] === word[i] && rest(2, 2));
}

function scoreToken(entry, token) {
  if (entry.title.startsWith(token)) return 100;
  if (entry.titleWords.some((w) => w.startsWith(token))) return 80;
  if (entry.host.startsWith(token)) return 75;
  if (entry.tags.some((t) => t.startsWith(token))) return 60;
  if (entry.title.includes(token)) return 55;
  if (entry.host.includes(token)) return 50;
  if (entry.pathWords.some((w) => w.startsWith(token))) return 35;
  if (entry.url.includes(token)) return 25;
  if (entry.fuzzyWords.some((w) => nearPrefix(token, w))) return 15;
  return 0;
}

export function parseQuery(query) {
  const terms = [], folders = [], tags = [];
  for (const part of fold(query).split(/\s+/).filter(Boolean)) {
    if (part[0] === '@') { if (part.length > 1) folders.push(part.slice(1)); }
    else if (part[0] === '#') { if (part.length > 1) tags.push(part.slice(1)); }
    else terms.push(part);
  }
  return { terms, folders, tags };
}

/** Mọi từ đều phải khớp. opens: { [id]: số lần mở } dùng để ưu tiên link hay mở. */
export function search(index, query, opens = {}) {
  const { terms, folders, tags } = parseQuery(query);
  const hits = [];
  for (const entry of index) {
    if (!folders.every((f) => entry.path.includes(f))) continue;
    if (!tags.every((t) => entry.tags.some((x) => x.startsWith(t)))) continue;
    let score = 0, ok = true;
    for (const term of terms) {
      const s = scoreToken(entry, term);
      if (!s) { ok = false; break; }
      score += s;
    }
    if (!ok) continue;
    if (terms.length > 1 && entry.title.includes(terms.join(' '))) score += 40;
    score += Math.min(30, Math.log2(1 + (opens[entry.link.id] || 0)) * 8);
    hits.push({ link: entry.link, score });
  }
  hits.sort((a, b) => b.score - a.score || b.link.dateAdded - a.link.dateAdded);
  return hits.map((h) => h.link);
}

/** Cắt text thành các đoạn { text, hit } để tô đậm phần khớp, vẫn giữ dấu gốc. */
export function highlight(text, terms) {
  const marks = new Array(text.length).fill(false);
  let folded = '';
  const origin = [];
  for (let i = 0; i < text.length; i++) {
    for (const ch of fold(text[i])) { folded += ch; origin.push(i); }
  }
  for (const term of terms) {
    for (let at = folded.indexOf(term); at !== -1; at = folded.indexOf(term, at + term.length)) {
      for (let k = at; k < at + term.length; k++) marks[origin[k]] = true;
    }
  }
  const parts = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts.at(-1);
    if (last && last.hit === marks[i]) last.text += text[i];
    else parts.push({ text: text[i], hit: marks[i] });
  }
  return parts;
}
