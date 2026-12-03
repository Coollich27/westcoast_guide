(() => {
  const highlightName = 'westcoast-unprinted';
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ru') : null;

  function typewriter(isPaused, speed) {
    let frame = null;
    let revealAll = null;

    function finish() {
      if (!revealAll) return false;
      cancelAnimationFrame(frame);
      frame = null;
      revealAll();
      revealAll = null;
      return true;
    }

    function start(output) {
      finish();
      if (speed() === 100) return;

      const nodes = [];
      const walker = document.createTreeWalker(output, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const offsets = [0];
        let offset = 0;
        const characters = segmenter ? [...segmenter.segment(node.data)].map(part => part.segment) : Array.from(node.data);
        for (const character of characters) {
          offset += character.length;
          offsets.push(offset);
        }
        if (offset > 0) nodes.push({ node, offsets, text: node.data });
      }
      const total = nodes.reduce((sum, entry) => sum + entry.offsets.length - 1, 0);
      if (!total) return;

      // A transparent highlight leaves the original layout, punctuation and kerning intact.
      const canHighlight = window.CSS?.highlights && typeof Highlight === 'function';
      let range;
      if (canHighlight) {
        range = document.createRange();
        const last = nodes.at(-1);
        range.setEnd(last.node, last.text.length);
        CSS.highlights.set(highlightName, new Highlight(range));
        revealAll = () => CSS.highlights.delete(highlightName);
      } else {
        for (const entry of nodes) {
          entry.tail = document.createElement('span');
          entry.tail.style.visibility = 'hidden';
          entry.node.after(entry.tail);
        }
        revealAll = () => {
          for (const entry of nodes) {
            entry.node.data = entry.text;
            entry.tail.remove();
          }
        };
      }

      function reveal(count) {
        for (const entry of nodes) {
          const length = entry.offsets.length - 1;
          const cutoff = entry.offsets[Math.min(count, length)];
          if (canHighlight) {
            if (count < length) {
              range.setStart(entry.node, cutoff);
              return;
            }
          } else {
            entry.node.data = entry.text.slice(0, cutoff);
            entry.tail.textContent = entry.text.slice(cutoff);
          }
          count = Math.max(0, count - length);
        }
      }

      let shown = 0, credit = 0, previousTime = null;
      reveal(0);
      function tick(now) {
        const elapsed = previousTime === null ? 0 : Math.min(now - previousTime, 50);
        previousTime = now;
        if (!isPaused()) {
          const setting = speed();
          if (setting === 100) { finish(); return; }
          credit += elapsed * (8 + setting * .48) / 1000;
          const count = Math.floor(credit);
          if (count) {
            credit -= count;
            shown += count;
            if (shown >= total) { finish(); return; }
            reveal(shown);
          }
        }
        frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    }

    return { start, finish };
  }

  function introduction(container) {
    const action = container.querySelector('.intro-action');
    const parts = [...container.children].filter(element => element.matches('p, .intro-action'));
    let index = 0, animation = null, ready = false;
    action.inert = true;

    function finish() {
      if (!animation) return;
      const current = animation;
      animation = null;
      current.cancel();
      if (parts[index - 1] === action) {
        action.inert = false;
        ready = true;
      }
    }

    function revealNext() {
      const part = parts[index++];
      part.classList.add('is-intro-visible');
      const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1500;
      animation = part.animate([{ opacity: 0 }, { opacity: 1 }], { duration });
      animation.onfinish = finish;
    }

    action.addEventListener('click', event => {
      if (!ready) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
    revealNext();

    return {
      advance() {
        if (ready) return;
        if (animation) finish();
        else revealNext();
      },
      setPaused(paused) {
        if (animation) {
          if (paused) animation.pause();
          else animation.play();
        }
      },
      dispose() {
        animation?.cancel();
      }
    };
  }

  window.WestcoastTextEffects = { typewriter, introduction };
})();
