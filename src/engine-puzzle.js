(() => {
  const count = 12;
  const poolOrder = [8, 3, 10, 1, 6, 11, 4, 0, 9, 2, 7, 5];

  function open(stage, state, onComplete, onClose, blocked) {
    const placed = new Set(state.puzzlePlaced || []);
    const overlay = document.createElement('div');
    overlay.className = 'engine-puzzle';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Пазл двигателя');
    overlay.addEventListener('click', event => event.stopPropagation());

    const frame = document.createElement('div');
    frame.className = 'engine-puzzle-frame';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'engine-puzzle-close';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Закрыть пазл');
    const board = document.createElement('div');
    board.className = 'engine-puzzle-board';
    const pool = document.createElement('div');
    pool.className = 'engine-puzzle-pool';
    const solve = document.createElement('button');
    solve.type = 'button';
    solve.textContent = 'Пройти головоломку быстро';

    function piece(index) {
      const tile = document.createElement('div');
      tile.className = 'engine-puzzle-piece';
      tile.draggable = true;
      tile.dataset.piece = index;
      tile.style.backgroundImage = `url("assets/puzzle/piece-${String(index + 1).padStart(2, '0')}.png")`;
      tile.style.setProperty('--piece-width', '75px');
      tile.style.setProperty('--piece-height', '100px');
      tile.addEventListener('dragstart', event => event.dataTransfer.setData('text/plain', String(index)));
      return tile;
    }

    function finishIfSolved() {
      state.puzzlePlaced = [...placed];
      if (placed.size !== count) return;
      overlay.classList.add('is-solved');
      close.disabled = true;
      solve.disabled = true;
      setTimeout(() => {
        if (!overlay.isConnected) return;
        overlay.remove();
        onComplete();
      }, 3000);
    }

    for (let index = 0; index < count; index++) {
      const slot = document.createElement('div');
      slot.className = 'engine-puzzle-slot';
      slot.dataset.slot = index;
      slot.addEventListener('dragover', event => event.preventDefault());
      slot.addEventListener('drop', event => {
        event.preventDefault();
        if (blocked() || placed.has(index) || Number(event.dataTransfer.getData('text/plain')) !== index) return;
        placed.add(index);
        slot.append(piece(index));
        pool.querySelector(`[data-piece="${index}"]`)?.remove();
        finishIfSolved();
      });
      if (placed.has(index)) slot.append(piece(index));
      board.append(slot);
    }
    for (const index of poolOrder) {
      if (!placed.has(index)) pool.append(piece(index));
    }

    close.addEventListener('click', () => {
      if (blocked()) return;
      state.puzzlePlaced = [...placed];
      overlay.remove();
      onClose();
    });
    solve.addEventListener('click', () => {
      if (blocked()) return;
      for (let index = 0; index < count; index++) {
        if (placed.has(index)) continue;
        placed.add(index);
        board.children[index].append(piece(index));
      }
      pool.replaceChildren();
      finishIfSolved();
    });
    frame.append(close, board, pool, solve);
    overlay.append(frame);
    stage.append(overlay);
    $(document).one(':passageinit', () => overlay.remove());
  }

  window.WestcoastPuzzle = { open };
})();
