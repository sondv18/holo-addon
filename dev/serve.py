"""python3 dev/serve.py -> http://localhost:4173/holo-addon/app.html?popup (bookmark giả)"""
import http.server, os, pathlib, urllib.parse
os.chdir(pathlib.Path(__file__).parent.parent)
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def icon(self):
        host = urllib.parse.parse_qs(self.path.split('?')[1])['pageUrl'][0].split('/')[2].removeprefix('www.')
        color = {'github.com':'#111','vercel.com':'#111','notion.so':'#111','unsplash.com':'#111','figma.com':'#a259ff','youtube.com':'#f00','dribbble.com':'#ea4c89',
          'tailwindcss.com':'#06b6d4','supabase.com':'#3ecf8e','linear.app':'#5e6ad2','mail.google.com':'#ea4335','chatgpt.com':'#10a37f'}.get(host, f'hsl({sum(map(ord,host))*47%360} 70% 45%)')
        body = f'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="14" fill="{color}"/><text x="32" y="46" font-size="40" font-weight="700" font-family="Helvetica" text-anchor="middle" fill="#fff">{host[0].upper()}</text></svg>'.encode()
        self.send_response(200); self.send_header('Content-Type', 'image/svg+xml'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        if self.path.startswith('/_favicon/'): return self.icon()
        if self.path.split('?')[0] != '/holo-addon/app.html': return super().do_GET()
        body = pathlib.Path('holo-addon/app.html').read_text().replace('<script', '<script src="../dev/mock-chrome.js"></script>\n<script', 1).encode()
        self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
http.server.ThreadingHTTPServer(('127.0.0.1', 4173), H).serve_forever()
