/* Where the 262,144 points go. Each function returns
     p: Float32Array(4N)  base position or path coordinates, meaning depends on the scene's GLSL
     a: Float32Array(4N)  tone (0..5 along the scene palette), size, glow, key   (some scenes store a normal here)
     x: optional extra float texture (xw by xh), e.g. a path, a curve or a tree of cell centres
   The whole factory runs inside a worker, so slides never stall while the next one is being built. */
function shapesFactory() {
  'use strict';
  const N = 262144, TAU = Math.PI * 2, D = {};
  const S = {};
  const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const gaussOf = r => () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(TAU * r());
  const mk = () => ({ p: new Float32Array(4 * N), a: new Float32Array(4 * N) });
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const lerp = (a, b, t) => a + (b - a) * t;

  /* Order points along a Morton curve so that neighbours in one picture stay neighbours in the next:
     transitions then move like flocks, not like fog. */
  function flockOrder(g, at) {
    const n = N, key = new Uint32Array(n), idx = new Uint32Array(n), xyz = new Float32Array(3 * n), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], v = [0, 0, 0];
    for (let i = 0; i < n; i++) { at(i, v); for (let k = 0; k < 3; k++) { const q = clamp(v[k], -6, 6); xyz[3 * i + k] = q; if (q < lo[k]) lo[k] = q; if (q > hi[k]) hi[k] = q; } idx[i] = i; }
    const spread = x => { x &= 1023; x = (x | x << 16) & 0x30000ff; x = (x | x << 8) & 0x300f00f; x = (x | x << 4) & 0x30c30c3; return (x | x << 2) & 0x9249249; };
    const s = [0, 1, 2].map(k => 1023 / Math.max(1e-6, hi[k] - lo[k]));
    for (let i = 0; i < n; i++) key[i] = spread((xyz[3 * i] - lo[0]) * s[0]) | spread((xyz[3 * i + 1] - lo[1]) * s[1]) << 1 | spread((xyz[3 * i + 2] - lo[2]) * s[2]) << 2;
    let a = idx, b = new Uint32Array(n);
    for (let sh = 0; sh < 32; sh += 8) { const c = new Uint32Array(257); for (let i = 0; i < n; i++) c[(key[a[i]] >>> sh & 255) + 1]++; for (let i = 0; i < 256; i++) c[i + 1] += c[i]; for (let i = 0; i < n; i++) b[c[key[a[i]] >>> sh & 255]++] = a[i];[a, b] = [b, a]; }
    const p = new Float32Array(4 * n), q = new Float32Array(4 * n);
    for (let i = 0; i < n; i++) { const j = a[i]; for (let k = 0; k < 4; k++) { p[4 * i + k] = g.p[4 * j + k]; q[4 * i + k] = g.a[4 * j + k]; } }
    g.p = p; g.a = q; return g;
  }
  const byXYZ = g => flockOrder(g, (i, v) => { v[0] = g.p[4 * i]; v[1] = g.p[4 * i + 1]; v[2] = g.p[4 * i + 2]; });
  const put = (g, i, x, y, z, w, t, s, l, k) => { const j = 4 * i; g.p[j] = x; g.p[j + 1] = y; g.p[j + 2] = z; g.p[j + 3] = w; g.a[j] = t; g.a[j + 1] = s; g.a[j + 2] = l; g.a[j + 3] = k; };
  const dirOf = (r, v) => { const z = r() * 2 - 1, f = r() * TAU, q = Math.sqrt(1 - z * z); v[0] = q * Math.cos(f); v[1] = z; v[2] = q * Math.sin(f); return v; };

  /* A nuclear fireball in its first millisecond, frozen. */
  S.fireball = () => {
    const g = mk(), r = rng(1965), v = [0, 0, 0], jets = [];
    for (let j = 0; j < 42; j++) { const f = r() * TAU, y = -1 + r() * 1.25, q = Math.sqrt(Math.max(0, 1 - y * y)); jets.push([q * Math.cos(f), y, q * Math.sin(f), .16 + .5 * Math.pow(r(), 2.2), .012 + .03 * r()]); }
    for (let i = 0; i < N; i++) {
      const u = r(); dirOf(r, v);
      if (u < .84) put(g, i, v[0], v[1], v[2], 1, 3, 1 + .5 * r(), 1, r());
      else if (u < .91) put(g, i, v[0], v[1], v[2], 1.01 + .25 * Math.pow(r(), 3.2), 2, .8, .32, r());
      else { const J = jets[r() * jets.length | 0], s = Math.pow(r(), 1.5), w = J[4] * (1 - s * .85) * Math.sqrt(r()), a = r() * TAU, k = .97 + s * J[3]; put(g, i, J[0] * k + v[0] * w, J[1] * k + v[1] * w, J[2] * k + v[2] * w, 10 + s, 3.4 - s * 2, .9, .85 * (1 - s * .7), r()); }
    }
    return byXYZ(g);
  };

  /* A barred spiral. p = radius, angle, height, kind. */
  S.galaxy = () => {
    const g = mk(), r = rng(138), n = gaussOf(r), far = [];
    for (let j = 0; j < 150; j++) { const v = dirOf(r, [0, 0, 0]), d = 5 + 5 * r(); far.push([v[0] * d, v[1] * d * .7, v[2] * d, .015 + .06 * r() * r(), r() * TAU, .2 + .8 * r()]); }
    for (let i = 0; i < N; i++) {
      const u = r();
      if (u < .80) {
        let R, th, off, tries = 0; const arm = r() < .80;
        do {
          R = .16 - Math.log(1 - r() * .975) * .42; if (R > 1.85) R = .3 + r() * 1.3;
          if (arm) { const m = r() < .82 ? (r() < .5 ? 0 : Math.PI) : (r() < .5 ? .5 : 1.5) * Math.PI; off = n() * (.13 + .10 / (R + .25)); th = m + Math.log(R / .22) * 2.55 + off; } else { off = 1; th = r() * TAU; }
          tries++;
        } while (arm && off > -.30 && off < -.12 && r() < .8 && tries < 5);
        const y = n() * .018 * (1.5 - R * .4), hot = arm && Math.abs(off) < .10 && r() < .10;
        put(g, i, R, th, y, 0, hot ? 1 : arm ? 2.6 + r() * 1.6 - R * .5 : 2, hot ? 1.7 + r() * 1.6 : .8 + Math.pow(r(), 8) * 3, hot ? 1.1 : (arm ? .60 : .22) * (.6 + r() * .8) * clamp(.25 + R * 1.1, .3, 1), r());
      } else if (u < .92) {
        const x = n() * .17, z = n() * .085, y = n() * .065, c = Math.cos(.5), s = Math.sin(.5), X = x * c - z * s, Z = x * s + z * c, R = Math.hypot(X, Z);
        put(g, i, R, Math.atan2(Z, X), y, 0, 4.2, .85, .26, r());
      } else if (u < .955) { const v = dirOf(r, [0, 0, 0]), R = .3 + 1.9 * Math.pow(r(), 1.6); put(g, i, R * Math.hypot(v[0], v[2]), Math.atan2(v[2], v[0]), v[1] * R * .8, 0, 2.5, .7, .3, r()); }
      else { const f = far[r() * far.length | 0], a = n() * f[3], b = n() * f[3] * f[5] * .5, c = Math.cos(f[4]), s = Math.sin(f[4]); put(g, i, f[0] + a * c - b * s, f[1] + a * s + b * c, f[2] + n() * f[3] * .4, 1, 2.4 + r(), 1.4, .5, r()); }
    }
    return flockOrder(g, (i, v) => { const R = g.p[4 * i], th = g.p[4 * i + 1]; if (g.p[4 * i + 3] > .5) { v[0] = R; v[1] = th; v[2] = g.p[4 * i + 2]; } else { v[0] = R * Math.cos(th); v[1] = g.p[4 * i + 2]; v[2] = R * Math.sin(th); } });
  };

  /* One ball of points, halved eighteen times. x holds the centre of every cell at every generation. */
  S.cells = () => {
    const g = mk(), r = rng(18), P = new Float32Array(3 * N), ix = new Uint32Array(N), T = new Float32Array(4 * 1024 * 512), v = [0, 0, 0];
    for (let i = 0; i < N; i++) { dirOf(r, v); const q = Math.cbrt(r()); P[3 * i] = v[0] * q; P[3 * i + 1] = v[1] * q; P[3 * i + 2] = v[2] * q; ix[i] = i; }
    const sel = (lo, hi, k, d) => { while (hi > lo) { const pv = P[3 * ix[(lo + hi) >> 1] + d]; let i = lo, j = hi; while (i <= j) { while (P[3 * ix[i] + d] < pv) i++; while (P[3 * ix[j] + d] > pv) j--; if (i <= j) { const t = ix[i]; ix[i] = ix[j]; ix[j] = t; i++; j--; } } if (k <= j) hi = j; else if (k >= i) lo = i; else break; } };
    for (let L = 0; L <= 18; L++) {
      const n = 1 << L, m = N >> L;
      for (let c = 0; c < n; c++) {
        let sx = 0, sy = 0, sz = 0, ax = 9, ay = 9, az = 9, bx = -9, by = -9, bz = -9;
        for (let i = c * m; i < (c + 1) * m; i++) { const j = 3 * ix[i], x = P[j], y = P[j + 1], z = P[j + 2]; sx += x; sy += y; sz += z; if (x < ax) ax = x; if (x > bx) bx = x; if (y < ay) ay = y; if (y > by) by = y; if (z < az) az = z; if (z > bz) bz = z; }
        const o = 4 * (n + c); T[o] = sx / m; T[o + 1] = sy / m; T[o + 2] = sz / m; T[o + 3] = 1;
        if (L < 18) { const ex = bx - ax, ey = by - ay, ez = bz - az, d = ex >= ey && ex >= ez ? 0 : ey >= ez ? 1 : 2; sel(c * m, (c + 1) * m - 1, c * m + (m >> 1), d); }
      }
    }
    for (let i = 0; i < N; i++) {
      dirOf(r, v); const u = r(); let q, tone, glow;
      if (u < .60) { q = 1 - .05 * r() * r(); tone = 3.2; glow = .75; } else if (u < .84) { q = .36 * Math.cbrt(r()); tone = 1.1; glow = 1; } else { q = Math.cbrt(r()) * .95; tone = 2.2; glow = .45; }
      put(g, i, v[0] * q, v[1] * q, v[2] * q, u < .60 ? 0 : u < .84 ? 1 : 2, tone, 1, glow, r());
    }
    g.x = T; g.xw = 1024; g.xh = 512; return g;
  };

  /* Pyramidal neurons in the manner of Cajal. p.w is distance along the fibre from the cell body. */
  S.neurons = () => {
    const g = mk(), r = rng(1888), n = gaussOf(r), seg = [], soma = [];
    const grow = (x, y, z, dx, dy, dz, len, rad, depth, dist, id, up) => {
      const steps = 7; let l = len / steps;
      for (let s = 0; s < steps; s++) {
        dx += n() * .13; dy += n() * .10 + up * .045; dz += n() * .13; const q = 1 / Math.hypot(dx, dy, dz); dx *= q; dy *= q; dz *= q;
        const X = x + dx * l, Y = y + dy * l, Z = z + dz * l, r1 = rad * .955; seg.push([x, y, z, X, Y, Z, rad, r1, dist, dist + l, id]); x = X; y = Y; z = Z; rad = r1; dist += l;
        if (depth > 0 && r() < .13) { const a = r() * TAU, w = .8; grow(x, y, z, dx + Math.cos(a) * w, dy + (r() - .3) * w, dz + Math.sin(a) * w, len * .55, rad * .62, depth - 2, dist, id, up * .6); }
      }
      if (depth > 0) for (let b = 0; b < 2; b++) { const a = r() * TAU, w = .42 + .3 * r(); grow(x, y, z, dx + Math.cos(a) * w, dy + (r() - .5) * w * .6, dz + Math.sin(a) * w, len * (.62 + .2 * r()), rad * .68, depth - 1, dist, id, up); }
    };
    const cells = 26;
    for (let c = 0; c < cells; c++) {
      const near = c < 4, x = near ? [-1.15, .55, 1.55, -.25][c] : (r() * 2 - 1) * 3.4, z = near ? [.55, .25, .75, -.2][c] : -.4 - 3.4 * Math.pow(r(), .8), y = near ? [-.42, -.62, -.2, -.35][c] : -1 + 1.5 * r(), s = near ? 1 : .8 + .4 * r();
      soma.push([x, y, z, .048 * s, c]);
      grow(x, y, z, n() * .06, 1, n() * .06, .62 * s, .017 * s, 4, 0, c, .5);
      const b = 5 + (r() * 3 | 0); for (let k = 0; k < b; k++) { const a = (k + r() * .6) / b * TAU; grow(x, y, z, Math.cos(a), -.15 - r() * .5, Math.sin(a), .26 * s, .010 * s, 3, 0, c, -.1); }
      grow(x, y, z, n() * .1, -1, n() * .1, .95 * s, .0055 * s, 1, 0, c, -.5);
    }
    const cum = new Float64Array(seg.length); let tot = 0; seg.forEach((s, i) => { tot += Math.hypot(s[3] - s[0], s[4] - s[1], s[5] - s[2]) * (.0045 + s[6]); cum[i] = tot; });
    const v = [0, 0, 0], ns = 9000;
    for (let i = 0; i < N; i++) {
      if (i < ns) { const c = soma[i % cells], q = Math.cbrt(.5 + .5 * r()) * c[3]; dirOf(r, v); const ta = v[1] > 0 ? 1 - v[1] * .55 : 1; put(g, i, c[0] + v[0] * q * ta, c[1] + v[1] * q * 1.7, c[2] + v[2] * q * ta, 0, 4, 1.1, .8, c[4]); continue; }
      const w = r() * tot; let lo = 0, hi = seg.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < w) lo = m + 1; else hi = m; }
      const s = seg[lo], t = r(), rad = lerp(s[6], s[7], t); dirOf(r, v); const spine = r() < .10 ? 1.9 : 1;
      put(g, i, lerp(s[0], s[3], t) + v[0] * rad * spine, lerp(s[1], s[4], t) + v[1] * rad * spine, lerp(s[2], s[5], t) + v[2] * rad * spine, lerp(s[8], s[9], t), 2.4, .85, .5, s[10]);
    }
    return byXYZ(g);
  };

  /* Two real cortical surfaces. One point stands for the same number of neurons in both. a = normal, fold depth. */
  S.brains = () => {
    const g = mk(), r = rng(86), n = gaussOf(r), B = D.brain, m = B.n, k = B.scale / 32767, hum = Math.round(N * 86 / (86 + 28)), sc = 1 / 88;
    for (let i = 0; i < N; i++) {
      const human = i < hum, j = i % m, j3 = 3 * j, jit = i < m ? 0 : .75; let x = B.p[j3] * k, y = B.p[j3 + 1] * k, z = B.p[j3 + 2] * k;
      const nx = B.nrm[j3] / 127, ny = B.nrm[j3 + 1] / 127, nz = B.nrm[j3 + 2] / 127;
      x += n() * jit; y += n() * jit; z += n() * jit;
      put(g, i, -y * sc, z * sc, -x * sc, human ? 1 : 0, -ny, nz, -nx, B.s[j] / 255);
    }
    return flockOrder(g, (i, v) => { const h = g.p[4 * i + 3]; v[0] = g.p[4 * i] * (h ? 1 : .66) + (h ? .7 : -1); v[1] = g.p[4 * i + 1]; v[2] = g.p[4 * i + 2]; });
  };

  /* Earth at night: every bright point sits where a NASA satellite recorded light. */
  S.earth = () => {
    const g = mk(), r = rng(12), n = gaussOf(r), E = D.earth, v = [0, 0, 0], nc = 158000, nl = 78000;
    const at = (lon, lat, R) => { const o = lon * Math.PI, a = lat * Math.PI / 2, c = Math.cos(a); v[0] = R * c * Math.sin(o); v[1] = R * Math.sin(a); v[2] = R * c * Math.cos(o); };
    for (let i = 0; i < N; i++) {
      if (i < nc) { const j = i % E.n, q = i < E.n ? 0 : .0011, b = E.bright[j] / 255; at(E.city[2 * j] / 32767 + n() * q, E.city[2 * j + 1] / 32767 + n() * q * 2, 1.001); put(g, i, v[0], v[1], v[2], 0, 2.2 + 2.8 * b, .72 + .9 * b * b, .28 + 1.15 * b, r()); }
      else if (i < nc + nl) { const j = (i - nc) % E.nl, q = i - nc < E.nl ? 0 : .003; at(E.land[2 * j] / 32767 + n() * q, E.land[2 * j + 1] / 32767 + n() * q * 2, 1); put(g, i, v[0], v[1], v[2], 1, .9, .9, .16, r()); }
      else { dirOf(r, v); const q = 1.004 + .05 * Math.pow(r(), 3); put(g, i, v[0] * q, v[1] * q, v[2] * q, 2, 1.2, .9, .22, r()); }
    }
    return byXYZ(g);
  };

  /* Five-hole paper tape, the medium Good read at Bletchley. The holes really spell the sentence (ITA2). */
  S.tape = () => {
    const g = mk(), r = rng(1941), T = { A: '11000', B: '10011', C: '01110', D: '10010', E: '10000', F: '10110', G: '01011', H: '00101', I: '01100', J: '11010', K: '11110', L: '01001', M: '00111', N: '00110', O: '00011', P: '01101', Q: '11101', R: '01010', S: '10100', T: '00001', U: '11100', V: '01111', W: '11001', X: '10111', Y: '10101', Z: '10001', ' ': '00100' };
    const msg = 'THE FIRST ULTRAINTELLIGENT MACHINE IS THE LAST INVENTION THAT MAN NEED EVER MAKE  ', C = msg.length, strips = 6, W = .5, pitch = .1 / .6875 * W, len = C * pitch, rh = .036 / .6875 * W, rs = .023 / .6875 * W;
    const row = [-.2, -.1, .1, .2, .3].map(q => (q - .05) / .6875 * W), holes = [];
    for (let c = 0; c < C; c++) { const code = T[msg[c]] || '00100'; for (let b = 0; b < 5; b++) if (code[b] === '1') holes.push([(c + .5) * pitch, row[b], rh]); holes.push([(c + .5) * pitch, -.05 / .6875 * W, rs]); }
    const per = Math.floor(N / strips), byCol = Array.from({ length: C }, () => []); holes.forEach(h => byCol[Math.floor(h[0] / pitch)].push(h));
    let area = 0; const cum = holes.map(h => area += h[2] * h[2]);
    for (let i = 0; i < N; i++) {
      const s = Math.min(strips - 1, Math.floor(i / per));
      if (r() < .54) { const w = r() * area; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < w) lo = m + 1; else hi = m; } const h = holes[lo], q = Math.sqrt(r()) * h[2] * .93, a = r() * TAU; put(g, i, (h[0] + q * Math.cos(a)) / len, h[1] + q * Math.sin(a), s, 1, 4.6, 1, 1, r()); }
      else { let x, y, ok; do { x = r() * len; y = r() < .16 ? (r() < .5 ? -1 : 1) * W * .5 * (1 - .012 * r()) : (r() - .5) * W; ok = byCol[Math.min(C - 1, Math.floor(x / pitch))].every(h => (x - h[0]) ** 2 + (y - h[1]) ** 2 > (h[2] * 1.15) ** 2); } while (!ok); put(g, i, x / len, y, s, 0, 1.9 + r(), .95, .40, r()); }
    }
    return g;
  };

  /* Every notable model with a known training run (Epoch AI). p.x = date 0..1, p.y = log FLOP 0..1. */
  S.models = () => {
    const g = mk(), r = rng(2012), M = D.models.rows, k = M.length, v = [0, 0, 0];
    for (let i = 0; i < N; i++) {
      const m = M[i % k], big = m[2], u = r();
      if (u < .62) { dirOf(r, v); const q = Math.cbrt(r()) * (big ? .021 : .0125); put(g, i, m[0], m[1], 0, 0, big ? 5 : 2.2 + m[1] * 1.3, .85, big ? .85 : .20, r()); g.a[4 * i + 3] = i % k; g.p[4 * i + 2] = q; }
      else { const f = Math.pow(r(), .55); put(g, i, m[0], m[1] * f, 0, 1, 1 + 2.2 * f, .8, (big ? .16 : .07) + (big ? .34 : .14) * f * f * f, i % k); }
    }
    return flockOrder(g, (i, q) => { q[0] = g.p[4 * i] * 3.2; q[1] = g.p[4 * i + 1] * 1.6; q[2] = g.p[4 * i + 3] * .1; });
  };

  /* METR time horizons. Each model is a vertical smear drawn from its own confidence interval. p.y = log10 minutes.
     Two rulers in two shades: the first test suite (dim) and the later pooled one (bright), with the trend of the later one only. */
  S.horizon = () => {
    const g = mk(), r = rng(2019), n = gaussOf(r), M = D.metr.rows, k = M.length, tr = D.metr.trend, b0 = D.metr.b0;
    for (let i = 0; i < N; i++) {
      const u = r();
      if (u < .84) { const m = M[i % k], z = n(), s = z < 0 ? (m[1] - m[2]) / 1.96 : (m[3] - m[1]) / 1.96, core = r() < .42, b = m[4]; put(g, i, m[0], core ? m[1] : m[1] + z * s, core ? Math.sqrt(r()) * .0135 : Math.abs(n()) * .0048, core ? 0 : 1, b ? (core ? 5 : 3) : (core ? 2.6 : 1.6), core ? .9 : .8, core ? .34 : .26, i % k); }
      else { const x = b0 + (1 - b0) * r(), y = tr[0] + tr[1] * x; put(g, i, x, y + n() * .012, 0, 2, 2.2, .75, .3, r()); }
    }
    return g;
  };

  /* A machine hall. z runs along the corridor and wraps. */
  S.racks = () => {
    const g = mk(), r = rng(700), n = gaussOf(r), Z = 18, pitch = .36, K = Z / pitch, kinds = [];
    for (let i = 0; i < K * 2 * 42; i++) kinds.push(r());
    for (let i = 0; i < N; i++) {
      const u = r(), side = r() < .5 ? -1 : 1;
      if (u < .76) {
        const b = r() * K | 0, unit = r() * 42 | 0, kd = kinds[(side > 0 ? K * 42 : 0) + b * 42 + unit]; let c, y = -.62 + (unit + .5) / 42 * 1.18, lit, tone, sz = 1;
        if (kd < .5) { c = (r() * 26 | 0) / 26; y += ((r() * 2 | 0) - .5) * .011; lit = .5; tone = 2.4; } else if (kd < .82) { c = (r() * 9 | 0) / 9 + .02; lit = 1.15; tone = 4; sz = 1.3; } else { c = r(); lit = .16; tone = 1.4; }
        put(g, i, side, y, -(b + .06 + c * .86) * pitch, unit + b * 42, tone, sz, lit, r());
      } else if (u < .86) { const b = r() * K | 0, e = r() < .5 ? .02 : .97; put(g, i, side, -.64 + r() * 1.22, -(b + e) * pitch, -1, 1.3, .8, .3, r()); }
      else if (u < .93) { put(g, i, (r() < .5 ? -1 : 1) * (.16 + .02 * r()) / .62, .80 + .004 * n(), -r() * Z, -2, 5, 1.1, .9, r()); }
      else put(g, i, (r() * 2 - 1), -.66, -r() * Z, -3, 1.6, .9, .25, r());
    }
    return flockOrder(g, (i, v) => { v[0] = g.p[4 * i] * .62; v[1] = g.p[4 * i + 1]; v[2] = g.p[4 * i + 2] * .25; });
  };

  /* Source code seen from far away, like an editor's minimap. a.w = the line's rank, evenly spread over 0..1:
     when the machine's share is q, lines ranked below q are the machine's. */
  S.code = () => {
    const g = mk(), r = rng(90), L = [], rows = 300; let ind = 0, run = 0;
    for (let k = 0; k < rows; k++) { if (run-- <= 0) { run = 6 + r() * 16; ind = 0; L.push(null); continue; } if (r() < .3) ind = clamp(ind + (r() < .52 ? 1 : -1), 0, 6); const toks = []; let x = ind * 4; const t = 2 + r() * 6 | 0; for (let j = 0; j < t; j++) { const w = 2 + (r() * r() * 15 | 0); toks.push([x, w, r()]); x += w + 1; if (x > 88) break; } L.push(toks); }
    const lines = L.map((t, k) => [k, t]).filter(x => x[1]), rank = lines.map((_, i) => (i + .5) / lines.length);
    for (let i = rank.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0;[rank[i], rank[j]] = [rank[j], rank[i]]; }
    const ch = []; lines.forEach(([k, t], q) => t.forEach(([x, w, c]) => { for (let j = 0; j < w; j++) if (x + j < 92) ch.push([x + j, k, c, rank[q]]); }));
    for (let i = 0; i < N; i++) { const c = ch[i % ch.length]; put(g, i, (c[0] + .12 + r() * .66 - 46) * .026, -(c[1] + .16 + r() * .6) / rows, 0, c[2], 4.2, .95, .85, c[3]); }
    return flockOrder(g, (i, v) => { v[0] = g.p[4 * i]; v[1] = g.p[4 * i + 1] * 6; v[2] = 0; });
  };

  /* A stream whose every lap takes half as long as the last. All motion is in the shader; the points only need lanes. */
  S.spiral = () => { const g = mk(), r = rng(2), n = gaussOf(r); for (let i = 0; i < N; i++) { const e = r() < .7 ? n() * .34 : (r() * 2 - 1); put(g, i, (i + r()) / N, clamp(e, -1.3, 1.3), n(), r(), 2 + r() * 2, .8 + .7 * Math.pow(r(), 6), .6, r()); } return g; };

  /* The Riemann zeta function above the critical strip. Height is -log|zeta|, balanced left to right by the functional
     equation, so every zero is a spike that never ends. All 38 zeros up to height 120 are here, computed, not drawn.
     p = strip position (0 is the critical line), height, distance along the line 0..1, kind. */
  S.zeta = () => {
    const g = mk(), r = rng(1859), n = gaussOf(r), T0 = 9, T1 = 120, K = 46, LG = new Float64Array(K + 1), A = new Float64Array(K + 1), B = new Float64Array(K + 1); for (let k = 1; k <= K; k++) LG[k] = Math.log(k);
    const row = t => { for (let k = 1; k <= K; k++) { A[k] = Math.cos(t * LG[k]); B[k] = -Math.sin(t * LG[k]); } };
    const at = (s, t) => { // Euler-Maclaurin; the row for t must be set
      let re = 0, im = 0; for (let k = 1; k < K; k++) { const a = Math.exp(-s * LG[k]); re += a * A[k]; im += a * B[k]; }
      const L = LG[K], c = A[K], d = B[K], a = Math.exp((1 - s) * L), q = (s - 1) * (s - 1) + t * t; re += a * (c * (s - 1) + d * t) / q; im += a * (d * (s - 1) - c * t) / q;
      const e = Math.exp(-s * L) * .5, f = Math.exp((-s - 1) * L) / 12; re += e * c + f * (s * c - t * d); im += e * d + f * (s * d + t * c); return Math.hypot(re, im);
    };
    const high = (s, t) => -Math.log(at(s, t) + 1e-7) + .5 * (.5 - s) * Math.log(t / TAU);
    const Z = []; let q0 = 1e9, q1 = 1e9; for (let t = T0; t < T1; t += .02) { row(t); const v = at(.5, t); if (q1 < q0 && q1 < v && q1 < .06) { let a = t - .04, b = t; for (let k = 0; k < 30; k++) { const m = a + (b - a) / 3, o = b - (b - a) / 3; row(m); const x = at(.5, m); row(o); const y = at(.5, o); if (x < y) b = o; else a = m; } Z.push((a + b) / 2); } q0 = q1; q1 = v; }
    const rows = 560, per = 330; let i = 0; S.zeta.zeros = Z;
    for (let k = 0; k < rows; k++) { const t = T0 + (T1 - T0) * Math.pow((k + .5) / rows, 1.25); row(t); for (let j = 0; j < per; j++, i++) { const u = (j + r()) / per * 2 - 1, s = .5 + 1.35 * Math.sign(u) * Math.pow(Math.abs(u), 1.25); put(g, i, s - .5, high(s, t), (t - T0) / (T1 - T0), 0, 1.2, .85, .55, r()); } }
    const M = N - i, near = Math.floor(M * .86); for (let k = 0; k < near; k++, i++) { const z = Z[k % Z.length], rad = .16 * Math.exp(-6.2 * r()), f = r() * TAU, t = z + rad * Math.sin(f) * 1.6, s = .5 + rad * Math.cos(f); row(t); put(g, i, s - .5, high(s, t), (t - T0) / (T1 - T0), 1, 4, 1, .8, k % Z.length); }
    for (; i < N; i++) { const t = T0 + (T1 - T0) * r(); put(g, i, n() * .0035, 0, (t - T0) / (T1 - T0), 2, 5, 1, .9, r()); }
    return flockOrder(g, (i, v) => { v[0] = g.p[4 * i] * 2; v[1] = g.p[4 * i + 1] * .4; v[2] = g.p[4 * i + 2] * 6; });
  };

  /* A landscape under a curve the audience controls. x = the curve, 1024 samples. */
  S.curve = () => {
    const g = mk(), r = rng(3), n = gaussOf(r);
    for (let i = 0; i < N; i++) { const u = r(); if (u < .80) put(g, i, r(), Math.pow(r(), .62), n(), 0, 1 + r(), 1, .75, r()); else if (u < .97) put(g, i, r(), 1, n() * .5, 1, 0, 1.15, 1, r()); else put(g, i, r(), 1 + .25 * r() * r(), n(), 2, 2, .8, .5, r()); }
    g.x = new Float32Array(4096); return flockOrder(g, (i, v) => { v[0] = g.p[4 * i] * 3; v[1] = g.p[4 * i + 1]; v[2] = 0; });
  };

  /* A river pinched by five gates. x holds position and half-width by travel time, so it runs faster where it is narrow. */
  S.gates = () => {
    const g = mk(), r = rng(5), n = gaussOf(r), K = 5, at = k => (k - 2) * .76, deep = [.66, .74, .60, .94, .82], half = x => { let w = 1; for (let k = 0; k < K; k++) w = Math.min(w, 1 - deep[k] * Math.exp(-Math.pow((x - at(k)) / .135, 2))); return w * .40; };
    const M = 4000, T = [0]; for (let i = 0; i < M; i++) T.push(T[i] + half(-2.1 + 4.2 * i / M)); g.x = new Float32Array(4096);
    for (let i = 0, q = 0; i < 1024; i++) { const t = i / 1023 * T[M]; while (q < M - 1 && T[q + 1] < t) q++; const x = -2.1 + 4.2 * q / M; g.x[4 * i] = x; g.x[4 * i + 1] = half(x); }
    for (let i = 0; i < N; i++) {
      if (r() < .70) { let v; do v = n() * .46; while (Math.abs(v) > 1); put(g, i, r(), v, n(), 0, r() * 1.4, .8 + .5 * Math.pow(r(), 4), .62, r()); }
      else { const k = r() * K | 0, s = r() < .5 ? -1 : 1, e = r(); const lip = (1 - deep[k]) * .40 + .008; let x = (r() - .5) * .052, y = lerp(lip, .53, r()); if (e < .25) y = lip + .006 * r(); else if (e < .55) x = (r() < .5 ? -1 : 1) * .026; put(g, i, at(k) + x, y * s, 0, 1, 4 + r(), .85, .75, k); }
    }
    return flockOrder(g, (i, v) => { v[0] = g.p[4 * i + 3] ? g.p[4 * i] : g.p[4 * i] * 4 - 2; v[1] = g.p[4 * i + 1]; v[2] = 0; });
  };

  /* Nothing in particular: evenly spread. The quietest arrangement there is. */
  S.dust = () => { const g = mk(), r = rng(0); for (let i = 0; i < N; i++) put(g, i, (r() - .5) * 7, (r() - .5) * 4, (r() - .5) * 3 - .6, 0, r(), .9, .35, r()); return byXYZ(g); };

  /* One second of thought. A single point crosses at human speed; the rest go at machine speed. */
  S.river = () => {
    const g = mk(), r = rng(100), n = gaussOf(r);
    for (let i = 0; i < N; i++) { const lane = r() * 150 | 0; put(g, i, r(), (lane + .5) / 150 * 2 - 1, n(), .55 + .9 * r(), (r() < .06 ? 4 + r() : r() * 2.6), .8 + .6 * r(), .8, lane); }
    return flockOrder(g, (i, v) => { v[0] = g.p[4 * i] * 4; v[1] = g.p[4 * i + 1]; v[2] = 0; });
  };

  /* A hundred years as a hundred strokes; the events of the century stand taller. */
  S.ruler = () => {
    const g = mk(), r = rng(1925), n = gaussOf(r), E = D.century.rows, k = E.length;
    for (let i = 0; i < N; i++) { const u = r(); if (u < .52) { const y = r() * 1201 | 0, m = y % 12 === 0, d = y % 120 === 0; put(g, i, y / 1200, r() * (d ? .34 : m ? .20 : .085), n(), 0, d ? 0 : 1, .85, m ? .8 : .5, r()); } else { const e = E[i % k]; const top = e[2]; if (r() < .30) { const a = r() * TAU, q = Math.sqrt(r()) * .023; put(g, i, e[0], top + q * Math.sin(a), q * Math.cos(a), 2, e[1], .9, .20, i % k); } else put(g, i, e[0], r() * top, n() * .0012, 1, e[1], .8, .22, i % k); } }
    return flockOrder(g, (i, v) => { v[0] = g.p[4 * i] * 3; v[1] = g.p[4 * i + 1]; v[2] = 0; });
  };

  /* The human nuclear pore complex: eight spokes of 32,768 residues. p = dilated, a.xyz = constricted, a.w = protein. */
  S.pore = () => {
    const g = mk(), P = D.pore, k = P.scale / 32767 / 800;
    for (let i = 0; i < N; i++) { const s = i & 7, j = 3 * (i >> 3), c = Math.cos(s * TAU / 8), q = Math.sin(s * TAU / 8), x = P.dilated[j] * k, y = P.dilated[j + 1] * k, X = P.constricted[j] * k, Y = P.constricted[j + 1] * k; put(g, i, x * c - y * q, x * q + y * c, P.dilated[j + 2] * k, s, X * c - Y * q, X * q + Y * c, P.constricted[j + 2] * k, P.group[i >> 3]); }
    return g;
  };

  /* One robot arm, sampled so that every block of 256 points is a complete arm of its own. 256 x 1,024 = all of them. */
  S.robots = () => {
    const g = mk(), r = rng(1024), v = [0, 0, 0];
    const part = (u) => { // returns [joint, x, y, z, tone]
      if (u < .16) { const a = r() * TAU, y = r(), q = y > .9 || r() < .2 ? Math.sqrt(r()) : 1; return [0, .20 * q * Math.cos(a), y * .14, .20 * q * Math.sin(a), 1]; }
      if (u < .24) { const a = r() * TAU, y = r(); return [1, .13 * Math.cos(a), .14 + y * .16, .13 * Math.sin(a), 2]; }
      if (u < .50) { const s = r(), f = r() * 4 | 0, w = .062, o = r() * 2 - 1; return [2, f < 2 ? (f ? w : -w) : o * w, s * .62, f < 2 ? o * w : (f === 2 ? w : -w), 0]; }
      if (u < .58) { const a = r() * TAU, z = r() * 2 - 1; return [2, .095 * Math.cos(a), .62 + .095 * Math.sin(a), z * .10, 2]; }
      if (u < .80) { const s = r(), a = r() * TAU, w = .056 - .02 * s; return [3, w * Math.cos(a), s * .52, w * Math.sin(a), 0]; }
      if (u < .87) { const a = r() * TAU, z = r() * 2 - 1; return [3, .06 * Math.cos(a), .52 + .06 * Math.sin(a), z * .07, 2]; }
      if (u < .96) { const f = r() < .5 ? -1 : 1, s = r(); return [4, f * (.05 + .02 * Math.sin(s * 3)), .03 + s * .15, (r() - .5) * .05, 1]; }
      return [4, (r() - .5) * .07, .19 + r() * .07, (r() - .5) * .07, 4];
    };
    for (let i = 0; i < N; i++) { const j = i & 255, u = (j + r()) / 256, q = part(u); put(g, i, q[1], q[2], q[3], q[0], q[4], 1, .9, r()); }
    return g;
  };

  /* A star and the swarm built around it. p = orbit radius, phase, inclination, node; p.x < 1 is the star itself. */
  S.sun = () => {
    const g = mk(), r = rng(44), v = [0, 0, 0], star = 72000, M = N - star, rings = []; for (let k = 0; k < 700; k++) rings.push([1.06 + .16 * r() * r(), Math.acos(1 - 2 * r()), r() * TAU]);
    for (let i = 0; i < N; i++) {
      if (i < star) { dirOf(r, v); put(g, i, v[0], v[1], v[2], -1, 4 + r(), 1, .9, r()); }
      else { const R = rings[r() * 700 | 0]; put(g, i, R[0] + (r() - .5) * .012, r() * TAU, R[1], 10 + R[2], 2.4 + 1.6 * r(), 1, .8, 44 + Math.log2((i - star + 1) / M)); }
    }
    return flockOrder(g, (i, v) => { if (g.p[4 * i + 3] < 0) { v[0] = g.p[4 * i]; v[1] = g.p[4 * i + 1]; v[2] = g.p[4 * i + 2]; } else { v[0] = g.p[4 * i] * Math.cos(g.p[4 * i + 1]); v[2] = g.p[4 * i] * Math.sin(g.p[4 * i + 1]); v[1] = g.p[4 * i + 2] - 1.5; } });
  };

  /* All of time on its side: past on the left, future on the right, now at the waist. p = along, angle, shell. */
  S.hourglass = () => { const g = mk(), r = rng(60), n = gaussOf(r); for (let i = 0; i < N; i++) { const side = r() < .5 ? -1 : 1, x = side * Math.pow(r(), 1.25), u = r(); put(g, i, x, r() * TAU, u < .72 ? 1 : u < .9 ? 1 + .02 * n() : Math.sqrt(r()), u < .18 ? 1 : 0, 2 + r() * 2, .8 + .6 * r(), .55, r()); } return flockOrder(g, (i, v) => { const q = Math.abs(g.p[4 * i]) + .05; v[0] = g.p[4 * i] * 2; v[1] = q * Math.sin(g.p[4 * i + 1]); v[2] = q * Math.cos(g.p[4 * i + 1]); }); };

  /* A flock that follows whatever leads it. p.w = how far behind the leader. x = the leader's recent path. */
  S.flock = () => { const g = mk(), r = rng(7), v = [0, 0, 0]; for (let i = 0; i < N; i++) { dirOf(r, v); const d = Math.pow(r(), 1.45), q = Math.cbrt(r()); put(g, i, v[0] * q, v[1] * q, v[2] * q, d, 4.6 - d * 3.4 + r() * .4, .8 + .8 * Math.pow(r(), 5), .72, r()); } g.x = new Float32Array(4096); return flockOrder(g, (i, q) => { q[0] = g.p[4 * i + 3] * 4; q[1] = g.p[4 * i + 1]; q[2] = g.p[4 * i + 2]; }); };

  /* A ledger: every point is the same amount of money. The last few are set apart. */
  S.ledger = () => { const g = mk(), r = rng(8), few = D.share.safe, big = N - few, K = 26; for (let i = 0; i < N; i++) { const safe = i >= big, c = safe ? 0 : 1 + i % K, m = safe ? i - big : i / K | 0, n = safe ? few : big / K, q = Math.sqrt((m + .5) / n), f = m * 2.399963; put(g, i, q * Math.cos(f), q * Math.sin(f), q, safe ? 1 : 0, safe ? 2 : 1 + r() * 1.6, 1, .8, c); } return flockOrder(g, (i, v) => { const c = g.a[4 * i + 3]; v[0] = (c % 9) * .47 + g.p[4 * i] * .18; v[1] = (c / 9 | 0) * -.42 + g.p[4 * i + 1] * .18; v[2] = 0; }); };

  /* A human iris: amber at the pupil, blue at the rim. */
  S.eye = () => {
    const g = mk(), r = rng(9), n = gaussOf(r), F = 620, fib = []; for (let k = 0; k < F; k++) fib.push([k / F * TAU + n() * .012, r() * TAU, .012 + .05 * r(), 2 + 5 * r(), .35 + .75 * r(), r()]);
    for (let i = 0; i < N; i++) {
      const u = r();
      if (u < .86) { const k = r() * F | 0, f = fib[k], s = Math.pow(r(), .84), a = f[0] + f[2] * Math.sin(s * f[3] + f[1]) * s + n() * .0032; put(g, i, a, s, n(), 0, 0, .85 + .4 * r(), f[4] * (.55 + .45 * r()), f[5]); }
      else if (u < .93) { const a = r() * TAU, z = .27 + .022 * Math.sin(a * 5 + 2) + .018 * Math.sin(a * 13 + 1) + .012 * Math.sin(a * 31) + n() * .030; put(g, i, a, Math.max(.02, z), n(), 0, 0, .9, .75, r()); }
      else if (u < .97) put(g, i, r() * TAU, 1 + .035 * Math.abs(n()), n(), 2, 5, .9, .4, r());
      else put(g, i, r() * TAU, .004 + Math.abs(n()) * .012, n(), 1, 0, .9, .5, r());
    }
    return flockOrder(g, (i, v) => { const R = .3 + g.p[4 * i + 1] * .7; v[0] = R * Math.cos(g.p[4 * i]); v[1] = R * Math.sin(g.p[4 * i]); v[2] = 0; });
  };

  /* Point number 0 is "you", drawn in orange. In every picture of the replay it trades places with the point that sits best:
     in a spiral arm, inside a cell, in a brain, on one character of the code. On the last slide it is the light in the eye. */
  const HOME = { galaxy: 234898, cells: 68838, neurons: 148324, brains: 44098, earth: 161199, code: 214749, zeta: 33255, pore: 14646, robots: 1245, sun: 7829 };
  for (const k in HOME) { const f = S[k]; S[k] = () => { const g = f(), i = 4 * HOME[k]; for (const q of [g.p, g.a]) for (let j = 0; j < 4; j++) { const v = q[j]; q[j] = q[i + j]; q[i + j] = v; } return g; }; }
  { const f = S.eye; S.eye = () => { const g = f(); put(g, 0, .9, -.21, 0, 1, 0, 1, .5, 0); return g; }; }

  return { S, D, N };
}
