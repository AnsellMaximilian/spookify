// Generic package: the Creature and its pure rules.
//
// Escape routes: the Escape key dismisses a Creature or the Darkness, and
// "Clear page" in the popup removes the whole Stage.
//
// This file is concatenated after cobwebs.js in one shared scope by the build,
// so every top-level name here is unique to the Creature.

const SPAWN_MIN_MS = 8000;
const SPAWN_MAX_MS = 20000;
const IGNORE_LIMIT_MS = 8000;
const TAP_GOAL = 12;
const TAP_GAP_MS = 600;
const REDUCED_TAP_GAP_MS = 1500;
const DARKNESS_TIMEOUT_MS = 60000;
const ENTRY_TRANSITION_MS = 600;
const RELAPSE_TRANSITION_MS = 400;
const DARKNESS_FILL_MS = 800;
const MAX_STAGE_ELEMENTS = 40;

const DARKNESS_COLOR = 'rgb(10,10,10)'; // each channel at most 16
const DARKNESS_OPACITY = 0.97; // at least 0.95
const DARKNESS_VISUAL_GAP_MS = 340; // spaces visual changes to at most 3 a second

const CREATURE_SIDES = ['bottom', 'left', 'top', 'right'];

// Relative luminance (WCAG scale, 0 to 1) of the body at no ignore and at full ignore.
// The body shifts from charcoal to maroon (see creatureBodyBase); these numbers track that shift.
const CREATURE_BODY_LUMINANCE_CALM = 0.08;
const CREATURE_BODY_LUMINANCE_DARK = 0.04; // deep maroon, not black
// Relative luminance of the eye glow at base and at maximum intensity.
const CREATURE_EYE_LUMINANCE_CALM = 0.45;
const CREATURE_EYE_LUMINANCE_BRIGHT = 0.95;
// Eye movement in cycles per second at no ignore and at full ignore.
const CREATURE_EYE_RATE_CALM = 1;
const CREATURE_EYE_RATE_MAX = 3;

function creatureUnit(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(1, Math.max(0, number));
}

function pickCreatureSide(random) {
  const index = Math.min(CREATURE_SIDES.length - 1, Math.floor(creatureUnit(random()) * CREATURE_SIDES.length));
  return CREATURE_SIDES[index];
}

function pickSpawnInterval(random) {
  return SPAWN_MIN_MS + creatureUnit(random()) * (SPAWN_MAX_MS - SPAWN_MIN_MS);
}

// eyeIntensity and bodyLuminance both lie in [0, 1]-style ranges: eyeIntensity is
// 0 (calm) to 1 (maximum); bodyLuminance is the body's relative luminance.
function escalation(ignoreProgress) {
  const progress = creatureUnit(ignoreProgress);
  return {
    eyeIntensity: progress,
    bodyLuminance: CREATURE_BODY_LUMINANCE_CALM + (CREATURE_BODY_LUMINANCE_DARK - CREATURE_BODY_LUMINANCE_CALM) * progress,
  };
}

// Relative luminance of the eye glow for an eyeIntensity from escalation().
function creatureEyeLuminance(eyeIntensity) {
  return CREATURE_EYE_LUMINANCE_CALM + (CREATURE_EYE_LUMINANCE_BRIGHT - CREATURE_EYE_LUMINANCE_CALM) * creatureUnit(eyeIntensity);
}

// Eye movement in cycles per second for an eyeIntensity from escalation().
function creatureEyeRate(eyeIntensity) {
  return CREATURE_EYE_RATE_CALM + (CREATURE_EYE_RATE_MAX - CREATURE_EYE_RATE_CALM) * creatureUnit(eyeIntensity);
}

// WCAG contrast ratio between two relative luminances.
function creatureContrast(luminanceA, luminanceB) {
  const high = Math.max(luminanceA, luminanceB);
  const low = Math.min(luminanceA, luminanceB);
  return (high + 0.05) / (low + 0.05);
}

// tapTimestamps are non-decreasing times in ms. A tap more than tapGap after the
// previous one restarts the run at 1. cleared is true once any run reaches tapGoal;
// count is that goal when cleared, otherwise the length of the trailing run.
function tapState(tapTimestamps, tapGap, tapGoal) {
  let run = 0;
  let previous = 0;
  for (let index = 0; index < tapTimestamps.length; index += 1) {
    const time = tapTimestamps[index];
    run = index > 0 && time - previous <= tapGap ? run + 1 : 1;
    previous = time;
    if (run >= tapGoal) return { cleared: true, count: tapGoal };
  }
  return { cleared: false, count: run };
}

function clearProgress(count, tapGoal) {
  if (!(tapGoal > 0)) return 0;
  return creatureUnit(count / tapGoal);
}

// ---------------------------------------------------------------------------
// The Creature and the Encounter state machine (task 4.1).
//
// Encounter state lives in one object, `core`, inside createEncounter. Later tasks extend
// it: the Darkness adds the 'darkening' and 'clearing' branches (onIgnoreLimit, the
// timers and the overlay), and escape/visibility handling reuses schedule(), cancelAll()
// and dispose(). Every deferred callback goes through guarded(), so a callback that fires
// after an abort, a dispose or a state change is a no-op.
// ---------------------------------------------------------------------------

const CREATURE_SVG_NS = 'http://www.w3.org/2000/svg';
const CREATURE_SIZE = '28vmin'; // at most 28% per axis and 7.84% of the viewport area
const CREATURE_PAINT_MS = 50; // throttle for escalation updates
const CREATURE_MIN_STEPS = 3; // reduced motion: 0, 1/3, 2/3, 1
// Rotation that turns the upright drawing (head up) toward the viewport centre.
const CREATURE_ROTATION = { bottom: 0, top: 180, left: 90, right: -90 };
// Where the Creature rests (anchored to its edge) and where it hides, per side.
const CREATURE_HIDDEN_OFFSET = { bottom: 'translateY(100%)', top: 'translateY(-100%)', left: 'translateX(-100%)', right: 'translateX(100%)' };

// Neck: narrow under the chin, flaring in a curve into the chest so no square corners show.
const NECK_PATH = 'M41 54 L59 54 C59 62 62 65 72 68 L28 68 C38 65 41 62 41 54 Z';
const creaturePartsBySvg = new WeakMap();
let creatureGradientSeq = 0;

function creatureSrgb(linear) {
  const value = Math.min(1, Math.max(0, linear));
  const encoded = value <= 0.0031308 ? 12.92 * value : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
  return Math.round(encoded * 255);
}

