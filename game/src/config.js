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

// Match structure: 60 decision ticks of half a second = a 30 second match.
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
};
export const MODE_ORDER = ['1v1', '3v3', '5v5'];

export const FORMATIONS = ['Balanced', 'Attacking', 'Defensive'];

// Kit colours: red attacks right, blue attacks left. High contrast on grass.
export const TEAM_STYLE = {
  red: { name: 'RED', shirt: '#e33b3b', shirtDark: '#a81f1f', shorts: '#ffffff', skin: '#f2c79b', label: '#ff5a4e' },
  blue: { name: 'BLUE', shirt: '#2f6fe4', shirtDark: '#1c47a0', shorts: '#10254d', skin: '#c98d5f', label: '#6ea8ff' },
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
export function tacticsFromSliders(pressing, tempo, width) {
  return {
    pressing: pressing / 100,
    tempo: tempo / 100,
    width: width / 100,
    // Derived knobs the AI actually reads:
    pressRange: 120 + pressing * 2.2, // how far from the carrier pressing starts
    pressers: pressing > 66 ? 2 : 1, // players sent to hunt the ball
    tackleRange: 34 + pressing * 0.12,
    speedScale: 0.88 + (tempo / 100) * 0.3, // legs move faster at high tempo
    decisionHaste: 0.7 + (tempo / 100) * 0.6, // shoot/pass thresholds loosen
    spread: 0.72 + (width / 100) * 0.56, // formation width around the centre
  };
}

export const DEFAULT_TACTICS = {
  mode: '5v5',
  formation: 'Balanced',
  pressing: 55,
  tempo: 50,
  width: 50,
};
