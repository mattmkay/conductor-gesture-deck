// Finds text that a panel cuts off: at its desk size, full screen, and in the
// big and small slots of the split view. Run it in the browser console on
// http://localhost:5183/?fakecam&auto :
//
//   const m = await import('/tools/clip.js'); console.table(await m.run({ eachGame: true }));
//
// Each row is one piece of clipped text: panel, layout, how it is clipped and
// what it says (or that it runs over into the area beside it). An empty result
// means nothing is cut off anywhere. Rows of a
// list that are wholly out of view do not count: lists show as many as fit.

// Text inside `root` that does not fit its own box or an ancestor's.
export function clipped(root) {
  const out = [];
  const edge = root.getBoundingClientRect();
  for (const el of root.querySelectorAll('*')) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || !el.getClientRects().length) continue;
    let how = '';
    let unseen = false;
    if (cs.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1) how = 'too wide';
    // (a tight line-height always overflows its line box by a pixel or two: only count half a line or more)
    else if (cs.overflowY !== 'visible' && el.scrollHeight > el.clientHeight + 0.5 * parseFloat(cs.fontSize)) how = 'too tall';
    else {
      const range = document.createRange();
      range.selectNodeContents(el);
      const t = range.getBoundingClientRect();
      const k = edge.width / root.offsetWidth; // the panel is scaled: allow a pixel of its own
      for (let a = el.parentElement; a && root.contains(a); a = a.parentElement) {
        const as = getComputedStyle(a);
        if (as.overflowX === 'visible' && as.overflowY === 'visible') continue;
        const r = a.getBoundingClientRect();
        // wholly outside: a row further down a list that shows as many as fit, which is meant
        if (t.top >= r.bottom - 1.5 * k || t.bottom <= r.top + 1.5 * k || t.left >= r.right - 1.5 * k || t.right <= r.left + 1.5 * k) {
          unseen = true;
          break;
        }
        if (t.right > r.right + 1.5 * k || t.left < r.left - 1.5 * k || t.bottom > r.bottom + 1.5 * k || t.top < r.top - 1.5 * k) {
          how = `cut by .${String(a.className).split(' ').join('.')}`;
          break;
        }
      }
    }
    if (!how && !unseen) {
      // not clipped, but running out of its own area of the panel into the one beside it
      const cell = el.closest('.dash > *');
      if (cell && cell !== el) {
        const range = document.createRange();
        range.selectNodeContents(el);
        const t = range.getBoundingClientRect();
        const r = cell.getBoundingClientRect();
        const k = edge.width / root.offsetWidth;
        if (t.right > r.right + 2 * k || t.left < r.left - 2 * k) how = `spills out of .${String(cell.className).split(' ').join('.')}`;
      }
    }
    if (how) out.push({ how, el: `${el.tagName.toLowerCase()}.${String(el.className).split(' ').join('.')}`, text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 48) });
  }
  return out;
}

// `only`: panel ids to check. `eachGame`: repeat with the deck turned to every game in turn.
export async function run({ only, eachGame = false } = {}) {
  const c = window.conductor;
  const { ws, studio } = c;
  // Like tools/qa.js: stop the real clock and step the deck ourselves, so this
  // also works in a background tab where animation frames barely run.
  const was = c.paused;
  c.paused = true;
  let t = performance.now();
  const settle = (secs = 2) => {
    for (let i = 0; i < secs * 30; i++) c.tick((t += 1000 / 30), { detect: false });
  };
  const rows = [];
  const note = (p, layout) => {
    for (const x of clipped(p.el)) rows.push({ game: studio.selected, panel: p.id, layout, size: `${Math.round(p.w)}x${Math.round(p.h)}`, ...x });
  };
  const all = ws.panels.map((p) => p.id);
  const ids = all.filter((id) => !only || only.includes(id));

  const pass = () => {
    ws.exitSplit(true);
    for (const id of ids) {
      const p = ws.byId(id);
      ws.enterFull(p);
      settle();
      note(p, 'full');
      ws.exitFull('', true);
      if (!ws.isOpen(p)) ws.open(id);
      settle();
      note(p, 'desk');
    }
    for (const id of ids) {
      const p = ws.byId(id);
      const [a, b] = all.filter((x) => x !== id);
      ws.exitSplit(true);
      settle(1);
      if (!ws.isOpen(p)) ws.open(id);
      settle();
      ws.splitWith(p); // alone on the right, next to the picker
      settle(1);
      ws.tileIn(ws.byId(a)); // still alone on the right, full height
      settle();
      note(p, 'split big');
      ws.tileIn(ws.byId(b)); // now one of two on the right
      settle();
      note(p, 'split small');
    }
  };

  const first = studio.selected;
  for (const game of eachGame ? studio.games.map((g) => g.id) : [first]) {
    studio.select(game);
    pass();
  }
  studio.select(first);
  ws.exitSplit(true);
  settle();
  c.paused = was;
  return rows;
}
