import * as THREE from 'three';
import { V, clamp, lerp, smooth, TAU } from './core.js';

// The circuit is one centre line with a full frame (tangent T, right R, up U) every DS metres.
// Everything in the race lives in road space: s along the line, x along the surface, h above it.
// `curl` rolls the cross-section into a tube, so x becomes an angle inside the ice tunnel.
export const DS = 2, L = 4200, N = L / DS;
const f32 = n => new Float32Array(N * n);
export const P = f32(3), T = f32(3), Rv = f32(3), Uv = f32(3), HW = f32(1), CURL = f32(1), KH = f32(1), KV = f32(1), GAP = new Uint8Array(N), BANK = f32(1), ICE = f32(1);

// a: turning in degrees, positive to the right. b: banking. y: height at the end of the piece. w: half width. Pieces marked `fit` are stretched so that the lap closes at exactly L metres.
const SEG = [
  { n: 'start', L: 350, fit: 1 },
  { n: 'spire', L: 640, a: 168, b: 38, y: 118, w: 12.5 },
  { n: 'jump', L: 370, fit: 1, min: 340, jump: 1, y: 113 },
  { n: 'lakeA', L: 180, a: -34, y: 104, w: 18, ice: 1 },
  { n: 'lakeB', L: 290, a: 78, y: 104, w: 18, ice: 1 },
  { n: 'lakeC', L: 220, a: -50, y: 104, w: 18, ice: 1 },
  { n: 'gate', L: 120, fit: 1, y: 100 },
  { n: 'tunnel', L: 460, a: 84, y: 82, tube: 1 },
  { n: 'mid', L: 100, fit: 1 },
  { n: 'sweep', L: 340, a: 114, b: 32, y: 78, w: 12.5 },
  { n: 'loopIn', L: 190, fit: 1 },
  { n: 'loop', loop: 1, D: 29 },
  { n: 'snakeA', L: 200, a: -36, b: 16, y: 84 },
  { n: 'snakeB', L: 200, a: 36, b: 16, y: 86 },
  { n: 'last', L: 150, fit: 1 },
];
const Y0 = 86, RAMP = 84, GAPL = 78, LIP = 9.5, LAND = 84, W0 = 11.2, RT = 9, LR = 37;
export const TUBE_R = RT;
const trap = u => (u < .24 ? smooth(0, .24, u) : u > .76 ? smooth(1, .76, u) : 1), TRAP = .76; // eased curvature, area 0.76
export const FEAT = {}, GAPS = [];

