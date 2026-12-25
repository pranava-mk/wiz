// Keyboard, mouse (pointer lock) and touch, reduced to a few values the game reads.
import { unlock } from './audio.js';

export const input = { lookX: 0, lookY: 0, cast: false, power: false, moveX: 0, moveY: 0, touch: matchMedia('(pointer: coarse)').matches };
const down = new Set(), pressed = new Set();
export const held = (...codes) => codes.some(c => down.has(c));
export const hit = (...codes) => codes.some(c => pressed.has(c));
export const press = code => pressed.add(code);
export const endStep = () => pressed.clear();
const GAME_KEYS = /^(Space|Arrow|Tab)/;

export function initInput(canvas, game) {
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (GAME_KEYS.test(e.code)) e.preventDefault();
    if (!e.repeat) { pressed.add(e.code); down.add(e.code); game.key(e.code); }
    unlock();
  });
  addEventListener('keyup', e => down.delete(e.code));
  const release = () => { down.clear(); input.cast = input.power = false; };
  addEventListener('blur', () => { release(); game.pause(); });

  // ---- mouse
  const locked = () => document.pointerLockElement === canvas;
  let ignore = 0;                                        // the first move after a lock can jump
  canvas.addEventListener('mousedown', e => {
    unlock();
    if (!game.playing()) return;
    if (!locked() && !input.touch) game.lock();
    if (e.button === 0) { input.cast = true; pressed.add('Strike'); }
    if (e.button === 2) input.power = true;
    if (e.button === 1) { e.preventDefault(); pressed.add('KeyT'); }
  });
  addEventListener('mouseup', e => { if (e.button === 0) input.cast = false; if (e.button === 2) input.power = false; });
  addEventListener('mousemove', e => {
    if (!game.playing() || input.touch || ignore-- > 0) return;
    input.lookX += Math.max(-150, Math.min(150, e.movementX));
    input.lookY += Math.max(-150, Math.min(150, e.movementY));
  });
  addEventListener('wheel', e => { if (game.playing()) game.cycle(Math.sign(e.deltaY)); }, { passive: true });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('pointerlockchange', () => {
    ignore = 2;
    if (!locked()) game.pause();                         // Esc leaves the lock without a key event
  });

  // ---- touch: left half moves, right half looks, buttons do the rest
  let stick = null, look = null;
  const knob = document.getElementById('knob'), base = document.getElementById('stick');
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    input.touch = true;
    document.body.classList.add('touch');
    unlock();
    if (!game.playing()) return;
    if (e.clientX < innerWidth * 0.45 && !stick) {
      stick = { id: e.pointerId, x: e.clientX, y: e.clientY };
      base.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;opacity:1`;
    } else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', e => {
    if (stick?.id === e.pointerId) {
      let x = (e.clientX - stick.x) / 52, y = (e.clientY - stick.y) / 52;
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      input.moveX = x; input.moveY = -y;
      knob.style.transform = `translate(${x * 40}px,${y * 40}px)`;
    } else if (look?.id === e.pointerId) {
      input.lookX += (e.clientX - look.x) * 2.4; input.lookY += (e.clientY - look.y) * 2.4;
      look.x = e.clientX; look.y = e.clientY;
    }
  });
  const end = e => {
    if (stick?.id === e.pointerId) { stick = null; input.moveX = input.moveY = 0; base.style.cssText = ''; knob.style.transform = ''; }
    if (look?.id === e.pointerId) look = null;
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  for (const [id, code] of [['t-jump', 'Space'], ['t-blink', 'ShiftLeft'], ['burst', 'KeyR'], ['t-lift', 'KeyE'], ['prompt', 'KeyQ'], ['t-drink', 'KeyC'], ['t-lock', 'KeyT'], ['t-iron', 'KeyV'], ['will', 'KeyG']]) {
    document.getElementById(id).addEventListener('pointerdown', e => { e.preventDefault(); pressed.add(code); });
  }
  for (const id of ['mini', 'where']) document.getElementById(id).addEventListener('pointerdown', e => { e.preventDefault(); game.key('Tab'); });
  for (const [id, set] of [['t-cast', v => { input.cast = v; if (v) pressed.add('Strike'); }], ['t-power', v => { input.power = v; }]]) {
    const pad = document.getElementById(id); pad.addEventListener('pointerdown', e => { e.preventDefault(); pad.setPointerCapture(e.pointerId); set(true); }); for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, () => set(false));
  }
  document.getElementById('t-pause').addEventListener('click', () => game.pause());
}
