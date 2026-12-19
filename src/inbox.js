// Mock inboxes for the two review panels: creators asking to work with us, and
// samples from the content team waiting for a yes or no. Like the rest of the
// deck's data it is invented (every creator, channel and number here is made up;
// any resemblance to a real person or account is a coincidence), and it has its own random stream so adding it did
// not change any of the 100 games.
import { agency, fmt } from './agency.js';

function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(4711);
const pre = agency.games.filter((g) => g.stage === 'beta' || g.stage === 'ready' || g.stage === 'prod');
const game = (i) => pre[(i * 7 + 3) % pre.length];

// [name, platform, followers, quality 0–100, who they are, what they ask, fee €]
const CREATORS = [
  ['Pixel Marlowe', 'YOUTUBE', 412000, 91, 'Indie strategy reviews, two a week. Her first-look videos regularly move wishlists.', 'Key + sponsored first look', 2400],
  ['Grim Lantern Plays', 'YOUTUBE', 64000, 88, "Horror let's-plays without commentary. His videos keep earning views for years.", '2 keys', 0],
  ['CozyKettle', 'TWITCH', 38000, 84, 'Cozy-sim streamer, five evenings a week. Small, loyal chat with very long watch time.', 'Free key', 0],
  ['Lune & Sol', 'TIKTOK', 540000, 83, 'Sibling duo, cosy and puzzle games. Three clips passed a million views this year.', 'Key + 3 clips', 2000],
  ['Tavern Table Co-op', 'YOUTUBE', 150000, 81, 'Four friends playing co-op games together. A natural fit for party and co-op titles.', '4 keys + one video', 1500],
  ['Brickbyte Builds', 'YOUTUBE', 300000, 80, 'Management and city-builder guides. Viewers ask for exactly this kind of game.', 'Key + sponsored guide', 1200],
  ['Dag van Rijn', 'YOUTUBE', 1200000, 78, 'Big variety channel. Huge reach, but strategy games get a third of his usual views.', 'Sponsored video', 9500],
  ['The Patch Notes Pod', 'PODCAST', 18000, 76, 'Weekly podcast on indie releases. The hosts want a 30-minute developer interview.', 'Interview, no fee', 0],
  ['NullPointerNina', 'TIKTOK', 96000, 73, 'Short dev-humour clips that get shared a lot. Audience is mostly developers, not players.', 'Key + one clip', 600],
  ['Old Man Emulator', 'YOUTUBE', 89000, 71, 'Retro and racing channel with a 35+ audience. Honest, slow-paced reviews.', 'Free key', 0],
  ['SpeedrunSven', 'TWITCH', 22000, 69, 'Speedruns platformers. Niche but engaged: good for a launch-week race event.', 'Free key', 0],
  ['Mira Okafor', 'INSTAGRAM', 210000, 58, 'Lifestyle and desk-setup creator. Beautiful posts, very little gaming audience.', '3 reels', 1800],
  ['xX_FragLord_Xx', 'TWITCH', 5200, 22, 'New account: 5K followers gained in one week and an almost empty chat. Probably bought.', '10 keys for a giveaway', 0],
  ['freekeys.example', 'WEBSITE', 2100, 12, 'Form letter asking for 20 keys. Keys sent to this address have turned up on resale sites.', '20 keys', 0],
];

const GRADE = (q) => (q >= 80 ? 'STRONG' : q >= 60 ? 'GOOD' : q >= 40 ? 'MIXED' : 'POOR');

