// Drawing the match for TINY TACTICS FC: striped grass with full markings,
// netted goals, a four-sided stadium whose crowd jumps when a goal goes
// in, floodlights in the corners, readable kits with shirt numbers,
// action labels over heads, a ball that rises with an offset shadow,
// and confetti kept clear of the HUD. Everything is canvas vector art
// drawn from the world state - no image files, so the game plays fully
// offline.

import {
  PITCH, GOAL_HALF, GOAL_DEPTH, POST_R, BOX_DEPTH, BOX_HALF, SIX_DEPTH, SIX_HALF,
  PENALTY_SPOT, CENTRE_CIRCLE_R, CORNER_ARC_R, PLAYER_R, BALL_R,
  TEAM_STYLE, KEEPER_STYLE, GRASS_LIGHT, GRASS_DARK,
} from './config.js';
import { makeRng } from './rng.js';
import { postPositions } from './ball.js';
import { playerName } from './teams.js';

// Drawn sizes are larger than the physics bodies so kits, the ball and
// action labels stay readable when a screenshot shrinks to thumbnail
// size. PLAYER_R and BALL_R in config.js still drive the simulation;
// these multipliers exist only in this file.
const PLAYER_DRAW_SCALE = 1.45;
const BALL_DRAW_SCALE = 1.4;
// The labels that carry the tactics story. They render biggest and stay
// up longest; MOVE and IDLE are background information.
const KEY_LABELS = new Set(['PASS', 'SHOOT', 'SPRINT', 'TACKLE', 'CLEAR', 'FOUL']);

// A view maps pitch coordinates to screen pixels. The full match view is
// 1:1; the tactics screen shrinks the same pitch into a mini diagram.
export function fullView() {
  return { ox: PITCH.left, oy: PITCH.top, scale: 1, mini: false };
}

export function miniView(x, y, width) {
  const scale = width / PITCH.width;
  return { ox: x, oy: y, scale, mini: true };
}

export function toScreen(view, x, y) {
  return {
    x: view.ox + (x - PITCH.left) * view.scale,
    y: view.oy + (y - PITCH.top) * view.scale,
  };
}

// Visual-only state: crowd faces, confetti pieces, and a clock for idle
// animation. Kept apart from the world so replays stay deterministic.
export function createVisualState() {
  const rng = makeRng(987654);
  const crowd = [];
  const shirts = ['#e8e8e8', '#f4c542', '#5aa2e8', '#e86a5a', '#7ac74f', '#b48ce8', '#f2f2f2', '#e88cc0'];
  // Two-tier stand: a denser upper tier of smaller fans behind a walkway,
  // and a front tier of larger fans closer to the pitch.
  const tiers = [
    { rows: [71, 80], count: 108, spacing: 11.6, x0: 20, size: 3.3, jump: 9 },
    { rows: [92, 100], count: 86, spacing: 14.6, x0: 24, size: 4.6, jump: 13 },
  ];
  for (const tier of tiers) {
    for (const rowY of tier.rows) {
      for (let i = 0; i < tier.count; i++) {
        crowd.push({
          x: tier.x0 + i * tier.spacing + rng.range(-1.6, 1.6),
          y: rowY + rng.range(-0.8, 0.8),
          size: tier.size,
          jumpAmp: tier.jump,
          colour: shirts[Math.floor(rng.next() * shirts.length)],
          phase: rng.range(0, Math.PI * 2),
        });
      }
    }
  }
  // Near-side stand: one row of heads over the advertising boards.
  const bottomCrowd = [];
  for (let i = 0; i < 96; i++) {
    bottomCrowd.push({
      x: 26 + i * 12.8 + rng.range(-1.4, 1.4),
      y: 597 + rng.range(-0.6, 0.6),
      size: 3.1,
      jumpAmp: 6,
      colour: shirts[Math.floor(rng.next() * shirts.length)],
      phase: rng.range(0, Math.PI * 2),
    });
  }
  // Short stands behind each goal, three columns of fans a side.
  const sideCrowd = [];
  for (const cols of [[18, 32, 46], [1234, 1248, 1262]]) {
    for (const colX of cols) {
      for (let y = 172; y <= 545; y += 17) {
        sideCrowd.push({
          x: colX + rng.range(-1.2, 1.2),
          y: y + rng.range(-1.2, 1.2),
          size: 3,
          jumpAmp: 6,
          colour: shirts[Math.floor(rng.next() * shirts.length)],
          phase: rng.range(0, Math.PI * 2),
        });
      }
    }
  }
  return { crowd, bottomCrowd, sideCrowd, confetti: [], time: 0, confettiSeeded: false };
}

