// Session log: everything worth knowing when something misbehaves, written to
// gesture-deck/logs/<session>.jsonl by the dev server. One JSON object per line;
// `t` is milliseconds since the page loaded.
const session = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '-' + Math.random().toString(36).slice(2, 6);
let buf = [];

export function log(type, data = {}) {
  buf.push({ t: Math.round(performance.now()), type, ...data });
  window.__logTap?.(type, data); // tools/qa.js listens in
  if (buf.length > 4000) buf = buf.slice(-2000); // server gone: don't grow forever
}

function flush(beacon = false) {
  if (!buf.length) return;
  const lines = buf;
  buf = [];
  const body = JSON.stringify({ session, lines });
  if (beacon && navigator.sendBeacon) {
    navigator.sendBeacon('/api/log', new Blob([body], { type: 'application/json' }));
    return;
  }
  fetch('/api/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {
    buf = lines.concat(buf); // try again next time
  });
}

setInterval(flush, 2000);
addEventListener('pagehide', () => flush(true));
addEventListener('error', (e) => log('error', { msg: e.message, at: `${e.filename}:${e.lineno}:${e.colno}` }));
addEventListener('unhandledrejection', (e) => log('error', { msg: String(e.reason?.message || e.reason), stack: String(e.reason?.stack || '').slice(0, 600) }));

log('session', {
  session,
  started: new Date().toISOString(),
  url: location.pathname + location.search,
  ua: navigator.userAgent,
  viewport: [innerWidth, innerHeight],
  dpr: devicePixelRatio,
});

export const sessionId = session;
