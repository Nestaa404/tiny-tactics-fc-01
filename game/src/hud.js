// Heads-up display for TINY TACTICS FC: the scoreboard and clock, the
// decision ticker, live statistics, clickable control buttons, the
// coach's tactics screen with formation choices and sliders, and the
// full-time result screen. Button rectangles are defined here once and
// shared with the input module, so what is drawn is exactly what clicks.

import { VIEW_W, MODE_ORDER, FORMATIONS, DIFFICULTIES, TEAM_STYLE } from './config.js';
import { clockText, possessionPercent } from './world.js';

function panel(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill || 'rgba(10,18,32,0.88)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function button(ctx, rect, label, active, colour) {
  ctx.fillStyle = active ? colour || '#1f7a3d' : '#22344f';
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fill();
  ctx.strokeStyle = active ? '#ffffff' : 'rgba(255,255,255,0.5)';
  ctx.lineWidth = active ? 2.4 : 1.4;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${rect.font || 17}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
}

// ---- Play screen layout ----------------------------------------------------

export function playButtons(world, ui) {
  const y = 668;
  const h = 40;
  return [
    { id: 'pass', x: 24, y, w: 118, h, label: 'PASS' },
    { id: 'shoot', x: 150, y, w: 118, h, label: 'SHOOT' },
    { id: 'sprint', x: 276, y, w: 118, h, label: 'SPRINT' },
    { id: 'tackle', x: 402, y, w: 118, h, label: 'TACKLE' },
    { id: 'switch', x: 528, y, w: 118, h, label: 'SWITCH' },
    { id: 'next', x: 654, y, w: 196, h, label: `NEXT: ${ui.nextLabel}` },
    { id: 'pause', x: 858, y, w: 104, h, label: world.paused ? 'RESUME' : 'PAUSE' },
    { id: 'mute', x: 970, y, w: 104, h, label: ui.muted ? 'SOUND ON' : 'MUTE' },
    { id: 'tactics', x: 1082, y, w: 174, h, label: 'TACTICS' },
  ];
}

export function drawScoreboard(ctx, world, ui) {
  panel(ctx, 0, 0, VIEW_W, 62, '#0d1830');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '900 25px Arial, sans-serif';
  ctx.fillText('TINY TACTICS FC', 22, 24);
  ctx.fillStyle = '#9fc0e8';
  ctx.font = '700 13px Arial, sans-serif';
  ctx.fillText('30-second tactical soccer', 23, 46);
  // The big scoreboard: teams, score, clock, mode.
  panel(ctx, 372, 6, 536, 50, '#16283f');
  ctx.textAlign = 'center';
  ctx.font = '900 30px Arial, sans-serif';
  ctx.fillStyle = TEAM_STYLE.red.label;
  ctx.fillText('RED', 452, 32);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px Arial, sans-serif';
  ctx.fillText(`${world.score.red} - ${world.score.blue}`, 560, 32);
  ctx.fillStyle = TEAM_STYLE.blue.label;
  ctx.font = '900 30px Arial, sans-serif';
  ctx.fillText('BLUE', 668, 32);
  ctx.fillStyle = '#0d1830';
  ctx.beginPath();
  ctx.roundRect(724, 12, 96, 38, 6);
  ctx.fill();
  ctx.fillStyle = '#ffe14d';
  ctx.font = '900 27px Arial, sans-serif';
  ctx.fillText(clockText(world), 772, 32);
  ctx.fillStyle = '#cfe3ff';
  ctx.font = '900 17px Arial, sans-serif';
  ctx.fillText(world.mode, 856, 32);
  if (world.goldenGoal && world.phase !== 'result') {
    ctx.fillStyle = '#ffd23e';
    ctx.font = '900 14px Arial, sans-serif';
    ctx.fillText('GOLDEN GOAL', 856, 50);
  }
  if (ui.replay) {
    ctx.fillStyle = '#ff5a4e';
    ctx.font = '900 16px Arial, sans-serif';
    ctx.fillText('REPLAY', 856, 50);
  }
  // Team stamina averages on the right.
  const avg = (team) => {
    const ps = world.players.filter((p) => p.team === team);
    return Math.round(ps.reduce((s, p) => s + p.stamina, 0) / ps.length);
  };
  ctx.textAlign = 'left';
  ctx.font = '700 13px Arial, sans-serif';
  ctx.fillStyle = '#cfe3ff';
  ctx.fillText('TEAM STAMINA', 950, 16);
  ctx.fillStyle = '#2a3f5e';
  ctx.fillRect(950, 24, 130, 9);
  ctx.fillRect(950, 38, 130, 9);
  ctx.fillStyle = TEAM_STYLE.red.shirt;
  ctx.fillRect(950, 24, (130 * avg('red')) / 100, 9);
  ctx.fillStyle = TEAM_STYLE.blue.shirt;
  ctx.fillRect(950, 38, (130 * avg('blue')) / 100, 9);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 13px Arial, sans-serif';
  ctx.fillText(`${avg('red')}`, 1086, 29);
  ctx.fillText(`${avg('blue')}`, 1086, 43);
  ctx.fillStyle = '#9fc0e8';
  ctx.font = '700 12px Arial, sans-serif';
  ctx.fillText(ui.hint || 'WASD move - J pass - hold K shoot', 1120, 32);
}

