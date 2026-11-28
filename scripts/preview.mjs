// Dev-only: serve dist/ on http://localhost:4178 with a tiny chrome.* shim so the
// side panel and dashboard can be exercised in a normal tab (UI work, screenshots).
// The real extension never uses this. Run `npm run build:fast` first.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ROOT = join(import.meta.dirname, '..', 'dist');
const PORT = Number(process.env.PORT ?? 4178);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };

const SHIM = `
(() => {
  const PREFIX = 'chrome-shim:';
  const listeners = new Set();
  const read = (k) => { const v = localStorage.getItem(PREFIX + k); return v === null ? undefined : JSON.parse(v); };
  const emit = (changes) => listeners.forEach((l) => l(changes, 'local'));
  window.addEventListener('storage', (e) => {
    if (!e.key || !e.key.startsWith(PREFIX)) return;
    emit({ [e.key.slice(PREFIX.length)]: { oldValue: e.oldValue && JSON.parse(e.oldValue), newValue: e.newValue && JSON.parse(e.newValue) } });
  });
  const keysOf = (q) => q == null ? Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length)) : Array.isArray(q) ? q : typeof q === 'string' ? [q] : Object.keys(q);
  window.chrome = {
    runtime: {
      id: 'preview',
      getURL: (p) => new URL(p, location.origin + '/').href,
      getManifest: () => ({ version: 'preview' }),
      sendMessage: async () => ({ ok: false, error: 'preview' }),
    },
    storage: {
      local: {
        get: async (q) => Object.fromEntries(keysOf(q).map((k) => [k, read(k)]).filter(([, v]) => v !== undefined)),
        set: async (items) => {
          const changes = {};
          for (const [k, v] of Object.entries(items)) { changes[k] = { oldValue: read(k), newValue: v }; localStorage.setItem(PREFIX + k, JSON.stringify(v)); }
          emit(changes);
        },
        remove: async (q) => { for (const k of keysOf(q)) localStorage.removeItem(PREFIX + k); },
      },
      onChanged: { addListener: (l) => listeners.add(l), removeListener: (l) => listeners.delete(l) },
    },
    tabs: { create: async ({ url }) => { window.open(url, '_blank'); } },
  };
})();`;

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  if (url.pathname === '/__chrome-shim.js') {
    res.writeHead(200, { 'content-type': 'text/javascript' }).end(SHIM);
    return;
  }
  const path = normalize(join(ROOT, url.pathname === '/' ? 'dashboard.html' : url.pathname));
  if (!path.startsWith(ROOT)) return void res.writeHead(403).end();
  try {
    let body = await readFile(path);
    if (extname(path) === '.html') body = Buffer.from(body.toString().replace('<head>', '<head><script src="/__chrome-shim.js"></script>'));
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`KEEP preview: http://localhost:${PORT}/dashboard.html  ·  http://localhost:${PORT}/sidepanel.html`));
