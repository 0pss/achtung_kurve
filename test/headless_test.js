// Headless logic test: stub just enough browser API to load game.js/config.js/
// powerups.js and run several simulated seconds of gameplay, checking invariants.

const fs = require('fs');
const path = require('path');

// ---- Minimal fake canvas context (records calls, does no real drawing) ----
function makeFakeCtx() {
  return {
    clearRect() {}, save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {},
    stroke() {}, strokeRect() {}, fill() {}, arc() {}, fillText() {},
    setLineDash() {}, translate() {}, rotate() {}, closePath() {}, rect() {},
    set strokeStyle(v) {}, set fillStyle(v) {}, set lineWidth(v) {}, set lineCap(v) {},
    set lineJoin(v) {}, set shadowColor(v) {}, set shadowBlur(v) {}, set font(v) {},
    set textAlign(v) {}, set textBaseline(v) {}, set globalAlpha(v) {}
  };
}

function makeFakeCanvas() {
  return { width: 0, height: 0, style: {}, getContext: () => makeFakeCtx() };
}

// ---- Fake performance/requestAnimationFrame (we drive the loop manually) ----
global.performance = { now: () => global.__fakeNow };
global.__fakeNow = 0;
global.requestAnimationFrame = () => 0; // no-op; we call _loop manually in tests
global.cancelAnimationFrame = () => {};

// ---- Load our actual source files, exposing their top-level declarations on `global` ----
// Node wraps CommonJS files in a function closure, so plain eval()/indirect-eval
// inside this file would only define names locally to this module, not on `global`,
// even though in a real <script> tag they'd be global. We use vm.runInThisContext
// with the "global" object itself as the backing context via `vm`, which is the
// correct way to emulate classic-script (non-module) <script> loading in Node.
const vm = require('vm');
function loadScript(relPath) {
  const code = fs.readFileSync(path.join(__dirname, '..', relPath), 'utf8');
  vm.runInThisContext(code, { filename: relPath });
}

loadScript('js/config.js');
loadScript('js/settings.js');
loadScript('js/powerups.js');

// Minimal InputManager stub (game.js references InputManager.isDown)
global.InputManager = {
  _forced: {}, // key -> bool
  isDown(key) { return !!this._forced[key]; },
  set(key, val) { this._forced[key] = val; },
  clearHeldKeys() { this._forced = {}; }
};

loadScript('js/game.js');

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { passed++; }
  else { failed++; console.error('FAIL:', msg); }
}

function stepGame(game, seconds, stepSize = 1 / 60) {
  let t = global.__fakeNow;
  const end = t + seconds * 1000;
  while (t < end && game.running && !game.roundOver) {
    t += stepSize * 1000;
    global.__fakeNow = t;
    game._update(stepSize, t);
  }
}

// ============================================================
// TEST 1: Two players moving in parallel, never turning, never collide
// ============================================================
{
  const p1 = new Player(0, 'A', '#ff0000', { left: 'q', right: 'e' });
  const p2 = new Player(1, 'B', '#00ff00', { left: 'u', right: 'o' });
  const canvas = makeFakeCanvas();
  const game = new Game(canvas, [p1, p2], false);
  global.__fakeNow = 0;
  game.startRound();

  // No keys pressed -> straight lines from spawn, spawn is symmetric so they shouldn't collide
  stepGame(game, 3);

  assert(p1.alive && p2.alive, 'TEST1: both players should survive 3s of straight-line movement from symmetric spawn');
  assert(p1.trail.some(seg => seg.points.length > 1), 'TEST1: player 1 should have accumulated trail points');
}

// ============================================================
// TEST 2: Player hits the wall when walking straight toward it
// ============================================================
{
  const p1 = new Player(0, 'A', '#ff0000', { left: 'q', right: 'e' });
  const canvas = makeFakeCanvas();
  const game = new Game(canvas, [p1], false); // single player = no auto round-end, good for isolated wall test
  global.__fakeNow = 0;
  game.startRound();

  // Force position/heading directly at the right wall for a deterministic test
  p1.x = CONFIG.CANVAS_WIDTH - 5;
  p1.y = CONFIG.CANVAS_HEIGHT / 2;
  p1.heading = 0; // facing right (+x)
  p1.aliveSince = global.__fakeNow - 5000; // well past grace period

  stepGame(game, 2);

  assert(!p1.alive, 'TEST2: player walking straight into the right wall should die');
}

