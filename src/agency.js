// MOCK DATA. Mkay Productions imagined as a publishing agency with 100 games.
// Everything here is invented (games, studios, people, dates, money; any
// resemblance to real ones is a coincidence) and generated from a fixed seed, so the deck looks
// the same on every load. Knob values (studio targets and per-game budgets) are
// the only thing that is saved, in this browser's localStorage.

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(2030);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const between = (a, b) => a + rnd() * (b - a);
const logBetween = (a, b) => Math.exp(between(Math.log(a), Math.log(b)));
const roundTo = (v, step) => Math.round(v / step) * step;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const STAGES = [
  { id: 'scout', label: 'SCOUTING', short: 'SCOUT', n: 10 },
  { id: 'signed', label: 'SIGNED', n: 14 },
  { id: 'prod', label: 'PRODUCTION', short: 'PROD', n: 28 },
  { id: 'beta', label: 'BETA', n: 14 },
  { id: 'ready', label: 'LAUNCH READY', short: 'READY', n: 8 },
  { id: 'live', label: 'LIVE', n: 26 },
];
export const stageOf = (id) => STAGES.find((s) => s.id === id);

// The big dials on the TARGETS 2030 panel.
export const STUDIO_KNOBS = [
  { id: 'adSpend', label: 'AD SPENDING', unit: 'PER MONTH', money: true, min: 0, max: 250000, step: 5000, value: 60000 },
  { id: 'creatorBudget', label: 'CREATOR BUDGET 2030', unit: 'FOR THE YEAR', money: true, min: 0, max: 3000000, step: 50000, value: 900000 },
  { id: 'gamesTarget', label: 'GAMES TO PUBLISH 2030', unit: 'GAMES', min: 0, max: 60, step: 1, value: 24 },
  { id: 'wishlistTarget', label: 'WISHLISTS BEFORE RELEASE', unit: 'PER GAME', min: 0, max: 200000, step: 5000, value: 50000 },
  { id: 'advance', label: 'DEV ADVANCE', unit: 'PER GAME', money: true, min: 0, max: 500000, step: 10000, value: 120000 },
  { id: 'revShare', label: 'PUBLISHER SHARE', unit: '% OF NET', min: 10, max: 60, step: 1, value: 30 },
];
// The dials on the GAME TUNER panel, one set per game.
export const GAME_KNOBS = [
  { id: 'art3d', label: '3D ART BUDGET', unit: 'TOTAL', money: true, min: 0, max: 400000, step: 5000 },
  { id: 'music', label: 'MUSIC BUDGET', unit: 'TOTAL', money: true, min: 0, max: 80000, step: 1000 },
  { id: 'sound', label: 'SOUND BUDGET', unit: 'TOTAL', money: true, min: 0, max: 60000, step: 1000 },
  { id: 'marketing', label: 'MARKETING BUDGET', unit: 'TOTAL', money: true, min: 0, max: 400000, step: 5000 },
  { id: 'targetWishlists', label: 'TARGET WISHLISTS', unit: 'BEFORE RELEASE', min: 0, max: 200000, step: 5000 },
  { id: 'price', label: 'LAUNCH PRICE', unit: 'EUR', money: true, min: 0, max: 40, step: 1 },
];

