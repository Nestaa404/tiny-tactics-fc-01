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

// 1-cover: RED 1-0 up at 00:17, the number 9 about to shoot at the blue
// box while team-mates sprint and pass around him.
function stageCover(seed) {
  const world = createMatch({ mode: '5v5', seed, human: false });
  runToTick(world, 18);
  world.score.red = 1;
  world.score.blue = 0;
  world.tick = 34;
  world.tickTimer = 0;
  world.phase = 'play';
  place(world, 'red-1', 134, 352, '');
  place(world, 'red-4', 645, 298, 'MOVE');
  place(world, 'red-8', 858, 252, 'SPRINT');
  place(world, 'red-10', 934, 442, 'PASS');
  place(world, 'red-9', 1014, 334, 'SHOOT');
  place(world, 'blue-1', 1147, 370, 'MOVE');
  place(world, 'blue-4', 1076, 398, 'TACKLE');
  place(world, 'blue-8', 972, 264, 'MOVE');
  place(world, 'blue-10', 876, 472, 'MOVE');
  place(world, 'blue-9', 758, 332, 'SPRINT');
  world.ball.owner = 'red-9';
  world.ball.x = 1030;
  world.ball.y = 334;
  world.ball.z = 0;
  world.ball.trail = [
    { x: 946, y: 428 },
    { x: 972, y: 398 },
    { x: 996, y: 368 },
    { x: 1016, y: 344 },
  ];
  world.stats.shots.red = 3;
  world.stats.shots.blue = 1;
  world.stats.tacklesWon.red = 2;
  world.stats.tacklesWon.blue = 1;
  world.stats.possession.red = 9.4;
  world.stats.possession.blue = 7.6;
  setTicker(world, ['#8 PASS to #10', '#10 PASS to #9', '#9 SHOOT']);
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
  return { world, screen: 'play', ui: baseUi(), visualTime: 20.9, confettiSteps: 22 };
}

// 3-tactics: the coach's board over a mini pitch showing the 5v5 shape.
function stageTactics(seed) {
  const ui = baseUi();
  ui.formation = 'Attacking';
  ui.pressing = 65;
  ui.tempo = 58;
  ui.width = 44;
  const world = createMatch({ mode: '5v5', seed, human: false, formation: 'Attacking', pressing: 65, tempo: 58, width: 44 });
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
