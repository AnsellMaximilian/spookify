function startMode({ stage, signal, reducedMotion, addStyles }) {
  try {
    buildThemeLayer(signal);
    startOverlay(stage, signal, reducedMotion, addStyles);
  } catch (err) {
    throw err; // re-throw so the runtime's error handler calls stop() and cleans up
  }
}
