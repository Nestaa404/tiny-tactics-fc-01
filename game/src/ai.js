// The tactical brain of TINY TACTICS FC. Once per half-second tick every
// AI player picks exactly one of the seven named actions - Idle, Move,
// Pass, Shoot, Sprint, Tackle, Clear - and this module both chooses and
// carries out that action: a pass is struck toward a named receiver, a
// shot rises toward a corner, a tackle is won or missed on stamina and
// distance. A badly missed tackle can be a foul: the referee's seeded
// roll awards a free kick, a penalty inside the box, and sometimes a
// yellow card. The coach's sliders bend every threshold here, for both
// teams.

import { PITCH, GOAL_HALF, BOX_DEPTH, BOX_HALF, PENALTY_SPOT, TEAM_STYLE } from './config.js';
import { homePosition, playerName } from './teams.js';
import { kickBall, predictBall } from './ball.js';

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function attackGoalX(team) {
  return team === 'red' ? PITCH.right : PITCH.left;
}

export function ownGoalX(team) {
  return team === 'red' ? PITCH.left : PITCH.right;
}

export function attackDir(team) {
  return team === 'red' ? 1 : -1;
}

export function teammatesOf(player, players) {
  return players.filter((p) => p.team === player.team && p.id !== player.id);
}

export function opponentsOf(player, players) {
  return players.filter((p) => p.team !== player.team);
}

export function playerById(players, id) {
  return players.find((p) => p.id === id) || null;
}

