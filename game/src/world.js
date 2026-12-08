// Match state and simulation step for TINY TACTICS FC. This module is
// deliberately free of DOM and canvas code: the browser drives it from a
// fixed-timestep loop, and the Node playtest drives the identical code
// headlessly to prove a full match ends, every action fires, and the same
// seed always produces the same result.

import {
  PITCH, TICK_SECONDS, MATCH_TICKS, GOLDEN_TICKS, STEP,
  WALK_SPEED, SPRINT_SPEED, DRIBBLE_FACTOR, PLAYER_R, ACTIONS, TEAM_STYLE, tacticsFromSliders,
} from './config.js';
import { makeRng, hashText } from './rng.js';
import { buildTeam, resetKickoff, homePosition, playerName } from './teams.js';
import { makeBall, stepBall, ballSpeed } from './ball.js';
import { chooseAction, executeAction, doPass, doShoot, doTackle, doPenaltyShot, playerById, dist, attackDir } from './ai.js';

export function createMatch(options) {
  const opts = options || {};
  const mode = opts.mode || '5v5';
  const seed = opts.seed === undefined ? 20261207 : opts.seed;
  const world = {
    mode,
    seed,
    human: opts.human !== false,
    formation: opts.formation || 'Balanced',
    difficulty: opts.difficulty || 'Pro',
    sliders: {
      pressing: opts.pressing === undefined ? 55 : opts.pressing,
      tempo: opts.tempo === undefined ? 50 : opts.tempo,
      width: opts.width === undefined ? 50 : opts.width,
    },
    rng: makeRng(seed),
    players: [...buildTeam('red', mode), ...buildTeam('blue', mode)],
    ball: makeBall(),
    score: { red: 0, blue: 0 },
    stats: {
      shots: { red: 0, blue: 0 },
      shotsOnTarget: { red: 0, blue: 0 },
      tackles: { red: 0, blue: 0 },
      tacklesWon: { red: 0, blue: 0 },
      fouls: { red: 0, blue: 0 },
      cards: { red: 0, blue: 0 },
      penalties: { red: 0, blue: 0 },
      possession: { red: 0, blue: 0 },
    },
    goalLog: [], // { team, scorerId, tick, minute, penalty } per goal
    setpiece: null, // { kind: 'freekick' | 'penalty', takerId, readyTick }
    tick: 0,
    tickTimer: 0,
    frame: 0,
    phase: 'play', // play | goal | result
    goldenGoal: false,
    goalTimer: 0,
    restartTimer: 0,
    banner: '',
    bannerTimer: 0,
    celebration: null,
    activeId: null,
    override: null, // coach's NEXT instruction: Shoot | Pass | Clear
    ticker: [],
    log: [],
    events: [],
    actionCounts: Object.fromEntries(ACTIONS.map((a) => [a, 0])),
    winner: null,
    lastScorer: null,
    paused: false,
  };
  world.tactics = tacticsFromSliders(world.sliders.pressing, world.sliders.tempo, world.sliders.width);
  // The opposing AI plays the same sliders bent by the difficulty. At
  // Pro the multipliers are all 1, so oppTactics equals tactics exactly.
  world.oppTactics = tacticsFromSliders(world.sliders.pressing, world.sliders.tempo, world.sliders.width, world.difficulty);
  world.formationFor = (team) => (team === 'red' ? world.formation : 'Balanced');
  world.note = (text) => {
    world.ticker.push({ tick: world.tick, text });
    if (world.ticker.length > 14) world.ticker.shift();
    if (text.includes('FOUL') || text.includes('PENALTY')) world.events.push('whistle');
    else if (text.includes('SHOOT') || text.includes('PASS') || text.includes('CLEAR')) world.events.push('kick');
    else if (text.includes('TACKLE')) world.events.push('tackle');
    else if (text.includes('SAVE')) world.events.push('save');
  };
  resetKickoff(world.players, world.ball, world.formation, world.tactics, 'red');
  const first = playerById(world.players, world.ball.owner);
  world.activeId = first ? first.id : world.players.find((p) => p.team === 'red' && !p.isKeeper).id;
  world.note('KICK OFF - KALA to play');
  return world;
}

