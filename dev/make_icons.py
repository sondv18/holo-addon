"""Vẽ icon PNG của Holo: python3 dev/make_icons.py"""
import math, struct, zlib, pathlib
OUT = pathlib.Path(__file__).parent.parent / 'holo-addon' / 'icons'
def pixel(x, y):  # 0..1: dấu trang tím
    r, l, t, w = .07, .17, .04, .66
    if not (l <= x <= l+w and t <= y <= .96 - .24*(1-abs(x-.5)/(w/2))): return (0,0,0,0)
    dx, dy = max(l+r-x, x-(l+w-r), 0), max(t+r-y, 0)
    if dx and dy and math.hypot(dx, dy) > r: return (0,0,0,0)
    return (.40-.13*y, .22-.12*y, .97-.09*y, 1)
for n in (16, 32, 48, 128):
    s, raw = 5, b''
    for j in range(n):
        raw += b'\0'
        for i in range(n):
            px = [pixel((i+(a+.5)/s)/n, (j+(b+.5)/s)/n) for a in range(s) for b in range(s)]
            al = sum(p[3] for p in px)
            raw += bytes([round(255*sum(p[c] for p in px)/al) if al else 0 for c in range(3)] + [round(255*al/s/s)])
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t+d))
    (OUT/f'{n}.png').write_bytes(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 6, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw, 9)) + ch(b'IEND', b''))
