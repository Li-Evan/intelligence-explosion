"""Tables behind the charts: models (Epoch AI), time horizons (METR), code share (Anthropic),
the century, and the split between capability and safety money.
usage: build_tables.py <research_dir> <out_dir>"""
import csv, json, math, sys, datetime as dt
R, OUT = sys.argv[1], sys.argv[2]
N = 262144
def w(name, obj):
    open(f'{OUT}/{name}.js', 'w').write(f'(self.DATA = self.DATA || {{}}).{name} = ' + json.dumps(obj, ensure_ascii=False) + ';\n'); print(name, len(json.dumps(obj)))
def yr(s):
    y, m, d = (s.split('-') + ['1', '1'])[:3]; a = dt.date(int(y), int(m), int(d)); return a.year + (a.timetuple().tm_yday - 1) / 365.25
def rows(path): return list(csv.DictReader(open(f'{R}/{path}')))

# ---- models: every notable model with a date and a compute value; the frontier is whoever held the record that day
X0, X1, Y1 = 1950, 2027.4, 27.6
M = sorted(((yr(x['Publication date']), float(x['Training compute (FLOP)']), x['Model']) for x in rows('notable.csv') if x['Training compute (FLOP)'] and x['Publication date']), key=lambda q: q[0])
best = 0; out = []; names = []
for t, f, n in M:
    rec = f > best; best = max(best, f); out.append([round((t - X0) / (X1 - X0), 5), round(max(0, math.log10(f)) / Y1, 5), 1 if rec else 0]); names.append((n, round(t, 3), f, rec))
w('models', dict(rows=out, x0=X0, x1=X1, y1=Y1, n=len(out)))
for want in ('AlexNet', 'GPT-3 175B', 'GPT-4', 'GPT-6 Astra'): print('  pin', [x for x in names if x[0].startswith(want)][:2])

# ---- time horizons: METR's first suite until spring 2024, then its pooled estimate. Two rulers, two shades, never one line
H0, H1 = 2019.0, 2027.1
T = rows('capability/data/metr_time_horizons.csv'); H = []
for x in T:
    a = x['series'].startswith('A_') and x['release_date'] < '2024-05-01'; b = x['series'].startswith('B_')
    if not (a or b): continue
    v = [math.log10(float(x[k])) for k in ('p50_minutes', 'p50_lo', 'p50_hi')]
    H.append([round((yr(x['release_date']) - H0) / (H1 - H0), 4)] + [round(q, 4) for q in v] + [1 if b else 0]); print('  ', x['model'], x['release_date'], x['p50_minutes'], 'B' if b else 'A')
B = [h for h in H if h[4]]; mx = sum(h[0] for h in B) / len(B); my = sum(h[1] for h in B) / len(B)
sl = sum((h[0] - mx) * (h[1] - my) for h in B) / sum((h[0] - mx) ** 2 for h in B); ic = my - sl * mx
print('  pooled trend: doubling every', round(12 * (H1 - H0) * math.log10(2) / sl, 2), 'months')
w('metr', dict(rows=H, trend=[round(ic, 4), round(sl, 4)], x0=H0, x1=H1, b0=min(h[0] for h in B)))

# ---- share of merged code changes written by the company's own agents, day by day
C = rows('ai_builds_ai/data/anthropic_merged_changes_by_agents_daily_digitised.csv'); k = list(C[0])
days = [(x[k[0]], float(x[k[1]])) for x in C]; d0 = dt.date.fromisoformat(days[0][0])
w('code', dict(d0=days[0][0], day=[(dt.date.fromisoformat(d) - d0).days for d, _ in days], pct=[p for _, p in days]))

# ---- 1926-2026 in events
E = [('1928-09-15', 'Penicillin', 2, .62), ('1938-12-19', 'Nuclear fission', 4, .50), ('1945-07-16', 'The atomic bomb', 4, .74), ('1947-12-16', 'The transistor', 3, .60), ('1953-04-25', 'The double helix', 2, .84),
     ('1957-10-04', 'Sputnik', 4, .54), ('1960-05-16', 'The laser', 3, .44), ('1969-07-20', 'The Moon', 4, 1.02), ('1971-11-15', 'The microprocessor', 3, .56), ('1978-07-25', 'The first IVF baby', 2, .48), ('1980-05-08', 'Smallpox gone', 2, .74),
     ('1991-08-06', 'The web', 3, .88), ('2000-06-26', 'The human genome', 2, .64), ('2007-01-09', 'The iPhone', 3, .50), ('2012-06-28', 'CRISPR', 2, .78), ('2015-09-14', 'Gravitational waves', 4, .46), ('2020-11-30', 'AlphaFold', 2, .60), ('2022-11-30', 'ChatGPT', 3, 1.06)]
w('century', dict(x0=1926.97, rows=[[round((yr(d) - 1926.97) / 100, 5), c, h] for d, _, c, h in E], names=[n for _, n, _, _ in E], year=[round(yr(d), 2) for d, _, _, _ in E]))

# ---- money: capability work inside AI companies against all AI-safety work in the world, 2026 (AISafety.fund, central case)
cap, safe = 113.2, 1.58 + .29 + 2.48
w('share', dict(safe=round(N * safe / (cap + safe)), cap_bn=cap, safe_bn=round(safe, 2), ratio=round(cap / safe, 1)))
