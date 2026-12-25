import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Race randomness; the automated checks seed it.
export const R = { f: Math.random };
export const rnd = (a = 1, b) => (b === undefined ? R.f() * a : a + R.f() * (b - a));

// Shared state. Everything more than one module needs lives here.
export const G = {
  mode: 'title',   // title | race
  phase: '',       // count | play | done
  t: 0, time: 0, paused: false, reduced: false, low: false,
  sleds: [], player: null, shake: 0, laps: 3, ev: [],
};

// Riders. COMET is the player; everybody else keeps a sled that the player did not take.
export const CREW = [
  { id: 'comet', name: 'COMET', col: 0xe8232f, col2: 0xffffff, hat: 0 },
  { id: 'bobbin', name: 'BOBBIN', col: 0xffa51f, col2: 0x2b57d6, hat: 1 },
  { id: 'flurry', name: 'FLURRY', col: 0xff6fb0, col2: 0xffffff, hat: 0 },
  { id: 'tundra', name: 'TUNDRA', col: 0x2f9a52, col2: 0xffd34a, hat: 1 },
  { id: 'narwhal', name: 'NARWHAL', col: 0x7a4be0, col2: 0x7ff0ff, hat: 0 },
  { id: 'husky', name: 'HUSKY', col: 0x2f7fe0, col2: 0xe6ecf5, hat: 1 },
];
// top m/s, acc, turn (sideways m/s), grip, mass, frost (how much cold it takes); bars for the card: speed, turning, frost
export const SLEDS = [
  { id: 'rocket', top: 104.6, acc: 32, turn: 28, grip: 7.6, mass: 1, frost: 100, col: 0xe8232f, col2: 0xffffff, bars: [.74, .7, .62] },
  { id: 'bob', top: 106.2, acc: 28, turn: 25, grip: 8.6, mass: 1.15, frost: 104, col: 0x2b57d6, col2: 0xffd34a, bars: [.94, .46, .68] },
  { id: 'yacht', top: 104.9, acc: 30, turn: 30, grip: 6.4, mass: .92, frost: 92, col: 0x19b8c4, col2: 0xffffff, bars: [.8, .86, .46] },
  { id: 'cat', top: 103.2, acc: 34, turn: 26, grip: 9.4, mass: 1.4, frost: 132, col: 0xffa51f, col2: 0x3a3350, bars: [.5, .56, 1] },
  { id: 'horn', top: 104, acc: 33, turn: 28.5, grip: 8.2, mass: 1.2, frost: 116, col: 0x2f9a52, col2: 0xf6e7c8, bars: [.64, .72, .84] },
  { id: 'fluff', top: 103.9, acc: 37, turn: 32, grip: 8.8, mass: .85, frost: 88, col: 0xff6fb0, col2: 0xffffff, bars: [.62, 1, .4] },
];
// pace: added to a rival's cruising speed; up/wait: how much it presses when the player leads, eases when the player trails
export const DIFF = [
  { id: 'easy', pace: -4.2, aim: .3, dmg: .34, up: 2, wait: 8, soft: .8, chase: .3, err: 1.6 },
  { id: 'medium', pace: -1.2, aim: .5, dmg: .5, up: 2.2, wait: 4.4, soft: .3, chase: .4, err: 1 },
  { id: 'hard', pace: 1.4, aim: .75, dmg: .68, up: 2.6, wait: 2, soft: 0, chase: .5, err: .5 },
];

const KEY = 'sledwake.v1';
export const save = { sled: 0, diff: 0, mute: false, music: true, gas: null, lang: '', seen: 0, best: {} };
export function loadSave() {
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object') Object.assign(save, o); } catch (e) { /* storage blocked: defaults */ }
  if (!save.best || typeof save.best !== 'object') save.best = {};
  const ok = (v, n) => (Number.isInteger(v) && v >= 0 && v < n ? v : 0); save.sled = ok(save.sled, SLEDS.length); save.diff = ok(save.diff, 3); save.music = save.music !== false; if (typeof save.gas !== 'boolean') save.gas = null;
  if (save.lang !== 'tr' && save.lang !== 'en') save.lang = /^tr/i.test(navigator.language || '') ? 'tr' : 'en';
}
export function writeSave() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* private mode */ } }
export const bkey = (b, d) => SLEDS[b].id + '-' + d;
