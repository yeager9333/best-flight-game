// Keyboard and mouse input. Held keys give pitch and roll; throttle keys and
// the mouse wheel move the throttle; one-shot presses (start, pause, mute) are
// queued as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_MISSION_1 = 8;
export const ACTION_MISSION_2 = 16;
export const ACTION_MISSION_3 = 32;

const PITCH_UP = new Set(['ArrowUp', 'KeyW']);
const PITCH_DOWN = new Set(['ArrowDown', 'KeyS']);
const ROLL_LEFT = new Set(['ArrowLeft', 'KeyA']);
const ROLL_RIGHT = new Set(['ArrowRight', 'KeyD']);
const THROTTLE_UP = new Set(['ShiftLeft', 'ShiftRight', 'KeyR']);
const THROTTLE_DOWN = new Set(['ControlLeft', 'ControlRight', 'KeyF']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(target) {
  const keys = new Set();
  let actions = 0;
  let throttle = 0.65;
  // Pointer steering: where the pointer sits relative to the canvas centre.
  let pointerX = 0;
  let pointerY = 0;
  let pointerActive = false;
  let pointerSeenAt = 0;

  function isCode(event, set) {
    return set.has(event.code);
  }

  window.addEventListener('keydown', (event) => {
    keys.add(event.code);
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (event.code === 'Digit1') {
      if (!event.repeat) actions |= ACTION_MISSION_1;
    } else if (event.code === 'Digit2') {
      if (!event.repeat) actions |= ACTION_MISSION_2;
    } else if (event.code === 'Digit3') {
      if (!event.repeat) actions |= ACTION_MISSION_3;
    } else if (PITCH_UP.has(event.code) || PITCH_DOWN.has(event.code) || ROLL_LEFT.has(event.code) || ROLL_RIGHT.has(event.code)) {
      // Flight keys only: fall through to preventDefault below.
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    keys.clear();
    pointerActive = false;
  });
  target.addEventListener('pointerdown', (event) => {
    pointerX = event.clientX / window.innerWidth - 0.5;
    pointerY = event.clientY / window.innerHeight - 0.5;
    pointerActive = true;
    pointerSeenAt = performance.now();
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointermove', (event) => {
    pointerX = event.clientX / window.innerWidth - 0.5;
    pointerY = event.clientY / window.innerHeight - 0.5;
    pointerActive = true;
    pointerSeenAt = performance.now();
  });
  target.addEventListener('wheel', (event) => {
    throttle = Math.min(1, Math.max(0, throttle - Math.sign(event.deltaY) * 0.05));
    event.preventDefault();
  }, { passive: false });

  function held(set) {
    for (const code of set) if (keys.has(code)) return true;
    return false;
  }

  return {
    /** The flight controls for this frame: pitch, roll and throttle. */
    controls(dt) {
      if (held(THROTTLE_UP)) throttle = Math.min(1, throttle + dt * 0.7);
      if (held(THROTTLE_DOWN)) throttle = Math.max(0, throttle - dt * 0.7);
      let pitch = 0;
      let roll = 0;
      if (held(PITCH_UP)) pitch += 1;
      if (held(PITCH_DOWN)) pitch -= 1;
      if (held(ROLL_LEFT)) roll -= 1;
      if (held(ROLL_RIGHT)) roll += 1;
      // Mouse steering takes over only while the pointer was moved recently
      // and no flight key is held, so the two never fight each other.
      if (pitch === 0 && roll === 0 && pointerActive && performance.now() - pointerSeenAt < 2500) {
        roll = Math.max(-1, Math.min(1, pointerX * 2.4));
        pitch = Math.max(-1, Math.min(1, -pointerY * 2.4));
      }
      return { pitch, roll, throttle };
    },
    setThrottle(value) {
      throttle = value;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
