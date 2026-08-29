// ============================================================
// Core game engine
// ============================================================

class Player {
  constructor(index, name, color, keys) {
    this.index = index;
    this.name = name;
    this.color = color;
    this.keys = keys; // { left, right }

    this.alive = true;
    this.score = 0;

    // Per-round transient state, set in resetForRound()
    this.x = 0;
    this.y = 0;
    this.heading = 0; // radians
    this.trail = [];  // array of segments: {points: [{x,y}], gap: bool}
    this.currentSegment = null;

    // Modifiers (reset to defaults each round, and by revert() of effects)
    this.speedMult = 1;
    this.turnRateMult = 1;
    this.lineWidthMult = 1;
    this.ghostTrails = false;
    this.ghostWalls = false;
    this.straightLineLock = false;
    this.inverted = false;
    this.gapFrequencyMult = 1;

    this.activeEffects = []; // ActiveEffect[]

    this.gapTimer = 0;
    this.gapActive = false;
    this.gapRemaining = 0;

    this.thinStack = 0;   // number of active thin_trail stacks
    this.thickStack = 0;  // number of active thick_trail stacks
    this.speedUpStack = 0;
    this.speedDownStack = 0;
    this.gapFreqStack = 0;
    this.powerupGraceEnd = 0;

    this.aliveSince = 0; // performance.now() timestamp when round started / respawned
  }

  resetForRound(x, y, heading) {
    this.alive = true;
    this.x = x;
    this.y = y;
    this.heading = heading;

    // Reset modifiers BEFORE creating the initial trail segment below, so
    // that segment snapshots the correct default lineWidth (previously this
    // ran in the opposite order, so a fresh round's first segment could
    // briefly inherit a stale lineWidthMult left over from the prior round).
    this.speedMult = 1;
    this.turnRateMult = 1;
    this.lineWidthMult = 1;
    this.ghostTrails = false;
    this.ghostWalls = false;
    this.straightLineLock = false;
    this.inverted = false;
    this.gapFrequencyMult = 1;
    this.activeEffects = [];

    this.trail = [];
    this.currentSegment = { points: [{ x, y }], gap: false, lineWidth: this.lineWidth };
    this.trail.push(this.currentSegment);

    this.gapTimer = randRange(CONFIG.GAP_MIN_INTERVAL, CONFIG.GAP_MAX_INTERVAL);
    this.gapActive = false;
    this.gapRemaining = 0;

    this.thinStack = 0;
    this.thickStack = 0;
    this.speedUpStack = 0;
    this.speedDownStack = 0;
    this.gapFreqStack = 0;
    this.powerupGraceEnd = 0;

    this.aliveSince = performance.now();
  }

  get lineWidth() {
    return CONFIG.LINE_WIDTH * this.lineWidthMult;
  }
}

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

class Game {
  constructor(canvas, players, arcadeMode) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.players = players;
    this.arcadeMode = arcadeMode;

    this.width = Settings.arenaWidth;
    this.height = Settings.arenaHeight;
    canvas.width = this.width;
    canvas.height = this.height;
    // Visually scale the canvas to fit smaller viewports while keeping the
    // internal drawing/coordinate resolution at the full configured size
    // (collision math is unaffected by this CSS-only scaling).
    canvas.style.maxWidth = '100%';
    canvas.style.maxHeight = '78vh';
    canvas.style.width = 'auto';
    canvas.style.height = 'auto';

    this.powerups = [];       // PowerupOrb[]
    this.powerupSpawnTimer = 0;
    this.popups = [];         // floating "Speed Up!" style pickup feedback text

    this.running = false;
    this.roundOver = false;
    this.lastTime = null;
    this._rafId = null;