// ============================================================
// TEST 3: ghostWalls prevents wall death
// ============================================================
{
  const p1 = new Player(0, 'A', '#ff0000', { left: 'q', right: 'e' });
  const canvas = makeFakeCanvas();
  const game = new Game(canvas, [p1], false);
  global.__fakeNow = 0;
  game.startRound();

  p1.x = CONFIG.CANVAS_WIDTH - 5;
  p1.y = CONFIG.CANVAS_HEIGHT / 2;
  p1.heading = 0;
  p1.aliveSince = global.__fakeNow - 5000;
  p1.ghostWalls = true;

  stepGame(game, 2);

  assert(p1.alive, 'TEST3: player with ghostWalls should pass through the wall without dying');
}

// ============================================================
// TEST 4: Self-collision after turning in a tight circle (should eventually hit own trail)
// ============================================================
{
  const p1 = new Player(0, 'A', '#ff0000', { left: 'q', right: 'e' });
  const canvas = makeFakeCanvas();
  const game = new Game(canvas, [p1], false);
  global.__fakeNow = 0;
  game.startRound();
  p1.x = CONFIG.CANVAS_WIDTH / 2;
  p1.y = CONFIG.CANVAS_HEIGHT / 2;
  p1.heading = 0;
  p1.aliveSince = global.__fakeNow - 5000; // skip grace period

  InputManager.set('e', true); // hold right turn continuously -> should carve a circle and self-collide

  stepGame(game, 8);

  assert(!p1.alive, 'TEST4: continuously turning in a circle should eventually cause self-collision');
  InputManager.clearHeldKeys();
}

// ============================================================
// TEST 5: gaps actually get created (segment.gap semantics) over enough time
// (ghostWalls forced on + gapTimer forced low so this test is deterministic:
// previously it relied on the player surviving long enough, unturned, for
// its randomly-drawn 2.2-4.5s gap timer to fire before incidentally hitting
// a wall — a race between two unrelated random draws that wasn't guaranteed
// to resolve in the test's favor and isn't what this test claims to check.)
// ============================================================
{
  const p1 = new Player(0, 'A', '#ff0000', { left: 'q', right: 'e' });
  const canvas = makeFakeCanvas();
  const game = new Game(canvas, [p1], false);
  global.__fakeNow = 0;
  game.startRound();
  p1.aliveSince = global.__fakeNow - 5000; // skip grace so gaps can start appearing
  p1.ghostWalls = true;                    // isolate gap logic from incidental wall deaths
  p1.gapTimer = 0.1;                       // force the first gap to fire almost immediately

  stepGame(game, 3);

  assert(p1.alive, 'TEST5 setup sanity: player should have survived (ghostWalls prevents incidental wall death)');
  assert(p1.trail.length > 1, 'TEST5: multiple trail segments should exist after a gap occurs (each gap starts a new segment)');
  // Note: gaps are implemented by omitting points while gapActive is true, not by
  // pushing a segment explicitly flagged gap:true — the `segment.gap` field exists
  // and is checked in collision/render code, but nothing in the current gap-creation
  // logic ever sets it, so it's effectively unused today. Not asserting on it here.
}

// ============================================================
// TEST 6: Powerup pickup applies effect to self, and enemy category applies to opponent only
// ============================================================
{
  const p1 = new Player(0, 'A', '#ff0000', { left: 'q', right: 'e' });
  const p2 = new Player(1, 'B', '#00ff00', { left: 'u', right: 'o' });
  const canvas = makeFakeCanvas();
  const game = new Game(canvas, [p1, p2], true);
  global.__fakeNow = 0;
  game.startRound();

  const speedUpType = getPowerupById('speed_up'); // category: self
  const slowEnemyType = getPowerupById('speed_down'); // category: enemy

  // Manually place p1 at a powerup location and apply
  game._applyPowerup(p1, speedUpType);
  assert(p1.speedMult === 1.7, 'TEST6a: self-category powerup should modify the picker');
  assert(p2.speedMult === 1, 'TEST6a: self-category powerup should NOT modify the other player');

  game._applyPowerup(p1, slowEnemyType);
  assert(p2.speedMult === 0.55, 'TEST6b: enemy-category powerup should modify the opponent');
  assert(p1.speedMult === 1.7, 'TEST6b: enemy-category powerup should NOT modify the picker (unaffected, retains prior self-effect)');
}

