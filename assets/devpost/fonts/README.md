# Bestiary fonts (development sources)

Latin subsets (Basic Latin plus a few typographic marks) of three SIL Open Font License 1.1 fonts, downloaded unmodified from Google Fonts on 2026-11-28. `scripts/generate-devpost-fonts.mjs` embeds them in `src/sites/devpost/bestiary-fonts.js`. The licences are kept next to the files.

| File | Font | Used for | Source |
| --- | --- | --- | --- |
| `im-fell-english-regular.woff2` | IM Fell English, regular (Igino Marini) | Bestiary body text | `https://fonts.googleapis.com/css2?family=IM+Fell+English&text=...` |
| `im-fell-english-italic.woff2` | IM Fell English, italic | Epithet and photo caption | `https://fonts.googleapis.com/css2?family=IM+Fell+English:ital@1&text=...` |
| `metamorphous-regular.woff2` | Metamorphous (Sorkin Type Co) | Book title, demon names, note labels | `https://fonts.googleapis.com/css2?family=Metamorphous&text=...` |

## Scramble font (hackathon pages)

| File | Font | Used for | Source |
| --- | --- | --- | --- |
| `noto-sans-runic.woff2` | Noto Sans Runic (Noto Project Authors), SIL OFL 1.1, downloaded unmodified from Google Fonts on 2026-11-29 (`https://fonts.googleapis.com/css2?family=Noto+Sans+Runic&text=...` with U+16A0 to U+16F8) | Source of the scramble glyphs | Google Fonts |
| `spookify-scramble.woff2` | Spookify Scramble, a modified subset of Noto Sans Runic, SIL OFL 1.1 (`OFL-spookify-scramble.txt`) | Scrambled text on hackathon pages | `python scripts/dev/build-runic-scramble.py` (needs `pip install fonttools brotli`, development only) writes this file and `spookify-scramble.map.json`; `node scripts/generate-devpost-hackathon-font.mjs [--check]` embeds it in `src/sites/devpost-hackathon/scramble-font.js` |
Printable ASCII and the typographic punctuation each map to a runic glyph (letters and digits get a glyph of their own, a seeded shuffle), so text reads as an unknown script and glyph widths vary. Space and no-break space are empty with the 278/1000 em Arial advance. `unitsPerEm` is 1180, which shrinks the runic capitals to body-text size. Other characters are not in the font, so the browser uses the next font in the stack.
## Bestiary fonts: refresh

The `text=` value was the printable ASCII range plus × — – ‘ ’ “ ” … é è ï ü ·. Google ignored it for IM Fell English and served its full Latin subset (about 58 KB each). To refresh, request that CSS with a current Chrome user agent, download the `woff2` URL it returns, and run the generator.