    this.onRoundEnd = null;   // callback(winnerPlayerOrNull)
  }

  startRound() {
    this.roundOver = false;
    this.powerups = [];
    this.popups = [];
    {
      const [min, max] = Settings.powerupIntervalRange();
      this.powerupSpawnTimer = randRange(min, max);
    }

    const n = this.players.length;
    const margin = 90;
    const cx = this.width / 2;
    const cy = this.height / 2;
    const spawnRadius = Math.min(this.width, this.height) / 2 - margin;

    this.players.forEach((p, i) => {
      //const angle = (i / n) * Math.PI * 2 + Math.PI / 4;
      const x = Math.floor(Math.random() * this.width)//cx + Math.cos(angle) * spawnRadius * 0.55;
      const y =  Math.floor(Math.random() * this.height)//cy + Math.sin(angle) * spawnRadius * 0.55;
      // Face tangentially (perpendicular to the line from center to spawn point)
      // rather than at the center itself — aiming at the center made every player
      // head directly toward each other and collide almost immediately.
      const heading =  Math.floor(Math.random() * 2 * Math.PI)//
      p.resetForRound(x, y, heading);
    });

    this.running = true;
    this.lastTime = null;
    this._loop = this._loop.bind(this);
    this._rafId = requestAnimationFrame(this._loop);
  }

  stop() {
    this.running = false;
    if (this._rafId) cancelAnimationFrame(this._rafId);
  }

_loop(timestamp) {
  if (!this.running) return;
  if (this.lastTime === null) this.lastTime = timestamp;
  let dt = (timestamp - this.lastTime) / 1000;
  dt = Math.min(dt, 0.05);
  this.lastTime = timestamp;

  if (!this.roundOver) {
    this._update(dt, timestamp);
  }
  this._render(timestamp);   // <-- pass timestamp

  this._rafId = requestAnimationFrame(this._loop);
}

  _update(dt, now) {
    for (const p of this.players) {
      if (!p.alive) continue;
      this._updatePlayerEffects(p, now);
      this._updatePlayerMovement(p, dt, now);
    }

    if (this.arcadeMode) {
      this._updatePowerupSpawning(dt);
    }

    this._checkCollisions(now);
    this._checkRoundEnd(now);

    if (this.popups.length > 0) {
      this.popups = this.popups.filter(p => (now - p.createdAt) < CONFIG.POWERUP_POPUP_LIFETIME);
    }
  }

_updatePlayerEffects(player, now) {
  if (player.activeEffects.length === 0) return;
  const stillActive = [];
  for (const effect of player.activeEffects) {
    if (effect.expiresAt !== null && now >= effect.expiresAt) {
      const widthBefore = player.lineWidth;
      const id = effect.type.id;

      effect.type.revert(player);

      // Determine grace duration on expiry
      let graceMs = 0;
      if (id === 'thick_trail' || id === 'thin_trail') {
        // 0.5 seconds base, plus extra per active thick stack
        graceMs = 500 + (player.thickStack > 0 ? 500 : 0);
      }  else if (id === 'speed_down') {
        graceMs = 500 + (player.speedDownStack > 0 ? 500 : 0);
      } 

      if (graceMs > 0) {
        player.powerupGraceEnd = now + graceMs;
        console.log(`[${player.name}] ${id} expired, grace ${graceMs}ms`);
      }

      if (player.lineWidth !== widthBefore) {
        this._closeCurrentSegment(player);
      }
    } else {
      stillActive.push(effect);
    }
  }
  player.activeEffects = stillActive;
}

  // Closes the player's current trail segment (if one is actively being
  // drawn) and starts a fresh one, snapshotting the CURRENT lineWidth.
  // Called whenever a lineWidthMult-changing effect is applied or expires,
  // so trail-width powerups only ever affect newly-drawn line going
  // forward — never retroactively resizing (visually or for collision
  // purposes) trail that's already on the field.
_closeCurrentSegment(player) {
    player.currentSegment = null;
}

