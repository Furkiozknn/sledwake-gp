import * as THREE from 'three';
import { V, G, TAU, clamp, lerp, rnd } from './core.js';
import { U } from './toon.js';
import { L, mkFrame, frame } from './track.js';

// One instanced quad pool draws every spark, puff of snow, ball tail, jet and speed line.
const MAX = 760, NP = 420, TR = 20;
let mesh, aP, aV, aC, aS, n = 0, trail, tp, ta; const pool = []; let head = 0; const f = mkFrame();
// kinds: 0 glow, 1 puff, 2 comic star, 3 streak, 4 ring, 5 snowflake, 6 jet flame, 7 ice splinter, 8 snow blob
const VS = `
attribute vec3 iP,iV; attribute vec4 iC; attribute vec4 iS; varying vec2 vQ; varying vec4 vC; flat varying int vK; varying float vR; uniform vec3 uCR,uCU;
void main(){ vQ=position.xy*2.; vC=iC; int k=int(iS.y+.5); vK=k; vR=iS.z; vec3 w; if(k==3||k==6){ vec3 m=iP+iV*(position.y+.5); vec3 d=normalize(iV+1e-5); vec3 sd=normalize(cross(d,m-cameraPosition)); float wd=iS.x; w=m+sd*position.x*2.*wd; } else { float c=cos(iS.z),s=sin(iS.z); vec2 q=mat2(c,-s,s,c)*position.xy; w=iP+(uCR*q.x+uCU*q.y)*iS.x*2.; } gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
const FS = `
varying vec2 vQ; varying vec4 vC; flat varying int vK; varying float vR; uniform float uDot;
void main(){ float r=length(vQ),a=vC.a,add=1.; vec3 c=vC.rgb; float m; vec3 ink=vec3(.16,.13,.27);
  if(vK==0){ m=smoothstep(1.,.0,r); m*=m; }
  else if(vK==1){ if(r>1.) discard; add=0.; m=1.; vec2 q=mat2(.707,-.707,.707,.707)*gl_FragCoord.xy/uDot; float dd=length(fract(q)-.5); if(dd>a*.95) discard; a=1.; c=mix(c,c*.66,step(.25,vQ.x*.5-vQ.y*.6)); c=mix(c,ink,step(.86,r)); }
  else if(vK==2){ float an=atan(vQ.y,vQ.x); float sp=abs(fract(an*8./6.2832+vR)-.5)*2.; float e=mix(.42,.98,pow(sp,1.6)); if(r>e) discard; add=0.; m=1.; c=mix(c,vec3(1.),step(r,e*.55)); c=mix(ink,c,step(r,e*.86)); a=step(.02,a); }
  else if(vK==3){ m=(1.-smoothstep(.35,1.,abs(vQ.x)))*smoothstep(-1.,-.55,vQ.y); c=mix(c,vec3(1.),step(abs(vQ.x),.28)*.7); add=.45; }
  else if(vK==4){ m=smoothstep(.78,.84,r)*(1.-smoothstep(.94,1.,r)); add=.4; }
  else if(vK==5){ float an=atan(vQ.y,vQ.x); float k6=abs(fract(an*6./6.2832)-.5)*2.; if(r>.96||(k6<.62&&r>.34&&abs(r-.62)>.1)) discard; add=0.; m=1.; }
  else if(vK==6){ float t=vQ.y*.5+.5; float w=(1.-t)*.92+.08*step(t,.1); float x=abs(vQ.x)/max(w,.02); if(x>1.) discard; add=.12; m=1.; c=x<.42&&t<.55?vec3(1.,1.,.94):x<.74&&t<.8?mix(c,vec3(1.),.35):c; m=mix(1.,.0,smoothstep(.7,1.,t)); }
  else if(vK==7){ add=0.; m=step(abs(vQ.x)*.8+abs(vQ.y)*.6,.8); if(m<.5) discard; c=mix(c,ink,step(.56,abs(vQ.x)*.8+abs(vQ.y)*.6)); }
  else { float e=.86+.05*sin(atan(vQ.y,vQ.x)*4.+vR*9.); if(r>e) discard; add=0.; m=1.; c=mix(c,c*vec3(.74,.78,.98),step(.18,vQ.x*.5-vQ.y*.62)); c=mix(c,ink,step(e*.84,r)); a=1.; }
  a*=m; gl_FragColor=vec4(c*a,a*(1.-add)); }`;
const TV = `attribute vec4 aT; varying vec4 vT; varying vec2 vU; attribute vec2 aU; void main(){ vT=aT; vU=aU; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const TF = `varying vec4 vT; varying vec2 vU; void main(){ float x=abs(vU.x); float a=vT.a*(x<.4?1.:.55); vec3 c=mix(vT.rgb,vec3(1.),step(x,.3)*.6); gl_FragColor=vec4(c*a,a*.55); }`;
export function initFx(sc) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const mk = (nm, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(nm, a); return a; }; aP = mk('iP', 3); aV = mk('iV', 3); aC = mk('iC', 4); aS = mk('iS', 4);
  const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
  mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uCR: { value: V() }, uCU: { value: V() }, uDot: U.uDot }, side: THREE.DoubleSide, ...blend })); mesh.frustumCulled = false; mesh.renderOrder = 10; sc.add(mesh); for (let i = 0; i < NP; i++) pool.push({ l: 0, p: V(), v: V(), c: new THREE.Color(), m: 1, z: .2, z1: 0, k: 0, a: 1, g: 0, r: 0, w: 0, dr: 0, st: 0 });
  const tn = 12 * TR * 2, tg = new THREE.BufferGeometry(); tp = new THREE.BufferAttribute(new Float32Array(tn * 3), 3); ta = new THREE.BufferAttribute(new Float32Array(tn * 4), 4); tg.setAttribute('position', tp); tg.setAttribute('aT', ta); const tu = new Float32Array(tn * 2), ti = []; for (let r = 0; r < 12; r++) for (let i = 0; i < TR; i++) { const o = (r * TR + i) * 2; tu[o * 2] = -1; tu[o * 2 + 2] = 1; if (i + 1 < TR) ti.push(o, o + 1, o + 3, o, o + 3, o + 2); } tg.setAttribute('aU', new THREE.BufferAttribute(tu, 2)); tg.setIndex(ti); trail = new THREE.Mesh(tg, new THREE.ShaderMaterial({ vertexShader: TV, fragmentShader: TF, side: THREE.DoubleSide, ...blend })); trail.frustumCulled = false; trail.renderOrder = 9; sc.add(trail);
}
const cc = new THREE.Color(), hex = c => { cc.r = ((c >> 16) & 255) / 255; cc.g = ((c >> 8) & 255) / 255; cc.b = (c & 255) / 255; return cc; };
export function part(p, v, o) { const q = pool[head]; head = (head + 1) % NP; q.p.copy(p); q.v.copy(v); q.l = q.m = o.life || .4; q.c.copy(hex(o.c === undefined ? 0xffffff : o.c)); q.z = o.z || .2; q.z1 = o.z1 === undefined ? q.z : o.z1; q.k = o.k || 0; q.a = o.a === undefined ? 1 : o.a; q.g = o.g || 0; q.r = o.r === undefined ? rnd(TAU) : o.r; q.w = o.w || 0; q.dr = o.dr || 0; q.st = o.st || .03; return q; }
const quad = (p, v, c, a, z, k, r) => { if (n >= MAX) return; const i = n++; aP.setXYZ(i, p.x, p.y, p.z); aV.setXYZ(i, v.x, v.y, v.z); aC.setXYZW(i, c.r, c.g, c.b, a); aS.setXYZW(i, z, k, r, 0); };
const t1 = V(), t2 = V(), t3 = V(); export const beam = (a, b, c, al, w, k = 3, r = 0) => quad(a, t1.subVectors(b, a), hex(c), al, w, k, r); export const glow = (p, c, al, z, k = 0, r = 0) => quad(p, t1.set(0, 0, 0), hex(c), al, z, k, r);

