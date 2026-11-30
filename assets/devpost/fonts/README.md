# Bestiary fonts (development sources)

`caveat.woff2` is a Latin subset of Caveat (The Caveat Project Authors), a handwritten face under the SIL Open Font License 1.1, downloaded unmodified from Google Fonts on 2026-11-30. `scripts/generate-devpost-fonts.mjs` embeds it in `src/sites/devpost/bestiary-fonts.js` and `src/sites/devpost-hackathon/bestiary-fonts.js` under the family name `Spookify Hand`. The licence is kept next to the file (`OFL-caveat.txt`).

| File | Font | Used for | Source |
| --- | --- | --- | --- |
| `caveat.woff2` | Caveat, variable weight 400 to 700 | All Bestiary text (both packages) | `https://fonts.googleapis.com/css2?family=Caveat:wght@400..700&text=...` |

Earlier versions of the book used IM Fell English and Metamorphous. They were removed in favour of the handwritten face, and can be recovered from git history.

## Scramble font (hackathon pages)

| File | Font | Used for | Source |
| --- | --- | --- | --- |
| `noto-sans-runic.woff2` | Noto Sans Runic (Noto Project Authors), SIL OFL 1.1, downloaded unmodified from Google Fonts on 2026-11-29 (`https://fonts.googleapis.com/css2?family=Noto+Sans+Runic&text=...` with U+16A0 to U+16F8) | Source of the scramble glyphs | Google Fonts |
| `spookify-scramble.woff2` | Spookify Scramble, a modified subset of Noto Sans Runic, SIL OFL 1.1 (`OFL-spookify-scramble.txt`) | Scrambled text on hackathon pages, and the filler page of the Bestiary's rite spread | `python scripts/dev/build-runic-scramble.py` (needs `pip install fonttools brotli`, development only) writes this file and `spookify-scramble.map.json`; `node scripts/generate-devpost-hackathon-font.mjs [--check]` embeds it in `src/sites/devpost-hackathon/scramble-font.js` |
Printable ASCII and the typographic punctuation each map to a runic glyph (letters and digits get a glyph of their own, a seeded shuffle), so text reads as an unknown script and glyph widths vary. Space and no-break space are empty with the 278/1000 em Arial advance. `unitsPerEm` is 1180, which shrinks the runic capitals to body-text size. Other characters are not in the font, so the browser uses the next font in the stack.

## Refresh the handwritten font

Request the CSS above with a current Chrome user agent, download the `woff2` URL it returns to `caveat.woff2`, and run `node scripts/generate-devpost-fonts.mjs`.
