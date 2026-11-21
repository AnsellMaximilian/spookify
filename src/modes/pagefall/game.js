const moveLeft = ['KeyA', 'ArrowLeft'];
const moveRight = ['KeyD', 'ArrowRight'];
const dropKeys = ['KeyS', 'ArrowDown'];
const jumpKeys = ['KeyW', 'ArrowUp', 'Space'];
const gameKeys = new Set([...moveLeft, ...moveRight, ...dropKeys, ...jumpKeys]);

function startGame(canvas, outcome, signal, inputTarget) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.ceil(width / 2);
  canvas.height = Math.ceil(height / 2);
  ctx.scale(canvas.width / width, canvas.height / height);

  const platforms = getPlatforms(width, height);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fx = makeEffects(reducedMotion);
  const player = { x: width * .5, y: 28, vx: 0, vy: 0, facing: 1, standing: null, landing: 0 };
  const pressed = new Set();
  const held = (codes) => codes.some((code) => pressed.has(code));
  const warmup = 2.6;
  const fireSpeed = Math.max(55, height / 9);
  const exit = { x: width / 2, halfWidth: 48, y: height - 25 };
  let queuedDrop = false;
  let queuedJump = false;
  let seconds = 0;
  let previousTime;
  let fireY = -46;
  let emberTimer = 0;
  let frame;

  function keyboard(event) {
    if (!gameKeys.has(event.code) || event.altKey || event.ctrlKey || event.metaKey) return;
    // Keep Space available to activate the dialog buttons by keyboard.
    if (event.code === 'Space' && event.composedPath()[0]?.tagName === 'BUTTON') return;
    event.preventDefault();
    event.stopPropagation();
    if (event.type === 'keyup') {
      pressed.delete(event.code);
      return;
    }
    pressed.add(event.code);
    if (event.repeat) return;
    if (dropKeys.includes(event.code)) queuedDrop = true;
    if (jumpKeys.includes(event.code)) queuedJump = true;
  }

  const target = inputTarget;
  target.addEventListener('keydown', keyboard, { signal });
  target.addEventListener('keyup', keyboard, { signal });
  window.addEventListener('blur', () => {
    pressed.clear();
    queuedDrop = false;
    queuedJump = false;
  }, { signal });
  signal.addEventListener('abort', () => cancelAnimationFrame(frame), { once: true });

  function step(dt) {
    seconds += dt;
    fireY = -46 + Math.max(0, seconds - warmup) * fireSpeed;
    const direction = Number(held(moveRight)) - Number(held(moveLeft));
    if (direction) player.facing = direction;
    const steering = Math.min(1, dt * 18);
    player.vx += (direction * 255 - player.vx) * steering;
    player.x = Math.max(10, Math.min(width - 10, player.x + player.vx * dt));

    for (const platform of platforms) {
      if (platform.burned || platform.y > fireY) continue;
      platform.burned = true;
      fx.burst((platform.x + platform.right) / 2, platform.y, 12, 'debris');
      if (player.standing === platform) player.standing = null;
    }
    player.landing = Math.max(0, player.landing - dt);

    if (player.standing && queuedDrop) {
      player.y += 2;
      player.vy = 175;
      player.standing = null;
    } else if (player.standing && queuedJump) {
      player.vy = -355;
      player.standing = null;
    } else if (player.standing && (player.x < player.standing.x || player.x > player.standing.right)) {
      player.standing = null;
    }
    queuedDrop = false;
    queuedJump = false;

    if (!player.standing) {
      const previousY = player.y;
      player.vy = Math.min(770, player.vy + 1110 * dt);
      player.y += player.vy * dt;
      if (player.vy >= 0) {
        const hit = platforms.find((platform) =>
          !platform.burned && previousY <= platform.y && player.y >= platform.y
          && player.x >= platform.x && player.x <= platform.right);
        if (hit) {
          if (player.vy > 155) {
            player.landing = .12;
            fx.burst(player.x, hit.y - 3, 8, 'debris');
          }
          player.y = hit.y;
          player.vy = 0;
          player.standing = hit;
        }
      }
    }

    // A floor at the bottom gives the player a chance to reach the central exit.
    if (player.y > exit.y) {
      player.y = exit.y;
      player.vy = 0;
    }
    if (player.y >= exit.y && Math.abs(player.x - exit.x) <= exit.halfWidth) return 'Escaped!';
    if (player.y - 20 <= fireY) return 'The fire caught you.';

    emberTimer -= dt;
    if (fireY > -8 && emberTimer <= 0) {
      emberTimer = reducedMotion ? .35 : .065;
      fx.burst(8 + Math.random() * (width - 16), fireY, 2, 'ember');
    }
    return '';
  }

  function draw(dt) {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(29, 20, 18, 0.20)';
    ctx.fillRect(0, 0, width, height);
    for (const platform of platforms) drawPlatform(ctx, platform);
    drawFire(ctx, width, fireY, seconds, reducedMotion);
    fx.render(ctx, dt);
    ctx.fillStyle = '#24382b';
    ctx.fillRect(0, exit.y, width, height - exit.y);
    ctx.fillStyle = '#99e0a5';
    ctx.fillRect(exit.x - exit.halfWidth, exit.y, exit.halfWidth * 2, 4);
    ctx.textAlign = 'center';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('EXIT', exit.x, exit.y + 17);
    drawStickman(ctx, player, seconds, reducedMotion);
  }

  function tick(time) {
    const dt = previousTime === undefined ? 0 : Math.min((time - previousTime) / 1000, .033);
    previousTime = time;
    const result = step(dt);
    draw(dt);
    if (result) outcome(result);
    else frame = requestAnimationFrame(tick);
  }

  frame = requestAnimationFrame(tick);
}