export function spawnConfetti(visual, count) {
  const rng = makeRng(13579 + visual.confetti.length);
  const colours = ['#ffd23e', '#ff5a4e', '#6ea8ff', '#37d67a', '#ffffff', '#ff8cc6'];
  for (let i = 0; i < count; i++) {
    visual.confetti.push({
      x: rng.range(240, 1040),
      y: rng.range(-40, 180),
      vx: rng.range(-30, 30),
      vy: rng.range(42, 128),
      size: rng.range(4.5, 9.5),
      colour: colours[Math.floor(rng.next() * colours.length)],
      spin: rng.range(0, Math.PI * 2),
      spinSpeed: rng.range(-4, 4),
    });
  }
}

export function stepConfetti(visual, dt) {
  for (const c of visual.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 26 * dt;
    c.spin += c.spinSpeed * dt;
  }
  visual.confetti = visual.confetti.filter((c) => c.y < 740);
}

export function drawConfetti(ctx, visual) {
  // Confetti falls over the stadium only: clipped to the stands and
  // pitch so it never covers the scoreboard, ticker or buttons.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 62, 1280, 550);
  ctx.clip();
  for (const c of visual.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.spin);
    ctx.fillStyle = c.colour;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  ctx.restore();
}

// One supporter: a head and shoulders that bounce gently all match
// and leap high with arms raised on a goal. The leap is mostly in
// sync (a shared wave with a small per-fan phase) so a goal
// screenshot catches the whole stand near the top of its jump.
function drawFan(ctx, visual, fan, celebrating) {
  const jump = celebrating
    ? Math.abs(Math.sin(visual.time * 7 + fan.phase * 0.35)) * fan.jumpAmp
    : Math.sin(visual.time * 1.6 + fan.phase) * 0.8;
  const fy = fan.y - jump;
  const r = fan.size;
  // Raised arms at the top of a goal leap: two bright hands above the
  // head, joined to the shoulders by short strokes.
  if (celebrating && jump > fan.jumpAmp * 0.5) {
    ctx.strokeStyle = fan.colour;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(fan.x - r * 0.7, fy + r * 0.8);
    ctx.lineTo(fan.x - r * 1.25, fy - r * 1.5);
    ctx.moveTo(fan.x + r * 0.7, fy + r * 0.8);
    ctx.lineTo(fan.x + r * 1.25, fy - r * 1.5);
    ctx.stroke();
    ctx.fillStyle = '#ffe9c9';
    ctx.beginPath();
    ctx.arc(fan.x - r * 1.25, fy - r * 1.6, 1.7, 0, Math.PI * 2);
    ctx.arc(fan.x + r * 1.25, fy - r * 1.6, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = fan.colour;
  ctx.beginPath();
  ctx.arc(fan.x, fy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(fan.x - r * 0.95, fy + r * 0.72, r * 1.9, r * 1.05);
}

// The far stand (two tiers above the far touchline) and the short
// stands behind each goal. The near-side stand is drawn after the
// pitch by drawNearStand, since the pitch apron overlaps its strip.
export function drawCrowd(ctx, visual, celebrating) {
  // Upper tier, walkway divider, lower tier, top rail.
  ctx.fillStyle = '#16233c';
  ctx.fillRect(0, 62, 1280, 25);
  ctx.fillStyle = '#2c4470';
  ctx.fillRect(0, 86, 1280, 3);
  ctx.fillStyle = '#1d2b45';
  ctx.fillRect(0, 89, 1280, 27);
  ctx.fillStyle = '#3a5a8c';
  ctx.fillRect(0, 62, 1280, 4);
  for (const fan of visual.crowd) drawFan(ctx, visual, fan, celebrating);
  // Behind-goal stands: dark banks clear of the nets, with rails.
  for (const x of [6, 1226]) {
    ctx.fillStyle = '#16233c';
    ctx.fillRect(x, 150, 48, 412);
    ctx.fillStyle = '#3a5a8c';
    ctx.fillRect(x, 150, 48, 3);
    ctx.fillRect(x, 559, 48, 3);
  }
  for (const fan of visual.sideCrowd) drawFan(ctx, visual, fan, celebrating);
}

// Floodlights: a soft radial glow over each corner of the grass and a
// small lamp mast at the top corners, so the stadium feels lit for a
// night match.
export function drawFloodlights(ctx) {
  for (const [gx, gy] of [[80, 118], [1200, 118], [80, 592], [1200, 592]]) {
    const glow = ctx.createRadialGradient(gx, gy, 10, gx, gy, 215);
    glow.addColorStop(0, 'rgba(255,243,190,0.13)');
    glow.addColorStop(1, 'rgba(255,243,190,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(gx - 215, gy - 215, 430, 430);
  }
  for (const mx of [58, 1222]) {
    ctx.strokeStyle = '#9fb4c8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mx, 114);
    ctx.lineTo(mx, 74);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,246,207,0.3)';
    ctx.beginPath();
    ctx.arc(mx, 70, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6cf';
    for (const [lx, ly] of [[-7, -3], [0, -5], [7, -3], [0, 2]]) {
      ctx.beginPath();
      ctx.arc(mx + lx, 70 + ly, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Mowing stripes, then every marking a real pitch carries.
export function drawPitch(ctx, view) {
  const s = view.scale;
  const tl = toScreen(view, PITCH.left, PITCH.top);
  const w = PITCH.width * s;
  const h = PITCH.height * s;
  // Surround apron so goals and run-off read against darker grass.
  ctx.fillStyle = '#2c6e35';
  ctx.fillRect(tl.x - 44 * s, tl.y - 14 * s, w + 88 * s, h + 28 * s);
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? GRASS_LIGHT : GRASS_DARK;
    ctx.fillRect(tl.x + (w / stripes) * i, tl.y, w / stripes + 1, h);
  }
  // Markings are drawn twice: a slightly wider dark-green edge first, then
  // a full-white 3.5px line on top. The white core stays pure white, and
  // the dark edge keeps the boxes readable when a screenshot shrinks to
  // contact-sheet size, where a lone thin white line blends into the grass.
  const line = (x1, y1, x2, y2) => {
    const a = toScreen(view, x1, y1);
    const b = toScreen(view, x2, y2);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };
  const markings = () => {
    ctx.strokeRect(tl.x, tl.y, w, h);
    // Halfway line and centre circle.
    line(PITCH.cx, PITCH.top, PITCH.cx, PITCH.bottom);
    const centre = toScreen(view, PITCH.cx, PITCH.cy);
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, CENTRE_CIRCLE_R * s, 0, Math.PI * 2);
    ctx.stroke();
    // Penalty boxes, six-yard boxes and penalty arcs at both ends.
    // Boxes extend INWARD from each goal line (gx - side * depth): the
    // left box reaches right into the pitch, the right box reaches left.
    for (const side of [-1, 1]) {
      const gx = side < 0 ? PITCH.left : PITCH.right;
      const bx = gx - side * BOX_DEPTH;
      const sx = gx - side * SIX_DEPTH;
      line(bx, PITCH.cy - BOX_HALF, bx, PITCH.cy + BOX_HALF);
      line(gx, PITCH.cy - BOX_HALF, bx, PITCH.cy - BOX_HALF);
      line(gx, PITCH.cy + BOX_HALF, bx, PITCH.cy + BOX_HALF);
      line(sx, PITCH.cy - SIX_HALF, sx, PITCH.cy + SIX_HALF);
      line(gx, PITCH.cy - SIX_HALF, sx, PITCH.cy - SIX_HALF);
      line(gx, PITCH.cy + SIX_HALF, sx, PITCH.cy + SIX_HALF);
      // Penalty arc.
      const arcC = toScreen(view, gx - side * PENALTY_SPOT, PITCH.cy);
      ctx.beginPath();
      if (side < 0) ctx.arc(arcC.x, arcC.y, 62 * s, -0.94, 0.94);
      else ctx.arc(arcC.x, arcC.y, 62 * s, Math.PI - 0.94, Math.PI + 0.94);
      ctx.stroke();
    }
    // Corner arcs.
    const corners = [
      [PITCH.left, PITCH.top, 0],
      [PITCH.right, PITCH.top, Math.PI / 2],
      [PITCH.right, PITCH.bottom, Math.PI],
      [PITCH.left, PITCH.bottom, -Math.PI / 2],
    ];
    for (const [cx, cy, start] of corners) {
      const p = toScreen(view, cx, cy);
      ctx.beginPath();
      ctx.arc(p.x, p.y, CORNER_ARC_R * s, start, start + Math.PI / 2);
      ctx.stroke();
    }
  };
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = 'rgba(12,52,22,0.35)';
  ctx.lineWidth = Math.max(4.6, 5.2 * s);
  markings();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(3, 3.5 * s);
  markings();
  const spot = (x, y, r) => {
    const p = toScreen(view, x, y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2.4, r * s), 0, Math.PI * 2);
    ctx.fill();
  };
  spot(PITCH.cx, PITCH.cy, 5);
  for (const side of [-1, 1]) {
    const gx = side < 0 ? PITCH.left : PITCH.right;
    spot(gx - side * PENALTY_SPOT, PITCH.cy, 4.6);
  }
}

// Goals with posts, crossbar and a net mesh behind each line.
export function drawGoals(ctx, view) {
  const s = view.scale;
  for (const side of [-1, 1]) {
    const gx = side < 0 ? PITCH.left : PITCH.right;
    const backX = gx + side * GOAL_DEPTH;
    const top = toScreen(view, Math.min(gx, backX), PITCH.cy - GOAL_HALF);
    const w = GOAL_DEPTH * s;
    const h = GOAL_HALF * 2 * s;
    ctx.fillStyle = 'rgba(240,248,255,0.20)';
    ctx.fillRect(top.x, top.y, w, h);
    ctx.strokeStyle = 'rgba(240,248,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(top.x + (w / 5) * i, top.y);
      ctx.lineTo(top.x + (w / 5) * i, top.y + h);
      ctx.stroke();
    }
    for (let i = 1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(top.x, top.y + (h / 6) * i);
      ctx.lineTo(top.x + w, top.y + (h / 6) * i);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, 3.4 * s);
    ctx.strokeRect(top.x, top.y, w, h);
  }
  for (const post of postPositions()) {
    const p = toScreen(view, post.x, post.y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, POST_R * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9fb4c8';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

function drawPlayerBody(ctx, view, p, world) {
  const s = view.scale;
  const pos = toScreen(view, p.x, p.y);
  const r = PLAYER_R * PLAYER_DRAW_SCALE * s;
  const style = p.isKeeper ? KEEPER_STYLE[p.team] : TEAM_STYLE[p.team];
  // Ground shadow: a soft wide pool with a darker core under the boots.
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.beginPath();
  ctx.ellipse(pos.x + 2 * s, pos.y + r * 0.76, r * 1.18, r * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.beginPath();
  ctx.ellipse(pos.x + 2 * s, pos.y + r * 0.74, r * 0.94, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Active-player ring for the human's controlled man.
  if (world.human && p.id === world.activeId && world.phase !== 'result') {
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r + 5 * s, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Shirt disc. The kit pattern is clipped inside the disc: RED wears a
  // white chest band, BLUE a gold diagonal sash, keepers a dark band -
  // three patterns that stay distinct when the image shrinks.
  ctx.fillStyle = style.shirt;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
  ctx.clip();
  if (p.isKeeper) {
    ctx.fillStyle = style.shirtDark;
    ctx.fillRect(pos.x - r, pos.y - r * 0.23, r * 2, r * 0.46);
  } else if (p.team === 'red') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(pos.x - r, pos.y - r * 0.23, r * 2, r * 0.46);
    ctx.fillStyle = style.shirtDark;
    ctx.fillRect(pos.x - r, pos.y + r * 0.23, r * 2, r * 0.09);
  } else {
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = r * 0.44;
    ctx.beginPath();
    ctx.moveTo(pos.x - r * 0.85, pos.y - r * 0.85);
    ctx.lineTo(pos.x + r * 0.85, pos.y + r * 0.85);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = r * 0.1;
    ctx.beginPath();
    ctx.moveTo(pos.x - r * 0.85, pos.y - r * 0.55);
    ctx.lineTo(pos.x + r * 0.55, pos.y + r * 0.85);
    ctx.stroke();
  }
  // Shorts band along the bottom of the disc.
  ctx.fillStyle = style.shorts;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y + r * 0.58, r * 0.66, 0.12 * Math.PI, 0.88 * Math.PI);
  ctx.fill();
  ctx.restore();
  // Thin white outline so the disc lifts off the grass, with the darker
  // shirt shade just inside it.
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6 * s;
  ctx.stroke();
  ctx.strokeStyle = style.shirtDark;
  ctx.lineWidth = 1.1 * s;
  ctx.stroke();
  // Head toward the facing direction.
  const hx = pos.x + Math.cos(p.facing) * r * 0.4;
  const hy = pos.y + Math.sin(p.facing) * r * 0.4;
  ctx.fillStyle = TEAM_STYLE[p.team].skin;
  ctx.beginPath();
  ctx.arc(hx, hy, r * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Shirt number, big and outlined so it reads in a thumbnail.
  ctx.font = `900 ${Math.round(19 * s)}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(10,16,28,0.78)';
  ctx.lineWidth = 3.6 * s;
  ctx.strokeText(String(p.number), pos.x, pos.y + r * 0.04);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(p.number), pos.x, pos.y + r * 0.04);
  // Yellow card shown by the referee: a small card held over the
  // player's shoulder for a couple of seconds after a hard foul.
  if (p.cardTimer > 0) {
    const cw = 10 * s;
    const ch = 14 * s;
    const cx0 = pos.x + r * 0.62;
    const cy0 = pos.y - r * 1.32;
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(cx0, cy0, cw, ch);
    ctx.strokeStyle = '#8a6d1f';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(cx0, cy0, cw, ch);
  }
  // Stamina bar under the active player.
  if (world.human && p.id === world.activeId && world.phase !== 'result') {
    const bw = 38 * s;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(pos.x - bw / 2, pos.y + r + 5 * s, bw, 4.6 * s);
    ctx.fillStyle = p.stamina > 45 ? '#37d67a' : p.stamina > 22 ? '#ffd23e' : '#ff5a4e';
    ctx.fillRect(pos.x - bw / 2, pos.y + r + 5 * s, (bw * p.stamina) / 100, 4.6 * s);
  }
}

// The action label over a player's head: PASS, SHOOT, SPRINT and friends,
// in a pill that stays readable when the screenshot shrinks. Key actions
// (PASS/SHOOT/SPRINT/TACKLE/CLEAR) get the full 22px treatment and a
// thick pill; MOVE and IDLE render smaller and dimmer, and a MOVE label
// is skipped entirely when a key label is showing nearby, so the pitch
// never fills with background labels around the decisive action.
export function drawActionLabel(ctx, view, p, suppressMove) {
  if (!p.actionLabel || p.labelTimer <= 0) return;
  if (p.actionLabel === 'IDLE' && p.labelTimer < 0.2) return;
  const text = p.actionLabel;
  const key = KEY_LABELS.has(text);
  if (text === 'MOVE' && suppressMove) return;
  const s = view.scale;
  const pos = toScreen(view, p.x, p.y);
  const fontSize = key ? Math.max(14, Math.round(22 * s)) : Math.max(10, Math.round(15 * s));
  ctx.font = `900 ${fontSize}px Arial, sans-serif`;
  const w = ctx.measureText(text).width + (key ? 20 : 12) * s;
  const h = fontSize + (key ? 11 : 7) * s;
  const x = pos.x - w / 2;
  const y = pos.y - PLAYER_R * PLAYER_DRAW_SCALE * s - h - 7 * s;
  ctx.fillStyle = key ? 'rgba(10,16,28,0.93)' : 'rgba(10,16,28,0.6)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6 * s);
  ctx.fill();
  ctx.strokeStyle = text === 'SHOOT' ? '#ffd23e' : TEAM_STYLE[p.team].label;
  ctx.lineWidth = key ? 2.8 : 1.4;
  ctx.stroke();
  ctx.fillStyle = key ? '#ffffff' : '#cfe3ff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, pos.x, y + h / 2 + 1);
}

export function drawPlayers(ctx, view, world) {
  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayerBody(ctx, view, p, world);
  // Screen positions of the key labels on show, so MOVE labels near one
  // can be dropped instead of competing with it.
  const keySpots = sorted
    .filter((p) => p.actionLabel && p.labelTimer > 0 && KEY_LABELS.has(p.actionLabel))
    .map((p) => toScreen(view, p.x, p.y));
  for (const p of sorted) {
    let suppressMove = false;
    if (p.actionLabel === 'MOVE') {
      const pos = toScreen(view, p.x, p.y);
      suppressMove = keySpots.some((k) => Math.hypot(k.x - pos.x, k.y - pos.y) < 135 * view.scale);
    }
    drawActionLabel(ctx, view, p, suppressMove);
  }
}

// The ball: a bright speed trail drawn as a streak through the recent
// positions, a shadow that grows and slides away as the ball rises on a
// lob, and a white ball with dark panels that grows with its height.
export function drawBall(ctx, view, world) {
  const s = view.scale;
  const ball = world.ball;
  const baseR = BALL_R * BALL_DRAW_SCALE * s;
  const trailPts = ball.trail.map((t) => toScreen(view, t.x, t.y));
  // Streak: a thick round-capped line through the trail, fading in.
  if (trailPts.length > 1) {
    for (let i = 1; i < trailPts.length; i++) {
      const f = i / trailPts.length;
      ctx.strokeStyle = `rgba(255,255,255,${(0.1 + f * 0.32).toFixed(3)})`;
      ctx.lineWidth = baseR * (0.5 + f * 0.55);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(trailPts[i - 1].x, trailPts[i - 1].y);
      ctx.lineTo(trailPts[i].x, trailPts[i].y);
      ctx.stroke();
    }
  }
  for (let i = 0; i < trailPts.length; i++) {
    const f = (i + 1) / Math.max(1, trailPts.length);
    ctx.fillStyle = `rgba(255,255,255,${(0.08 + f * 0.42).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(trailPts[i].x, trailPts[i].y, baseR * (0.42 + f * 0.58), 0, Math.PI * 2);
    ctx.fill();
  }
  const pos = toScreen(view, ball.x, ball.y);
  const lift = ball.z * s;
  // Lob shadow: bigger, darker and further offset the higher the ball
  // flies, with a soft ring once the ball is clearly airborne.
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(pos.x + lift * 0.42, pos.y + lift * 0.6 + 3 * s, baseR * (1.05 + ball.z / 65), baseR * 0.55 * (1 + ball.z / 140), 0, 0, Math.PI * 2);
  ctx.fill();
  if (ball.z > 10) {
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pos.x + lift * 0.42, pos.y + lift * 0.6 + 3 * s, baseR * (1.3 + ball.z / 55), baseR * 0.68 * (1 + ball.z / 120), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const r = baseR * (1 + ball.z / 90);
  const by = pos.y - lift * 0.62;
  // A thin white halo and a firmer outline keep the ball readable in
  // the middle of a tackle duel.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(pos.x, by, r + 3.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(pos.x, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#16222e';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#22303f';
  const spin = world.frame * 0.06;
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(pos.x + Math.cos(a) * r * 0.56, by + Math.sin(a) * r * 0.56, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(pos.x, by, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
}

// A big centre banner: GOAL! with the scorer's name, GOLDEN GOAL,
// fouls, penalties, throw-ins and corners. The goal banner sits high
// over the centre circle so the net, the ball and the scorer stay in
// view underneath it.
export function drawBanner(ctx, world) {
  if (!world.banner || world.bannerTimer <= 0) return;
  const isGoal = world.banner === 'GOAL!';
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (isGoal) {
    ctx.fillStyle = 'rgba(8,14,26,0.62)';
    ctx.beginPath();
    ctx.roundRect(435, 120, 410, 124, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.font = '900 62px Arial, sans-serif';
    ctx.fillText('GOAL!', 640, 160);
    const scorer = world.players.find((p) => p.id === world.lastScorer);
    const lastGoal = world.goalLog[world.goalLog.length - 1];
    if (scorer) {
      const minuteText = lastGoal ? (lastGoal.minute > 90 ? '90+' : `${lastGoal.minute}'`) : '';
      const penText = lastGoal && lastGoal.penalty ? ' (pen)' : '';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 23px Arial, sans-serif';
      ctx.fillText(`${playerName(scorer)} · ${minuteText}${penText}`, 640, 199);
    }
    ctx.fillStyle = '#cfe3ff';
    ctx.font = '900 21px Arial, sans-serif';
    ctx.fillText(`KALA ${world.score.red} - ${world.score.blue} NUSA`, 640, 226);
  } else {
    const isPenalty = world.banner === 'PENALTY!';
    const isFoul = world.banner === 'FOUL';
    ctx.font = isPenalty ? '900 31px Arial, sans-serif' : '900 27px Arial, sans-serif';
    const w = ctx.measureText(world.banner).width + 44;
    ctx.fillStyle = 'rgba(8,14,26,0.78)';
    ctx.beginPath();
    ctx.roundRect(640 - w / 2, 126, w, 46, 10);
    ctx.fill();
    ctx.strokeStyle = isPenalty ? '#ffd23e' : isFoul ? '#ff9f43' : '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = isPenalty ? '#ffd23e' : '#ffffff';
    ctx.fillText(world.banner, 640, 150);
  }
  ctx.restore();
}

// The near-side stand: a row of supporters over thin advertising
// boards under the near touchline, completing the four-sided stadium.
export function drawNearStand(ctx, visual, celebrating) {
  ctx.fillStyle = '#1d2b45';
  ctx.fillRect(0, 592, 1280, 20);
  ctx.fillStyle = '#3a5a8c';
  ctx.fillRect(0, 592, 1280, 2);
  for (const fan of visual.bottomCrowd) drawFan(ctx, visual, fan, celebrating);
  const boards = [
    [70, 'KALA UNITED'],
    [500, 'TINY TACTICS FC'],
    [930, 'NUSA CITY'],
  ];
  ctx.font = '900 9px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [bx, label] of boards) {
    ctx.fillStyle = '#12233d';
    ctx.fillRect(bx, 602, 280, 10);
    ctx.fillStyle = '#cfe3ff';
    ctx.fillText(label, bx + 140, 607.5);
  }
}
