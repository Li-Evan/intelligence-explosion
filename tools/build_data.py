"""Turns the raw public datasets into the compact point sets the deck draws.

Inputs (downloaded separately, see CREDITS.txt):
  npc/7R5J.npz, npc/7R5K.npz   alpha-carbons of the human nuclear pore complex (PDB, CC0)
  brain/left.npz, right.npz    fsaverage5 pial surface with sulcal depth (FreeSurfer / nilearn)
  earth/gibs.png               NASA Black Marble night lights, 3600x1800 (public domain)
  earth/land50.geojson         Natural Earth 1:50m land (public domain)
Usage: python3 build_data.py <assets_dir> <out_dir> [npc|brain|earth]
"""
import sys, base64, json
import numpy as np

A, OUT = sys.argv[1], sys.argv[2]
only = sys.argv[3] if len(sys.argv) > 3 else None
rng = np.random.default_rng(18)

def b64(a): return base64.b64encode(a.tobytes()).decode()
def write(name, obj, note=''):
    with open(f'{OUT}/{name}.js', 'w') as f:
        f.write(note + f'(self.DATA = self.DATA || {{}}).{name} = ' + json.dumps(obj) + ';\n')
    print(name, {k: (len(v) if isinstance(v, str) else v) for k, v in obj.items()})
def q16(p, scale):  # signed, symmetric about 0
    return np.clip(np.round(p / scale * 32767), -32767, 32767).astype('<i2')

def npc():
    """One spoke = 32,768 residues. Eight spokes = 262,144 = every point in the deck."""
    j, k = np.load(f'{A}/npc/7R5J.npz'), np.load(f'{A}/npc/7R5K.npz')
    assert (j['sid'] == k['sid']).all() and (j['ent'] == k['ent']).all()
    pick = np.sort(rng.choice(len(j['ent']), 32768, replace=False))
    def centred(z):
        p = z['xyz'].astype(np.float64)
        return p
    out = {}
    # The 8-fold axis is parallel to z in both entries. Its centre comes from the operators in the mmCIF.
    import gzip
    for tag, z in (('dilated', j), ('constricted', k)):
        cif = f'{A}/npc/' + ('7R5J' if tag == 'dilated' else '7R5K') + '.cif.gz'
        toks, on = [], False
        with gzip.open(cif, 'rt') as f:
            for l in f:
                if l.startswith('_pdbx_struct_oper_list'): on = True; continue
                if on and l.startswith('#'): break
                if on: toks.append(l)
        rows = ' '.join(toks).replace("'identity operation'", 'I').replace("'point symmetry operation'", 'P').split()
        n = 16; ops = [rows[i:i + n] for i in range(0, len(rows), n)]
        o3 = [o for o in ops if o[0] == '3'][0]
        m = np.array(o3[4:], float).reshape(3, 4)   # quarter turn: x' = -y + a, y' = x + b
        R, t = m[:, :3], m[:, 3]
        c = np.linalg.solve(np.eye(3)[:2, :2] - R[:2, :2], t[:2])
        p = centred(z)[pick]; p[:, :2] -= c; p[:, 2] -= np.median(p[:, 2])
        out[tag] = p
        print(tag, 'axis', c.round(1), 'radius', np.hypot(p[:, 0], p[:, 1]).min().round(), np.hypot(p[:, 0], p[:, 1]).max().round(), 'z', p[:, 2].min().round(), p[:, 2].max().round())
    s = max(np.abs(v).max() for v in out.values())
    ent = j['ent'][pick].astype(np.uint8)
    write('pore', dict(scale=float(s), n=32768, dilated=b64(q16(out['dilated'], s)), constricted=b64(q16(out['constricted'], s)), group=b64(ent)))

