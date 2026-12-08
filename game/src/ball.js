// Ball physics for TINY TACTICS FC: rolling friction, shots that rise off
// the grass and fall again, rebounds off the goalposts, and the moment the
// ball crosses a line. Pure maths over the world state - no DOM, so the
// Node playtest can run the exact same code the browser does.

import { PITCH, GOAL_HALF, GOAL_DEPTH, POST_R, BALL_R, BALL_FRICTION, BALL_GRAVITY } from './config.js';

export function makeBall() {
  return {
    x: PITCH.cx,
    y: PITCH.cy,
    z: 0, // height above the grass; drawn bigger with an offset shadow
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null, // player id dribbling the ball, or null while it travels
    passTo: null, // player id a pass is travelling toward
    lastTouch: null, // team that touched it last, decides corners and goal kicks
    shotBy: null, // player id whose shot is in flight, for GOAL tickers
    shotCounted: false, // this shot already counted as on target (or blocked)
    penalty: false, // the shot in flight is a penalty kick (marks "(pen)")
    penaltyFlight: null, // 'goal' | 'save' | 'miss' while a penalty travels
    trail: [], // recent positions, drawn as a faint speed trail
  };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

// Strike the ball toward a pitch point. lift is the upward speed that makes
// a shot rise; a driven pass stays almost flat.
export function kickBall(ball, tx, ty, speed, lift) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = lift;
  ball.z = Math.max(ball.z, 2);
  ball.owner = null;
}

// The four post centres: solid circles the ball rebounds from.
export function postPositions() {
  return [
    { x: PITCH.left, y: PITCH.cy - GOAL_HALF },
    { x: PITCH.left, y: PITCH.cy + GOAL_HALF },
    { x: PITCH.right, y: PITCH.cy - GOAL_HALF },
    { x: PITCH.right, y: PITCH.cy + GOAL_HALF },
  ];
}

// Advance the loose ball one physics step. Returns an event string when the
// ball crosses a line ('goal-red', 'goal-blue', 'out-side', 'out-end') or
// null while play continues. During a goal celebration the ball is allowed
// to settle inside the net instead of reporting the crossing again.
export function stepBall(ball, dt, inNet) {
  ball.trail.push({ x: ball.x, y: ball.y });
  if (ball.trail.length > 10) ball.trail.shift();

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL_GRAVITY * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
      ball.vx *= 0.82; // the bounce scrubs a little pace off
      ball.vy *= 0.82;
    }
  }
  const keep = Math.pow(BALL_FRICTION, dt);
  ball.vx *= keep;
  ball.vy *= keep;
  if (ballSpeed(ball) < 4 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }

  // Post rebounds: push the ball out of the post circle and reflect it.
  for (const post of postPositions()) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const d = Math.hypot(dx, dy);
    const min = POST_R + BALL_R;
    if (d > 0 && d < min) {
      const nx = dx / d;
      const ny = dy / d;
      ball.x = post.x + nx * min;
      ball.y = post.y + ny * min;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx = (ball.vx - 2 * dot * nx) * 0.72;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.72;
      }
    }
  }

  if (inNet) {
    // Settle inside whichever net the ball entered.
    ball.x = Math.min(PITCH.right + GOAL_DEPTH - 8, Math.max(PITCH.left - GOAL_DEPTH + 8, ball.x));
    ball.y = Math.min(PITCH.cy + GOAL_HALF - 6, Math.max(PITCH.cy - GOAL_HALF + 6, ball.y));
    ball.vx *= 0.9;
    ball.vy *= 0.9;
    return null;
  }

  const betweenPosts = Math.abs(ball.y - PITCH.cy) < GOAL_HALF - 2;
  if (ball.x <= PITCH.left) return betweenPosts ? 'goal-blue' : 'out-end';
  if (ball.x >= PITCH.right) return betweenPosts ? 'goal-red' : 'out-end';
  if (ball.y <= PITCH.top || ball.y >= PITCH.bottom) return 'out-side';
  return null;
}

// Where the ball will be shortly, so a receiver or keeper can run to meet
// it instead of chasing where it was.
export function predictBall(ball, seconds) {
  return {
    x: ball.x + ball.vx * seconds,
    y: ball.y + ball.vy * seconds,
  };
}