// Body base colour as [r, g, b]: charcoal when calm, deep maroon at full ignore.
const CREATURE_BODY_CALM_RGB = [70, 66, 70];
const CREATURE_BODY_MAROON_RGB = [122, 16, 34];
function creatureBodyBase(progress) {
  const t = creatureUnit(progress);
  return CREATURE_BODY_CALM_RGB.map((from, index) => from + (CREATURE_BODY_MAROON_RGB[index] - from) * t);
}
// Scales a colour toward black (factor < 1) or toward white (factor > 1) as an rgb() string.
function creatureShade(rgb, factor) {
  const channel = (value) => Math.round(Math.min(255, Math.max(0, factor <= 1 ? value * factor : value + (255 - value) * (factor - 1))));
  return 'rgb(' + channel(rgb[0]) + ',' + channel(rgb[1]) + ',' + channel(rgb[2]) + ')';
}
// Neutral dark body colour with the given relative luminance.
function creatureBodyColor(luminance) {
  const channel = creatureSrgb(luminance);
  return 'rgb(' + channel + ',' + channel + ',' + channel + ')';
}
// Amber eye colour: red channel full, blue a fifth of green, green solved from the luminance.
function creatureEyeColor(luminance) {
  const red = 1;
  const rest = (luminance - 0.2126 * red) / (0.7152 + 0.0722 * 0.2);
  const green = Math.min(1, Math.max(0, rest));
  return 'rgb(' + creatureSrgb(red) + ',' + creatureSrgb(green) + ',' + creatureSrgb(green * 0.2) + ')';
}

function creatureNode(doc, name, attributes) {
  const node = doc.createElementNS(CREATURE_SVG_NS, name);
  for (const key of Object.keys(attributes)) node.setAttribute(key, attributes[key]);
  return node;
}

// Eye geometry in the upright drawing: centre, size relative to the others, and the side the
// outer corner sits on (-1 left, 1 right, 0 none). Eyes slant down toward the nose.
const CREATURE_EYES = [
  { cx: 37, cy: 38, size: 1, slant: -1 },
  { cx: 63, cy: 38, size: 1, slant: 1 },
  { cx: 50, cy: 25, size: 0.7, slant: 0 },
];
const CREATURE_EYE_POP = 0.6; // extra scale at full ignore: eyes grow 1.6 times
const CREATURE_GAZE_X = 2.3; // furthest the pupil moves sideways inside the eye, in drawing units
const CREATURE_GAZE_Y = 1.1;
const CREATURE_GAZE_NEAR_PX = 80; // a cursor closer than this to an eye moves the pupil only part way
const CREATURE_UPPER_TEETH = [4.4, 2.8, 6, 3.4, 6.8, 3, 5.2, 3.6, 7, 3, 5.8, 2.8, 4.6];
const CREATURE_LOWER_TEETH = [3.4, 5, 2.6, 5.8, 3.2, 4.6, 2.8, 6, 3.2, 4.2, 2.6];

// Pupil offset for a cursor at (dx, dy) screen pixels from the eye. rotation is the Creature's
// turn in degrees. Returns local unit-range x and y (each within -1..1), so the pupil looks at
// the cursor whichever side the Creature sits on.
function creatureGaze(dx, dy, rotation) {
  const distance = Math.hypot(dx, dy);
  if (!(distance > 0)) return { x: 0, y: 0 };
  const turn = (-rotation * Math.PI) / 180;
  const x = dx * Math.cos(turn) - dy * Math.sin(turn);
  const y = dx * Math.sin(turn) + dy * Math.cos(turn);
  const strength = Math.min(1, distance / CREATURE_GAZE_NEAR_PX);
  return { x: (x / distance) * strength, y: (y / distance) * strength };
}

function creatureMix(rgb, other, amount) {
  return rgb.map((value, index) => Math.round(value + (other[index] - value) * amount));
}

function creatureEyeRgb(luminance) {
  return creatureEyeColor(luminance).match(/\d+/g).map(Number);
}

// Tooth path: slim triangles along a lip curve. Heights alternate so the row looks uneven.
function creatureTeethPath(heights, x0, x1, edgeY, direction) {
  const step = (x1 - x0) / (heights.length - 1);
  let path = '';
  heights.forEach((height, index) => {
    const x = x0 + step * index;
    const u = (x - 50) / 22;
    const y = edgeY(x, 1 - u * u);
    const lean = index % 2 === 0 ? 0.35 : -0.3;
    path += 'M' + (x - 1).toFixed(2) + ' ' + y.toFixed(2) + ' L' + (x + 1).toFixed(2) + ' ' + y.toFixed(2)
      + ' L' + (x + lean).toFixed(2) + ' ' + (y + direction * height).toFixed(2) + ' Z ';
  });
  return path;
}

// Applies escalation to a built Creature: body colour, eye colour, eye size and halo, mouth.
// The third argument is unused; the pupils follow the cursor (see updateCreatureGaze).
function paintCreature(parts, ignoreProgress) {
  const level = escalation(ignoreProgress);
  const base = creatureBodyBase(ignoreProgress);
  parts.bodyStops[0].setAttribute('stop-color', creatureShade(base, 1.45));
  parts.bodyStops[1].setAttribute('stop-color', creatureShade(base, 1));
  parts.bodyStops[2].setAttribute('stop-color', creatureShade(base, 0.35));
  const luminance = creatureEyeLuminance(level.eyeIntensity);
  const eye = creatureEyeColor(luminance);
  const eyeRgb = creatureEyeRgb(luminance);
  // The core burns towards white-yellow as the ignore time runs out; the rim stays deep.
  parts.irisStops[0].setAttribute('stop-color', 'rgb(' + creatureMix(creatureEyeRgb(Math.min(1, luminance + 0.3)), [255, 250, 225], 0.25 + 0.6 * level.eyeIntensity).join(',') + ')');
  parts.irisStops[1].setAttribute('stop-color', eye);
  parts.irisStops[2].setAttribute('stop-color', 'rgb(' + creatureMix(eyeRgb, [120, 10, 0], 0.55).join(',') + ')');
  // The halo is redder than the eye, so a burning eye lights the face ember-red, not yellow.
  const haloColor = 'rgb(' + creatureMix(eyeRgb, [255, 50, 8], 0.55).join(',') + ')';
  for (const stop of parts.haloStops) stop.setAttribute('stop-color', haloColor);
  const intensity = level.eyeIntensity;
  const scale = 1 + CREATURE_EYE_POP * intensity;
  parts.eyes.forEach((entry) => {
    entry.group.setAttribute('transform', 'translate(' + entry.cx + ' ' + entry.cy + ') scale(' + (scale * entry.size).toFixed(3) + ')');
    entry.halo.setAttribute('opacity', (0.3 + 0.45 * intensity).toFixed(2));
    entry.bloom.setAttribute('opacity', (0.3 * intensity * intensity).toFixed(2));
  });
  // The jaw opens as the Creature is ignored.
  const gap = 1.5 + 5.5 * intensity;
  parts.mouthInterior.setAttribute('d', 'M28 51.5 Q50 47.5 72 51.5 Q50 ' + (58 + gap * 1.3).toFixed(2) + ' 28 51.5 Z');
  parts.lowerTeeth.setAttribute('d', creatureTeethPath(CREATURE_LOWER_TEETH, 33, 67, (x, bow) => 51.5 + (3.5 + gap * 0.65) * bow - 0.4, -1));
  parts.mouthGlow.setAttribute('opacity', (0.15 + 0.6 * intensity).toFixed(2));
  return level;
}

