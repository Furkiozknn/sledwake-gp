import { G, SLEDS, DIFF, clamp, lerp, damp, smooth, rnd, R } from './core.js';
import { L, mod, halfW, curl, kh, kv, upY, ice, inGap, TUBE_R, GAPS, gapTo } from './track.js';
import { think, pilot } from './ai.js';

// The race itself, without any drawing, so the checks can run it in Node.
// b.d is the distance covered since the start line (it grows over laps); b.x and b.h are road space.
export const CIRC = Math.PI * 2 * TUBE_R;
export const isTube = s => curl(s) > .97 / TUBE_R;
export const wrapX = x => { x %= CIRC; return x > CIRC / 2 ? x - CIRC : x < -CIRC / 2 ? x + CIRC : x; };
export const dxw = (s, dx) => (isTube(s) ? wrapX(dx) : dx);

// ---------- things on the road ----------
export const PADS = [[96, -5], [250, 5.6], [470, 4], [720, -4], [960, 5], [1475, 0], [1800, 9], [2050, -8], [2140, 5.6], [2370, 0], [2470, 17], [2545, -14], [2735, -5], [2890, 4], [3070, -5], [3282, 0], [3650, 5], [3850, -5], [4120, 5]].map(([s, x]) => ({ s, x, w: 2.6, l: 14 }));
export const RAMPPAD = { a: GAPS[0].a - 74, b: GAPS[0].a - 4, v: 97 };   // the whole ramp is one big booster: nobody is ever too slow for the gap
export const ROWS = [[175, 5], [820, 5], [1890, 6], [2420, 8], [3180, 5], [3960, 5]].map(([s, n], i) => ({ s, i, n }));
export const BOXES = ROWS.flatMap(r => Array.from({ length: r.n }, (_, j) => ({ s: r.s, x: isTube(r.s) ? wrapX(j / r.n * CIRC) : (j / (r.n - 1) * 2 - 1) * (halfW(r.s) - 3.4), off: 0, row: r.i })));
export const HAMMERS = [[2168, 0], [2708, 1.9], [4076, 3.6]].map(([s, f], i) => ({ k: 'hammer', s, f, i, a: 0, x: 0, y: 3 }));
export const BALLS = [[392, 1, 0], [3215, -1, 1.7], [3835, 1, 3.1]].map(([s, dir, f], i) => ({ k: 'ball', s, dir, f, i, x: 0, on: 0, r: 3.3 }));
export const TWIST = [[1690, 0], [2010, 2.2]].map(([s, f], i) => ({ k: 'twister', s, f, i, x: 0 }));
export const WINDS = [[600, 770, 1, 0], [2800, 2985, -1, 1.3]].map(([a, b, dir, f], i) => ({ k: 'wind', a, b, s: a, dir, f, i, on: 0 }));
export const MINES = [[1545, -8], [1562, 4], [1745, 11], [1758, 0], [1772, -11], [1938, -5], [1952, 8], [2068, 2], [2082, 12]].map(([s, x], i) => ({ k: 'mine', s, x, h: 1.1, i, off: 0 }));
export const MEN = [[905, -1], [1060, 1], [3085, 1], [3720, -1], [3935, 1]].map(([s, side], i) => ({ k: 'snowman', s, side, i, off: 0, cd: 0, arm: 0, x: side * (halfW(s) + 4.6), h: 2.6 }));
export const HAZ = [...HAMMERS, ...BALLS, ...TWIST, ...WINDS, ...MINES, ...MEN].sort((a, b) => a.s - b.s);
export const SHOTS = [], LOBS = [], SPLATS = [], PILES = [], WAVES = [], MAXV = 152;
export const GUN = { v: 125, dmg: 13, spread: 1.1, mag: 10, gap: .15, range: 125 }, ITEMS = ['triple', 'candy', 'cocoa', 'pile', 'wave'];
export const ev = (n, o = {}) => { G.ev.push({ n, ...o }); };

