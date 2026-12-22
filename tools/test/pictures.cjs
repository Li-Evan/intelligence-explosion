// node pictures.cjs outprefix width height '[["life",12],["horizon",8,1]]' [columns] [pixel ratio]   Photographs slides in a hidden Chrome and reports words that overlap (HIT) or leave the screen (OUT).
// Each entry is [slide, seconds to settle, step]. In front: LIVE=1 real time, CALM=1 LIVE=1 reduced motion, TOUCH=1 touch device, FRAMED=1 inside claude.ai, whose comment button lies over the bottom right corner. The contact sheet needs Python with Pillow.
const { chromium } = (() => { for (const m of [process.env.PLAYWRIGHT, 'playwright-core', 'playwright']) try { if (m) return require(m); } catch (e) { /* try the next one */ } console.error('Needs playwright-core: install it, or set PLAYWRIGHT to its folder.'); process.exit(1); })();
const URLB = process.env.DECK || require('url').pathToFileURL(require('path').join(__dirname, '../../index.html')).href;
const { execFileSync } = require('child_process'); const fs = require('fs'), path = require('path');
(async () => {
  const [,, out, W, H, spec, cols = '3', dpr = '1'] = process.argv; const L = JSON.parse(spec);
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist'] });
  const cx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr, reducedMotion: process.env.CALM ? 'reduce' : 'no-preference', hasTouch: !!process.env.TOUCH }); const p = await cx.newPage();
  p.on('console', m => { if (m.type() !== 'log') console.log('[console]', m.type(), m.text().slice(0, 700)); }); p.on('pageerror', e => console.log('[pageerror]', String(e.stack || e).slice(0, 900)));
  const t0 = Date.now(); await p.goto(URLB); await p.waitForFunction(() => self.DECK && DECK.at >= 0 && document.querySelector('#load.done'), null, { timeout: 30000 }); console.log('open ms', Date.now() - t0); if (!process.env.LIVE) await p.addStyleTag({ content: ':root:root *{transition:none!important}' });
  if (process.env.FRAMED) await p.evaluate(() => { document.documentElement.classList.add('infr'); const b = document.createElement('i'); b.id = 'viewer'; b.style.cssText = 'position:fixed;right:32px;bottom:14px;width:30px;height:30px;border-radius:6px;background:#eee;z-index:9'; document.body.append(b); });
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'deck-')), files = [];
  for (let i = 0; i < L.length; i++) {
    const [id, secs, step = 0, o = {}] = L[i];
    await p.evaluate(async ([id, secs, step, o]) => { const ix = q => DECK.SL.findIndex(s => s.id === q); DECK.run(); if (o.from) { await DECK.go(ix(o.from), { force: true }); DECK.settle(8); DECK.run(); }
      await DECK.go(ix(id), { force: true }); if (o.hold !== undefined) { DECK.hold(o.hold); return; } const pre = step ? Math.min(6, secs) : secs; DECK.settle(pre); for (let q = 0; q < step; q++) { DECK.next(); DECK.settle(o.after ?? 6); } }, [id, secs, step, o]);
    await p.waitForTimeout(process.env.LIVE ? 1900 : 60); await p.evaluate(() => { DECK.settle(0); }); const f = path.join(dir, i + '.png'); await p.screenshot({ path: f }); files.push(f);
    const bad = await p.evaluate(() => { const air0 = /^zh/.test(document.documentElement.lang) ? 0 : 5, W = innerWidth, H = innerHeight, S = DECK.SL[DECK.at], R = document.createRange(), out = [], vis = e => { for (let q = e; q && q !== document.body; q = q.parentElement) { const c = getComputedStyle(q); if (+c.opacity < .05 || c.visibility === 'hidden' || c.display === 'none') return false; } return true; };
      const box = e => { let l = 1e9, t = 1e9, r = -1e9, b = -1e9; const lines = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); while (w.nextNode()) { if (!w.currentNode.textContent.trim()) continue; R.selectNodeContents(w.currentNode); for (const q of R.getClientRects()) if (q.height > 2 && q.width > 1) { const k = e.matches('.big') ? q.height * .14 : 0; lines.push({ left: q.left, right: q.right, top: q.top + k, bottom: q.bottom - k }); l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom); } } const air = e.matches('.big') ? (b - t) * .14 : 0; return { left: l, top: t + air, right: r, bottom: b - air, width: r - l, lines }; }; // the words themselves, without the empty space around them
      const els = [...S.el.querySelectorAll('h1 span,h2 span,p,li,blockquote,.big,.knob,dt,dd,h3,.pin i'), ...document.querySelectorAll('#hud .l, #hud .r, #bar button, #rule em')].filter(vis).map(e => { const r = box(e); return { e, t: (e.className ? '.' + e.className + ' ' : '') + e.textContent.trim().slice(0, 28), r }; }).filter(o => o.r.width > 1);
      { const v = document.querySelector('#viewer'), q = v && v.getBoundingClientRect(); if (q) for (const o of els) if (o.r.right > q.left - 2 && o.r.bottom > q.top - 2 && o.r.top < q.bottom + 2 && o.r.left < q.right + 2) out.push('UNDER THE BUTTON ' + o.t); }
      for (const o of els) if (o.r.left < -1 || o.r.top < -1 || o.r.right > W + 1 || o.r.bottom > H + 1) out.push('OUT ' + o.t + ' ' + [o.r.left, o.r.top, o.r.right, o.r.bottom].map(Math.round));
      for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j]; if (a.e.contains(b.e) || b.e.contains(a.e)) continue; let x = 0, y = 0; for (const c of a.r.lines) for (const d of b.r.lines) { const X = Math.min(c.right, d.right) - Math.max(c.left, d.left), Y = Math.min(c.bottom, d.bottom) - Math.max(c.top, d.top); if (X > 3 && Y > air0 && X * Y > x * y) { x = X; y = Y; } } if (x > 3 && !(a.e.tagName === 'SPAN' && b.e.tagName === 'SPAN' && a.e.parentElement === b.e.parentElement)) out.push('HIT ' + a.t + ' | ' + b.t + ' ' + Math.round(x) + 'x' + Math.round(y)); }
      return S.id + '/' + DECK.step + (out.length ? ' ' + out.join(' ; ') : ' ok'); }); console.log(bad);
  }
  await b.close(); const c = Math.min(+cols, L.length);
  execFileSync('python3', ['-c', `
import sys
from PIL import Image
fs=sys.argv[3:]; c=int(sys.argv[2]); ims=[Image.open(f).convert('RGB') for f in fs]; w,h=ims[0].size; r=-(-len(ims)//c)
s=Image.new('RGB',(c*w+(c-1)*6,r*h+(r-1)*6),(128,128,128))
for i,m in enumerate(ims): s.paste(m,((i%c)*(w+6),(i//c)*(h+6)))
s.save(sys.argv[1])`, out + '.png', String(c), ...files]);
  console.log('saved', out + '.png', 'tiles', dir);
})().catch(e => { console.error(String(e).slice(0, 1500)); process.exit(1); });
