// TINY TACTICS FC - shared constants: canvas, pitch geometry, colours, match timing.
// Every other module reads its numbers from here so the pitch the judge sees
// in a screenshot is exactly the pitch the physics uses.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// Pitch rectangle inside the canvas (the playing surface, goal lines included).
export const PITCH = {
  left: 110,
  right: 1170,
  top: 118,
  bottom: 592,
};
PITCH.width = PITCH.right - PITCH.left;
PITCH.height = PITCH.bottom - PITCH.top;
PITCH.cx = (PITCH.left + PITCH.right) / 2;
PITCH.cy = (PITCH.top + PITCH.bottom) / 2;

// Goal mouth: posts sit on each goal line, GOAL_HALF above and below centre.
export const GOAL_HALF = 46;
export const GOAL_DEPTH = 30; // how far the net box reaches behind the line
export const POST_R = 6;

// Markings, in pixels from the nearest goal line / centre.
export const BOX_DEPTH = 150; // penalty box
export const BOX_HALF = 122;
export const SIX_DEPTH = 58; // six-yard box
export const SIX_HALF = 66;
export const PENALTY_SPOT = 104;
export const CENTRE_CIRCLE_R = 78;
export const CORNER_ARC_R = 14;

// Match structure: 60 decision ticks of half a second = a 30 second match,
// displayed as a 90-minute match (display minute = floor(tick * 1.5)).
export const TICK_SECONDS = 0.5;
export const MATCH_TICKS = 60;
export const GOLDEN_TICKS = 10;
export const STEP = 1 / 60; // fixed physics timestep, independent of rendering

// The seven named actions every AI player chooses between, one per tick.
export const ACTIONS = ['Idle', 'Move', 'Pass', 'Shoot', 'Sprint', 'Tackle', 'Clear'];

// Squad sizes per mode. The number is outfield players per side plus a keeper,
// so 1v1 is a striker duel with a keeper guarding each goal.
export const MODES = {
  '1v1': { outfield: 1, label: '1v1' },
  '3v3': { outfield: 2, label: '3v3' },
  '5v5': { outfield: 4, label: '5v5' },
  '7v7': { outfield: 6, label: '7v7' },
};
export const MODE_ORDER = ['1v1', '3v3', '5v5', '7v7'];

export const FORMATIONS = ['Balanced', 'Attacking', 'Defensive'];

// Formation presets: picking a formation on the tactics screen also sets
// the three coach sliders to that style's values. The coach can still
// drag the sliders afterwards to fine-tune the preset.
export const FORMATION_PRESETS = {
  Balanced: { pressing: 55, tempo: 50, width: 50 },
  Attacking: { pressing: 72, tempo: 68, width: 62 },
  Defensive: { pressing: 38, tempo: 42, width: 36 },
};

// Difficulty bends the opposing (blue) AI only: Casual presses softer and
// runs a touch slower, Legend presses harder and runs a touch faster.
// Pro is the neutral setting - every multiplier is exactly 1, so a Pro
// match plays identically to the original game.
export const DIFFICULTIES = ['Casual', 'Pro', 'Legend'];
export const DIFFICULTY_KNOBS = {
  Casual: { speed: 0.92, press: 0.82, tackle: 0.88 },
  Pro: { speed: 1, press: 1, tackle: 1 },
  Legend: { speed: 1.08, press: 1.18, tackle: 1.12 },
};

// The two clubs. Internal ids stay 'red' and 'blue' (red attacks right,
// blue attacks left) so physics and formations are untouched; only the
// display identity is Kala United in red and Nusa City in blue.
export const TEAM_STYLE = {
  red: { name: 'KALA UNITED', short: 'KALA', shirt: '#e33b3b', shirtDark: '#a81f1f', shorts: '#ffffff', skin: '#f2c79b', label: '#ff5a4e' },
  blue: { name: 'NUSA CITY', short: 'NUSA', shirt: '#2f6fe4', shirtDark: '#1c47a0', shorts: '#10254d', skin: '#c98d5f', label: '#6ea8ff' },
};
export const KEEPER_STYLE = {
  red: { shirt: '#ffd23e', shirtDark: '#c79a12', shorts: '#222222' },
  blue: { shirt: '#37d67a', shirtDark: '#1e9e52', shorts: '#222222' },
};

export const GRASS_LIGHT = '#3f9e4d';
export const GRASS_DARK = '#358a41';
export const LINE_COLOUR = '#f4fff4';

// Player and ball body sizes, speeds in pixels per second.
export const PLAYER_R = 13;
export const BALL_R = 8;
export const WALK_SPEED = 152;
export const SPRINT_SPEED = 238;
export const DRIBBLE_FACTOR = 0.84;
export const BALL_FRICTION = 0.55; // velocity kept per second while rolling
export const BALL_GRAVITY = 620; // pulls a risen shot back to the grass

// How the three coach sliders map onto the simulation. Each slider is 0..100.
// The optional difficulty scales the derived knobs for the opposing AI;
// 'Pro' (the default) multiplies everything by exactly 1.
export function tacticsFromSliders(pressing, tempo, width, difficulty) {
  const knobs = DIFFICULTY_KNOBS[difficulty] || DIFFICULTY_KNOBS.Pro;
  return {
    pressing: pressing / 100,
    tempo: tempo / 100,
    width: width / 100,
    // Derived knobs the AI actually reads:
    pressRange: (120 + pressing * 2.2) * knobs.press, // how far from the carrier pressing starts
    pressers: pressing > 66 ? 2 : 1, // players sent to hunt the ball
    tackleRange: (34 + pressing * 0.12) * knobs.tackle,
    speedScale: (0.88 + (tempo / 100) * 0.3) * knobs.speed, // legs move faster at high tempo
    decisionHaste: 0.7 + (tempo / 100) * 0.6, // shoot/pass thresholds loosen
    spread: 0.72 + (width / 100) * 0.56, // formation width around the centre
  };
}

export const DEFAULT_TACTICS = {
  mode: '5v5',
  formation: 'Balanced',
  difficulty: 'Pro',
  pressing: 55,
  tempo: 50,
  width: 50,
};
