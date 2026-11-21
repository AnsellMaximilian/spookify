function makeEffects(reducedMotion) {
  const particles = [];
  const random = (min, max) => min + Math.random() * (max - min);

  return {
    burst(x, y, count, kind) {
      const limit = reducedMotion ? Math.ceil(count / 3) : count;
      for (let i = 0; i < limit && particles.length < 160; i += 1) {
        const ember = kind === 'ember';
        const life = random(.2, ember ? 1.2 : .64);
        const color = ember ? (i % 2 ? '#ffd477' : '#fb7234') : (i % 3 ? '#a46a4f' : '#ffd69a');
        particles.push({ x, y, dx: random(-110, 110), dy: random(-128, 12), age: 0, life, size: random(2, 6), color, ember });
      }
    },
    render(ctx, dt) {
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.life) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.dx * dt;
        p.y += p.dy * dt;
        p.dy += (p.ember ? -55 : 320) * dt;
        const size = Math.max(2, Math.round(p.size * (1 - p.age / p.life)));
        ctx.fillStyle = p.color;
        ctx.globalAlpha = 1 - p.age / p.life;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), size, size);
      }
      ctx.globalAlpha = 1;
    },
  };
}

function drawFire(ctx, width, fireY, seconds, reducedMotion) {
  if (fireY < -26) return;
  ctx.fillStyle = 'rgba(35, 10, 9, 0.67)';
  ctx.fillRect(0, 0, width, Math.max(0, fireY));
  const time = reducedMotion ? 0 : Math.floor(seconds * 13) / 13;
  for (let x = 0; x < width; x += 8) {
    const ripple = Math.sin(x * .071 + time * 7) + .55 * Math.sin(x * .023 - time * 6);
    const tip = fireY + Math.round(9 + ripple * 8);
    ctx.fillStyle = '#8e2824';
    ctx.fillRect(x, Math.round(fireY - 27), 8, 20);
    ctx.fillStyle = '#ed572d';
    ctx.fillRect(x, Math.round(fireY - 14), 8, 18);
    ctx.fillStyle = '#ffb253';
    ctx.fillRect(x, Math.round(fireY - 4), 8, Math.max(3, tip - fireY));
    ctx.fillStyle = '#ffe6af';
    ctx.fillRect(x, Math.round(fireY - 3), 8, 3);
  }
}

function drawPlatform(ctx, platform) {
  const { x, y, right, fromPage, burned } = platform;
  if (burned) return;
  ctx.fillStyle = fromPage ? '#592f28' : '#675237';
  ctx.fillRect(x, y - 3, right - x, 8);
  ctx.fillStyle = fromPage ? '#ffb275' : '#dfcb9e';
  ctx.fillRect(x, y - 4, right - x, 3);
  for (let notch = x + 12; notch < right - 5; notch += 24) {
    ctx.fillRect(notch, y + 1, 3, 2);
  }
}

function drawStickman(ctx, player, seconds, reducedMotion) {
  const { x, y, vx, vy, standing, facing, landing } = player;
  const running = standing && Math.abs(vx) > 18;
  const airborne = !standing;
  const stride = running && !reducedMotion ? Math.sin(seconds * 17) * 6 : 0;
  const squat = landing > 0 && !reducedMotion ? 4 * landing / .12 : 0;
  const head = -28 + squat;
  const hip = -12 + squat;
  const arm = airborne ? (vy > 50 ? -6 : 5) : 0;
  const bend = airborne ? 5 : 0;

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(facing, 1);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (const [color, width] of [['#291a16', 6], ['#fce7cb', 2.5]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, head, 4, 0, Math.PI * 2);
    ctx.moveTo(0, head + 4);
    ctx.lineTo(0, hip);
    ctx.moveTo(-7 - stride * .4, -16 + arm + squat);
    ctx.lineTo(0, -20 + squat);
    ctx.lineTo(8 + stride * .4, -17 + arm + squat);
    ctx.moveTo(-5 - stride, -bend);
    ctx.lineTo(0, hip);
    ctx.lineTo(5 + stride, airborne ? -2 : -Math.abs(stride) * .3);
    ctx.stroke();
  }
  ctx.fillStyle = '#ff985e';
  ctx.fillRect(0, Math.round(head + 5), 5, 3);
  ctx.restore();
}