// Points every pupil at the cursor (clientX, clientY). The eye centres are mapped through the
// Creature's turn and box to screen pixels so the look is right on all four sides.
function updateCreatureGaze(parts, element, side, clientX, clientY) {
  if (!parts || !element || typeof element.getBoundingClientRect !== 'function') return;
  const rect = element.getBoundingClientRect();
  if (!(rect.width > 0)) return;
  const rotation = CREATURE_ROTATION[side] || 0;
  const turn = (rotation * Math.PI) / 180;
  const unit = rect.width / 100;
  const centreX = rect.left + rect.width / 2;
  const centreY = rect.top + rect.height / 2;
  for (const entry of parts.eyes) {
    const x = entry.cx - 50;
    const y = entry.cy - 50;
    const eyeX = centreX + unit * (x * Math.cos(turn) - y * Math.sin(turn));
    const eyeY = centreY + unit * (x * Math.sin(turn) + y * Math.cos(turn));
    const gaze = creatureGaze(clientX - eyeX, clientY - eyeY, rotation);
    entry.pupil.setAttribute('transform', 'translate(' + (gaze.x * CREATURE_GAZE_X).toFixed(2) + ' ' + (gaze.y * CREATURE_GAZE_Y).toFixed(2) + ')');
  }
}

// Inline SVG Creature: a gaunt horned head with a split, toothed jaw, a short neck and upper
// chest, three eyes. Drawn upright and rotated by side so the head faces the viewport centre.
// Only the shape group takes pointer events; the svg and the rest of the box stay click-through.
// doc defaults to the global document.
function buildCreatureSvg(side, ignoreProgress, doc) {
  const owner = doc || document;
  const svg = creatureNode(owner, 'svg', {
    viewBox: '0 0 100 100', width: '100%', height: '100%', 'aria-hidden': 'true', focusable: 'false',
  });
  svg.style.pointerEvents = 'none';
  svg.style.overflow = 'visible';
  // Ids are unique per Creature so two SVGs in one Stage never share a definition.
  creatureGradientSeq += 1;
  const id = 'spookify-creature-' + creatureGradientSeq;
  const ref = (name) => 'url(#' + id + '-' + name + ')';
  const defs = creatureNode(owner, 'defs', {});
  const stop = (offset, extra) => creatureNode(owner, 'stop', { offset, ...(extra || {}) });
  const make = (name, attributes) => creatureNode(owner, name, attributes);

  const bodyGradient = make('linearGradient', { id: id + '-body', gradientUnits: 'userSpaceOnUse', x1: '0', y1: '4', x2: '0', y2: '100' });
  const bodyStops = [stop('0'), stop('0.5'), stop('1')];
  bodyGradient.append(...bodyStops);
  // Edge shading: clear in the middle, dark at the rim, so the forms read as rounded.
  const shadeGradient = make('radialGradient', { id: id + '-shade', cx: '0.5', cy: '0.42', r: '0.62' });
  shadeGradient.append(stop('0.4', { 'stop-color': '#000', 'stop-opacity': '0' }), stop('1', { 'stop-color': '#000', 'stop-opacity': '0.7' }));
  const rimGradient = make('radialGradient', { id: id + '-rim', cx: '0.36', cy: '0.22', r: '0.55' });
  rimGradient.append(stop('0', { 'stop-color': '#ffd9d9', 'stop-opacity': '0.16' }), stop('1', { 'stop-color': '#ffd9d9', 'stop-opacity': '0' }));
  // Eye: hot core, bright body, deep rim. Halo and bloom spill light onto the face.
  const irisGradient = make('radialGradient', { id: id + '-iris' });
  const irisStops = [stop('0'), stop('0.55'), stop('1')];
  irisGradient.append(...irisStops);
  const haloGradient = make('radialGradient', { id: id + '-halo' });
  const haloStops = [stop('0.15', { 'stop-opacity': '0.85' }), stop('1', { 'stop-opacity': '0' })];
  haloGradient.append(...haloStops);
  const socketGradient = make('radialGradient', { id: id + '-socket' });
  socketGradient.append(stop('0.35', { 'stop-color': '#000', 'stop-opacity': '0.95' }), stop('1', { 'stop-color': '#000', 'stop-opacity': '0' }));
  const mouthGradient = make('radialGradient', { id: id + '-mouth', cx: '0.5', cy: '0.35', r: '0.7' });
  mouthGradient.append(stop('0', { 'stop-color': '#2a0508' }), stop('1', { 'stop-color': '#000' }));
  const mouthGlowGradient = make('radialGradient', { id: id + '-mouthglow', cx: '0.5', cy: '0.55', r: '0.5' });
  mouthGlowGradient.append(stop('0', { 'stop-color': '#ff4a1a', 'stop-opacity': '0.6' }), stop('1', { 'stop-color': '#ff4a1a', 'stop-opacity': '0' }));
  const toothGradient = make('linearGradient', { id: id + '-tooth', x1: '0', y1: '0', x2: '0', y2: '1' });
  toothGradient.append(stop('0', { 'stop-color': '#8d8672' }), stop('1', { 'stop-color': '#d8d0b8' }));
  const hollowGradient = make('radialGradient', { id: id + '-hollow' });
  hollowGradient.append(stop('0', { 'stop-color': '#000', 'stop-opacity': '0.55' }), stop('1', { 'stop-color': '#000', 'stop-opacity': '0' }));
  const chinShadow = make('radialGradient', { id: id + '-chin', gradientUnits: 'userSpaceOnUse', cx: '50', cy: '63', r: '15', gradientTransform: 'translate(0 63) scale(1 0.45) translate(0 -63)' });
  chinShadow.append(stop('0', { 'stop-color': '#000', 'stop-opacity': '0.5' }), stop('1', { 'stop-color': '#000', 'stop-opacity': '0' }));
  // Skin texture: fine noise lit from the upper left, multiplied into the body colour. The
  // region is limited to the drawing so the filter stays cheap.
  const texture = make('filter', { id: id + '-skin', filterUnits: 'userSpaceOnUse', x: '0', y: '0', width: '100', height: '100', 'color-interpolation-filters': 'sRGB' });
  const lightSource = make('feDistantLight', { azimuth: '235', elevation: '58' });
  const lighting = make('feDiffuseLighting', { in: 'grain', surfaceScale: '1.1', 'lighting-color': '#ffffff', result: 'lit' });
  lighting.append(lightSource);
  texture.append(
    make('feTurbulence', { type: 'fractalNoise', baseFrequency: '1.1 0.8', numOctaves: '4', seed: '11', result: 'grain' }),
    lighting,
    make('feComposite', { in: 'SourceGraphic', in2: 'lit', operator: 'arithmetic', k1: '1.2', k2: '0', k3: '0', k4: '0', result: 'skin' }),
    make('feComposite', { in: 'skin', in2: 'SourceAlpha', operator: 'in' }),
  );
  // Almond eye openings, outer corner raised.
  const almond = (slant) => {
    if (slant === 0) return 'M-6 0 Q0 -4.6 6 0 Q0 4.6 -6 0 Z';
    const out = -slant * 6.2;
    const inn = slant * 5.2;
    return 'M' + out + ' -1.8 Q' + (slant * -0.4) + ' -4.4 ' + inn + ' 1.6 Q' + (slant * -0.4) + ' 4.2 ' + out + ' -1.8 Z';
  };
  const clips = {};
  for (const slant of [-1, 0, 1]) {
    const clip = make('clipPath', { id: id + '-eye' + slant });
    clip.append(make('path', { d: almond(slant) }));
    clips[slant] = clip;
    defs.append(clip);
  }
  defs.append(bodyGradient, shadeGradient, rimGradient, irisGradient, haloGradient, socketGradient, mouthGradient, mouthGlowGradient, toothGradient, hollowGradient, chinShadow, texture);

  const turn = make('g', { transform: 'rotate(' + (CREATURE_ROTATION[side] || 0) + ' 50 50)' });
  const shape = make('g', { 'data-creature-shape': '' });
  shape.style.pointerEvents = 'none';

  const chestPath = 'M8 100 Q10 72 34 64 L66 64 Q90 72 92 100 Z';
  const hornPath = 'M31 24 C21 20 14 12 14 1 C20 8 28 11 40 14 Z M69 24 C79 20 86 12 86 1 C80 8 72 11 60 14 Z';
  const headPath = 'M50 8 C64 8 74 17 75 31 C76 41 72 49 66 56 L61 65 C57 69 43 69 39 65 L34 56 C28 49 24 41 25 31 C26 17 36 8 50 8 Z';
  const body = make('g', { fill: ref('body'), filter: ref('skin') });
  body.append(
    make('path', { d: chestPath }),
    make('path', { d: NECK_PATH }),
    make('path', { d: hornPath }),
    make('path', { d: headPath }),
  );
  const shading = make('g', {});
  shading.append(
    make('path', { d: chestPath, fill: ref('shade') }),
    make('path', { d: hornPath, fill: ref('shade') }),
    make('path', { d: headPath, fill: ref('shade') }),
    make('path', { d: headPath, fill: ref('rim') }),
    make('ellipse', { cx: '50', cy: '63', rx: '15', ry: '9', fill: ref('chin') }),
    // Hollow cheeks and temples.
    make('ellipse', { cx: '32', cy: '50', rx: '6', ry: '8', fill: ref('hollow') }),
    make('ellipse', { cx: '68', cy: '50', rx: '6', ry: '8', fill: ref('hollow') }),
  );
  // Heavy brow ridges, cracks, nostrils and horn ridges: thin dark lines that break up the skin.
  const lines = make('g', { fill: 'none', stroke: '#000', 'stroke-opacity': '0.5', 'stroke-width': '0.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  lines.append(
    make('path', { d: 'M27 33 Q36 29 47 37 M73 33 Q64 29 53 37 M43 24 Q50 19 57 24' , 'stroke-width': '1.3', 'stroke-opacity': '0.6' }),
    make('path', { d: 'M52 9 L50 15 L53 20 L51 23 M30 40 L34 44 L32 49 L35 53 M70 38 L66 43 L68 48 M45 62 L47 65 M56 61 L54 65' }),
    make('path', { d: 'M24 8 C22 6 20 4 19 2 M76 8 C78 6 80 4 81 2 M30 17 L25 12 M70 17 L75 12 M38 18 L33 14 M62 18 L67 14' }),
    make('path', { d: 'M48.6 44 Q49 47 50 47.4 M51.4 44 Q51 47 50 47.4 M50 34 L50 44', 'stroke-opacity': '0.4' }),
    make('path', { d: 'M40 30 Q50 28 60 30 M34 45 Q38 47 41 46 M66 45 Q62 47 59 46', 'stroke-opacity': '0.25' }),
  );

  // Mouth: dark interior with an ember glow, needle teeth above and below, a lip line.
  const mouth = make('g', {});
  const mouthInterior = make('path', { fill: ref('mouth') });
  const mouthGlow = make('ellipse', { cx: '50', cy: '57', rx: '18', ry: '5', fill: ref('mouthglow') });
  const upperTeeth = make('path', { d: creatureTeethPath(CREATURE_UPPER_TEETH, 31, 69, (x, bow) => 51.5 - 1.8 * bow + 0.4, 1), fill: ref('tooth'), stroke: '#0a0606', 'stroke-width': '0.2' });
  const lowerTeeth = make('path', { fill: ref('tooth'), stroke: '#0a0606', 'stroke-width': '0.2' });
  const lip = make('path', { d: 'M28 51.5 Q50 47.5 72 51.5', fill: 'none', stroke: '#050303', 'stroke-width': '0.9', 'stroke-linecap': 'round' });
  mouth.append(mouthInterior, mouthGlow, lowerTeeth, upperTeeth, lip);
  shape.append(defs, body, shading, lines, mouth);

  const eyes = [];
  for (const spec of CREATURE_EYES) {
    const group = make('g', {});
    const socket = make('ellipse', { cx: '0', cy: '0', rx: '9', ry: '6.5', fill: ref('socket') });
    const bloom = make('circle', { cx: '0', cy: '0', r: '17', fill: ref('halo') });
    const halo = make('circle', { cx: '0', cy: '0', r: '9', fill: ref('halo') });
    const open = make('g', { 'clip-path': ref('eye' + spec.slant) });
    const iris = make('circle', { cx: '0', cy: '0', r: '5.2', fill: ref('iris') });
    const pupil = make('ellipse', { cx: '0', cy: '0', rx: '0.9', ry: '3.4', fill: '#000' });
    open.append(iris, pupil);
    const lid = make('path', { d: almond(spec.slant), fill: 'none', stroke: '#000', 'stroke-opacity': '0.7', 'stroke-width': '0.5' });
    group.append(socket, bloom, halo, open, lid);
    shape.append(group);
    eyes.push({ ...spec, group, halo, bloom, pupil });
  }
  turn.append(shape);
  svg.append(turn);
  const parts = { shape, body, eyes, mouthInterior, mouthGlow, lowerTeeth, bodyStops, irisStops, haloStops };
  creaturePartsBySvg.set(svg, parts);
  paintCreature(parts, ignoreProgress);
  updateCreatureGazeCentred(parts);
  return svg;
}

// Pupils at rest in the middle of each eye (before a cursor is known, and under reduced motion).
function updateCreatureGazeCentred(parts) {
  for (const entry of parts.eyes) entry.pupil.setAttribute('transform', 'translate(0 0)');
}


function creatureStageCount(stage) {
  if (stage.children && typeof stage.children.length === 'number') return stage.children.length;
  return stage.childElementCount || 0;
}

// ---------------------------------------------------------------------------
// The creeping dark: while the Creature is ignored, four edge gradients (one per viewport
// side) deepen and spread toward the centre. Same profile as the dev.to package: at full
// extent each edge is near-opaque and the dark reaches 40% in; the middle stays readable.
// Entries are [distance from the edge in % of that axis, alpha].
// ---------------------------------------------------------------------------
const CREEP_PROFILE = [[0, 0.97], [20, 0.55], [30, 0.15], [35, 0.07], [40, 0]];
const CREEP_COLOR = '8, 0, 6';
// Stops and alphas both scale with extent (0..1), so the dark grows inward and deepens together.
function creepBackground(extent) {
  const e = creatureUnit(extent);
  const stops = CREEP_PROFILE
    .map(([position, alpha]) => 'rgba(' + CREEP_COLOR + ', ' + (alpha * e).toFixed(3) + ') ' + (position * e).toFixed(2) + '%')
    .join(', ');
  return ['to bottom', 'to top', 'to right', 'to left']
    .map((direction) => 'linear-gradient(' + direction + ', ' + stops + ')')
    .join(', ');
}
function createEncounter(options) {
  const {
    stage, signal, reducedMotion, addStyles,
    now = () => performance.now(),
    setTimer = (callback, delay) => setTimeout(callback, delay),
    clearTimer = (handle) => clearTimeout(handle),
    raf = (callback) => requestAnimationFrame(callback),
    cancelRaf = (handle) => cancelAnimationFrame(handle),
    random = () => Math.random(),
    // Injectable for tests; each defaults to the page global.
    eventTarget = typeof document === 'undefined' ? null : document, // receives keydown
    doc: visibilityDoc = typeof document === 'undefined' ? null : document, // visibilitychange and hidden
    matchMedia: matchMediaFn = typeof matchMedia === 'function' ? (query) => matchMedia(query) : null,
    // True while the browser reports the page is printing (no Darkness then).
    isPrinting = () => {
      try {
        return Boolean(matchMediaFn && matchMediaFn('print').matches);
      } catch (error) {
        return false;
      }
    },
  } = options;

  // addStyles is part of the context shape; startSite (task 4.4) installs the Stage CSS, and
  // everything the Creature needs to work is set inline, so it is not called here.
  void addStyles;

  const core = {
    state: 'waiting', // waiting | entering | shown | retreating | darkening | clearing | disposed
    reducedMotion: Boolean(reducedMotion), // fixed per Appearance; refreshed from latestReduced at the next one
    latestReduced: Boolean(reducedMotion), // follows the media query; read at the next Appearance and Darkness
    paused: false, // true while the tab is hidden
    side: null,
    element: null, // the Creature wrapper in the Stage
    parts: null,
    timers: new Set(),
    frame: null,
    ignoreStart: 0,
    lastPaint: 0,
    lastLevel: -1,
    pointer: null, // last cursor position { x, y } in viewport pixels
    gazeFrame: null,
    vignette: null, // the creeping edge dark while a Creature is shown
    darkness: null, // { root, fill, cover } while the Darkness exists
    darkReduced: false, // motion mode captured when the Darkness starts
    taps: [], // Clear_Tap timestamps of the current run
    gapTimer: null,
    visualTimer: null,
    lastVisual: -Infinity,
  };

  function alive(expected) {
    return !signal.aborted && core.state !== 'disposed' && (expected === undefined || core.state === expected);
  }

  // Runs callback later only if the Encounter is still in the expected state.
  function schedule(expected, delay, callback) {
    const handle = setTimer(() => {
      core.timers.delete(handle);
      if (alive(expected)) callback();
    }, delay);
    core.timers.add(handle);
    return handle;
  }

  function cancelFrame() {
    if (core.frame !== null) cancelRaf(core.frame);
    core.frame = null;
  }

  function cancelAll() {
    for (const handle of core.timers) clearTimer(handle);
    core.timers.clear();
    core.gapTimer = null;
    core.visualTimer = null;
    cancelFrame();
    if (core.gazeFrame !== null) cancelRaf(core.gazeFrame);
    core.gazeFrame = null;
  }

  function cancelTimer(handle) {
    if (handle === null) return;
    clearTimer(handle);
    core.timers.delete(handle);
  }

  function removeDarkness() {
    if (core.darkness && core.darkness.root.remove) core.darkness.root.remove();
    core.darkness = null;
    core.taps = [];
  }

  function removeCreature() {
    if (core.vignette && core.vignette.remove) core.vignette.remove();
    core.vignette = null;
    if (core.element && core.element.remove) core.element.remove();
    core.element = null;
    core.parts = null;
    core.side = null;
  }

  function armSpawn() {
    schedule('waiting', pickSpawnInterval(random), spawn);
  }

  function spawn() {
    // No room in the Stage: skip this visual and keep the cycle going.
    // The creeping dark and the Creature are added together, so both need room.
    if (creatureStageCount(stage) + 2 > MAX_STAGE_ELEMENTS) {
      armSpawn();
      return;
    }
    core.reducedMotion = core.latestReduced;
    const reduced = core.reducedMotion;
    const side = pickCreatureSide(random);
    const doc = stage.ownerDocument || document;
    const svg = buildCreatureSvg(side, 0, doc);
    const element = doc.createElement('div');
    element.setAttribute('aria-hidden', 'true');
    element.dataset.spookifyOrnament = 'creature';
    const style = element.style;
    style.position = 'fixed';
    style.width = CREATURE_SIZE;
    style.height = CREATURE_SIZE;
    style.pointerEvents = 'none';
    style.zIndex = '2'; // above the cobwebs and the Darkness
    style[side] = '0';
    if (side === 'bottom' || side === 'top') style.left = 'calc(50% - 14vmin)';
    else style.top = 'calc(50% - 14vmin)';
    // Hidden state first; the transition is switched on in the next frame.
    style.opacity = '0';
    style.transform = reduced ? 'none' : CREATURE_HIDDEN_OFFSET[side];
    element.append(svg);

    core.element = element;
    core.parts = creaturePartsBySvg.get(svg);
    core.side = side;
    core.lastLevel = -1;
    core.state = 'entering';
    const vignette = doc.createElement('div');
    vignette.setAttribute('aria-hidden', 'true');
    vignette.dataset.spookifyOrnament = 'creep';
    const vignetteStyle = vignette.style;
    vignetteStyle.position = 'fixed';
    vignetteStyle.top = '0';
    vignetteStyle.left = '0';
    vignetteStyle.right = '0';
    vignetteStyle.bottom = '0';
    vignetteStyle.pointerEvents = 'none';
    vignetteStyle.zIndex = '1'; // above the cobwebs, below the Creature
    vignetteStyle.background = reduced ? creepBackground(1) : creepBackground(0);
    vignetteStyle.opacity = reduced ? '0' : '1';
    core.vignette = vignette;
    stage.append(vignette);
    stage.append(element);
    core.parts.shape.addEventListener('pointerdown', onCreatureTap, { signal });
    core.parts.shape.addEventListener('pointerup', claimFollowUp, { signal });
    core.parts.shape.addEventListener('click', claimFollowUp, { signal });
    updateGaze();

    core.frame = raf(() => {
      core.frame = null;
      if (!alive('entering') || core.element !== element) return;
      style.transition = reduced
        ? 'opacity ' + ENTRY_TRANSITION_MS + 'ms linear'
        : 'transform ' + ENTRY_TRANSITION_MS + 'ms ease-out, opacity ' + ENTRY_TRANSITION_MS + 'ms ease-out';
      style.opacity = '1';
      style.transform = 'none';
    });
    schedule('entering', ENTRY_TRANSITION_MS, onShown);
  }

  function onShown() {
    core.state = 'shown';
    core.ignoreStart = now();
    core.lastPaint = core.ignoreStart;
    core.parts.shape.style.pointerEvents = 'auto';
    schedule('shown', IGNORE_LIMIT_MS, onIgnoreLimit);
    core.frame = raf(tick);
  }

  // Removes the Creature and any Darkness at once and starts a new Spawn_Interval.
  function endAppearance() {
    dispose(true);
  }

  // Ignore_Time reached IGNORE_LIMIT_MS with no tap: the Darkness starts, unless the page is
  // printing or the Stage has no room, in which case the Appearance simply ends.
  function onIgnoreLimit() {
    if (isPrinting() || creatureStageCount(stage) >= MAX_STAGE_ELEMENTS) {
      endAppearance();
      return;
    }
    startDarkness();
  }

  // ---- The Darkness (task 4.2) ----
  // Structure: root (captures presses, transparent) > fill (the dark, with the cleared hole)
  // and cover (solid dark, used only to fade back to full extent during a Relapse).

  function darknessHole(progress) {
    // Cleared radius grows with progress; the feather grows with it too, so progress 0 is solid.
    // At the last count below the goal the hole ends at 44.7vmin, short of the 50vmin edge.
    const radius = (40 * progress).toFixed(2);
    const feather = (8 * progress).toFixed(2);
    const dark = DARKNESS_COLOR;
    return 'radial-gradient(circle at 50% 50%, transparent 0, transparent ' + radius + 'vmin, ' + dark + ' ' + (Number(radius) + Number(feather)).toFixed(2) + 'vmin)';
  }

  function applyVisual(progress) {
    const parts = core.darkness;
    if (!parts) return;
    core.lastVisual = now();
    if (core.darkReduced) {
      // Stepped opacity, no movement: 0, 1/3, 2/3 of the way to a lighter veil.
      const step = Math.floor(progress * CREATURE_MIN_STEPS) / CREATURE_MIN_STEPS;
      parts.fill.style.opacity = String((DARKNESS_OPACITY - 0.5 * step).toFixed(3));
    } else {
      parts.fill.style.background = progress > 0 ? darknessHole(progress) : DARKNESS_COLOR;
    }
  }

  function currentProgress() {
    return clearProgress(tapState(core.taps, tapGap(), TAP_GOAL).count, TAP_GOAL);
  }

  function tapGap() {
    return core.darkReduced ? REDUCED_TAP_GAP_MS : TAP_GAP_MS;
  }

  // Visual changes are spaced at least DARKNESS_VISUAL_GAP_MS apart: at most 3 Flashes a second.
  function showProgress() {
    const wait = core.lastVisual + DARKNESS_VISUAL_GAP_MS - now();
    if (wait <= 0) {
      applyVisual(currentProgress());
    } else if (core.visualTimer === null) {
      core.visualTimer = schedule('darkening', wait, () => {
        core.visualTimer = null;
        applyVisual(currentProgress());
      });
    }
  }

  function startDarkness() {
    const doc = stage.ownerDocument || document;
    const reduced = core.latestReduced;
    core.darkReduced = reduced;
    core.taps = [];
    core.lastVisual = -Infinity;
    core.state = 'darkening';
    cancelAll();

    const root = doc.createElement('div');
    root.setAttribute('aria-hidden', 'true');
    root.dataset.spookifyOrnament = 'darkness';
    const rootStyle = root.style;
    rootStyle.position = 'fixed';
    rootStyle.top = '0';
    rootStyle.left = '0';
    rootStyle.right = '0';
    rootStyle.bottom = '0';
    rootStyle.zIndex = '1'; // above the cobwebs, below the Creature
    rootStyle.pointerEvents = 'auto';
    const fill = doc.createElement('div');
    const cover = doc.createElement('div');
    for (const layer of [fill, cover]) {
      layer.style.position = 'absolute';
      layer.style.top = '0';
      layer.style.left = '0';
      layer.style.right = '0';
      layer.style.bottom = '0';
      layer.style.pointerEvents = 'none';
      layer.style.background = DARKNESS_COLOR;
    }
    fill.style.opacity = '0';
    cover.style.opacity = '0';
    root.append(fill, cover);
    stage.append(root);
    core.darkness = { root, fill, cover };

    // The Creature keeps its darkest, most intense look above the Darkness and stops reacting.
    core.lastLevel = -1;
    paint(1, now());
    core.parts.shape.style.pointerEvents = 'none';

    root.addEventListener('pointerdown', onClearTap, { signal });
    // The press is claimed, so its release and the click that follows are kept from the page too.
    root.addEventListener('pointerup', claimFollowUp, { signal });
    root.addEventListener('click', claimFollowUp, { signal });

    core.frame = raf(() => {
      core.frame = null;
      if (!alive('darkening') || !core.darkness || core.darkness.root !== root) return;
      // The creeping dark already holds the edges; this fills in what is left of the centre.
      fill.style.transition = 'opacity ' + DARKNESS_FILL_MS + 'ms linear';
      fill.style.opacity = String(DARKNESS_OPACITY);
    });
    schedule('darkening', DARKNESS_TIMEOUT_MS, endAppearance);
  }

  // The release and click that follow a claimed press (only ever fired on the Creature's shape
  // or the Darkness overlay, which are the only things that claim presses).
  function claimFollowUp(event) {
    if (event.stopPropagation) event.stopPropagation();
    if (event.type !== 'click') return;
    if (core.state === 'clearing' && core.darkness) core.darkness.root.style.pointerEvents = 'none';
    else if (core.state === 'retreating' && core.parts) core.parts.shape.style.pointerEvents = 'none';
  }

  // A press anywhere while the Darkness is shown. The page never receives it.
  function onClearTap(event) {
    if (event.preventDefault) event.preventDefault();
    if (event.stopPropagation) event.stopPropagation();
    if (core.state !== 'darkening') return;
    const time = now();
    const last = core.taps.length ? core.taps[core.taps.length - 1] : null;
    if (last !== null && time - last > tapGap()) core.taps = [];
    core.taps.push(time);
    const result = tapState(core.taps, tapGap(), TAP_GOAL);
    cancelTimer(core.gapTimer);
    core.gapTimer = null;
    if (result.cleared) {
      clearDarkness();
      return;
    }
    showProgress();
    shakeDarkness(clearProgress(result.count, TAP_GOAL));
    core.gapTimer = schedule('darkening', tapGap(), relapse);
  }

  // Feedback for each counted tap: the dark jolts and the Creature flinches, harder as the
  // count rises. Reduced motion gets a short opacity dip instead of movement. Uses the Web
  // Animations API where present, which leaves the inline styles untouched.
  function shakeDarkness(progress) {
    const parts = core.darkness;
    if (!parts || typeof parts.fill.animate !== 'function') return;
    if (core.darkReduced) {
      const base = Number(parts.fill.style.opacity) || DARKNESS_OPACITY;
      parts.fill.animate([{ opacity: base - 0.15 }, { opacity: base }], { duration: 250, easing: 'ease-out' });
      return;
    }
    const amount = 4 + 8 * progress;
    const jolt = (x, y) => ({ transform: 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(1.04)' });
    const frames = [jolt(0, 0), jolt(-amount, amount / 3), jolt(amount * 0.8, -amount / 2), jolt(-amount / 2, -amount / 4), jolt(0, 0)];
    const options = { duration: 220, easing: 'ease-out' };
    for (const layer of [parts.fill, parts.cover]) if (typeof layer.animate === 'function') layer.animate(frames, options);
    if (core.element && typeof core.element.animate === 'function') {
      core.element.animate([{ translate: '0 0' }, { translate: amount / 2 + 'px 0' }, { translate: -amount / 2 + 'px 0' }, { translate: '0 0' }], options);
    }
  }
  // The Tap_Gap passed below the goal: back to full extent and a count of 0.
  function relapse() {
    core.gapTimer = null;
    core.taps = [];
    const parts = core.darkness;
    if (!parts) return;
    cancelTimer(core.visualTimer);
    core.visualTimer = null;
    parts.cover.style.transition = 'opacity ' + RELAPSE_TRANSITION_MS + 'ms linear';
    parts.cover.style.opacity = String(DARKNESS_OPACITY);
    schedule('darkening', RELAPSE_TRANSITION_MS, () => {
      // Cover and a fresh fill look the same, so the swap is not a visible change.
      if (!core.darkness) return;
      core.darkness.cover.style.transition = 'none';
      core.darkness.cover.style.opacity = '0';
      applyVisual(currentProgress());
    });
  }

  function fadeVignette() {
    if (!core.vignette) return;
    core.vignette.style.transition = 'opacity ' + ENTRY_TRANSITION_MS + 'ms linear';
    core.vignette.style.opacity = '0';
  }
  // TAP_GOAL reached: fade the Darkness out, retreat the Creature, then remove both.
  function clearDarkness() {
    const parts = core.darkness;
    const creature = core.element;
    core.state = 'clearing';
    cancelAll();
    // The overlay keeps absorbing until the click that ends the last tap, so that release does
    // not land on a page control underneath (claimFollowUp turns it off then; removal does at the latest).
    parts.fill.style.transition = 'opacity ' + ENTRY_TRANSITION_MS + 'ms linear';
    parts.fill.style.opacity = '0';
    parts.cover.style.opacity = '0';
    fadeVignette();
    const style = creature.style;
    style.transition = core.reducedMotion
      ? 'opacity ' + ENTRY_TRANSITION_MS + 'ms linear'
      : 'transform ' + ENTRY_TRANSITION_MS + 'ms ease-in, opacity ' + ENTRY_TRANSITION_MS + 'ms ease-in';
    style.opacity = '0';
    style.transform = core.reducedMotion ? 'none' : CREATURE_HIDDEN_OFFSET[core.side];
    schedule('clearing', ENTRY_TRANSITION_MS, endAppearance);
  }

  // The pupils follow the cursor. Before any cursor is seen they look at the middle of the
  // viewport. Under reduced motion they stay centred, since gaze movement is eye movement.
  function updateGaze() {
    if (!core.parts || !core.element || core.reducedMotion) return;
    let target = core.pointer;
    if (!target) {
      const root = (stage.ownerDocument || document).documentElement;
      if (!root) return;
      target = { x: (root.clientWidth || 0) / 2, y: (root.clientHeight || 0) / 2 };
    }
    updateCreatureGaze(core.parts, core.element, core.side, target.x, target.y);
  }

  function onPointerMove(event) {
    if (!event || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
    core.pointer = { x: event.clientX, y: event.clientY };
    if (!core.element || core.gazeFrame !== null || core.reducedMotion) return;
    core.gazeFrame = raf(() => {
      core.gazeFrame = null;
      if (alive()) updateGaze();
    });
  }

  function paint(progress, time) {
    const level = core.reducedMotion
      ? (progress >= 1 ? 1 : Math.floor(progress * CREATURE_MIN_STEPS) / CREATURE_MIN_STEPS)
      : progress;
    if (core.reducedMotion && level === core.lastLevel) return;
    core.lastPaint = time;
    core.lastLevel = level;
    paintCreature(core.parts, level);
    updateGaze();
    if (core.vignette) {
      if (core.reducedMotion) core.vignette.style.opacity = String(level);
      else core.vignette.style.background = creepBackground(level);
    }
  }

  function tick() {
    core.frame = null;
    if (!alive('shown')) return;
    const time = now();
    if (time - core.lastPaint >= CREATURE_PAINT_MS) paint(creatureUnit((time - core.ignoreStart) / IGNORE_LIMIT_MS), time);
    core.frame = raf(tick);
  }

  // A press that landed on the Creature's drawn shape. Only these presses are claimed.
  function onCreatureTap(event) {
    if (event.preventDefault) event.preventDefault();
    if (event.stopPropagation) event.stopPropagation();
    if (core.state !== 'shown') return;
    if (now() - core.ignoreStart >= IGNORE_LIMIT_MS) return;
    retreat();
  }

  function retreat() {
    const element = core.element;
    core.state = 'retreating';
    cancelAll();
    // The shape keeps absorbing until the click that ends this tap (claimFollowUp turns it off then;
    // removal does at the latest), so the release does not land on a page control underneath.
    fadeVignette();
    const style = element.style;
    style.transition = core.reducedMotion
      ? 'opacity ' + ENTRY_TRANSITION_MS + 'ms linear'
      : 'transform ' + ENTRY_TRANSITION_MS + 'ms ease-in, opacity ' + ENTRY_TRANSITION_MS + 'ms ease-in';
    style.opacity = '0';
    style.transform = core.reducedMotion ? 'none' : CREATURE_HIDDEN_OFFSET[core.side];
    schedule('retreating', ENTRY_TRANSITION_MS, () => {
      removeCreature();
      core.state = 'waiting';
      armSpawn();
    });
  }

  // The one teardown path, shared by Escape, the Darkness timeout, a successful clear, the
  // visibility return and abort. It cancels every timer and frame and removes every Creature
  // and Darkness element. With restart it then waits for a new Spawn_Interval; otherwise
  // (abort) the Encounter is finished.
  function dispose(restart) {
    if (core.state === 'disposed') return;
    cancelAll();
    removeDarkness();
    removeCreature();
    if (restart === true && !signal.aborted) {
      core.state = 'waiting';
      if (!core.paused) armSpawn();
    } else {
      core.state = 'disposed';
    }
  }

  // ---- Escape, visibility and reduced-motion changes (task 4.3). Nothing here calls
  // preventDefault or stopPropagation, so the page still receives every event. ----
  function onKeydown(event) {
    if (!event || event.key !== 'Escape') return;
    if (core.state === 'waiting' || core.state === 'disposed') return;
    endAppearance();
  }

  function onVisibility() {
    if (core.state === 'disposed' || signal.aborted) return;
    if (visibilityDoc.hidden === true || visibilityDoc.visibilityState === 'hidden') {
      // Pause: stop every timer and frame. Nothing advances while hidden.
      core.paused = true;
      cancelAll();
    } else if (core.paused) {
      // Back in view: end any Appearance or Darkness and start a new Spawn_Interval.
      core.paused = false;
      endAppearance();
    }
  }

  if (eventTarget) eventTarget.addEventListener('keydown', onKeydown, { signal });
  if (eventTarget) eventTarget.addEventListener('pointermove', onPointerMove, { signal, passive: true });
  if (visibilityDoc) visibilityDoc.addEventListener('visibilitychange', onVisibility, { signal });
  if (matchMediaFn) {
    try {
      const query = matchMediaFn('(prefers-reduced-motion: reduce)');
      if (query && query.addEventListener) {
        query.addEventListener('change', (event) => {
          core.latestReduced = Boolean(event && event.matches);
        }, { signal });
      }
    } catch (error) {
      // No media query support: keep the value from the context.
    }
  }

  if (signal.aborted) dispose();
  else signal.addEventListener('abort', () => dispose(), { once: true });

  return {
    arm() {
      if (visibilityDoc && (visibilityDoc.hidden === true || visibilityDoc.visibilityState === 'hidden')) {
        core.paused = true;
        return;
      }
      if (core.state === 'waiting' && alive() && core.timers.size === 0) armSpawn();
    },
    dispose,
    state() {
      return core.state;
    },
  };
}

// ---------------------------------------------------------------------------
// Package entry point (task 4.4). Uses only stage, signal, reducedMotion and addStyles.
// Creature and Darkness styling is set inline by createEncounter, so the Stage CSS adds
// the cobwebs, the reduced-motion transition limit and print hiding.
// ---------------------------------------------------------------------------

const GENERIC_STAGE_CSS = `
@media (prefers-reduced-motion: reduce) {
  .stage, .stage * { transition-property: opacity !important; }
}
@media print {
  .stage { display: none !important; }
}
`;

function startSite({ stage, signal, reducedMotion, addStyles }) {
  addStyles(COBWEB_CSS + GENERIC_STAGE_CSS);
  mountCobwebs(stage, signal, reducedMotion);
  const encounter = createEncounter({ stage, signal, reducedMotion, addStyles });
  encounter.arm();
}
