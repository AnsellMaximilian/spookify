// Generates bestiary-data.js into src/sites/devpost/ (full: lore, stage notes, symbols, riddles, tag table)
// and src/sites/devpost-hackathon/ (slim: lore, stage notes, symbols; its ritual is one cycle per demon).
// Sources: assets/devpost/bestiary-source.mjs (lore, stage notes, symbols, wording) and, for the full file,
// the frozen snapshot assets/devpost/legacy-ritual-rules.mjs (METHOD_RULES, TAG_TABLE, DEFAULT_SEQUENCE).
// Usage: node scripts/generate-devpost-bestiary-data.mjs [--check]
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Script } from 'node:vm';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'assets', 'devpost', 'bestiary-source.mjs');
const RULES = path.join(ROOT, 'assets', 'devpost', 'legacy-ritual-rules.mjs');
export const OUTPUTS = [
  { file: path.join(ROOT, 'src', 'sites', 'devpost-hackathon', 'bestiary-data.js'), full: false },
  { file: path.join(ROOT, 'src', 'sites', 'devpost', 'bestiary-data.js'), full: true },
];
const REGENERATE_HINT = 'run node scripts/generate-devpost-bestiary-data.mjs';

// Frozen literal source for plain data (objects, arrays, strings, numbers).
function literal(value, indent = '') {
  const inner = `${indent}  `;
  if (Array.isArray(value)) {
    if (value.every((item) => typeof item === 'number')) return `Object.freeze([${value.join(', ')}])`;
    return `Object.freeze([\n${value.map((item) => `${inner}${literal(item, inner)},`).join('\n')}\n${indent}])`;
  }
  if (value && typeof value === 'object') {
    return `Object.freeze({\n${Object.entries(value).map(([key, item]) => `${inner}${/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)}: ${literal(item, inner)},`).join('\n')}\n${indent}})`;
  }
  return JSON.stringify(value);
}

export async function generate(full = true) {
  const source = await import(`${pathToFileURL(SOURCE).href}`);
  const game = await import(`${pathToFileURL(RULES).href}`);
  const { DEMON_LORE, STAGE_NOTES, SYMBOL_META, TAB_PHRASES, STEP_WORDS, TAG_RULES } = source;

  const riddles = DEMON_LORE.map((lore) => {
    const tabs = game.METHOD_RULES[lore.id];
    if (!Array.isArray(tabs) || tabs.length !== 3) throw new Error(`METHOD_RULES has no three-step rule for ${lore.id}`);
    const lines = tabs.map((tab, step) => {
      if (!TAB_PHRASES[tab]) throw new Error(`No riddle phrase for tab ${tab}`);
      return `${STEP_WORDS[step]}, look in ${TAB_PHRASES[tab].phrase}.`;
    });
    return { id: lore.id, lines, text: `${lines.join(' ')} In each place, answer with the seal the hackathon's first tag calls for.` };
  });

  const tagRows = Object.entries(game.TAG_TABLE).map(([tag, sequence]) => ({ tag, sequence: [...sequence] }));
  const tagTable = {
    pageSize: TAG_RULES.pageSize,
    rows: tagRows,
    defaultSequence: [...game.DEFAULT_SEQUENCE],
    intro: TAG_RULES.intro,
    unlisted: TAG_RULES.unlisted,
    none: TAG_RULES.none,
  };

  if (!full) {
    return [
      '// GENERATED, do not edit, run `node scripts/generate-devpost-bestiary-data.mjs`.',
      '// Devpost hackathon Bestiary data: source assets/devpost/bestiary-source.mjs. Concatenated into the package',
      '// scope: plain declarations, no import/export, no extension APIs. The cycle of seals comes from cycles.js.',
      '',
      `const DEMON_LORE = ${literal(DEMON_LORE)};`,
      '',
      `const STAGE_NOTES = ${literal(STAGE_NOTES)};`,
      '',
      `const SYMBOL_META = ${literal(SYMBOL_META)};`,
      '',
    ].join('\n');
  }
  const header = [
    '// GENERATED, do not edit, run `node scripts/generate-devpost-bestiary-data.mjs`.',
    '// Shared Devpost Bestiary data: source assets/devpost/bestiary-source.mjs plus METHOD_RULES and TAG_TABLE',
    '// from assets/devpost/legacy-ritual-rules.mjs. Concatenated into the package scope: plain declarations, no',
    '// import/export, no extension APIs. Riddles name tabs only; no hackathon\'s Ritual_Sequence appears here.',
    '',
  ];
  return [
    ...header,
    `const DEMON_LORE = ${literal(DEMON_LORE)};`,
    '',
    `const STAGE_NOTES = ${literal(STAGE_NOTES)};`,
    '',
    `const SYMBOL_META = ${literal(SYMBOL_META)};`,
    '',
    `const METHOD_RULE_RIDDLES = ${literal(riddles)};`,
    '',
    `const TAG_TABLE_DISPLAY = ${literal(tagTable)};`,
    '',
  ].join('\n');
}

async function main() {
  if (process.argv.includes('--check')) {
    for (const { file: output, full } of OUTPUTS) {
      const text = await generate(full);
      let committed = null;
      try { committed = (await readFile(output, 'utf8')).replace(/\r\n/g, '\n'); } catch { /* treated as a difference */ }
      if (committed !== text) throw new Error(`${path.relative(ROOT, output).replace(/\\/g, '/')} is out of date: ${REGENERATE_HINT}`);
    }
    console.log('bestiary-data.js is up to date in both packages.');
    return;
  }
  for (const { file, full } of OUTPUTS) await writeFile(file, await generate(full), 'utf8');
  console.log(`Wrote bestiary-data.js to ${OUTPUTS.length} packages`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
