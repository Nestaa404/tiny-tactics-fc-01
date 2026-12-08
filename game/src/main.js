// TINY TACTICS FC entry point: screen state machine (tactics, play,
// result, replay), the fixed-timestep match loop, input recording for
// replays, sound triggers, and the screenshot staging hook. The match
// itself lives in world.js; this file only drives and displays it.

import { STEP, VIEW_W, VIEW_H, FORMATION_PRESETS, DIFFICULTIES, MODE_ORDER } from './config.js';
import { createMatch, stepMatch, clockText, possessionPercent } from './world.js';
import {
  createVisualState, spawnConfetti, stepConfetti, drawConfetti, drawCrowd,
  drawPitch, drawFloodlights, drawGoals, drawPlayers, drawBall, drawBanner, drawNearStand,
  fullView, miniView,
} from './render.js';
import { drawScoreboard, drawTicker, drawPlayButtons, playButtons, drawTacticsPanel, drawMatchPlan, tacticsLayout, drawResult, resultButtons } from './hud.js';
import { createInput, hitButton } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const baseSeed = Number(params.get('seed') || 20261207);

const audio = createAudio();
const visual = createVisualState();

const ui = {
  formation: 'Balanced',
  difficulty: 'Pro',
  mode: params.get('mode') || '5v5',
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

let screen = 'tactics'; // tactics | play | result | replay
let world = null;
let previewWorld = null;
let matchSeed = baseSeed;
let rematches = 0;
let inputLog = [];
let replayWorld = null;
let finalWorld = null;
let lastMatch = null;
let celebrationSeen = false;
let statusCache = '';
const NEXT_CYCLE = ['SHOOT', 'PASS', 'CLEAR'];

function matchOptions(human) {
  return {
    mode: ui.mode,
    formation: ui.formation,
    difficulty: ui.difficulty,
    pressing: ui.pressing,
    tempo: ui.tempo,
    width: ui.width,
    seed: matchSeed,
    human,
  };
}

function refreshPreview() {
  previewWorld = createMatch(matchOptions(false));
}

function startMatch() {
  matchSeed = baseSeed + rematches * 7919;
  world = createMatch(matchOptions(true));
  inputLog = [];
  celebrationSeen = false;
  visual.confetti = [];
  screen = 'play';
  ui.replay = false;
  audio.play('whistle');
  updateStatus(true);
}

function finishToResult() {
  finalWorld = world;
  const poss = possessionPercent(world);
  lastMatch = {
    red: world.score.red,
    blue: world.score.blue,
    shots: `${world.stats.shots.red}-${world.stats.shots.blue}`,
    possession: poss.red,
    tackles: `${world.stats.tacklesWon.red}-${world.stats.tacklesWon.blue}`,
  };
  screen = 'result';
  updateStatus(true);
}

function startReplay() {
  if (!finalWorld || inputLog.length === 0) return;
  replayWorld = createMatch({ ...matchOptions(true), seed: finalWorld.seed });
  screen = 'replay';
  ui.replay = true;
  celebrationSeen = false;
  visual.confetti = [];
}

function exitReplay() {
  world = finalWorld;
  screen = 'result';
  ui.replay = false;
}

function cycleNext() {
  const i = NEXT_CYCLE.indexOf(ui.nextLabel);
  ui.nextLabel = NEXT_CYCLE[(i + 1) % NEXT_CYCLE.length];
  if (world) {
    world.override = ui.nextLabel.charAt(0) + ui.nextLabel.slice(1).toLowerCase();
  }
}

function updateStatus(force) {
  const w = screen === 'replay' ? replayWorld : world || previewWorld;
  if (!w) return;
  const text = `KALA ${w.score.red}, NUSA ${w.score.blue}, clock ${clockText(w)}, ${screen}`;
  if (force || text !== statusCache) {
    statusCache = text;
    statusEl.textContent = text;
  }
}

function drainEvents(w) {
  for (const event of w.events.splice(0, w.events.length)) audio.play(event);
}

function setSlider(id, value) {
  ui[id] = Math.min(100, Math.max(0, Math.round(value)));
  ui.focusedSlider = id;
  refreshPreview();
}

const input = createInput(canvas, {
  onFirstInteraction() {
    audio.unlock();
  },
  onPointerDown(x, y, inp) {
    if (shotName) return true;
    if (screen === 'tactics') {
      const layout = tacticsLayout();
      const fb = hitButton(layout.formations, x, y);
      if (fb) {
        // A formation is a preset: it also sets the coach sliders.
        ui.formation = fb.id.split(':')[1];
        const preset = FORMATION_PRESETS[ui.formation];
        if (preset) {
          ui.pressing = preset.pressing;
          ui.tempo = preset.tempo;
          ui.width = preset.width;
        }
        refreshPreview();
        return true;
      }
      const db = hitButton(layout.difficulties, x, y);
      if (db) {
        ui.difficulty = db.id.split(':')[1];
        refreshPreview();
        return true;
      }
      const mb = hitButton(layout.modes, x, y);
      if (mb) {
        ui.mode = mb.id.split(':')[1];
        refreshPreview();
        return true;
      }
      if (hitButton([layout.kickoff], x, y)) {
        startMatch();
        return true;
      }
      for (const s of layout.sliders) {
        if (x >= s.x - 8 && x <= s.x + s.w + 8 && y >= s.y - 22 && y <= s.y + 30) {
          inp.sliderDrag = s.id;
          setSlider(s.id, ((x - s.x) / s.w) * 100);
          return true;
        }
      }
      return true;
    }
    if (screen === 'play') {
      const b = hitButton(playButtons(world, ui), x, y);
      if (!b) return false;
      if (b.id === 'pass') inp.queuedActs.push('pass');
      else if (b.id === 'shoot') inp.beginCharge(performance.now());
      else if (b.id === 'sprint') inp.sprintHeld = true;
      else if (b.id === 'tackle') inp.queuedActs.push('tackle');
      else if (b.id === 'switch') inp.queuedActs.push('switch');
      else if (b.id === 'next') cycleNext();
      else if (b.id === 'pause') world.paused = !world.paused;
      else if (b.id === 'mute') {
        ui.muted = !ui.muted;
        audio.setMuted(ui.muted);
      } else if (b.id === 'tactics') {
        screen = 'tactics';
        refreshPreview();
      }
      return true;
    }
    if (screen === 'result') {
      const b = hitButton(resultButtons(), x, y);
      if (!b) return true;
      if (b.id === 'rematch') {
        rematches += 1;
        startMatch();
      } else if (b.id === 'replay') startReplay();
      else if (b.id === 'tactics') {
        screen = 'tactics';
        refreshPreview();
      }
      return true;
    }
    if (screen === 'replay') {
      exitReplay();
      return true;
    }
    return false;
  },
  onPointerUp(inp) {
    if (screen === 'play' && !inp.keys.has('shift')) inp.sprintHeld = false;
  },
  onSliderDrag(id, x) {
    const slider = tacticsLayout().sliders.find((s) => s.id === id);
    if (slider) setSlider(id, ((x - slider.x) / slider.w) * 100);
  },
  onKey(key) {
    if (shotName) return;
    if (screen === 'tactics') {
      if (['1', '2', '3', '4'].includes(key)) ui.mode = MODE_ORDER[Number(key) - 1];
      else if (key === 'd') {
        const i = DIFFICULTIES.indexOf(ui.difficulty);
        ui.difficulty = DIFFICULTIES[(i + 1) % DIFFICULTIES.length];
      }
      else if (key === '[' || key === ']') {
        const ids = ['pressing', 'tempo', 'width'];
        const i = ids.indexOf(ui.focusedSlider);
        ui.focusedSlider = ids[(i + (key === ']' ? 1 : ids.length - 1)) % ids.length];
        return;
      } else if (key === '+' || key === '=') setSlider(ui.focusedSlider, ui[ui.focusedSlider] + 5);
      else if (key === '-' || key === '_') setSlider(ui.focusedSlider, ui[ui.focusedSlider] - 5);
      else if (key === 'enter') startMatch();
      else return;
      refreshPreview();
      return;
    }
    if (screen === 'play') {
      if (key === 'p') world.paused = !world.paused;
      else if (key === 'r') startMatch();
      else if (key === 'm') {
        ui.muted = !ui.muted;
        audio.setMuted(ui.muted);
      } else if (key === 'n') cycleNext();
      return;
    }
    if (screen === 'result') {
      if (key === 'r' || key === 'enter') {
        rematches += 1;
        startMatch();
      }
      return;
    }
    if (screen === 'replay' && key === 'escape') exitReplay();
  },
});

function drawScene(w, mini) {
  const view = mini ? miniView(372, 84, 888) : fullView();
  if (!mini) drawCrowd(ctx, visual, !!w.celebration);
  drawPitch(ctx, view);
  if (!mini) drawFloodlights(ctx);
  drawGoals(ctx, view);
  drawPlayers(ctx, view, w);
  drawBall(ctx, view, w);
  if (!mini) drawNearStand(ctx, visual, !!w.celebration);
}

function render() {
  ctx.fillStyle = '#0d1830';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (screen === 'tactics') {
    drawScoreboard(ctx, previewWorld, ui);
    drawScene(previewWorld, true);
    drawTacticsPanel(ctx, ui);
    drawMatchPlan(ctx, ui, lastMatch);
    return;
  }
  const w = screen === 'replay' ? replayWorld : world;
  drawScene(w, false);
  drawScoreboard(ctx, w, ui);
  if (screen === 'result') {
    drawResult(ctx, w);
  } else {
    drawTicker(ctx, w);
    drawPlayButtons(ctx, w, ui);
  }
  drawConfetti(ctx, visual);
  drawBanner(ctx, w);
  if (w.paused && screen === 'play') {
    ctx.fillStyle = 'rgba(8,14,26,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED - press P to resume', 640, 360);
  }
}