// ---------- ready-made effects; base is the sled's speed, so the snow flies along with the pack ----------
const rv = s => t2.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(s); export const SNOW = 0xF6FAFF;
export const FX = {
  sparks(p, base, c, m = 8, sp = 14) { for (let i = 0; i < m; i++) part(p, rv(rnd(sp * .3, sp)).addScaledVector(base, .8), { c, k: 3, z: .055, life: rnd(.15, .4), g: 18, st: .035, dr: 1 }); },
  star(p, base, c, z = .9) { part(p, t2.copy(base), { c, k: 2, z: z * .7, z1: z * 1.25, life: .13, a: 1 }); }, ring(p, base, c, z, life = .35) { part(p, t2.copy(base), { c, k: 4, z: z * .2, z1: z, life, a: .9 }); },
  puff(p, base, c = SNOW, m = 3, z = .5, sp = 3) { for (let i = 0; i < m; i++) part(p, rv(sp).addScaledVector(base, .75), { c, k: 1, z: z * rnd(.6, 1), z1: z * 1.8, life: rnd(.25, .55), a: .8 }); },
  blobs(p, base, m = 6, sp = 8, z = .16) { for (let i = 0; i < m; i++) part(p, rv(rnd(sp * .4, sp)).addScaledVector(base, .7).add(t3.set(0, rnd(1, 4), 0)), { c: SNOW, k: 8, z: z * rnd(.6, 1.2), z1: z * .3, life: rnd(.25, .5), g: 22 }); },
  splat(p, base, z = 1) { FX.blobs(p, base, 7, 9 * z, .2 * z); FX.puff(p, base, SNOW, 2, .55 * z, 3); },
  ice(p, base, m = 12, sp = 15) { for (let i = 0; i < m; i++) part(p, rv(rnd(sp * .4, sp)).addScaledVector(base, .7).add(t3.set(0, rnd(2, 6), 0)), { c: i % 3 ? 0x9BE8FF : 0xE6FBFF, k: 7, z: rnd(.12, .32), life: rnd(.4, .8), g: 24, w: rnd(-14, 14) }); },
  flakes(p, base, m = 6, sp = 5, c = 0xBFF3FF) { for (let i = 0; i < m; i++) part(p, rv(rnd(sp * .3, sp)).addScaledVector(base, .85), { c, k: 5, z: rnd(.12, .26), life: rnd(.4, .8), w: rnd(-4, 4) }); },
};
// ---------- glowing tracks behind the runners ----------
const rib = Array.from({ length: 12 }, () => ({ p: Array.from({ length: TR }, () => V()), a: new Float32Array(TR), on: false }));
export const cutTrails = () => rib.forEach(r => { r.on = false; r.a.fill(0); });
export function ribbon(i, p, al) { const r = rib[i]; if (!r.on) { r.p.forEach(q => q.copy(p)); r.on = true; r.a.fill(0); } if (r.p[1].distanceTo(p) > 2.6) { const l = r.p.pop(); r.p.unshift(l); r.a.copyWithin(1, 0); } r.p[0].copy(p); r.a[0] = al; }
export function drawRibbons(cam, cols, w0, me = -1) { let o = 0; for (let r = 0; r < 12; r++) { const R = rib[r], c = hex(cols[r >> 1] || 0xffffff), w = r >> 1 === me ? w0 * .5 : w0, am = r >> 1 === me ? .6 : 1; for (let i = 0; i < TR; i++) { const p = R.p[i], q = R.p[Math.min(TR - 1, i + 1)], u = i ? R.p[i - 1] : p; t1.subVectors(u, q); t2.subVectors(p, cam.position).cross(t1); const l = t2.length(), k = l > 1e-5 ? w * (1 - i / TR * .5) / l : 0, al = R.on ? R.a[i] * am * (1 - i / (TR - 1)) * clamp((p.distanceTo(cam.position) - 3) / 9) : 0; tp.setXYZ(o, p.x + t2.x * k, p.y + t2.y * k, p.z + t2.z * k); ta.setXYZW(o, c.r, c.g, c.b, al); o++; tp.setXYZ(o, p.x - t2.x * k, p.y - t2.y * k, p.z - t2.z * k); ta.setXYZW(o, c.r, c.g, c.b, al); o++; } } tp.needsUpdate = ta.needsUpdate = true; }

