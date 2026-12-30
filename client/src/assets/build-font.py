"""Builds pebble-pixel.woff2 from Jersey 10 (SIL Open Font License, see FONTS-LICENSE.txt).

In a word game U must not look like V, 0 like O, or I like l: those glyphs are
redrawn here, and the few symbols the interface needs are added.

  pip install fonttools brotli
  python build-font.py path/to/jersey-10-latin-400-normal.woff2   (npm: @fontsource/jersey-10)
"""
import os, sys
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

CELL = 75  # one pixel of the drawing, in font units. Capitals are 10 cells tall.
GLYPHS = {
    "U": "##...##|##...##|##...##|##...##|##...##|##...##|##...##|##...##|#######|.#####.",
    "0": ".###.|##.##|##.##|##.##|##.##|##.##|##.##|##.##|##.##|.###.",
    "I": "####|.##.|.##.|.##.|.##.|.##.|.##.|.##.|.##.|####",
    "✓": "........|.......#|......##|.....##.|#...##..|##.##...|.####...|..##....|........|........",
    "✕": "........|##...##.|.##.##..|..###...|..###...|.##.##..|##...##.|........|........|........",
    "→": "........|...##...|....##..|.....##.|########|########|.....##.|....##..|...##...|........",
    "←": "........|...##...|..##....|.##.....|########|########|.##.....|..##....|...##...|........",
    "↑": "...##...|..####..|.######.|##.##.##|...##...|...##...|...##...|...##...|...##...|........",
    "↓": "...##...|...##...|...##...|...##...|...##...|##.##.##|.######.|..####..|...##...|........",
}
SPACES = {0x202F: 150, 0x2009: 150}

font = TTFont(sys.argv[1])
glyf, hmtx, order = font["glyf"], font["hmtx"], font.getGlyphOrder()
cmaps = [t for t in font["cmap"].tables if t.isUnicode()]


def put(code, glyph, width):
    name = font.getBestCmap().get(code) or f"uni{code:04X}"
    if name not in glyf.glyphs:
        font.setGlyphOrder(font.getGlyphOrder() + [name])
    glyf[name] = glyph
    glyph.recalcBounds(glyf)
    hmtx[name] = (width, getattr(glyph, "xMin", 0))
    for t in cmaps:
        t.cmap[code] = name


for ch, art in GLYPHS.items():
    rows, pen = art.split("|"), TTGlyphPen(None)
    for y, row in enumerate(rows):
        x = 0
        while x < len(row):
            if row[x] != "#":
                x += 1
                continue
            x1 = x
            while x1 < len(row) and row[x1] == "#":
                x1 += 1
            top, left, right = (10 - y) * CELL, x * CELL, x1 * CELL
            pen.moveTo((left, top)); pen.lineTo((right, top)); pen.lineTo((right, top - CELL)); pen.lineTo((left, top - CELL)); pen.closePath()
            x = x1
    put(ord(ch), pen.glyph(), (max(len(r) for r in rows) + 1) * CELL)
for code, width in SPACES.items():
    put(code, TTGlyphPen(None).glyph(), width)

for tag in ("fpgm", "prep", "cvt "):  # hints of the original outlines
    if tag in font:
        del font[tag]
for g in font.getGlyphOrder():
    glyf[g].removeHinting()
for rec in font["name"].names:
    if rec.nameID in (1, 4, 6):
        rec.string = "PebblePixel" if rec.nameID == 6 else "Pebble Pixel"
font.flavor = "woff2"
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "pebble-pixel.woff2")
font.save(out)
print(out, os.path.getsize(out), "bytes")