// Where every hazard will be `t` seconds from now. Pilots, warnings and drawing all use the same answers.
const cyc = (f, per, t) => { const q = (G.time + f + t) / per; return q - Math.floor(q); };
export const HAMP = 16.2, HAML = 13.6, hamA = (c, t = 0) => 1.02 * Math.sin((G.time + t) * 1.7 + c.f);
export const ballX = (c, t = 0) => { const p = cyc(c.f, 4.6, t), w = halfW(c.s) + 12; return p < .66 ? c.dir * (p / .66 * 2 - 1) * w : null; }; // null: still up on its hill
export const twistX = (c, t = 0) => 11 * Math.sin((G.time + t) * .75 + c.f);
export const windOn = (c, t = 0) => { const p = cyc(c.f, 3.4, t); return smooth(0, .14, p) * smooth(.66, .52, p); };
const BL = [0, 0];
export function block(c, t) { // blocked stretch of the road at that moment, or null
  const o = (a, b) => { BL[0] = a; BL[1] = b; return BL; };
  if (c.k === 'hammer') { const a = hamA(c, t), x = HAML * Math.sin(a); return Math.abs(a) > .8 ? null : o(x - 4.2, x + 4.2); }
  if (c.k === 'ball') { const x = ballX(c, t); if (x === null || Math.abs(x) > halfW(c.s) + 4) return null; const l = c.dir * 2; return o(Math.min(x, x + l) - 5, Math.max(x, x + l) + 5); }
  if (c.k === 'twister') { const x = twistX(c, t); return o(x - 4.6, x + 4.6); }
  if (c.k === 'mine') return c.off > t ? null : o(c.x - 2.6, c.x + 2.6);
  return null;
}

const input = () => ({ steer: 0, gas: false, boost: false, fire: false, brake: 0, drL: false, drR: false, use: false });
export function mkSled(type, i, me, who = i) {
  const def = SLEDS[type];
  return { type, def, i, me, who, d: 0, s: 0, x: 0, h: 0, v: 0, vx: 0, vh: 0, air: false, airT: 0, steer: 0, in: input(), heat: 0, hot: 0, frost: def.frost, max: def.frost, calm: 9, ice: 0, prot: 0, kick: 0, slip: 0, boost: false,
    snow: GUN.mag, gunT: 0, refT: 0, seq: 0, toss: 0, shield: 0, slow: 0, spin: 0, spinD: 1, bliz: 0, wind: 0, trapT: 0,
    drift: 0, dch: 0, dlv: 0, gift: '', roll: 0, next: '', left: 0, tripT: 0,
    lap: 0, lapT: 0, laps: [], fin: 0, rank: i + 1, hits: 0, kos: 0, delay: 0, bumpT: 0, railT: 0, lastHit: null, ai: null, top: def.top, gasT: -9 };
}
export function setup(type, diff, n = 6) {
  const rest = [0, 1, 2, 3, 4, 5].filter(k => k !== type), who = [1, 2, 3, 4, 5]; for (let i = 4; i > 0; i--) { const j = (R.f() * (i + 1)) | 0; [who[i], who[j]] = [who[j], who[i]]; }
  G.sleds = who.slice(0, n - 1).map((w, i) => mkSled(rest[w - 1], i, false, w)); const P = mkSled(type, n - 1, true, 0); G.sleds.push(P);
  G.player = P; G.diff = DIFF[diff]; G.time = 0; G.ev.length = 0; for (const l of [SHOTS, LOBS, SPLATS, PILES, WAVES]) l.length = 0; G.lead = 0; G.finN = 0; G.tok = null; G.tokT = 2; G.st = { over: 0, leadCh: 0, near: 0, t: 0 };
  G.sleds.forEach((b, i) => { b.d = -8 - i * 7.5; b.s = mod(b.d); b.x = i % 2 ? 4.4 : -4.4; b.lap = -1; if (!b.me) { b.base = 101.5 + i * 1.15 + rnd(1.5); b.ai = pilot(b.who, { lane: rnd(-6, 6), x: b.x, t: rnd(.1), skill: rnd(.4, .85), wob: rnd(6) }); b.delay = .05 + rnd(.35); } });
  for (const c of MINES) c.off = 0; for (const c of MEN) { c.off = c.arm = 0; c.cd = rnd(2); } for (const b of BOXES) b.off = 0; moveHaz(0); rank();
}
export function moveHaz(dt) {
  for (const c of HAMMERS) { const was = c.a; c.a = hamA(c); c.x = HAML * Math.sin(c.a); c.y = HAMP - HAML * Math.cos(c.a); if (was * c.a < 0) ev('swing', { c }); }
  for (const c of BALLS) { const was = c.on, x = ballX(c); c.on = x === null ? 0 : 1; if (x !== null) c.x = x; if (c.on && !was) ev('rumble', { c }); }
  for (const c of TWIST) c.x = twistX(c); for (const c of WINDS) { const was = c.on; c.on = windOn(c); if (was < .3 && c.on >= .3) ev('gust', { c }); }
  for (const c of MINES) if (c.off > 0) c.off -= dt; for (const c of BOXES) if (c.off > 0) c.off -= dt;
  for (const c of MEN) { c.arm = Math.max(0, c.arm - dt * 2.4); if (c.off > 0) { c.off -= dt; continue; } if ((c.cd -= dt) > 0 || G.phase !== 'play') continue; lob(c); }
}