const lines = Array.from({ length: 34 }, () => ({ s: 0, a: 0, r: 0 }));
export function speedLines(s, x, h, k) { if (k < .02) return; const m = G.low ? 18 : 34; for (let i = 0; i < m; i++) { const q = lines[i]; let g = q.s - s; if (g > L / 2) g -= L; if (g < -L / 2) g += L; if (g < -6 || g > 130) { q.s = s + rnd(50, 125); q.a = rnd(-.35, Math.PI + .35); q.r = rnd(5, 13); } const X = x + Math.cos(q.a) * q.r, H = Math.max(.4, h + 1.5 + Math.sin(q.a) * q.r * .8); frame(q.s, X, H, f); t3.copy(f.p); frame(q.s + 7 + 12 * k, X, H, f); beam(t3, f.p, 0xF2F8FF, .42 * k, .05); } }

export function beginFx() { n = 0; }
export function endFx(cam, dt) {
  for (const q of pool) { if (q.l <= 0) continue; q.l -= dt; if (q.l <= 0) continue; q.v.y -= q.g * dt; if (q.dr) q.v.multiplyScalar(1 - q.dr * dt); q.p.addScaledVector(q.v, dt); q.r += q.w * dt; const u = 1 - q.l / q.m, z = lerp(q.z, q.z1, u); if (q.k === 3) quad(q.p, t1.copy(q.v).multiplyScalar(q.st), q.c, q.a * (1 - u), z, 3, 0); else quad(q.p, t1.set(0, 0, 0), q.c, q.k === 1 ? q.a * (1 - u) * clamp((q.p.distanceTo(cam.position) - 3) / 5) : q.k === 2 || q.k === 7 || q.k === 5 ? 1 : q.a * (1 - u * u), z, q.k, q.r); }
  const e = cam.matrixWorld.elements, u = mesh.material.uniforms; u.uCR.value.set(e[0], e[1], e[2]); u.uCU.value.set(e[4], e[5], e[6]); mesh.geometry.instanceCount = n; mesh.visible = n > 0; for (const a of [aP, aV, aC, aS]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
}
export const warmFx = () => { mesh.geometry.instanceCount = 1; };
export function clearFx() { for (const q of pool) q.l = 0; cutTrails(); }
