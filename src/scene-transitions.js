(() => {
  const defaultFade = { out: 600, black: 100, in: 600 };
  const assets = new Map();
  let fading = false;

  function preload(scene) {
    const paths = [scene?.background, scene?.backgrounds?.active, ...(scene?.decorations || []).map(art => art.image),
      ...(scene?.objects || []).map(object => object.image)];
    return Promise.allSettled(paths.filter(Boolean).map(path => {
      if (!assets.has(path)) {
        const image = new Image();
        image.src = path;
        assets.set(path, image.decode().then(() => image));
      }
      return assets.get(path);
    }));
  }

  function shield(parent, className) {
    const node = document.createElement('div');
    node.className = className;
    node.setAttribute('aria-hidden', 'true');
    const pointers = new Set();
    let onRelease;
    node.addEventListener('pointerdown', event => {
      pointers.add(event.pointerId);
      node.setPointerCapture(event.pointerId);
    });
    function release(event) {
      pointers.delete(event.pointerId);
      if (!pointers.size && onRelease) requestAnimationFrame(() => {
        if (pointers.size || !onRelease) return;
        const resolve = onRelease;
        onRelease = null;
        resolve();
      });
    }
    node.addEventListener('pointerup', release);
    node.addEventListener('pointercancel', release);
    node.addEventListener('lostpointercapture', release);
    node.addEventListener('click', event => event.stopPropagation());
    node.addEventListener('contextmenu', event => event.preventDefault());
    parent.append(node);
    return {
      node,
      // Keep catching the click for any press that began before the animation ended.
      afterPointers: () => pointers.size ? new Promise(resolve => { onRelease = resolve; }) : Promise.resolve()
    };
  }

  async function fadeTo(scene, navigate, options) {
    if (fading) return;
    fading = true;
    const timing = { ...defaultFade, ...options };
    const cover = shield(document.body, 'scene-fade-cover');
    const ready = preload(scene);
    try {
      if (timing.beforeFade) await timing.beforeFade();
      await cover.node.animate([{ opacity: 0 }, { opacity: 1 }],
        { duration: timing.out, easing: 'ease-in-out', fill: 'forwards' }).finished;
      await ready;
      if (timing.beforeNavigate) await timing.beforeNavigate();
      navigate();
      await new Promise(resolve => setTimeout(resolve, timing.black));
      await cover.node.animate([{ opacity: 1 }, { opacity: 0 }],
        { duration: timing.in, easing: 'ease-in-out', fill: 'forwards' }).finished;
      await cover.afterPointers();
    } finally {
      cover.node.remove();
      fading = false;
    }
  }

  function irisIn(stage, { x, y, radius, duration }, width, height) {
    const cover = shield(stage, 'scene-iris-cover');
    const finalRadius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 2;
    cover.node.style.setProperty('--iris-x', x + 'px');
    cover.node.style.setProperty('--iris-y', y + 'px');
    const show = size => cover.node.style.setProperty('--iris-radius', size + 'px');
    show(radius);
    let blocked = true, started = false, frame;
    function dispose() {
      blocked = false;
      cancelAnimationFrame(frame);
      cover.node.remove();
    }
    cover.node.addEventListener('click', event => {
      if (started || event.button !== 0) return;
      started = true;
      const start = performance.now();
      function tick(now) {
        const fraction = Math.min(1, (now - start) / duration);
        const eased = fraction * fraction * (3 - 2 * fraction);
        show(radius + (finalRadius - radius) * eased);
        if (fraction < 1) frame = requestAnimationFrame(tick);
        else cover.afterPointers().then(dispose);
      }
      frame = requestAnimationFrame(tick);
    });
    return { blocksGameplay: () => blocked, dispose };
  }

  window.WestcoastTransitions = { preload, fadeTo, irisIn, isFading: () => fading };
})();
