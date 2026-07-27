// Fuzz test: run many rounds with randomized "human-like" key input and
// randomized 2-3 player counts, checking for crashes, NaNs, infinite rounds,
// or invariant violations (e.g. score never decreases, roundOver eventually
// resolves, no player ends up with impossible state).

const fs = require('fs');
const path = require('path');
const vm = require('vm');

global.performance = { now: () => global.__fakeNow };
global.__fakeNow = 0;
global.requestAnimationFrame = () => 0;
global.cancelAnimationFrame = () => {};

function loadScript(relPath) {
  const code = fs.readFileSync(path.join(__dirname, '..', relPath), 'utf8');
  vm.runInThisContext(code, { filename: relPath });
}

loadScript('js/config.js');
loadScript('js/settings.js');
loadScript('js/powerups.js');

global.InputManager = {
  _forced: {},
  isDown(key) { return !!this._forced[key]; },
  set(key, val) { this._forced[key] = val; },
  clearHeldKeys() { this._forced = {}; }
};

loadScript('js/game.js');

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
function makeFakeCanvas() { return { width: 0, height: 0, style: {}, getContext: () => makeFakeCtx() }; }

let totalRounds = 0;
let crashes = 0;
let maxRoundDurationMs = 0;
let nanDetections = 0;
const HARD_TIMEOUT_MS = 60 * 1000; // if a round runs "in-simulation" longer than this, flag as a hang risk

const KEYS = [
  { left: 'q', right: 'e' },
  { left: 'u', right: 'o' },
  { left: 'z', right: 'c' }
];

function fuzzRound(numPlayers, arcadeMode, seedLabel) {
  totalRounds++;
  try {
    const players = [];
    for (let i = 0; i < numPlayers; i++) {
      players.push(new Player(i, `P${i}`, '#fff', KEYS[i]));
    }
    const game = new Game(makeFakeCanvas(), players, arcadeMode);
    global.__fakeNow = 0;
    game.startRound();

    let roundEnded = false;
    game.onRoundEnd = () => { roundEnded = true; };

    // Randomized "human" input: each player randomly holds left/right/none,
    // and randomly changes their mind every ~0.2-0.6s to simulate imperfect play.
    const nextInputChangeAt = players.map(() => 0);

    const dt = 1 / 60;
    let t = 0;
    const start = t;

    while (!roundEnded && (t - start) < HARD_TIMEOUT_MS) {
      players.forEach((p, i) => {
        if (t >= nextInputChangeAt[i]) {
          const r = Math.random();
          InputManager.set(p.keys.left, r < 0.33);
          InputManager.set(p.keys.right, r >= 0.33 && r < 0.66);
          nextInputChangeAt[i] = t + 200 + Math.random() * 400;
        }
      });

      t += dt * 1000;
      global.__fakeNow = t;
      game._update(dt, t);

      // Invariant checks each tick
      for (const p of players) {
        if (Number.isNaN(p.x) || Number.isNaN(p.y) || Number.isNaN(p.heading)) {
          nanDetections++;
          throw new Error(`NaN detected in player state at t=${t.toFixed(0)}ms (${seedLabel})`);
        }
      }
    }

    if (!roundEnded) {
      console.error(`HANG RISK: round did not end within ${HARD_TIMEOUT_MS}ms of simulated time (${seedLabel}, players=${numPlayers})`);
    }

    maxRoundDurationMs = Math.max(maxRoundDurationMs, t - start);

    // Post-round invariant: exactly one alive player (or zero, on simultaneous death), never 2+
    const aliveCount = players.filter(p => p.alive).length;
    if (aliveCount > 1) {
      throw new Error(`Round ended with ${aliveCount} players still alive (${seedLabel})`);
    }

    // Score invariant: total round-wins across all players should sum to 0 or 1 for a single round
    const totalScore = players.reduce((s, p) => s + p.score, 0);
    if (totalScore > 1) {
      throw new Error(`Impossible score total ${totalScore} after single round (${seedLabel})`);
    }

  } catch (err) {
    crashes++;
    console.error(`CRASH in ${seedLabel}:`, err.message);
  }
}

const N_ROUNDS = 60;
for (let i = 0; i < N_ROUNDS; i++) {
  const numPlayers = 2 + (i % 2); // alternate 2 and 3 players
  const arcadeMode = i % 2 === 0;
  fuzzRound(numPlayers, arcadeMode, `run${i}`);
}

console.log(`\nFuzz summary: ${totalRounds} rounds run, ${crashes} crashes, ${nanDetections} NaN detections`);
console.log(`Longest simulated round: ${(maxRoundDurationMs / 1000).toFixed(1)}s`);
process.exit(crashes > 0 ? 1 : 0);
