// Frozen snapshot of the retired hackathon ritual rules (per-demon tab order and the First_Tag table).
// The home-page package's Bestiary (src/sites/devpost/bestiary.js) still prints the riddles and the tag table,
// so scripts/generate-devpost-bestiary-data.mjs reads them from here. The hackathon package no longer uses
// them: its ritual is one fixed cycle per demon (src/sites/devpost-hackathon/cycles.js). Not shipped.
const METHOD_RULES = Object.freeze({
  'horned-widow': Object.freeze(['overview', 'rules', 'resources']),
  'pale-hollow': Object.freeze(['resources', 'overview', 'rules']),
  'wrapped-brute': Object.freeze(['rules', 'resources', 'overview']),
});




const DEFAULT_SEQUENCE = Object.freeze([0, 1, 2]);

const TAG_TABLE = Object.freeze({
  'ar/vr': Object.freeze([0, 1, 2]),
  'beginner friendly': Object.freeze([0, 2, 1]),
  'blockchain': Object.freeze([1, 0, 2]),
  'covid-19': Object.freeze([1, 2, 0]),
  'communication': Object.freeze([2, 0, 1]),
  'cybersecurity': Object.freeze([2, 1, 0]),
  'databases': Object.freeze([0, 1, 2]),
  'design': Object.freeze([0, 2, 1]),
  'devops': Object.freeze([1, 0, 2]),
  'e-commerce/retail': Object.freeze([1, 2, 0]),
  'education': Object.freeze([2, 0, 1]),
  'enterprise': Object.freeze([2, 1, 0]),
  'fintech': Object.freeze([0, 1, 2]),
  'gaming': Object.freeze([0, 2, 1]),
  'health': Object.freeze([1, 0, 2]),
  'iot': Object.freeze([1, 2, 0]),
  'lifehacks': Object.freeze([2, 0, 1]),
  'low/no code': Object.freeze([2, 1, 0]),
  'machine learning/ai': Object.freeze([0, 1, 2]),
  'mobile': Object.freeze([0, 2, 1]),
  'music/art': Object.freeze([1, 0, 2]),
  'open ended': Object.freeze([1, 2, 0]),
  'productivity': Object.freeze([2, 0, 1]),
  'quantum': Object.freeze([2, 1, 0]),
  'robotic process automation': Object.freeze([0, 1, 2]),
  'serverless': Object.freeze([0, 2, 1]),
  'social good': Object.freeze([1, 0, 2]),
  'voice skills': Object.freeze([1, 2, 0]),
  'web': Object.freeze([2, 0, 1]),
});


export { METHOD_RULES, TAG_TABLE, DEFAULT_SEQUENCE };