function build(lens) {
  let h = 0, x = 0, z = 0, y = Y0; const out = [], step = .5, mark = {};
  SEG.forEach((g, gi) => {
    mark[g.n] = out.length; const y1 = g.y === undefined ? y : g.y;
    if (g.loop) { // vertical loop with eased curvature, moved sideways so that the exit clears the entry
      const S = LR * TAU / TRAP, n = Math.round(S / step), dl = S / n, fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h); let th = 0, F = 0, H = 0;
      for (let i = 0; i < n; i++) { const u = (i + .5) / n, k = TAU / (S * TRAP) * trap(u); th += k * dl / 2; F += Math.cos(th) * dl; H += Math.sin(th) * dl; th += k * dl / 2; const D = g.D * smooth(.12, .88, u); out.push({ x: x + fx * F + rx * D, y: y + H, z: z + fz * F + rz * D, ux: -Math.sin(th) * fx, uy: Math.cos(th), uz: -Math.sin(th) * fz, b: 0, w: 10, c: 0, g: 0, k: 0 }); }
      x += fx * F + rx * g.D; z += fz * F + rz * g.D; return;
    }
    const len = lens[gi], n = Math.max(2, Math.round(len / step)), dl = len / n, a = (g.a || 0) * Math.PI / 180, wide = q => (q && q.w) || W0, wa = wide(SEG[gi - 1]), wb = wide(SEG[gi + 1]);
    for (let i = 0; i < n; i++) {
      const u = (i + .5) / n, d = u * len; h += a * trap(u) / (n * TRAP); x += Math.sin(h) * dl; z -= Math.cos(h) * dl; let yy = lerp(y, y1, smooth(0, 1, u)), gap = 0;
      if (g.jump) { const a0 = 26, a1 = a0 + RAMP, a2 = a1 + GAPL, a3 = a2 + LAND, sl = LIP * 2 / RAMP; // parabola up, free arc over the gap, long landing slope
        if (d > a0 && d < a1) yy += LIP * ((d - a0) / RAMP) ** 2; else if (d >= a1 && d < a2) { const q = (d - a1) / GAPL, e = 4.6, m1 = -.1 * GAPL, m0 = sl * GAPL, q2 = q * q, q3 = q2 * q; yy += (2 * q3 - 3 * q2 + 1) * LIP + (q3 - 2 * q2 + q) * m0 + (-2 * q3 + 3 * q2) * e + (q3 - q2) * m1; gap = 1; } else if (d >= a2 && d < a3) { const q = (d - a2) / LAND, q2 = q * q, q3 = q2 * q; yy += (2 * q3 - 3 * q2 + 1) * 4.6 + (q3 - 2 * q2 + q) * -.1 * LAND; } }
      const bk = trap(clamp((u - .02) / .96)), me = wide(g), ice = g.ice ? 1 : 0; let c = 0, w = me; // the road widens inside the wide piece itself
      const en = Math.min(70, len * .4); if (d < en) w = lerp(Math.min(me, wa), me, smooth(0, en, d)); if (len - d < en) w = Math.min(w, lerp(Math.min(me, wb), me, smooth(0, en, len - d)));
      if (g.tube) { c = smooth(0, 1, clamp(d / 80)) * smooth(0, 1, clamp((len - d) / 90)); w = lerp(W0, Math.PI * RT, c); }
      out.push({ x, y: yy, z, ux: 0, uy: 1, uz: 0, b: -Math.sign(a) * (g.b || 0) * Math.PI / 180 * bk, w, c, g: gap, k: ice });
    }
    y = y1;
  });
  return { out, mark, x, z, h };
}
(function solve() {
  // every piece gives a little (a bend grows along its own chord), the straights the most; the lap has to end where it began and be L metres long
  const lens = SEG.map(g => g.L || 0), ends = Object.keys(build(lens).mark); let b;
  for (let k = 0; k < 40; k++) {
    b = build(lens); const pt = i => b.out[Math.min(i, b.out.length - 1)]; let l = .5; for (let i = 0; i + 1 < b.out.length; i++) { const p = b.out[i], q = b.out[i + 1]; l += Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); }
    const A = SEG.map((g, i) => { if (g.loop) return null; const p = pt(b.mark[ends[i]]), q = pt(i + 1 < SEG.length ? b.mark[ends[i + 1]] : 1e9), w = (g.fit ? 1 : .3) * lens[i] ** 2; return [(q.x - p.x) / lens[i], (q.z - p.z) / lens[i], 1, w]; });
    const S = [0, 1, 2].map(r => [0, 1, 2].map(c => A.reduce((q, d) => q + (d ? d[r] * d[c] * d[3] : 0), 0))), v = V(-b.x, -b.z, L - l).applyMatrix3(new THREE.Matrix3().set(...S[0], ...S[1], ...S[2]).invert()); let big = 0;
    A.forEach((d, i) => { if (!d) return; const e = clamp((d[0] * v.x + d[1] * v.y + d[2] * v.z) * d[3], -lens[i] * .3, lens[i] * .3); lens[i] = Math.max(SEG[i].min || 60, lens[i] + e); big = Math.max(big, Math.abs(e)); }); if (big < 1e-4) break;
  }
  b = build(lens); const o = b.out, n = o.length, cum = new Float64Array(n + 1); for (let i = 0; i < n; i++) { const p = o[i], q = o[(i + 1) % n]; cum[i + 1] = cum[i] + Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); }
  const tot = cum[n]; let j = 0; const A = V(), B = V(), u = V(), r = V(), t = V(); FEAT.lens = lens; FEAT.err = Math.hypot(b.x, b.z);
  for (let i = 0; i < N; i++) { const d = i / N * tot; while (cum[j + 1] < d) j++; const f = (d - cum[j]) / (cum[j + 1] - cum[j]), p = o[j], q = o[(j + 1) % n]; P[i * 3] = lerp(p.x, q.x, f); P[i * 3 + 1] = lerp(p.y, q.y, f); P[i * 3 + 2] = lerp(p.z, q.z, f); Uv[i * 3] = lerp(p.ux, q.ux, f); Uv[i * 3 + 1] = lerp(p.uy, q.uy, f); Uv[i * 3 + 2] = lerp(p.uz, q.uz, f); BANK[i] = lerp(p.b, q.b, f); HW[i] = lerp(p.w, q.w, f); CURL[i] = lerp(p.c, q.c, f) / RT; GAP[i] = p.g; ICE[i] = p.k; }
  { const c = ICE.slice(); for (let i = 0; i < N; i++) { let q = 0; for (let k = -8; k <= 8; k++) q += c[(i + k + N) % N]; ICE[i] = q / 17; } } // the ice starts within a few metres, not at a line
  for (let i = 0; i < N; i++) { const a = ((i + 1) % N) * 3, c = ((i - 1 + N) % N) * 3; t.set(P[a] - P[c], P[a + 1] - P[c + 1], P[a + 2] - P[c + 2]).normalize(); u.set(Uv[i * 3], Uv[i * 3 + 1], Uv[i * 3 + 2]); r.crossVectors(t, u).normalize(); u.crossVectors(r, t); const cb = Math.cos(BANK[i]), sb = Math.sin(BANK[i]); A.copy(r).multiplyScalar(cb).addScaledVector(u, sb); B.copy(u).multiplyScalar(cb).addScaledVector(r, -sb); t.toArray(T, i * 3); A.toArray(Rv, i * 3); B.toArray(Uv, i * 3); }
  for (let i = 0; i < N; i++) { const a = ((i + 2) % N) * 3, c = ((i - 2 + N) % N) * 3; t.set(T[a] - T[c], T[a + 1] - T[c + 1], T[a + 2] - T[c + 2]).multiplyScalar(1 / (4 * DS)); KH[i] = t.x * Rv[i * 3] + t.y * Rv[i * 3 + 1] + t.z * Rv[i * 3 + 2]; KV[i] = t.x * Uv[i * 3] + t.y * Uv[i * 3 + 1] + t.z * Uv[i * 3 + 2]; }
  const keys = Object.keys(b.mark); keys.forEach((k, i) => { FEAT[k] = { a: cum[b.mark[k]] / tot * L, b: (i + 1 < keys.length ? cum[b.mark[keys[i + 1]]] : tot) / tot * L }; });
  for (let i = 0; i < N; i++) if (GAP[i] && !GAP[(i - 1 + N) % N]) { let e = i; while (GAP[e % N]) e++; GAPS.push({ a: i * DS, b: e * DS }); }
})();

