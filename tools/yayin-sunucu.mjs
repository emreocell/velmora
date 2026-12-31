import { createServer } from 'node:http';
import { createSecureServer } from 'node:http2';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { once } from 'node:events';
import { brotliCompressSync, constants } from 'node:zlib';
import { files } from './yayin-denetim.mjs';

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm',
  '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.avif': 'image/avif', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.txt': 'text/plain', '.xml': 'application/xml',
};
/** Pages'in yolda sıkıştırdıkları. Bu düzey canlıdaki boya en yakın olanı. */
const TEXT = /\.(?:html|js|css|json|svg|wasm|txt|xml)$/, BROTLI = { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } };
function rules(root) {
  const list = [];
  for (const line of readFileSync(join(root, '_headers'), 'utf8').split(/\r?\n/)) {
    if (line.startsWith('/')) list.push({ path: line, headers: {} });
    else if (line.trim()) {
      const i = line.indexOf(':');
      list.at(-1).headers[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
  }
  return list;
}

/** Yalnız ürettiğimiz _headers biçimi. İkinci kapı R2'nin Range ve CORS yanıtını verir.
 *  `tls` verilirse HTTP/2 ve 103 (Early Hints); `seen(yol, durum)` her yanıtta çağrılır; `line` kısıtlı hattır (yayin-olc.mjs). */
export async function listen(root, allowedOrigin, { tls, seen, line } = {}) {
  const media = !!allowedOrigin, headers = media ? [] : rules(root), paths = new Set(files(root));
  paths.delete('_headers');
  const packed = new Map();
  const answer = (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let path;
    try { path = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
    if (seen) res.once('finish', () => seen(path, res.statusCode));
    for (const rule of headers) {
      if (rule.path.endsWith('*') ? path.startsWith(rule.path.slice(0, -1)) : path === rule.path)
        for (const [name, value] of Object.entries(rule.headers)) res.setHeader(name, value);
    }
    if (tls && res.hasHeader('Link')) res.writeEarlyHints({ link: res.getHeader('Link').split(', ') });
    if (media) {
      if (req.headers.origin === allowedOrigin) res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD');
      res.setHeader('Access-Control-Allow-Headers', 'Range');
      res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Range, ETag');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
    }
    let key = path.slice(1);
    if (!media && paths.has(key) && key.endsWith('.html')) {
      res.writeHead(308, { Location: '/' + (key === 'index.html' ? '' : key.slice(0, -5)) + url.search }).end(); return;
    }
    if (!media && !key) key = 'index.html';
    if (!media && paths.has(key + '.html')) key += '.html';
    if (!paths.has(key)) {
      if (media) { res.writeHead(404).end(); return; }
      key = '404.html'; res.statusCode = 404; res.setHeader('Cache-Control', 'no-store'); // Pages böyle yapar.
    }
    const full = join(root, key), { size, mtimeMs } = statSync(full), etag = '"' + size + '-' + mtimeMs + '"';
    res.setHeader('ETag', etag);
    res.setHeader('Content-Type', types[extname(key)] ?? 'application/octet-stream');
    if (req.headers['if-none-match'] === etag) { res.writeHead(304).end(); return; }
    if (!media && TEXT.test(key) && /\bbr\b/.test(req.headers['accept-encoding'] ?? '')) {
      if (!packed.has(key)) packed.set(key, brotliCompressSync(readFileSync(full), BROTLI));
      const body = packed.get(key);
      res.setHeader('Content-Encoding', 'br'); res.setHeader('Vary', 'Accept-Encoding'); res.setHeader('Content-Length', body.length);
      if (req.method === 'HEAD') res.end(); else if (line) line.send(res, body, req.headers.priority); else res.end(body);
      return;
    }
    let start = 0, end = size - 1;
    if (media && req.headers.range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      if (!match || !match[1] && !match[2]) start = size;
      else if (!match[1]) start = Math.max(0, size - Number(match[2]));
      else { start = Number(match[1]); if (match[2]) end = Math.min(Number(match[2]), end); }
      if (start > end) { res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end(); return; }
      res.statusCode = 206; res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
    }
    res.setHeader('Content-Length', end - start + 1);
    if (req.method === 'HEAD' || !size) res.end();
    else if (line) line.send(res, readFileSync(full).subarray(start, end + 1), req.headers.priority);
    else createReadStream(full, { start, end }).pipe(res);
  };
  const handle = line ? (req, res) => setTimeout(answer, line.latency, req, res) : answer;
  const server = tls ? createSecureServer({ ...tls, allowHTTP1: true }, handle) : createServer(handle);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { url: (tls ? 'https' : 'http') + '://127.0.0.1:' + server.address().port, port: server.address().port, close: () => server.close() };
}
