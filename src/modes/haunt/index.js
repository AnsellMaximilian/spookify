function startMode({ stage, signal, reducedMotion }) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  stage.append(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  const width = window.innerWidth;
  const height = window.innerHeight;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  ctx.scale(scale, scale);
  let frame;
  let elapsed = 0;
  let previous;
  signal.addEventListener('abort', () => cancelAnimationFrame(frame), { once: true });

  function ghost(x, y, size, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.fillStyle = 'rgba(207, 237, 216, .38)';
    ctx.shadowColor = '#a7ddb6';
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.moveTo(-18, 24);
    ctx.lineTo(-18, 0);
    ctx.bezierCurveTo(-18, -26, 18, -26, 18, 0);
    ctx.lineTo(18, 24);
    for (let x = 18; x >= -18; x -= 3) ctx.lineTo(x, 24 + Math.sin(x * .25 + time) * 3);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#17231e';
    ctx.beginPath();
    ctx.ellipse(-6, -2, 2.4, 4, 0, 0, Math.PI * 2);
    ctx.ellipse(6, -2, 2.4, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function draw(time) {
    if (signal.aborted) return;
    if (previous !== undefined) elapsed += Math.min((time - previous) / 1000, .05);
    previous = time;
    const t = reducedMotion ? 0 : elapsed;
    ctx.clearRect(0, 0, width, height);
    const vignette = ctx.createRadialGradient(width / 2, height * .45, width * .18, width / 2, height / 2, Math.max(width, height) * .7);
    vignette.addColorStop(0, 'rgba(10, 16, 18, 0)');
    vignette.addColorStop(1, 'rgba(10, 16, 18, .72)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 5; i += 1) {
      const x = width * i / 4 + Math.sin(t * .12 + i * 2) * 90;
      const y = height * (.9 + .04 * Math.sin(t * .18 + i));
      const radius = Math.max(160, width * .28);
      const fog = ctx.createRadialGradient(x, y, 0, x, y, radius);
      fog.addColorStop(0, 'rgba(166, 195, 183, .22)');
      fog.addColorStop(1, 'rgba(166, 195, 183, 0)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, width, height);
    }
    ghost(width * .09 + Math.sin(t * .3) * 12, height * .4 + Math.sin(t * .5) * 14, .9, t);
    ghost(width * .88 + Math.sin(t * .22 + 2) * 18, height * .65 + Math.sin(t * .4 + 1) * 16, 1.3, t + 2);
    if (!reducedMotion) frame = requestAnimationFrame(draw);
  }

  frame = requestAnimationFrame(draw);
}
