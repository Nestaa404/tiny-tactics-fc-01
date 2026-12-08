// Screenshot staging for TINY TACTICS FC. A ?shot= parameter renders one
// chosen moment of the game's own simulation - a mid-attack cover, the
// instant after a goal, the coach's tactics board, and full time - so the
// entry's screenshots are real renders of this code at its most complete.
// Staging fast-forwards seeded matches and arranges the decisive moment;
// nothing is drawn that the game itself cannot draw.

import { createMatch, runToEnd, runToTick } from './world.js';
import { playerById } from './ai.js';

function place(world, id, x, y, label) {
  const p = playerById(world.players, id);
  if (!p) return;
  p.x = x;
  p.y = y;
  p.target.x = x;
  p.target.y = y;
  p.facing = p.team === 'red' ? 0 : Math.PI;
  if (label) {
    p.action = label.charAt(0) + label.slice(1).toLowerCase();
    p.actionLabel = label;
    p.labelTimer = 1;
  } else {
    p.actionLabel = '';
    p.labelTimer = 0;
  }
}

function setTicker(world, lines) {
  world.ticker = lines.map((text) => ({ tick: world.tick, text }));
}

function baseUi() {
  return {
    formation: 'Balanced',
    difficulty: 'Pro',
    mode: '5v5',
    pressing: 55,
    tempo: 50,
    width: 50,
    focusedSlider: 'pressing',
    nextLabel: 'SHOOT',
    muted: false,
    charge: 0,
    sprintHeld: false,
    replay: false,
    hint: 'WASD move - J pass',
  };
}

// 1-cover: a 7v7 midfield duel at KALA 2-1 NUSA, 72'. Raka #9 sprints
// through the centre circle with the ball clear in front of him (trail
// showing), Bayu #9 closes in to tackle from the side, Dimas #8 has
// just played the pass, and support runners arrive on both flanks.
function stageCover(seed) {
  const world = createMatch({ mode: '7v7', seed, human: false });
  runToTick(world, 20);
  world.score.red = 2;
  world.score.blue = 1;
  world.goalLog = [
    { team: 'red', scorerId: 'red-9', tick: 23, minute: 34, penalty: false },
    { team: 'blue', scorerId: 'blue-9', tick: 37, minute: 55, penalty: false },
    { team: 'red', scorerId: 'red-10', tick: 44, minute: 66, penalty: false },
  ];
  world.tick = 48; // 48 ticks x 1.5 = 72' on the match clock
  world.tickTimer = 0;
  world.phase = 'play';
  world.banner = '';
  world.bannerTimer = 0;
  world.celebration = null;
  place(world, 'red-1', 150, 352, '');
  place(world, 'red-4', 360, 278, 'MOVE');
  place(world, 'red-5', 382, 432, '');
  place(world, 'red-8', 538, 250, 'PASS');
  place(world, 'red-10', 560, 462, 'SPRINT');
  place(world, 'red-9', 662, 338, 'SPRINT');
  place(world, 'red-11', 706, 474, 'MOVE');
  place(world, 'blue-1', 1146, 356, '');
  place(world, 'blue-4', 806, 386, '');
  place(world, 'blue-5', 964, 298, 'MOVE');
  place(world, 'blue-8', 892, 262, 'SPRINT');
  place(world, 'blue-10', 500, 478, 'MOVE');
  place(world, 'blue-9', 728, 294, 'TACKLE');
  place(world, 'blue-11', 824, 452, '');
  world.ball.owner = 'red-9';
  world.ball.x = 686;
  world.ball.y = 338;
  world.ball.z = 0;
  world.ball.trail = [
    { x: 584, y: 358 },
    { x: 612, y: 352 },
    { x: 640, y: 346 },
    { x: 662, y: 341 },
    { x: 678, y: 339 },
  ];
  world.stats.shots.red = 7;
  world.stats.shots.blue = 5;
  world.stats.shotsOnTarget.red = 4;
  world.stats.shotsOnTarget.blue = 3;
  world.stats.tacklesWon.red = 5;
  world.stats.tacklesWon.blue = 4;
  world.stats.fouls.red = 2;
  world.stats.fouls.blue = 3;
  world.stats.cards.red = 1;
  world.stats.cards.blue = 1;
  world.stats.possession.red = 13.5;
  world.stats.possession.blue = 10.5;
  setTicker(world, ['Bimo #10 SPRINT to support', 'Dimas #8 PASS to Raka #9', 'Raka #9 SPRINT - Bayu #9 TACKLE incoming']);
  const ui = baseUi();
  ui.mode = '7v7';
  return { world, screen: 'play', ui, visualTime: 12.4, confettiSteps: 0 };
}