// The 30-second match is displayed as 90 minutes: each half-second
// tick is a minute and a half of match time.
export function matchMinute(world) {
  return Math.floor(world.tick * 1.5);
}

export function clockText(world) {
  if (world.goldenGoal && world.phase !== 'result') return '90+';
  return `${Math.min(90, matchMinute(world))}'`;
}

export function possessionPercent(world) {
  const total = world.stats.possession.red + world.stats.possession.blue;
  if (total <= 0) return { red: 50, blue: 50 };
  const red = Math.round((world.stats.possession.red / total) * 100);
  return { red, blue: 100 - red };
}

function setBanner(world, text, seconds) {
  world.banner = text;
  world.bannerTimer = seconds;
}

function endMatch(world) {
  world.phase = 'result';
  world.winner = world.score.red > world.score.blue ? 'red' : world.score.blue > world.score.red ? 'blue' : 'draw';
  world.events.push('whistle');
  world.note(world.winner === 'draw' ? 'FULL TIME - DRAW' : `FULL TIME - ${TEAM_STYLE[world.winner].short} WIN`);
}

function onGoal(world, scoringTeam) {
  world.score[scoringTeam] += 1;
  // A goal from a live shot was on target; a shot already counted at
  // the keeper's save, or blocked on its way, is not counted twice.
  if (world.ball.shotBy && !world.ball.shotCounted) world.stats.shotsOnTarget[scoringTeam] += 1;
  const shooter = playerById(world.players, world.ball.shotBy);
  world.lastScorer = shooter ? shooter.id : null;
  world.goalLog.push({
    team: scoringTeam,
    scorerId: shooter ? shooter.id : null,
    tick: world.tick,
    minute: matchMinute(world),
    penalty: !!world.ball.penalty,
  });
  world.ball.penalty = false;
  world.ball.penaltyFlight = null;
  world.setpiece = null;
  if (shooter) {
    world.note(
      world.goalLog[world.goalLog.length - 1].penalty
        ? `PENALTY converted by ${playerName(shooter)}`
        : `${playerName(shooter)} SHOOT -> GOAL!`,
    );
  }
  world.note(`GOAL! ${TEAM_STYLE[scoringTeam].short} ${world.score.red}-${world.score.blue}`);
  world.phase = 'goal';
  world.goalTimer = 2;
  world.celebration = { team: scoringTeam, t: 0 };
  world.events.push('goal');
  setBanner(world, 'GOAL!', 2);
}

function nearestPlayer(world, team, x, y, includeKeeper) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== team) continue;
    if (p.isKeeper && !includeKeeper) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function onOutSide(world) {
  const ball = world.ball;
  const team = ball.lastTouch === 'red' ? 'blue' : 'red';
  ball.x = Math.min(PITCH.right - 20, Math.max(PITCH.left + 20, ball.x));
  ball.y = ball.y <= PITCH.top ? PITCH.top + 12 : PITCH.bottom - 12;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
  const taker = nearestPlayer(world, team, ball.x, ball.y, false);
  if (taker) {
    taker.x = ball.x;
    taker.y = ball.y + (ball.y < PITCH.cy ? 18 : -18);
    ball.owner = taker.id;
    if (team === 'red') world.activeId = taker.id;
  }
  ball.passTo = null;
  ball.shotBy = null;
  ball.penalty = false;
  ball.penaltyFlight = null;
  world.restartTimer = 0.5;
  setBanner(world, `THROW-IN ${TEAM_STYLE[team].short}`, 1.1);
  world.note(`THROW-IN ${TEAM_STYLE[team].short}`);
  world.events.push('out');
}

