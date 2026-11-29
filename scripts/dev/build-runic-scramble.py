"""Dev-time tool (not part of `npm run verify`, needs `pip install fonttools brotli`).

Builds assets/devpost/fonts/spookify-scramble.woff2 from Noto Sans Runic (Google Fonts, SIL OFL 1.1,
downloaded unmodified to assets/devpost/fonts/noto-sans-runic.woff2). Every printable ASCII character and
the typographic punctuation the package covers is re-mapped onto a runic glyph, so text reads as an unknown
script, and glyph widths vary the way real text does. Letters and digits get a runic glyph of their own.
Space and no-break space are empty glyphs with a 278/1000 em advance (Arial and Helvetica).

Usage: python scripts/dev/build-runic-scramble.py
Then:  node scripts/generate-devpost-hackathon-font.mjs
"""
import json
import random
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables._c_m_a_p import cmap_format_4
from fontTools.ttLib.tables._g_l_y_f import Glyph

ROOT = Path(__file__).resolve().parents[2]
FONTS = ROOT / 'assets' / 'devpost' / 'fonts'
SOURCE = FONTS / 'noto-sans-runic.woff2'
OUT = FONTS / 'spookify-scramble.woff2'
MAP = FONTS / 'spookify-scramble.map.json'

FAMILY = 'Spookify Scramble'
SPACE_ADVANCE = 278  # per 1000 em
# Runic capitals are tall for body text. Raising unitsPerEm shrinks every glyph and advance by 1000/UPEM.
UPEM = 1180
SEED = 0x5C4A3B1E

ALNUM = [ord(c) for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789']
PUNCT = [c for c in range(0x21, 0x7F) if c not in ALNUM] + [0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026]

font = TTFont(SOURCE)
cmap = font.getBestCmap()
runic = sorted(cp for cp in cmap if 0x16A0 <= cp <= 0x16FF)
assert len(runic) >= len(ALNUM), len(runic)

rng = random.Random(SEED)
pool = runic[:]
rng.shuffle(pool)
mapping = {}
for i, cp in enumerate(ALNUM):
    mapping[cp] = pool[i]
rest = pool[len(ALNUM):] or pool
for i, cp in enumerate(PUNCT):
    mapping[cp] = rest[i % len(rest)]

options = subset.Options()
options.layout_features = []
options.hinting = False
options.notdef_outline = True
options.name_IDs = ['*']
options.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'DSIG', 'kern']
sub = subset.Subsetter(options)
sub.populate(unicodes=sorted(set(mapping.values())))
sub.subset(font)

glyph_of = font.getBestCmap()  # runic code point -> glyph name after subsetting
order = font.getGlyphOrder()

# Empty space glyph.
empty = Glyph()
empty.numberOfContours = 0
order = list(order) + ['space']
font.setGlyphOrder(order)
font['glyf'].glyphOrder = order
font['glyf'].glyphs['space'] = empty
font['hmtx']['space'] = (round(SPACE_ADVANCE * UPEM / 1000), 0)

new_cmap = {cp: glyph_of[src] for cp, src in mapping.items()}
new_cmap[0x20] = 'space'
new_cmap[0xA0] = 'space'

table = newTable('cmap')
table.tableVersion = 0
sub4 = cmap_format_4(4)
sub4.platformID, sub4.platEncID, sub4.language = 3, 1, 0
sub4.cmap = new_cmap
table.tables = [sub4]
font['cmap'] = table

font['head'].unitsPerEm = UPEM
font['hhea'].ascent = round(0.95 * UPEM)
font['hhea'].descent = -round(0.25 * UPEM)
font['OS/2'].sTypoAscender = font['hhea'].ascent
font['OS/2'].sTypoDescender = font['hhea'].descent
font['OS/2'].usWinAscent = font['hhea'].ascent
font['OS/2'].usWinDescent = -font['hhea'].descent
font['post'].formatType = 3.0
font['post'].extraNames = []
font['post'].mapping = {}

name = font['name']
name.names = []
for nid, text in {
    0: 'Copyright 2022 The Noto Project Authors (https://github.com/notofonts/runic). Modified for Spookify: Latin code points re-mapped to runic glyphs.',
    1: FAMILY, 2: 'Regular', 3: FAMILY + ' 1.0', 4: FAMILY, 5: 'Version 1.000', 6: 'SpookifyScramble-Regular',
    13: 'This Font Software is licensed under the SIL Open Font License, Version 1.1.',
    14: 'https://openfontlicense.org',
}.items():
    name.setName(text, nid, 3, 1, 0x409)

font.flavor = 'woff2'
font.save(OUT)

adv = font['hmtx']
MAP.write_text(json.dumps({
    'unitsPerEm': UPEM,
    'spaceAdvance': round(SPACE_ADVANCE * UPEM / 1000),
    'glyphs': {str(cp): {'glyph': g, 'advance': adv[g][0]} for cp, g in sorted(new_cmap.items())},
}, indent=1) + '\n', encoding='utf8')
widths = [adv[g][0] / UPEM for cp, g in new_cmap.items() if cp not in (0x20, 0xA0)]
print('wrote', OUT, OUT.stat().st_size, 'bytes; avg advance', round(sum(widths) / len(widths), 3), 'em')