// ---------- snowmen: they aim where a sled is going to be ----------
function lob(c) {
  let best = null, bg = 150; const T = 1.15; for (const b of G.sleds) { if (b.fin || b.ice > 0) continue; const g = mod(c.s - b.s); if (g < 45 || g > bg) continue; bg = g; best = b; if (b.me && R.f() < .6) break; } if (!best) { c.cd = .15; return; }
  const e = G.diff.err, s1 = mod(best.s + best.v * T + rnd(-5, 5) * e), w = halfW(s1) - 1.5, x1 = clamp(best.x + best.vx * T * .55 + rnd(-3.4, 3.4) * e, -w, w); c.cd = 1.5 + rnd(1.3); c.arm = 1; LOBS.push({ s0: c.s, x0: c.x, s1, x1, t: 0, T, c }); ev('lob', { c });
}
function stepLobs(dt) {
  for (let i = LOBS.length - 1; i >= 0; i--) { const q = LOBS[i]; if ((q.t += dt) < q.T) continue; LOBS.splice(i, 1); SPLATS.push({ s: q.s1, x: q.x1, t: 7 }); if (SPLATS.length > 14) SPLATS.shift(); let hit = false; for (const b of G.sleds) if (b.h < 3 && Math.abs(gapTo(b.s, q.s1)) < 4.4 && Math.abs(dxw(q.s1, b.x - q.x1)) < 2.7 && chill(b, 18, null, 'splat')) { b.v *= .84; b.trapT = .5; hit = b; } ev('splat', { s: q.s1, x: q.x1, b: hit || null }); }
  for (let i = SPLATS.length - 1; i >= 0; i--) if ((SPLATS[i].t -= dt) <= 0) SPLATS.splice(i, 1); for (let i = PILES.length - 1; i >= 0; i--) if ((PILES[i].t -= dt) <= 0) PILES.splice(i, 1);
}

// ---------- cold ----------
export function chill(b, dmg, by, kind) { // takes warmth away; at zero the sled is an ice cube for a moment
  if (b.prot > 0 || b.ice > 0 || b.fin) return false; if (b.shield > 0) { ev('blocked', { b, kind }); return false; }
  if (by && by !== b) { b.lastHit = by; dmg *= by.me ? 1 : b.me ? G.diff.dmg : .5; } else if (!b.me) dmg *= .6; else dmg *= .45 + G.diff.dmg * .6;
  b.frost -= dmg; b.calm = 0; if (kind === 'ball') b.v = Math.max(46, b.v - dmg * .2); ev('chill', { b, by, dmg, kind }); if (b.frost <= 0) { b.frost = 0; b.ice = 1.5; b.kick = 0; b.drift = b.dch = b.dlv = 0; b.spin = 0; if (by && by !== b) { by.kos++; warm(by, 18); } ev('frozen', { b, by: by && by !== b ? by : null }); } return true;
}
const warm = (b, n) => { b.frost = Math.min(b.max, b.frost + n); };
const twirl = (b, t) => { if (b.shield > 0 || b.prot > 0) return false; b.spin = t; b.spinT = t; b.spinD = R.f() < .5 ? -1 : 1; b.kick = 0; b.drift = b.dch = b.dlv = 0; return true; };
export function popMine(c, by) {
  if (c.off > 0) return; c.off = 13; ev('mine', { c, by }); for (const o of G.sleds) { if (o === by && by.lastMine === c) continue; const g = gapTo(o.s, c.s), dx = o.x - c.x; if (o.h < 4 && g * g + dx * dx < 42 && chill(o, 26, by && by !== o ? by : null, 'mine')) { o.vx += Math.sign(dx || 1) * 11; o.v *= .82; } }
}