function onOutEnd(world) {
  const ball = world.ball;
  const leftEnd = ball.x <= PITCH.left;
  const defending = leftEnd ? 'red' : 'blue';
  const attacking = leftEnd ? 'blue' : 'red';
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
  ball.passTo = null;
  if (ball.penaltyFlight === 'miss') {
    const taker = playerById(world.players, ball.shotBy);
    if (taker) world.note(`PENALTY MISSED - ${playerName(taker)}`);
  }
  ball.shotBy = null;
  ball.penalty = false;
  ball.penaltyFlight = null;
  if (ball.lastTouch === attacking) {
    // Attacker put it behind: goal kick for the defending keeper.
    const keeper = world.players.find((p) => p.team === defending && p.isKeeper);
    ball.x = (leftEnd ? PITCH.left : PITCH.right) + attackDir(defending) * 46;
    ball.y = PITCH.cy;
    if (keeper) {
      keeper.x = ball.x - attackDir(defending) * 14;
      keeper.y = PITCH.cy;
      ball.owner = keeper.id;
    }
    setBanner(world, `GOAL KICK ${TEAM_STYLE[defending].short}`, 1.1);
    world.note(`GOAL KICK ${TEAM_STYLE[defending].short}`);
  } else {
    // Defender put it behind: corner for the attackers.
    ball.x = leftEnd ? PITCH.left + 12 : PITCH.right - 12;
    ball.y = ball.y < PITCH.cy ? PITCH.top + 12 : PITCH.bottom - 12;
    const taker = nearestPlayer(world, attacking, ball.x, ball.y, false);
    if (taker) {
      taker.x = ball.x - attackDir(attacking) * 16;
      taker.y = ball.y + (ball.y < PITCH.cy ? 16 : -16);
      ball.owner = taker.id;
      if (attacking === 'red') world.activeId = taker.id;
    }
    setBanner(world, `CORNER ${TEAM_STYLE[attacking].short}`, 1.1);
    world.note(`CORNER ${TEAM_STYLE[attacking].short}`);
  }
  world.restartTimer = 0.5;
  world.events.push('out');
}

// Try to collect a loose ball. The named pass receiver gets first touch;
// a keeper meeting a fast shot may parry it instead of holding it.
function tryCapture(world) {
  const ball = world.ball;
  if (ball.owner || ball.z > 46) return;
  // A penalty already decided by its seeded roll travels untouched:
  // a goal-bound or missed kick cannot be intercepted, and a saved
  // kick is held by the keeper when it reaches him.
  if (ball.penaltyFlight === 'goal' || ball.penaltyFlight === 'miss') return;
  if (ball.penaltyFlight === 'save') {
    const keeper = world.players.find((p) => p.isKeeper && p.team !== ball.lastTouch);
    if (keeper && dist(keeper, ball) < 32) {
      ball.owner = keeper.id;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.z = 0;
      world.stats.shotsOnTarget[ball.lastTouch] += 1;
      ball.shotCounted = true;
      world.note(`PENALTY SAVED by ${playerName(keeper)}`);
      ball.shotBy = null;
      ball.passTo = null;
      ball.penalty = false;
      ball.penaltyFlight = null;
      ball.lastTouch = keeper.team;
    }
    return;
  }
  const speed = ballSpeed(ball);
  const ordered = [...world.players].sort((a, b) => {
    const ra = a.id === ball.passTo ? 0 : 1;
    const rb = b.id === ball.passTo ? 0 : 1;
    if (ra !== rb) return ra - rb;
    return dist(a, ball) - dist(b, ball);
  });
  for (const p of ordered) {
    if (p.id === ball.noCaptureId && world.frame < ball.noCaptureUntil) continue;
    const d = dist(p, ball);
    if (p.isKeeper) {
      if (d < 19 && ball.z < 46) {
        // A shot the keeper reaches was on target, held or parried -
        // credited to the shooter's team, once per shot.
        if (ball.shotBy && !ball.shotCounted) {
          const shooter = playerById(world.players, ball.shotBy);
          world.stats.shotsOnTarget[shooter ? shooter.team : ball.lastTouch] += 1;
          ball.shotCounted = true;
        }
        if (speed > 430 && world.rng.chance(0.5)) {
          // Parried away from goal, still live.
          const dir = attackDir(p.team);
          ball.vx = dir * world.rng.range(120, 220);
          ball.vy = (ball.y < PITCH.cy ? -1 : 1) * world.rng.range(90, 210);
          ball.vz = 60;
          ball.lastTouch = p.team;
          ball.shotBy = null;
          ball.noCaptureId = p.id;
          ball.noCaptureUntil = world.frame + 18;
          world.note(`SAVE by ${playerName(p)}`);
          return;
        }
        ball.owner = p.id;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.z = 0;
        if (ball.shotBy) world.note(`SAVE by ${playerName(p)}`);
        ball.shotBy = null;
        ball.passTo = null;
        ball.lastTouch = p.team;
        return;
      }
      continue;
    }
    const reach = p.id === ball.passTo ? 21 : 16;
    if (d < reach && ball.z < 30) {
      if (speed > 560 && world.rng.chance(0.45)) {
        // Blocked: the shot is spent as an on-target attempt, though a
        // deflection can still carry it in for the original shooter.
        ball.vx *= 0.4;
        ball.vy *= 0.4;
        ball.lastTouch = p.team;
        ball.shotCounted = true;
        ball.noCaptureId = p.id;
        ball.noCaptureUntil = world.frame + 10;
        return;
      }
      ball.owner = p.id;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.z = 0;
      ball.shotBy = null;
      ball.passTo = null;
      ball.lastTouch = p.team;
      if (p.team === 'red') world.activeId = p.id;
      return;
    }
  }
}

