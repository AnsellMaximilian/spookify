// Devpost bestiary lore: one frozen entry per demon kind, written for this project.
// Loaded the way scripts/lib/project.mjs loads every package script: the file is
// concatenated into a function scope, so it uses plain declarations, no import/export,
// and no extension APIs. bestiary.js reads DEMON_LORE and writes the text with textContent.
// Each entry keeps description plus note text under 600 characters.

const DEMON_LORE = Object.freeze([
  Object.freeze({
    id: 'horned-widow',
    name: 'Horned Widow',
    epithet: 'She Who Keeps the Vigil',
    description: 'A long-haired demon with two curved horns, wrapped in a ragged gown the colour of old ash. She sits beside the coffin and does not leave.',
    notes: Object.freeze([
      Object.freeze({ label: 'Habitat', text: 'Crypt benches, wakes, and the last pew of empty chapels.' }),
      Object.freeze({ label: 'Temperament', text: 'Patient and silent. She counts the mourners and forgets none.' }),
      Object.freeze({ label: 'Warning', text: 'Never lift her hair. What she guards sleeps lightly.' }),
    ]),
  }),
  Object.freeze({
    id: 'pale-hollow',
    name: 'Pale Hollow',
    epithet: 'The Grey Watcher',
    description: 'A hairless grey demon with three eyes, dressed in a plain sackcloth shift. Its third eye opens only when the room is quiet.',
    notes: Object.freeze([
      Object.freeze({ label: 'Habitat', text: 'Stairwells, cellar doors, and the gap beneath a shut lid.' }),
      Object.freeze({ label: 'Temperament', text: 'Curious and slow. It studies the living the way a clerk studies a ledger.' }),
      Object.freeze({ label: 'Warning', text: 'If all three eyes are open, stop speaking and leave.' }),
    ]),
  }),
  Object.freeze({
    id: 'wrapped-brute',
    name: 'Wrapped Brute',
    epithet: 'The Burden Bearer',
    description: 'A broad-shouldered demon with a single horn, bound in charcoal burial wraps. It carries the weight that others were buried to avoid.',
    notes: Object.freeze([
      Object.freeze({ label: 'Habitat', text: 'Charnel yards, deep graves, and the foot of a sealed tomb.' }),
      Object.freeze({ label: 'Temperament', text: 'Heavy and dull. It rests for years, then wakes without warning.' }),
      Object.freeze({ label: 'Warning', text: 'Do not loosen the wraps. They hold more than cloth.' }),
    ]),
  }),
]);
