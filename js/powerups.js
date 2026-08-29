// ============================================================
// Power-up definitions
// category: 'self'  -> applies only to the player who picked it up
//           'enemy' -> applies to every OTHER living player
//           'global'-> applies to every living player, including picker
//
// Each type has both a `draw(ctx, x, y, r)` function (a small hand-drawn
// vector icon, guaranteed to render consistently across fonts/OSes — the
// original version used unicode glyphs like ◠/◡ which are easy to confuse
// at a glance) and an `icon` fallback string (used only as a plain-text
// label if ever needed outside canvas rendering).
// ============================================================

const ICON_INK = '#05070b'; // dark navy — high contrast against the bright category-colored orb fill

function drawChevrons(ctx, x, y, r, dir) {
  // dir: 1 = right ("fast forward" = speed up), -1 = left ("rewind" = slow down)
  const s = r * 0.42;
  ctx.strokeStyle = ICON_INK;
  ctx.lineWidth = Math.max(2, r * 0.16);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  [-1, 1].forEach(offset => {
    const cx = x + offset * s * 0.7 * dir;
    ctx.beginPath();
    ctx.moveTo(cx - dir * s * 0.4, y - s * 0.55);
    ctx.lineTo(cx + dir * s * 0.4, y);
    ctx.lineTo(cx - dir * s * 0.4, y + s * 0.55);
    ctx.stroke();
  });
}