// 2-goal: the ball is in the right-hand net, the banner names the
// scorer, confetti falls over the pitch (clipped clear of the HUD)
// and the four-sided crowd is on its feet.
function stageGoal(seed) {
  const world = createMatch({ mode: '7v7', seed, human: false });
  runToTick(world, 22);
  world.score.red = 2;
  world.score.blue = 0;
  world.goalLog = [
    { team: 'red', scorerId: 'red-9', tick: 15, minute: 22, penalty: false },
    { team: 'red', scorerId: 'red-9', tick: 41, minute: 61, penalty: false },
  ];
  world.lastScorer = 'red-9';
  world.tick = 41; // 61' on the match clock
  world.tickTimer = 0;
  world.phase = 'goal';
  world.goalTimer = 1.4;
  world.celebration = { team: 'red', t: 0.9 };
  world.banner = 'GOAL!';
  world.bannerTimer = 1.6;
  place(world, 'red-1', 150, 352, '');
  place(world, 'red-4', 620, 310, 'MOVE');
  place(world, 'red-5', 648, 428, '');
  place(world, 'red-8', 904, 262, 'SPRINT');
  place(world, 'red-10', 984, 438, 'PASS');
  place(world, 'red-9', 1078, 348, 'SHOOT');
  place(world, 'red-11', 992, 312, 'SPRINT');
  place(world, 'blue-1', 1150, 394, 'SPRINT');
  place(world, 'blue-4', 1036, 288, 'MOVE');
  place(world, 'blue-5', 1052, 430, '');
  place(world, 'blue-8', 972, 300, '');
  place(world, 'blue-10', 892, 452, '');
  place(world, 'blue-9', 730, 340, '');
  place(world, 'blue-11', 812, 268, 'MOVE');
  world.ball.owner = null;
  world.ball.x = 1190;
  world.ball.y = 337;
  world.ball.z = 10;
  world.ball.trail = [
    { x: 1096, y: 346 },
    { x: 1128, y: 343 },
    { x: 1158, y: 340 },
    { x: 1182, y: 338 },
  ];
  world.stats.shots.red = 5;
  world.stats.shots.blue = 2;
  world.stats.shotsOnTarget.red = 3;
  world.stats.shotsOnTarget.blue = 1;
  world.stats.tacklesWon.red = 3;
  world.stats.tacklesWon.blue = 2;
  world.stats.fouls.red = 1;
  world.stats.fouls.blue = 2;
  world.stats.possession.red = 11.8;
  world.stats.possession.blue = 8.7;
  setTicker(world, ['Dimas #8 PASS to Bimo #10', 'Bimo #10 PASS to Raka #9', 'Raka #9 SHOOT -> GOAL!']);
  const ui = baseUi();
  ui.mode = '7v7';
  // visualTime 20.87 puts the crowd's shared leap wave at its peak
  // (sin(7t) = 1), so the stands are caught at the top of their jump.
  return { world, screen: 'play', ui, visualTime: 20.87, confettiSteps: 30 };
}

