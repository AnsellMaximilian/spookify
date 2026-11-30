// Hanging chains on the left and right edges of the viewport, blown by the odd gust of wind.
// The same file ships in devpost, devpost-hackathon and devpost-pages (tests/devpost-chains.test.mjs
// keeps the copies identical). Plain top-level declarations only: no import/export, no extension APIs.
//
// Each link is its own element in the Stage (context.stage) and its own pair of Verlet points, so the
// chain bends and whips instead of swinging as one rod. Nothing is written onto the page.
// Everything above the "Page side" line is pure and loadable under node:vm without a DOM.
const CHAIN_LINKS = 9; // links per chain
const CHAIN_SPACING = 15; // px between link centres along the chain
const CHAIN_LINK_WIDTH = 11; // px, a link seen face on
const CHAIN_LINK_LENGTH = 19; // px, a little more than the spacing so neighbours interlock
const CHAIN_EDGE_INSET = 10; // px from the viewport edge to the chain axis
const CHAIN_WALL = 7; // px a link may swing past the axis towards the viewport edge
const CHAIN_ANCHOR_Y = -6; // px, the top of the chain sits just above the viewport
const CHAIN_GRAVITY = 1900; // px/s^2
const CHAIN_DAMPING = 0.986; // velocity kept per fixed step
const CHAIN_STEP = 1 / 60; // s, fixed physics step
const CHAIN_MAX_STEPS = 4; // fixed steps per frame, so a long pause cannot stall the page
const CHAIN_ITERATIONS = 6; // distance-constraint passes per step
const CHAIN_MIN_TWIST_SCALE = 0.3; // narrowest a ring gets when it turns edge on
const CHAIN_REST_SPEED = 3; // px/s: below this on every point the chain counts as at rest
const CHAIN_FIRST_GUST_MS = 1800;
const CHAIN_GUST_GAP_MS = Object.freeze({ min: 5000, max: 12000 });
const CHAIN_GUST_SECONDS = Object.freeze({ min: 1.6, max: 3.2 });
const CHAIN_GUST_STRENGTH = Object.freeze({ min: 650, max: 1250 }); // px/s^2 at the peak of a gust

const CHAIN_CSS = `
  .chain { position: absolute; top: 0; width: 0; height: 0; pointer-events: none; filter: drop-shadow(1px 3px 2px rgba(0, 0, 0, 0.55)); }
  .chain-left { left: ${CHAIN_EDGE_INSET}px; }
  .chain-right { right: ${CHAIN_EDGE_INSET}px; }
  .chain-link {
    position: absolute; left: ${-CHAIN_LINK_WIDTH / 2}px; top: ${-CHAIN_LINK_LENGTH / 2}px;
    width: ${CHAIN_LINK_WIDTH}px; height: ${CHAIN_LINK_LENGTH}px; box-sizing: border-box;
    border: 2.5px solid #858f93; border-radius: 999px; will-change: transform;
    background: transparent;
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(0, 0, 0, 0.5), inset 1px 0 1px rgba(255, 255, 255, 0.22);
  }
  .chain-link:nth-child(3n) { border-color: #6f797d; }
  .chain-link:nth-child(5n) { border-color: #8f8f86; }
`;

// Pure. Small deterministic generator so tests can fix the weather. Returns floats in [0, 1).
function chainRandomSource(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pure. One chain: points[0] is pinned, points[i] for i >= 1 are free. Link i joins points[i-1] and points[i],
// so there are CHAIN_LINKS links and CHAIN_LINKS + 1 points. x is measured from the chain axis, y from the viewport top.
function createChain(side) {
  const points = [];
  for (let i = 0; i <= CHAIN_LINKS; i += 1) {
    const y = CHAIN_ANCHOR_Y + i * CHAIN_SPACING;
    points.push({ x: 0, y, px: 0, py: y });
  }
  const twist = [];
  for (let i = 0; i < CHAIN_LINKS; i += 1) twist.push(i % 2 === 0 ? 0 : Math.PI / 2);
  // The wall is the viewport edge: a left chain may not go further left than -CHAIN_WALL, a right chain not further right.
  return { side, points, twist, minX: side === 'left' ? -CHAIN_WALL : -Infinity, maxX: side === 'right' ? CHAIN_WALL : Infinity };
}

// Pure. Wind acceleration (px/s^2, signed: positive blows right) on point `index` at time `seconds`
// during a gust that started at `gust.start`. Lower links feel the gust slightly later and flutter on their own.
function chainWindAt(gust, seconds, index) {
  if (!gust) return 0;
  const u = (seconds - gust.start - index * 0.035) / gust.length;
  if (u <= 0 || u >= 1) return 0;
  const envelope = Math.sin(Math.PI * u);
  const flutter = 0.75 + 0.25 * Math.sin(seconds * 9 + index * 1.7 + gust.phase);
  return gust.direction * gust.strength * envelope * envelope * flutter;
}

// Pure. Advances one chain by one fixed step. gust may be null.
function stepChain(chain, gust, seconds) {
  const { points } = chain;
  for (let i = 1; i < points.length; i += 1) {
    const p = points[i];
    const vx = (p.x - p.px) * CHAIN_DAMPING;
    const vy = (p.y - p.py) * CHAIN_DAMPING;
    p.px = p.x;
    p.py = p.y;
    const ax = chainWindAt(gust, seconds, i);
    p.x += vx + ax * CHAIN_STEP * CHAIN_STEP;
    p.y += vy + CHAIN_GRAVITY * CHAIN_STEP * CHAIN_STEP;
  }
  for (let pass = 0; pass < CHAIN_ITERATIONS; pass += 1) {
    points[0].x = 0;
    points[0].y = CHAIN_ANCHOR_Y;
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1];
      const b = points[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy) || 1e-6;
      const error = (distance - CHAIN_SPACING) / distance;
      if (i === 1) {
        b.x -= dx * error;
        b.y -= dy * error;
      } else {
        a.x += dx * error * 0.5;
        a.y += dy * error * 0.5;
        b.x -= dx * error * 0.5;
        b.y -= dy * error * 0.5;
      }
    }
    for (let i = 1; i < points.length; i += 1) {
      const p = points[i];
      if (p.x < chain.minX) p.x = chain.minX;
      else if (p.x > chain.maxX) p.x = chain.maxX;
    }
  }
  // A link turns about its own long axis when it is pushed sideways. Neighbours stay a quarter turn apart.
  for (let i = 1; i < points.length; i += 1) {
    const sideways = (points[i].x - points[i].px) + (points[i - 1].x - points[i - 1].px);
    chain.twist[i - 1] += sideways * 0.28;
  }
}

