/* Runs before the deck's own scripts and takes its clock away: time stands still until VT.frame() moves it on by one frame.
   The deck's loop, its timers and its CSS transitions all follow, so frame 5000 looks the same on any machine, however slow. */
(() => {
  'use strict';
  const FPS = 60, wait = self.setTimeout.bind(self), breath = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
  let now = 0, id = 1, frames = 0, rafs = []; const timers = new Map(), born = new Map();
  performance.now = () => now;
  self.requestAnimationFrame = f => { rafs.push(f); return ++id; }; self.cancelAnimationFrame = () => {};
  self.setTimeout = (f, ms = 0) => { timers.set(++id, { t: now + (+ms || 0), f }); return id; }; self.clearTimeout = i => { timers.delete(i); };
  const due = t => { for (const [i, w] of [...timers]) if (w.t <= t) { timers.delete(i); w.f(); } };
  function css() { for (const a of document.getAnimations()) { if (!born.has(a)) { a.pause(); born.set(a, now); } const t = now - born.get(a); if (t >= a.effect.getComputedTiming().endTime) { born.delete(a); a.finish(); } else a.currentTime = t; } }
  const quick = f => { const e = DECK.E, r = e.render; e.render = () => {}; return f().finally(() => { e.render = r; }); };
  self.VT = {
    get now() { return now; }, get frames() { return frames; }, before: null,
    // loading takes real time, but no time passes in the deck: nothing moves before frame 0
    async load() { const all = new Set(DECK_SHAPES()).size; for (let i = 0; i < 6000; i++) { due(Infinity); css(); if (self.DECK && DECK.at >= 0 && DECK.stock() >= all && rafs.length) { await document.fonts.ready; css(); return true; } await new Promise(r => wait(r, 10)); } throw new Error('the deck did not finish loading'); },
    async frame() { if (frames) now = frames * 1000 / FPS; frames++; if (VT.before) VT.before(frames - 1); due(now); const q = rafs; rafs = []; for (const f of q) f(now); await breath(); css(); },
    // the same frames without drawing them, to get to where a piece begins
    skip: n => quick(async () => { for (let i = 0; i < n; i++) await VT.frame(); }),
  };
  const DECK_SHAPES = () => self.DECK ? DECK.SL.map(S => S.sc.shape) : ['?'];
})();