let accumulator = 0;
let lastNow = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  const dtReal = Math.min(0.1, (now - lastNow) / 1000);
  lastNow = now;
  if (shotName) {
    render();
    window.__shotReady = true;
    return;
  }
  visual.time += dtReal;
  ui.charge = input.charge;
  ui.sprintHeld = input.sprintHeld;
  accumulator += dtReal;
  let steps = 0;
  while (accumulator >= STEP && steps < 5) {
    accumulator -= STEP;
    steps += 1;
    if (screen === 'play' && world) {
      const fi = input.frameInput(now);
      inputLog[world.frame] = fi;
      stepMatch(world, fi);
      drainEvents(world);
      if (world.phase === 'result') finishToResult();
    } else if (screen === 'replay' && replayWorld) {
      const fi = inputLog[replayWorld.frame] || { mx: 0, my: 0, aimX: 640, aimY: 355, sprint: false, acts: [] };
      stepMatch(replayWorld, fi);
      drainEvents(replayWorld);
      if (replayWorld.phase === 'result') exitReplay();
    }
  }
  const active = screen === 'replay' ? replayWorld : world;
  if (active && active.celebration && !celebrationSeen) {
    celebrationSeen = true;
    spawnConfetti(visual, 150);
  }
  if (active && !active.celebration) celebrationSeen = false;
  stepConfetti(visual, dtReal);
  updateStatus(false);
  render();
}

if (shotName) {
  const staged = stageShot(shotName, baseSeed);
  world = staged.world;
  previewWorld = staged.world;
  screen = staged.screen;
  Object.assign(ui, staged.ui);
  visual.time = staged.visualTime;
  if (staged.confettiSteps > 0) {
    spawnConfetti(visual, 280);
    for (let i = 0; i < staged.confettiSteps; i++) stepConfetti(visual, 1 / 60);
  }
} else {
  refreshPreview();
}

// Test hook: lets the headless playtest inspect and drive the real game.
window.__game = {
  get screen() {
    return screen;
  },
  get world() {
    return screen === 'replay' ? replayWorld : world || previewWorld;
  },
  startMatch,
  stepFrames(n) {
    for (let i = 0; i < n; i++) {
      if (screen === 'play' && world) {
        const fi = { mx: 0, my: 0, aimX: 1170, aimY: 355, sprint: false, acts: [] };
        inputLog[world.frame] = fi;
        stepMatch(world, fi);
        if (world.phase === 'result') finishToResult();
      }
    }
    render();
    return this.world;
  },
  queueAct(act) {
    input.queuedActs.push(act);
  },
  render,
};

requestAnimationFrame(frame);