// ---------- snowballs ----------
export function target(b, far = GUN.range) {
  const s = b.s; let best = null, bs = 1; const tryT = (o, d, x, h, w) => { if (d < 3 || d > far) return; const c = Math.abs(dxw(s, x - b.x)) / (2 + d * (b.me ? .09 : .05)) * w; if (c < bs) { bs = c; best = { o, d, x, h }; } };
  for (const o of G.sleds) if (o !== b && !(o.ice > 0) && !o.fin) tryT(o, o.d - b.d, o.x, o.h + .9, 1);
  if (b.me || b.ai && b.ai.mines) { for (const c of MINES) if (!(c.off > 0)) tryT(c, mod(c.s - s), c.x, c.h, 1.4); if (b.me) for (const c of MEN) if (!(c.off > 0)) tryT(c, mod(c.s - s), c.x, c.h, .5); }
  return best;
}
export function toss(b, off = 0, big = false) {
  const g = GUN, t = target(b, big ? 170 : g.range), sp = g.spread / 100 * (t ? t.d : 90) * (1 + (b.me ? 0 : 2.4 * (1 - G.diff.aim))), v = big ? 150 : g.v, time = Math.max(.04, (t ? t.d : 90) / (t && !t.o.def ? v + b.v : v)); let ax = 0, ah = 1.4;
  if (t) { const lead = t.o.def ? t.o.vx * (b.me ? .9 : .5) : 0; ax = dxw(b.s, t.x - b.x) / time + lead; ah = (t.h - b.h - 1.2) / time; if (t.o.def) ah += clamp(t.o.vh, -20, 20) * .8; }
  SHOTS.push({ b, d: b.d + 1.6, x: b.x, h: b.h + 1.3, v: b.v + v, vx: ax + off * 9 + rnd(-sp, sp) / time, vh: ah + rnd(-sp, sp) * .3 / time, dmg: big ? 24 : g.dmg, big, aim: big && t && t.o.def ? t.o : null, life: big ? 1.4 : g.range / v * 1.1, old: b.d + 1.6 });
  b.toss = 1; b.shots = (b.shots || 0) + 1; ev('toss', { b, big });
}
export function stepGun(b, dt) {
  b.toss = Math.max(0, b.toss - dt * 5); b.gunT -= dt; if (b.tripT > 0) { const n = Math.ceil(b.tripT / .13); b.tripT -= dt; if (Math.ceil(b.tripT / .13) < n) toss(b, (n - 2) * .8, true); }
  if (b.in.fire && !(b.ice > 0) && !b.fin && b.snow >= 1) { if (b.gunT <= 0) { toss(b); b.snow -= 1; b.gunT = GUN.gap; b.refT = .5; if (b.snow < 1) ev('empty', { b }); } } else if ((b.refT -= dt) <= 0) b.snow = Math.min(GUN.mag, b.snow + 2.3 * dt);
}
const crossed = (q, s) => mod(s - mod(q.old)) < q.d - q.old + .5;
export function stepShots(dt) {
  for (let i = SHOTS.length - 1; i >= 0; i--) {
    const q = SHOTS[i]; q.life -= dt; q.old = q.d; q.d += q.v * dt; const s = mod(q.d); if (q.aim && !(q.aim.ice > 0)) { const k = q.aim.d - q.d; if (k > 1) q.vx = damp(q.vx, dxw(s, q.aim.x - q.x) / Math.max(.05, k / Math.max(20, q.v - q.aim.v)), 9, dt); } q.x += q.vx * dt; q.h = Math.max(.3, q.h + q.vh * dt); let dead = q.life <= 0;
    if (!dead) for (const o of G.sleds) { if (o === q.b || o.ice > 0 || o.fin || o.d + 1.9 < q.old || o.d - 1.9 > q.d) continue; if (Math.abs(dxw(s, o.x - q.x)) > (q.big ? 2 : 1.6) || Math.abs(o.h + .9 - q.h) > 2) continue; if (chill(o, q.dmg, q.b, 'ball')) q.b.hits++; ev('puff', { d: o.d - .8, x: q.x, h: q.h, b: o, by: q.b, big: q.big }); if (o.ai) o.ai.dodge = .7; dead = true; break; }
    if (!dead) for (const c of MINES) if (!(c.off > 0) && crossed(q, c.s) && Math.abs(q.x - c.x) < 1.9 && q.h < 4) { q.b.lastMine = c; popMine(c, q.b); q.b.lastMine = null; dead = true; break; }
    if (!dead) for (const c of MEN) if (!(c.off > 0) && crossed(q, c.s) && Math.abs(q.x - c.x) < 2.6 && q.h < 6) { c.off = 9; ev('headoff', { c, b: q.b }); dead = true; break; }
    if (dead) SHOTS.splice(i, 1);
  }
}

