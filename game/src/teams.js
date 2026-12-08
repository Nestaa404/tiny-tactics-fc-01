// Team sheets and formation geometry for TINY TACTICS FC.
// A squad is a goalkeeper plus the mode's outfield players. Home positions
// are stored as fractions of the pitch (fx along the length, fy across it)
// for the red team attacking right; blue mirrors fx. The coach's formation
// choice and width slider reshape those homes, and the whole block slides
// toward the ball so teams stay compact instead of standing on a diagram.

import { PITCH, MODES } from './config.js';

// Shirt numbers, player names and home fractions per mode, goalkeeper
// first. Names are display-only identity: the same shirt number carries
// the same name in every mode, so Raka #9 leads the Kala line in a 1v1
// duel and in a full 7v7 alike.
const SQUADS = {
  '1v1': [
    { number: 1, role: 'GK', fx: 0.035, fy: 0.5 },
    { number: 9, role: 'FW', fx: 0.44, fy: 0.5 },
  ],
  '3v3': [
    { number: 1, role: 'GK', fx: 0.035, fy: 0.5 },
    { number: 8, role: 'MF', fx: 0.34, fy: 0.34 },
    { number: 9, role: 'FW', fx: 0.57, fy: 0.62 },
  ],
  '5v5': [
    { number: 1, role: 'GK', fx: 0.035, fy: 0.5 },
    { number: 4, role: 'DF', fx: 0.21, fy: 0.5 },
    { number: 8, role: 'MF', fx: 0.41, fy: 0.27 },
    { number: 10, role: 'MF', fx: 0.41, fy: 0.73 },
    { number: 9, role: 'FW', fx: 0.61, fy: 0.5 },
  ],
  // 7v7: keeper, two defenders, two midfielders, two forwards.
  '7v7': [
    { number: 1, role: 'GK', fx: 0.035, fy: 0.5 },
    { number: 4, role: 'DF', fx: 0.2, fy: 0.32 },
    { number: 5, role: 'DF', fx: 0.2, fy: 0.68 },
    { number: 8, role: 'MF', fx: 0.42, fy: 0.3 },
    { number: 10, role: 'MF', fx: 0.42, fy: 0.7 },
    { number: 9, role: 'FW', fx: 0.62, fy: 0.38 },
    { number: 11, role: 'FW', fx: 0.62, fy: 0.62 },
  ],
};

// Squad lists by shirt number: Kala United (red) and Nusa City (blue).
const PLAYER_NAMES = {
  red: { 1: 'Gilang', 4: 'Arif', 5: 'Eko', 8: 'Dimas', 10: 'Bimo', 9: 'Raka', 11: 'Fajar' },
  blue: { 1: 'Rian', 4: 'Dedi', 5: 'Agus', 8: 'Yuda', 10: 'Irfan', 9: 'Bayu', 11: 'Hadi' },
};

// How a player is named on the ticker, banners and the result sheet.
export function playerName(player) {
  return `${player.name} #${player.number}`;
}

// How far each formation style pushes the outfield block up the pitch.
const FORMATION_SHIFT = { Balanced: 0, Attacking: 0.09, Defensive: -0.09 };

export function squadFor(mode) {
  return SQUADS[mode] || SQUADS['5v5'];
}

export function outfieldCount(mode) {
  return (MODES[mode] || MODES['5v5']).outfield;
}

// Build the player objects for one team. Red keeps fx as written; blue is
// mirrored so its keeper stands in front of the right-hand goal.
export function buildTeam(team, mode) {
  return squadFor(mode).map((slot, i) => ({
    id: `${team}-${slot.number}`,
    team,
    number: slot.number,
    name: PLAYER_NAMES[team][slot.number] || `#${slot.number}`,
    role: slot.role,
    isKeeper: slot.role === 'GK',
    slot: i,
    fx: team === 'red' ? slot.fx : 1 - slot.fx,
    fy: slot.fy,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: team === 'red' ? 0 : Math.PI,
    stamina: 100,
    cards: 0, // yellow cards collected this match (never sent off)
    cardTimer: 0, // seconds the yellow-card icon stays over his head
    action: 'Idle',
    actionLabel: '',
    labelTimer: 0,
    target: { x: 0, y: 0 },
    cooldown: 0, // ticks spent recovering after a missed tackle
    passTargetId: null,
    homeX: 0,
    homeY: 0,
  }));
}

// The pitch point a player drifts back to: formation home, pushed by the
// formation style, stretched by the width slider, and slid toward the ball
// so the block defends and attacks as one unit.
export function homePosition(player, formation, tactics, ball) {
  const dir = player.team === 'red' ? 1 : -1;
  let fx = player.fx;
  if (!player.isKeeper) fx += FORMATION_SHIFT[formation] * dir;
  fx = Math.min(0.97, Math.max(0.03, fx));
  const ballFx = (ball.x - PITCH.left) / PITCH.width;
  const slide = (ballFx - 0.5) * (player.isKeeper ? 0.04 : 0.2);
  fx = Math.min(0.97, Math.max(0.03, fx + slide));
  const fy = 0.5 + (player.fy - 0.5) * tactics.spread;
  return {
    x: PITCH.left + fx * PITCH.width,
    y: PITCH.top + fy * PITCH.height,
  };
}

// Send every player back to kickoff positions. The team that conceded (or
// red, at the first kickoff) receives the ball at the centre spot.
export function resetKickoff(players, ball, formation, tactics, receivingTeam) {
  for (const p of players) {
    const home = homePosition(p, formation, tactics, { x: PITCH.cx, y: PITCH.cy });
    p.homeX = home.x;
    p.homeY = home.y;
    p.x = home.x;
    p.y = home.y;
    p.vx = 0;
    p.vy = 0;
    p.action = 'Idle';
    p.actionLabel = '';
    p.labelTimer = 0;
    p.cardTimer = 0;
    p.cooldown = 0;
    p.passTargetId = null;
    p.facing = p.team === 'red' ? 0 : Math.PI;
    p.target.x = home.x;
    p.target.y = home.y;
  }
  ball.x = PITCH.cx;
  ball.y = PITCH.cy;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.trail.length = 0;
  const receiver = players
    .filter((p) => p.team === receivingTeam && !p.isKeeper)
    .sort((a, b) => Math.abs(a.x - PITCH.cx) - Math.abs(b.x - PITCH.cx))[0];
  ball.owner = receiver ? receiver.id : null;
  ball.lastTouch = receivingTeam;
  ball.passTo = null;
  if (receiver) {
    receiver.x = PITCH.cx - (receivingTeam === 'red' ? 16 : -16);
    receiver.y = PITCH.cy;
  }
  return receiver;
}
