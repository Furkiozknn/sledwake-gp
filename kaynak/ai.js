import { G, clamp, lerp, damp, smooth, rnd, R } from './core.js';
import { L, mod, halfW, curl, kh, ice, gapTo } from './track.js';
import { PADS, ROWS, BOXES, HAZ, PILES, SPLATS, LOBS, CIRC, isTube, dxw, wrapX, block, target, D1, D2 } from './game.js';

// Five tempers, by rider. line: favourite way through a bend; hi/lo: heat at which it stops and starts boosting;
// range, on, off: how far and in what rhythm it throws; mines: shoots mines; ram: leans on a neighbour; slide: how gladly it drifts.
export const TEMPER = [
  { line: 'pads', hi: .72, lo: .3, range: 100, on: [.4, .8], off: [.7, 1.5], mines: true, ram: .2, slide: .8 },     // COMET, when nobody steers
  { line: 'steady', hi: .6, lo: .25, range: 90, on: [.3, .6], off: [.9, 2], mines: true, ram: .5, slide: .5 },       // BOBBIN
  { line: 'weave', hi: .82, lo: .16, range: 105, on: [.25, .5], off: [.4, 1], mines: false, ram: 0, slide: .95 },     // FLURRY
  { line: 'wide', hi: .7, lo: .2, range: 80, on: [.6, 1.2], off: [1.2, 2.2], mines: true, ram: .8, slide: .4 },       // TUNDRA
  { line: 'roof', hi: .92, lo: .08, range: 110, on: [.4, .8], off: [.9, 1.8], mines: false, ram: .1, slide: .7 },     // NARWHAL
  { line: 'inside', hi: .84, lo: .12, range: 95, on: [.5, 1], off: [.7, 1.4], mines: true, ram: .3, slide: .85 },     // HUSKY
];
// One pilot. It fills b.in just like a player would; the only extra it gets is b.top, its cruising speed.
export const pilot = (who, o = {}) => ({ ...TEMPER[who], lane: 0, x: 0, t: 0, commit: 0, side: 0, slow: 0, skill: .6, wob: 1, boostOn: false, est: 104, fireT: 0, rest: 0, dodge: 0, dr: 0, drT: 0, gT: 0, ...o });
export function think(b, dt) {
  const A = b.ai || (b.ai = pilot(b.who)), c = b.in, P = G.player, err = G.diff ? G.diff.err : 1; c.brake = 0; c.drL = c.drR = c.fire = c.use = false; c.gas = A.gas !== false;
  if (G.phase === 'count') { c.boost = false; c.steer = 0; return; } if (b.ice > 0) { c.boost = false; A.commit = 0; return; }
  A.commit -= dt; A.dodge -= dt; A.slow -= dt; A.drT -= dt; const rem = G.laps * L - b.d, s = b.s, v = Math.max(36, b.v), slick = ice(s) > .5;
  // pace: chase the player's recent speed and gap, less and less towards the line
  if (!b.me) { A.est = damp(A.est, P.v, .45, dt); const gap = P.d - b.d, near = smooth(50, 600, G.laps * L - P.d), q = clamp(gap / 70, -1, 1), D = G.diff; b.top = damp(b.top, b.base + D.pace + (q > 0 ? q * D.up * near : q * D.wait * Math.max(near, D.soft)) + (clamp(A.est - 108, -6, 12) * .4 + clamp((gap - 40 - b.i * 14) / 130) * 11) * D.chase * near, 1.2, dt); }
  if ((A.t -= dt) <= 0) {
    A.t = .07 + rnd(.05); if (A.slow < -3 && R.f() < .012 * err * (1.3 - A.skill)) { A.slow = rnd(.5, 1.1); A.ofs = rnd(-5, 5); }
    const w = halfW(s + v * .3) - 1.8, tube = isTube(s), k = kh(s + v * .45), bend = Math.abs(k) > .0016 && curl(s) < .01; let x = A.lane + Math.sin(G.time * .55 + A.wob) * 1.1;
    if (A.line === 'weave') x = Math.sin(G.time * .9 + A.wob) * w * .6; if (A.line === 'inside' && bend) x = Math.sign(k) * w * .7; else if (A.line === 'wide' && bend) x = -Math.sign(k) * w * .5; else if (A.line === 'roof' && curl(s + 34) > .05 && curl(s + 120) > .05) x = CIRC / 2 * (dxw(s, b.x) < 0 ? -1 : 1) * .97; else if (slick && Math.abs(k) > .001) x = Math.sign(k) * w * .3;
    let pd = 1e9; if (A.line === 'pads' || b.heat > .55 || A.skill > .7) for (const p of PADS) { const g = mod(p.s - s); if (g < 150 && g < pd && g > 4 && Math.abs(dxw(p.s, p.x - b.x)) < 4 + g * .12) { pd = g; x = p.x; } }
    // a gift row ahead and empty hands: the nearest box that is still there
    if (!b.gift && !(b.roll > 0)) for (const r of ROWS) { const g = mod(r.s - s); if (g > 130 || g < 3) continue; let bd = 1e9; for (const q of BOXES) if (q.row === r.i && q.off < g / v) { const e = Math.abs(dxw(r.s, q.x - b.x)) + (tube ? 0 : Math.abs(q.x - x) * .15); if (e < bd) { bd = e; pd = g; A.bx = q.x; } } if (bd < 5 + g * .12) x = A.bx; }
    // slipstream, then commit to the freer side for about 0.74 s
    let ah = null, ag = 58; for (const o of G.sleds) { if (o === b) continue; const g = o.d - b.d; if (g > 1 && g < ag && Math.abs(dxw(s, o.x - b.x)) < 2.9) { ag = g; ah = o; } }
    if (A.commit > 0) x = A.side; else if (ah) {
      if (ag < 11 + Math.max(0, b.v - ah.v) * .5) { let best = -1e9; for (const sd of [-1, 1]) { let cx = ah.x + sd * 4.6; if (!tube && Math.abs(cx) > w) continue; let room = tube ? 6 : w - Math.abs(cx); for (const o of G.sleds) if (o !== b && o !== ah) { const g = o.d - b.d; if (g > -7 && g < 30 && Math.abs(dxw(s, o.x - cx)) < 2.6) room -= 7; } room -= Math.abs(cx - x) * .3; if (room > best) { best = room; A.side = cx; } } if (best > -20) { A.commit = .74; x = A.side; } }
      else if (A.commit < -.4 && ag > 13) x = lerp(x, ah.x, .7);
    }
    if (A.ram && A.commit < 0) for (const o of G.sleds) if (o !== b && Math.abs(o.d - b.d) < 5 && Math.abs(dxw(s, o.x - b.x)) < 6 && R.f() < A.ram * .12) { A.side = o.x; A.commit = .4; }
    if (A.dodge > 0 && b.lastHit) x = b.x + (dxw(s, b.x - b.lastHit.x) >= 0 ? 4 : -4); if (A.slow > 0) x += A.ofs || 0;
    // snow piles, splats and snowballs that are about to land
    if (A.skill > .35) { const away = (qs, qx, r) => { const g = gapTo(s, qs); if (g > 4 && g < 75 && Math.abs(dxw(s, x - qx)) < r) x = qx + (dxw(s, b.x - qx) >= 0 ? r + .4 : -r - .4); }; for (const p of PILES) away(p.s, p.x, 3); for (const p of SPLATS) if (A.skill > .6) away(p.s, p.x, 2.6); for (const p of LOBS) if (A.skill > .5) away(p.s1, p.x1, 3.2); if (!tube && Math.abs(x) > w) x = clamp(2 * b.x - x, -w, w); }
    // hazards, nearest last so that it has the final word
    const miss = A.slow > 0 ? 2 : 0; for (let i = 1; i >= 0; i--) { const m = next(s, i); if (!m) continue; const g = mod(m.s - s); if (g > 170 || g < 1 || m.k === 'wind' || m.k === 'snowman') continue; const q = block(m, g / v); if (!q) continue; const lo = q[0] + miss, hi = q[1] - miss; if (x > lo && x < hi || (b.x - lo) * (x - lo) < 0 && g < 50) { const l = lo + w, r = w - hi; x = l < .4 ? hi + .3 : r < .4 ? lo - .3 : Math.abs(b.x - lo) - (l > r ? 1 : 0) < Math.abs(b.x - hi) - (r > l ? 1 : 0) ? lo - .3 : hi + .3; } }
    A.x = tube ? x : clamp(x, -w, w); A.gt = target(b);
    // drift through bends: long enough for the blue sparks, for the orange ones when skilled
    if (!A.dr) { const kk = kh(s + v * .12); if (A.drT < 0 && !b.air && b.v > 60 && curl(s) < .01 && (Math.abs(kk) > .0022 && Math.abs(kh(s + v * .7)) > .0018 || slick && Math.abs(kk) > .0012) && R.f() < A.slide * .3) { A.dr = Math.sign(kk); A.hold = A.skill > .55 ? D2 + .2 : D1 + .25; } } else if (b.dch > A.hold || b.drift && Math.abs(kh(s + v * .1)) < .0009 && b.dlv || Math.sign(kh(s + v * .15)) === -A.dr && Math.abs(kh(s + v * .15)) > .001) { A.dr = 0; A.drT = .5 + rnd(.8); }
  }
  if (A.dr) { if (A.dr < 0) c.drL = true; else c.drR = true; }
  const dx = dxw(s, A.x - b.x), sl = ice(s), comp = kh(s) * b.v * b.v * .085 * .5 * (1 + sl) - b.wind * 11 - A.dr * b.def.turn * (b.drift ? .5 : 0), gain = lerp(2, 3.2, A.skill); c.steer = clamp((clamp(dx * gain, -28, 28) - sl * b.vx * .7 + comp) / b.def.turn, -1, 1);
  if (A.dr && Math.abs(dx) > 7 && Math.sign(dx) !== A.dr) { A.dr = 0; A.drT = .6; }
  // heat: every temper has its own window, and everything goes in the last 320 m
  const gapP = P.d - b.d; if (A.boostOn) { if (b.heat > A.hi) A.boostOn = false; } else if (b.heat < (gapP > 36 && !b.me ? .42 : A.lo) && !b.air) A.boostOn = true;
  c.boost = b.hot > 0 || (b.me && b.fin) ? false : rem < 320 ? b.heat < .97 : A.boostOn && !(A.slow > 0) && !(slick && !b.drift) && (b.me ? A.boost !== false : gapP > -60 || G.time < 6);
  // snowballs: a burst, then a rest, both in its own rhythm
  const t = A.gt, ok = t && t.d < A.range && (!t.o.def || !(t.o.prot > 0) && !(t.o.shield > 0)) && A.fire !== false && (b.me || t.o !== P || G.tok === b || G.tokT <= 0); if (A.fireT > 0) { A.fireT -= dt; if (ok) c.fire = true; if (A.fireT <= 0) { A.rest = rnd(...A.off) * (b.me ? 1 : 1.7); if (G.tok === b) { G.tok = null; G.tokT = rnd(1.6, 3) + 1.5 * err; } } } else if (A.rest > 0) A.rest -= dt; else if (ok) { A.fireT = rnd(...A.on); if (t.o === P && !b.me) { G.tok = b; G.tokT = 9; } } // only one rival at a time picks on the player
  // gifts: wait for the right moment, but not for ever
  if (b.gift && !(b.roll > 0)) { A.gT += dt; const g = b.gift, late = A.gT > 6 + A.skill * 4; let use = late; if (A.gT > .5 + err * .4) { if (g === 'triple') use = use || !!(t && t.o.def && t.d < 110); else if (g === 'candy') use = use || !slick && Math.abs(kh(s + v * .5)) < .003 && !b.air; else if (g === 'cocoa') use = use || b.frost < b.max * .55 || A.dodge > 0; else if (g === 'pile') use = use || G.sleds.some(o => o !== b && b.d - o.d > 6 && b.d - o.d < 50 && Math.abs(dxw(s, o.x - b.x)) < 4); else use = use || b.rank > 1 && G.sleds.some(o => o.d - b.d > 8 && o.d - b.d < 240); } if (use && !b.air) { c.use = true; A.gT = 0; } } else A.gT = 0;
}
// i-th hazard ahead of s
function next(s, i) { let a = 0, b = HAZ.length; while (a < b) { const m = (a + b) >> 1; if (HAZ[m].s > s) b = m; else a = m + 1; } return HAZ[(a + i) % HAZ.length]; }
