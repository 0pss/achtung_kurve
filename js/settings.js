// ============================================================
// User-adjustable settings (arena size, speed, power-up drop rate).
// Defaults exactly match the original CONFIG values. These live in a
// separate mutable object (rather than editing CONFIG directly) so
// "Reset to Defaults" can always restore the known-good originals.
//
// Note: these settings reset to defaults on page reload (not persisted
// to localStorage). If you deploy this to your own GitHub Pages site
// and want settings remembered between visits, you can add a small
// localStorage read/write around load()/save() below — it's safe to do
// in a normal deployed page, just intentionally left out here.
// ============================================================

const Settings = {
  arenaWidth: SETTINGS_BOUNDS.arenaWidth.default,
  arenaHeight: SETTINGS_BOUNDS.arenaHeight.default,
  speed: SETTINGS_BOUNDS.speed.default,
  powerupRate: SETTINGS_BOUNDS.powerupRate.default,

  resetToDefaults() {
    this.arenaWidth = SETTINGS_BOUNDS.arenaWidth.default;
    this.arenaHeight = SETTINGS_BOUNDS.arenaHeight.default;
    this.speed = SETTINGS_BOUNDS.speed.default;
    this.powerupRate = SETTINGS_BOUNDS.powerupRate.default;
  },

  clamp(key, value) {
    const b = SETTINGS_BOUNDS[key];
    if (!b) return value;
    return Math.min(b.max, Math.max(b.min, value));
  },

  // Returns the [min, max] seconds range powerup spawns should use,
  // given the current rate multiplier. Rate > 1 => shorter interval (more frequent).
  powerupIntervalRange() {
    return [
      CONFIG.POWERUP_SPAWN_MIN_INTERVAL / this.powerupRate,
      CONFIG.POWERUP_SPAWN_MAX_INTERVAL / this.powerupRate
    ];
  }
};