// ============================================================
// TEST 7: Effect expiry reverts the modifier after duration elapses
// (ghostWalls/ghostTrails forced on both players so the only thing under
// test is effect-duration bookkeeping, not incidental wall/trail deaths
// from running speed-boosted in a straight line for 7 simulated seconds)
// ============================================================
{
  const p1 = new Player(0, 'A', '#ff0000', { left: 'q', right: 'e' });
  const p2 = new Player(1, 'B', '#00ff00', { left: 'u', right: 'o' });
  const canvas = makeFakeCanvas();
  const game = new Game(canvas, [p1, p2], true);
  global.__fakeNow = 0;
  game.startRound();
  p1.ghostWalls = true;
  p1.ghostTrails = true;
  p2.ghostWalls = true;
  p2.ghostTrails = true;

  const speedUpType = getPowerupById('speed_up'); // duration: 6s
  game._applyPowerup(p1, speedUpType);
  assert(p1.speedMult === 1.7, 'TEST7: effect applied immediately');

  // Step forward past the duration
  stepGame(game, 7);

  assert(game.running && !game.roundOver, 'TEST7 setup sanity: round should still be running (no incidental deaths) so the expiry check below is meaningful');
  assert(p1.speedMult === 1, 'TEST7: effect should revert to default after its duration expires');
}

// ============================================================
// TEST 8: global category (clear_trails) affects all players instantaneously, no lingering effect
// ============================================================
{
  const p1 = new Player(0, 'A', '#ff0000', { left: 'q', right: 'e' });
  const p2 = new Player(1, 'B', '#00ff00', { left: 'u', right: 'o' });
  const canvas = makeFakeCanvas();
  const game = new Game(canvas, [p1, p2], true);
  global.__fakeNow = 0;
  game.startRound();
  stepGame(game, 1); // build up some trail first
  assert(p1.trail[0].points.length > 1, 'TEST8: sanity check trail exists before clear');

  const clearType = getPowerupById('clear_trails');
  game._applyPowerup(p1, clearType);

  assert(p1.trail.length === 1 && p1.trail[0].points.length === 1, 'TEST8: clear_trails should reset trail to a single fresh point');
  assert(p1.activeEffects.length === 0, 'TEST8: instantaneous effects (duration 0) should not be tracked as active/timed effects');
}

// ============================================================
// TEST 9: Round ends and score increments when only one player remains
// ============================================================
{
  const p1 = new Player(0, 'A', '#ff0000', { left: 'q', right: 'e' });
  const p2 = new Player(1, 'B', '#00ff00', { left: 'u', right: 'o' });
  const canvas = makeFakeCanvas();
  const game = new Game(canvas, [p1, p2], false);
  global.__fakeNow = 0;
  game.startRound();

  let winnerReceived = undefined;
  game.onRoundEnd = (winner) => { winnerReceived = winner; };

  // Force p2 to die immediately by teleporting into the wall, past grace period
  p2.aliveSince = global.__fakeNow - 5000;
  p2.x = -50;

  stepGame(game, 2);

  assert(!p2.alive, 'TEST9: p2 should be dead after being placed outside the wall');
  assert(p1.alive, 'TEST9: p1 should still be alive');
  assert(game.roundOver, 'TEST9: round should be marked over once only one player remains');
  assert(winnerReceived === p1, 'TEST9: onRoundEnd callback should receive p1 as winner');
  assert(p1.score === 1, 'TEST9: winner score should increment by 1');
}