function movePlayer(world, p, dt, input) {
  const ball = world.ball;
  // Blue AI legs run at the difficulty-bent speed; red (human and AI
  // team-mates) always runs at the coach's slider speed.
  const t = p.team === 'blue' ? world.oppTactics || world.tactics : world.tactics;
  const isActiveHuman = world.human && p.id === world.activeId && p.team === 'red';
  let vx = 0;
  let vy = 0;
  let speed = 0;
  const staminaScale = 0.72 + 0.28 * (p.stamina / 100);
  if (isActiveHuman && input) {
    const mag = Math.hypot(input.mx || 0, input.my || 0);
    if (mag > 0.01) {
      speed = (input.sprint ? SPRINT_SPEED : WALK_SPEED) * staminaScale * t.speedScale;
      vx = ((input.mx || 0) / mag) * speed * Math.min(1, mag);
      vy = ((input.my || 0) / mag) * speed * Math.min(1, mag);
      p.action = input.sprint ? 'Sprint' : 'Move';
    } else {
      p.action = ball.owner === p.id ? 'Move' : 'Idle';
    }
  } else {
    const dx = p.target.x - p.x;
    const dy = p.target.y - p.y;
    const d = Math.hypot(dx, dy);
    if (p.action === 'Sprint') speed = SPRINT_SPEED;
    else if (p.action === 'Move' || p.action === 'Tackle') speed = WALK_SPEED;
    else if (p.action === 'Pass' || p.action === 'Shoot' || p.action === 'Clear') speed = WALK_SPEED * 0.55;
    else speed = 0;
    speed *= staminaScale * t.speedScale;
    if (p.cooldown > 0) speed *= 0.45;
    if (d > 4 && speed > 0) {
      vx = (dx / d) * speed;
      vy = (dy / d) * speed;
    }
  }
  if (ball.owner === p.id) {
    vx *= DRIBBLE_FACTOR;
    vy *= DRIBBLE_FACTOR;
  }
  p.vx = vx;
  p.vy = vy;
  p.x += vx * dt;
  p.y += vy * dt;
  p.x = Math.min(PITCH.right - 6, Math.max(PITCH.left + 6, p.x));
  p.y = Math.min(PITCH.bottom - 6, Math.max(PITCH.top + 6, p.y));
  if (Math.hypot(vx, vy) > 8) p.facing = Math.atan2(vy, vx);
  else if (ball.owner === p.id) p.facing = attackDir(p.team) === 1 ? 0 : Math.PI;
  if (p.labelTimer > 0) p.labelTimer -= dt;
  if (p.cardTimer > 0) p.cardTimer -= dt;
}

function separatePlayers(world) {
  const ps = world.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 3;
      if (d > 0.01 && d < min) {
        const push = ((min - d) / d) * 0.5;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
  }
}

