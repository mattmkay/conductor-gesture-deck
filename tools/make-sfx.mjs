// Example of how the author's interface sounds were made: it cuts short slices
// out of commercial sample packs (from a Splice library on the same machine) and
// writes them to public/sfx as small WAV files.   node tools/make-sfx.mjs
// Needs ffmpeg on the PATH, and those packs: set SPLICE_PACKS to their folder.
// The samples are licensed to the account that downloaded them, which is why
// neither they nor the cut files are in this repository. To use your own sounds,
// change the CUTS table, or just drop WAVs into public/sfx (see its README).
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packs = process.env.SPLICE_PACKS || path.join(os.homedir(), 'Documents', 'Splice', 'Samples', 'packs');
const out = path.join(root, 'public', 'sfx');

const SCI1 = 'Sci-Fi Vol. 1/';
const TYPING = 'Sci-Fi Vol. 4/TypingBeepComputer_HV.935.wav';
const DARK = 'Game & Film Logo Transitions/ESM_Game_&_Film_Logo_Transitions/One_Shots/Elemental/ESM_GFTL_fx_impact_one_shots_wind_dark_whoosh_long_Fm.wav';
const STAR = 'Game & Film Logo Transitions/ESM_Game_&_Film_Logo_Transitions/One_Shots/Elemental/ESM_GFTL_fx_impact_one_shots_wind_star_attack_whoosh_short_echo_G#m.wav';
const PLASMA = 'Elemental Mutation Whooshes and Impacts/Epic_Stock_Media_-_Elemental_Mutation_Whooshes_and_Impacts/one_shot/Impacts/Plasma/ESM_EMWI_FX_impact_plasma_grainy_liquid_scifi_bassy_warble_03.wav';
const CHIRP = 'Advanced UI/Advanced_UI/Alerts_Notification/Google_Type_Sound/ESM_Simple_Google_Soundalike_Alert_24_Beep_Chirp_Notification_Synth_Electronic.wav';

// name: [source, start s, end s (null = to the end), fade-in s, fade-out s, extra filter, stereo]
const CUTS = {
  tap: [SCI1 + 'ButtonBeep_HV.100.wav', 0, null, 0, 0.02],
  grab: [TYPING, 0, 0.24, 0, 0.03],
  tick: [TYPING, 0.3, 0.356, 0.004, 0.012],
  release: [TYPING, 0.415, 0.6, 0.004, 0.03],
  ready: [TYPING, 0.665, 0.785, 0.004, 0.03],
  summon: [CHIRP, 0, 0.5, 0, 0.12],
  pick: [SCI1 + 'BeepToneReadout_S011SF.158.wav', 0, 0.46, 0, 0.05],
  minimise: [STAR, 0.05, 1.3, 0.02, 0.6, '', true],
  close: [PLASMA, 0, 1.2, 0, 0.3, '', true],
  expand: [DARK, 0.55, 2.3, 0.05, 0.8, '', true],
  collapse: [DARK, 0.98, 1.85, 0.03, 0.15, 'areverse', true], // played backwards: swells, then stops
  split: [SCI1 + 'DataReadoutBeeps_S011SF.236.wav', 0, 0.9, 0, 0.12],
  reset: [SCI1 + 'DataBeepsReadout_SFXB.3644.wav', 0, null, 0, 0.1],
  set: [SCI1 + 'DataModulatedReadout_SFXB_3.wav', 0, 0.45, 0, 0.1],
  overview: [SCI1 + 'ComputerReadout_SFXB.3618.wav', 0, null, 0.01, 0.12],
  overviewOff: [SCI1 + 'BeepToneReadout_S011SF.159.wav', 0, 0.9, 0, 0.1],
  engage: [SCI1 + 'BeepSonarBlip_S011SF.151.wav', 0, 1.25, 0, 0.3, '', true],
};

const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-y', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
fs.mkdirSync(out, { recursive: true });
let made = 0;
for (const [name, [src, from, to, fin, fout, extra, stereo]] of Object.entries(CUTS)) {
  const file = path.join(packs, src);
  if (!fs.existsSync(file)) {
    console.log(`skip ${name}: missing ${src}`);
    continue;
  }
  const trim = `atrim=start=${from}${to == null ? '' : `:end=${to}`},asetpts=PTS-STARTPTS`;
  const base = [trim, extra].filter(Boolean).join(',');
  // how long and how loud is the cut? (ffmpeg reports on stderr)
  const err = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', `${base},volumedetect`, '-f', 'null', '-'], { encoding: 'utf8' }).stderr || '';
  const peak = parseFloat(/max_volume: ([-\d.]+) dB/.exec(err)?.[1] ?? '0');
  const dur = /time=(\d+):(\d+):([\d.]+)/g;
  let m;
  let secs = 0;
  while ((m = dur.exec(err))) secs = +m[1] * 3600 + +m[2] * 60 + +m[3];
  const chain = [base, `volume=${(-2 - peak).toFixed(1)}dB`];
  if (fin) chain.push(`afade=t=in:d=${fin}`);
  if (fout && secs) chain.push(`afade=t=out:st=${Math.max(secs - fout, 0).toFixed(3)}:d=${fout}`);
  ff(['-i', file, '-af', chain.join(','), '-ac', stereo ? '2' : '1', '-ar', '44100', '-c:a', 'pcm_s16le', path.join(out, name + '.wav')]);
  console.log(`${name.padEnd(12)} ${secs.toFixed(2)} s  peak ${peak} dB  <- ${path.basename(src)}`);
  made++;
}
console.log(`${made} sounds in ${path.relative(root, out)}`);

