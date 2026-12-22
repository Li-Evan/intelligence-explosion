/* A tone that seems to rise for ever and never gets anywhere (a Shepard-Risset glissando), played by a stack of
   octaves and fifths that fade in at the bottom and out at the top. It climbs faster as the slides cover less time,
   stops dead at the white slide, and sinks slowly on the way out. Off until asked for. */
self.SOUND = (() => {
  'use strict';
  const OCT = 9, BASE = 27.5, TAU = Math.PI * 2; let ctx = null, master, low, wet, hiss, voices = [], phase = 0, on = false;
  const now = { rate: .012, cut: 500, gain: 1 }, want = { rate: .012, cut: 500, gain: 1 };

  function build() {
    const AC = self.AudioContext || self.webkitAudioContext; if (!AC) return false;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; master.connect(lim); lim.connect(ctx.destination);
    low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 500; low.Q.value = .4; low.connect(master);
    // a plain hall: decaying noise
    const len = ctx.sampleRate * 3.6 | 0, ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    wet = ctx.createConvolver(); wet.buffer = ir; const wg = ctx.createGain(); wg.gain.value = .34; low.connect(wet); wet.connect(wg); wg.connect(master);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; hiss = nb;
    for (const [mul, amp] of [[1, 1], [1.4983, .42]]) for (let i = 0; i < OCT; i++) for (const side of [-1, 1]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); g.gain.value = 0; o.type = 'sine'; o.detune.value = side * 4.5; o.connect(g);
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = side * .55; g.connect(p); p.connect(low); } else g.connect(low);
      o.start(); voices.push({ o, g, i, mul, amp, at: -1 });
    }
    return true;
  }
  function tick(dt) {
    if (!ctx || !on) return; const T = ctx.currentTime, e = 1 - Math.exp(-dt * 2.2);
    for (const k in now) now[k] += (want[k] - now[k]) * e; phase = (phase + now.rate * dt + OCT * 8) % OCT;
    low.frequency.setTargetAtTime(now.cut, T, .05); master.gain.setTargetAtTime(.20 * now.gain, T, .08);
    for (const v of voices) {
      const x = (v.i + phase) % OCT, f = BASE * v.mul * Math.pow(2, x), a = Math.pow(.5 - .5 * Math.cos(TAU * x / OCT), 1.7) * v.amp * Math.min(1, 260 / f) * .20;
      if (Math.abs(x - v.at) > OCT / 2) { v.o.frequency.setValueAtTime(f, T); v.g.gain.setValueAtTime(0, T); } else v.o.frequency.setTargetAtTime(f, T, .02);
      v.g.gain.setTargetAtTime(a, T, .03); v.at = x;
    }
  }
  /* A breath of filtered noise that crosses from one slide to the next. */
  function whoosh(dur = 2, v = 1) {
    if (!ctx || !on) return; const T = ctx.currentTime, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = hiss; s.loop = true; b.type = 'bandpass'; b.Q.value = .9;
    b.frequency.setValueAtTime(140, T); b.frequency.exponentialRampToValueAtTime(1500, T + dur * .5); b.frequency.exponentialRampToValueAtTime(240, T + dur);
    g.gain.setValueAtTime(.0001, T); g.gain.exponentialRampToValueAtTime(.16 * v, T + dur * .45); g.gain.exponentialRampToValueAtTime(.0001, T + dur); s.connect(b); b.connect(g); g.connect(master); g.connect(wet); s.start(T); s.stop(T + dur + .1);
  }
  async function toggle(state = !on) {
    if (state && !ctx && !build()) return false; on = state;
    try { if (on) await ctx.resume(); else { master.gain.setTargetAtTime(0, ctx.currentTime, .12); setTimeout(() => { if (!on && ctx) ctx.suspend(); }, 700); } } catch (e) { on = false; }
    return on;
  }
  return { toggle, tick, whoosh, set: o => Object.assign(want, o), jump: o => { Object.assign(want, o); Object.assign(now, o); }, get on() { return on; } };
})();
