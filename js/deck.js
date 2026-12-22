/* The deck: which arrangement each slide asks for, how one becomes the next, and everything you can press. */
(() => {
  'use strict';
  const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
  const root = document.documentElement, body = document.body, sky = $('#sky'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  if (self !== top) root.classList.add('infr'); // inside another page the keyboard only works after a click, and the first slide says so
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, wave = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const linear = x => x, soft = x => x * x * (3 - 2 * x), out = x => 1 - Math.pow(1 - x, 3), both = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const YEAR = 1, DAY = YEAR / 365.25, SEC = DAY / 86400, BANG = 13.787e9, D = self.DATA, num = n => n.toLocaleString('en-US');
  // every word this file puts on screen. A page in another language sets self.WORDS before it (js/zh.js does)
  const TXT = Object.assign({ glue: ' ', day: d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }),
    mark: (q, past, end) => ({ 1: 'one', 1000: 'a thousand', 1e6: 'a million', 1e9: 'a billion' })[q] + (end ? past ? ' years ago' : ' years on' : ''), page: (n, all) => `${n} of ${all}`, told: (n, all, title) => `${n} of ${all}. ${title}`,
    same: 'Every doubling takes the same three months. Fast, but steady.', slower: pc => `Each doubling takes ${pc}% longer than the last. The loop fades.`, faster: (pc, y) => `Each doubling takes ${pc}% less time than the last. All of them, for ever, fit into ${y < 1 ? Math.round(y * 12) + ' months' : y.toFixed(1) + ' years'}.`,
    unit: (u, n) => ['day', 'hour', 'minute', 'second'][u] + (n === 1 ? '' : 's'), left: u => u[0].toUpperCase() + u.slice(1) + ' left', next: 'The next year of progress takes', play: 'Play', pause: 'Pause' }, self.WORDS);

  /* ---------------------------------------------------------------- slides
     t: the stretch of time covered, in years from now. style/dur/...: how the points travel from the slide before.
     enter runs as the slide opens, step whenever something is revealed, tick on every frame. */
  const SL = [
    { id: 'start', scene: 'fireball', t: [-BANG, 0], fg: '#fff', dwell: 9, enter(k, first) { if (first) { k.r = .02; to(k, 'r', .92, 3.4, out); } } },
    { id: 'cosmos', scene: 'cosmos', t: [-BANG, -3.5e9], fg: '#fff', dwell: 10, tr: { style: 1, dur: 3.6, amp: .3, heat: 1.6, c: [0, 0, 0] } },
    { id: 'life', scene: 'life', t: [-3.5e9, -5.4e8], fg: '#fff', dwell: 17, tr: { style: 2, dur: 2.8, amp: .3, c: [-.46, 0, .63] },
      tick(k, s) { let u = Math.max(0, s - 3.4), g = 0; for (; g < 18; g++) { const d = 1.15 * Math.pow(.93, g); if (u < d) { g += u / d; break; } u -= d; } k.gen = Math.min(17.999, g); live('cells', num(2 ** Math.round(Math.min(18, g)))); } },
    { id: 'nerves', scene: 'nerves', t: [-5.4e8, -7e6], fg: '#fff', dwell: 11, hush: .88, tr: { style: 0, dur: 2.8, amp: .7, spread: .9 } },
    { id: 'brains', scene: 'brains', t: [-7e6, -12000], fg: '#fff', dwell: 11, tr: { style: 3, dur: 2.8 }, enter(k) { k.act = 0; to(k, 'act', 1, 4, soft, 2.6); } },
    { id: 'earth', scene: 'earth', t: [-12000, -266], fg: '#fff', dwell: 11, tr: { style: 5, dur: 2.8, amp: .3 }, enter(k) { k.on = 0; to(k, 'on', .80, 9, soft, 1.2); }, step(n, k) { if (n) to(k, 'on', 1.12, 2.2, out); } },
    { id: 'tape', scene: 'tape', t: [-266, -61], fg: '#fff', dwell: 16, hush: .84, tr: { style: 4, dur: 2.5, amp: .4 } },
    { id: 'models', scene: 'models', t: [-76.5, 0], fg: '#fff', dwell: 13, tr: { style: 6, dur: 2.6, amp: .2 }, enter(k) { k.t = 0; to(k, 't', 1, 6.5, soft, 1.0); } },
    { id: 'horizon', scene: 'horizon', t: [-7.85, 0], fg: '#fff', dwell: 10, tr: { style: 4, dur: 2.2, amp: .3 }, enter(k) { k.t = 0; k.lin = 0; to(k, 't', 1, 4.5, soft, .9); }, step(n, k) { to(k, 'lin', n ? 1 : 0, 2.8, both); } },
    { id: 'racks', scene: 'racks', t: [-4.06, 0], fg: '#1c0400', dwell: 12, tr: { style: 2, dur: 2.6, amp: .3, c: [1.58, .74, 0] } },
    { id: 'code', scene: 'code', t: [-.864, 0], fg: '#1c0500', dwell: 17, hush: .8, tr: { style: 0, dur: 2.4, amp: .45 }, enter(k) { k.share = 0; },
      tick(k, s) { const C = D.code, n = C.day.length - 1, u = clamp((s - 2.4) / 11), j = Math.min(n, Math.floor(u * n)); let p = 0, m = 0; for (let i = Math.max(0, j - 3); i <= Math.min(n, j + 3); i++) { p += C.pct[i]; m++; } p = u >= 1 ? C.pct[n] : p / m; k.share = p / 100;
        live('share', Math.round(p) + '%'); live('day', TXT.day(new Date(Date.parse(C.d0) + C.day[j] * 864e5))); } },
    { id: 'spiral', scene: 'spiral', t: [-.3, 0], fg: '#1c0600', dwell: 14, tr: { style: 5, dur: 2.6, amp: .3 }, tick(k, s, dt) { coil(k, dt); } },
    { id: 'zeta', scene: 'zeta', t: [-32 * DAY, 0], fg: '#200700', dwell: 15, tr: { style: 0, dur: 2.8, amp: .5 }, enter(k) { k.rise = 0; to(k, 'rise', 1, 4.5, soft, 1.5); } },
    { id: 'curve', scene: 'curve', t: [0, 0], fg: '#200800', dwell: 16, tr: { style: 0, dur: 2.4, amp: .4 }, enter() { R.show = calm.matches ? 99 : 0; setR(.5); }, tick(k, s, dt) { if (R.show < 11) { R.show += dt; const q = R.show - 1.6; if (q > 0) setR(q < 1.8 ? lerp(.5, .37, soft(q / 1.8)) : q < 2.8 ? .37 : q < 5.6 ? lerp(.37, .60, both((q - 2.8) / 2.8)) : q < 7 ? .60 : lerp(.60, .5, both(clamp((q - 7) / 1.8)))); } } },
    { id: 'gates', scene: 'gates', t: [0, 0], fg: '#210900', dwell: 16, tr: { style: 4, dur: 2.4, amp: .3 }, enter(k) { k.sq = 0; to(k, 'sq', 1, 2, both, 1.4); } },
    { id: 'ignition', scene: 'ignition', t: [0, 2], fg: '#1c0600', dwell: 9, tr: { style: 5, dur: 2.6, amp: .3 }, enter() { fire.t = -1; fire.lit = false; }, step(n) { fire.t = n ? 0 : -1; fire.lit = false; root.classList.toggle('burn', !!n); if (!n) { const S = SL[at]; mood(); $('#when').textContent = S.el.dataset.when; $('#spanText').textContent = S.el.dataset.span; mark(S.t[0], S.t[1]); } }, tick: burn },
    { id: 'white', scene: 'white', t: [0, 0], fg: '#0b1020', type: [50, 420], dwell: 9, tr: { style: 2, dur: 2.2, amp: 0, c: [0, -.42, 0], late: 1.5 } },
    { id: 'river', scene: 'river', t: [0, SEC], fg: '#08163f', dwell: 14, hush: .82, you: [1, 0], tr: { style: 4, dur: 2.4, amp: .3 } },
    { id: 'century', scene: 'century', t: [0, 10], fg: '#08163f', dwell: 10, hush: .16, tr: { style: 6, dur: 2.6, amp: .2 }, step(n, k, now) { if (now) { k.sq = k.zm = 1; return; } to(k, 'sq', n ? 1 : 0, 2.2, linear, n ? 0 : .5); to(k, 'zm', n ? 1 : 0, n ? 1.9 : .9, linear, n ? 2.5 : 0); } },
    { id: 'pore', scene: 'pore', t: [0, 10], fg: '#071338', dwell: 15, tr: { style: 2, dur: 2.8, amp: .3, c: [-.7, -.2, 0] } },
    { id: 'robots', scene: 'robots', t: [0, 10], fg: '#061034', dwell: 16, tr: { style: 3, dur: 2.8, amp: .3 }, tick(k, s) { const u = Math.max(0, s - 2.6), g = Math.min(10, -Math.log(Math.max(1e-3, 1 - u * .1054 / .95)) / .1054); k.gen = Math.min(9.999, g); live('arms', num(2 ** Math.round(g))); } },
    { id: 'sun', scene: 'sun', t: [0, 44], fg: '#fff', dwell: 13, tr: { style: 3, dur: 3, amp: .3 }, tick(k, s) { const u = clamp((s - 2) / 9.5); k.on = u < .35 ? u / .35 * 30 : 30 + 14.1 * (u - .35) / .65; live('dbl', String(clamp(Math.round(k.on), 1, 44))); } },
    { id: 'reach', scene: 'reach', t: [0, 2e5], fg: '#fff', dwell: 15, hush: .72, tr: { style: 3, dur: 3.2, amp: .3 }, enter(k) { k.life = 0; to(k, 'life', 1, 16, soft, 3); } },
    { id: 'hourglass', scene: 'hourglass', t: [-BANG, BANG], fg: '#fff', dwell: 12, tr: { style: 5, dur: 3, amp: .3 } },
    { id: 'flock', scene: 'flock', t: [-.45, -.436], fg: '#fff', dwell: 13, hush: .86, tr: { style: 1, dur: 3.2, amp: .4, heat: 1.2, c: [0, 0, 0] }, enter() { fly.free = 0; }, step(n) { fly.free = n; }, tick: flock },
    { id: 'ledger', scene: 'ledger', t: [-.97, .03], fg: '#fff', dwell: 15, tr: { style: 6, dur: 2.8, amp: .3 }, enter(k) { k.out = 0; to(k, 'out', 1, 3.4, linear, 3); } },
    { id: 'replay', scene: 'again-cosmos', t: [-BANG, 0], fg: '#fff', dwell: 20, hush: .86, you: [1, 1], tr: { style: 0, dur: 1.8, amp: .4 }, enter() { reel.n = 0; reel.t = 0; }, tick: replay },
    { id: 'eye', scene: 'eye', t: [0, 0], fg: '#fff', type: [100, 520], dwell: 1e9, you: [1, 0], tr: { style: 5, dur: 3.2, amp: .4 }, enter(k) { k.pupil = .46; to(k, 'pupil', .30, 5, soft, 2); } },
  ];
  const all = [...SCENES, ...REPLAY], sceneBy = id => all.find(s => s.id === id);

  /* playing by itself waits for the reader: seven characters of Chinese or four words of English a second */
  const load = (S, n) => { const w = document.createTreeWalker(S.el, NodeFilter.SHOW_TEXT); let u = 0; for (let e; (e = w.nextNode());) { const p = e.parentElement, s = p.closest('[data-step]'); if (p.closest('aside, .src, .nogl, .keys, .touch, output') || (s ? +s.dataset.step : 0) !== n) continue; u += (e.data.match(/[\u3400-\u9fff]/g) || []).length + 1.75 * (e.data.match(/[A-Za-z\d][\w.,%’'-]*/g) || []).length; } return u / 7 + 2; };

  /* letters: wide and light where a slide covers billions of years, narrow and heavy where it covers days */
  SL.forEach((S, i) => {
    S.el = $('#s-' + S.id); S.sc = sceneBy(S.scene); S.ix = i; S.steps = Math.max(0, ...$$('[data-step]', S.el).map(e => +e.dataset.step)); S.read = Array.from({ length: S.steps + 1 }, (_, n) => load(S, n));
    const span = Math.abs(S.t[1] - S.t[0]) || 1e-9, f = clamp((Math.log10(span) + 1) / 11), [w, wt] = S.type || [50 + 100 * f, 150 + 680 * (1 - f)];
    S.el.style.color = S.fg; S.el.style.setProperty('--W', w.toFixed(1)); S.el.style.setProperty('--wt', wt.toFixed(0)); 
    $$('h1 > span, h2 > span', S.el).forEach(e => e.style.setProperty('--i', [...e.parentNode.children].indexOf(e))); $$('.b > p, .b > div > p', S.el).forEach(e => { if (!e.style.getPropertyValue('--i')) e.style.setProperty('--i', 2 + 3 * [...e.parentNode.children].indexOf(e)); });
    S.live = {}; $$('[data-live]', S.el).forEach(e => S.live[e.dataset.live] = e); S.pins = $$('.pin', S.el).map(e => ({ e, q: e.dataset.pin.split(' '), w: +e.dataset.w || 0 })); S.title = $$('span', $('h1, h2', S.el)).map(e => e.textContent).join(TXT.glue);
  });

  /* ---------------------------------------------------------------- state */
  let E = null, at = -1, step = 0, A = null, B = null, tr = null, since = 0, clock = 0, flash = 0, auto = false, wait = 0, turn = 0, opened = false; const tweens = [], seen = new Set();
  const to = (o, k, v, dur, ease = soft, delay = 0) => { for (let i = tweens.length; i--;) if (tweens[i].o === o && tweens[i].k === k) tweens.splice(i, 1); if (calm.matches) { dur = Math.min(dur, .6); delay = Math.min(delay, .3); } tweens.push({ o, k, a: null, v, dur, ease, delay, t: 0 }); };
  const live = (n, s) => { const e = SL[at].live[n]; if (e && e.textContent !== s) e.textContent = s; };
  const inst = (s, k) => ({ s, k: Object.assign({}, s.k, k), t: 0 });

  /* ---------------------------------------------------------------- arrangements, built off the main thread */
  const F = shapesFactory(), b64 = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
  const FD = { models: D.models, metr: D.metr, share: D.share, century: D.century,
    brain: { n: D.brain.n, scale: D.brain.scale, p: b64(D.brain.p, Int16Array), s: b64(D.brain.s, Uint8Array), nrm: b64(D.brain.nrm, Int8Array) },
    earth: { n: D.earth.n, nl: D.earth.nl, city: b64(D.earth.city, Int16Array), bright: b64(D.earth.bright, Uint8Array), land: b64(D.earth.land, Int16Array) },
    pore: { scale: D.pore.scale, dilated: b64(D.pore.dilated, Int16Array), constricted: b64(D.pore.constricted, Int16Array), group: b64(D.pore.group, Uint8Array) } };
  Object.assign(F.D, FD);
  const small = (navigator.deviceMemory || 8) <= 4 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent), made = new Map(); let hand = null;
  try {
    hand = new Worker(URL.createObjectURL(new Blob([`const F=(${shapesFactory})();onmessage=e=>{const m=e.data;if(m.D){Object.assign(F.D,m.D);return}const g=F.S[m.shape]();postMessage({shape:m.shape,g},[g.p.buffer,g.a.buffer].concat(g.x?[g.x.buffer]:[]))}`], { type: 'text/javascript' })));
    hand.onmessage = e => { const w = made.get(e.data.shape); if (w) w.done(e.data.g); }; hand.onerror = () => { hand = null; for (const [n, w] of made) if (!w.ok) w.done(F.S[n]()); }; hand.postMessage({ D: FD });
  } catch (e) { hand = null; }
  function need(shape) {
    let w = made.get(shape); if (w) return w.p; w = { ok: false }; w.p = new Promise(r => { w.done = g => { if (w.ok) return; w.ok = true; if (E) E.upload(shape, g); r(); }; }); made.set(shape, w);
    if (hand) hand.postMessage({ shape }); else setTimeout(() => w.done(F.S[shape]()), 0); return w.p;
  }
  async function stock() { // what comes next first, then the rest; phones keep only the neighbours
    const mine = ++turn, near = [0, 1, -1, 2, -2].map(d => SL[at + d]).filter(Boolean).map(S => S.sc.shape); if (SL[at].id === 'replay' || (SL[at + 1] || {}).id === 'replay') near.push(...REPLAY.map(s => s.shape).slice(0, small ? 2 : 99));
    if (small && !tr) { const keep = new Set(near); if (A) keep.add(A.s.shape); for (const n of [...made.keys()]) if (!keep.has(n) && made.get(n).ok) made.delete(n); E.evict(keep); }
    for (const n of small ? near : [...near, ...SL.map(S => S.sc.shape)]) { if (mine !== turn) return; if (!made.has(n)) { await need(n); await new Promise(r => setTimeout(r, 40)); } }
  }

  /* ---------------------------------------------------------------- moving between arrangements */
  const Z4 = [0, 0, 0, 0], ptr = { x: 0, y: 0, sx: 0, sy: 0, s: 0, last: -9 };
  const camOf = s => { const a = innerWidth / innerHeight, c = s.cam, p = a < 1, short = p ? clamp((a - .5) * 14) * clamp((.72 - a) * 14) : 0, tiny = !p && innerHeight <= 460 && c.low, low = tiny || !p && innerHeight <= 560 && c.mid, z = p ? (c.pz < 0 ? -c.pz : c.pz * Math.max(1, 1.05 / a) * (1 + Math.max(0, a - .62) * .8 + (c.tab || 0) * Math.max(0, a - .75) * 2.4 + (c.small || 0) * short)) : Math.max(1, (tiny ? 2.1 : c.wide ? 1.7778 : 1.6) / a) * (low ? low[2] : 1), sh = p ? [c.ps[0] + (c.tab || 0) * Math.max(0, a - .62) * .6, c.ps[1] + (c.up || 0) * short + (c.lift || 0) * clamp((a - .62) * 10)] : low || c.s; return { eye: c.a.map((v, i) => v + (c.e[i] - v) * z), at: c.a, fov: p ? c.pf : c.f, sx: sh[0] * (p || low || c.wide ? 1 : 1 + Math.max(0, 1.6 - a) * .5), sy: sh[1] }; };
  const pose = a => ({ s: a.s, t: a.t, k0: a.s.k0(a.k), k1: a.s.k1 ? a.s.k1(a.k) : Z4, cam: a.cam || camOf(a.s), look: a.look });
  const frame = () => { const still = calm.matches || SL[at].id === 'flock'; return { a: pose(A), b: B ? pose(B) : null, p: tr ? tr.p : 0, style: tr ? tr.style : 0, spread: tr ? tr.spread : .8, amp: tr ? tr.amp : 0, heat: tr ? tr.heat : 0, c: tr ? tr.c : null, baked: A.baked, time: clock, flash, ptr: [ptr.sx, ptr.sy, still ? 0 : ptr.s], par: still ? null : [ptr.sx * .035, ptr.sy * .022], hush, you }; };
  function morph(s, k, d) {
    const next = inst(s, k);
    if (!A) { A = next; return next; }
    if (calm.matches) { body.style.background = s.bg; sky.style.transition = 'opacity .28s'; sky.style.opacity = 0; clearTimeout(morph.w); morph.w = setTimeout(() => { A = next; B = tr = null; sky.style.opacity = 1; }, 290); return next; }
    if (tr) { const b = E.bake(frame()); A = { s: tr.p > .5 ? B.s : A.s, k: tr.p > .5 ? B.k : A.k, t: 0, baked: b, look: E.cur.look, cam: E.cur.cam }; }
    B = next; tr = Object.assign({ p: 0, dur: 2.4, style: 0, spread: .8, amp: .35, heat: .5, c: [0, 0, 0] }, d); return next;
  }

  /* ---------------------------------------------------------------- the picture goes quiet behind words. Every slide's words are measured once per
     window size, in their final shape, and the light (or ink) behind them is turned down while they are up. */
  const you = { id: 0, on: 0, ring: 0 }; // one of the points, the same one everywhere, is you
  const hush = { q: new Float32Array(40), s: new Float32Array(10), want: [], on: 0 }, sheet = document.createRange();
  function measure(S) {
    if (S.size === innerWidth + 'x' + innerHeight) return S.boxes; S.size = innerWidth + 'x' + innerHeight; const c = S.el.classList, was = c.contains('on'); c.add('measure', 'on'); S.boxes = [];
    for (let n = 0; n <= S.steps; n++) { const list = []; for (const b of $$('.b, .gates, .fuse', S.el)) { let r = null; for (const e of $$('h1 span, h2 span, p, li, .big, blockquote, .knob, dt, dd, h3', b)) { const st = e.closest('[data-step]'), un = e.closest('[data-until]'); if (st && +st.dataset.step > n || un && +un.dataset.until <= n) continue; sheet.selectNodeContents(e); const k = sheet.getBoundingClientRect(); if (k.width < 2) continue; if (e.matches('h1 span, h2 span, .big')) { list.push([k.left, k.top + k.height * .12, k.right, k.bottom - k.height * .12]); continue; } r = r ? [Math.min(r[0], k.left), Math.min(r[1], k.top), Math.max(r[2], k.right), Math.max(r[3], k.bottom)] : [k.left, k.top, k.right, k.bottom]; } if (r) list.push(r); } S.boxes.push(list); }
    c.remove('measure'); if (!was) { c.remove('on'); void S.el.offsetWidth; } return S.boxes;
  }
  function quiet(S) { const W = innerWidth, H = innerHeight; S.el.style.setProperty('--hud', Math.ceil(H - $('#hud').getBoundingClientRect().top + Math.max(14, Math.min(W, H * 1.7778) * .014)) + 'px'); const L = measure(S)[step].map(r => [...r, W < H ? .82 : S.hush ?? .62]); while (L.length > 6) L.pop(); while (L.length < 6) L.push(null); { const k = $('#rule .now em').getBoundingClientRect(); L.push(k.width ? [k.left - 3, k.top - 2, k.right + 3, k.bottom + 2, .95] : null); } // 0 to 5 the slide's words, 6 the middle of the ruler, 7 and 8 its two ends, 9 the buttons
    for (const e of ['#hud .l', '#hud .r']) { let k = null; if ($(e).offsetWidth) for (const x of e.endsWith('r') ? [$(e)] : $(e).children) { sheet.selectNodeContents(x); const c = sheet.getBoundingClientRect(); if (c.width > 2) k = k ? [Math.min(k[0], c.left), Math.min(k[1], c.top), Math.max(k[2], c.right), Math.max(k[3], c.bottom), .965] : [c.left, c.top, c.right, c.bottom, .965]; } if (k && root.classList.contains('first') && e.endsWith('r')) { const q = rule.getBoundingClientRect(); k = [Math.min(k[0], W * .56), k[1], k[2], q.bottom + 12, .965]; } L.push(k); }
    { const k = $('#bar').getBoundingClientRect(); L.push([k.left, k.top + 8, k.right, k.bottom - 8, .95]); } hush.want = L.map(r => r && [(r[0] + r[2]) / 2 / W, 1 - (r[1] + r[3]) / 2 / H, (r[2] - r[0]) / 2 / W, (r[3] - r[1]) / 2 / H, r[4]]); }
  function lull(dt) { const S = SL[at], due = calm.matches ? 0 : S.due - .1, e = 1 - Math.exp(-dt * (since < due ? 9 : 4.5)); if (since < due) { for (let i = 0; i < 10; i++) hush.s[i] -= hush.s[i] * e; hush.on = 0; return; }
    for (let i = 0; i < 10; i++) { const w = hush.want[i]; if (!w) { hush.s[i] -= hush.s[i] * e; continue; } const j = hush.on ? e : 1; for (let k = 0; k < 4; k++) hush.q[4 * i + k] += (w[k] - hush.q[4 * i + k]) * j; hush.s[i] += ((i === 9 && !root.classList.contains('live') ? 0 : w[4]) - hush.s[i]) * e; } hush.on = 1; }

  /* ---------------------------------------------------------------- the ruler: time from the Big Bang to now, and as far again */
  const place = t => .5 + .5 * Math.sign(t) * Math.log10(1 + Math.abs(t) / DAY) / Math.log10(1 + BANG / DAY), rule = $('#rule'), span = $('#span');
  for (const t of [-1e9, -1e6, -1000, -1, 1, 1000, 1e6, 1e9]) { const e = document.createElement('i'), n = document.createElement('em'), q = Math.abs(t), end = q === 1e9; n.textContent = TXT.mark(q, t < 0, end); if (end) n.className = 'end'; e.style.left = place(t) * 100 + '%'; e.append(n); rule.append(e); }
  const mark = (a, b, now) => { span.classList.toggle('live', !!now); const l = place(a) * 100, r = 100 - place(b) * 100; span.style.left = `calc(${l}% - ${l > 49.9 && l < 50.1 && r > 49.9 ? 1.5 : 0}px)`; span.style.right = r + '%'; };

  /* ---------------------------------------------------------------- going somewhere */
  function reveal(n) { step = n; const S = SL[at]; quiet(S); $$('[data-step]', S.el).forEach(e => e.classList.toggle('shown', +e.dataset.step <= n)); $$('[data-until]', S.el).forEach(e => e.classList.toggle('gone', +e.dataset.until <= n)); if (n) $('#tell').textContent = $$('[data-step]', S.el).filter(e => +e.dataset.step === n && !e.matches('.pin')).map(e => e.innerText).join(' '); }
  async function go(n, o = {}) {
    if (n < 0 || n >= SL.length || (n === at && !o.force)) return; const S = SL[n], back = n < at, far = Math.abs(n - at) > 1; go.want = n;
    if (E) { await need(S.sc.shape); if (go.want !== n) return; }
    const first = at < 0; if (!first) { const o = SL[at]; o.el.classList.add('bye'); o.el.classList.remove('on'); clearTimeout(o.bye); o.bye = setTimeout(() => o.el.classList.remove('bye'), 340); } clearTimeout(S.bye); S.el.classList.remove('bye'); at = n; since = 0; wait = 0; root.classList.toggle('first', !n); tweens.length = 0; root.classList.remove('burn');
    const d = back || far || !S.tr ? { style: 0, dur: back ? 1.1 : 1.8, amp: .3 } : S.tr; S.due = !E ? .1 : first ? .9 : d.late || d.dur * .46; S.el.style.setProperty('--at', S.due.toFixed(2) + 's'); S.el.classList.remove('up');
    if (E) { const me = morph(S.sc, {}, d); if (S.enter) S.enter(me.k, first); if (!first) SOUND.whoosh(d.dur, .5 + (d.heat || .4) * .5); S.me = me; } else { S.me = inst(S.sc, {}); if (S.enter) S.enter(S.me.k, first); }
    $('#when').textContent = S.el.dataset.when; $('#spanText').textContent = S.el.dataset.span; $('#src').innerHTML = $('.src', S.el).innerHTML; $$('a', $('#src')).forEach(a => { a.target = '_blank'; a.rel = 'noopener'; });
    reveal(0); if (o.step) { reveal(o.step); } if (S.step) S.step(step, S.me.k, !!o.step);
    S.el.classList.add('on'); body.style.color = S.fg; body.style.backgroundColor = E && !calm.matches ? '#000' : S.sc.bg;
    mark(S.t[0], S.t[1]); quiet(S); notes(); mood(); $('#tell').textContent = TXT.told(n + 1, SL.length, S.title); if (E) stock(); $$('#map ol button').forEach((b, i) => b.setAttribute('aria-current', i === n)); try { history.replaceState(null, '', '#' + S.id); } catch (e) { /* a sandbox may refuse */ }
  }
  function next() { const S = SL[at]; if (!S) return; if (S.id === 'ignition' && step === 1) return go(at + 1); if (step < S.steps) { S.el.classList.add('up'); reveal(step + 1); if (S.step) S.step(step, S.me.k); wait = 0; } else go(at + 1); }
  function prev() { const S = SL[at]; if (!S) return; if (step > 0) { S.el.classList.add('up'); reveal(step - 1); if (S.step) S.step(step, S.me.k); wait = 0; } else if (at > 0) go(at - 1, { step: SL[at - 1].id === 'ignition' ? 0 : SL[at - 1].steps }); }
  function mood() { const id = SL[at].id, w = SL.findIndex(S => S.id === 'white'), h = at < w ? at / w : 0; if (id === 'white') SOUND.jump({ gain: 0 }); else if (at < w) SOUND.set({ rate: .012 + .20 * h * h, cut: 420 + 3800 * h * h, gain: 1 }); else SOUND.set({ rate: -.03 + .03 * (at - w) / (SL.length - w), cut: 1500 - 900 * (at - w) / (SL.length - w), gain: .85 }); }

  /* ---------------------------------------------------------------- slide: one number
     Each doubling takes 2^(1/r - 1) times as long as the one before; the first takes three months. */
  const R = { r: 1, show: 0, tex: new Float32Array(4096), T0: .25, X: 4, Y: 24 }, knob = $('#r');
  function setR(v) {
    const r = R.r = 2 ** (4 * v - 2), f = 2 ** (1 / r - 1), T0 = R.T0, flat = Math.abs(f - 1) < 1e-4, C = R.tex; if (+knob.value !== v) knob.value = v;
    const doublings = t => flat ? t / T0 : (q => q <= 0 ? 1e3 : Math.log(q) / Math.log(f))(1 - t * (1 - f) / T0), when = d => flat ? d * T0 : T0 * (1 - f ** d) / (1 - f);
    const top = Math.min(R.Y, doublings(R.X)), P = []; let len = 0; for (let i = 0; i <= 500; i++) { const d = top * i / 500, x = when(d) / R.X, y = d / R.Y; if (i) { const q = P[i - 1]; len += Math.hypot((x - q[0]) * 2.08, (y - q[1]) * 1.62); } P.push([x, y, len]); }
    for (let j = 0, q = 0; j < 1024; j++) { const u = j / 1023, s = u * len; while (q < 499 && P[q + 1][2] < s) q++; const a = P[q], b = P[q + 1], w = b[2] > a[2] ? clamp((s - a[2]) / (b[2] - a[2])) : 0; C[4 * j] = clamp(doublings(u * R.X) / R.Y); C[4 * j + 2] = lerp(a[0], b[0], w); C[4 * j + 3] = lerp(a[1], b[1], w); }
    if (E && E.has('curve')) E.setExtra('curve', C); const all = T0 / (1 - f), pc = Math.round(Math.abs(1 - f) * 100);
    $('.knob output').textContent = r.toFixed(2); const say = pc < 1 ? TXT.same : f > 1 ? TXT.slower(pc) : TXT.faster(pc, all);
    const e = $('[data-live=r]'); if (e.textContent !== say) { e.textContent = say; knob.setAttribute('aria-valuetext', r.toFixed(2) + '. ' + say); }
  }
  knob.addEventListener('input', () => { R.show = 99; setR(+knob.value); }); knob.addEventListener('pointerdown', () => { R.show = 99; }); knob.addEventListener('pointerup', () => setTimeout(() => knob.blur(), 0));

  /* ---------------------------------------------------------------- slide: ignition. Two years of days; every year of progress takes half as long as the last.
     The clock runs true until four years are made. From there the picture zooms in by two at every step, or nobody could read it. */
  const fire = { t: -1, T: 10, hold: .36, z0: 0, w: -1, lit: false }, blocks = [];
  { const ol = $('.fuse ol'); for (let j = 0; j < 9; j++) { const li = document.createElement('li'); ol.append(li); blocks.push(li); } }
  const coil = (k, dt) => { if (calm.matches) return; k.z = Math.min(4, k.z + .055 * dt); k.ph += dt / 15 * 2 ** -k.z; };
  const spell = d => { for (const [u, n] of [1, 24, 1440, 86400].entries()) { const v = d * n; if (v >= 1.5) return [Math.round(v), TXT.unit(u, 2)]; if (v > .9 && v < 1.2) return [1, TXT.unit(u, 1)]; } return ['', '']; };
  function fuse(w) { // the ruler of what is left, zoomed in w times by two
    if (w === fire.w) return; fire.w = w; const n = Math.floor(w), f = w - n;
    blocks.forEach((li, j) => { const l = 1 - 2 ** (f - j), r = 1 - 2 ** (f - j - 1), q = Math.max(0, l), d = spell(365 / 2 ** (n + j)), s = j > 3 ? '' : n || !j ? d.join(' ').trim() : d[0] + ''; li.style.left = q * 100 + '%'; li.style.width = Math.max(0, r - q) * 100 + '%'; li.style.borderLeftColor = l < 0 ? 'transparent' : ''; li.style.color = l < 0 && r < .1 ? 'transparent' : ''; if (li.textContent !== s) li.textContent = s; });
  }
  function burn(k, s, dt) {
    const bar = SL[at].live.fuse; if (fire.t < 0) { bar.style.transform = 'scaleX(0)'; fuse(0); coil(k, dt); fire.z0 = k.z; return; }
    fire.t += dt; const true4 = fire.T * 15 / 16, z = fire.t < true4 ? -Math.log2(1 - fire.t / fire.T) : 4 + (fire.t - true4) / fire.hold, n = Math.floor(z), u = 1 - 2 ** -z, on = Math.max(0, z - 4), w = calm.matches ? 0 : on + 3 * soft(Math.min(1, on / 3));
    if (!calm.matches) k.z = fire.z0 + Math.min(z, 4) + on * .7; fuse(w); bar.style.transform = `scaleX(${1 - 2 ** (w - z)})`;
    const left = on ? spell(730 / 2 ** n) : [Math.ceil(730 * (1 - u)), TXT.unit(0, 2)]; live('made', on ? n + '' : z.toFixed(1)); live('left', left[0] + ''); live('unit', TXT.left(left[1]));
    $('#when').textContent = TXT.next; $('#spanText').textContent = spell(365 / 2 ** n).join(' '); mark(2 * u, 2, true);
    flash = .42 * u * u + .6 * wave((z - 12) / 13); const v = Math.min(1, z / 22); SOUND.jump({ rate: .2 + 2.6 * u * u * u + .3 * v, cut: 4200 + 4500 * u + 3000 * v, gain: 1 + .3 * u }); if (z >= 26) { fire.t = -1; fire.lit = true; flash = 1; go(at + 1); }
  }

  /* ---------------------------------------------------------------- slide: the flock. A trail of where the leader has been; the points fly along it. */
  const fly = { free: 0, x: [0, 0, 0], t: 0, tex: new Float32Array(4096), init: false }, path = (t, o) => { const wide = innerWidth > innerHeight; o[0] = wide ? .42 + .95 * Math.cos(t * .9) : 1.15 * Math.cos(t * .9); o[1] = wide ? .30 + .42 * Math.sin(t * 1.55) : .34 + .42 * Math.sin(t * 1.55); o[2] = .40 * Math.sin(t * .7); return o; };
  function flock(k, s, dt) {
    const T = fly.tex, x = fly.x, w = [0, 0, 0]; if (!fly.init) { for (let j = 0; j < 1024; j++) { path(-j / 1023 * 5, w); T.set(w, 4 * j); T[4 * j + 3] = 1; } path(0, x); fly.init = true; }
    fly.t += dt; path(fly.t, w); const a = innerWidth / innerHeight, c = camOf(SL[at].sc), h = Math.tan(c.fov * Math.PI / 360) * c.eye[2], px = ptr.x * h * a, py = ptr.y * h, on = clock - ptr.last < 2.5; let ease = 2.4;
    if (!fly.free) { if (on) { w[0] = px; w[1] = py; w[2] = .2 * Math.sin(fly.t * 1.3); ease = 7; } }
    else { path(fly.t * 1.25 + 2, w); w[0] *= 1.35; if (on) { const dx = w[0] - px, dy = w[1] - py, d = Math.hypot(dx, dy) + .01, f = Math.max(0, 1.15 - d); w[0] += dx / d * f; w[1] += dy / d * f; } ease = 3.4; }
    const m = clamp(Math.round(dt * 210), 1, 64), o = x.slice(), e = 1 - Math.exp(-dt * ease); for (let i = 0; i < 3; i++) x[i] += (w[i] - x[i]) * e; T.copyWithin(4 * m, 0, 4096 - 4 * m); for (let j = 0; j < m; j++) { const q = 1 - j / m; for (let i = 0; i < 3; i++) T[4 * j + i] = lerp(o[i], x[i], q); }
    if (E && E.has('flock')) E.setExtra('flock', T);
  }

  /* ---------------------------------------------------------------- slide: the same points, one picture after another */
  const reel = { n: 0, t: 0, how: [2, 0, 3, 5, 4, 0, 5, 3, 3, 0] };
  function replay(k, s, dt) { if (tr || calm.matches && (reel.t += dt) < 3) return; if (!calm.matches && (reel.t += dt) < (reel.n ? 1.0 : 1.8)) return; const n = (reel.n + 1) % REPLAY.length, sc = REPLAY[n]; if (!E || !E.has(sc.shape)) { if (E) need(sc.shape); return; } reel.t = 0; reel.n = n; const style = reel.how[n]; SL[at].me = morph(sc, {}, { style, dur: 1.5, amp: .35, heat: .8 }); }

  /* ---------------------------------------------------------------- words pinned to points */
  const H = D.metr, spot = {
    brain: q => +q[1] ? (innerWidth > 1.3 * innerHeight ? [2.0, .12, 0] : [.80, .80, 0]) : [-1.02, .42, 0], model: q => [((+q[1] - D.models.x0) / (D.models.x1 - D.models.x0) - .5) * 3.5, Math.log10(+q[2]) / D.models.y1 * 1.52 - .76, 0],
    hzlog: q => [q[2] ? (+q[2] - .5) * 3.5 : -1.78, (Math.log10(+q[1]) + 1.7) / 5.6 * 1.52 - .76, 0], hzlin: q => [q[2] ? (+q[2] - .5) * 3.5 : -1.78, +q[1] / 2400 * 1.52 - .76, 0], zeta: q => [0, -.007, .75 - (+q[1] - 9) / 111 * 9.2], decade: q => [(+q[1] - .5) * 3.5, -.62, 0],
    curve: q => [(+q[1] / R.X - .5) * 2.08, +q[2] / R.Y * 1.62 - .78, 0], river: () => [(innerWidth < innerHeight ? -.36 : -1.62) + .012 * SL[at].me.t, -.006, .05], century: q => { const e = D.century.rows[+q[1]]; return [(e[0] - .5) * 3.5, -.62 + e[2] + .075, 0]; },
  };
  function pins() { for (const p of SL[at].pins) { const w = E && E.project(spot[p.q[0]](p.q)); p.e.style.transform = w ? `translate(${(w[0] * innerWidth).toFixed(1)}px,${(w[1] * innerHeight).toFixed(1)}px)` : 'translate(-999px,0)'; if (w && p.w) { const o = spot[p.q[0]](p.q), z = E.project([o[0] + p.w, o[1], o[2]]); if (z) p.e.style.setProperty('--gw', ((z[0] - w[0]) * innerWidth).toFixed(0) + 'px'); } } }

  /* ---------------------------------------------------------------- every frame */
  let last = 0, born = performance.now(), scale = 1, pace = .016, late = 0, easy = 0, raised = -99, ceiling = 1;
  function fit() { if (!E) return; const d = Math.min(devicePixelRatio || 1, 2) * scale; let w = innerWidth * d, h = innerHeight * d; const over = Math.sqrt(w * h / 3.7e6); if (over > 1) { w /= over; h /= over; } E.size(Math.round(w), Math.round(h)); }
  function adapt(raw) { // fewer pixels only when it has been slow for a while; more again once it has been easy for longer
    if (raw > 1.5 || performance.now() - born < 3000) return; raw = Math.min(raw, .25); pace += (raw - pace) * .06; late = pace > .026 ? late + raw : 0; easy = pace < .0185 ? easy + raw : 0;
    if (late > 1.2 && scale > .45) { if (clock - raised < 8) ceiling = scale * .84; scale *= .84; late = 0; pace = .018; fit(); }
    else if (easy > 9 && scale < ceiling - .01) { scale = Math.min(ceiling, scale / .84); raised = clock; easy = 0; fit(); }
  }
  function tick(dt) {
    const S = SL[at]; since += dt; clock += dt; const pace = calm.matches ? .12 : 1; if (A) A.t += dt * pace; if (B) B.t += dt * pace;
    for (let i = tweens.length; i--;) { const w = tweens[i]; w.t += dt; if (w.t < w.delay) continue; if (w.a === null) w.a = w.o[w.k]; const u = clamp((w.t - w.delay) / w.dur); w.o[w.k] = w.a + (w.v - w.a) * w.ease(u); if (u >= 1) tweens.splice(i, 1); }
    { const m = S.you || [0, 0], e = 1 - Math.exp(-dt * 3); you.on += (m[0] - you.on) * e; you.ring += (m[1] - you.ring) * e; } lull(dt); if (S.tick) S.tick(S.me.k, since, dt); if (tr) { tr.p += dt / tr.dur; if (tr.p >= 1) { A = B; B = tr = null; if (small) stock(); } }
    if (!(S.id === 'ignition' && (fire.t >= 0 || fire.lit)) && flash > 0 && (S.id !== 'white' || !tr || tr.p > .7)) flash = Math.max(0, flash - dt * .9);
    const e = 1 - Math.exp(-dt * 5); ptr.sx += (ptr.x - ptr.sx) * e; ptr.sy += (ptr.y - ptr.sy) * e; ptr.s = Math.max(0, ptr.s - dt * .8);
    if (auto && opened) { wait += dt; if (wait > Math.max(S.dwell * (step ? .8 : 1), S.read[step] + (step ? .5 : S.due)) && !(S.id === 'ignition' && step)) { wait = 0; if (at === SL.length - 1) play(false); else next(); } }
  }
  function draw() { if (E && A) { E.render(frame()); pins(); } }
  function loop(now) { requestAnimationFrame(loop); if (document.hidden) { last = now; return; } const raw = (now - last) / 1000; last = now; if (at < 0 || loop.off) return; if (E) adapt(raw); const dt = clamp(raw, 0, .1); tick(dt); SOUND.tick(dt); draw(); }

  /* ---------------------------------------------------------------- panels and controls */
  let from = null; const panel = $('#notes'), map = $('#map'), bNotes = $('#bNotes'), bSound = $('#bSound'), bAuto = $('#bAuto');
  function notes() { const S = SL[at]; $('#notesTitle').textContent = TXT.page(at + 1, SL.length); const b = $('#notesBody'); b.innerHTML = $('aside', S.el).innerHTML; $$('a', b).forEach(a => { a.target = '_blank'; a.rel = 'noopener'; }); panel.scrollTop = 0; }
  const toggleNotes = (v = !panel.classList.contains('open')) => { if (v === panel.classList.contains('open')) return; const had = panel.contains(document.activeElement); panel.classList.toggle('open', v); bNotes.setAttribute('aria-pressed', v); if (v) panel.focus({ preventScroll: true }); else if (had) document.activeElement.blur(); }, toggleMap = (v = !map.classList.contains('open'), picked) => {
    if (v === map.classList.contains('open')) return; map.classList.toggle('open', v); for (const e of body.children) if (e !== map && e.tagName !== 'SCRIPT') e.inert = v;
    if (v) { from = document.activeElement; const b = $$('ol button', map)[at]; if (b) b.focus(); } else if (from && from !== body && !picked) from.focus({ preventScroll: true }); else document.activeElement.blur();
  };
  const play = (v = !auto) => { auto = v; wait = 0; bAuto.setAttribute('aria-pressed', v); bAuto.textContent = v ? TXT.pause : TXT.play; }, sound = async v => { const s = await SOUND.toggle(v); bSound.setAttribute('aria-pressed', s); if (s) mood(); };
  const full = async () => { if (!document.fullscreenEnabled) return; try { if (document.fullscreenElement) await document.exitFullscreen(); else await root.requestFullscreen(); } catch (e) { /* not allowed here */ } };
  SL.forEach((S, i) => { const li = document.createElement('li'), b = document.createElement('button'), h = document.createElement('span'), m = document.createElement('small'); b.type = 'button'; b.style.background = S.sc.bg; b.style.color = S.fg; $$('span', $('h1, h2', S.el)).forEach((e, k) => h.append(...(k ? [TXT.glue, document.createElement('wbr')] : []), e.textContent)); h.style.fontVariationSettings = `"wdth" ${S.el.style.getPropertyValue('--W')}, "wght" ${S.el.style.getPropertyValue('--wt')}`; m.textContent = S.el.dataset.span; b.append(h, m); b.onclick = () => { toggleMap(false, true); go(i); }; li.append(b); $('ol', map).append(li); });
  $('#bar').addEventListener('click', e => { if (e.detail) e.target.blur(); }, true); // a click must not leave the button waiting for the next Space
  $('#bPrev').onclick = prev; $('#bNext').onclick = next; $('#bMap').onclick = () => toggleMap(true); $('#mapClose').onclick = () => toggleMap(false); bNotes.onclick = () => toggleNotes(); $('#bClose').onclick = e => { toggleNotes(false); if (!e.detail) bNotes.focus({ preventScroll: true }); }; bSound.onclick = () => sound(); bAuto.onclick = () => play(); $('#bFull').onclick = full; if (!document.fullscreenEnabled) $('#bFull').remove();
  let pressed = 0; addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key, busy = map.classList.contains('open'), dial = document.activeElement === knob && SL[at].id === 'curve'; if (k === 'Tab') wake(); else if (!touch.matches && !own(document.activeElement)) root.classList.remove('live');
    if (k === 'Escape') { toggleMap(false); toggleNotes(false); return; }
    if (k === 'o' || k === 'O') { e.preventDefault(); return e.repeat || toggleMap(); } if (busy) return; if (panel.contains(document.activeElement) && /^(ArrowUp|ArrowDown|Home|End)$/.test(k)) return;
    if (dial && /^Arrow/.test(k)) { e.preventDefault(); R.show = 99; return setR(clamp(+knob.value + (/Right|Up/.test(k) ? 1 : -1) * (e.shiftKey ? .002 : .02))); } if (dial && /^(Home|End)$/.test(k)) return; if ((k === ' ' || k === 'Enter') && /^(BUTTON|A)$/.test(document.activeElement.tagName) && document.activeElement !== body) return;
    const act = { ArrowRight: next, ArrowDown: next, PageDown: next, ' ': next, Enter: next, ArrowLeft: prev, ArrowUp: prev, PageUp: prev, Backspace: prev, Home: () => go(0), End: () => go(SL.length - 1), n: toggleNotes, m: sound, a: play, f: full, h: () => root.classList.toggle('bare'), '?': toggleMap }[k.length === 1 ? k.toLowerCase() : k];
    if (act) { e.preventDefault(); if (e.repeat && performance.now() - pressed < 420) return; pressed = performance.now(); act(); }
  });
  let down = null; const own = t => t.closest('a, button, input, .knob, #notes, #map, #bar');
  addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') wake(); if (innerWidth <= 560 && panel.classList.contains('open') && !own(e.target)) return toggleNotes(false); down = e.isPrimary && !own(e.target) && e.button === 0 ? { x: e.clientX, y: e.clientY, t: e.timeStamp, touch: e.pointerType !== 'mouse' } : null; steer(e); });
  addEventListener('pointerup', e => { if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y, d = down, ms = e.timeStamp - d.t; down = null; if (d.touch && Math.abs(dx) > 45 && Math.abs(dx) > 1.4 * Math.abs(dy) && ms < (SL[at].id === 'flock' ? 450 : 1200)) return dx < 0 ? next() : prev(); if (Math.hypot(dx, dy) < 10 && ms < 600) { if (d.touch && e.clientX < innerWidth * .22) prev(); else next(); } });
  addEventListener('pointercancel', () => { down = null; });
  let idle = 0; const touch = matchMedia('(hover: none)'); function wake() { root.classList.add('live'); root.classList.remove('idle'); clearTimeout(idle); if (touch.matches) return; idle = setTimeout(() => { root.classList.remove('live'); root.classList.add('idle'); }, 2600); }
  function steer(e) { const x = e.clientX / innerWidth * 2 - 1, y = 1 - e.clientY / innerHeight * 2; ptr.s = Math.min(1, ptr.s + Math.hypot(x - ptr.x, y - ptr.y) * 5); ptr.x = x; ptr.y = y; ptr.last = clock; }
  addEventListener('pointermove', e => { steer(e); wake(); }, { passive: true }); addEventListener('resize', () => { fit(); if (at >= 0) quiet(SL[at]); }); if (document.fonts) document.fonts.addEventListener('loadingdone', () => { for (const S of SL) S.size = ''; if (at >= 0) quiet(SL[at]); }); addEventListener('hashchange', () => { const i = where(); if (i >= 0) go(i); });
  const where = () => { let h = location.hash.slice(1); try { h = decodeURIComponent(h); } catch (e) { return -1; } return SL.findIndex((S, i) => S.id === h || String(i + 1) === h); };

  /* ---------------------------------------------------------------- start */
  (async () => {
    try { E = ENGINE.create(sky, all, {}); if (E) await E.ready(); } catch (e) { console.warn('No 3D here, showing the words on plain colour.', e); E = null; }
    if (!E) root.classList.add('flat'); else { fit(); sky.addEventListener('webglcontextlost', e => { e.preventDefault(); E = A = B = tr = null; root.classList.add('flat'); body.style.backgroundColor = (SL[at] || SL[0]).sc.bg; });
      sky.addEventListener('webglcontextrestored', async () => { try { const G = ENGINE.create(sky, all, {}); if (!G) return; await G.ready(); E = G; } catch (e) { return; } made.clear(); fit(); await go(at, { force: true, step }); setR(+knob.value); root.classList.remove('flat'); }); }
    setR(.5); await go(Math.max(0, where())); requestAnimationFrame(t => { last = t; loop(t); $('#load').classList.add('done'); opened = true; }); wake();
  })();
  self.DECK = { go, next, prev, SL, tick, draw, frame, hold(p) { loop.off = true; if (tr) tr.p = p; draw(); }, pause() { loop.off = true; }, skip(d) { loop.off = true; const n = Math.max(1, Math.ceil(d * (tr ? tr.dur : 1) * 30)), w = d * (tr ? tr.dur : 1) / n; for (let i = 0; i < n; i++) tick(w); draw(); }, settle(s) { loop.off = true; const n = Math.round(s * 30); for (let i = 0; i < n; i++) { if (i === n - 45) draw(); tick(1 / 30); } draw(); }, run() { loop.off = false; }, get at() { return at; }, get step() { return step; }, get E() { return E; }, get scale() { return scale; }, get busy() { return !!tr; }, stock: () => made.size, hush, measure };
})();
