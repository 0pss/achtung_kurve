# Kurve — Achtung, die Kurve! Reimplementation

A modern, dependency-free reimplementation of the classic multiplayer
curve/snake game, built for 2–3 local players with an optional Arcade Mode
featuring 12 classic power-ups (speed changes, turn-radius changes,
wall/trail phasing, control inversion, trail-width changes, and more), a
live in-game Settings screen for arena size / speed / power-up rate, and
custom vector-drawn power-up icons (not unicode glyphs) for clear at-a-glance
recognition.

## Project structure

```
index.html            Entry point — loads css/js, contains all screens
css/style.css          All styling
js/config.js            Shared constants (physics, colors, canvas size)
js/settings.js           Live-adjustable settings (arena size, speed, power-up rate)
js/powerups.js           Power-up definitions, custom vector icons, effect application
js/input.js              Key binding capture + live key-state tracking
js/game.js               Core engine: movement, collision, gaps, rounds, rendering
js/ui.js                  Join/settings screen widgets, HUD, screen transitions
js/main.js                App state machine wiring everything together

flask/server.py         Local dev server (mirrors GitHub Pages exactly)
test/headless_test.js    Deterministic unit tests for game logic
test/fuzz_test.js         Randomized stress test across many simulated rounds
```

Everything under `index.html`, `css/`, and `js/` is the actual deployable
site — plain static files, no build step, no bundler. `flask/` and `test/`
are local dev tooling only and aren't referenced by `index.html`, so they
have no effect on the deployed site.

## Running locally

**Option A — Flask (recommended, matches GitHub Pages behavior exactly):**

```bash
pip install flask --break-system-packages
python flask/server.py
# open http://127.0.0.1:5000
```

The Flask server does nothing but serve the static files directly with
`send_from_directory` — no templating, no injected variables — so what you
see locally is byte-for-byte what GitHub Pages will serve.

**Option B — any static file server**, e.g.:

```bash
python -m http.server 8000
```

Both work identically since there's no server-side logic anywhere in the
actual game.

## Running tests

```bash
node test/headless_test.js   # deterministic checks: movement, collisions,
                              # gaps, power-up application/expiry, scoring
node test/fuzz_test.js       # 60 rounds of randomized "human-like" input,
                              # checking for NaNs, hangs, and invalid state
```

Both stub out just enough of `window`/`canvas` to load and exercise the
real `js/*.js` source files directly — no mocking of game logic itself.

## Deploying to GitHub Pages

1. Push this repository to GitHub.
2. In the repo settings, under **Pages**, set the source to the branch and
   root folder containing `index.html` (typically `main` / `/ (root)`).
3. GitHub Pages will serve `index.html` directly — no build step required.

## Arena size (and other tunables)

The arena size is adjustable two ways:

- **In-game (no code changes):** Main Menu → Settings. Sliders for Arena
  Width (700–1600px), Arena Height (480–1080px), Curve Speed, and Power-Up
  Drop Rate. Changes apply the next match you start; "Reset to Defaults"
  restores the values below.
- **Code-level default:** `CONFIG.CANVAS_WIDTH` / `CONFIG.CANVAS_HEIGHT` in
  `js/config.js` (currently 1200×820, up from the original 900×620). The
  Settings screen's slider bounds and defaults are both derived from
  `SETTINGS_BOUNDS` in the same file, so editing the slider min/max/step
  there also changes what the in-game UI allows.

Whatever size you pick, the canvas display is responsively scaled via CSS
(`max-width: 100%; max-height: 78vh`) to fit the browser window without
ever overflowing — the internal drawing/collision coordinate space stays at
the full configured resolution regardless of how it's displayed.

## Controls

Key bindings are configured per-player on the **Player Setup** screen
before each match: click a key field and press the key you want to bind.
Defaults are Arrow Keys, A/D, and J/L for players 1–3 respectively, but any
key can be rebound, with live validation against duplicate/conflicting
bindings.

## Power-ups (Arcade Mode)

Each power-up renders as a hand-drawn vector icon (not a unicode glyph) on
a colored, ringed orb — color and ring style both encode the category
(self/enemy/global) so it doesn't rely on color alone, and picking one up
also shows a floating text label naming the effect.

| Power-up | Category | Icon | Effect |
|---|---|---|---|
| Speed Up | Self | »  (right chevrons) | You move faster temporarily |
| Slow Enemies | Enemy | «  (left chevrons) | Opponents move slower temporarily |
| Wide Turns | Enemy | wide arc | Opponents get a larger turn radius |
| Sharp Turns | Self | tight spiral | You get a tighter turn radius |
| Phase Through Trails | Self | dashed diamond | You can cross any trail safely |
| Phase Through Walls | Self | dashed square | You can cross the arena boundary safely |
| Straight Line Only | Enemy | solid line | Opponents temporarily can't steer |
| Invert Controls | Enemy | swap arrows | Opponents' left/right are swapped |
| Thin Trail | Self | thin bar | Your trail becomes thinner (harder to hit) |
| Thicken Enemy Trail | Enemy | thick bar | Opponents' trails become thicker (easier to hit) |
| Clear All Trails | Global | burst | Instantly wipes every trail on the field |
| Frequent Gaps | Self | dashed line | You get more frequent gaps in your trail |

Green orbs + solid ring = Self, Red orbs + dashed ring = Enemy, Blue orbs +
double ring = Global — matching the legend on the in-game "How to Play"
screen.
