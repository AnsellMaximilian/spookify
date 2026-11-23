// overlay.js — Canvas overlay, cobwebs, and bat animation

/**
 * Draw a corner cobweb in each of the four viewport corners.
 *
 * For each corner:
 *  1. Fill a radial gradient glow (rgba(255,140,0,0.12) → transparent, r=180) at the corner.
 *  2. Draw 6 spoke lines fanning across the 90° quadrant for that corner.
 *  3. Connect spokes with concentric arc segments at ~32 px intervals up to 240 px.
 *  4. Stroke in rgba(220,220,200,0.55), lineWidth 0.8.
 *
 * Requirements: 7.1, 7.2, 7.3, 7.4
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width  Viewport width in CSS pixels
 * @param {number} height Viewport height in CSS pixels
 */
function drawCobwebs(ctx, width, height) {
  const SPOKE_COUNT = 6;         // 5–7 spokes; 6 gives even angular spacing
  const MAX_RADIUS   = 240;      // bounding region (req 7.3)
  const ARC_INTERVAL = 32;       // concentric ring spacing ~32 px
  const STROKE_COLOR = 'rgba(220,220,200,0.55)';
  const GLOW_COLOR   = 'rgba(255,140,0,0.12)';
  const GLOW_RADIUS  = 180;

  /**
   * Draw one corner cobweb.
   * @param {number} ox      Corner origin X
   * @param {number} oy      Corner origin Y
   * @param {number} startA  Start angle of the 90° quadrant (radians)
   * @param {number} endA    End angle of the 90° quadrant (radians)
   */
  function drawCorner(ox, oy, startA, endA) {
    // 1. Radial gradient glow centered at the corner (req 7.4)
    const glow = ctx.createRadialGradient(ox, oy, 0, ox, oy, GLOW_RADIUS);
    glow.addColorStop(0, GLOW_COLOR);
    glow.addColorStop(1, 'rgba(255,140,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(
      ox - GLOW_RADIUS, oy - GLOW_RADIUS,
      GLOW_RADIUS * 2, GLOW_RADIUS * 2
    );

    // Pre-compute spoke angles evenly distributed across the quadrant
    // Include both boundary angles so spokes reach each edge of the corner.
    const spokeAngles = [];
    for (let i = 0; i < SPOKE_COUNT; i++) {
      spokeAngles.push(startA + (endA - startA) * (i / (SPOKE_COUNT - 1)));
    }

    // 2 & 3. Spokes and concentric arcs (req 7.1, 7.2, 7.3)
    ctx.save();
    ctx.strokeStyle = STROKE_COLOR;
    ctx.lineWidth   = 0.8;

    // Draw spoke lines
    ctx.beginPath();
    for (const angle of spokeAngles) {
      ctx.moveTo(ox, oy);
      ctx.lineTo(
        ox + Math.cos(angle) * MAX_RADIUS,
        oy + Math.sin(angle) * MAX_RADIUS
      );
    }
    ctx.stroke();

    // Draw concentric arc segments connecting adjacent spokes
    for (let r = ARC_INTERVAL; r <= MAX_RADIUS; r += ARC_INTERVAL) {
      ctx.beginPath();
      for (let i = 0; i < spokeAngles.length - 1; i++) {
        const a1 = spokeAngles[i];
        const a2 = spokeAngles[i + 1];

        // Start point on spoke i at radius r
        const x1 = ox + Math.cos(a1) * r;
        const y1 = oy + Math.sin(a1) * r;

        // Move to spoke i, then draw straight segment to spoke i+1.
        // Straight cross-threads (rather than arcs) look more like a real web
        // and perform better than arc sub-paths that would need to be clipped.
        // The design says "concentric arc segments" — we use a path that arcs
        // through the midpoint of the quadrant slice to give a curved silk look.
        const aMid = (a1 + a2) / 2;
        // Pull the control point slightly inward so the curve bows outward.
        const rCtrl = r * 1.08;
        const xCtrl = ox + Math.cos(aMid) * rCtrl;
        const yCtrl = oy + Math.sin(aMid) * rCtrl;
        const x2 = ox + Math.cos(a2) * r;
        const y2 = oy + Math.sin(a2) * r;

        if (i === 0) {
          ctx.moveTo(x1, y1);
        } else {
          ctx.lineTo(x1, y1);
        }
        ctx.quadraticCurveTo(xCtrl, yCtrl, x2, y2);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  // Top-left:     quadrant 0° → 90°  (right & down)
  drawCorner(0,     0,      0,            Math.PI / 2);
  // Top-right:    quadrant 90° → 180° (left & down)
  drawCorner(width, 0,      Math.PI / 2,  Math.PI);
  // Bottom-right: quadrant 180° → 270° (left & up)
  drawCorner(width, height, Math.PI,      Math.PI * 3 / 2);
  // Bottom-left:  quadrant 270° → 360° (right & up)
  drawCorner(0,     height, Math.PI * 3 / 2, Math.PI * 2);
}

/**
 * Render one bat using Canvas 2D bezier wings within a 40×20 px bounding box.
 *
 * Layout (all coords relative to bat center after translate):
 *   - Body: rounded rect 8×5 px centered at origin.
 *   - Left wing: bezier from (-4, 0) out to tip at (-20, leftTipY).
 *   - Right wing: bezier from (4, 0) out to tip at (20, rightTipY).
 *   - leftTipY  = Math.sin(bat.phase) * 8
 *   - rightTipY = Math.sin(bat.phase + Math.PI) * 8  (opposite phase)
 *
 * `bat.size` is applied as a uniform scale transform so smaller/larger bats
 * still fit their proportional 40×20 px bounding box.
 *
 * Requirements: 8.5
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, phase: number, size: number }} bat
 */
function drawBat(ctx, bat) {
  ctx.save();
  ctx.translate(bat.x, bat.y);
  ctx.scale(bat.size, bat.size);
  ctx.fillStyle = 'rgba(20, 10, 25, 0.9)';

  // Wing-tip Y offsets driven by flap phase
  const leftTipY  = Math.sin(bat.phase) * 8;
  const rightTipY = Math.sin(bat.phase + Math.PI) * 8;

  // Left wing: from body-left edge, out to tip, back to lower body edge
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.bezierCurveTo(-10, leftTipY - 4, -18, leftTipY, -20, leftTipY);
  ctx.bezierCurveTo(-18, leftTipY + 4, -8, 4, -4, 2);
  ctx.fill();

  // Right wing: from body-right edge, out to tip, back to lower body edge
  ctx.beginPath();
  ctx.moveTo(4, 0);
  ctx.bezierCurveTo(10, rightTipY - 4, 18, rightTipY, 20, rightTipY);
  ctx.bezierCurveTo(18, rightTipY + 4, 8, 4, 4, 2);
  ctx.fill();

  // Body: rounded rectangle 8×5 px centered at origin
  ctx.beginPath();
  ctx.roundRect(-4, -2.5, 8, 5, 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Create a new Bat object with randomized position and velocity.
 *
 * The bat is placed at a random position within the viewport.
 * vx is in ±[40, 120] px/s, vy is in ±[20, 60] px/s, phase and size are
 * also randomized.
 *
 * Requirements: 8.2, 8.5, 8.7
 *
 * @param {number} width   Viewport width in CSS pixels
 * @param {number} height  Viewport height in CSS pixels
 * @returns {{ x: number, y: number, vx: number, vy: number, phase: number, size: number }}
 */
function createBat(width, height) {
  const vxMag = 40 + Math.random() * 80;    // [40, 120]
  const vyMag = 20 + Math.random() * 40;    // [20, 60]
  return {
    x:     Math.random() * width,
    y:     Math.random() * height,
    vx:    Math.random() < 0.5 ? vxMag : -vxMag,
    vy:    Math.random() < 0.5 ? vyMag : -vyMag,
    phase: Math.random() * Math.PI * 2,
    size:  0.7 + Math.random() * 0.6,       // [0.7, 1.3]
  };
}

/**
 * Respawn a bat that has exited the viewport on the opposite edge, with
 * velocity directed toward the viewport interior.
 *
 * Exit detection (20 px buffer matches the spawn buffer):
 *   left  (x < -20)        → respawn at x = width + 20,  new negative vx
 *   right (x > width + 20) → respawn at x = -20,          new positive vx
 *   top   (y < -20)        → respawn at y = height + 20,  new negative vy
 *   bottom(y > height + 20)→ respawn at y = -20,           new positive vy
 *
 * vx magnitude is re-randomized in [40, 120]; vy magnitude in [20, 60].
 * The perpendicular axis (y for left/right exits, x for top/bottom exits)
 * is re-randomized across the full viewport extent.
 *
 * Requirements: 8.6, 8.7
 *
 * @param {{ x: number, y: number, vx: number, vy: number, phase: number, size: number }} bat
 * @param {number} width   Viewport width in CSS pixels
 * @param {number} height  Viewport height in CSS pixels
 * @returns {typeof bat}  The same bat object, mutated in place
 */
function respawnBat(bat, width, height) {
  if (bat.x < -20) {
    // Exited LEFT — respawn on the RIGHT edge, move left (negative vx)
    bat.x  = width + 20;
    bat.y  = Math.random() * height;
    bat.vx = -(40 + Math.random() * 80);   // negative → moving left = toward interior
  } else if (bat.x > width + 20) {
    // Exited RIGHT — respawn on the LEFT edge, move right (positive vx)
    bat.x  = -20;
    bat.y  = Math.random() * height;
    bat.vx = +(40 + Math.random() * 80);   // positive → moving right = toward interior
  } else if (bat.y < -20) {
    // Exited TOP — respawn on the BOTTOM edge, move up (negative vy)
    bat.y  = height + 20;
    bat.x  = Math.random() * width;
    bat.vy = -(20 + Math.random() * 40);   // negative → moving up = toward interior
  } else if (bat.y > height + 20) {
    // Exited BOTTOM — respawn on the TOP edge, move down (positive vy)
    bat.y  = -20;
    bat.x  = Math.random() * width;
    bat.vy = +(20 + Math.random() * 40);   // positive → moving down = toward interior
  }
  return bat;
}

/**
 * Drive the bat animation loop.
 *
 * Normal motion (reducedMotion = false):
 *   - Maintains an array of 6 Bat objects created via createBat().
 *   - Each rAF frame:
 *       1. Computes dt = (now - lastTime) / 1000 (seconds).
 *       2. Advances each bat: x += vx * dt, y += vy * dt, phase += dt * 8.
 *       3. Calls respawnBat() for any bat outside the viewport.
 *       4. Clears the full canvas region.
 *       5. Draws all bats via drawBat().
 *       6. Schedules the next frame.
 *   - Cancels the loop when signal fires 'abort'.
 *
 * Reduced motion (reducedMotion = true):
 *   - Spawns 2 bats at fixed positions (20% and 75% of width, 15% from top).
 *   - Draws them once and skips the rAF loop entirely.
 *
 * Requirements: 8.1, 8.2, 8.3, 8.4, 8.6, 8.8
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width           Viewport width in CSS pixels
 * @param {number} height          Viewport height in CSS pixels
 * @param {AbortSignal} signal     Lifetime signal; abort cancels the loop
 * @param {boolean} reducedMotion  Whether prefers-reduced-motion is active
 */
function animateBats(ctx, width, height, signal, reducedMotion) {
  if (reducedMotion) {
    // Reduced motion: 2 static bats drawn once, no rAF loop (req 8.4)
    const bat1 = createBat(width, height);
    bat1.x = width * 0.20;
    bat1.y = height * 0.15;

    const bat2 = createBat(width, height);
    bat2.x = width * 0.75;
    bat2.y = height * 0.15;

    drawBat(ctx, bat1);
    drawBat(ctx, bat2);
    return;
  }

  // Normal motion: 6 bats in a continuous rAF loop (req 8.1, 8.2, 8.3)
  const bats = [];
  for (let i = 0; i < 6; i++) {
    bats.push(createBat(width, height));
  }

  let lastTime = performance.now();
  let rafId = null;

  function frame(now) {
    const dt = (now - lastTime) / 1000;  // seconds
    lastTime = now;

    // Advance positions and wing phase for each bat
    for (const bat of bats) {
      bat.x     += bat.vx * dt;
      bat.y     += bat.vy * dt;
      bat.phase += dt * 8;

      // Respawn bats that have left the viewport (req 8.6)
      respawnBat(bat, width, height);
    }

    // Clear and redraw (req 8.3, 8.8)
    ctx.clearRect(0, 0, width, height);
    for (const bat of bats) {
      drawBat(ctx, bat);
    }

    rafId = requestAnimationFrame(frame);
  }

  // Start the loop
  rafId = requestAnimationFrame(frame);

  // Cancel on abort (req 8.8, 1.4)
  signal.addEventListener('abort', function () {
    cancelAnimationFrame(rafId);
  }, { once: true });
}

/**
 * Create and mount the Canvas overlay inside the Shadow DOM stage, draw
 * cobwebs once, inject the CSS pulse animation, and start the bat loop.
 *
 * The canvas element is given `className = 'hw-overlay'` so the pulse
 * animation injected via `addStyles` can target it inside the shadow root.
 * `aria-hidden` prevents screen readers from announcing the decorative canvas.
 * `position:absolute` with `inset:0` fills the stage, which the runtime sizes
 * as the containing block.
 *
 * If the Canvas 2D context is unavailable the function logs a warning and
 * returns early — the Theme Layer still runs (overlay is degraded, not fatal).
 *
 * Requirements: 7.2, 7.5, 7.6
 *
 * @param {Element}      stage          Shadow DOM stage element supplied by the runtime
 * @param {AbortSignal}  signal         Lifetime signal; bat rAF loop is cancelled on abort
 * @param {boolean}      reducedMotion  Whether prefers-reduced-motion is active
 * @param {function}     addStyles      Runtime helper that scopes CSS into the Shadow DOM
 */
function startOverlay(stage, signal, reducedMotion, addStyles) {
  const canvas = document.createElement('canvas');
  const width  = window.innerWidth;
  const height = window.innerHeight;
  canvas.width     = width;
  canvas.height    = height;
  canvas.className = 'hw-overlay';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  stage.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    console.warn('[Halloweefy] Canvas 2D context unavailable, skipping overlay.');
    return;
  }

  drawCobwebs(ctx, width, height);

  // Inject pulse animation into Shadow DOM via addStyles (req 7.5, 7.6)
  addStyles(
    '@media (prefers-reduced-motion: no-preference) { .hw-overlay { animation: hw-pulse 5s ease-in-out infinite alternate; } }' +
    '@keyframes hw-pulse { from { opacity: 0.75; } to { opacity: 1; } }'
  );

  animateBats(ctx, width, height, signal, reducedMotion);
}