const TEAM = [
  { name: 'Yara', role: 'Video editor' },
  { name: 'Finn', role: 'Social lead' },
  { name: 'Iris', role: 'Motion designer' },
  { name: 'Bram', role: 'Community' },
];
// [kind, shape, length, the line on the picture, caption (GAME = the game's name), platforms]
const SAMPLES = [
  ['SHORT', 'tall', '0:24', 'ONE MORE RUN', 'GAME in 24 seconds. The last five are the reason you will not sleep tonight. Wishlist it on Steam.', ['TIKTOK', 'SHORTS', 'REELS']],
  ['TRAILER CUT', 'wide', '0:45', 'LAUNCH TRAILER · CUT B', 'The second cut of the GAME launch trailer: opens on gameplay instead of the logo.', ['YOUTUBE', 'STEAM']],
  ['IMAGE POST', 'square', '', 'NEW BIOME', 'A first look at the salt flats in GAME. Everything you see can be harvested. Everything.', ['X', 'INSTAGRAM']],
  ['SHORT', 'tall', '0:17', 'WAIT FOR IT', 'We asked the physics programmer for "a little more bounce". GAME, coming soon.', ['TIKTOK', 'SHORTS']],
  ['DEV LOG', 'wide', '3:10', 'DEV LOG 07', 'How the weather system in GAME went from one slider to forty. With mistakes.', ['YOUTUBE']],
  ['STORE GIF', 'wide', '0:06', 'CO-OP IN SIX SECONDS', 'Store page clip for GAME: four players, one very small boat.', ['STEAM']],
  ['SHORT', 'tall', '0:31', 'YOU HAVE 3 SECONDS', 'The fastest three seconds in GAME. Stitch this with your best time.', ['TIKTOK', 'REELS']],
  ['IMAGE POST', 'square', '', 'DEMO OUT NOW', 'The GAME demo is live. Two hours of it, and your save carries over.', ['X', 'INSTAGRAM', 'FACEBOOK']],
  ['TRAILER CUT', 'wide', '0:30', 'DATE REVEAL', 'GAME has a release date. Thirty seconds, one date, no voice-over.', ['YOUTUBE', 'X']],
  ['SHORT', 'tall', '0:21', 'THE CAT IS FINE', 'Yes, you can pet the cat in GAME. No, the cat does not help.', ['TIKTOK', 'SHORTS', 'REELS']],
  ['DEV LOG', 'wide', '2:40', 'DEV LOG 12', 'Cutting a feature we loved from GAME, and why the game is better for it.', ['YOUTUBE']],
  ['IMAGE POST', 'square', '', '100K WISHLISTS', 'GAME just passed 100,000 wishlists. Thank you. Here is the art we were saving.', ['X', 'INSTAGRAM']],
];

export const inbox = {
  // creators, best first
  requests: CREATORS.map(([name, platform, followers, quality, who, ask, fee], i) => ({
    id: 'c' + i,
    name,
    platform,
    followers,
    quality,
    grade: GRADE(quality),
    who,
    ask,
    fee,
    game: game(i),
    days: 1 + Math.floor(rnd() * 9), // received this many days ago
  })),
  answered: [], // { req, verdict: 'accept' | 'reject' }

  // content samples, soonest first
  samples: SAMPLES.map(([kind, shape, length, line, caption, platforms], i) => {
    const g = game(i + 5);
    return {
      id: 's' + i,
      kind,
      shape,
      length,
      line,
      caption: caption.replace('GAME', g.name),
      platforms,
      game: g,
      by: TEAM[i % TEAM.length],
      when: new Date(agency.today.getTime() + (1 + i + Math.floor(rnd() * 2)) * 864e5),
      hue: Math.round(rnd() * 360),
      note: '', // your voice note, transcribed
    };
  }),
  reviewed: [], // { sample, verdict: 'approve' | 'reject', note }

  get committed() {
    return this.answered.filter((a) => a.verdict === 'accept').reduce((s, a) => s + a.req.fee, 0);
  },
  answer(id, verdict) {
    const i = this.requests.findIndex((r) => r.id === id);
    if (i < 0) return null;
    const [req] = this.requests.splice(i, 1);
    this.answered.unshift({ req, verdict });
    emit();
    return req;
  },
  setNote(id, note) {
    const s = this.samples.find((x) => x.id === id);
    if (!s || s.note === note) return;
    s.note = note;
    emit();
  },
  review(id, verdict) {
    const i = this.samples.findIndex((s) => s.id === id);
    if (i < 0) return null;
    const [sample] = this.samples.splice(i, 1);
    this.reviewed.unshift({ sample, verdict, note: sample.note });
    emit();
    return sample;
  },
  on(fn) {
    listeners.add(fn);
    fn();
  },
};

const listeners = new Set();
function emit() {
  for (const fn of listeners) fn();
}
export { fmt };
