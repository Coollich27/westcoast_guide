(() => {
  const volumeKey = 'westcoast.volume.v1';
  const textSpeedKey = 'westcoast.textSpeed.v1';
  const volumeFields = [
    ['master', 'Общая громкость'],
    ['music', 'Громкость музыки'],
    ['effects', 'Громкость звуков']
  ];
  const clamp = value => Math.max(0, Math.min(100, Math.round(value)));
  const volumes = { master: 100, music: 100, effects: 100 };
  let textSpeed = 50;

  try {
    const saved = JSON.parse(localStorage.getItem(volumeKey));
    for (const [key] of volumeFields) {
      if (Number.isFinite(saved?.[key])) volumes[key] = clamp(saved[key]);
    }
  } catch (_) {
    // Keep defaults if this browser disables storage or the stored data is invalid.
  }
  try {
    const saved = JSON.parse(localStorage.getItem(textSpeedKey));
    if (Number.isFinite(saved)) textSpeed = clamp(saved);
  } catch (_) {}

  setup.textSpeed = Object.freeze({
    get: () => textSpeed,
    set(value) {
      if (!Number.isFinite(value)) return;
      textSpeed = clamp(value);
      try { localStorage.setItem(textSpeedKey, JSON.stringify(textSpeed)); } catch (_) {}
    }
  });

  setup.volume = Object.freeze({
    get: () => ({ ...volumes }),
    set(key, value) {
      if (!Object.hasOwn(volumes, key) || !Number.isFinite(value)) return;
      volumes[key] = clamp(value);
      try {
        localStorage.setItem(volumeKey, JSON.stringify(volumes));
      } catch (_) {
        // Still apply the change for this run.
      }
    },
    effective: () => ({
      music: (volumes.master / 100) * (volumes.music / 100),
      effects: (volumes.master / 100) * (volumes.effects / 100)
    })
  });

  // This prototype starts at the title screen each time the page loads.
  // Volume preferences use their own storage and survive a new game.
  State.reset();

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function button(text, action) {
    const node = element('button', 'menu-button', text);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }

  function newSession(passage) {
    State.reset();
    Engine.play(passage);
  }

  window.WestcoastMenus = {
    mount(root, stage, onPauseChange) {
      const isTitle = root.dataset.scene === 'MainMenu';
      const surface = element('div', 'menu-surface');
      surface.append(...stage.children);
      stage.append(surface);

      const overlay = element('div', 'menu-overlay');
      overlay.hidden = true;
      stage.append(overlay);
      const dialog = element('section', 'menu-dialog');
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');
      overlay.append(dialog);

      let screen = null;
      let settingsFrom = null;
      let returnFocus = null;

      function close() {
        screen = null;
        overlay.hidden = true;
        surface.inert = false;
        root.classList.remove('menu-is-open');
        onPauseChange?.(false);
        if (returnFocus?.isConnected && returnFocus !== document.body) returnFocus.focus({ preventScroll: true });
        returnFocus = null;
      }

      function show(view) {
        if (!screen) returnFocus = document.activeElement;
        screen = view;
        overlay.hidden = false;
        surface.inert = true;
        root.classList.add('menu-is-open');
        onPauseChange?.(true);
        dialog.replaceChildren();

        if (view === 'pause') {
          dialog.setAttribute('aria-label', 'Пауза');
          dialog.append(
            button('Продолжить', close),
            button('Настройки', () => openSettings('pause')),
            button('Главное меню', () => show('confirm'))
          );
        } else if (view === 'settings') {
          dialog.setAttribute('aria-label', 'Настройки');
          dialog.append(element('h2', '', 'Настройки'));
          for (const [key, title] of [...volumeFields, ['textSpeed', 'Скорость печати текста']]) {
            const typing = key === 'textSpeed';
            const getValue = () => typing ? setup.textSpeed.get() : volumes[key];
            const displayValue = () => typing && getValue() === 100 ? 'Мгновенно' : getValue() + '%';
            const row = element('label', typing ? 'menu-volume menu-text-speed' : 'menu-volume');
            const name = element('span', '', title);
            const slider = element('input');
            slider.type = 'range';
            slider.min = '0';
            slider.max = '100';
            slider.step = '1';
            slider.value = getValue();
            slider.setAttribute('aria-label', title);
            const value = element('output', '', displayValue());
            slider.addEventListener('input', () => {
              if (typing) setup.textSpeed.set(slider.valueAsNumber);
              else setup.volume.set(key, slider.valueAsNumber);
              value.value = displayValue();
            });
            row.append(name, slider, value);
            dialog.append(row);
          }
          dialog.append(button('Назад', backFromSettings));
        } else if (view === 'confirm') {
          dialog.setAttribute('aria-label', 'Возврат в главное меню');
          dialog.append(
            element('p', '', 'Вернуться в главное меню? Текущий прогресс будет потерян.'),
            button('Отмена', () => show('pause')),
            button('Выйти в главное меню', () => newSession('MainMenu'))
          );
        }

        dialog.querySelector('input, button')?.focus({ preventScroll: true });
      }

      function openSettings(from) {
        settingsFrom = from;
        show('settings');
      }

      function backFromSettings() {
        if (settingsFrom === 'pause') show('pause');
        else close();
      }

      if (isTitle) {
        const title = element('div', 'title-menu');
        if (window.WestcoastMenuBackground) {
          const background = element('img', 'title-menu-background');
          background.alt = '';
          background.src = window.WestcoastMenuBackground;
          title.append(background);
        }
        const heading = element('h1', '', 'Westcoast Guide');
        if (window.WestcoastMenuLogo) {
          const logo = element('img', 'title-menu-logo');
          logo.alt = heading.textContent;
          logo.addEventListener('load', () => heading.replaceChildren(logo), { once: true });
          logo.src = window.WestcoastMenuLogo;
        }
        title.append(heading);
        const actions = element('div', 'title-menu-actions');
        const items = [
          { text: 'Начать', action: () => newSession('Start') },
          { text: 'Настройки', action: () => openSettings('title') }
        ];
        for (const item of items) actions.append(button(item.text, item.action));
        title.append(actions);
        surface.append(title);
      }

      return {
        blocksGameplay: () => isTitle || screen !== null,
        escape() {
          if (screen === 'confirm') show('pause');
          else if (screen === 'settings') backFromSettings();
          else if (screen === 'pause') close();
          else return false;
          return true;
        },
        pause() {
          if (!isTitle) show('pause');
        },
        trapFocus(event) {
          if (!screen || event.key !== 'Tab') return;
          const controls = [...dialog.querySelectorAll('button, input')];
          const first = controls[0], last = controls.at(-1);
          if (!dialog.contains(document.activeElement) ||
              (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
            event.preventDefault();
            (event.shiftKey ? last : first)?.focus();
          }
        }
      };
    }
  };
})();