// ── formatting ───────────────────────────────────────────────────────────
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const trim = (v, d) => (d ? v.toFixed(d).replace(/\.?0+$/, '') : v.toFixed(0));
export const fmt = {
  num(v) {
    const a = Math.abs(v);
    if (a >= 1e6) return trim(v / 1e6, 2) + 'M';
    if (a >= 1e4) return trim(v / 1e3, a < 1e5 ? 1 : 0) + 'K';
    return Math.round(v).toLocaleString('en-GB');
  },
  money: (v) => '€' + fmt.num(v),
  knob: (def, v) => (def.money ? fmt.money(v) : fmt.num(v)),
  day: (d) => `${d.getDate()} ${MON[d.getMonth()]}`,
  month: (d) => `${MON[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
  quarter: (d) => `Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`,
  inDays(d) {
    const n = Math.round((d - today) / 864e5);
    return n <= 0 ? 'TODAY' : n === 1 ? 'TOMORROW' : n < 14 ? `IN ${n} DAYS` : `IN ${Math.round(n / 7)} WEEKS`;
  },
};

// ── the 100 games ────────────────────────────────────────────────────────
const today = new Date();
today.setHours(0, 0, 0, 0);
const inWeeks = (w) => new Date(today.getTime() + Math.round(w * 7) * 864e5);

const WORD_A = ['Ember', 'Neon', 'Paper', 'Hollow', 'Salt', 'Iron', 'Velvet', 'Lunar', 'Rust', 'Glass', 'Thorn', 'Static', 'Amber', 'Frost', 'Moss', 'Cinder', 'Hush', 'Brass', 'Tidal', 'Echo', 'Marrow', 'Quiet', 'Wild', 'Copper', 'Ashen', 'Bright', 'Feral', 'Gilded', 'Ivory', 'Kelp', 'Loom', 'Mirth', 'Nettle', 'Opal', 'Pixel', 'Quill', 'Riven', 'Sable', 'Tin', 'Umbra'];
const WORD_B = ['Harbor', 'Drift', 'Kingdoms', 'Circuit', 'Orchard', 'Signal', 'Lantern', 'Courier', 'Garden', 'Engine', 'Tavern', 'Archive', 'Outpost', 'Parade', 'Kitchen', 'Raiders', 'Atlas', 'Carnival', 'Depot', 'Frontier', 'Gambit', 'Hotel', 'Islands', 'Junction', 'Keepers', 'Lighthouse', 'Market', 'Nomads', 'Observatory', 'Postmen', 'Quarry', 'Railway', 'Syndicate', 'Trawlers', 'Underpass', 'Vault', 'Workshop', 'Yard', 'Zeppelin', 'Bakery'];
const STUDIOS = ['Tall Kettle', 'Odd Lantern Games', 'Pocket Moose', 'Half Moon Works', 'Sleepy Otter', 'Brickyard Nine', 'Low Tide Interactive', 'Cardboard Comet', 'Nine Lamps', 'Fig & Fern', 'Quiet Volcano', 'Mossback', 'Tin Whistle Labs', 'Paper Anchor', 'Two Left Shoes', 'Wobble Works', 'Glasshouse Seven', 'Marmot Bros', 'Good Weather', 'Slow Thunder', 'Bent Spoon', 'Little Furnace', 'Kite String', 'Ostrich Hat', 'Plum Radio', 'North Shed', 'Crooked Mile', 'Soft Hammer', 'Lemon Yard', 'Night Bus'];
const GENRES = ['Co-op', 'Roguelite', 'Cozy sim', 'Strategy', 'Party', 'Horror', 'Puzzle', 'Racing', 'Management', 'Platformer', 'Survival', 'Sports'];
const PRODUCERS = ['Noor', 'Jasper', 'Lotte', 'Sem', 'Mila', 'Daan'];
const RISKS = ['Milestone two weeks late', 'Wishlist growth is slowing', 'Console build fails certification', 'Demo crash rate at 4%', 'Key art not final', 'Localisation behind schedule'];
const BLOCKS = ['Contract still unsigned', 'Waiting on platform approval', 'Funding tranche on hold', 'Lead developer unavailable'];
const RELEASE_WEEKS = { ready: [1, 10], beta: [8, 50], prod: [30, 150], signed: [80, 205], scout: [130, 209], live: [-150, -4] };
const WISHLISTS = { scout: null, signed: [150, 2500], prod: [800, 60000], beta: [6000, 150000], ready: [15000, 230000] };

function makeGames() {
  const names = [];
  for (let i = 0; i < 100; i++) names.push(`${WORD_A[i % 40]} ${WORD_B[(i * 7 + Math.floor(i / 40) * 11) % 40]}`);
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  const stages = STAGES.flatMap((s) => Array(s.n).fill(s.id));

  return names.map((name, i) => {
    const stage = stages[i];
    const scope = logBetween(0.4, 2.6);
    const h = rnd();
    const health = stage === 'live' ? (h < 0.12 ? 'risk' : 'ok') : h < 0.1 ? 'block' : h < 0.32 ? 'risk' : 'ok';
    const wl = WISHLISTS[stage];
    const wishlists = wl ? Math.round(logBetween(wl[0], wl[1])) : 0;
    const g = {
      id: 'g' + String(i + 1).padStart(3, '0'),
      name,
      initials: name.split(' ').map((w) => w[0]).join(''),
      studio: pick(STUDIOS),
      genre: pick(GENRES),
      owner: pick(PRODUCERS),
      stage,
      health,
      reason: health === 'block' ? pick(BLOCKS) : health === 'risk' ? (stage === 'live' ? 'Reviews dropped after last patch' : pick(RISKS)) : '',
      release: inWeeks(between(...RELEASE_WEEKS[stage])),
      wishlists,
      wishlists7d: Math.round(wishlists * between(0.004, 0.045)),
      revenueMonth: stage === 'live' ? Math.round(logBetween(2000, 250000)) : 0,
      reviews: stage === 'live' ? Math.round(between(62, 97)) : 0,
      spent: stage === 'scout' ? 0 : between(0.05, 0.95),
      tune: {
        art3d: roundTo(clamp(60000 * scope * between(0.7, 1.3), 5000, 400000), 5000),
        music: roundTo(clamp(12000 * scope * between(0.6, 1.4), 1000, 80000), 1000),
        sound: roundTo(clamp(8000 * scope * between(0.6, 1.4), 1000, 60000), 1000),
        marketing: roundTo(clamp(45000 * scope * between(0.6, 1.5), 5000, 400000), 5000),
        targetWishlists: null, // null = follow the studio-wide target
        price: clamp(Math.round(6 + scope * 8 + between(-2, 2)), 3, 40),
      },
    };
    return g;
  });
}

function makeDecisions(games) {
  const k = (v) => fmt.money(roundTo(v, 1000));
  const by = (f) => games.filter(f);
  const out = [];
  const add = (g, kind, text, days) => g && out.push({ id: 'd' + out.length, game: g, kind, text, age: Math.round(between(1, 21)), due: inWeeks(days / 7) });
  const blocked = by((g) => g.health === 'block');
  const risky = by((g) => g.health === 'risk' && g.stage !== 'live');
  const ready = by((g) => g.stage === 'ready');
  const beta = by((g) => g.stage === 'beta');
  const scout = by((g) => g.stage === 'scout');
  const prod = by((g) => g.stage === 'prod');
  add(ready[0], 'DATE', `Confirm the release date: ${fmt.day(ready[0].release)}`, 3);
  add(blocked[0], 'CONTRACT', `Sign the publishing agreement with ${blocked[0]?.studio}`, 2);
  add(prod[0], 'PAYMENT', `Release the milestone 3 payment of ${k(prod[0].tune.art3d * 0.3)} to ${prod[0].studio}`, 5);
  add(scout[0], 'GREENLIGHT', `Greenlight for full production (advance ${k(140000)})`, 9);
  add(ready[1], 'TRAILER', 'Approve the launch trailer, version 2', 4);
  add(beta[0], 'CREATORS', `Approve the creator campaign: 14 creators, ${k(38000)}`, 6);
  add(ready[2], 'PRICE', `Set the launch price (proposal €${ready[2]?.tune.price})`, 8);
  add(risky[0], 'DELAY', `${risky[0]?.studio} asks to move the release by six weeks`, 7);
  add(scout[1], 'GREENLIGHT', `Greenlight the vertical slice (${k(45000)})`, 12);
  add(beta[1], 'STORE PAGE', 'Approve the store page and capsule art', 5);
  add(blocked[1], 'FUNDING', `Release the held funding tranche of ${k(60000)}`, 3);
  add(prod[1], 'PAYMENT', `Release the milestone 2 payment of ${k(prod[1].tune.art3d * 0.25)} to ${prod[1].studio}`, 10);
  add(risky[1], 'SCOPE', 'Cut the co-op mode to hold the date?', 11);
  add(beta[2], 'DEMO', 'Enter the demo into the next demo festival', 14);
  return out.sort((a, b) => a.due - b.due);
}

function makeEvents(games) {
  const out = [];
  const horizon = inWeeks(12);
  for (const g of games) {
    if (g.stage !== 'live' && g.release < horizon) out.push({ date: g.release, kind: 'release', game: g, title: 'Release' });
  }
  games.filter((g) => g.stage === 'prod').slice(0, 9).forEach((g, i) => out.push({ date: inWeeks(between(0.3, 11.5)), kind: 'milestone', game: g, title: `Milestone ${2 + (i % 4)} due` }));
  games.filter((g) => g.stage === 'beta').slice(0, 4).forEach((g) => out.push({ date: inWeeks(between(1, 11)), kind: 'creator', game: g, title: 'Creator campaign starts' }));
  out.push({ date: inWeeks(5.6), kind: 'fest', title: 'Demo festival opens', game: null });
  out.push({ date: inWeeks(9.2), kind: 'fest', title: 'Publisher sale starts', game: null });
  return out.sort((a, b) => a.date - b.date);
}

function makeMonths(games) {
  const live = games.reduce((s, g) => s + g.revenueMonth, 0);
  const out = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const season = [0.92, 0.85, 0.9, 0.88, 0.94, 1.12, 1.18, 0.96, 0.98, 1.04, 1.22, 1.4][d.getMonth()];
    const growth = 1 - i * 0.028;
    out.push({ date: d, revenue: Math.round(live * season * growth * between(0.93, 1.07)), ads: Math.round(between(38000, 64000)), creators: Math.round(between(22000, 70000)) });
  }
  return out;
}

// Total wishlists across unreleased games, week by week, ending at today's total.
function makeWishlistWeeks(games) {
  const pre = games.filter((g) => g.stage !== 'live');
  let total = pre.reduce((s, g) => s + g.wishlists, 0);
  const week = pre.reduce((s, g) => s + g.wishlists7d, 0);
  const out = [total];
  for (let i = 1; i < 16; i++) {
    total -= week * between(0.55, 1.25) * (1 - i * 0.02);
    out.unshift(Math.round(total));
  }
  return out;
}

const games = makeGames();
export const agency = {
  today,
  games,
  decisions: makeDecisions(games),
  events: makeEvents(games),
  months: makeMonths(games),
  wishlistWeeks: makeWishlistWeeks(games),
  knobs: Object.fromEntries(STUDIO_KNOBS.map((k) => [k.id, k.value])),
  selected: null,

  game: (id) => games.find((g) => g.id === id),

  // Wishlist target for one game: its own, or the studio-wide one.
  target(g) {
    return g.tune.targetWishlists ?? this.knobs.wishlistTarget;
  },
  budget: (g) => g.tune.art3d + g.tune.music + g.tune.sound + g.tune.marketing,

  setKnob(id, value) {
    if (this.knobs[id] === value) return;
    this.knobs[id] = value;
    changed();
  },
  setTune(g, id, value) {
    if (g.tune[id] === value) return;
    g.tune[id] = value;
    g.dirty = true; // only games you have tuned are saved
    changed();
  },
  select(id) {
    if (this.selected === id) return;
    this.selected = id;
    emit();
  },
  // Not now: back of the queue, due a week later.
  defer(id) {
    const i = this.decisions.findIndex((d) => d.id === id);
    if (i < 0) return;
    const [d] = this.decisions.splice(i, 1);
    d.due = new Date(d.due.getTime() + 7 * 864e5);
    this.decisions.push(d);
    this.decisions.sort((a, b) => a.due - b.due);
    emit();
  },
  decide(id) {
    this.decisions = this.decisions.filter((d) => d.id !== id);
    emit();
  },

  // What the studio dials add up to for 2030.
  plan() {
    const k = this.knobs;
    const marketing = k.adSpend * 12 + k.creatorBudget;
    const needed = k.gamesTarget * k.wishlistTarget;
    const slated = games.filter((g) => g.stage !== 'live' && g.release.getFullYear() === 2030).length;
    return {
      marketing,
      perGame: k.gamesTarget ? marketing / k.gamesTarget : 0,
      needed,
      perWishlist: needed ? marketing / needed : 0,
      advances: k.gamesTarget * k.advance,
      slated,
      gap: k.gamesTarget - slated,
    };
  },

  kpis() {
    const pre = games.filter((g) => g.stage !== 'live');
    const soon = new Date(today.getTime() + 90 * 864e5);
    return {
      games: games.length,
      live: games.length - pre.length,
      wishlists: pre.reduce((s, g) => s + g.wishlists, 0),
      wishlists7d: pre.reduce((s, g) => s + g.wishlists7d, 0),
      revenue: games.reduce((s, g) => s + g.revenueMonth, 0),
      launches: pre.filter((g) => g.release <= soon).length,
      risk: games.filter((g) => g.health === 'risk').length,
      blocked: games.filter((g) => g.health === 'block').length,
    };
  },

  on(fn) {
    listeners.add(fn);
    fn();
  },
};
agency.selected = games.find((g) => g.stage === 'ready').id;

// ── change notification + saving the dials ───────────────────────────────
const KEY = 'conductor.agency.v1';
const listeners = new Set();
function emit() {
  for (const fn of listeners) fn();
}
let saveTimer = 0;
function changed() {
  emit();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const tunes = Object.fromEntries(games.filter((g) => g.dirty).map((g) => [g.id, g.tune]));
      localStorage.setItem(KEY, JSON.stringify({ knobs: agency.knobs, tunes }));
    } catch {
      /* private mode: the dials just won't be remembered */
    }
  }, 400);
}
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved) {
    for (const k of STUDIO_KNOBS) if (typeof saved.knobs?.[k.id] === 'number') agency.knobs[k.id] = clamp(saved.knobs[k.id], k.min, k.max);
    for (const [id, tune] of Object.entries(saved.tunes || {})) {
      const g = agency.game(id);
      if (g) Object.assign(g.tune, tune), (g.dirty = true);
    }
  }
} catch {
  /* unreadable: start from the defaults */
}