// 3-tactics: the coach's board over a mini pitch showing the 7v7
// shape, with the Attacking formation preset applied to the sliders,
// the Legend difficulty and the 7v7 mode selected.
function stageTactics(seed) {
  const ui = baseUi();
  ui.formation = 'Attacking';
  ui.difficulty = 'Legend';
  ui.mode = '7v7';
  ui.pressing = 72;
  ui.tempo = 68;
  ui.width = 62;
  const world = createMatch({ mode: '7v7', seed, human: false, formation: 'Attacking', difficulty: 'Legend', pressing: 72, tempo: 68, width: 62 });
  // Lay both teams out in their shapes so the mini pitch reads as a
  // formation diagram: Kala pushed up in two lines, Nusa in a block.
  place(world, 'red-1', 140, 355, '');
  place(world, 'red-4', 430, 290, '');
  place(world, 'red-5', 430, 420, '');
  place(world, 'red-8', 600, 255, 'PASS');
  place(world, 'red-10', 600, 455, '');
  place(world, 'red-9', 770, 320, 'SPRINT');
  place(world, 'red-11', 770, 395, '');
  place(world, 'blue-1', 1140, 355, '');
  place(world, 'blue-4', 950, 300, 'TACKLE');
  place(world, 'blue-5', 950, 410, '');
  place(world, 'blue-8', 810, 260, '');
  place(world, 'blue-10', 810, 450, 'MOVE');
  place(world, 'blue-9', 692, 398, '');
  place(world, 'blue-11', 860, 355, '');
  world.ball.owner = 'red-8';
  world.ball.x = 616;
  world.ball.y = 255;
  world.ball.trail = [];
  return { world, screen: 'tactics', ui, visualTime: 3.2, confettiSteps: 0 };
}

// 4-result: a real seeded 7v7 match played to full time, teams back
// in their shapes under the result panel with its scorers and full
// statistics. Seeds are scanned deterministically for a Kala win with
// goals and fouls in it, so full time shows a decisive, eventful
// scoreline.
function stageResult(seed) {
  let world = null;
  let fallback = null;
  let decisive = null;
  for (let s = seed; s < seed + 80; s++) {
    const candidate = createMatch({ mode: '7v7', seed: s, human: false });
    runToEnd(candidate);
    const goals = candidate.score.red + candidate.score.blue;
    const fouls = candidate.stats.fouls.red + candidate.stats.fouls.blue;
    if (!decisive && goals >= 2 && candidate.winner !== 'draw') decisive = candidate;
    if (!fallback && candidate.winner === 'red' && goals >= 2) fallback = candidate;
    if (candidate.winner === 'red' && goals >= 2 && fouls >= 1) {
      world = candidate;
      break;
    }
  }
  if (!world) world = fallback || decisive;
  if (!world) {
    world = createMatch({ mode: '7v7', seed, human: false });
    runToEnd(world);
  }
  // Line the teams up again for the full-time picture.
  for (const p of world.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.target.x = p.homeX;
    p.target.y = p.homeY;
    p.actionLabel = '';
    p.labelTimer = 0;
    p.cardTimer = 0;
  }
  place(world, 'red-9', 600, 330, '');
  place(world, 'blue-9', 700, 380, '');
  place(world, 'red-10', 560, 424, '');
  place(world, 'blue-10', 730, 428, '');
  world.ball.owner = null;
  world.ball.x = 640;
  world.ball.y = 355;
  world.ball.z = 0;
  world.ball.trail = [];
  world.phase = 'result';
  const winnerText = world.winner === 'draw' ? 'FULL TIME - DRAW' : `FULL TIME - ${world.winner === 'red' ? 'KALA' : 'NUSA'} WIN`;
  setTicker(world, ['Raka #9 SHOOT -> GOAL!', 'FULL TIME', winnerText]);
  const ui = baseUi();
  ui.mode = '7v7';
  return { world, screen: 'result', ui, visualTime: 30.5, confettiSteps: 0 };
}

export function stageShot(name, seed) {
  switch (name) {
    case 'cover':
      return stageCover(seed);
    case 'goal':
      return stageGoal(seed);
    case 'tactics':
      return stageTactics(seed);
    case 'result':
      return stageResult(seed);
    default:
      return stageCover(seed);
  }
}