// ---------- gifts ----------
const LUCK = [[.8, .3, 2.6, 4, 0], [2.4, 1.6, 2, 2, .5], [2.4, 2.2, 1.3, 1, 1.1], [2, 3, 1, .6, 1.8], [1.6, 3.6, .8, .2, 2.6], [1.2, 4, .8, 0, 3.6]]; // by place: triple, candy, cocoa, pile, wave
export function draw(rank) { const w = LUCK[clamp(rank - 1, 0, 5)]; let q = R.f() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < 5; i++) if ((q -= w[i]) < 0) return ITEMS[i]; return 'triple'; }
export function useGift(b) {
  const k = b.gift; if (!k || b.roll > 0 || b.ice > 0 || b.fin) return false; b.gift = '';
  if (k === 'triple') { b.tripT = .39; toss(b, -.8, true); b.tripT = .26; } else if (k === 'candy') { b.kick = Math.max(b.kick, 38); b.candy = 1.5; b.heat = 0; b.hot = 0; b.v += 8; } else if (k === 'cocoa') { b.shield = 6; warm(b, 30); b.slow = 0; } else if (k === 'pile') { PILES.push({ s: mod(b.d - 5), d: b.d - 5, x: b.x, t: 26, by: b, arm: .5 }); if (PILES.length > 10) PILES.shift(); } else WAVES.push({ d: b.d + 5, x: b.x, v: Math.max(165, b.v + 62), by: b, t: 2.7, old: b.d + 5 });
  ev('use', { b, k }); return true;
}
function stepWaves(dt) { for (let i = WAVES.length - 1; i >= 0; i--) { const w = WAVES[i]; w.old = w.d; w.d += w.v * dt; for (const o of G.sleds) if (o !== w.by && !o.fin && o.d >= w.old - .5 && o.d < w.d && o.h < 4 && chill(o, 22, w.by, 'wave')) { o.slow = 1.5; o.v *= .8; ev('swept', { b: o, by: w.by }); } if ((w.t -= dt) <= 0) WAVES.splice(i, 1); } }

