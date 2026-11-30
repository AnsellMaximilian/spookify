// GENERATED, do not edit, run `node scripts/generate-devpost-bestiary-data.mjs`.
// Shared Devpost Bestiary data: source assets/devpost/bestiary-source.mjs plus METHOD_RULES and TAG_TABLE
// from assets/devpost/legacy-ritual-rules.mjs. Concatenated into the package scope: plain declarations, no
// import/export, no extension APIs. Riddles name tabs only; no hackathon's Ritual_Sequence appears here.

const DEMON_LORE = Object.freeze([
  Object.freeze({
    id: "horned-widow",
    name: "Horned Widow",
    epithet: "She Who Keeps the Vigil",
    description: "A long-haired demon with two curved horns, wrapped in a ragged gown the colour of old ash. She sits beside the coffin and does not leave.",
    notes: Object.freeze([
      Object.freeze({
        label: "Habitat",
        text: "Crypt benches, wakes, and the last pew of empty chapels.",
      }),
      Object.freeze({
        label: "Temperament",
        text: "Patient and silent. She counts the mourners and forgets none.",
      }),
      Object.freeze({
        label: "Warning",
        text: "Never lift her hair. What she guards sleeps lightly.",
      }),
    ]),
  }),
  Object.freeze({
    id: "pale-hollow",
    name: "Pale Hollow",
    epithet: "The Grey Watcher",
    description: "A hairless grey demon with three eyes, dressed in a plain sackcloth shift. Its third eye opens only when the room is quiet.",
    notes: Object.freeze([
      Object.freeze({
        label: "Habitat",
        text: "Stairwells, cellar doors, and the gap beneath a shut lid.",
      }),
      Object.freeze({
        label: "Temperament",
        text: "Curious and slow. It studies the living the way a clerk studies a ledger.",
      }),
      Object.freeze({
        label: "Warning",
        text: "If all three eyes are open, stop speaking and leave.",
      }),
    ]),
  }),
  Object.freeze({
    id: "wrapped-brute",
    name: "Wrapped Brute",
    epithet: "The Burden Bearer",
    description: "A broad-shouldered demon with a single horn, bound in charcoal burial wraps. It carries the weight that others were buried to avoid.",
    notes: Object.freeze([
      Object.freeze({
        label: "Habitat",
        text: "Charnel yards, deep graves, and the foot of a sealed tomb.",
      }),
      Object.freeze({
        label: "Temperament",
        text: "Heavy and dull. It rests for years, then wakes without warning.",
      }),
      Object.freeze({
        label: "Warning",
        text: "Do not loosen the wraps. They hold more than cloth.",
      }),
    ]),
  }),
]);

const STAGE_NOTES = Object.freeze([
  Object.freeze({
    stage: 1,
    label: "Dormant",
    text: "Eyes shut. The demon sleeps and the ritual is untouched.",
  }),
  Object.freeze({
    stage: 2,
    label: "Stirring",
    text: "Eyes half open after the first Mistake. The ritual starts over from its first step.",
  }),
  Object.freeze({
    stage: 3,
    label: "Awake",
    text: "Eyes fully open after the second Mistake. One more Mistake and the demon possesses you.",
  }),
]);

const SYMBOL_META = Object.freeze([
  Object.freeze({
    index: 0,
    key: "a",
    name: "Fresh Seal",
    ring: "single ring",
    meaning: "A circle of wet red around a plain cross. Marks a thing newly spoken.",
  }),
  Object.freeze({
    index: 1,
    key: "b",
    name: "Dried Seal",
    ring: "double ring",
    meaning: "A circle of rust-red around a crescent. Marks a thing long since written.",
  }),
  Object.freeze({
    index: 2,
    key: "c",
    name: "Black Seal",
    ring: "dotted ring",
    meaning: "A circle of black-red around a three-pointed star. Marks a thing best left buried.",
  }),
]);

const METHOD_RULE_RIDDLES = Object.freeze([
  Object.freeze({
    id: "horned-widow",
    lines: Object.freeze([
      "First, look in the threshold, where every visitor first arrives.",
      "Second, look in the ledger of laws, where the terms are written.",
      "Third, look in the cellar of tools, where the helpful things are stored.",
    ]),
    text: "First, look in the threshold, where every visitor first arrives. Second, look in the ledger of laws, where the terms are written. Third, look in the cellar of tools, where the helpful things are stored. In each place, answer with the seal the hackathon's first tag calls for.",
  }),
  Object.freeze({
    id: "pale-hollow",
    lines: Object.freeze([
      "First, look in the cellar of tools, where the helpful things are stored.",
      "Second, look in the threshold, where every visitor first arrives.",
      "Third, look in the ledger of laws, where the terms are written.",
    ]),
    text: "First, look in the cellar of tools, where the helpful things are stored. Second, look in the threshold, where every visitor first arrives. Third, look in the ledger of laws, where the terms are written. In each place, answer with the seal the hackathon's first tag calls for.",
  }),
  Object.freeze({
    id: "wrapped-brute",
    lines: Object.freeze([
      "First, look in the ledger of laws, where the terms are written.",
      "Second, look in the cellar of tools, where the helpful things are stored.",
      "Third, look in the threshold, where every visitor first arrives.",
    ]),
    text: "First, look in the ledger of laws, where the terms are written. Second, look in the cellar of tools, where the helpful things are stored. Third, look in the threshold, where every visitor first arrives. In each place, answer with the seal the hackathon's first tag calls for.",
  }),
]);