def brain():
    """Area-weighted samples on the real folded surface, with sulcal depth for shading."""
    P, S, N = [], [], []
    for h in ('left', 'right'):
        z = np.load(f'{A}/brain/{h}.npz'); v, f, s = z['v'], z['f'], z['s']
        a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
        n = np.cross(b - a, c - a); area = np.linalg.norm(n, axis=1) / 2
        # crowns of the folds carry more points than the valleys: that is what makes them read
        w = area * np.exp(-0.55 * s[f].mean(1)); m = 32768
        i = rng.choice(len(f), m, p=w / w.sum())
        u, t = rng.random(m), rng.random(m); fl = u + t > 1; u[fl], t[fl] = 1 - u[fl], 1 - t[fl]
        P.append(a[i] + u[:, None] * (b - a)[i] + t[:, None] * (c - a)[i])
        S.append(s[f[i, 0]] * (1 - u - t) + s[f[i, 1]] * u + s[f[i, 2]] * t)
        N.append(n[i] / (np.linalg.norm(n[i], axis=1)[:, None] + 1e-9))
    p, s, n = np.vstack(P), np.hstack(S), np.vstack(N)
    p -= (p.min(0) + p.max(0)) / 2; sc = np.abs(p).max()
    sh = rng.permutation(len(p)); p, s, n = p[sh], s[sh], n[sh]
    write('brain', dict(scale=float(sc), n=len(p), p=b64(q16(p, sc)), s=b64(np.clip((s + 1.5) / 3.2 * 255, 0, 255).astype(np.uint8)), nrm=b64(np.round(n * 127).astype(np.int8))),
          "/* Modified from FreeSurfer's fsaverage5, see FreeSurfer-LICENSE.txt */\n")

def earth():
    from PIL import Image, ImageDraw
    im = np.asarray(Image.open(f'{A}/earth/gibs.png').convert('RGB')).astype(np.float32)
    H, W = im.shape[:2]
    warm = np.minimum(im[..., 0], im[..., 1]) - 0.55 * im[..., 2]          # city light is warm, moonlit ice and land are blue
    lum = np.clip(warm - 14, 0, None)
    lat = (0.5 - (np.arange(H) + .5) / H) * np.pi
    lum[lat > np.radians(74)] = 0; lum[lat < np.radians(-58)] = 0
    w = (lum ** 0.85) * np.cos(lat)[:, None]
    m = 65536; i = rng.choice(W * H, m, p=(w / w.sum()).ravel())
    y, x = np.divmod(i, W)
    lon = ((x + rng.random(m)) / W * 2 - 1) * 32767; la = (1 - (y + rng.random(m)) / H * 2) * 32767
    br = np.clip(lum[y, x] / np.percentile(lum[lum > 0], 97) * 255, 0, 255).astype(np.uint8)
    # land mask, for the dark continents
    mask = Image.new('L', (2048, 1024), 0); d = ImageDraw.Draw(mask)
    for ft in json.load(open(f'{A}/earth/land50.geojson'))['features']:
        g = ft['geometry']; polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for pg in polys:
            for k, ring in enumerate(pg):
                d.polygon([((a + 180) / 360 * 2048, (90 - b) / 180 * 1024) for a, b in ring], fill=255 if k == 0 else 0)
    M = np.asarray(mask) > 127
    la2 = (0.5 - (np.arange(1024) + .5) / 1024) * np.pi
    w2 = M * np.cos(la2)[:, None]; m2 = 32768
    j = rng.choice(M.size, m2, p=(w2 / w2.sum()).ravel()); y2, x2 = np.divmod(j, 2048)
    lon2 = ((x2 + rng.random(m2)) / 2048 * 2 - 1) * 32767; lat2 = (1 - (y2 + rng.random(m2)) / 1024 * 2) * 32767
    write('earth', dict(n=m, city=b64(np.stack([lon, la], 1).round().astype('<i2')), bright=b64(br), land=b64(np.stack([lon2, lat2], 1).round().astype('<i2')), nl=m2))

for f in (npc, brain, earth):
    if only in (None, f.__name__): f()