function applyHumanActions(world, input) {
  if (!world.human || !input || !input.acts || input.acts.length === 0) return;
  const active = playerById(world.players, world.activeId);
  if (!active) return;
  for (const act of input.acts) {
    if (act === 'switch') {
      const next = nearestPlayer(world, 'red', world.ball.x, world.ball.y, false);
      if (next) world.activeId = next.id;
    } else if (act === 'pass' && world.ball.owner === active.id) {
      active.action = 'Pass';
      active.actionLabel = 'PASS';
      active.labelTimer = 1.05;
      world.actionCounts.Pass += 1;
      world.log.push({ tick: world.tick, player: active.id, action: 'Pass' });
      doPass(active, world, { x: input.aimX, y: input.aimY });
      if (world.setpiece && world.setpiece.takerId === active.id) world.setpiece = null;
      world.ball.noCaptureId = active.id;
      world.ball.noCaptureUntil = world.frame + 14;
    } else if (act.startsWith('shoot') && world.ball.owner === active.id) {
      const power = Number(act.split(':')[1] || 0.6);
      active.action = 'Shoot';
      active.actionLabel = 'SHOOT';
      active.labelTimer = 1.05;
      world.actionCounts.Shoot += 1;
      world.log.push({ tick: world.tick, player: active.id, action: 'Shoot' });
      // The human's penalty is taken with the same seeded roll as the AI's.
      if (world.setpiece && world.setpiece.kind === 'penalty' && world.setpiece.takerId === active.id) doPenaltyShot(active, world);
      else doShoot(active, world, power, input.aimY);
      if (world.setpiece && world.setpiece.takerId === active.id) world.setpiece = null;
      world.ball.noCaptureId = active.id;
      world.ball.noCaptureUntil = world.frame + 14;
    } else if (act === 'tackle' && world.ball.owner !== active.id) {
      active.action = 'Tackle';
      active.actionLabel = 'TACKLE';
      active.labelTimer = 1.05;
      world.actionCounts.Tackle += 1;
      world.log.push({ tick: world.tick, player: active.id, action: 'Tackle' });
      const carrier = playerById(world.players, world.ball.owner);
      if (carrier && dist(active, carrier) <= world.tactics.tackleRange + 18) doTackle(active, world);
      else {
        active.target.x = world.ball.x;
        active.target.y = world.ball.y;
        active.cooldown = 1;
      }
    }
  }
}

function decideTick(world) {
  world.tick += 1;
  // A set piece whose taker no longer holds the ball is spent.
  if (world.setpiece && world.ball.owner !== world.setpiece.takerId) world.setpiece = null;
  // Alternate who decides first each tick so neither team always reacts
  // to fresher information than the other.
  const order = world.tick % 2 === 0 ? world.players : [...world.players].reverse();
  for (const p of order) {
    if (p.cooldown > 0) p.cooldown -= 1;
    const home = homePosition(p, world.formationFor(p.team), world.tactics, world.ball);
    p.homeX = home.x;
    p.homeY = home.y;
    // Stamina bookkeeping from the action just performed.
    if (p.action === 'Sprint') p.stamina -= 8.5;
    else if (p.action === 'Idle') p.stamina += 7;
    else if (p.action === 'Move') p.stamina -= 1.2;
    else if (p.action === 'Tackle') p.stamina -= 3.5;
    else p.stamina -= 1.8;
    p.stamina = Math.min(100, Math.max(8, p.stamina));
    const isHumanActive = world.human && p.id === world.activeId;
    if (isHumanActive) continue;
    const decision = chooseAction(p, world);
    executeAction(p, decision, world);
    if ((decision.action === 'Pass' || decision.action === 'Shoot' || decision.action === 'Clear') && world.ball.owner === null) {
      world.ball.noCaptureId = p.id;
      world.ball.noCaptureUntil = world.frame + 14;
    }
  }
  if (!world.goldenGoal && world.tick >= MATCH_TICKS) {
    if (world.score.red === world.score.blue) {
      world.goldenGoal = true;
      setBanner(world, 'GOLDEN GOAL - NEXT GOAL WINS', 2.2);
      world.note('GOLDEN GOAL - next goal wins');
      world.events.push('whistle');
    } else {
      endMatch(world);
    }
  } else if (world.goldenGoal && world.tick >= MATCH_TICKS + GOLDEN_TICKS) {
    endMatch(world);
  }
}

