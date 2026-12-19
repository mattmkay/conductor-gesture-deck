// MOCK DATA. A small studio running a handful of games at once, and every part
// of running them: production, the store page, money, marketing, community and
// the team. Everything here is invented (games, people, dates, money; any
// resemblance to real ones is a coincidence). The games are written out by hand
// below; the graphs behind them come from a fixed seed, so the deck looks the
// same on every load. The dials (studio-wide and per game) and the game you
// were last on are the only things saved, in this browser's localStorage.

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(2030);
const between = (a, b) => a + rnd() * (b - a);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const STAGES = [
  { id: 'scout', label: 'PROTOTYPE' },
  { id: 'prod', label: 'PRODUCTION' },
  { id: 'beta', label: 'BETA' },
  { id: 'ready', label: 'LAUNCH READY' },
  { id: 'live', label: 'LIVE' },
];
export const stageOf = (id) => STAGES.find((s) => s.id === id);

// The big dials on the STUDIO panel.
export const STUDIO_KNOBS = [
  { id: 'adSpend', label: 'AD BUDGET', unit: 'A MONTH', money: true, min: 0, max: 60000, step: 1000, value: 20000 },
  { id: 'creatorBudget', label: 'CREATOR BUDGET', unit: 'FOR THE YEAR', money: true, min: 0, max: 200000, step: 5000, value: 60000 },
  { id: 'wishlistTarget', label: 'WISHLISTS BEFORE RELEASE', unit: 'PER GAME', min: 0, max: 200000, step: 5000, value: 50000 },
  { id: 'freelance', label: 'FREELANCE BUDGET', unit: 'A MONTH', money: true, min: 0, max: 40000, step: 1000, value: 8000 },
  { id: 'hires', label: 'NEW HIRES', unit: 'THIS YEAR', min: 0, max: 10, step: 1, value: 2 },
  { id: 'reserve', label: 'CASH RESERVE', unit: 'MONTHS TO KEEP', min: 0, max: 24, step: 1, value: 6 },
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
// One more dial per game on MONEY and on MARKETING.
export const GAME_DIALS = {
  burnCap: { id: 'burnCap', label: 'MONTHLY BUDGET', unit: 'THIS GAME', money: true, min: 0, max: 80000, step: 1000 },
  ads: { id: 'ads', label: 'AD SPEND', unit: 'A MONTH', money: true, min: 0, max: 30000, step: 500 },
};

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
  money: (v) => (v < 0 ? '−€' : '€') + fmt.num(Math.abs(v)),
  knob: (def, v) => (def.money ? fmt.money(v) : fmt.num(v)),
  day: (d) => `${d.getDate()} ${MON[d.getMonth()]}`,
  month: (d) => `${MON[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
  quarter: (d) => `Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`,
  inDays(d) {
    const n = Math.round((d - today) / 864e5);
    return n <= 0 ? 'TODAY' : n === 1 ? 'TOMORROW' : n < 14 ? `IN ${n} DAYS` : `IN ${Math.round(n / 7)} WEEKS`;
  },
};

const today = new Date();
today.setHours(0, 0, 0, 0);
const inWeeks = (w) => new Date(today.getTime() + Math.round(w * 7) * 864e5);

// ── the games ────────────────────────────────────────────────────────────
// Put your own here: three to five fit the deck best. `release` and the
// milestone dates are weeks from today (negative = in the past); a milestone is
// [name, week, how far done 0–1].
const GAMES = [
  {
    id: 'saltwake',
    name: 'Saltwake',
    color: '#5b9dff',
    genre: 'Co-op sailing roguelite',
    stage: 'live',
    platforms: ['STEAM', 'SWITCH'],
    release: -58,
    health: 'ok',
    reason: '',
    wishlists: 38200,
    wishlists7d: 310,
    wlTrend: -0.01,
    revenueMonth: 46000,
    units: 61400,
    reviews: 88,
    reviewCount: 2140,
    done: 0.4, // of the work that is planned and budgeted right now (here: the DLC)
    spent: 0.46,
    burn: 19000,
    tune: { art3d: 60000, music: 9000, sound: 6000, marketing: 40000, price: 18, burnCap: 22000, ads: 3000 },
    milestones: [['1.0 launch', -58, 1], ['Patch 1.2', -30, 1], ['Switch port', -12, 1], ['Patch 1.4', 3, 0.7], ['DLC: The Long Calm', 15, 0.35], ['Anniversary sale', 30, 0]],
    slip: 0,
    tasks: { open: 41, total: 180, trend: -2 },
    bugs: { blocker: 0, major: 4, minor: 23 },
    build: { version: '1.3.2', days: 2, ok: true },
    crash: 0.4,
    discord: 12400,
    discord7d: 85,
    sentiment: 88,
    reports: 37,
    playtime: '14.2 H',
    themes: [['Wants crossplay', 214, 'ask'], ['Loves the storm update', 187, 'good'], ['Save sync fails on Switch', 96, 'bad'], ['More ship cosmetics', 71, 'ask'], ['Fog is too thick at night', 44, 'bad']],
    mk: { pull: 9, visits: 2100, channels: [['CREATORS', 1800, 520], ['SOCIAL POSTS', 600, 210], ['STORE SALES & EVENTS', 0, 940], ['PRESS', 300, 60]], beat: ['Patch 1.4 trailer', 2.6] },
  },
  {
    id: 'tin',
    name: 'Tin Orchard',
    color: '#ff8ad1',
    genre: 'Cozy automation sim',
    stage: 'ready',
    platforms: ['STEAM'],
    release: 5,
    health: 'ok',
    reason: '',
    wishlists: 61800,
    wishlists7d: 2900,
    wlTrend: -0.03,
    revenueMonth: 0,
    units: 0,
    reviews: 0,
    reviewCount: 0,
    done: 0.96,
    spent: 0.9,
    burn: 29000,
    tune: { art3d: 110000, music: 18000, sound: 12000, marketing: 85000, price: 15, burnCap: 30000, ads: 9000 },
    milestones: [['Vertical slice', -70, 1], ['Alpha', -41, 1], ['Beta', -17, 1], ['Demo', -9, 1], ['Gold master', 2, 0.85], ['Launch', 5, 0]],
    slip: 0,
    tasks: { open: 23, total: 412, trend: -14 },
    bugs: { blocker: 0, major: 5, minor: 31 },
    build: { version: '0.9.7 RC2', days: 0, ok: true },
    crash: 0.9,
    discord: 5300,
    discord7d: 240,
    sentiment: 92,
    reports: 58,
    playtime: '1.9 H',
    themes: [['Demo is too short', 162, 'ask'], ['The conveyor sounds are lovely', 131, 'good'], ['Wants a pause button in the factory', 88, 'ask'], ['Text is small on a handheld', 67, 'bad'], ['Asks for a Mac version', 52, 'ask']],
    mk: { pull: 38, visits: 9400, channels: [['CREATORS', 6200, 5100], ['SOCIAL POSTS', 900, 1900], ['FESTIVALS & EVENTS', 1500, 2600], ['PRESS', 800, 700]], beat: ['Launch trailer drops', 1] },
  },
  {
    id: 'night',
    name: 'Night Depot',
    color: '#b79bff',
    genre: 'Co-op horror',
    stage: 'beta',
    platforms: ['STEAM'],
    release: 24,
    health: 'risk',
    reason: 'Wishlist growth is slowing',
    wishlists: 23400,
    wishlists7d: 380,
    wlTrend: 0.09,
    revenueMonth: 0,
    units: 0,
    reviews: 0,
    reviewCount: 0,
    done: 0.62,
    spent: 0.58,
    burn: 23000,
    tune: { art3d: 70000, music: 14000, sound: 22000, marketing: 50000, price: 13, burnCap: 24000, ads: 4000 },
    milestones: [['Prototype', -64, 1], ['Vertical slice', -40, 1], ['Alpha', -13, 1], ['Closed beta', 4, 0.6], ['Festival demo', 6, 0.3], ['Content complete', 15, 0], ['Launch', 24, 0]],
    slip: 1,
    tasks: { open: 118, total: 360, trend: -5 },
    bugs: { blocker: 3, major: 17, minor: 44 },
    build: { version: '0.6.1', days: 1, ok: false },
    crash: 3.8,
    discord: 2900,
    discord7d: 40,
    sentiment: 74,
    reports: 91,
    playtime: '0.8 H',
    themes: [['Crashes when a fourth player joins', 143, 'bad'], ['The depot at 3 am is terrifying', 120, 'good'], ['Voice chat cuts out', 77, 'bad'], ['Wants a solo mode', 64, 'ask'], ['Flashlight battery runs out too fast', 41, 'bad']],
    mk: { pull: 12, visits: 1700, channels: [['CREATORS', 1400, 610], ['SOCIAL POSTS', 500, 340], ['FESTIVALS & EVENTS', 0, 90], ['PRESS', 200, 40]], beat: ['Festival demo announcement', 5.5] },
  },
  {
    id: 'moss',
    name: 'Moss & Marrow',
    color: '#cfe46a',
    genre: 'Survival crafting',
    stage: 'prod',
    platforms: ['STEAM', 'CONSOLE'],
    release: 62,
    health: 'block',
    reason: 'Lead artist role is still unfilled',
    wishlists: 4100,
    wishlists7d: 120,
    wlTrend: -0.02,
    revenueMonth: 0,
    units: 0,
    reviews: 0,
    reviewCount: 0,
    done: 0.24,
    spent: 0.21,
    burn: 21000,
    tune: { art3d: 180000, music: 24000, sound: 16000, marketing: 60000, price: 22, burnCap: 28000, ads: 1000 },
    milestones: [['Prototype', -22, 1], ['Vertical slice', 7, 0.45], ['Alpha', 26, 0], ['Beta', 44, 0], ['Launch', 62, 0]],
    slip: 2,
    tasks: { open: 96, total: 150, trend: 4 },
    bugs: { blocker: 0, major: 8, minor: 12 },
    build: { version: '0.2.0', days: 6, ok: true },
    crash: 2.1,
    discord: 640,
    discord7d: 22,
    sentiment: 81,
    reports: 9,
    playtime: '—',
    themes: [['Loves the concept art', 58, 'good'], ['Asks when the demo is', 47, 'ask'], ['Worried it is another survival clone', 21, 'bad'], ['Wants co-op', 19, 'ask']],
    mk: { pull: 5, visits: 380, channels: [['CREATORS', 0, 0], ['SOCIAL POSTS', 300, 260], ['FESTIVALS & EVENTS', 0, 0], ['PRESS', 0, 30]], beat: ['First gameplay teaser', 8] },
  },
];

// ── the team: who is on what, as a share of their week ───────────────────
const PEOPLE = [
  ['Noor', 'Producer', { saltwake: 0.2, tin: 0.5, night: 0.2, moss: 0.1 }],
  ['Jasper', 'Lead programmer', { tin: 0.6, night: 0.5 }],
  ['Lotte', 'Gameplay programmer', { night: 1 }],
  ['Sem', 'Programmer', { saltwake: 0.6, moss: 0.4 }],
  ['Timo', 'Designer', { moss: 0.8, saltwake: 0.2 }],
  ['Mila', 'Art director', { tin: 0.3, night: 0.3, moss: 0.6 }],
  ['Daan', '3D artist', { moss: 1 }],
  ['Iris', 'Motion designer', { tin: 0.6, moss: 0.2 }],
  ['Kai', 'Sound & music', { night: 0.6, tin: 0.2, moss: 0.2 }],
  ['Roos', 'QA lead', { tin: 0.7, night: 0.4 }],
  ['Yara', 'Video editor', { tin: 0.7, night: 0.3 }],
  ['Finn', 'Social lead', { tin: 0.5, saltwake: 0.2, night: 0.3 }],
  ['Bram', 'Community', { saltwake: 0.5, tin: 0.3, night: 0.2 }],
];
const COST_PER_PERSON = 5400; // a month, all in
const CASH = 620000;

// ── the graphs behind each game ──────────────────────────────────────────
// A series that ends at `end`, walking back `n - 1` steps of about `step` each.
function back(end, n, step, grow = 0, floor = 0) {
  const out = [end];
  let v = end;
  for (let i = 1; i < n; i++) {
    v -= step * between(0.55, 1.3) * (1 + grow * i);
    out.unshift(Math.max(floor, Math.round(v)));
  }
  return out;
}
const SEASON = [0.92, 0.85, 0.9, 0.88, 0.94, 1.12, 1.18, 0.96, 0.98, 1.04, 1.22, 1.4];
const monthAgo = (i) => new Date(today.getFullYear(), today.getMonth() - i, 1);

const games = GAMES.map((d) => {
  const g = {
    ...d,
    initials: d.name.split(/[\s&]+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase(),
    release: inWeeks(d.release),
    tune: { ...d.tune, targetWishlists: null }, // null = follow the studio-wide target
    milestones: d.milestones.map(([name, week, done]) => ({ name, date: inWeeks(week), done })),
    wishlistWeeks: back(d.wishlists, 16, d.wishlists7d, d.wlTrend),
    taskWeeks: back(d.tasks.open, 12, d.tasks.trend, 0, 0), // trend = change a week: below zero means it was higher before
    discordWeeks: back(d.discord, 12, d.discord7d, 0.02),
    visits: Array.from({ length: 30 }, (_, i) => Math.round(d.mk.visits * between(0.7, 1.3) * (d.stage === 'ready' ? 0.6 + i * 0.03 : 1))),
    costMonths: [],
    adMonths: [],
    revenueMonths: [],
  };
  for (let i = 11; i >= 0; i--) {
    const m = monthAgo(i);
    const ramp = d.stage === 'live' ? 1 : clamp(1 - i * 0.035, 0.4, 1);
    g.costMonths.push(Math.round(d.burn * ramp * between(0.86, 1.16)));
    g.adMonths.push(Math.round(d.tune.ads * clamp(1 - i * 0.05, 0.3, 1) * between(0.6, 1.35)));
    g.revenueMonths.push(d.stage === 'live' ? Math.round(d.revenueMonth * SEASON[m.getMonth()] * (1 + i * 0.03) * between(0.93, 1.07)) : 0);
  }
  if (d.stage === 'live') g.revenueMonths[11] = d.revenueMonth;
  return g;
});
const byId = Object.fromEntries(games.map((g) => [g.id, g]));

const people = PEOPLE.map(([name, role, on]) => ({ name, role, on, load: Object.values(on).reduce((s, v) => s + v, 0) }));

function makeDecisions() {
  const out = [];
  const add = (id, kind, text, days) => byId[id] && out.push({ id: 'd' + out.length, game: byId[id], kind, text, due: inWeeks(days / 7) });
  add('night', 'BUILD', 'Beta build 0.6.1 failed the playtest. Ship the hotfix tonight, or roll back to 0.6.0?', 1);
  add('tin', 'DATE', `Lock the release date: ${fmt.day(byId.tin?.release || today)}`, 2);
  add('moss', 'HIRE', 'Approve the offer to the lead artist (€5.8K a month, starts in six weeks)', 3);
  add('tin', 'STORE PAGE', 'Approve the final capsule art and the launch screenshots', 3);
  add('tin', 'TRAILER', 'Approve the launch trailer, cut B (opens on gameplay)', 4);
  add('saltwake', 'PATCH', 'Ship patch 1.4 on Steam now, or wait for the Switch certification?', 5);
  add('tin', 'PRICE', 'Set the launch price (proposal: €15 with 10% off in launch week)', 6);
  add('night', 'SCOPE', 'Cut the fourth map to hold the festival demo date?', 7);
  add('saltwake', 'DLC', 'Greenlight "The Long Calm" for full production (€75K)', 9);
  add('moss', 'SCHEDULE', 'The vertical slice is two weeks behind. Move the alpha, or add a contractor?', 10);
  add('night', 'CREATORS', 'Approve the creator campaign for the demo: 9 creators, €14K', 12);
  add('moss', 'PLATFORM', 'Sign the console dev kit agreement', 14);
  return out.sort((a, b) => a.due - b.due);
}

function makeEvents() {
  const out = [];
  const horizon = inWeeks(12);
  for (const g of games) {
    for (const m of g.milestones) {
      if (m.date < today || m.date >= horizon) continue;
      const launch = /launch/i.test(m.name) || /^patch|^dlc/i.test(m.name);
      out.push({ date: m.date, kind: launch ? 'release' : 'milestone', game: g, title: m.name });
    }
    out.push({ date: inWeeks(g.mk.beat[1]), kind: 'creator', game: g, title: g.mk.beat[0] });
  }
  const more = [
    ['tin', 4.4, 'creator', 'Creator embargo lifts'],
    ['tin', 5.1, 'creator', 'Launch day stream'],
    ['night', 3.2, 'milestone', 'Playtest weekend'],
    ['saltwake', 9.3, 'creator', 'Seasonal sale: 30% off'],
    ['moss', 10.5, 'milestone', 'Art test reviews'],
  ];
  for (const [id, w, kind, title] of more) if (byId[id]) out.push({ date: inWeeks(w), kind, game: byId[id], title });
  out.push({ date: inWeeks(2.6), kind: 'fest', title: 'Showcase submissions close', game: null });
  out.push({ date: inWeeks(6), kind: 'fest', title: 'Demo festival opens', game: null });
  out.push({ date: inWeeks(9.2), kind: 'fest', title: 'Seasonal store sale starts', game: null });
  return out.sort((a, b) => a.date - b.date);
}

const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
const months = Array.from({ length: 12 }, (_, i) => ({
  date: monthAgo(11 - i),
  revenue: sum(games, (g) => g.revenueMonths[i]),
  cost: sum(games, (g) => g.costMonths[i]),
}));
const unreleased = games.filter((g) => g.stage !== 'live');

export const studio = {
  today,
  games,
  people,
  cash: CASH,
  decisions: makeDecisions(),
  events: makeEvents(),
  months,
  wishlistWeeks: Array.from({ length: 16 }, (_, i) => sum(unreleased, (g) => g.wishlistWeeks[i])),
  knobs: Object.fromEntries(STUDIO_KNOBS.map((k) => [k.id, k.value])),
  selected: (games.find((g) => g.stage === 'ready') || games[0]).id,

  game: (id) => byId[id],
  // The game the deck is on: the per-game panels all show this one.
  current() {
    return byId[this.selected] || games[0];
  },

  // Wishlist target for one game: its own, or the studio-wide one.
  target(g) {
    return g.tune.targetWishlists ?? this.knobs.wishlistTarget;
  },
  budget: (g) => g.tune.art3d + g.tune.music + g.tune.sound + g.tune.marketing,
  // The milestone a game is working towards (the last one once all are done).
  milestone: (g) => g.milestones.find((m) => m.done < 1) || g.milestones[g.milestones.length - 1],
  // People on a game, in full-time equivalents.
  staff: (g) => sum(people, (p) => p.on[g.id] || 0),

  // What the last 30 days of marketing brought in, channel by channel. Paid ads
  // follow the game's AD SPEND dial, with the usual diminishing returns.
  marketing(g) {
    const what = g.stage === 'live' ? 'SALE' : 'WISHLIST';
    const ads = g.tune.ads;
    const channels = [{ label: 'PAID ADS', spend: ads, gained: Math.round(g.mk.pull * Math.sqrt(ads)) }, ...g.mk.channels.map(([label, spend, gained]) => ({ label, spend, gained }))];
    const spend = sum(channels, (c) => c.spend);
    const gained = sum(channels, (c) => c.gained);
    return { what, channels, spend, gained, per: gained ? spend / gained : 0 };
  },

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
    if (this.selected === id || !byId[id]) return;
    this.selected = id;
    changed();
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

  // What the studio dials add up to: money out, money in, and how long it lasts.
  plan() {
    const k = this.knobs;
    const ads = sum(games, (g) => g.tune.ads);
    const team = people.length + k.hires;
    const burn = team * COST_PER_PERSON + k.adSpend + k.freelance + k.creatorBudget / 12;
    const income = sum(games, (g) => g.revenueMonth) * 0.7; // after the store's cut
    const net = income - burn;
    return {
      team,
      burn,
      income,
      net,
      runway: net >= 0 ? Infinity : this.cash / -net, // months
      ads, // what the per-game AD SPEND dials add up to…
      adsOver: ads > k.adSpend, // …against the studio's AD BUDGET
    };
  },

  kpis() {
    const soon = new Date(today.getTime() + 90 * 864e5);
    return {
      games: games.length,
      live: games.length - unreleased.length,
      wishlists: sum(unreleased, (g) => g.wishlists),
      wishlists7d: sum(unreleased, (g) => g.wishlists7d),
      revenue: sum(games, (g) => g.revenueMonth),
      launches: unreleased.filter((g) => g.release <= soon).length,
      risk: games.filter((g) => g.health === 'risk').length,
      blocked: games.filter((g) => g.health === 'block').length,
      next: [...unreleased].sort((a, b) => a.release - b.release)[0] || null,
    };
  },

  on(fn) {
    listeners.add(fn);
    fn();
  },
};

// ── change notification + saving the dials ───────────────────────────────
const KEY = 'conductor.studio.v1';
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
      localStorage.setItem(KEY, JSON.stringify({ knobs: studio.knobs, tunes, selected: studio.selected }));
    } catch {
      /* private mode: the dials just won't be remembered */
    }
  }, 400);
}
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved) {
    for (const k of STUDIO_KNOBS) if (typeof saved.knobs?.[k.id] === 'number') studio.knobs[k.id] = clamp(saved.knobs[k.id], k.min, k.max);
    for (const [id, tune] of Object.entries(saved.tunes || {})) {
      const g = byId[id];
      if (!g) continue;
      for (const key of Object.keys(g.tune)) if (typeof tune?.[key] === 'number' || (key === 'targetWishlists' && tune?.[key] === null)) g.tune[key] = tune[key];
      g.dirty = true;
    }
    if (byId[saved.selected]) studio.selected = saved.selected;
  }
} catch {
  /* unreadable: start from the defaults */
}
