// ============================================================
// Input handling
// - Key binding capture used on the join screen
// - Live "is this key currently held" state used during gameplay
// ============================================================

const InputManager = {
  keysDown: new Set(),      // raw key values currently held (lowercased where applicable)
  _listening: false,
  _bindTarget: null,        // { slotIndex, side: 'left'|'right', el }
  _onCaptured: null,

  init() {
    window.addEventListener('keydown', (e) => this._handleKeyDown(e));
    window.addEventListener('keyup', (e) => this._handleKeyUp(e));
    // Prevent page scroll on arrow keys / space during gameplay
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
    }, { passive: false });
  },

  _normalize(key) {
    // Store letter keys lowercased so 'A' and 'a' are treated the same,
    // but keep special key names (ArrowLeft, Shift, etc.) as-is.
    return key.length === 1 ? key.toLowerCase() : key;
  },

  _handleKeyDown(e) {
    const norm = this._normalize(e.key);

    if (this._listening) {
      // We're capturing a new binding
      e.preventDefault();
      if (norm === 'Escape') {
        this._cancelListening();
        return;
      }
      this._completeListening(norm);
      return;
    }

    this.keysDown.add(norm);
  },

  _handleKeyUp(e) {
    const norm = this._normalize(e.key);
    this.keysDown.delete(norm);
  },

  isDown(key) {
    return this.keysDown.has(this._normalize(key));
  },

  // ---- Binding capture flow (used by join screen) ----
  startListening(el, onCaptured) {
    if (this._listening) this._cancelListening();
    this._listening = true;
    this._onCaptured = onCaptured;
    el.classList.add('listening');
    el.textContent = 'Press a key…';
    this._activeEl = el;
  },

  _completeListening(normalizedKey) {
    this._listening = false;
    if (this._activeEl) this._activeEl.classList.remove('listening');
    const cb = this._onCaptured;
    this._onCaptured = null;
    this._activeEl = null;
    if (cb) cb(normalizedKey);
  },

  _cancelListening() {
    this._listening = false;
    if (this._activeEl) {
      this._activeEl.classList.remove('listening');
    }
    this._onCaptured = null;
    this._activeEl = null;
  },

  clearHeldKeys() {
    this.keysDown.clear();
  }
};

function formatKeyLabel(key) {
  const specialLabels = {
    'ArrowLeft': '←',
    'ArrowRight': '→',
    'ArrowUp': '↑',
    'ArrowDown': '↓',
    ' ': 'Space',
    'Control': 'Ctrl',
    'Shift': 'Shift',
    'Alt': 'Alt'
  };
  if (specialLabels[key]) return specialLabels[key];
  if (key.length === 1) return key.toUpperCase();
  return key;
}