export const mod = s => { if (s >= 0 && s < L) return s; s -= L * Math.floor(s / L); return s < L ? s : 0; };
export const gapTo = (from, to) => { let d = to - from; if (d > L || d < -L) d %= L; if (d > L / 2) d -= L; if (d < -L / 2) d += L; return d; }; // signed shortest distance
const samp = (A, s) => { s = mod(s) / DS; const k = Math.floor(s), i = k % N; return A[i] + (A[(i + 1) % N] - A[i]) * (s - k); };
export const halfW = s => samp(HW, s), curl = s => samp(CURL, s), kh = s => samp(KH, s), kv = s => samp(KV, s), ice = s => samp(ICE, s), upY = s => Uv[(Math.floor(mod(s) / DS) % N) * 3 + 1];
export const inGap = s => GAP[Math.floor(mod(s) / DS) % N] === 1;
export const nextGap = s => { s = mod(s); for (const g of GAPS) if (g.a > s) return g; return GAPS[0]; };

// World frame of a point in road space. out: { p, t, r, u } (Vector3). Inside the tube r and u turn with x.
const a3 = (A, i, j, f, v) => v.set(A[i] + (A[j] - A[i]) * f, A[i + 1] + (A[j + 1] - A[i + 1]) * f, A[i + 2] + (A[j + 2] - A[i + 2]) * f);
const r0 = V(), u0 = V();
export function frame(s, x, h, o) {
  s = mod(s) / DS; const k = Math.floor(s), f = s - k, i = (k % N) * 3, j = ((k + 1) % N) * 3; a3(P, i, j, f, o.p); a3(T, i, j, f, o.t).normalize(); a3(Rv, i, j, f, r0).normalize(); a3(Uv, i, j, f, u0).normalize(); const c = CURL[k % N] + (CURL[(k + 1) % N] - CURL[k % N]) * f;
  if (c > 1e-4) { const a = x * c, sn = Math.sin(a), cs = Math.cos(a), R = 1 / c; o.r.copy(r0).multiplyScalar(cs).addScaledVector(u0, sn); o.u.copy(u0).multiplyScalar(cs).addScaledVector(r0, -sn); o.p.addScaledVector(r0, sn * R - sn * h).addScaledVector(u0, (1 - cs) * R + cs * h); } else { o.r.copy(r0); o.u.copy(u0); o.p.addScaledVector(r0, x).addScaledVector(u0, h); }
  return o;
}
export const mkFrame = () => ({ p: V(), t: V(), r: V(), u: V() });
const mt = new THREE.Matrix4(), vt = V();
export const frameQuat = (o, q) => q.setFromRotationMatrix(mt.makeBasis(o.r, o.u, vt.copy(o.t).negate()));