// ---------- one sled ----------
export const GLIDE = 50, D1 = .62, D2 = 1.5;
function drive(b, dt) {
  const c = b.in, d = b.def, s0 = b.s; b.prot = Math.max(0, b.prot - dt); b.shield = Math.max(0, b.shield - dt); b.slow = Math.max(0, b.slow - dt); b.spin = Math.max(0, b.spin - dt); b.bumpT -= dt; b.railT -= dt; b.trapT -= dt; b.calm += dt; b.wind = 0; b.bliz = 0; if (b.calm > 3.6 && !(b.ice > 0)) warm(b, 6 * dt);
  const slick = ice(b.s), was = b.boost;
  if (b.ice > 0) { b.ice -= dt; b.boost = false; b.steer = damp(b.steer, 0, 6, dt); b.v = damp(b.v, 40, 1.5, dt); b.vx = damp(b.vx, 0, 1.6, dt); if (b.ice <= 0) { b.ice = 0; b.frost = b.max * .62; b.prot = 2.2; b.heat = 0; b.hot = 0; b.v = Math.max(b.v, 56); ev('thaw', { b }); } }
  else {
    const st = b.spin > 0 ? 0 : clamp(c.steer, -1, 1); b.steer = damp(b.steer, st, st ? (Math.sign(st) !== Math.sign(b.steer) ? 16 : 7.5) : 14, dt); const cu = curl(b.s), k = kh(b.s), bank = 1 - Math.min(1, Math.abs(upY(b.s)));
    // drift: hold it through a bend, sparks go blue, then orange, and letting go fires the turbo
    const want = b.air || b.spin > 0 || b.v < 45 ? 0 : c.drL ? -1 : c.drR ? 1 : 0; if (want && !b.drift) { b.drift = want; b.dch = 0; b.dlv = 0; ev('drift', { b }); }
    if (b.drift) { if (want === b.drift || (b.air && (c.drL || c.drR))) { if (!b.air) b.dch += dt * (Math.abs(k) > .0016 || slick > .5 ? 1 : .5) * (.55 + .45 * Math.max(0, b.steer * b.drift)); const lv = b.dch > D2 ? 2 : b.dch > D1 ? 1 : 0; if (lv > b.dlv) { b.dlv = lv; ev('charge', { b, lv }); } } else { if (b.dlv && !(b.spin > 0)) { b.kick = Math.max(b.kick, b.dlv > 1 ? 27 : 17); b.v += b.dlv > 1 ? 5 : 3; b.turbos = (b.turbos || 0) + 1; ev('turbo', { b, lv: b.dlv }); } b.drift = 0; b.dch = 0; b.dlv = 0; } }
    // speed
    const gas = c.gas || c.boost; let vt = gas ? b.top : G.finN >= G.sleds.length - 1 && !b.fin ? 92 : GLIDE; b.boost = c.boost && !(b.hot > 0) && !c.brake && !(b.spin > 0); if (b.boost) { vt += 27; b.heat += .36 * dt; if (b.heat >= 1) { b.heat = 1; b.hot = 2; ev('hot', { b }); } } else b.heat = Math.max(0, b.heat - (b.hot > 0 ? .32 : .13) * dt);
    if (b.hot > 0) { b.hot -= dt; vt = Math.min(vt, 82); } if (b.slip > .4) vt += 5 * b.slip; if (b.drift) vt -= slick > .5 ? 1 : 5; if (c.brake) vt = lerp(vt, 34, c.brake); if (b.slow > 0) vt -= 30; if (b.spin > 0) vt = Math.min(vt, 66);
    if (b.candy > 0) { b.candy -= dt; b.kick = Math.max(b.kick, 34); } b.kick = Math.max(0, b.kick - (b.kick > 18 ? 21 : 13) * dt); vt += b.kick;
    const dv = vt - b.v; if (dv > 0) b.v += Math.min(dv, (b.v < 58 ? 44 : d.acc * (b.boost || b.kick > 4 ? 1.7 : gas ? 1 : .5) * clamp(dv / 8, .25, 1)) * dt); else b.v += Math.max(dv, -(c.brake ? 56 : b.hot > 0 ? 28 : gas ? 15 : 11) * dt); b.v = clamp(b.v, 0, MAXV);
    // sideways: steering, drifting, the pull of the bend, of gravity in the tube, gusts and twisters. On the lake a sled that does not drift just slides on.
    const roll = b.air ? .55 : 1; let tx = b.steer * d.turn * roll * clamp(b.v / 52, .15, 1.12) * (c.brake ? .8 : 1); if (b.drift) tx = tx * .72 + b.drift * d.turn * .5;
    if (!b.air) { tx -= k * b.v * b.v * .085 * (1 - bank * .8) * (cu > .02 ? .4 : 1) * (1 + slick * (b.drift ? .15 : 1.1)); if (cu > .02) tx -= Math.sin(b.x * cu) * 4.5; }
    for (const w of WINDS) if (b.s > w.a && b.s < w.b) { b.bliz = 1; b.wind = w.dir * w.on; tx += b.wind * 13; } for (const q of TWIST) { const g = gapTo(b.s, q.s), dx = q.x - b.x; if (Math.abs(g) < 24 && Math.abs(dx) < 9 && b.h < 6) tx += Math.sign(dx) * 7; }
    b.vx = damp(b.vx, tx, d.grip * (b.air ? .5 : 1) * lerp(1, b.drift ? .55 : .2, slick), dt);
  }
  b.d += b.v * dt; b.s = mod(b.d); b.x += b.vx * dt;
  // rails, or wrapping round the tube
  if (isTube(b.s)) { if (b.x > CIRC / 2) { b.x -= CIRC; b.wrapped = (b.wrapped || 0) - CIRC; } else if (b.x < -CIRC / 2) { b.x += CIRC; b.wrapped = (b.wrapped || 0) + CIRC; } }
  else { const w = halfW(b.s) - 1.25; if (Math.abs(b.x) > w) { const sg = Math.sign(b.x), hit = b.vx * sg; b.x = sg * w; if (curl(b.s) < .02 && hit > 4 && !b.air) { b.vx = -sg * Math.min(8, hit * .42); if (b.railT <= 0) { b.railT = .35; b.v *= 1 - clamp(hit / 380, 0, .06); ev('rail', { b, sg, hit }); } } else if (hit > 0) b.vx *= .3; } }
  // up and down: the sled hugs the road everywhere except over the gap
  { const g = inGap(b.s); if (!b.air) { b.h = 0; b.vh = 0; if (g) { b.air = true; b.airT = 0; b.vh = 1; ev('jump', { b }); } }
    else { b.airT += dt; b.vh += (-46 - b.v * b.v * kv(b.s) - (g ? 0 : clamp(b.h * 3, 0, 26))) * dt; b.h += b.vh * dt; if (g && b.h < .4) { b.h = .4; b.vh = Math.max(b.vh, 2); } if (b.h <= 0) { const hard = -b.vh; b.h = 0; b.vh = 0; b.air = false; ev('land', { b, hard, t: b.airT }); } } }
  if (b.fin) return;
  if (b.s > RAMPPAD.a && b.s < RAMPPAD.b) { if (b.v < RAMPPAD.v) b.v = Math.min(RAMPPAD.v, b.v + 130 * dt); if (!b.onRamp) { b.onRamp = true; b.kick = Math.max(b.kick, 12); ev('pad', { b, ramp: true }); } } else b.onRamp = false;
  const s1 = b.s, moved = mod(s1 - s0) + 1e-6, past = s => { let g = s - s0; if (g < 0) g += L; return g > 0 && g <= moved; }, low = b.h < 2.4;
  if (b.air === false) for (const p of PADS) { const g = mod(s1 - p.s + 1); if (g < p.l && Math.abs(dxw(s1, b.x - p.x)) < p.w + .8 && b.padS !== p) { b.padS = p; b.padT = .5; if (!(b.ice > 0)) { b.kick = Math.max(b.kick, 18); b.v += 4; } b.heat = Math.max(0, b.heat - .25); ev('pad', { b, p }); } } if (b.padT > 0 && (b.padT -= dt) <= 0) b.padS = null;
  // gifts
  if (b.roll > 0 && (b.roll -= dt) <= 0) { b.roll = 0; b.gift = b.next; ev('got', { b, k: b.gift }); }
  for (const q of BOXES) if (!(q.off > 0) && past(q.s) && Math.abs(dxw(s1, b.x - q.x)) < 2.1 && b.h < 3.5) { q.off = 3.2; const take = !b.gift && !(b.roll > 0); if (take) { b.roll = 1.05; b.next = draw(b.rank); } ev('box', { b, q, take }); }
  if (c.use) { c.use = false; useGift(b); }
  if (b.ice > 0) return;
  for (const p of PILES) { if (p.by === b && p.t > 24.8) continue; if (past(p.s) && Math.abs(dxw(s1, b.x - p.x)) < 2.4 && low && b.prot <= 0) { p.t = 0; if (chill(b, 14, p.by, 'pile')) { twirl(b, .8); b.v *= .62; ev('dumped', { b, p }); } } }
  for (const p of SPLATS) if (past(p.s) && Math.abs(dxw(s1, b.x - p.x)) < 2.2 && low && b.trapT <= 0 && !(b.shield > 0)) { b.trapT = .5; b.v *= .93; ev('slush', { b, p }); }
  for (const m of HAZ) {
    if (m.k === 'wind' || m.k === 'snowman' || !past(m.s)) continue;
    if (m.k === 'hammer') { if (Math.abs(b.x - m.x) < 3.2 && Math.abs(b.h + 1 - m.y) < 3.2 && chill(b, 30, null, 'hammer')) { b.v *= .7; b.vx = (Math.cos(G.time * 1.7 + m.f) > 0 ? 1 : -1) * 22; twirl(b, .7); ev('bonk', { b, c: m }); } }
    else if (m.k === 'ball') { if (m.on && Math.abs(b.x - m.x) < m.r + .8 && b.h < 5 && chill(b, 32, null, 'giant')) { b.v *= .55; b.vx = m.dir * 20; twirl(b, .9); ev('flat', { b, c: m }); } }
    else if (m.k === 'twister') { if (Math.abs(b.x - m.x) < 3.4 && b.h < 6 && chill(b, 20, null, 'twister')) { twirl(b, 1.1); b.v *= .8; b.vx += (R.f() < .5 ? -1 : 1) * 12; ev('whirl', { b, c: m }); } }
    else if (m.k === 'mine') { if (!(m.off > 0) && Math.abs(b.x - m.x) < 2 && b.h < 2.6) popMine(m, b); }
  }
}
function bumps() {
  const B = G.sleds; for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const a = B[i], b = B[j], dd = b.d - a.d; if (Math.abs(dd) > 3.2) continue; const dx = dxw(a.s, b.x - a.x), lim = 2.2; if (Math.abs(dx) > lim || Math.abs(a.h - b.h) > 1.8) continue;
    const sg = dx > 0 ? 1 : dx < 0 ? -1 : (i % 2 ? 1 : -1), pen = lim - Math.abs(dx), ma = b.def.mass / (a.def.mass + b.def.mass); a.x -= sg * pen * ma; b.x += sg * pen * (1 - ma); const rel = (a.vx - b.vx) * sg; if (rel > 0) { a.vx -= sg * rel * ma * 1.35; b.vx += sg * rel * (1 - ma) * 1.35; }
    if (Math.abs(dx) < 1.2 && Math.abs(dd) > 1.7) { const r = dd > 0 ? a : b, f = dd > 0 ? b : a; if (r.v > f.v) { const q = (r.v - f.v) * .3; r.v -= q; f.v += q * .6; } } if (rel > 3 && a.bumpT <= 0 && b.bumpT <= 0) { a.bumpT = b.bumpT = .3; ev('bump', { a, b, rel }); }
    for (const o of [a, b]) if (!isTube(o.s)) { const w = halfW(o.s) - 1.25; o.x = clamp(o.x, -w, w); }
  }
}
function slip(b, dt) { let q = 0; for (const o of G.sleds) if (o !== b) { const g = o.d - b.d; if (g > 4 && g < 40 && Math.abs(dxw(b.s, o.x - b.x)) < 2.6) q = 1; } b.slip = damp(b.slip, q, q ? 3 : 5, dt); }
export function rank() {
  const o = G.sleds.slice().sort((a, b) => (a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.d - a.d)), P = G.player, was = P.rank; o.forEach((b, i) => { b.rank = i + 1; }); G.order = o;
  if (G.phase === 'play' && was !== P.rank && !P.fin) { if (P.rank < was) { G.st.over += was - P.rank; ev('pass', { r: P.rank }); } else ev('lost', { r: P.rank }); } if (o[0] !== G.lead) { if (G.lead && G.phase === 'play') G.st.leadCh++; G.lead = o[0]; }
}
// The next hazard in front of a sled and which way to go: { c, g metres, dir -1 | 0 | 1 }
const CUE = {};
export function cue(b, far = 220) {
  let c = null, bg = far; for (const m of HAZ) { const g = mod(m.s - b.s); if (g < bg && !(m.off > g / Math.max(50, b.v))) { bg = g; c = m; } } if (!c) return null; CUE.c = c; CUE.g = bg; CUE.dir = 0; if (c.k === 'wind') { CUE.dir = -c.dir; return CUE; } if (c.k === 'snowman') { CUE.dir = 0; return CUE; }
  const q = block(c, bg / Math.max(50, b.v)); if (!q) return CUE; const w = halfW(c.s) - 1.6; if (b.x > q[0] && b.x < q[1]) { const l = q[0] + w, r = w - q[1]; CUE.dir = l < .5 ? 1 : r < .5 ? -1 : (b.x - q[0] < q[1] - b.x ? -1 : 1); } return CUE;
}
export const ROCKET = .75; // seconds before GO in which pressing the gas makes a rocket start
export function go() { for (const b of G.sleds) { const early = b.me && !G.auto ? G.t - b.gasT : R.f() < b.ai?.skill * .55 ? .3 : 9; if (early >= 0 && early <= ROCKET) { b.v = 34; b.kick = 34; b.delay = 0; b.rocket = true; ev('rocket', { b }); } } }
let tick = 0; export const ctrl = { read: null }; // main.js puts the player's controls here
export function step(dt) {
  const run = G.phase === 'play' || G.phase === 'done'; if (run) G.time += dt; moveHaz(run ? dt : 0);
  for (const b of G.sleds) {
    if (b.me && !b.fin && !G.auto) { if (ctrl.read) ctrl.read(b); } else think(b, dt); if (!run || G.time < b.delay) continue;
    slip(b, dt); drive(b, dt); stepGun(b, dt);
    const lap = Math.floor(b.d / L); if (lap > b.lap) { const tc = G.time - (b.d - lap * L) / Math.max(1, b.v); if (b.lap >= 0 && !b.fin) b.laps.push(tc - b.lapT); b.lapT = tc; b.lap = lap; if (lap >= G.laps && !b.fin) { b.fin = tc; b.finN = ++G.finN; ev('finish', { b }); } else if (lap > 0) ev('lap', { b, lap }); }
  }
  if (run) { G.tokT -= dt; bumps(); stepShots(dt); stepLobs(dt); stepWaves(dt); if (!(++tick & 3)) rank(); const P = G.player; if (!P.fin) { G.st.t += dt; if (G.sleds.some(b => b !== P && Math.abs(b.d - P.d) < 60)) G.st.near += dt; } }
}
export const bestLap = b => (b.laps.length ? Math.min(...b.laps) : 0);
