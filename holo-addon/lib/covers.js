// Biểu tượng trang, màu lấy từ biểu tượng, và ảnh bìa (tùy chọn).
import { hostOf, urlKey } from './search.js';

const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const palette = new Map(); // host -> { hue, sat }

export function faviconOf(url) {
  const src = new URL(chrome.runtime.getURL('/_favicon/'));
  src.searchParams.set('pageUrl', url);
  src.searchParams.set('size', '64');
  return src.href;
}

/** Màu chủ đạo của biểu tượng; biểu tượng đen trắng cho sat = 0. */
function colorOf(img) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, 16, 16);
  const px = ctx.getImageData(0, 0, 16, 16).data;
  let x = 0, y = 0, colored = 0, solid = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    solid++;
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    if (d < 40) continue;
    colored++;
    const h = (max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d) * Math.PI / 3;
    x += Math.cos(h) * d; y += Math.sin(h) * d;
  }
  if (!solid || colored / solid < 0.08) return { hue: 235, sat: 0 };
  return { hue: Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360), sat: 1 };
}

/** Trả về <img>; nếu có target thì gắn --hue/--sat cho nó khi biết màu. */
export function paintFavicon(url, target) {
  const host = hostOf(url);
  const img = new Image();
  img.alt = '';
  img.className = 'fav';
  if (target) {
    const paint = ({ hue, sat }) => { target.style.setProperty('--hue', hue); target.style.setProperty('--sat', sat); };
    if (palette.has(host)) paint(palette.get(host));
    else img.addEventListener('load', () => {
      try { palette.set(host, colorOf(img)); paint(palette.get(host)); } catch { /* giữ màu mặc định */ }
    });
  } else img.loading = 'lazy';
  img.src = faviconOf(url);
  return img;
}

/** Ba lớp sóng, hình dạng cố định theo tên miền. */
export function waves(host) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 200 86');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'waves');
  svg.setAttribute('aria-hidden', 'true');
  let seed = hash(host);
  const next = (min, max) => { seed = (seed * 1103515245 + 12345) >>> 0; return Math.round(min + (seed / 2 ** 32) * (max - min)); };
  for (let i = 0; i < 3; i++) {
    const base = 22 + i * 20;
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', `M0 ${base + next(-16, 16)}C${next(40, 80)} ${base + next(-34, 10)} ${next(90, 130)} ${base + next(0, 36)} 200 ${base + next(-26, 14)}V86H0Z`);
    svg.append(path);
  }
  return svg;
}

/* Ảnh og:image: chỉ chạy khi người dùng bật và đã cấp quyền. */
const queue = [];
let running = 0;
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    seen.unobserve(e.target);
    queue.push(e.target.loadCover);
    pump();
  }
});
async function pump() {
  while (running < 4 && queue.length) {
    running++;
    queue.shift()().finally(() => { running--; pump(); });
  }
}

export function previewFor(url, cache, save, node, show) {
  if (!/^https?:/.test(url)) return;
  const key = urlKey(url);
  if (key in cache) { if (cache[key]) show(cache[key]); return; }
  node.loadCover = async () => {
    if (!node.isConnected) return;
    let found = '';
    try {
      const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) });
      if (res.ok && res.headers.get('content-type')?.includes('html')) {
        const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
        const src = doc.querySelector('meta[property="og:image"], meta[name="og:image"], meta[name="twitter:image"]')?.content;
        const abs = src && new URL(src, res.url);
        if (abs && /^https?:$/.test(abs.protocol)) found = abs.href;
      }
    } catch { return; /* lỗi mạng: lần sau thử lại */ }
    cache[key] = found;
    save({ covers: cache });
    if (found) show(found);
  };
  seen.observe(node);
}
