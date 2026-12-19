import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const wasmDir = path.join(root, 'node_modules/@mediapipe/tasks-vision/wasm');

// MediaPipe loads its WASM runtime by URL at run time, so it can't be bundled.
// Serve it from node_modules in dev and copy it next to the build.
function mediapipeWasm() {
  let outDir = null;
  return {
    name: 'mediapipe-wasm',
    configResolved(config) {
      if (config.command === 'build') outDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use('/mediapipe', (req, res, next) => {
        const name = path.basename((req.url || '').split('?')[0]);
        const file = path.join(wasmDir, name);
        if (!name || !fs.existsSync(file) || !fs.statSync(file).isFile()) return next();
        res.setHeader('Content-Type', file.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
        res.setHeader('Cache-Control', 'max-age=86400');
        fs.createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      if (outDir) fs.cpSync(wasmDir, path.join(outDir, 'mediapipe'), { recursive: true });
    },
  };
}

// ── session logs ─────────────────────────────────────────────────────────
// The page posts what happened (gestures, timings, errors: no images) to
//   POST /api/log   → appended to logs/<session>.jsonl
// so a session can be read back afterwards. Dev and preview servers only.
const logDir = path.join(root, 'logs');

function appendLog({ session, lines }) {
  if (!/^[\w-]{8,60}$/.test(session || '') || !Array.isArray(lines)) throw new Error('bad log batch');
  fs.mkdirSync(logDir, { recursive: true });
  const file = path.join(logDir, session + '.jsonl');
  if (!fs.existsSync(file)) {
    // Keep the newest 40 real sessions. Page loads that never got going (a few
    // hundred bytes) and simulated-camera test runs are counted apart, 10 of each,
    // so a round of testing cannot push the real sessions out.
    const kinds = { real: [], stub: [], fake: [] };
    for (const f of fs.readdirSync(logDir).filter((n) => n.endsWith('.jsonl')).sort()) {
      const p = path.join(logDir, f);
      let kind = 'real';
      try {
        if (fs.statSync(p).size < 1500) kind = 'stub';
        const fd = fs.openSync(p, 'r');
        const buf = Buffer.alloc(400);
        const n = fs.readSync(fd, buf, 0, 400, 0);
        fs.closeSync(fd);
        if (buf.toString('utf8', 0, n).includes('fakecam')) kind = 'fake';
      } catch {}
      kinds[kind].push(p);
    }
    const keep = { real: 39, stub: 10, fake: 10 };
    for (const k of Object.keys(kinds)) for (const p of kinds[k].slice(0, Math.max(0, kinds[k].length - keep[k]))) fs.rmSync(p, { force: true });
  }
  fs.appendFileSync(file, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
}

function sessionLog() {
  const send = (res, code, body) => {
    res.statusCode = code;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  };
  const readBody = (req) =>
    new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (c) => ((size += c.length) > 2e6 ? reject(new Error('too large')) : chunks.push(c)));
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  const handler = async (req, res) => {
    const route = (req.url || '').split('?')[0];
    try {
      if (req.method !== 'POST' || route !== '/log') return send(res, 404, { ok: false, error: 'not found' });
      // Only this page may write: other sites can't send JSON here without a
      // CORS preflight, which is never answered, and their Origin won't match.
      const origin = req.headers.origin;
      const sameOrigin = !origin || new URL(origin).host === req.headers.host;
      if (!sameOrigin || !/^application\/json/.test(req.headers['content-type'] || '')) return send(res, 403, { ok: false, error: 'forbidden' });
      appendLog(JSON.parse(await readBody(req)));
      send(res, 200, { ok: true });
    } catch (err) {
      send(res, 400, { ok: false, error: String(err?.message || err) });
    }
  };
  return {
    name: 'session-log',
    configureServer: (server) => void server.middlewares.use('/api', handler),
    configurePreviewServer: (server) => void server.middlewares.use('/api', handler),
  };
}

export default defineConfig({
  plugins: [mediapipeWasm(), sessionLog()],
  server: { port: 5183, strictPort: true, watch: { ignored: ['**/logs/**'] } },
  preview: { port: 5183, strictPort: true },
});
