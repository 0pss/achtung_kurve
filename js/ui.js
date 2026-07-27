// ============================================================
// UI rendering helpers (join screen slots, HUD, screen switching)
// ============================================================

const UI = {
  playerConfigs: [], // [{ name, color, keys: {left, right} }]

  showScreen(id) {
    document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
    document.getElementById(id).classList.add('active');
  },

  initSettingsScreen() {
    this._bindSlider('setting-arena-width', 'arenaWidth', v => `${v}px`);
    this._bindSlider('setting-arena-height', 'arenaHeight', v => `${v}px`);
    this._bindSlider('setting-speed', 'speed', v => `${v} px/s`);
    this._bindSlider('setting-powerup-rate', 'powerupRate', v => {
      const [min, max] = Settings.powerupIntervalRange();
      const avg = (min + max) / 2;
      return `${v.toFixed(1)}x (~${avg.toFixed(1)}s)`;
    });

    document.getElementById('btn-settings-reset').addEventListener('click', () => {
      Settings.resetToDefaults();
      this._refreshAllSliders();
    });
  },

  _bindSlider(inputId, settingsKey, formatLabel) {
    const bounds = SETTINGS_BOUNDS[settingsKey];
    const input = document.getElementById(inputId);
    const valueLabel = document.getElementById(`${inputId}-value`);

    input.min = bounds.min;
    input.max = bounds.max;
    input.step = bounds.step;
    input.value = Settings[settingsKey];
    valueLabel.textContent = formatLabel(Settings[settingsKey]);

    input.addEventListener('input', () => {
      const val = parseFloat(input.value);
      Settings[settingsKey] = Settings.clamp(settingsKey, val);
      valueLabel.textContent = formatLabel(Settings[settingsKey]);
    });

    // Store the formatter so _refreshAllSliders can re-render labels after a reset
    this._sliderFormatters = this._sliderFormatters || {};
    this._sliderFormatters[inputId] = { settingsKey, formatLabel };
  },

  _refreshAllSliders() {
    if (!this._sliderFormatters) return;
    for (const inputId in this._sliderFormatters) {
      const { settingsKey, formatLabel } = this._sliderFormatters[inputId];
      const input = document.getElementById(inputId);
      const valueLabel = document.getElementById(`${inputId}-value`);
      input.value = Settings[settingsKey];
      valueLabel.textContent = formatLabel(Settings[settingsKey]);
    }
  },

  initJoinScreen() {
    // Start with 2 default player configs
    this.playerConfigs = [0, 1].map(i => this._defaultConfig(i));
    this.renderPlayerSlots();

    document.getElementById('btn-add-player').addEventListener('click', () => {
      if (this.playerConfigs.length >= CONFIG.MAX_PLAYERS) return;
      this.playerConfigs.push(this._defaultConfig(this.playerConfigs.length));
      this.renderPlayerSlots();
    });

    document.getElementById('btn-remove-player').addEventListener('click', () => {
      if (this.playerConfigs.length <= CONFIG.MIN_PLAYERS) return;
      this.playerConfigs.pop();
      this.renderPlayerSlots();
    });
  },

  _defaultConfig(i) {
    const keys = CONFIG.DEFAULT_KEYS[i] || { left: null, right: null };
    return {
      name: `Player ${i + 1}`,
      color: CONFIG.PLAYER_COLORS[i].hex,
      keys: { left: keys.left, right: keys.right }
    };
  },

  renderPlayerSlots() {
    const container = document.getElementById('player-slots');
    container.innerHTML = '';

    this.playerConfigs.forEach((cfg, i) => {
      const row = document.createElement('div');
      row.className = 'player-slot';

      const dot = document.createElement('div');
      dot.className = 'player-color-dot';
      dot.style.background = cfg.color;
      dot.style.boxShadow = `0 0 8px ${cfg.color}`;

      const nameInput = document.createElement('input');
      nameInput.className = 'player-name-input';
      nameInput.value = cfg.name;
      nameInput.maxLength = 16;
      nameInput.addEventListener('input', () => {
        cfg.name = nameInput.value || `Player ${i + 1}`;
      });

      const leftField = this._makeKeyField(cfg, 'left', i);
      const rightField = this._makeKeyField(cfg, 'right', i);

      row.appendChild(dot);
      row.appendChild(nameInput);
      row.appendChild(leftField);
      row.appendChild(rightField);
      container.appendChild(row);
    });

    document.getElementById('btn-add-player').disabled = this.playerConfigs.length >= CONFIG.MAX_PLAYERS;
    document.getElementById('btn-remove-player').disabled = this.playerConfigs.length <= CONFIG.MIN_PLAYERS;
  },

  _makeKeyField(cfg, side, playerIndex) {
    const field = document.createElement('div');
    field.className = 'key-field';
    this._updateKeyFieldLabel(field, cfg, side);

    field.addEventListener('click', () => {
      document.getElementById('join-error').textContent = '';
      InputManager.startListening(field, (capturedKey) => {
        // Validate: not already used by ANY key slot across ALL players
        const conflict = this._findKeyConflict(capturedKey, cfg, side);
        if (conflict) {
          document.getElementById('join-error').textContent =
            `"${formatKeyLabel(capturedKey)}" is already bound to ${conflict}.`;
          this._updateKeyFieldLabel(field, cfg, side);
          return;
        }
        cfg.keys[side] = capturedKey;
        this._updateKeyFieldLabel(field, cfg, side);
      });
    });

    return field;
  },

  _updateKeyFieldLabel(field, cfg, side) {
    const key = cfg.keys[side];
    field.textContent = key ? `${side === 'left' ? '◀' : '▶'} ${formatKeyLabel(key)}` : `Set ${side}`;
    field.classList.toggle('bound', !!key);
  },

  _findKeyConflict(key, excludeCfg, excludeSide) {
    for (const cfg of this.playerConfigs) {
      for (const side of ['left', 'right']) {
        if (cfg === excludeCfg && side === excludeSide) continue;
        if (cfg.keys[side] === key) {
          return `${cfg.name} (${side})`;
        }
      }
    }
    return null;
  },

  validateJoinConfig() {
    for (const cfg of this.playerConfigs) {
      if (!cfg.keys.left || !cfg.keys.right) {
        return `${cfg.name} needs both a left and right key bound.`;
      }
      if (cfg.keys.left === cfg.keys.right) {
        return `${cfg.name} cannot use the same key for left and right.`;
      }
    }
    return null;
  },

  renderHUD(players) {
    const container = document.getElementById('hud-scores');
    container.innerHTML = '';
    players.forEach(p => {
      const item = document.createElement('div');
      item.className = 'hud-score-item' + (p.alive ? '' : ' dead');
      item.innerHTML = `<span class="dot" style="background:${p.color};box-shadow:0 0 6px ${p.color}"></span>${p.name}: ${p.score}`;
      container.appendChild(item);
    });
  },

  showRoundBanner(text, duration = 1600) {
    const banner = document.getElementById('round-banner');
    banner.textContent = text;
    banner.classList.add('show');
    return new Promise(resolve => {
      setTimeout(() => {
        banner.classList.remove('show');
        resolve();
      }, duration);
    });
  },

  renderFinalScores(players) {
    const sorted = [...players].sort((a, b) => b.score - a.score);
    const topScore = sorted[0].score;
    const container = document.getElementById('final-scores');
    container.innerHTML = '';
    sorted.forEach(p => {
      const row = document.createElement('div');
      row.className = 'final-score-row' + (p.score === topScore ? ' winner' : '');
      row.innerHTML = `<span style="color:${p.color}">${p.name}</span><span>${p.score} pts</span>`;
      container.appendChild(row);
    });

    const winners = sorted.filter(p => p.score === topScore);
    const title = document.getElementById('winner-title');
    if (winners.length > 1) {
      title.textContent = `It's a tie: ${winners.map(w => w.name).join(' & ')}!`;
    } else {
      title.textContent = `${winners[0].name} wins the match!`;
    }
  }
};