// The last three decisions, in large type, plus live statistics.
export function drawTicker(ctx, world) {
  panel(ctx, 24, 612, 1232, 52, 'rgba(8,14,26,0.92)');
  const last = world.ticker.slice(-3);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  // The DECISIONS tag sits in its own left column, vertically centred, so
  // the three entries can use larger type (16.5px) with clear padding
  // inside the same 52px panel - readable when a screenshot shrinks.
  ctx.fillStyle = '#ffd23e';
  ctx.font = '900 12.5px Arial, sans-serif';
  ctx.fillText('DECISIONS', 40, 639);
  ctx.font = '800 16.5px Arial, sans-serif';
  last.forEach((entry, i) => {
    ctx.fillStyle = i === last.length - 1 ? '#ffffff' : '#a9c4e4';
    // Uppercase at draw time: no descenders, so the larger type stays
    // inside the panel and reads cleanly when the image shrinks.
    ctx.fillText(entry.text.toUpperCase(), 132, 625 + i * 14);
  });
  const poss = possessionPercent(world);
  ctx.font = '900 14px Arial, sans-serif';
  ctx.fillStyle = '#cfe3ff';
  ctx.fillText(`SHOTS  ${world.stats.shots.red}-${world.stats.shots.blue}`, 900, 625);
  ctx.fillText(`POSSESSION  ${poss.red}%`, 900, 639);
  ctx.fillText(`TACKLES WON  ${world.stats.tacklesWon.red}-${world.stats.tacklesWon.blue}`, 900, 653);
}

export function drawPlayButtons(ctx, world, ui) {
  for (const b of playButtons(world, ui)) {
    const active = (b.id === 'sprint' && ui.sprintHeld) || (b.id === 'next' && world.override);
    button(ctx, b, b.label, active, b.id === 'next' ? '#8a6d1f' : undefined);
    if (b.id === 'shoot' && ui.charge > 0) {
      ctx.fillStyle = '#ffd23e';
      ctx.fillRect(b.x + 4, b.y + b.h - 8, (b.w - 8) * ui.charge, 4);
    }
  }
}

// ---- Tactics screen --------------------------------------------------------

