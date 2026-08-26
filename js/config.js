// ============================================================
// Shared configuration constants
// ============================================================

const CONFIG = {
  // This is the parameter you're after: bumped up from the original 900x620
  // for a bigger default arena. Can go all the way up to 1600x1080 via the
  // in-game Settings screen (Main Menu -> Settings), which reads its slider
  // bounds from SETTINGS_BOUNDS below — or just edit these two numbers
  // directly for a different fixed default.
  CANVAS_WIDTH: 1200,
  CANVAS_HEIGHT: 820,

  // Movement / physics (units: px per second, radians per second)
  BASE_SPEED: 90,           // forward speed
  TURN_RATE: 2.6,           // radians/sec when turning
  LINE_WIDTH: 4,            // trail thickness in px
  HEAD_RADIUS: 2.2,         // collision radius multiplier vs line width

  // Gaps in trail
  GAP_MIN_INTERVAL: 2.2,    // seconds between possible gaps (min)
  GAP_MAX_INTERVAL: 4.5,    // seconds between possible gaps (max)
  GAP_DURATION: 0.22,       // seconds the gap stays open
  SPAWN_GRACE_PERIOD: 0.9,  // seconds of no-collision after round start / respawn-of-line

  // Powerups
  ARCADE_MODE_DEFAULT: true,
  POWERUP_SPAWN_MIN_INTERVAL: 4,   // seconds
  POWERUP_SPAWN_MAX_INTERVAL: 8,
  POWERUP_RADIUS: 17,        // bumped up from 13 to match the larger arena and give icons more room
  POWERUP_MAX_ON_FIELD: 20,
  POWERUP_DURATION: 7,      // default seconds an effect lasts, unless overridden per-effect
  POWERUP_POPUP_LIFETIME: 1300, // ms a "Speed Up!" style pickup label stays on screen

  // Match
  POINTS_TO_WIN: null,      // null => play ROUNDS_TO_PLAY rounds, highest score wins
  ROUNDS_TO_PLAY: 5,

  // Colors per player index (glow-friendly neon palette)
  PLAYER_COLORS: [
    { name: 'Cyan',    hex: '#4fd1c5' },
    { name: 'Magenta', hex: '#ff5da2' },
    { name: 'Yellow',  hex: '#ffd447' },
    { name: 'Lime',    hex: '#8bff4f' }
  ],

  DEFAULT_KEYS: [
    { left: 'ArrowLeft',  right: 'ArrowRight' },
    { left: 'a',          right: 'd' },
    { left: 'j',          right: 'l' }
  ],

  MIN_PLAYERS: 1,
  MAX_PLAYERS: 4
};

// ============================================================
// Bounds for the user-adjustable Settings screen.
// Defaults below match CONFIG's current values above exactly —
// these are just the min/max/step the sliders are allowed to move within.
// ============================================================
const SETTINGS_BOUNDS = {
  arenaWidth:  { min: 700, max: 1600, step: 20, default: CONFIG.CANVAS_WIDTH },
  arenaHeight: { min: 480, max: 1080, step: 20, default: CONFIG.CANVAS_HEIGHT },
  speed:       { min: 40,  max: 220,  step: 5,  default: CONFIG.BASE_SPEED },
  // Multiplier on power-up spawn frequency. 1.0 = the original 4-8s interval.
  // Higher = more frequent spawns (shorter interval), lower = rarer.
  powerupRate: { min: 0.3, max: 3.0,  step: 0.1, default: 1.0 }
};
