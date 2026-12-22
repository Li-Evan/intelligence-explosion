"""Builds fonts/Han.woff2, the Chinese letters of the deck.

usage: python3 build_han.py <folder of the npm package @fontsource-variable/noto-sans-sc> [page.html more.js ...] [--out file.woff2]

Noto Sans SC changes only in weight. This deck also needs width, because letters are wide where time is slow and
narrow where it is fast. So the script keeps the characters the pages use and adds a width axis (50 to 150, like
Anybody's). Sideways scaling alone would make upright strokes too thin or too fat, so the narrow end borrows its
horizontal positions from a slightly heavier cut and the wide end from a slightly lighter one.
Needs: pip install fonttools brotli
"""
import glob
import pathlib
import sys

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates
from fontTools.ttLib.tables.ttProgram import Program
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.iup import iup_delta

HERE = pathlib.Path(__file__).resolve().parent.parent
NARROW, WIDE = 0.74, 1.28  # how far the two ends of the width axis go
# (a, b): at weight w (0 thin, 1 black) take horizontal positions from weight a + b * w
LEAN = {NARROW: (0.07, 0.93), WIDE: (-0.045, 0.80)}
THIN, BLACK = (("wght", (0.0, 1.0, 1.0)),), ("wdth", (-1.0, -1.0, 0.0))


def wanted(paths):
    text = "".join(pathlib.Path(p).read_text(encoding="utf-8") for p in paths)
    # Latin letters, digits and their signs come from Anybody; everything from the Chinese blocks comes from here
    return sorted({c for c in text if ord(c) > 0x2E7F or c in "—…·“”‘’"})


def outline(font, name):
    """points, contour ends, flags, metrics and the thin-to-black deltas of one letter"""
    glyf = font["glyf"]
    coords, control = glyf._getCoordinatesAndControls(name, font["hmtx"].metrics)
    glyph = glyf[name]
    if glyph.isComposite():
        raise SystemExit(f"{name} is composite, which this script does not handle")
    n = len(coords)
    delta = [(0, 0)] * n
    for v in font["gvar"].variations.get(name, []):
        if v.axes != {"wght": (0.0, 1.0, 1.0)}:
            raise SystemExit(f"{name} has an unexpected variation {v.axes}")
        full = iup_delta(v.coordinates, coords, list(control.endPts))
        delta = [(dx + a, dy + b) for (dx, dy), (a, b) in zip(delta, full)]
    return list(coords), list(control.endPts), list(control.flags or glyph.flags), delta


def main():
    args = sys.argv[1:]
    out = HERE / "fonts/Han.woff2"
    if "--out" in args:
        i = args.index("--out")
        out = pathlib.Path(args[i + 1])
        del args[i : i + 2]
    if not args:
        raise SystemExit(__doc__)
    source = pathlib.Path(args[0])
    chars = wanted(args[1:] or [HERE / "zh.html", HERE / "js/zh.js"])

    found, axis_map, halt = {}, None, {}
    for path in sorted(glob.glob(str(source / "files/*-wght-normal.woff2"))):
        font = TTFont(path)
        cmap = font.getBestCmap()
        axis_map = axis_map or font["avar"].segments["wght"]
        for c in chars:
            if c not in found and ord(c) in cmap:
                found[c] = outline(font, cmap[ord(c)])
    missing = [c for c in chars if c not in found]
    if missing:
        print("not in Noto Sans SC, the reader's own font will be used:", " ".join(missing))
    chars = [c for c in chars if c in found]

    names = {c: f"u{ord(c):04X}" for c in chars}
    order = [".notdef"] + [names[c] for c in chars]
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap({ord(c): names[c] for c in chars})
    empty = Glyph()
    glyphs, metrics, variations = {".notdef": empty}, {".notdef": (1000, 0)}, {}
    lean = lambda s, x, dx, w: s * (x + (LEAN[s][0] + LEAN[s][1] * w) * dx)
    for c in chars:
        pts, ends, flags, delta = found[c]
        g = Glyph()
        g.numberOfContours = len(ends)
        g.coordinates = GlyphCoordinates([(round(x), round(y)) for x, y in pts[:-4]])
        g.endPtsOfContours = ends
        g.flags = bytearray(f & 0x41 for f in flags[: len(pts) - 4])  # on the curve, and "strokes overlap"
        g.program = Program()
        g.program.fromBytecode(b"")
        glyphs[names[c]] = g
        metrics[names[c]] = (round(pts[-3][0] - pts[-4][0]), 0)
        zero, row = [(0, 0)] * len(pts), []
        row.append(({"wght": (0.0, 1.0, 1.0)}, [(round(a), round(b)) for a, b in delta]))
        for s, side in ((NARROW, (-1.0, -1.0, 0.0)), (WIDE, (0.0, 1.0, 1.0))):
            light = [lean(s, x, d[0], 0) - x for (x, _), d in zip(pts, delta)]
            heavy = [lean(s, x, d[0], 1) - (x + d[0]) - q for (x, _), d, q in zip(pts, delta, light)]
            row.append(({"wdth": side}, [(round(q), 0) for q in light]))
            row.append(({"wdth": side, "wght": (0.0, 1.0, 1.0)}, [(round(q), 0) for q in heavy]))
        variations[names[c]] = [TupleVariation(a, d) for a, d in row if d != zero]
    fb.setupGlyf(glyphs)
    for n, g in glyphs.items():
        if g.numberOfContours:
            g.recalcBounds(fb.font["glyf"])
            metrics[n] = (metrics[n][0], g.xMin)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=880, descent=-120)
    fb.setupNameTable({"familyName": "Deck Han", "styleName": "Regular", "psName": "DeckHan-Regular",
                       "copyright": "(c) 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'. Subset of Noto Sans SC with a width axis added.",
                       "licenseDescription": "This Font Software is licensed under the SIL Open Font License, Version 1.1.",
                       "licenseInfoURL": "http://scripts.sil.org/OFL"})
    fb.setupOS2(sTypoAscender=880, sTypoDescender=-120, sTypoLineGap=0, usWinAscent=1160, usWinDescent=288, fsType=0)
    fb.setupPost(keepGlyphNames=False)
    fb.setupFvar([("wdth", 50, 100, 150, "Width"), ("wght", 100, 100, 900, "Weight")], [])
    fb.setupGvar(variations)
    avar = newTable("avar")
    avar.segments = {"wdth": {-1.0: -1.0, 0.0: 0.0, 1.0: 1.0}, "wght": dict(axis_map)}
    fb.font["avar"] = avar

    # Marks fill only half of their square. Browsers may close that gap, if the font says how (the halt feature).
    left = [c for c in "，。、：；！？）」』》】〕" if c in names]
    right = [c for c in "（「『《【〔" if c in names]
    half = lambda k: f"(wdth=50:{round(-500 * NARROW * k)} wdth=100:{round(-500 * k)} wdth=150:{round(-500 * WIDE * k)})"
    rules = [f"pos {names[c]} <0 0 {half(1)} 0>;" for c in left] + [f"pos {names[c]} <{half(1)} 0 {half(1)} 0>;" for c in right]
    if rules:
        addOpenTypeFeaturesFromString(fb.font, "languagesystem DFLT dflt;\nlanguagesystem hani dflt;\nlanguagesystem latn dflt;\nfeature halt {\n" + "\n".join(rules) + "\n} halt;")
    fb.font.flavor = "woff2"
    out.parent.mkdir(parents=True, exist_ok=True)
    fb.save(out)
    print(f"{len(chars)} characters, {out.stat().st_size / 1024:.0f} KB, {out}")


main()
