(() => {
  const active = new Map();
  const pending = new Set();
  const preloaded = new Map();
  const journeyPath = 'assets/audio/sound/journey_sound/engine_sound.mp3';
  let journeyContext, journeyBuffer;
  // Skip the measured silence at the beginning of short sound recordings.
  const startTimes = {
    'assets/audio/sound/general_sound/cardboard_in.mp3': 0.66,
    'assets/audio/sound/general_sound/cardboard_out.mp3': 0.64,
    [journeyPath]: 2.10
  };

  function preload(path) {
    if (preloaded.has(path)) return;
    const audio = new Audio(path);
    audio.preload = "auto";
    audio.load();
    if (startTimes[path]) audio.currentTime = startTimes[path];
    preloaded.set(path, audio);
  }

  // The embedded recording can be decoded even when game.html is opened from disk.
  function prepareJourney() {
    if (!window.AudioContext || !window.WestcoastJourneySound) return;
    try {
      journeyContext = new AudioContext();
      const bytes = Uint8Array.from(atob(window.WestcoastJourneySound), char => char.charCodeAt(0));
      journeyContext.decodeAudioData(bytes.buffer).then(buffer => { journeyBuffer = buffer; }).catch(() => {});
    } catch (_) { /* Media element playback remains available. */ }
  }
  queueMicrotask(prepareJourney);

  function volumeFor(path) {
    const category = path.split('/').includes('music') ? 'music' : 'effects';
    return setup.volume.effective()[category];
  }

  function stop(path) {
    const entry = active.get(path);
    if (!entry) return;
    active.delete(path);
    pending.delete(path);
    if (entry.source) {
      entry.source.onended = null;
      entry.source.stop();
      entry.source.disconnect();
      entry.gain.disconnect();
    } else entry.audio.pause();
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
    if (journeyContext?.state === 'suspended') journeyContext.resume().catch(() => {});
    for (const path of [...pending]) {
      const entry = active.get(path);
      if (entry) attemptPlayback(path, entry);
    }
  }
  document.addEventListener('pointerdown', retryPending, true);
  document.addEventListener('keydown', retryPending, true);

  function playJourney({ loop, restart, onEnd }) {
    if (!journeyBuffer || journeyContext.state !== 'running') return false;
    if (active.has(journeyPath) && !restart) return true;
    stop(journeyPath);
    const source = journeyContext.createBufferSource();
    const gain = journeyContext.createGain();
    source.buffer = journeyBuffer;
    source.loop = loop;
    gain.gain.value = volumeFor(journeyPath);
    source.connect(gain);
    gain.connect(journeyContext.destination);
    const entry = { source, gain, onEnd };
    active.set(journeyPath, entry);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      finish(journeyPath, entry);
    };
    source.start(0, startTimes[journeyPath]);
    return true;
  }

  function play(path, { loop = false, restart = false, onEnd } = {}) {
    if (path === journeyPath && playJourney({ loop, restart, onEnd })) return;
    const startTime = startTimes[path] || 0;
    const previous = active.get(path);
    if (previous?.source) stop(path);
    else if (previous) {
      if (restart) {
        previous.onEnd = onEnd;
        previous.audio.currentTime = startTime;
        attemptPlayback(path, previous);
      }
      return;
    }
    const audio = preloaded.get(path) || new Audio(path);
    audio.currentTime = startTime;
    audio.loop = loop;
    audio.volume = volumeFor(path);
    const entry = { audio, onEnd };
    active.set(path, entry);
    audio.onended = () => { if (audio.ended) finish(path, entry); };
    audio.onerror = () => finish(path, entry);
    attemptPlayback(path, entry);
  }

  function playUntilEnd(path) {
    return new Promise(resolve => play(path, { restart: true, onEnd: resolve }));
  }

  function updateVolumes() {
    for (const [path, entry] of active) {
      if (entry.gain) entry.gain.gain.value = volumeFor(path);
      else entry.audio.volume = volumeFor(path);
    }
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

  const sounds = {
    inventoryIn: 'assets/audio/sound/general_sound/cardboard_in.mp3',
    inventoryOut: 'assets/audio/sound/general_sound/cardboard_out.mp3',
    bikeStart: 'assets/audio/sound/start_sound/bike_start.mp3',
    journey: journeyPath,
    houseExit: 'assets/audio/sound/charles-house_sound/engine_bad_sound.mp3',
    bikeFail: 'assets/audio/sound/road_sound/bike_fail_start.mp3'
  };
  Object.values(sounds).forEach(preload);
  window.WestcoastAudio = { play, stop, updateVolumes, click, ambient, playUntilEnd, sounds };
})();
