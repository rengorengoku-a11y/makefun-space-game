// Keyboard and pointer input. Held keys give a steering direction; one-shot
// presses (start, pause, mute) are reported once and then forgotten; a click on
// the starfield sets an autopilot waypoint the ship flies to on its own.

import { KEYS } from './config.js';

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';

/** Wire up the listeners. `onWaypoint` receives world coordinates on a click. */
export function createInput(canvas, onWaypoint) {
  const held = new Set();
  const pressed = new Set();

  function codeOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    held.add(codeOf(event));
    pressed.add(codeOf(event));
    // Space scrolls the page and arrows move it: not while flying.
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(codeOf(event))) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(codeOf(event));
  });
  window.addEventListener('blur', () => {
    held.clear();
  });

  // A click on the canvas is a destination: the autopilot flies there.
  canvas.addEventListener('pointerdown', (event) => {
    if (typeof onWaypoint === 'function') onWaypoint(event.clientX, event.clientY);
  });

  function has(codes) {
    return codes.some((code) => held.has(code));
  }

  return {
    /** The steering the pilot is asking for right now. */
    read() {
      const turn = (has(KEYS.right) ? 1 : 0) - (has(KEYS.left) ? 1 : 0);
      return {
        thrust: has(KEYS.thrust),
        turn,
        brake: has(KEYS.brake),
        mine: has(KEYS.mine),
      };
    },

    /** The one-shot presses since the last call, as ACTION_* flags. */
    takePresses() {
      const found = new Set();
      if (KEYS.confirm.some((c) => pressed.has(c))) found.add(ACTION_CONFIRM);
      if (KEYS.pause.some((c) => pressed.has(c))) found.add(ACTION_PAUSE);
      if (KEYS.mute.some((c) => pressed.has(c))) found.add(ACTION_MUTE);
      pressed.clear();
      return found;
    },
  };
}
