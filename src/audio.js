(() => {
  const active = new Map();
  const pending = new Set();

  function volumeFor(path) {
    const category = path.split('/').includes('music') ? 'music' : 'effects';
    return setup.volume.effective()[category];
  }

  function stop(path) {
    const entry = active.get(path);
    if (!entry) return;
    active.delete(path);
    pending.delete(path);
    entry.audio.pause();
  }

  function finish(path, entry) {
    if (active.get(path) !== entry) return;
    active.delete(path);
    pending.delete(path);
    entry.onEnd?.();
  }

  function attemptPlayback(path, entry) {
    pending.delete(path);
    entry.audio.play().catch(error => {
      if (active.get(path) !== entry) return;
      if (error.name === 'NotAllowedError') pending.add(path);
      else finish(path, entry);
    });
  }

  // Browsers can require a user gesture before allowing music on page load.
  function retryPending() {
    for (const path of [...pending]) {
      const entry = active.get(path);
      if (entry) attemptPlayback(path, entry);
    }
  }
  document.addEventListener('pointerdown', retryPending, true);
  document.addEventListener('keydown', retryPending, true);

  function play(path, { loop = false, restart = false, onEnd } = {}) {
    const previous = active.get(path);
    if (previous) {
      if (restart) {
        previous.audio.currentTime = 0;
        attemptPlayback(path, previous);
      }
      return;
    }
    const audio = new Audio(path);
    audio.loop = loop;
    audio.volume = volumeFor(path);
    const entry = { audio, onEnd };
    active.set(path, entry);
    audio.addEventListener('ended', () => {
      if (audio.ended) finish(path, entry);
    });
    audio.addEventListener('error', () => finish(path, entry), { once: true });
    attemptPlayback(path, entry);
  }

  function updateVolumes() {
    for (const [path, entry] of active) entry.audio.volume = volumeFor(path);
  }

  function ambient(path, minSeconds, maxSeconds) {
    let timer;
    let stopped = false;
    function schedule() {
      if (stopped) return;
      const seconds = minSeconds + Math.random() * (maxSeconds - minSeconds);
      timer = setTimeout(() => play(path, { onEnd: schedule }), seconds * 1000);
    }
    schedule();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stop(path);
    };
  }

  function click() {
    play('assets/audio/sound/general_sound/click.wav', { restart: true });
  }

  // Capture UI buttons before their handlers close menus or change scenes.
  document.addEventListener('click', event => {
    const button = event.target.closest?.('.game-scene button:not(.scene-object)');
    if (button?.matches('.scene-inventory, .inventory-overlay:not(.controls-help) .inventory-close')) return;
    if (button && !button.disabled && !button.closest('[inert]')) click();
  }, true);

  window.WestcoastAudio = { play, stop, updateVolumes, click, ambient };
})();
