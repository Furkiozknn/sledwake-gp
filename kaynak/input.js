import { G, clamp, save } from './core.js';

// Keyboard, touch and gamepad fill one state; the race reads it once per physics step.
export const I = { steer: 0, gas: false, boost: false, fire: false, drift: 0, touch: matchMedia('(pointer: coarse)').matches, gp: null };
const K = {}, act = {}, held = {}, gpb = []; let padId = null, px = 0, py = 0, tx = 0, ty = 0, side = 0, useQ = false;
export const onAct = (n, f) => { act[n] = f; }; const go = (n, a) => act[n] && act[n](a), el = i => document.getElementById(i);
const KEYS = { KeyW: 'g', ArrowUp: 'g', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', KeyQ: 'q', KeyE: 'e', KeyS: 'b', ArrowDown: 'b', ShiftLeft: 'n', ShiftRight: 'n', Space: 'f' };
const ONCE = { Enter: 'enter', NumpadEnter: 'enter', Escape: 'pause', KeyP: 'pause', KeyR: 'restart', KeyM: 'mute', KeyN: 'music', KeyG: 'auto', KeyF: 'gift' };
export const autoGas = () => (save.gas === null ? I.touch : save.gas); // nobody asked: thumbs get it, keyboards do not
const press = () => { if (G.player) G.player.gasT = G.t; };             // when the gas went down, for the rocket start
export function releaseAll() { for (const k in K) K[k] = false; for (const k in held) { held[k] = null; const b = el(k); if (b) b.classList.remove('on'); } padId = null; tx = ty = side = 0; useQ = false; const k = el('knob'); if (k) k.className = ''; }
const mode = v => { if (I.touch === v && document.body.classList.contains('touch') === v) return; I.touch = v; document.body.classList.toggle('touch', v); go('mode'); };
export function initInput() {
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const k = KEYS[e.code], o = ONCE[e.code], n = /^Digit[1-6]$/.test(e.code) ? +e.code[5] - 1 : -1; if (!k && !o && n < 0) return; if (/Arrow|Space/.test(e.code)) e.preventDefault(); mode(false);
    if (n >= 0) { if (G.mode === 'title' && !e.repeat) go('pick', n); return; }
    if (k) { if (!K[k] && (k === 'g' || k === 'n')) press(); K[k] = true; if (G.mode === 'title' && !e.repeat) { if (k === 'l') go('prev'); if (k === 'r') go('next'); if (k === 'f') go('wave'); } }
    if (o && !e.repeat) { const f = document.activeElement; if (o === 'enter' && f && f.tagName === 'BUTTON' && f.matches(':focus-visible')) return; if (o === 'gift') useQ = G.mode === 'race'; else go(o); }
  });
  addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) K[k] = false; }); addEventListener('blur', releaseAll); addEventListener('contextmenu', e => e.preventDefault()); addEventListener('pointerdown', e => { if (e.pointerType === 'touch') mode(true); }, { capture: true });
  for (const n of ['throw', 'boost', 'gift']) { const b = el(n); held[n] = null; b.addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType !== 'mouse') mode(true); try { b.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ } held[n] = e.pointerId; b.classList.add('on'); if (n === 'boost') press(); if (n === 'gift') useQ = true; }); const up = () => { held[n] = null; b.classList.remove('on'); }; for (const u of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(u, up); }
  // The left part of the screen is a slider that starts wherever the thumb lands. Pulled to its end it drifts, coming back lets the turbo go, pulled down it brakes.
  const pad = el('pad'), knob = el('knob'), R = 56; pad.addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType === 'mouse' && e.button) return; if (e.pointerType !== 'mouse') mode(true); if (padId !== null) return; padId = e.pointerId; try { pad.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ } px = e.clientX; py = e.clientY; tx = ty = side = 0; knob.style.transform = `translate(${px}px,${py}px)`; knob.className = 'on'; knob.firstChild.style.transform = ''; });
  pad.addEventListener('pointermove', e => { if (e.pointerId !== padId) return; let dx = e.clientX - px; const dy = e.clientY - py; if (Math.abs(dx) > R * 1.45) { px = e.clientX - Math.sign(dx) * R * 1.45; dx = e.clientX - px; knob.style.transform = `translate(${px}px,${py}px)`; } tx = clamp(dx / R, -1.45, 1.45); ty = clamp((dy - 50) / 30); if (side && tx * side < .82) side = 0; if (!side && Math.abs(tx) > 1.2) side = Math.sign(tx); knob.className = 'on' + (side ? ' dr' : ''); knob.firstChild.style.transform = `translate(${clamp(dx, -R * 1.2, R * 1.2)}px,${clamp(dy, -14, 54)}px)`; });
  const up = e => { if (e.pointerId === padId) { padId = null; tx = ty = side = 0; knob.className = ''; } }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up); document.body.classList.toggle('touch', I.touch);
}
const curve = v => Math.sign(v) * Math.pow(Math.min(1, Math.abs(v)), 1.25);
export function pollPad() { let gp = null; if (navigator.getGamepads) try { for (const g of navigator.getGamepads()) if (g && g.connected && g.mapping === 'standard') { gp = g; break; } } catch (e) { /* blocked in a frame */ } I.gp = gp; if (!gp) return; const B = i => gp.buttons[i] && gp.buttons[i].value > .35; [[9, 'pause'], [0, 'gpA'], [14, 'prev'], [15, 'next'], [7, ''], [1, 'gift'], [3, 'gift']].forEach(([i, a]) => { const q = !!B(i); if (q && !gpb[i]) { if (i === 7 || i === 0) press(); if (a === 'gift') useQ = G.mode === 'race'; else if (a && (i === 9 || i === 0 || G.mode === 'title')) go(a); } gpb[i] = q; }); }
// Called once per physics step for the player's sled.
export function applyInput(b) {
  const c = b.in; let s = (K.r ? 1 : 0) - (K.l ? 1 : 0), br = K.b ? 1 : 0, l = !!K.q, r = !!K.e, bo = !!K.n || held.boost != null, f = !!K.f || held.throw != null, g = !!K.g; if (padId !== null) { s = curve(tx); br = Math.max(br, ty); if (side < 0) l = true; if (side > 0) r = true; }
  const gp = I.gp; if (gp) { const x = gp.axes[0] || 0, B = i => gp.buttons[i] && gp.buttons[i].value > .35; if (Math.abs(x) > .14) s = curve(clamp((Math.abs(x) - .14) / .8) * Math.sign(x)); if (B(14)) s = -1; if (B(15)) s = 1; if (B(6)) br = 1; g = g || B(7); f = f || B(2); bo = bo || B(0); l = l || B(4); r = r || B(5); }
  c.steer = s; c.brake = br; c.drL = l && !r; c.drR = r && !l; c.boost = bo; c.fire = f; c.gas = g || (autoGas() && br < .2); if (useQ) { c.use = true; useQ = false; } I.steer = s; I.boost = bo; I.fire = f; I.gas = g; I.drift = c.drL ? -1 : c.drR ? 1 : 0;
}
