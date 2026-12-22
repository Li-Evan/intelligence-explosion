/* The deck's own sound for the whole film, worked out faster than it plays.
   node sound.cjs <page.html> <number of frames, from record.cjs plan> <out.wav> */
const { chromium } = (() => { for (const m of [process.env.PLAYWRIGHT, 'playwright-core', 'playwright']) try { if (m) return require(m); } catch (e) { /* try the next one */ } console.error('Needs playwright-core: install it, or set PLAYWRIGHT to its folder.'); process.exit(1); })();
const path = require('path'), fs = require('fs'), [page, frames, out] = process.argv.slice(2), RATE = 48000;

// The deck thinks it has an ordinary AudioContext. Its clock is the film's, and what it asks for is written down first and rendered afterwards.
const ears = ([seconds, RATE]) => {
  const real = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE), log = new Map(), P = AudioParam.prototype, set = P.setValueAtTime, STEP = 1 / 240;
  const note = (p, e) => { if (!log.has(p)) log.set(p, []); log.get(p).push(e); return p; };
  P.setValueAtTime = function (v, t) { return note(this, [t, v, 0]); }; P.setTargetAtTime = function (v, t, tau) { return note(this, [t, v, tau]); };
  self.AudioContext = function () { return new Proxy(real, { get: (o, k) => k === 'currentTime' ? VT.now / 1000 : k === 'resume' || k === 'suspend' ? async () => {} : typeof o[k] === 'function' ? o[k].bind(o) : o[k] }); };
  self.EARS = async () => {
    for (const [p, ev] of log) { // a knob turned on every frame becomes one long curve: thirty thousand little events on each of seventy knobs would take the browser for ever
      if (!ev.some(e => e[2])) { for (const [t, v] of ev) set.call(p, v, t); continue; }
      const n = Math.ceil(seconds / STEP), c = new Float32Array(n + 1); let x = p.value, aim = x, tau = 1, k = 0;
      for (let i = 0; i <= n; i++) { const t = i * STEP; x += (aim - x) * (1 - Math.exp(-STEP / tau)); while (k < ev.length && ev[k][0] <= t + 1e-6) { const [, v, s] = ev[k++]; aim = v; if (s) tau = s; else x = v; } c[i] = x; }
      p.setValueCurveAtTime(c, 0, n * STEP);
    }
    const b = await real.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2); let top = 0;
    for (let i = 0; i < L.length; i++) top = Math.max(top, Math.abs(L[i]), Math.abs(R[i])); const g = top > .98 ? .98 / top : 1;
    for (let i = 0; i < L.length; i++) { o[2 * i] = Math.round(L[i] * g * 32767); o[2 * i + 1] = Math.round(R[i] * g * 32767); }
    self.PCM = new Uint8Array(o.buffer); return [PCM.length, top];
  };
  self.EARS.part = i => { const u = PCM.subarray(i, i + 3e6); let s = ''; for (let j = 0; j < u.length; j += 32768) s += String.fromCharCode(...u.subarray(j, j + 32768)); return btoa(s); };
};

(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox', '--ignore-gpu-blocklist', ...(process.env.CHROME_ARGS || (process.platform === 'darwin' ? '--use-angle=metal' : '--use-gl=angle --use-angle=gl-egl')).split(' ')] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', e => { console.error('page error: ' + e); process.exit(1); }); await p.addInitScript({ path: path.join(__dirname, 'clock.js') }); await p.addInitScript(ears, [frames / 60, RATE]);
  await p.goto(require('url').pathToFileURL(path.resolve(page)).href); await p.evaluate(() => VT.load()); await p.keyboard.press('m'); await p.keyboard.press('a'); await p.evaluate(n => VT.skip(n), +frames);
  const [size, top] = await p.evaluate(() => EARS()), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + size, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(size, 40);
  const f = fs.openSync(out, 'w'); fs.writeSync(f, h); for (let i = 0; i < size; i += 3e6) fs.writeSync(f, Buffer.from(await p.evaluate(i => EARS.part(i), i), 'base64')); fs.closeSync(f); console.log(`${out}: ${(size / 4 / RATE).toFixed(1)} seconds, loudest point ${top.toFixed(3)}`); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