export function tacticsLayout() {
  return {
    formations: FORMATIONS.map((name, i) => ({ id: `formation:${name}`, x: 24 + i * 104, y: 152, w: 98, h: 36, label: name.toUpperCase(), font: 13 })),
    sliders: [
      { id: 'pressing', label: 'PRESSING', x: 24, y: 238, w: 296, h: 26 },
      { id: 'tempo', label: 'TEMPO', x: 24, y: 298, w: 296, h: 26 },
      { id: 'width', label: 'WIDTH', x: 24, y: 358, w: 296, h: 26 },
    ],
    difficulties: DIFFICULTIES.map((name, i) => ({ id: `difficulty:${name}`, x: 24 + i * 104, y: 416, w: 98, h: 38, label: name.toUpperCase(), font: 14 })),
    modes: MODE_ORDER.map((name, i) => ({ id: `mode:${name}`, x: 24 + i * 104, y: 472, w: 98, h: 40, label: name, font: 19 })),
    kickoff: { id: 'kickoff', x: 24, y: 524, w: 296, h: 52, label: 'KICK OFF', font: 26 },
  };
}

function drawSlider(ctx, slider, value, focused) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 16px Arial, sans-serif';
  ctx.fillText(slider.label, slider.x, slider.y - 8);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(String(Math.round(value)), slider.x + slider.w, slider.y - 8);
  ctx.fillStyle = '#22344f';
  ctx.beginPath();
  ctx.roundRect(slider.x, slider.y + 4, slider.w, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#37d67a';
  ctx.beginPath();
  ctx.roundRect(slider.x, slider.y + 4, (slider.w * value) / 100, 12, 6);
  ctx.fill();
  const kx = slider.x + (slider.w * value) / 100;
  ctx.fillStyle = focused ? '#ffe14d' : '#ffffff';
  ctx.beginPath();
  ctx.arc(kx, slider.y + 10, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0d1830';
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function drawTacticsPanel(ctx, ui) {
  const layout = tacticsLayout();
  panel(ctx, 10, 70, 324, 620, 'rgba(10,18,32,0.96)');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '900 26px Arial, sans-serif';
  ctx.fillText("COACH'S TACTICS", 24, 96);
  ctx.fillStyle = '#cfe3ff';
  ctx.font = '700 13.5px Arial, sans-serif';
  ctx.fillText('Shape the team before kickoff.', 24, 118);
  ctx.fillText('A formation preset sets the sliders.', 24, 134);
  for (const b of layout.formations) button(ctx, b, b.label, ui.formation === b.label.charAt(0) + b.label.slice(1).toLowerCase(), '#1f7a3d');
  for (const s of layout.sliders) drawSlider(ctx, s, ui[s.id], ui.focusedSlider === s.id);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fc0e8';
  ctx.font = '700 12.5px Arial, sans-serif';
  ctx.fillText('Drag sliders, or [ ] select and + / - adjust.', 24, 392);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 16px Arial, sans-serif';
  ctx.fillText('DIFFICULTY', 24, 406);
  for (const b of layout.difficulties) button(ctx, b, b.label, ui.difficulty === b.label.charAt(0) + b.label.slice(1).toLowerCase(), '#8a6d1f');
  for (const b of layout.modes) button(ctx, b, b.label, ui.mode === b.label, '#1f7a3d');
  button(ctx, layout.kickoff, layout.kickoff.label, true, '#1f9d4d');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#cfe3ff';
  ctx.font = '700 13px Arial, sans-serif';
  const help = [
    'Move: WASD / arrows    Aim: mouse',
    'Pass: J or click       Shoot: hold K / Space',
    'Sprint: Shift          Tackle: L',
    'Switch: Q / Tab        Pause: P    Restart: R',
    'Difficulty (D) bends the BLUE AI.',
    'AI picks 1 of 7 actions every 0.5s:',
    'Idle Move Pass Shoot Sprint Tackle Clear',
  ];
  help.forEach((line, i) => ctx.fillText(line, 24, 592 + i * 15));
}

// Right-hand match plan: what the sliders mean, in bars a coach can read.
export function drawMatchPlan(ctx, ui, lastMatch) {
  panel(ctx, 372, 540, 888, 168, 'rgba(10,18,32,0.94)');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '900 20px Arial, sans-serif';
  ctx.fillText('MATCH PLAN', 392, 562);
  const bars = [
    ['PRESS', ui.pressing],
    ['TEMPO', ui.tempo],
    ['WIDTH', ui.width],
    ['ATTACK', ui.formation === 'Attacking' ? 82 : ui.formation === 'Defensive' ? 34 : 58],
  ];
  bars.forEach(([label, value], i) => {
    const x = 392 + i * 148;
    ctx.fillStyle = '#cfe3ff';
    ctx.font = '900 13px Arial, sans-serif';
    ctx.fillText(label, x, 590);
    ctx.fillStyle = '#22344f';
    ctx.fillRect(x, 598, 126, 11);
    ctx.fillStyle = '#37d67a';
    ctx.fillRect(x, 598, (126 * value) / 100, 11);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(Math.round(value)), x + 104, 590);
  });
  ctx.fillStyle = '#cfe3ff';
  ctx.font = '700 14px Arial, sans-serif';
  ctx.fillText('AI ACTIONS EVERY TICK:  IDLE  MOVE  PASS  SHOOT  SPRINT  TACKLE  CLEAR', 392, 632);
  ctx.fillText(`FORMATION: ${ui.formation.toUpperCase()}   DIFFICULTY: ${(ui.difficulty || 'Pro').toUpperCase()}   MODE: ${ui.mode}   MATCH: 60 TICKS x 0.5s`, 392, 656);
  if (lastMatch) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = '900 15px Arial, sans-serif';
    ctx.fillText(`LAST MATCH: RED ${lastMatch.red}-${lastMatch.blue} BLUE - SHOTS ${lastMatch.shots} - POSSESSION ${lastMatch.possession}% - TACKLES WON ${lastMatch.tackles}`, 392, 682);
  } else {
    ctx.fillStyle = '#9fc0e8';
    ctx.fillText('Tied at 30s? GOLDEN GOAL: next goal wins. Still tied after 5s: a draw.', 392, 682);
  }
}

