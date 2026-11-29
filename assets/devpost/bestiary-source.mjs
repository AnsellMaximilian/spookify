// Development source of the shared Devpost Bestiary content (lore, stage notes, symbol meanings,
// riddle wording). scripts/generate-devpost-bestiary-data.mjs combines it with the game's own frozen
// structures (METHOD_RULES in src/sites/devpost-hackathon/method-rules.js and TAG_TABLE,
// DEFAULT_SEQUENCE in tag-table.js) and writes bestiary-data.js into both Devpost packages.
// Not shipped. Text is original, with no real people, brands or sponsors.

export const DEMON_LORE = [
  {
    id: 'horned-widow',
    name: 'Horned Widow',
    epithet: 'She Who Keeps the Vigil',
    description: 'A long-haired demon with two curved horns, wrapped in a ragged gown the colour of old ash. She sits beside the coffin and does not leave.',
    notes: [
      { label: 'Habitat', text: 'Crypt benches, wakes, and the last pew of empty chapels.' },
      { label: 'Temperament', text: 'Patient and silent. She counts the mourners and forgets none.' },
      { label: 'Warning', text: 'Never lift her hair. What she guards sleeps lightly.' },
    ],
  },
  {
    id: 'pale-hollow',
    name: 'Pale Hollow',
    epithet: 'The Grey Watcher',
    description: 'A hairless grey demon with three eyes, dressed in a plain sackcloth shift. Its third eye opens only when the room is quiet.',
    notes: [
      { label: 'Habitat', text: 'Stairwells, cellar doors, and the gap beneath a shut lid.' },
      { label: 'Temperament', text: 'Curious and slow. It studies the living the way a clerk studies a ledger.' },
      { label: 'Warning', text: 'If all three eyes are open, stop speaking and leave.' },
    ],
  },
  {
    id: 'wrapped-brute',
    name: 'Wrapped Brute',
    epithet: 'The Burden Bearer',
    description: 'A broad-shouldered demon with a single horn, bound in charcoal burial wraps. It carries the weight that others were buried to avoid.',
    notes: [
      { label: 'Habitat', text: 'Charnel yards, deep graves, and the foot of a sealed tomb.' },
      { label: 'Temperament', text: 'Heavy and dull. It rests for years, then wakes without warning.' },
      { label: 'Warning', text: 'Do not loosen the wraps. They hold more than cloth.' },
    ],
  },
];

// What each Demon_Stage means. Stage 1 is the closed-eyes image; a Mistake advances the stage.
export const STAGE_NOTES = [
  { stage: 1, label: 'Dormant', text: 'Eyes shut. The demon sleeps and the ritual is untouched.' },
  { stage: 2, label: 'Stirring', text: 'Eyes half open after the first Mistake. The ritual starts over from its first step.' },
  { stage: 3, label: 'Awake', text: 'Eyes fully open after the second Mistake. One more Mistake and the demon possesses you.' },
];

// Letters name the Symbol_Kinds in the game (kind index 0, 1, 2). Names and meanings are for the player.
export const SYMBOL_META = [
  { index: 0, key: 'a', name: 'Fresh Seal', ring: 'single ring', meaning: 'A circle of wet red around a plain cross. Marks a thing newly spoken.' },
  { index: 1, key: 'b', name: 'Dried Seal', ring: 'double ring', meaning: 'A circle of rust-red around a crescent. Marks a thing long since written.' },
  { index: 2, key: 'c', name: 'Black Seal', ring: 'dotted ring', meaning: 'A circle of black-red around a three-pointed star. Marks a thing best left buried.' },
];

// Where each Content_Tab sits in a riddle. The riddle never names a Symbol or a hackathon.
export const TAB_PHRASES = {
  overview: { tab: 'Overview', phrase: 'the threshold, where every visitor first arrives' },
  resources: { tab: 'Resources', phrase: 'the cellar of tools, where the helpful things are stored' },
  rules: { tab: 'Rules', phrase: 'the ledger of laws, where the terms are written' },
};

export const STEP_WORDS = ['First', 'Second', 'Third'];

export const TAG_RULES = {
  intro: 'The first tag a hackathon lists picks the order of the three seals. Only the first tag counts.',
  unlisted: 'A tag that is not in the table is hashed: FNV-1a 32-bit over its lowercase text gives a number h. The first seal is h mod 3, the second is (first + 1 + (h div 3 mod 2)) mod 3, and the third is the one left over.',
  none: 'A hackathon with no tag uses the default order.',
  pageSize: 10,
};
