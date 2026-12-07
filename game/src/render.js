// Drawing the match for TINY TACTICS FC: striped grass with full markings,
// netted goals, a crowd that jumps when a goal goes in, readable kits with
// shirt numbers, action labels over heads, a ball that rises with an offset
// shadow, and confetti. Everything is canvas vector art drawn from the
// world state - no image files, so the game plays fully offline.

import {
  PITCH, GOAL_HALF, GOAL_DEPTH, POST_R, BOX_DEPTH, BOX_HALF, SIX_DEPTH, SIX_HALF,
  PENALTY_SPOT, CENTRE_CIRCLE_R, CORNER_ARC_R, PLAYER_R, BALL_R,
  TEAM_STYLE, KEEPER_STYLE, GRASS_LIGHT, GRASS_DARK,
} from './config.js';
import { makeRng } from './rng.js';
import { postPositions } from './ball.js';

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
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 86; i++) {
      crowd.push({
        x: 26 + i * 14.4 + rng.range(-2, 2),
        y: 74 + row * 13,
        colour: shirts[Math.floor(rng.next() * shirts.length)],
        phase: rng.range(0, Math.PI * 2),
      });
    }
  }
  return { crowd, confetti: [], time: 0, confettiSeeded: false };
}

export function spawnConfetti(visual, count) {
  const rng = makeRng(13579 + visual.confetti.length);
  const colours = ['#ffd23e', '#ff5a4e', '#6ea8ff', '#37d67a', '#ffffff', '#ff8cc6'];
  for (let i = 0; i < count; i++) {
    visual.confetti.push({
      x: rng.range(240, 1040),
      y: rng.range(-40, 180),
      vx: rng.range(-26, 26),
      vy: rng.range(46, 120),
      size: rng.range(4, 8),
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
  for (const c of visual.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.spin);
    ctx.fillStyle = c.colour;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
}

// The stands: rows of supporters above the far touchline. They bounce
// gently all match and leap when a goal celebration is running.
export function drawCrowd(ctx, visual, celebrating) {
  ctx.fillStyle = '#1d2b45';
  ctx.fillRect(0, 62, 1280, 52);
  ctx.fillStyle = '#26385c';
  ctx.fillRect(0, 62, 1280, 6);
  for (const fan of visual.crowd) {
    const jump = celebrating
      ? Math.abs(Math.sin(visual.time * 9 + fan.phase)) * 7
      : Math.sin(visual.time * 1.6 + fan.phase) * 0.8;
    ctx.fillStyle = fan.colour;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y - jump, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(fan.x - 4.4, fan.y - jump + 3.4, 8.8, 5);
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
  const r = PLAYER_R * s;
  const style = p.isKeeper ? KEEPER_STYLE[p.team] : TEAM_STYLE[p.team];
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(pos.x + 2 * s, pos.y + r * 0.72, r * 0.92, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Active-player ring for the human's controlled man.
  if (world.human && p.id === world.activeId && world.phase !== 'result') {
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r + 4.5 * s, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Shirt disc with a darker rim, shorts band, and a head toward facing.
  ctx.fillStyle = style.shirt;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = style.shirtDark;
  ctx.lineWidth = 2.4 * s;
  ctx.stroke();
  ctx.fillStyle = style.shorts;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y + r * 0.52, r * 0.62, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.fill();
  const hx = pos.x + Math.cos(p.facing) * r * 0.34;
  const hy = pos.y + Math.sin(p.facing) * r * 0.34;
  ctx.fillStyle = TEAM_STYLE[p.team].skin;
  ctx.beginPath();
  ctx.arc(hx, hy, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Shirt number, big enough to read in a thumbnail.
  ctx.fillStyle = p.team === 'red' && !p.isKeeper ? '#ffffff' : '#ffffff';
  ctx.font = `900 ${Math.round(15 * s)}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), pos.x, pos.y + r * 0.08);
  // Stamina bar under the active player.
  if (world.human && p.id === world.activeId && world.phase !== 'result') {
    const bw = 30 * s;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(pos.x - bw / 2, pos.y + r + 4 * s, bw, 4.4 * s);
    ctx.fillStyle = p.stamina > 45 ? '#37d67a' : p.stamina > 22 ? '#ffd23e' : '#ff5a4e';
    ctx.fillRect(pos.x - bw / 2, pos.y + r + 4 * s, (bw * p.stamina) / 100, 4.4 * s);
  }
}

// The action label over a player's head: PASS, SHOOT, SPRINT and friends,
// in a pill that stays readable when the screenshot shrinks.
export function drawActionLabel(ctx, view, p) {
  if (!p.actionLabel || p.labelTimer <= 0) return;
  if (p.actionLabel === 'IDLE' && p.labelTimer < 0.2) return;
  const s = view.scale;
  const pos = toScreen(view, p.x, p.y);
  const fontSize = Math.max(12, Math.round(16.5 * s));
  ctx.font = `900 ${fontSize}px Arial, sans-serif`;
  const text = p.actionLabel;
  const w = ctx.measureText(text).width + 12 * s;
  const h = fontSize + 7 * s;
  const x = pos.x - w / 2;
  const y = pos.y - PLAYER_R * s - h - 7 * s;
  ctx.fillStyle = 'rgba(10,16,28,0.82)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5 * s);
  ctx.fill();
  ctx.strokeStyle = TEAM_STYLE[p.team].label;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, pos.x, y + h / 2 + 1);
}

export function drawPlayers(ctx, view, world) {
  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayerBody(ctx, view, p, world);
  for (const p of sorted) drawActionLabel(ctx, view, p);
}

// The ball: a speed trail, a shadow that slides away as the ball rises,
// and a white ball with dark panels that grows with its height.
export function drawBall(ctx, view, world) {
  const s = view.scale;
  const ball = world.ball;
  for (let i = 0; i < ball.trail.length; i++) {
    const t = ball.trail[i];
    const p = toScreen(view, t.x, t.y);
    const a = (i / ball.trail.length) * 0.3;
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, BALL_R * s * (0.5 + (i / ball.trail.length) * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  const pos = toScreen(view, ball.x, ball.y);
  const lift = ball.z * s;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(pos.x + lift * 0.34, pos.y + lift * 0.5 + 3 * s, BALL_R * s * (1 + ball.z / 160), BALL_R * s * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = BALL_R * s * 1.18 * (1 + ball.z / 95);
  const by = pos.y - lift * 0.55;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(pos.x, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#33404f';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#22303f';
  const spin = world.frame * 0.06;
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(pos.x + Math.cos(a) * r * 0.55, by + Math.sin(a) * r * 0.55, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(pos.x, by, r * 0.26, 0, Math.PI * 2);
  ctx.fill();
}

// A big centre banner: GOAL!, GOLDEN GOAL, throw-ins and corners.
export function drawBanner(ctx, world) {
  if (!world.banner || world.bannerTimer <= 0) return;
  const isGoal = world.banner === 'GOAL!';
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (isGoal) {
    ctx.fillStyle = 'rgba(8,14,26,0.55)';
    ctx.beginPath();
    ctx.roundRect(390, 238, 500, 118, 16);
    ctx.fill();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.font = '900 84px Arial, sans-serif';
    ctx.fillText('GOAL!', 640, 288);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 24px Arial, sans-serif';
    ctx.fillText(`RED ${world.score.red} - ${world.score.blue} BLUE`, 640, 332);
  } else {
    ctx.font = '900 27px Arial, sans-serif';
    const w = ctx.measureText(world.banner).width + 44;
    ctx.fillStyle = 'rgba(8,14,26,0.78)';
    ctx.beginPath();
    ctx.roundRect(640 - w / 2, 126, w, 44, 10);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(world.banner, 640, 149);
  }
  ctx.restore();
}

// Advertising boards under the near touchline, with the game's own name.
export function drawBoards(ctx) {
  ctx.fillStyle = '#12233d';
  ctx.fillRect(60, 598, 1160, 15);
  ctx.fillStyle = '#cfe3ff';
  ctx.font = '700 11px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TINY TACTICS FC  •  30-SECOND TACTICAL SOCCER  •  PASS - PRESS - SHOOT  •  TINY TACTICS FC', 640, 606);
}
