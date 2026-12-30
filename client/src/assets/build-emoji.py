"""Builds pebble-emoji.woff2: every emoji the app uses, redrawn as 18 x 18 pixels in
the game's colours with a dark outline (so that it reads on any card), on the same grid as the text font. Source: Noto Color Emoji
(SIL Open Font License). Run it again after adding a new emoji to the code.

  pip install fonttools brotli pillow
  python build-emoji.py path/to/NotoColorEmoji.ttf        (from the repository root)
"""
import colorsys, glob, os, re, sys
from collections import Counter
from fontTools.colorLib.builder import buildCOLR, buildCPAL
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from PIL import Image, ImageDraw, ImageFont

N, CELL, EM, LOW = 20, 75, 1400, -5  # cells, font units per cell, units per em, cells under the baseline
EMOJI = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\u23E9-\u23FA\u2B00-\u2BFF\u2194]")
SKIP = set("★✓✕♛\U0001F0A0")  # plain text symbols
PALETTE = [
    "#4a405f", "#776b90", "#b3a6bb", "#f7ead6", "#ffffff",  # night to bone
    "#a3283d", "#f2443f", "#f0807a", "#ffa56b", "#c8663c", "#8a4b3a", "#d9a27a",  # ember, skin, wood
    "#f0cf82", "#e0a83e", "#4f8a5b", "#9dcf95", "#3f6fb0", "#8fbce8", "#7a5cc0", "#bba4ee", "#d9699a", "#f0a9c4",
]
OUTLINE = len(PALETTE)
PALETTE.append("#0b0911")
RGB = [tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) for h in PALETTE]


def lab(c):
    r, g, b = [(v / 255 / 12.92 if v <= 10 else ((v / 255 + 0.055) / 1.055) ** 2.4) for v in c]
    l = (0.4122 * r + 0.5363 * g + 0.0515 * b) ** (1 / 3)
    m = (0.2119 * r + 0.6807 * g + 0.1074 * b) ** (1 / 3)
    s = (0.0883 * r + 0.2817 * g + 0.6300 * b) ** (1 / 3)
    return (0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s)


LAB = [lab(c) for c in RGB[:OUTLINE]]


def nearest(c):
    h, s, v = colorsys.rgb_to_hsv(*[x / 255 for x in c])
    a = lab(tuple(255 * x for x in colorsys.hsv_to_rgb(h, min(1, s * 1.05), v)))
    return min(range(len(LAB)), key=lambda i: (a[0] - LAB[i][0]) ** 2 + 2.2 * ((a[1] - LAB[i][1]) ** 2 + (a[2] - LAB[i][2]) ** 2))


def pixels(ch, font):
    img = Image.new("RGBA", (160, 160))
    ImageDraw.Draw(img).text((8, 8), ch, font=font, embedded_color=True)
    box = img.getbbox()
    if not box:
        return None
    img = img.crop(box)
    k = max(img.size)
    sq = Image.new("RGBA", (k, k))
    sq.paste(img, ((k - img.width) // 2, k - img.height if img.height > k * 0.8 else (k - img.height) // 2))
    out, n = {}, N - 2
    for y in range(n):
        for x in range(n):
            cell = sq.crop((round(x * k / n), round(y * k / n), round((x + 1) * k / n), round((y + 1) * k / n)))
            px = list(cell.getdata())
            solid = [p[:3] for p in px if p[3] > 127]
            if len(solid) * 2 < len(px):
                continue
            # The colour most of the cell has: averaging would turn details to mud.
            out[(x + 1, y + 1)] = Counter(nearest(p) for p in solid[::2]).most_common(1)[0][0]
    for x, y in list(out):
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            out.setdefault((x + dx, y + dy), OUTLINE)
    return out


root = sys.argv[2] if len(sys.argv) > 2 else "."
text = "".join(open(f, encoding="utf8").read() for g in ("client/src/**/*.ts*", "shared/src/*.ts", "server/src/**/*.ts") for f in glob.glob(f"{root}/{g}", recursive=True))
chars = sorted(set(EMOJI.findall(text)) - SKIP)
source = ImageFont.truetype(sys.argv[1], 109)

order, cmap, glyphs, metrics, layers = [".notdef", "vs16"], {0xFE0F: "vs16"}, {}, {}, {}
for n in order:
    glyphs[n], metrics[n] = TTGlyphPen(None).glyph(), (0, 0)
for ch in chars:
    art = pixels(ch, source)
    if not art:
        print("missing", ch)
        continue
    base, pens = f"u{ord(ch):X}", {}
    for y in range(N):
        x = 0
        while x < N:
            c = art.get((x, y))
            x1 = x + 1
            while x1 < N and art.get((x1, y)) == c:
                x1 += 1
            if c is not None:
                top, left, right = (N + LOW - y) * CELL, x * CELL, x1 * CELL
                for pen in (pens.setdefault(c, TTGlyphPen(None)), pens.setdefault(None, TTGlyphPen(None))):
                    pen.moveTo((left, top)); pen.lineTo((right, top)); pen.lineTo((right, top - CELL)); pen.lineTo((left, top - CELL)); pen.closePath()
            x = x1
    order.append(base)
    cmap[ord(ch)] = base
    glyphs[base], metrics[base] = pens.pop(None).glyph(), (N * CELL, 0)
    layers[base] = []
    for c, pen in sorted(pens.items()):
        order.append(f"{base}.{c}")
        glyphs[f"{base}.{c}"], metrics[f"{base}.{c}"] = pen.glyph(), (N * CELL, 0)
        layers[base].append((f"{base}.{c}", c))

fb = FontBuilder(EM, isTTF=True)
fb.setupGlyphOrder(order)
fb.setupCharacterMap(cmap)
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics({n: (w, getattr(glyphs[n], "xMin", 0) or 0) for n, (w, _) in metrics.items()})
fb.setupHorizontalHeader(ascent=1125, descent=-375)
fb.setupNameTable({"familyName": "Pebble Emoji", "styleName": "Regular", "psName": "PebbleEmoji", "licenseDescription": "SIL Open Font License 1.1, derived from Noto Color Emoji"})
fb.setupOS2(sTypoAscender=1125, sTypoDescender=-375, usWinAscent=1125, usWinDescent=375)
fb.setupPost()
fb.font["COLR"] = buildCOLR(layers, version=0)
fb.font["CPAL"] = buildCPAL([[tuple(v / 255 for v in c) + (1.0,) for c in RGB]])
fb.font.flavor = "woff2"
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "pebble-emoji.woff2")
fb.save(out)
print(out, len(layers), "emojis", os.path.getsize(out), "bytes")
