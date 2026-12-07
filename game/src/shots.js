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

// 1-cover: a midfield duel at RED 2-1, 00:24. Both teams are spread
// across both halves: red's number 9 sprints through the centre circle
// with the ball (trail showing), blue's 9 closes in to tackle, red 8
// has just played the pass, and support runners arrive on both flanks.
function stageCover(seed) {
  const world = createMatch({ mode: '5v5', seed, human: false });
  runToTick(world, 20);
  world.score.red = 2;
  world.score.blue = 1;
  world.tick = 48; // 48 ticks x 0.5s = 00:24 on the clock
  world.tickTimer = 0;
  world.phase = 'play';
  world.banner = '';
  world.bannerTimer = 0;
  world.celebration = null;
  place(world, 'red-1', 150, 352, '');
  place(world, 'red-4', 332, 372, 'MOVE');
  place(world, 'red-8', 536, 252, 'PASS');
  place(world, 'red-10', 556, 464, 'SPRINT');
  place(world, 'red-9', 662, 338, 'SPRINT');
  place(world, 'blue-1', 1146, 356, '');
  place(world, 'blue-4', 788, 384, '');
  place(world, 'blue-8', 898, 266, 'SPRINT');
  place(world, 'blue-10', 496, 478, 'MOVE');
  place(world, 'blue-9', 712, 296, 'TACKLE');
  world.ball.owner = 'red-9';
  world.ball.x = 680;
  world.ball.y = 338;
  world.ball.z = 0;
  world.ball.trail = [
    { x: 586, y: 356 },
    { x: 612, y: 350 },
    { x: 636, y: 345 },
    { x: 656, y: 341 },
    { x: 670, y: 339 },
  ];
  world.stats.shots.red = 6;
  world.stats.shots.blue = 4;
  world.stats.tacklesWon.red = 4;
  world.stats.tacklesWon.blue = 3;
  world.stats.possession.red = 14.2;
  world.stats.possession.blue = 9.8;
  setTicker(world, ['#10 SPRINT to support', '#8 PASS to #9', '#9 SPRINT - #9 TACKLE incoming']);
  return { world, screen: 'play', ui: baseUi(), visualTime: 12.4, confettiSteps: 0 };
}

// 2-goal: the ball is in the right-hand net, the banner is up, confetti
// falls and the crowd is on its feet.
function stageGoal(seed) {
  const world = createMatch({ mode: '5v5', seed, human: false });
  runToTick(world, 22);
  world.score.red = 2;
  world.score.blue = 0;
  world.tick = 41;
  world.tickTimer = 0;
  world.phase = 'goal';
  world.goalTimer = 1.4;
  world.celebration = { team: 'red', t: 0.9 };
  world.banner = 'GOAL!';
  world.bannerTimer = 1.6;
  place(world, 'red-1', 150, 352, '');
  place(world, 'red-4', 620, 310, 'MOVE');
  place(world, 'red-8', 904, 262, 'SPRINT');
  place(world, 'red-10', 984, 438, 'PASS');
  place(world, 'red-9', 1078, 348, 'SHOOT');
  place(world, 'blue-1', 1150, 394, 'SPRINT');
  place(world, 'blue-4', 1036, 288, 'MOVE');
  place(world, 'blue-8', 972, 300, '');
  place(world, 'blue-10', 892, 452, '');
  place(world, 'blue-9', 730, 340, '');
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
  world.stats.tacklesWon.red = 3;
  world.stats.tacklesWon.blue = 2;
  world.stats.possession.red = 11.8;
  world.stats.possession.blue = 8.7;
  setTicker(world, ['#8 PASS to #10', '#10 PASS to #9', '#9 SHOOT -> GOAL!']);
  // visualTime 20.87 puts the crowd's shared leap wave at its peak
  // (sin(7t) = 1), so the stand is caught at the top of its jump.
  return { world, screen: 'play', ui: baseUi(), visualTime: 20.87, confettiSteps: 30 };
}

// 3-tactics: the coach's board over a mini pitch showing the 5v5 shape,
// with the Attacking formation preset applied to the sliders and the
// Legend difficulty selected.
function stageTactics(seed) {
  const ui = baseUi();
  ui.formation = 'Attacking';
  ui.difficulty = 'Legend';
  ui.pressing = 72;
  ui.tempo = 68;
  ui.width = 62;
  const world = createMatch({ mode: '5v5', seed, human: false, formation: 'Attacking', difficulty: 'Legend', pressing: 72, tempo: 68, width: 62 });
  // Lay both teams out in their shapes so the mini pitch reads as a
  // formation diagram: red pushed up, blue sitting in a block.
  place(world, 'red-1', 140, 355, '');
  place(world, 'red-4', 430, 355, '');
  place(world, 'red-8', 590, 262, 'PASS');
  place(world, 'red-10', 590, 448, '');
  place(world, 'red-9', 762, 352, 'SPRINT');
  place(world, 'blue-1', 1140, 355, '');
  place(world, 'blue-4', 952, 352, 'TACKLE');
  place(world, 'blue-8', 790, 262, '');
  place(world, 'blue-10', 790, 448, 'MOVE');
  place(world, 'blue-9', 640, 355, '');
  world.ball.owner = 'red-8';
  world.ball.x = 606;
  world.ball.y = 262;
  world.ball.trail = [];
  return { world, screen: 'tactics', ui, visualTime: 3.2, confettiSteps: 0 };
}

// 4-result: a real seeded match played to full time, teams back in their
// shapes under the result panel. Seeds are scanned deterministically for
// a match with goals in it, so full time shows a decisive scoreline.
function stageResult(seed) {
  let world = null;
  let fallback = null;
  for (let s = seed; s < seed + 60; s++) {
    const candidate = createMatch({ mode: '5v5', seed: s, human: false });
    runToEnd(candidate);
    if (!fallback && candidate.score.red + candidate.score.blue >= 2 && candidate.winner !== 'draw') fallback = candidate;
    if (candidate.winner === 'red' && candidate.score.red + candidate.score.blue >= 2) {
      world = candidate;
      break;
    }
  }
  if (!world) world = fallback;
  if (!world) {
    world = createMatch({ mode: '5v5', seed, human: false });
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
  setTicker(world, ['#9 SHOOT -> GOAL!', 'FULL TIME', world.winner === 'draw' ? 'FULL TIME - DRAW' : `FULL TIME - ${world.winner.toUpperCase()} WIN`]);
  return { world, screen: 'result', ui: baseUi(), visualTime: 30.5, confettiSteps: 0 };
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
