/* Films the deck playing by itself, frame by frame, so nothing is ever dropped.
   node record.cjs plan  <page.html>                          how long it runs and when each slide comes up, as JSON
   node record.cjs film  <page.html> <from> <to> <out.mp4>    frames from..to-1, no sound
   node record.cjs still <page.html> <out folder> <frame,frame,...>
   SIZE=1920x1080 (what comes out), CHROME_ARGS (graphics flags), NVENC=1 (let an NVIDIA card write the pieces), QP or CRF (how closely) */
const { chromium } = (() => { for (const m of [process.env.PLAYWRIGHT, 'playwright-core', 'playwright']) try { if (m) return require(m); } catch (e) { /* try the next one */ } console.error('Needs playwright-core: install it, or set PLAYWRIGHT to its folder.'); process.exit(1); })();
const path = require('path'), fs = require('fs'), { spawn } = require('child_process');
const [what, page, ...rest] = process.argv.slice(2), [W, H] = (process.env.SIZE || '1920x1080').split('x').map(Number), VIEW = 1280; // laid out as on a 1280-pixel screen, so the small print is still readable in a video
const args = (process.env.CHROME_ARGS || (process.platform === 'darwin' ? '--use-angle=metal' : '--use-gl=angle --use-angle=gl-egl')).split(' ') /* on Linux, Vulkan now and then loses the canvas */.concat(['--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-color-profile=srgb']);

const CODEC = process.env.NVENC ? ['-c:v', 'h264_nvenc', '-preset', 'p2', '-rc', 'constqp', '-qp', process.env.QP || '15'] : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', process.env.CRF || '12', '-threads', '2']; // pieces are kept nearly as good as the pictures; make.sh packs them small at the end

// what the film adds to the page: no buttons, no key hints, a pointer to play with the flock, and an end
const film = () => {
  const s = document.createElement('style'); s.textContent = '#load { display: none !important; } #bar, #s-start .dim, #s-eye .src, .lang { visibility: hidden !important; } #hand { position: fixed; left: 0; top: 0; z-index: 30; width: 26px; height: 26px; opacity: 0; pointer-events: none; } #dark { position: fixed; inset: 0; background: #000; opacity: 0; z-index: 40; pointer-events: none; }'; document.head.append(s);
  const hand = document.createElement('div'), dark = document.createElement('div'); hand.id = 'hand'; dark.id = 'dark'; hand.innerHTML = '<svg viewBox="0 0 26 26"><path d="M4 2v18l4.7-4.4 3 7 3.5-1.5-3-6.8h6.5z" fill="#fff" stroke="#000" stroke-width="1.6" stroke-linejoin="round"/></svg>'; document.body.append(hand, dark);
  const root = document.documentElement, ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x), at = id => DECK.SL.findIndex(S => S.id === id), FLOCK = at('flock'), LAST = DECK.SL.length - 1;
  let on = -1, off = -1, gone = false, end = -1; self.FILM = { end: 0 };
  const point = (x, y) => dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse' }));
  VT.before = f => {
    const t = f / 60;
    if (DECK.at === FLOCK) {
      if (on < 0) on = t; if (DECK.step && off < 0) off = t;
      const u = t - on - 2.2, show = ease(u / .6) * (off > 0 ? 1 - ease((t - off - 11) / .8) : 1), x = innerWidth * (.66 + .21 * Math.sin(u * .83)), y = innerHeight * (.40 + .23 * Math.sin(u * 1.31 + .6));
      hand.style.transform = `translate(${x - 3}px,${y - 2}px)`; hand.style.opacity = show; if (show > .3) point(x, y);
    } else if (on > 0 && !gone) { gone = true; hand.style.opacity = 0; point(innerWidth / 2, innerHeight / 2); }
    root.classList.remove('live', 'idle');
    if (DECK.at === LAST) { if (end < 0) end = t; dark.style.opacity = ease((t - end - 12) / 2.2); FILM.end = Math.round((end + 14.6) * 60); }
  };
};

(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args }), cx = await b.newContext({ viewport: { width: VIEW, height: Math.round(VIEW * H / W) }, deviceScaleFactor: W / VIEW }), p = await cx.newPage();
  p.on('pageerror', e => { console.error('page error: ' + e); process.exit(1); }); await p.addInitScript({ path: path.join(__dirname, 'clock.js') });
  await p.goto(require('url').pathToFileURL(path.resolve(page)).href); await p.evaluate(() => VT.load()); await p.evaluate(() => document.querySelector('canvas').addEventListener('webglcontextlost', () => reportError(new Error('the canvas was lost')))); await p.evaluate(film); await p.keyboard.press('a'); // A: play by itself
  const cdp = await cx.newCDPSession(p); await cdp.send('Emulation.setDeviceMetricsOverride', { width: VIEW, height: Math.round(VIEW * H / W), deviceScaleFactor: W / VIEW, mobile: false }); // or the pictures come out at half size
  const shot = async (o = { format: 'jpeg', quality: 98 }) => Buffer.from((await cdp.send('Page.captureScreenshot', { ...o, optimizeForSpeed: true, clip: { x: 0, y: 0, width: VIEW, height: Math.round(VIEW * H / W), scale: 1 } })).data, 'base64');
  if (what === 'plan') {
    const plan = await p.evaluate(async () => { const out = []; let was = ''; for (let f = 0; f < 60 * 1500; f++) { await VT.skip(1); const k = DECK.at + '/' + DECK.step; if (k !== was) { was = k; out.push({ id: DECK.SL[DECK.at].id, step: DECK.step, from: f, title: DECK.SL[DECK.at].title }); } if (FILM.end && f >= FILM.end) break; } return { frames: FILM.end, slides: out }; });
    console.log(JSON.stringify(plan));
  } else if (what === 'still') {
    const [dir, list] = rest; fs.mkdirSync(dir, { recursive: true }); let f = 0;
    for (const n of list.split(',').map(Number).sort((a, c) => a - c)) { const near = Math.max(0, n - 2); if (near > f) { await p.evaluate(k => VT.skip(k), near - f); f = near; } while (f <= n) { await p.evaluate(() => VT.frame()); f++; } fs.writeFileSync(path.join(dir, String(n).padStart(5, '0') + '.png'), await shot({ format: 'png' })); }
  } else if (what === 'film') {
    const [from, to] = rest.map(Number), out = rest[2], t0 = Date.now(); if (from > 2) await p.evaluate(k => VT.skip(k), from - 2); for (let f = Math.max(0, from - 2); f < from; f++) { await p.evaluate(() => VT.frame()); await shot(); }
    const t1 = Date.now(), ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '60', '-i', '-', '-vf', 'setparams=range=pc:colorspace=bt470bg:color_primaries=bt709:color_trc=bt709,colorspace=space=bt709:range=tv:primaries=bt709:trc=bt709:format=yuv420p:fast=1', ...CODEC, '-g', '60', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-video_track_timescale', '15360', out + '.part.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((ok, no) => ff.on('close', c => c ? no(new Error('ffmpeg ' + c)) : ok()));
    for (let f = from; f < to; f++) { await p.evaluate(() => VT.frame()); if (!ff.stdin.write(await shot())) await new Promise(r => ff.stdin.once('drain', r)); }
    ff.stdin.end(); await done; fs.renameSync(out + '.part.mp4', out); console.log(`${path.basename(out)} ${to - from} frames, wound on in ${((t1 - t0) / 1000).toFixed(1)}s, filmed at ${((to - from) / (Date.now() - t1) * 1000).toFixed(1)} a second`);
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