function drawTriangle(ctx, x, y, size, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.8, size * 0.6);
  ctx.lineTo(-size * 0.8, size * 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWideArc(ctx, x, y, r) {
  // A wide, gentle arc with an arrowhead — reads as "large turning radius"
  ctx.strokeStyle = ICON_INK;
  ctx.fillStyle = ICON_INK;
  ctx.lineWidth = Math.max(2, r * 0.16);
  ctx.lineCap = 'round';
  const rad = r * 0.55;
  const startAngle = Math.PI * 1.15;
  const endAngle = Math.PI * 1.85;
  ctx.beginPath();
  ctx.arc(x, y + rad * 0.3, rad, startAngle, endAngle);
  ctx.stroke();
  const ex = x + Math.cos(endAngle) * rad;
  const ey = y + rad * 0.3 + Math.sin(endAngle) * rad;
  drawTriangle(ctx, ex, ey, r * 0.16, endAngle);
}

function drawTightSpiral(ctx, x, y, r) {
  // A tight curling line — reads as "small/sharp turning radius", visually
  // distinct from the wide, shallow arc used for turn_big
  ctx.strokeStyle = ICON_INK;
  ctx.lineWidth = Math.max(2, r * 0.15);
  ctx.lineCap = 'round';
  ctx.beginPath();
  const turns = 1.6;
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * Math.PI * 2 * turns;
    const rad = r * 0.5 * (1 - t * 0.55);
    const px = x + Math.cos(angle) * rad;
    const py = y + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function drawDashedShape(ctx, x, y, r, shape) {
  // shape: 'diamond' (phase through trails) or 'square' (phase through walls) —
  // dashed outline reads as "you can pass through this"
  ctx.strokeStyle = ICON_INK;
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.setLineDash([r * 0.22, r * 0.18]);
  const s = r * 0.5;
  ctx.beginPath();
  if (shape === 'diamond') {
    ctx.moveTo(x, y - s);
    ctx.lineTo(x + s, y);
    ctx.lineTo(x, y + s);
    ctx.lineTo(x - s, y);
    ctx.closePath();
  } else {
    ctx.rect(x - s * 0.8, y - s * 0.8, s * 1.6, s * 1.6);
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawHorizontalLine(ctx, x, y, r, dashed) {
  // Solid = "locked straight" (straight_line). Dashed = "more frequent gaps"
  // (extra_gaps) — same orientation, different line style, so they read as
  // a clear pair rather than two unrelated icons.
  ctx.strokeStyle = ICON_INK;
  ctx.lineWidth = Math.max(2, r * (dashed ? 0.16 : 0.2));
  ctx.lineCap = 'round';
  if (dashed) ctx.setLineDash([r * 0.18, r * 0.16]);
  ctx.beginPath();
  ctx.moveTo(x - r * 0.5, y);
  ctx.lineTo(x + r * 0.5, y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawVerticalBar(ctx, x, y, r, thickness) {
  // Thin vs thick vertical bar — directly mirrors what the trail itself
  // will look like after picking this up (thin_trail / thick_trail)
  ctx.strokeStyle = ICON_INK;
  ctx.lineWidth = thickness;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.5);
  ctx.lineTo(x, y + r * 0.5);
  ctx.stroke();
}

function drawSwapArrows(ctx, x, y, r) {
  // Two opposing curved arrows — reads as "swap/invert"
  ctx.strokeStyle = ICON_INK;
  ctx.fillStyle = ICON_INK;
  ctx.lineWidth = Math.max(2, r * 0.15);
  ctx.lineCap = 'round';
  const rad = r * 0.42;

  const topStart = Math.PI * 0.2;
  const topEnd = Math.PI * 0.9;
  ctx.beginPath();
  ctx.arc(x, y - rad * 0.4, rad, topStart, topEnd);
  ctx.stroke();
  drawTriangle(
    ctx,
    x + rad * Math.cos(topStart),
    y - rad * 0.4 + rad * Math.sin(topStart),
    r * 0.15,
    topStart + Math.PI * 1.5
  );

  const botStart = Math.PI * 1.2;
  const botEnd = Math.PI * 1.9;
  ctx.beginPath();
  ctx.arc(x, y + rad * 0.4, rad, botStart, botEnd);
  ctx.stroke();
  drawTriangle(
    ctx,
    x + rad * Math.cos(botEnd),
    y + rad * 0.4 + rad * Math.sin(botEnd),
    r * 0.15,
    botEnd + Math.PI * 0.5
  );
}

function drawBurst(ctx, x, y, r) {
  // Radiating spokes from center — reads as "clear/wipe/reset"
  ctx.strokeStyle = ICON_INK;
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.lineCap = 'round';
  const spokes = 8;
  const inner = r * 0.18;
  const outer = r * 0.55;
  for (let i = 0; i < spokes; i++) {
    const angle = (i / spokes) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
    ctx.lineTo(x + Math.cos(angle) * outer, y + Math.sin(angle) * outer);
    ctx.stroke();
  }
}

const POWERUP_TYPES = [
  {
    id: 'speed_up',
    category: 'self',
    label: 'Speed Up',
    icon: '»',
    duration: 6,
    draw(ctx, x, y, r) { drawChevrons(ctx, x, y, r, 1); },
    apply(player) {
      player.speedMult *= 1.7;
      player.speedUpStack = (player.speedUpStack || 0) + 1;
    },
    revert(player) {
      if (player.speedUpStack > 0) {
        player.speedMult /= 1.7;
        player.speedUpStack--;
      }
    }
  },
  {
    id: 'speed_down',
    category: 'self',
    label: 'Slow',
    icon: '«',
    duration: 6,
    draw(ctx, x, y, r) { drawChevrons(ctx, x, y, r, -1); },
    apply(player) {
      player.speedMult *= 0.55;
      player.speedDownStack = (player.speedDownStack || 0) + 1;
    },
    revert(player) {
      if (player.speedDownStack > 0) {
        player.speedMult /= 0.55;
        player.speedDownStack--;
      }
    }
  },
  {
    id: 'speed_up',
    category: 'enemy',
    label: 'Fast Enemies',
    icon: '»',
    duration: 6,
    draw(ctx, x, y, r) { drawChevrons(ctx, x, y, r, 1); },
    apply(player) {
      player.speedMult *= 1.7;
      player.speedUpStack = (player.speedUpStack || 0) + 1;
    },
    revert(player) {
      if (player.speedUpStack > 0) {
        player.speedMult /= 1.7;
        player.speedUpStack--;
      }
    }
  },
  {
    id: 'speed_down',
    category: 'enemy',
    label: 'Slow Enemies',
    icon: '«',
    duration: 6,
    draw(ctx, x, y, r) { drawChevrons(ctx, x, y, r, -1); },
    apply(player) {
      player.speedMult *= 0.55;
      player.speedDownStack = (player.speedDownStack || 0) + 1;
    },
    revert(player) {
      if (player.speedDownStack > 0) {
        player.speedMult /= 0.55;
        player.speedDownStack--;
      }
    }
  },
  {
    id: 'turn_big',
    category: 'self',
    label: 'Wide Turns',
    icon: '◠',
    duration: 7,
    draw(ctx, x, y, r) { drawWideArc(ctx, x, y, r); },
    apply(player) { player.turnRateMult = 0.5; },
    revert(player) { player.turnRateMult = 1; }
  },
  {
    id: 'turn_big',
    category: 'enemy',
    label: 'Enemy Wide Turns',
    icon: '◠',
    duration: 7,
    draw(ctx, x, y, r) { drawWideArc(ctx, x, y, r); },
    apply(player) { player.turnRateMult = 0.5; },
    revert(player) { player.turnRateMult = 1; }
  },
  {
    id: 'turn_small',
    category: 'self',
    label: 'Sharp Turns',
    icon: '◡',
    duration: 7,
    draw(ctx, x, y, r) { drawTightSpiral(ctx, x, y, r); },
    apply(player) { player.turnRateMult = 1.9; },
    revert(player) { player.turnRateMult = 1; }
  },
  {
    id: 'turn_small',
    category: 'enemy',
    label: 'Enemy Sharp Turns',
    icon: '◡',
    duration: 7,
    draw(ctx, x, y, r) { drawTightSpiral(ctx, x, y, r); },
    apply(player) { player.turnRateMult = 1.9; },
    revert(player) { player.turnRateMult = 1; }
  },
  {
    id: 'ghost_lines',
    category: 'self',
    label: 'Phase Through Trails',
    icon: '◇',
    duration: 5,
    draw(ctx, x, y, r) { drawDashedShape(ctx, x, y, r, 'diamond'); },
    apply(player) { player.ghostTrails = true; },
    revert(player) { player.ghostTrails = false; }
  },
  {
    id: 'ghost_walls',
    category: 'global',
    label: 'Phase Through Walls',
    icon: '⬚',
    duration: 5,
    draw(ctx, x, y, r) { drawDashedShape(ctx, x, y, r, 'square'); },
    apply(player) { player.ghostWalls = true; },
    revert(player) { player.ghostWalls = false; }
  },
  {
    id: 'invert_controls',
    category: 'enemy',
    label: 'Enemy Invert Controls',
    icon: '⇄',
    duration: 5,
    draw(ctx, x, y, r) { drawSwapArrows(ctx, x, y, r); },
    apply(player) { player.inverted = true; },
    revert(player) { player.inverted = false; }
  },
  {
    id: 'thin_trail',
    category: 'self',
    label: 'Thin Trail',
    icon: '┆',
    duration: 8,
    draw(ctx, x, y, r) { drawVerticalBar(ctx, x, y, r, Math.max(1.5, r * 0.08)); },
    apply(player) {
      player.lineWidthMult *= 0.45;
      player.thinStack = (player.thinStack || 0) + 1;
    },
    revert(player) {
      // Only revert if there is a stack to remove (should always be true)
      if (player.thinStack > 0) {
        player.lineWidthMult /= 0.45;
        player.thinStack--;
      }
    }
  },
  {
    id: 'thin_trail',
    category: 'enemy',
    label: 'Enemy Thin Trail',
    icon: '┆',
    duration: 8,
    draw(ctx, x, y, r) { drawVerticalBar(ctx, x, y, r, Math.max(1.5, r * 0.08)); },
    apply(player) {
      player.lineWidthMult *= 0.45;
      player.thinStack = (player.thinStack || 0) + 1;
    },
    revert(player) {
      // Only revert if there is a stack to remove (should always be true)
      if (player.thinStack > 0) {
        player.lineWidthMult /= 0.45;
        player.thinStack--;
      }
    }
  },
  {
    id: 'thick_trail',
    category: 'enemy',
    label: 'Thicken Enemy Trail',
    icon: '┃',
    duration: 8,
    draw(ctx, x, y, r) { drawVerticalBar(ctx, x, y, r, Math.max(4, r * 0.4)); },
    apply(player) {
      player.lineWidthMult *= 2.2;
      player.thickStack = (player.thickStack || 0) + 1;
    },
    revert(player) {
      if (player.thickStack > 0) {
        player.lineWidthMult /= 2.2;
        player.thickStack--;
      }
    }
  },
  {
    id: 'clear_trails',
    category: 'global',
    label: 'Clear All Trails',
    icon: '☼',
    duration: 0, // instantaneous, not a timed effect
    draw(ctx, x, y, r) { drawBurst(ctx, x, y, r); },
    apply(player, game) { game.clearAllTrails(); },
    revert() {}
  },
  {
    id: 'extra_gaps',
    category: 'self',
    label: 'Frequent Gaps',
    icon: '∴',
    duration: 8,
    draw(ctx, x, y, r) { drawHorizontalLine(ctx, x, y, r, true); },
    apply(player) {
      player.gapFrequencyMult *= 4.2;
      player.gapFreqStack = (player.gapFreqStack || 0) + 1;
    },
    revert(player) {
      if (player.gapFreqStack > 0) {
        player.gapFrequencyMult /= 4.2;
        player.gapFreqStack--;
      }
    }
  },
  {
    id: 'extra_gaps',
    category: 'enemy',
    label: 'Enemy Frequent Gaps',
    icon: '∴',
    duration: 8,
    draw(ctx, x, y, r) { drawHorizontalLine(ctx, x, y, r, true); },
    apply(player) {
      player.gapFrequencyMult *= 4.2;
      player.gapFreqStack = (player.gapFreqStack || 0) + 1;
    },
    revert(player) {
      if (player.gapFreqStack > 0) {
        player.gapFrequencyMult /= 4.2;
        player.gapFreqStack--;
      }
    }
  },
];

function getPowerupById(id) {
  return POWERUP_TYPES.find(p => p.id === id);
}

function pickRandomPowerupType() {
  return POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
}

// Category -> color, used for both orb fill and pickup toast text so the
// two always stay in sync (single source of truth).
function powerupCategoryColor(category) {
  if (category === 'self') return '#57e389';
  if (category === 'enemy') return '#ff5d6c';
  return '#4fa8ff'; // global
}

// A spawned powerup instance sitting on the field, waiting to be collected
class PowerupOrb {
  constructor(x, y, type) {
    this.x = x;
    this.y = y;
    this.type = type;
    this.radius = CONFIG.POWERUP_RADIUS;
    this.collected = false;
    this.spawnTime = performance.now();
  }
}

// An active timed effect currently applied to a player
class ActiveEffect {
  constructor(type, player, expiresAt) {
    this.type = type;
    this.player = player;
    this.expiresAt = expiresAt; // performance.now() timestamp, or null if instantaneous
  }
}