// Advance the match by one fixed step. input is the human player's frame
// input ({mx, my, aimX, aimY, sprint, acts}) or null for AI versus AI.
export function stepMatch(world, input) {
  const dt = STEP;
  if (world.phase === 'result' || world.paused) return world;
  world.frame += 1;
  if (world.bannerTimer > 0) world.bannerTimer -= dt;
  if (world.celebration) world.celebration.t += dt;

  if (world.phase === 'goal') {
    world.goalTimer -= dt;
    stepBall(world.ball, dt, true);
    for (const p of world.players) movePlayer(world, p, dt, null);
    separatePlayers(world);
    if (world.goalTimer <= 0) {
      world.celebration = null;
      const decided = world.score.red !== world.score.blue;
      if (world.goldenGoal || (world.tick >= MATCH_TICKS && decided)) {
        endMatch(world);
      } else {
        const conceding = world.lastScorer && playerById(world.players, world.lastScorer).team === 'red' ? 'blue' : 'red';
        resetKickoff(world.players, world.ball, world.formation, world.tactics, conceding);
        world.activeId = world.ball.owner;
        world.phase = 'play';
        world.restartTimer = 0.4;
        setBanner(world, 'KICK OFF', 0.9);
        world.events.push('whistle');
      }
    }
    return world;
  }

  // phase === 'play'
  if (world.restartTimer > 0) {
    world.restartTimer -= dt;
    for (const p of world.players) movePlayer(world, p, dt, null);
    separatePlayers(world);
    const owner = playerById(world.players, world.ball.owner);
    if (owner) {
      world.ball.x = owner.x + Math.cos(owner.facing) * 16;
      world.ball.y = owner.y + Math.sin(owner.facing) * 16;
    }
    return world;
  }

  applyHumanActions(world, input);
  world.tickTimer += dt;
  if (world.tickTimer >= TICK_SECONDS) {
    world.tickTimer -= TICK_SECONDS;
    decideTick(world);
    if (world.phase === 'result') return world;
  }

  for (const p of world.players) movePlayer(world, p, dt, input);
  separatePlayers(world);

  const owner = playerById(world.players, world.ball.owner);
  if (owner) {
    world.ball.x = owner.x + Math.cos(owner.facing) * 16;
    world.ball.y = owner.y + Math.sin(owner.facing) * 16;
    world.ball.z = 0;
    world.ball.vx = owner.vx;
    world.ball.vy = owner.vy;
    world.stats.possession[owner.team] += dt;
    world.ball.trail.push({ x: world.ball.x, y: world.ball.y });
    if (world.ball.trail.length > 10) world.ball.trail.shift();
  } else {
    const event = stepBall(world.ball, dt, false);
    if (event === 'goal-red') onGoal(world, 'red');
    else if (event === 'goal-blue') onGoal(world, 'blue');
    else if (event === 'out-side') onOutSide(world);
    else if (event === 'out-end') onOutEnd(world);
    else tryCapture(world);
  }
  return world;
}

// Run a match headlessly to full time. Used by the playtest and by the
// screenshot staging, which fast-forwards a seeded match to a chosen tick.
export function runToEnd(world, maxFrames) {
  const cap = maxFrames || 60 * 120;
  let frames = 0;
  while (world.phase !== 'result' && frames < cap) {
    stepMatch(world, null);
    frames += 1;
  }
  return frames;
}

export function runToTick(world, targetTick, maxFrames) {
  const cap = maxFrames || 60 * 120;
  let frames = 0;
  while (world.tick < targetTick && world.phase !== 'result' && frames < cap) {
    stepMatch(world, null);
    frames += 1;
  }
  return frames;
}

// A fingerprint of everything that happened: same seed, same fingerprint.
export function matchFingerprint(world) {
  const lines = world.log.map((e) => `${e.tick}:${e.player}:${e.action}`).join('|');
  const goals = world.goalLog.map((g) => `${g.tick}:${g.team}:${g.scorerId}:${g.penalty ? 'pen' : 'open'}`).join('|');
  const discipline = `${world.stats.fouls.red}/${world.stats.fouls.blue}/${world.stats.cards.red}/${world.stats.cards.blue}/${world.stats.penalties.red}/${world.stats.penalties.blue}`;
  return hashText(`${world.score.red}-${world.score.blue}#${lines}#${goals}#${discipline}`);
}
