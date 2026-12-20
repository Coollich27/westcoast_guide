(() => {
  const active = new Map();

  function volumeFor(path) {
    const category = path.split('/').includes('music') ? 'music' : 'effects';
    return setup.volume.effective()[category];
  }

  function stop(path) {
    const audio = active.get(path);
    if (!audio) return;
    active.delete(path);
    audio.pause();
  }

  function play(path, { loop = false } = {}) {
    if (active.has(path)) return;
    const audio = new Audio(path);
    audio.loop = loop;
    audio.volume = volumeFor(path);
    active.set(path, audio);
    const forget = () => {
      if (active.get(path) === audio) active.delete(path);
    };
    audio.addEventListener('ended', forget, { once: true });
    audio.addEventListener('error', forget, { once: true });
    audio.play().catch(forget);
  }

  function updateVolumes() {
    for (const [path, audio] of active) audio.volume = volumeFor(path);
  }

  window.WestcoastAudio = { play, stop, updateVolumes };
})();
