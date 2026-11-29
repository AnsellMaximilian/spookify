# Bestiary fonts (development sources)

Latin subsets (Basic Latin plus a few typographic marks) of three SIL Open Font License 1.1 fonts, downloaded unmodified from Google Fonts on 2026-11-28. `scripts/generate-devpost-fonts.mjs` embeds them in `src/sites/devpost/bestiary-fonts.js`. The licences are kept next to the files.

| File | Font | Used for | Source |
| --- | --- | --- | --- |
| `im-fell-english-regular.woff2` | IM Fell English, regular (Igino Marini) | Bestiary body text | `https://fonts.googleapis.com/css2?family=IM+Fell+English&text=...` |
| `im-fell-english-italic.woff2` | IM Fell English, italic | Epithet and photo caption | `https://fonts.googleapis.com/css2?family=IM+Fell+English:ital@1&text=...` |
| `metamorphous-regular.woff2` | Metamorphous (Sorkin Type Co) | Book title, demon names, note labels | `https://fonts.googleapis.com/css2?family=Metamorphous&text=...` |

The `text=` value was the printable ASCII range plus × — – ‘ ’ “ ” … é è ï ü ·. Google ignored it for IM Fell English and served its full Latin subset (about 58 KB each). To refresh, request that CSS with a current Chrome user agent, download the `woff2` URL it returns, and run the generator.