_updatePlayerMovement(player, dt, now) {
  const inGrace = (now - player.aliveSince) / 1000 < CONFIG.SPAWN_GRACE_PERIOD;

  // --- Turn & movement ---
  let turnDir = 0;
  const leftHeld = InputManager.isDown(player.keys.left);
  const rightHeld = InputManager.isDown(player.keys.right);
  if (leftHeld && !rightHeld) turnDir = -1;
  else if (rightHeld && !leftHeld) turnDir = 1;

  if (player.inverted) turnDir *= -1;
  if (player.straightLineLock) turnDir = 0;

  player.heading += turnDir * CONFIG.TURN_RATE * player.turnRateMult * dt;

  const speed = Settings.speed * player.speedMult;
  player.x += Math.cos(player.heading) * speed * dt;
  player.y += Math.sin(player.heading) * speed * dt;

  // --- WRAP-AROUND when ghostWalls is active (with segment split) ---
  if (player.ghostWalls) {
    let wrapped = false;
    // Wrap horizontally
    if (player.x < 0) {
      player.x += this.width;
      wrapped = true;
    } else if (player.x > this.width) {
      player.x -= this.width;
      wrapped = true;
    }
    // Wrap vertically
    if (player.y < 0) {
      player.y += this.height;
      wrapped = true;
    } else if (player.y > this.height) {
      player.y -= this.height;
      wrapped = true;
    }
    if (wrapped) {
      // Close current segment so no line is drawn across the arena
      this._closeCurrentSegment(player);
      //console.log(`[${player.name}] Wrapped, segment closed`);
    }
  }

  // --- Powerup pickup check (now after wrapping) ---
  if (this.arcadeMode) {
    this._checkPowerupPickup(player);
  }

  // --- Gap timer logic & point addition ---
  if (player.gapActive) {
    player.gapRemaining -= dt;
    if (player.gapRemaining <= 0) {
      player.gapActive = false;
      // Start new segment with current width
      player.currentSegment = { points: [{ x: player.x, y: player.y }], gap: false, lineWidth: player.lineWidth };
      player.trail.push(player.currentSegment);
      player.gapTimer = randRange(CONFIG.GAP_MIN_INTERVAL, CONFIG.GAP_MAX_INTERVAL) / player.gapFrequencyMult;
    }
  } else {
    player.gapTimer -= dt;
    if (player.gapTimer <= 0 && !inGrace) {
      // Start a gap
      player.gapActive = true;
      player.gapRemaining = CONFIG.GAP_DURATION;
      // Close current segment; no points added during gap
    } else {
      // Add point to current segment (or create a new one if it was closed)
      if (player.currentSegment === null) {
        player.currentSegment = { points: [{ x: player.x, y: player.y }], gap: false, lineWidth: player.lineWidth };
        player.trail.push(player.currentSegment);
      } else {
        player.currentSegment.points.push({ x: player.x, y: player.y });
      }
    }
  }
}

  _updatePowerupSpawning(dt) {
    if (this.powerups.length >= CONFIG.POWERUP_MAX_ON_FIELD) return;
    this.powerupSpawnTimer -= dt;
    if (this.powerupSpawnTimer <= 0) {
      this._spawnPowerup();
      const [min, max] = Settings.powerupIntervalRange();
      this.powerupSpawnTimer = randRange(min, max);
    }
  }

  _spawnPowerup() {
    const margin = 60;
    const x = randRange(margin, this.width - margin);
    const y = randRange(margin, this.height - margin);
    const type = pickRandomPowerupType();
    this.powerups.push(new PowerupOrb(x, y, type));
  }

  _checkPowerupPickup(player) {
    for (const orb of this.powerups) {
      if (orb.collected) continue;
      const dx = player.x - orb.x;
      const dy = player.y - orb.y;
      const distSq = dx * dx + dy * dy;
      const r = orb.radius + player.lineWidth;
      if (distSq <= r * r) {
        orb.collected = true;
        this._applyPowerup(player, orb.type);
      }
    }
    this.powerups = this.powerups.filter(o => !o.collected);
  }

_applyPowerup(picker, type) {
  const now = performance.now();
  const targets = [];

  if (type.category === 'self') {
    targets.push(picker);
  } else if (type.category === 'enemy') {
    for (const p of this.players) {
      if (p !== picker && p.alive) targets.push(p);
    }
  } else if (type.category === 'global') {
    for (const p of this.players) {
      if (p.alive) targets.push(p);
    }
  }

  for (const target of targets) {
    const widthBefore = target.lineWidth;
    type.apply(target, this);

    // Reset spawn grace (0.9s) as a fallback
    target.aliveSince = now;

    // Set powerup‑specific grace duration (in milliseconds)
    let graceMs = 100; // default
    if (type.id === 'thick_trail' || type.id === 'thin_trail') graceMs = 750;
    else if (type.id === 'speed_down') graceMs = 500;
    target.powerupGraceEnd = now + graceMs;

    if (target.lineWidth !== widthBefore) {
      this._closeCurrentSegment(target);
    }

    if (type.duration > 0) {
      target.activeEffects.push(new ActiveEffect(type, target, now + type.duration * 1000));
    }
  }

  this.popups.push({
    text: type.label,
    color: powerupCategoryColor(type.category),
    x: picker.x,
    y: picker.y,
    createdAt: now
  });
}

  clearAllTrails() {
    for (const p of this.players) {
      if (!p.alive) continue;
      p.trail = [];
      p.currentSegment = { points: [{ x: p.x, y: p.y }], gap: false, lineWidth: p.lineWidth };
      p.trail.push(p.currentSegment);
    }
  }

