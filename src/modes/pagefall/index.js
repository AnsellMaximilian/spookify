function startMode({ stage, shell, signal, finish }) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated';
  stage.append(canvas);
  startGame(canvas, finish, signal, shell);
}