// Pure. True when no point moves faster than CHAIN_REST_SPEED.
function chainAtRest(chain) {
  const limit = CHAIN_REST_SPEED * CHAIN_STEP;
  return chain.points.every((p, i) => i === 0 || (Math.abs(p.x - p.px) < limit && Math.abs(p.y - p.py) < limit));
}

// Pure. Where link `index` (0-based) is drawn: its centre, its rotation in radians, and how wide it looks.
function chainLinkPose(chain, index) {
  const a = chain.points[index];
  const b = chain.points[index + 1];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const turn = Math.abs(Math.cos(chain.twist[index]));
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    angle: Math.atan2(-dx, dy),
    scaleX: Math.max(CHAIN_MIN_TWIST_SCALE, turn),
  };
}

// Pure. The next gust after `seconds`, drawn from random() (a function returning [0, 1)).
function chainNextGust(random, seconds) {
  const between = (range) => range.min + (range.max - range.min) * random();
  return {
    start: seconds,
    length: between(CHAIN_GUST_SECONDS),
    strength: between(CHAIN_GUST_STRENGTH),
    direction: random() < 0.5 ? -1 : 1,
    phase: random() * Math.PI * 2,
  };
}

// ---- Page side ----

function chainTransform(pose) {
  return 'translate(' + pose.x.toFixed(2) + 'px, ' + pose.y.toFixed(2) + 'px) rotate(' + pose.angle.toFixed(4) + 'rad) scaleX(' + pose.scaleX.toFixed(3) + ')';
}

function drawChain(chain, elements) {
  for (let i = 0; i < elements.length; i += 1) elements[i].style.transform = chainTransform(chainLinkPose(chain, i));
}

// Mounts both chains in the Stage and starts the wind. Everything is bound to context.signal.
// With reduced motion the chains hang still. Never throws for a missing stage.
function startChains(context) {
  if (!context || !context.stage) return;
  const { stage, signal } = context;
  context.addStyles(CHAIN_CSS);
  const chains = ['left', 'right'].map((side) => {
    const root = document.createElement('div');
    root.className = 'chain chain-' + side;
    root.setAttribute('aria-hidden', 'true');
    const elements = [];
    for (let i = 0; i < CHAIN_LINKS; i += 1) {
      const link = document.createElement('div');
      link.className = 'chain-link';
      root.append(link);
      elements.push(link);
    }
    stage.append(root);
    return { chain: createChain(side), root, elements };
  });
  signal.addEventListener('abort', () => chains.forEach((entry) => entry.root.remove()), { once: true });
  // Let each chain settle under gravity once so it never first appears as a stiff straight rod.
  const settle = () => chains.forEach((entry) => {
    for (let i = 0; i < 30; i += 1) stepChain(entry.chain, null, 0);
    drawChain(entry.chain, entry.elements);
  });
  settle();
  if (context.reducedMotion) return;

  const seed = typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] : Date.now();
  const random = chainRandomSource(seed);
  let gust = null;
  let gustTimer = 0;
  let frame = 0;
  let last = 0;
  let accumulator = 0;
  let clock = 0; // simulated seconds

  function gustEnd() { return gust ? gust.start + gust.length + 0.3 : 0; }

  function tick(now) {
    frame = 0;
    if (signal.aborted) return;
    const elapsed = last ? Math.min((now - last) / 1000, CHAIN_STEP * CHAIN_MAX_STEPS) : CHAIN_STEP;
    last = now;
    accumulator += elapsed;
    while (accumulator >= CHAIN_STEP) {
      accumulator -= CHAIN_STEP;
      clock += CHAIN_STEP;
      // The second chain gets the same weather a moment later, so the two never move in lockstep.
      chains.forEach((entry, index) => stepChain(entry.chain, gust, clock - index * 0.18));
    }
    chains.forEach((entry) => drawChain(entry.chain, entry.elements));
    if (clock < gustEnd() || !chains.every((entry) => chainAtRest(entry.chain))) frame = requestAnimationFrame(tick);
    else last = 0;
  }

  function wake() {
    if (!frame && !signal.aborted && !document.hidden) frame = requestAnimationFrame(tick);
  }

  function scheduleGust(delay) {
    gustTimer = setTimeout(() => {
      gust = chainNextGust(random, clock);
      last = 0;
      wake();
      scheduleGust(gust.length * 1000 + CHAIN_GUST_GAP_MS.min + (CHAIN_GUST_GAP_MS.max - CHAIN_GUST_GAP_MS.min) * random());
    }, delay);
  }

  scheduleGust(CHAIN_FIRST_GUST_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = 0; if (gust && clock < gustEnd()) wake(); } }, { signal });
  signal.addEventListener('abort', () => {
    clearTimeout(gustTimer);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }, { once: true });
}