const TAG_TABLE_DISPLAY = Object.freeze({
  pageSize: 10,
  rows: Object.freeze([
    Object.freeze({
      tag: "ar/vr",
      sequence: Object.freeze([0, 1, 2]),
    }),
    Object.freeze({
      tag: "beginner friendly",
      sequence: Object.freeze([0, 2, 1]),
    }),
    Object.freeze({
      tag: "blockchain",
      sequence: Object.freeze([1, 0, 2]),
    }),
    Object.freeze({
      tag: "covid-19",
      sequence: Object.freeze([1, 2, 0]),
    }),
    Object.freeze({
      tag: "communication",
      sequence: Object.freeze([2, 0, 1]),
    }),
    Object.freeze({
      tag: "cybersecurity",
      sequence: Object.freeze([2, 1, 0]),
    }),
    Object.freeze({
      tag: "databases",
      sequence: Object.freeze([0, 1, 2]),
    }),
    Object.freeze({
      tag: "design",
      sequence: Object.freeze([0, 2, 1]),
    }),
    Object.freeze({
      tag: "devops",
      sequence: Object.freeze([1, 0, 2]),
    }),
    Object.freeze({
      tag: "e-commerce/retail",
      sequence: Object.freeze([1, 2, 0]),
    }),
    Object.freeze({
      tag: "education",
      sequence: Object.freeze([2, 0, 1]),
    }),
    Object.freeze({
      tag: "enterprise",
      sequence: Object.freeze([2, 1, 0]),
    }),
    Object.freeze({
      tag: "fintech",
      sequence: Object.freeze([0, 1, 2]),
    }),
    Object.freeze({
      tag: "gaming",
      sequence: Object.freeze([0, 2, 1]),
    }),
    Object.freeze({
      tag: "health",
      sequence: Object.freeze([1, 0, 2]),
    }),
    Object.freeze({
      tag: "iot",
      sequence: Object.freeze([1, 2, 0]),
    }),
    Object.freeze({
      tag: "lifehacks",
      sequence: Object.freeze([2, 0, 1]),
    }),
    Object.freeze({
      tag: "low/no code",
      sequence: Object.freeze([2, 1, 0]),
    }),
    Object.freeze({
      tag: "machine learning/ai",
      sequence: Object.freeze([0, 1, 2]),
    }),
    Object.freeze({
      tag: "mobile",
      sequence: Object.freeze([0, 2, 1]),
    }),
    Object.freeze({
      tag: "music/art",
      sequence: Object.freeze([1, 0, 2]),
    }),
    Object.freeze({
      tag: "open ended",
      sequence: Object.freeze([1, 2, 0]),
    }),
    Object.freeze({
      tag: "productivity",
      sequence: Object.freeze([2, 0, 1]),
    }),
    Object.freeze({
      tag: "quantum",
      sequence: Object.freeze([2, 1, 0]),
    }),
    Object.freeze({
      tag: "robotic process automation",
      sequence: Object.freeze([0, 1, 2]),
    }),
    Object.freeze({
      tag: "serverless",
      sequence: Object.freeze([0, 2, 1]),
    }),
    Object.freeze({
      tag: "social good",
      sequence: Object.freeze([1, 0, 2]),
    }),
    Object.freeze({
      tag: "voice skills",
      sequence: Object.freeze([1, 2, 0]),
    }),
    Object.freeze({
      tag: "web",
      sequence: Object.freeze([2, 0, 1]),
    }),
  ]),
  defaultSequence: Object.freeze([0, 1, 2]),
  intro: "The first tag a hackathon lists picks the order of the three seals. Only the first tag counts.",
  unlisted: "A tag that is not in the table is hashed: FNV-1a 32-bit over its lowercase text gives a number h. The first seal is h mod 3, the second is (first + 1 + (h div 3 mod 2)) mod 3, and the third is the one left over.",
  none: "A hackathon with no tag uses the default order.",
});