export function nearestOpponent(player, players) {
  let best = null;
  let bestD = Infinity;
  for (const o of opponentsOf(player, players)) {
    const d = dist(player, o);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return { player: best, distance: bestD };
}

// How much room a player has: distance to the closest opponent.
export function openness(player, players) {
  return nearestOpponent(player, players).distance;
}

function inOwnBox(player) {
  const gx = ownGoalX(player.team);
  return Math.abs(player.x - gx) < BOX_DEPTH && Math.abs(player.y - PITCH.cy) < BOX_HALF;
}

// The best pass for a carrier: open, forward, and not too far away. An aim
// point (the human's mouse) biases the choice toward that direction.
export function bestPassTarget(carrier, world, aim) {
  const dir = attackDir(carrier.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammatesOf(carrier, world.players)) {
    if (mate.isKeeper && !carrier.isKeeper) continue;
    const forward = (mate.x - carrier.x) * dir;
    let score = openness(mate, world.players) * 1.1 + forward * 0.55 - dist(carrier, mate) * 0.22;
    if (aim) {
      const ax = aim.x - carrier.x;
      const ay = aim.y - carrier.y;
      const mx = mate.x - carrier.x;
      const my = mate.y - carrier.y;
      const dot = (ax * mx + ay * my) / ((Math.hypot(ax, ay) || 1) * (Math.hypot(mx, my) || 1));
      score += dot * 160;
    }
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// ---- Carrying actions out -------------------------------------------------

export function doPass(carrier, world, aim) {
  const receiver = bestPassTarget(carrier, world, aim);
  if (!receiver) return false;
  const lead = 0.32;
  const tx = receiver.x + receiver.vx * lead;
  const ty = receiver.y + receiver.vy * lead;
  const d = Math.hypot(tx - world.ball.x, ty - world.ball.y);
  const speed = Math.min(540, Math.max(285, d * 1.55));
  kickBall(world.ball, tx, ty, speed, d > 260 ? 78 : 26);
  world.ball.passTo = receiver.id;
  world.ball.lastTouch = carrier.team;
  world.ball.shotBy = null;
  carrier.passTargetId = receiver.id;
  world.note(`${playerName(carrier)} PASS to ${playerName(receiver)}`);
  return true;
}

export function doShoot(carrier, world, power, aimY) {
  const gx = attackGoalX(carrier.team);
  const keeper = world.players.find((p) => p.team !== carrier.team && p.isKeeper);
  // Aim for the corner away from the keeper, with a little seeded wobble.
  const farSide = keeper && keeper.y > PITCH.cy ? -1 : 1;
  const corner = world.rng.chance(0.72) ? farSide : -farSide;
  let ty = PITCH.cy + corner * (GOAL_HALF - 10) + world.rng.range(-6, 6);
  if (aimY !== undefined && aimY !== null) ty = aimY;
  const d = Math.hypot(gx - carrier.x, ty - carrier.y);
  const charge = power === undefined || power === null ? 1 : 0.62 + power * 0.55;
  const speed = Math.min(800, Math.max(470, (430 + d * 0.55) * charge));
  const lift = Math.min(300, 110 + d * 0.3) * (0.7 + charge * 0.4);
  kickBall(world.ball, gx + attackDir(carrier.team) * 6, ty, speed, lift);
  world.ball.passTo = null;
  world.ball.lastTouch = carrier.team;
  world.ball.shotBy = carrier.id;
  world.ball.shotCounted = false;
  world.stats.shots[carrier.team] += 1;
  world.note(`${playerName(carrier)} SHOOT`);
  return true;
}

export function doClear(carrier, world) {
  const dir = attackDir(carrier.team);
  const tx = carrier.x + dir * 430;
  const ty = carrier.y < PITCH.cy ? PITCH.top + 46 : PITCH.bottom - 46;
  kickBall(world.ball, tx, ty, 645, 245);
  world.ball.passTo = null;
  world.ball.lastTouch = carrier.team;
  world.ball.shotBy = null;
  world.note(`${playerName(carrier)} CLEAR`);
  return true;
}

// A tackle is a gamble priced by distance and the tackler's legs. A
// missed tackle can also be a foul: the seeded referee roll below
// (FOUL_CHANCE of misses, calibrated so a match sees a handful of
// set pieces without stalling) awards a free kick where the carrier
// fell, a penalty when the foul is inside the tackler's own box, and a
// yellow card for a hard foul. Nobody is sent off, so every match
// still runs to full time.
const FOUL_CHANCE = 0.22;
const CARD_CHANCE = 0.3;

export function doTackle(tackler, world) {
  const carrier = playerById(world.players, world.ball.owner);
  if (!carrier || carrier.team === tackler.team) return false;
  const d = dist(tackler, carrier);
  const chance = Math.min(0.8, Math.max(0.12, 0.36 + (tackler.stamina - 50) / 210 - d / 320 + world.rng.range(0, 0.16)));
  world.stats.tackles[tackler.team] += 1;
  if (world.rng.chance(chance)) {
    world.ball.owner = tackler.id;
    world.ball.passTo = null;
    world.ball.lastTouch = tackler.team;
    carrier.cooldown = 1;
    world.stats.tacklesWon[tackler.team] += 1;
    world.note(`${playerName(tackler)} TACKLE won the ball`);
    return true;
  }
  tackler.cooldown = 2;
  if (world.rng.chance(FOUL_CHANCE)) {
    onFoul(tackler, carrier, world);
    return false;
  }
  world.note(`${playerName(tackler)} TACKLE missed`);
  return false;
}

// The referee's verdict on a foul tackle. The fouled carrier takes the
// set piece himself: a free kick from the spot of the foul, or a
// penalty when the foul happened inside the tackler's penalty box.
function onFoul(tackler, carrier, world) {
  const ball = world.ball;
  world.stats.fouls[tackler.team] += 1;
  tackler.actionLabel = 'FOUL';
  tackler.labelTimer = 1.4;
  const carded = world.rng.chance(CARD_CHANCE);
  if (carded) {
    tackler.cards += 1;
    tackler.cardTimer = 1.8;
    world.stats.cards[tackler.team] += 1;
  }
  const cardText = carded ? ' - YELLOW CARD' : '';
  const inBox = Math.abs(carrier.x - ownGoalX(tackler.team)) < BOX_DEPTH && Math.abs(carrier.y - PITCH.cy) < BOX_HALF;
  if (inBox) {
    awardPenalty(tackler, carrier, world, cardText);
    return;
  }
  // Free kick: dead ball where the carrier fell.
  ball.x = Math.min(PITCH.right - 14, Math.max(PITCH.left + 14, carrier.x));
  ball.y = Math.min(PITCH.bottom - 14, Math.max(PITCH.top + 14, carrier.y));
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = carrier.id;
  ball.passTo = null;
  ball.shotBy = null;
  ball.penalty = false;
  ball.penaltyFlight = null;
  ball.lastTouch = carrier.team;
  carrier.facing = attackDir(carrier.team) === 1 ? 0 : Math.PI;
  world.setpiece = { kind: 'freekick', takerId: carrier.id, readyTick: world.tick + 1 };
  world.restartTimer = 0.9;
  world.banner = 'FOUL';
  world.bannerTimer = 1.3;
  world.note(`FOUL by ${playerName(tackler)}${cardText} - FREE KICK ${TEAM_STYLE[carrier.team].short}`);
  world.events.push('whistle');
  if (carrier.team === 'red') world.activeId = carrier.id;
}

// Penalty: everyone back to formation homes with the ball on the spot,
// the fouled carrier steps up, the keeper takes his line.
function awardPenalty(tackler, carrier, world, cardText) {
  const ball = world.ball;
  const attacking = carrier.team;
  const dir = attackDir(attacking);
  const gx = attackGoalX(attacking);
  const spotX = gx - dir * PENALTY_SPOT;
  world.stats.penalties[attacking] += 1;
  ball.x = spotX;
  ball.y = PITCH.cy;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.trail.length = 0;
  for (const p of world.players) {
    const home = homePosition(p, world.formationFor(p.team), world.tactics, ball);
    p.x = home.x;
    p.y = home.y;
    p.target.x = home.x;
    p.target.y = home.y;
    p.vx = 0;
    p.vy = 0;
  }
  const keeper = world.players.find((p) => p.team !== attacking && p.isKeeper);
  if (keeper) {
    keeper.x = gx - dir * 10;
    keeper.y = PITCH.cy;
    keeper.target.x = keeper.x;
    keeper.target.y = keeper.y;
  }
  carrier.x = spotX - dir * 20;
  carrier.y = PITCH.cy;
  carrier.target.x = carrier.x;
  carrier.target.y = carrier.y;
  carrier.facing = dir === 1 ? 0 : Math.PI;
  ball.owner = carrier.id;
  ball.passTo = null;
  ball.shotBy = null;
  ball.penalty = false;
  ball.penaltyFlight = null;
  ball.lastTouch = attacking;
  world.setpiece = { kind: 'penalty', takerId: carrier.id, readyTick: world.tick + 1 };
  world.restartTimer = 1.1;
  world.banner = 'PENALTY!';
  world.bannerTimer = 1.6;
  world.note(`PENALTY! FOUL by ${playerName(tackler)}${cardText} in the box`);
  world.events.push('whistle');
  if (attacking === 'red') world.activeId = carrier.id;
}

// The penalty kick: one seeded roll bent by the keeper's legs - a fresh
// keeper reads more kicks, a tired one is beaten more often. The ball
// then travels for real: a goal crosses the line into the net (and
// kickoff follows as usual), a save is held by the keeper, a miss runs
// behind for a goal kick.
export function doPenaltyShot(taker, world) {
  const ball = world.ball;
  const dir = attackDir(taker.team);
  const gx = attackGoalX(taker.team);
  const keeper = world.players.find((p) => p.team !== taker.team && p.isKeeper);
  const goalChance = 0.72 - ((keeper ? keeper.stamina : 50) - 50) * 0.0022;
  const roll = world.rng.next();
  const side = world.rng.chance(0.5) ? -1 : 1;
  ball.penalty = true;
  ball.shotBy = taker.id;
  ball.shotCounted = false;
  ball.passTo = null;
  ball.lastTouch = taker.team;
  world.stats.shots[taker.team] += 1;
  if (roll < goalChance) {
    ball.penaltyFlight = 'goal';
    kickBall(ball, gx + dir * 6, PITCH.cy + side * (GOAL_HALF - 16), 790, 95);
  } else if (roll < goalChance + 0.18) {
    ball.penaltyFlight = 'save';
    kickBall(ball, gx, (keeper ? keeper.y : PITCH.cy) + side * 9, 705, 70);
  } else {
    ball.penaltyFlight = 'miss';
    kickBall(ball, gx + dir * 6, PITCH.cy + side * (GOAL_HALF + 27), 775, 110);
  }
  world.note(`PENALTY - ${playerName(taker)} steps up`);
  world.setpiece = null;
  return true;
}

// ---- Choosing an action ---------------------------------------------------

// The tactics a player's team plays under: RED uses the coach's sliders
// as set, BLUE uses the same sliders bent by the chosen difficulty.
function tacticsFor(p, world) {
  return p.team === 'blue' ? world.oppTactics || world.tactics : world.tactics;
}

function keeperDecision(p, world) {
  const ball = world.ball;
  const t = tacticsFor(p, world);
  const gx = ownGoalX(p.team);
  const dir = attackDir(p.team);
  if (ball.owner === p.id) {
    const near = nearestOpponent(p, world.players);
    if (near.distance < 215 || world.rng.chance(0.3)) return { action: 'Clear' };
    return { action: 'Pass' };
  }
  const ballDist = dist(p, ball);
  const movingToGoal = !ball.owner && (dir === 1 ? ball.vx < -60 : ball.vx > 60);
  if (!ball.owner && movingToGoal && ballDist < 210) {
    // Dive: sprint to where the shot crosses the keeper's line.
    const meet = predictBall(ball, 0.15);
    return { action: 'Sprint', target: { x: gx + dir * 16, y: meet.y } };
  }
  if (!ball.owner && ballDist < 72) return { action: 'Move', target: { x: ball.x, y: ball.y } };
  const ballFx = (ball.x - PITCH.left) / PITCH.width;
  const farThird = p.team === 'red' ? ballFx > 0.62 : ballFx < 0.38;
  const guardY = PITCH.cy + (ball.y - PITCH.cy) * 0.55;
  if (farThird && Math.abs(p.y - guardY) < 26) return { action: 'Idle', target: { x: p.x, y: p.y } };
  return { action: 'Move', target: { x: gx + dir * 22, y: guardY } };
}

function carrierDecision(p, world) {
  const t = tacticsFor(p, world);
  const gx = attackGoalX(p.team);
  const dGoal = Math.hypot(gx - p.x, PITCH.cy - p.y);
  const near = nearestOpponent(p, world.players);
  // The coach's one-touch override: the next red carrier obeys it.
  if (p.team === 'red' && world.override) {
    const forced = world.override;
    world.override = null;
    if (forced === 'Shoot') return { action: 'Shoot' };
    if (forced === 'Pass') return { action: 'Pass' };
    if (forced === 'Clear') return { action: 'Clear' };
  }
  if (inOwnBox(p) && near.distance < 155) return { action: 'Clear' };
  const shootRange = (365 + t.tempo * 100) * (0.88 + t.decisionHaste * 0.2);
  if (dGoal < shootRange) {
    const pShoot = dGoal < 170 ? 1 : Math.min(0.96, Math.max(0.48, 1.3 - dGoal / shootRange));
    if (world.rng.chance(pShoot)) return { action: 'Shoot' };
  }
  if (near.distance < 82 && !(dGoal < 430 && near.distance > 54)) {
    const receiver = bestPassTarget(p, world, null);
    if (receiver && openness(receiver, world.players) > 52) return { action: 'Pass' };
    if (world.rng.chance(0.55)) return { action: 'Pass' };
  }
  // Dribble: sprint into open grass, otherwise steer around the marker.
  const dir = attackDir(p.team);
  const ahead = { x: p.x + dir * 120, y: p.y + (PITCH.cy - p.y) * 0.24 };
  const blocked = opponentsOf(p, world.players).some((o) => dist(o, ahead) < 74);
  if (!blocked && p.stamina > 24) return { action: 'Sprint', target: { x: gx, y: PITCH.cy + (p.y - PITCH.cy) * 0.55 } };
  const dodge = near.player && near.player.y < p.y ? 58 : -58;
  return { action: 'Move', target: { x: p.x + dir * 150, y: p.y + dodge + (PITCH.cy - p.y) * 0.18 } };
}

function looseBallDecision(p, world) {
  const ball = world.ball;
  const mates = world.players.filter((q) => q.team === p.team && !q.isKeeper);
  const ranked = [...mates].sort((a, b) => dist(a, ball) - dist(b, ball));
  const rank = ranked.indexOf(p);
  if (ball.passTo === p.id) {
    const meet = predictBall(ball, 0.3);
    return { action: dist(p, ball) > 110 ? 'Sprint' : 'Move', target: meet };
  }
  if (rank === 0) {
    const meet = predictBall(ball, 0.25);
    return { action: dist(p, ball) > 120 ? 'Sprint' : 'Move', target: meet };
  }
  return supportDecision(p, world, rank);
}

function supportDecision(p, world, rank) {
  const ball = world.ball;
  const home = homePosition(p, world.formationFor(p.team), world.tactics, ball);
  const target = {
    x: home.x + (ball.x - home.x) * 0.22,
    y: home.y + (ball.y - home.y) * 0.16,
  };
  // The far-side player with heavy legs takes a breather: stamina spent
  // sprinting must be earned back, which is what makes Idle a real choice.
  const ballFar = dist(p, ball) > 430;
  if (ballFar && p.stamina < 66 && rank >= 2) return { action: 'Idle', target: { x: p.x, y: p.y } };
  if (dist(p, target) > 185 && p.stamina > 30) return { action: 'Sprint', target };
  return { action: 'Move', target };
}

function defendingDecision(p, world) {
  const ball = world.ball;
  const t = tacticsFor(p, world);
  const carrier = playerById(world.players, ball.owner);
  if (!carrier) return looseBallDecision(p, world);
  const mates = world.players.filter((q) => q.team === p.team && !q.isKeeper);
  const ranked = [...mates].sort((a, b) => dist(a, carrier) - dist(b, carrier));
  const rank = ranked.indexOf(p);
  const dCarrier = dist(p, carrier);
  // A set-piece taker is never tackled before he has taken the kick.
  if (world.setpiece && world.setpiece.takerId === carrier.id) return supportDecision(p, world, rank);
  if (rank < t.pressers && dCarrier < t.pressRange) {
    if (dCarrier <= t.tackleRange + 16 && p.cooldown === 0) return { action: 'Tackle', target: { x: carrier.x, y: carrier.y } };
    const hunt = predictBall(ball, 0.18);
    return { action: dCarrier > 92 ? 'Sprint' : 'Move', target: hunt };
  }
  if (rank === t.pressers && dCarrier < t.pressRange + 90) {
    // Second man goalside: cut the lane instead of diving in.
    const lane = { x: (carrier.x + ownGoalX(p.team)) / 2, y: (carrier.y + PITCH.cy) / 2 };
    return { action: 'Move', target: lane };
  }
  return supportDecision(p, world, rank);
}

// One decision for one AI player. Returns the action plus where to run.
export function chooseAction(p, world) {
  // The set-piece taker waits for the whistle, then takes the kick: a
  // penalty is always shot, a free kick is shot from shooting range
  // and otherwise played to a team-mate.
  const sp = world.setpiece;
  if (sp && sp.takerId === p.id) {
    if (world.tick < sp.readyTick) return { action: 'Idle', target: { x: p.x, y: p.y } };
    if (sp.kind === 'penalty') return { action: 'Shoot' };
    const dGoal = Math.hypot(attackGoalX(p.team) - p.x, PITCH.cy - p.y);
    if (!p.isKeeper && dGoal < 460) return { action: 'Shoot' };
    return { action: 'Pass' };
  }
  if (p.isKeeper) return keeperDecision(p, world);
  if (world.ball.owner === p.id) return carrierDecision(p, world);
  if (world.ball.owner && playerById(world.players, world.ball.owner)?.team === p.team) {
    // A team-mate has it: make a run or hold shape.
    const dir = attackDir(p.team);
    const ball = world.ball;
    if (p.role === 'FW' || (p.role === 'MF' && dist(p, ball) < 300)) {
      const run = { x: Math.min(PITCH.right - 30, Math.max(PITCH.left + 30, p.x + dir * 130)), y: p.y + (PITCH.cy - p.y) * 0.3 };
      if (dist(p, ball) > 150 && p.stamina > 26) return { action: 'Sprint', target: run };
      return { action: 'Move', target: run };
    }
    return supportDecision(p, world, 3);
  }
  if (!world.ball.owner) return looseBallDecision(p, world);
  return defendingDecision(p, world);
}

// Apply a chosen action: instant kicks and tackles happen now, running
// actions set the target the movement step will chase until the next tick.
export function executeAction(p, decision, world) {
  p.action = decision.action;
  p.actionLabel = decision.action.toUpperCase();
  // Key actions stay on show longest; Move is background and fades fast.
  const KEY_ACTIONS = ['Pass', 'Shoot', 'Sprint', 'Tackle', 'Clear'];
  p.labelTimer = KEY_ACTIONS.includes(decision.action) ? 1.05 : decision.action === 'Idle' ? 0.35 : 0.5;
  if (decision.target) {
    p.target.x = Math.min(PITCH.right - 8, Math.max(PITCH.left + 8, decision.target.x));
    p.target.y = Math.min(PITCH.bottom - 8, Math.max(PITCH.top + 8, decision.target.y));
  }
  world.actionCounts[decision.action] += 1;
  world.log.push({ tick: world.tick, player: p.id, action: decision.action });
  switch (decision.action) {
    case 'Pass':
      doPass(p, world, null);
      break;
    case 'Shoot':
      if (world.setpiece && world.setpiece.kind === 'penalty' && world.setpiece.takerId === p.id) doPenaltyShot(p, world);
      else doShoot(p, world, null, null);
      break;
    case 'Clear':
      doClear(p, world);
      break;
    case 'Tackle':
      doTackle(p, world);
      break;
    default:
      break;
  }
  // A taken set piece is spent once the taker kicks the ball.
  if (
    world.setpiece &&
    world.setpiece.takerId === p.id &&
    (decision.action === 'Pass' || decision.action === 'Shoot' || decision.action === 'Clear')
  ) {
    world.setpiece = null;
  }
}
