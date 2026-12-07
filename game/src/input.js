// Keyboard and mouse control for TINY TACTICS FC. Movement keys drive the
// active red player, the mouse aims passes and shots, and every control
// also exists as a clickable HUD button so a mouse-only coach can play.
// Input is sampled once per fixed physics frame, which is what makes a
// recorded match replayable frame for frame.

import { VIEW_W, VIEW_H } from './config.js';

export function createInput(canvas, handlers) {
  const input = {
    keys: new Set(),
    mouse: { x: VIEW_W / 2, y: VIEW_H / 2, down: false },
    queuedActs: [],
    charge: 0,
    charging: false,
    chargeStart: 0,
    sprintHeld: false,
    sliderDrag: null,
  };

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW_W,
      y: ((event.clientY - rect.top) / rect.height) * VIEW_H,
    };
  }

  function beginCharge(now) {
    if (!input.charging) {
      input.charging = true;
      input.chargeStart = now;
      input.charge = 0;
    }
  }

  function releaseCharge(now) {
    if (!input.charging) return;
    input.charging = false;
    const held = (now - input.chargeStart) / 1000;
    const power = Math.min(1, 0.25 + held / 0.75);
    input.queuedActs.push(`shoot:${power.toFixed(2)}`);
    input.charge = 0;
  }

  canvas.addEventListener('mousemove', (event) => {
    const p = toLogical(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    if (input.sliderDrag) handlers.onSliderDrag(input.sliderDrag, p.x, p.y);
  });

  canvas.addEventListener('mousedown', (event) => {
    const p = toLogical(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.down = true;
    handlers.onFirstInteraction();
    const handled = handlers.onPointerDown(p.x, p.y, input);
    if (!handled) {
      // A click on the pitch itself is a pass toward that spot.
      input.queuedActs.push('pass');
    }
  });

  window.addEventListener('mouseup', (event) => {
    input.mouse.down = false;
    input.sliderDrag = null;
    handlers.onPointerUp(input);
    releaseCharge(event.timeStamp);
  });

  window.addEventListener('keydown', (event) => {
    handlers.onFirstInteraction();
    const key = event.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(key)) event.preventDefault();
    if (event.repeat) return;
    input.keys.add(key);
    if (key === 'j') input.queuedActs.push('pass');
    if (key === 'l') input.queuedActs.push('tackle');
    if (key === 'q' || key === 'tab') input.queuedActs.push('switch');
    if (key === 'k' || key === ' ') beginCharge(event.timeStamp);
    if (key === 'shift') input.sprintHeld = true;
    handlers.onKey(key, input);
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    input.keys.delete(key);
    if (key === 'k' || key === ' ') releaseCharge(event.timeStamp);
    if (key === 'shift') input.sprintHeld = false;
  });

  // The frame input handed to the simulation: a movement vector, the aim
  // point, sprint state, and any one-shot actions pressed since last frame.
  input.frameInput = (now) => {
    let mx = 0;
    let my = 0;
    if (input.keys.has('a') || input.keys.has('arrowleft')) mx -= 1;
    if (input.keys.has('d') || input.keys.has('arrowright')) mx += 1;
    if (input.keys.has('w') || input.keys.has('arrowup')) my -= 1;
    if (input.keys.has('s') || input.keys.has('arrowdown')) my += 1;
    if (input.charging) input.charge = Math.min(1, 0.25 + (now - input.chargeStart) / 750);
    const frame = {
      mx,
      my,
      aimX: input.mouse.x,
      aimY: input.mouse.y,
      sprint: input.sprintHeld,
      acts: input.queuedActs.splice(0, input.queuedActs.length),
    };
    return frame;
  };

  input.beginCharge = beginCharge;
  input.releaseCharge = releaseCharge;
  return input;
}

// Whether a point falls inside a button rectangle from the HUD layout.
export function hitButton(buttons, x, y) {
  for (const b of buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}