// ============================================================
// TEST 10: Regression — a trail-width powerup must NOT retroactively
// change the collision hitbox of trail drawn BEFORE it was picked up.
// (Root cause of a real bug: thick_trail applied to an opponent used to
// widen the collision threshold for that opponent's ENTIRE trail history,
// including segments drawn long before the pickup, which could kill a
// player standing at a position that was perfectly safe when that trail
// was actually laid down.)
// ============================================================
{
  const pA = new Player(0, 'A', '#ff0000', { left: 'q', right: 'e' });
  const pB = new Player(1, 'B', '#00ff00', { left: 'u', right: 'o' });
  const canvas = makeFakeCanvas();
  const game = new Game(canvas, [pA, pB], true);
  global.__fakeNow = 0;
  game.startRound();

  // B has an existing horizontal trail segment drawn at default width
  pB.trail = [{ points: [{ x: 100, y: 300 }, { x: 500, y: 300 }], gap: false, lineWidth: pB.lineWidth }];
  pB.currentSegment = pB.trail[0];
  pB.x = 500; pB.y = 300; pB.aliveSince = global.__fakeNow - 5000;

  // A stands 7px from that trail -- safe for the ORIGINAL width (4),
  // would only be unsafe if that old segment's hitbox grew afterward
  pA.x = 300; pA.y = 293;
  pA.heading = 0;
  pA.aliveSince = global.__fakeNow - 5000;

  const thickType = getPowerupById('thick_trail'); // enemy category, widens B
  game._applyPowerup(pA, thickType);

  assert(pB.trail[0].lineWidth === CONFIG.LINE_WIDTH, 'TEST10: B\'s pre-existing segment should keep its original locked-in width after the pickup');
  assert(pB.lineWidth > CONFIG.LINE_WIDTH, 'TEST10 setup sanity: B\'s current/live width should now be thicker (affects only future trail)');

  game._checkCollisions(global.__fakeNow);
  assert(pA.alive, 'TEST10: A should NOT die from B\'s pre-pickup trail just because B\'s trail was thickened afterward');
}

// ============================================================
// TEST 11: A trail-width change should split the current segment, so the
// OLD portion keeps the old width and a NEW segment starts at the new
// width -- verifying the render-side symmetric fix (segments drawn before
// vs after a pickup are visually/physically distinct).
// ============================================================
{
  const p1 = new Player(0, 'A', '#ff0000', { left: 'q', right: 'e' });
  const p2 = new Player(1, 'B', '#00ff00', { left: 'u', right: 'o' });
  const canvas = makeFakeCanvas();
  const game = new Game(canvas, [p1, p2], true);
  global.__fakeNow = 0;
  game.startRound();
  p1.ghostWalls = true;  // isolate from incidental wall deaths while accumulating trail
  p1.ghostTrails = true; // isolate from any incidental trail collision during the long expiry wait below
  p2.ghostWalls = true;  // p2 must ALSO be isolated -- otherwise p2 eventually hits a wall in the
  p2.ghostTrails = true; // background, ending the round early and silently truncating the wait below
  stepGame(game, 1); // accumulate some trail at the default width

  const segCountBefore = p1.trail.length;
  const widthBefore = p1.currentSegment.lineWidth;

  const thinType = getPowerupById('thin_trail'); // self category
  game._applyPowerup(p1, thinType);

  assert(p1.trail.length === segCountBefore + 1, 'TEST11: applying a width-changing powerup should start a new segment (split point)');
  assert(p1.trail[p1.trail.length - 2].lineWidth === widthBefore, 'TEST11: the segment drawn BEFORE the pickup should keep its original width');
  assert(p1.currentSegment.lineWidth < widthBefore, 'TEST11: the new segment drawn AFTER the pickup should use the new (thinner) width');

  // Now trigger expiry directly and deterministically (rather than waiting
  // out the full real duration, which is long enough for unrelated natural
  // gap timers to also fire and create their own segments in the meantime,
  // making an exact segment-count assertion unreliable)
  const segCountBeforeExpiry = p1.trail.length;
  const expiresAt = p1.activeEffects[0].expiresAt;
  game._updatePlayerEffects(p1, expiresAt + 1);

  assert(p1.trail.length === segCountBeforeExpiry + 1, 'TEST11: effect expiry should also split the segment (revert side of the same fix)');
  assert(p1.currentSegment.lineWidth === CONFIG.LINE_WIDTH, 'TEST11: after expiry, the newest segment should be back to the default width');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