_checkCollisions(now) {
  for (const p of this.players) {
    if (!p.alive) continue;

    const inGrace = (now - p.aliveSince) / 1000 < CONFIG.SPAWN_GRACE_PERIOD;
    const inPostExpiryGrace = now < p.powerupGraceEnd;

    // Wall collision
    if (!p.ghostWalls) {
      if (p.x < 0 || p.x > this.width || p.y < 0 || p.y > this.height) {
        this._killPlayer(p);
        continue;
      }
    }

    if (p.ghostTrails) continue;
    if (inGrace || inPostExpiryGrace) {
      if (inPostExpiryGrace) {
        console.log(`[${p.name}] Collision skipped during post‑expiry grace (${(p.powerupGraceEnd - now).toFixed(0)}ms remaining)`);
      }
      continue;
    }

    const headX = p.x;
    const headY = p.y;
    const collideR = CONFIG.LINE_WIDTH * CONFIG.HEAD_RADIUS / 2;

    let hit = false;
    let hitInfo = null;

    for (const other of this.players) {
      if (!other.alive && other !== p) continue;
      for (const segIdx of other.trail.keys()) {
        const segment = other.trail[segIdx];
        if (segment.gap) continue;
        const pts = segment.points;
        const isOwnCurrentSegment = (other === p && segment === p.currentSegment);

        let skipFromEnd = 0;
        if (isOwnCurrentSegment && pts.length > 1) {
            // Average step over last 30 points
            const start = Math.max(0, pts.length - 30);
            let totalDist = 0, count = 0;
            for (let i = start; i < pts.length - 1; i++) {
                const dx = pts[i+1].x - pts[i].x;
                const dy = pts[i+1].y - pts[i].y;
                totalDist += Math.sqrt(dx*dx + dy*dy);
                count++;
            }
            const avgStep = count > 0 ? totalDist / count : 1.5;
            // Need to skip enough points so the head is safely away from trail
            const safetyMargin = 10;
            const neededDist = collideR + safetyMargin;
            let skip = Math.ceil(neededDist / avgStep) + 3;
            skipFromEnd = Math.min(skip, 30);
        }

        const upperBound = pts.length - 1 - skipFromEnd;
        // If upperBound <= 0, skip this segment (all points would be skipped)
        if (upperBound <= 0) continue;

        const segLineWidth = segment.lineWidth !== undefined ? segment.lineWidth : CONFIG.LINE_WIDTH;
        const threshold = collideR + segLineWidth / 2;

        for (let i = 0; i < upperBound; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const distSq = distToSegmentSq(headX, headY, a.x, a.y, b.x, b.y);
          if (distSq <= threshold * threshold) {
            hit = true;
            hitInfo = {
              player: p.name,
              other: other.name,
              isOwnCurrentSegment,
              segIdx,
              pointIdx: i,
              skipFromEnd,
              distSq,
              thresholdSq: threshold * threshold,
              dist: Math.sqrt(distSq),
              threshold,
              headX, headY,
              a, b,
              segLineWidth,
              collideR,
              lineWidthMult: p.lineWidthMult,
              speedMult: p.speedMult,
              activeEffects: p.activeEffects.map(e => e.type.id)
            };
            break;
          }
        }
        if (hit) break;
      }
      if (hit) break;
    }

    if (hit) {
      console.log(`%c[${p.name}] COLLISION DETECTED!`, 'color: red; font-weight: bold');
      console.table(hitInfo);
      this._killPlayer(p);
    }
  }
}

  _killPlayer(player) {
    player.alive = false;
  }

  _checkRoundEnd(now) {
    const alivePlayers = this.players.filter(p => p.alive);
    if (this.players.length === 1) {
      // Single-player testing edge case: never auto-ends
      return;
    }
    if (alivePlayers.length <= 1) {
      this.roundOver = true;
      const winner = alivePlayers.length === 1 ? alivePlayers[0] : null;
      if (winner) winner.score += 1;
      this.running = false;
      if (this.onRoundEnd) this.onRoundEnd(winner);
    }
  }

  _render(now) {
  const ctx = this.ctx;
  ctx.clearRect(0, 0, this.width, this.height);

  // Background grid (subtle)
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 1;
  const gridSize = 40;
  for (let x = 0; x <= this.width; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, this.height);
    ctx.stroke();
  }
  for (let y = 0; y <= this.height; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(this.width, y);
    ctx.stroke();
  }
  ctx.restore();

  // Border wall
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, this.width - 3, this.height - 3);

  // --- Trails ---
  for (const p of this.players) {
    ctx.strokeStyle = p.color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 6;

    for (const segment of p.trail) {
      if (segment.gap || segment.points.length < 2) continue;
      ctx.lineWidth = segment.lineWidth !== undefined ? segment.lineWidth : CONFIG.LINE_WIDTH;
      ctx.beginPath();
      ctx.moveTo(segment.points[0].x, segment.points[0].y);
      for (let i = 1; i < segment.points.length; i++) {
        ctx.lineTo(segment.points[i].x, segment.points[i].y);
      }
      ctx.stroke();
    }
  }
  ctx.shadowBlur = 0;

  // --- Heads ---
  for (const p of this.players) {
    if (!p.alive) continue;
    ctx.beginPath();
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 10;
    ctx.arc(p.x, p.y, p.lineWidth * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // --- Progress rings for active effects ---
  for (const p of this.players) {
    if (!p.alive) continue;
    const headRadius = p.lineWidth * 0.9;
    const baseRadius = headRadius + 6;
    let index = 0;
    for (const effect of p.activeEffects) {
      // Skip if duration is zero (shouldn't happen, but safe)
      if (effect.type.duration === 0) continue;
      const fraction = (effect.expiresAt - now) / (effect.type.duration * 1000);
      if (fraction <= 0) continue;
      const radius = baseRadius + index * 8;
      const color = powerupCategoryColor(effect.type.category);
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      // Start from top (-π/2) and draw clockwise up to fraction * 2π
      ctx.arc(p.x, p.y, radius, -Math.PI / 2, -Math.PI / 2 + fraction * 2 * Math.PI);
      ctx.stroke();
      ctx.restore();
      index++;
    }
  }

  // --- Powerups ---
  for (const orb of this.powerups) {
    const pulse = 1 + 0.08 * Math.sin(now / 200 + orb.x);
    const color = powerupCategoryColor(orb.type.category);
    const displayR = orb.radius * pulse;

    // Filled orb
    ctx.save();
    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.arc(orb.x, orb.y, displayR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Category ring
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    if (orb.type.category === 'self') {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, displayR + 4, 0, Math.PI * 2);
      ctx.stroke();
    } else if (orb.type.category === 'enemy') {
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, displayR + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, displayR + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, displayR + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Hand-drawn icon
    ctx.save();
    orb.type.draw(ctx, orb.x, orb.y, orb.radius);
    ctx.restore();
  }

  // --- Popup labels ---
  for (const popup of this.popups) {
    const age = now - popup.createdAt;
    const t = Math.min(1, age / CONFIG.POWERUP_POPUP_LIFETIME);
    const alpha = 1 - t;
    const riseY = popup.y - t * 40;

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#05070b';
    ctx.fillText(popup.text, popup.x + 1, riseY + 1);
    ctx.fillStyle = popup.color;
    ctx.fillText(popup.text, popup.x, riseY);
    ctx.restore();
  }
}
}


// Squared distance from point (px,py) to segment (x1,y1)-(x2,y2)
function distToSegmentSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    const ddx = px - x1, ddy = py - y1;
    return ddx * ddx + ddy * ddy;
  }
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  const ddx = px - cx, ddy = py - cy;
  return ddx * ddx + ddy * ddy;
}

