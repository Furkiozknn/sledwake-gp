import * as THREE from 'three';
import { TAU, V } from './core.js';

// Geometry kit: coloured primitives merged into one buffer.
// Options of every primitive: { p:[x,y,z], r:[rx,ry,rz], s:[sx,sy,sz]|n, e:0..1 glow, k:kind, ph:number of a garland lamp }
// Kinds are listed in toon.js: one set for the world shader, one for the sled shader.
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = V(), _s = V(), _n3 = new THREE.Matrix3(), _a = V(), _b = V();
const cache = {}, geo = (k, f) => cache[k] || (cache[k] = (g => (g.index ? g.toNonIndexed() : g))(f()));
const mul = (s, x, y, z) => { if (s === undefined) return [x, y, z]; const a = Array.isArray(s) ? s : [s, s, s]; return [a[0] * x, a[1] * y, a[2] * z]; };
const fro = Math.fround;

export class Kit {
  // q below 1 builds round shapes from fewer faces (touch devices, rivals)
  constructor(q = 1, tiny = .3) { this.q = q; this.tiny = tiny; this.P = []; this.N = []; this.C = []; this.E = []; this.K = []; this.B = []; this.stack = [new THREE.Matrix4()]; this.b = 0; }
  push(p = [0, 0, 0], r = [0, 0, 0], s = 1) { _m.compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), _s.set(...mul(s, 1, 1, 1))); this.stack.push(this.stack[this.stack.length - 1].clone().multiply(_m)); return this; }
  pushM(m) { this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m)); return this; }
  pop() { this.stack.pop(); return this; }
  bone(i) { this.b = i; return this; }
  add(g, color, o = {}, dims) {
    _m.compose(_p.set(...(o.p || [0, 0, 0])), _q.setFromEuler(_e.set(...(o.r || [0, 0, 0]))), _s.set(...mul(o.s, 1, 1, 1))); _m.premultiply(this.stack[this.stack.length - 1]);
    const flip = _m.determinant() < 0, e = _m.elements, m = _n3.getNormalMatrix(_m).elements, P = g.attributes.position.array, N = g.attributes.normal.array, U = dims && g.attributes.uv.array, cnt = P.length / 3, R = (color >> 16) & 255, Gc = (color >> 8) & 255, Bc = color & 255, em = Math.round((o.e || 0) * 255), kd = o.k || 0;
    for (let i = 0; i < cnt; i += 3) for (let k = 0; k < 3; k++) {
      const j = i + (flip ? 2 - k : k), a = j * 3, x = P[a], y = P[a + 1], z = P[a + 2], p = N[a], q = N[a + 1], t = N[a + 2], nx = m[0] * p + m[3] * q + m[6] * t, ny = m[1] * p + m[4] * q + m[7] * t, nz = m[2] * p + m[5] * q + m[8] * t, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      this.P.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); this.N.push(nx * l, ny * l, nz * l); this.C.push(R, Gc, Bc, em); this.K.push(kd); this.B.push(this.b);
      if (dims) { const f = (j / 6) | 0, w = f < 2 ? dims[2] : dims[0], h = f === 2 || f === 3 ? dims[2] : dims[1]; this.E.push(U[j * 2] * w, U[j * 2 + 1] * h, w, h); } else if (o.ph !== undefined) this.E.push(o.ph, 0, 1, 1); else this.E.push(99, 99, 198, 198);
    }
    return this;
  }
  box(w, h, d, c, o = {}) { const D = mul(o.s, w, h, d); return this.add(geo('b', () => new THREE.BoxGeometry(1, 1, 1)), c, { ...o, s: D }, D.map(Math.abs)); }
  // tapered box: top face scaled by tx, tz and shifted by oz
  wedge(w, h, d, tx, tz, oz, c, o = {}) { const g = geo('b', () => new THREE.BoxGeometry(1, 1, 1)).clone(), P = g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) > 0) { P.setX(i, P.getX(i) * tx); P.setZ(i, P.getZ(i) * tz + oz / d); } for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) * w, P.getY(i) * h, P.getZ(i) * d); g.computeVertexNormals(); return this.add(g, c, o, [w, h, d]); }
  // cylinder along Y; rt top radius, rb bottom radius, n sides, open: without lids
  cyl(rt, rb, h, n, c, o = {}) { if (this.q < 1) n = Math.max(Math.min(n, 5), Math.round(n * this.q)); const g = geo(`c${rt.toFixed(3)}_${rb.toFixed(3)}_${h.toFixed(3)}_${n}${o.open ? 'o' : ''}`, () => new THREE.CylinderGeometry(rt, rb, h, n, 1, !!o.open)); return this.add(g, c, o); }
  sph(r, c, o = {}, d = 2) { if (this.q < 1) d = r < this.tiny ? 0 : Math.min(d, 1); return this.add(geo('s' + d, () => { const g = new THREE.IcosahedronGeometry(1, d), P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) { _a.fromBufferAttribute(P, i).normalize(); N.setXYZ(i, _a.x, _a.y, _a.z); } return g; }), c, { ...o, s: mul(o.s, r, r, r) }); }
  // torus in the XY plane: r ring radius, t tube radius
  tor(r, t, c, o = {}, a = 6, b = 18, arc = TAU) { if (this.q < 1) { a = Math.max(4, Math.round(a * this.q)); b = Math.max(7, Math.round(b * this.q)); } return this.add(geo(`t${r.toFixed(3)}_${t.toFixed(3)}_${a}_${b}_${arc.toFixed(2)}`, () => new THREE.TorusGeometry(r, t, a, b, arc)), c, o); }
  // flat polygon [[x,y],...] extruded by t along z
  slab(pts, t, c, o = {}) { const s = new THREE.Shape(); pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }); g.translate(0, 0, -t / 2); return this.add(g.index ? g.toNonIndexed() : g, c, o); }
  // rod between two points; sq makes it a square beam
  rod(a, b, r, c, o = {}, n = 6) { const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()); this.stack.push(this.stack[this.stack.length - 1].clone().multiply(new THREE.Matrix4().compose(A.add(B).multiplyScalar(.5), q, V(1, 1, 1)))); if (o.sq) this.box(r * 2, L, r * 2, c, { e: o.e, k: o.k }); else this.cyl(o.r2 || r, r, L, n, c, { e: o.e, k: o.k, open: o.open }); this.stack.pop(); return this; }
  // smooth body along z. rings: [z, rx, ry, oy, pow, ox]
  loft(rings, n, color, o = {}) {
    if (this.q < 1) n = Math.max(6, Math.round(n * this.q));
    const pt = (r, a) => { const p = r[4] || 1, ca = Math.cos(a), sa = Math.sin(a); return V((r[5] || 0) + Math.sign(ca) * Math.abs(ca) ** p * r[1], (r[3] || 0) + Math.sign(sa) * Math.abs(sa) ** p * r[2], r[0]); };
    const P = [], N = [], m = rings.length, tri = (...q) => { for (const [v, nn] of q) { P.push(v.x, v.y, v.z); N.push(nn.x, nn.y, nn.z); } };
    const nr = (i, a) => { const e = .02, A = pt(rings[i], a - e), B = pt(rings[i], a + e), C = pt(rings[Math.max(0, i - 1)], a), D = pt(rings[Math.min(m - 1, i + 1)], a), v = B.sub(A).cross(D.sub(C)).normalize(); const c = pt(rings[i], a), mid = V(rings[i][5] || 0, rings[i][3] || 0, rings[i][0]); return v.dot(c.sub(mid)) < 0 ? v.negate() : v; };
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) { const a0 = j / n * TAU, a1 = (j + 1) / n * TAU, A = [pt(rings[i], a0), nr(i, a0)], B = [pt(rings[i], a1), nr(i, a1)], C = [pt(rings[i + 1], a0), nr(i + 1, a0)], D = [pt(rings[i + 1], a1), nr(i + 1, a1)]; tri(A, B, C, B, D, C); }
    for (const end of [0, m - 1]) { const r = rings[end], nz = V(0, 0, end ? 1 : -1), O = V(r[5] || 0, r[3] || 0, r[0]); if (r[1] > .012) for (let j = 0; j < n; j++) { const A = pt(r, j / n * TAU), B = pt(r, (j + 1) / n * TAU); end ? tri([O, nz], [A, nz], [B, nz]) : tri([O, nz], [B, nz], [A, nz]); } }
    if (rings[0][0] > rings[m - 1][0]) for (let i = 0; i < P.length; i += 9) for (let k = 0; k < 3; k++) { let t = P[i + k]; P[i + k] = P[i + 6 + k]; P[i + 6 + k] = t; t = N[i + k]; N[i + k] = N[i + 6 + k]; N[i + 6 + k] = t; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return this.add(g, color, o);
  }
  // one flat four-cornered face; the world has thousands, so it goes straight into the lists
  face(a, b, c, d, color, o = {}) {
    const h = Math.max(d.distanceTo(a), c.distanceTo(b)), n = _a.subVectors(b, a).cross(_b.subVectors(d, a)); if (n.lengthSq() < 1e-9) n.subVectors(c, a).cross(_b.subVectors(d, a)); n.normalize(); const M = this.stack[this.stack.length - 1]; if (M !== this.fm) { this.fm = M; this.fn = new THREE.Matrix3().getNormalMatrix(M); }
    const e = M.elements, m = this.fn.elements, p = fro(n.x), q = fro(n.y), t = fro(n.z), nx = m[0] * p + m[3] * q + m[6] * t, ny = m[1] * p + m[4] * q + m[7] * t, nz = m[2] * p + m[5] * q + m[8] * t, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1), R = (color >> 16) & 255, Gc = (color >> 8) & 255, Bc = color & 255, em = Math.round((o.e || 0) * 255), kd = o.k || 0;
    for (const [v, u, w] of [[a, 0, 0], [b, 1, 0], [c, 1, 1], [a, 0, 0], [c, 1, 1], [d, 0, 1]]) { const x = fro(v.x), y = fro(v.y), z = fro(v.z); this.P.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); this.N.push(nx * l, ny * l, nz * l); this.C.push(R, Gc, Bc, em); this.K.push(kd); this.B.push(this.b); this.E.push(u, w * h, 1, h); }
    return this;
  }
  // open cone, one tier of a pine: aE holds the side number and the height share, the shader hangs snow on it
  tier(r, h, n, c, y = 0, a0 = 0) { const T = V(0, y + h, 0), M = this.stack[this.stack.length - 1], e = M.elements, nm = _n3.getNormalMatrix(M).elements, sl = r / h; for (let i = 0; i < n; i++) { const A = [a0 + i / n * TAU, a0 + (i + 1) / n * TAU], v = [V(Math.cos(A[1]) * r, y, Math.sin(A[1]) * r), V(Math.cos(A[0]) * r, y, Math.sin(A[0]) * r), T], am = (A[0] + A[1]) / 2; [0, 1, 2].forEach(j => { const q = v[j], a = j === 2 ? am : A[1 - j], nx = Math.cos(a), nz = Math.sin(a), l = Math.hypot(1, sl), x = nx / l, yy = sl / l, z = nz / l; this.P.push(e[0] * q.x + e[4] * q.y + e[8] * q.z + e[12], e[1] * q.x + e[5] * q.y + e[9] * q.z + e[13], e[2] * q.x + e[6] * q.y + e[10] * q.z + e[14]); const X = nm[0] * x + nm[3] * yy + nm[6] * z, Y = nm[1] * x + nm[4] * yy + nm[7] * z, Z = nm[2] * x + nm[5] * yy + nm[8] * z, k = 1 / (Math.hypot(X, Y, Z) || 1); this.N.push(X * k, Y * k, Z * k); this.C.push((c >> 16) & 255, (c >> 8) & 255, c & 255, 0); this.E.push(i + (j === 2 ? .5 : j), j === 2 ? 1 : 0, n, 1); this.K.push(8); this.B.push(this.b); }); } return this; }
  // rock: a rough polygon that steps inwards on the way up. lv: [height share, width share] from the foot to the rim
  rock(r, R, H, n, c, o = {}, lv = [[-.05, 1.16], [.3, 1.02], [.33, .9], [.66, .82], [.69, .72], [1, .64]]) {
    const a0 = r() * TAU, ring = Array.from({ length: n }, (_, i) => [a0 + (i + (r() - .5) * .5) / n * TAU, R * (.8 + r() * .4)]), W = lv.map(([y, k], l) => ring.map(([a, q], i) => { const z = q * k * (1 + (r() - .5) * .1); return V(Math.cos(a) * z, y * H + (l ? (r() - .5) * H * .035 : 0), Math.sin(a) * z); }));
    for (let l = 0; l + 1 < W.length; l++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.face(W[l][j], W[l][i], W[l + 1][i], W[l + 1][j], c, { k: 7, ...o }); }
    const T = W[W.length - 1], m = V(); T.forEach(p => m.add(p)); m.divideScalar(n); m.y += H * .012; for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.face(T[j], T[i], m, m, c, { k: 7, ...o }); } return this;
  }
  get count() { return this.P.length / 3; }
  // Shares equal corners and adds aS, the smoothed normal that carries the ink hull. ink: a sled part with bones (aB); otherwise aE for the world shader.
  build(ink = false) {
    const { P, N, C, E, K, B } = this, n = P.length / 3, I = () => new Int32Array(n); let H = 1024, nc = 0, nv = 0; while (H < n) H *= 2;
    // corners sit in a hash table of whole millimetres; every corner keeps a chain of the vertices that share it
    const head = new Int32Array(H).fill(-1), more = I(), X = I(), Y = I(), Z = I(), cb = I(), first = I(), last = I(), next = I(), from = I(), own = I(), S = new Float64Array(n * 3), idx = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      const a = i * 3, b = i * 4, x = Math.round(P[a] * 1000), y = Math.round(P[a + 1] * 1000), z = Math.round(P[a + 2] * 1000), bn = ink ? B[i] : 0, h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(bn, 40503)) & (H - 1);
      let q = head[h]; while (q >= 0 && (X[q] !== x || Y[q] !== y || Z[q] !== z || cb[q] !== bn)) q = more[q]; if (q < 0) { q = nc++; more[q] = head[h]; head[h] = q; X[q] = x; Y[q] = y; Z[q] = z; cb[q] = bn; first[q] = -1; }
      S[q * 3] += N[a]; S[q * 3 + 1] += N[a + 1]; S[q * 3 + 2] += N[a + 2];
      let j = first[q]; while (j >= 0) { const s = from[j], c = s * 3, d = s * 4; if (Math.abs(N[c] - N[a]) + Math.abs(N[c + 1] - N[a + 1]) + Math.abs(N[c + 2] - N[a + 2]) < .01 && K[s] === K[i] && C[d] === C[b] && C[d + 1] === C[b + 1] && C[d + 2] === C[b + 2] && C[d + 3] === C[b + 3] && (ink || Math.abs(E[d] - E[b]) + Math.abs(E[d + 1] - E[b + 1]) + Math.abs(E[d + 2] - E[b + 2]) < .01)) break; j = next[j]; }
      if (j < 0) { j = nv++; from[j] = i; own[j] = q; next[j] = -1; if (first[q] < 0) first[q] = j; else next[last[q]] = j; last[q] = j; } idx[i] = j;
    }
    const g = new THREE.BufferGeometry(), p = new Float32Array(nv * 3), n8 = new Int8Array(nv * 4), c8 = new Uint8Array(nv * 4), k8 = new Uint8Array(nv), ex = new Float32Array(ink ? 0 : nv * 4), S8 = new Int8Array(nv * 4), b8 = new Uint8Array(ink ? nv : 0);
    for (let j = 0; j < nv; j++) { const s = from[j], a = s * 3, b = s * 4, q = own[j] * 3; for (let k = 0; k < 3; k++) { p[j * 3 + k] = P[a + k]; n8[j * 4 + k] = Math.round(N[a + k] * 127); } for (let k = 0; k < 4; k++) c8[j * 4 + k] = C[b + k]; k8[j] = K[s]; const l = Math.hypot(S[q], S[q + 1], S[q + 2]) || 1; for (let k = 0; k < 3; k++) S8[j * 4 + k] = S[q + k] / l * 127; if (ink) b8[j] = B[s]; else for (let k = 0; k < 4; k++) ex[j * 4 + k] = E[b + k]; }
    const at = (k, a, s, nm) => g.setAttribute(k, new THREE.BufferAttribute(a, s, nm)); at('position', p, 3); at('normal', n8, 4, true); at('aCol', c8, 4, true); at('aS', S8, 4, true); if (ink) at('aB', b8, 1); else at('aE', ex, 4); at('aK', k8, 1);
    const out = nv < 65536 ? new Uint16Array(n) : new Uint32Array(n); out.set(idx);
    g.setIndex(new THREE.BufferAttribute(out, 1)); g.computeBoundingSphere(); this.P = this.N = this.C = this.E = this.K = this.B = null; return g;
  }
}
