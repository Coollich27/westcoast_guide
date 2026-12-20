(() => {
  const active = new Map();
  const pending = new Set();

  function volumeFor(path) {
    const category = path.split('/').includes('music') ? 'music' : 'effects';
    return setup.volume.effective()[category];
  }

  function stop(path) {
    const audio = active.get(path);
    if (!audio) return;
    active.delete(path);
    pending.delete(path);
    audio.pause();
  }

  function attemptPlayback(path, audio) {
    pending.delete(path);
    audio.play().catch(error => {
      if (active.get(path) !== audio) return;
      if (error.name === 'NotAllowedError') pending.add(path);
      else active.delete(path);
    });
  }

  // Browsers can require a user gesture before allowing music on page load.
  function retryPending() {
    for (const path of [...pending]) {
      const audio = active.get(path);
      if (audio) attemptPlayback(path, audio);
    }
  }
  document.addEventListener('pointerdown', retryPending, true);
  document.addEventListener('keydown', retryPending, true);

  function play(path, { loop = false } = {}) {
    if (active.has(path)) return;
    const audio = new Audio(path);
    audio.loop = loop;
    audio.volume = volumeFor(path);
    active.set(path, audio);
    const forget = () => {
      if (active.get(path) === audio) {
        active.delete(path);
        pending.delete(path);
      }
    };
    audio.addEventListener('ended', forget, { once: true });
    audio.addEventListener('error', forget, { once: true });
    attemptPlayback(path, audio);
  }

  function updateVolumes() {
    for (const [path, audio] of active) audio.volume = volumeFor(path);
  }

  window.WestcoastAudio = { play, stop, updateVolumes };
})();
