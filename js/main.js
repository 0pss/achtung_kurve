// ============================================================
// Application state machine / entry point
// ============================================================

const App = {
  arcadeMode: CONFIG.ARCADE_MODE_DEFAULT,
  players: [],
  game: null,
  currentRound: 1,

  init() {
    InputManager.init();
    UI.initJoinScreen();
    UI.initSettingsScreen();
    this._wireMenu();
    this._wireRules();
    this._wireSettings();
    this._wireJoin();
    this._wireGame();
    this._wireGameOver();
  },

  _wireMenu() {
    document.getElementById('chk-arcade-mode').checked = CONFIG.ARCADE_MODE_DEFAULT;
    document.getElementById('btn-goto-join').addEventListener('click', () => {
      this.arcadeMode = document.getElementById('chk-arcade-mode').checked;
      UI.showScreen('screen-join');
    });
    document.getElementById('btn-goto-rules').addEventListener('click', () => {
      UI.showScreen('screen-rules');
    });
    document.getElementById('btn-goto-settings').addEventListener('click', () => {
      UI.showScreen('screen-settings');
    });
  },

  _wireRules() {
    document.getElementById('btn-rules-back').addEventListener('click', () => {
      UI.showScreen('screen-menu');
    });
  },

  _wireSettings() {
    document.getElementById('btn-settings-back').addEventListener('click', () => {
      UI.showScreen('screen-menu');
    });
  },

  _wireJoin() {
    document.getElementById('btn-back-menu').addEventListener('click', () => {
      UI.showScreen('screen-menu');
    });

    document.getElementById('btn-start-game').addEventListener('click', () => {
      const error = UI.validateJoinConfig();
      const errEl = document.getElementById('join-error');
      if (error) {
        errEl.textContent = error;
        return;
      }
      errEl.textContent = '';
      this._startMatch();
    });
  },

  _wireGame() {
    document.getElementById('btn-quit-game').addEventListener('click', () => {
      if (this.game) this.game.stop();
      UI.showScreen('screen-menu');
    });
  },

  _wireGameOver() {
    document.getElementById('btn-rematch').addEventListener('click', () => {
      this._resetScoresAndStart();
    });
    document.getElementById('btn-to-menu').addEventListener('click', () => {
      UI.showScreen('screen-menu');
    });
  },

  _startMatch() {
    this.players = UI.playerConfigs.map((cfg, i) =>
      new Player(i, cfg.name, cfg.color, { left: cfg.keys.left, right: cfg.keys.right })
    );
    this.currentRound = 1;

    const canvas = document.getElementById('game-canvas');
    this.game = new Game(canvas, this.players, this.arcadeMode);
    this.game.onRoundEnd = (winner) => this._handleRoundEnd(winner);

    UI.showScreen('screen-game');
    this._beginRound();
  },

  _resetScoresAndStart() {
    this.players.forEach(p => { p.score = 0; });
    this.currentRound = 1;
    this.game = new Game(document.getElementById('game-canvas'), this.players, this.arcadeMode);
    this.game.onRoundEnd = (winner) => this._handleRoundEnd(winner);
    UI.showScreen('screen-game');
    this._beginRound();
  },

  async _beginRound() {
    document.getElementById('hud-round-num').textContent = this.currentRound;
    UI.renderHUD(this.players);
    InputManager.clearHeldKeys();

    await UI.showRoundBanner(`Round ${this.currentRound}`, 1300);

    this.game.startRound();
    this._hudInterval = setInterval(() => UI.renderHUD(this.players), 200);
  },

  async _handleRoundEnd(winner) {
    clearInterval(this._hudInterval);
    UI.renderHUD(this.players);

    const bannerText = winner ? `${winner.name} wins the round!` : `Round draw!`;
    await UI.showRoundBanner(bannerText, 1800);

    if (this.currentRound >= CONFIG.ROUNDS_TO_PLAY) {
      this._endMatch();
    } else {
      this.currentRound += 1;
      this._beginRound();
    }
  },

  _endMatch() {
    UI.renderFinalScores(this.players);
    UI.showScreen('screen-gameover');
  }
};

window.addEventListener('DOMContentLoaded', () => {
  App.init();
});