// ---- Result screen ---------------------------------------------------------

export function resultButtons() {
  return [
    { id: 'rematch', x: 330, y: 616, w: 190, h: 50, label: 'REMATCH', font: 20 },
    { id: 'replay', x: 540, y: 616, w: 200, h: 50, label: 'WATCH REPLAY', font: 19 },
    { id: 'tactics', x: 760, y: 616, w: 190, h: 50, label: 'TACTICS', font: 20 },
  ];
}

export function drawResult(ctx, world) {
  panel(ctx, 290, 448, 700, 240, '#0a1424');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '900 30px Arial, sans-serif';
  ctx.fillText('FULL TIME', 640, 478);
  ctx.font = '900 58px Arial, sans-serif';
  ctx.fillStyle = TEAM_STYLE.red.label;
  ctx.fillText('RED', 452, 522);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${world.score.red} - ${world.score.blue}`, 640, 522);
  ctx.fillStyle = TEAM_STYLE.blue.label;
  ctx.fillText('BLUE', 828, 522);
  const poss = possessionPercent(world);
  ctx.font = '700 17px Arial, sans-serif';
  ctx.fillStyle = '#cfe3ff';
  ctx.fillText(
    world.winner === 'draw' ? 'A DRAW - honours even' : world.winner === 'red' ? 'RED WIN - the coach got it right!' : 'BLUE WIN - change the plan and go again',
    640,
    560,
  );
  ctx.font = '900 16px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`SHOTS ${world.stats.shots.red}-${world.stats.shots.blue}    POSSESSION ${poss.red}%    TACKLES WON ${world.stats.tacklesWon.red}-${world.stats.tacklesWon.blue}`, 640, 588);
  for (const b of resultButtons()) button(ctx, b, b.label, b.id === 'rematch', '#1f9d4d');
}
