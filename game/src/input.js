// Keyboard input for two players on one keyboard, plus the shared menu keys.
//
//   P1 — A/D move, W jump, S block, F punch, G kick, H special.
//   P2 — arrows move / jump / block, K punch, L kick, ; (semicolon) special.
//   Both — Enter or click confirms, P or Esc pauses, R rematches, M mutes.
//
// The world reads two things per fighter each step: what is held down right
// now, and what was pressed since the last step (each press is consumed
// once, so a tap is never read twice and never lost between frames).

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

// Build a DOM-code -> action table from [code, action] pairs.
function bindingTable(pairs) {
  return Object.fromEntries(pairs);
}

// One binding table per player: DOM key code -> the action it means.
const BINDINGS = {
  p1: bindingTable([
    ['KeyA', 'left'],
    ['KeyD', 'right'],
    ['KeyW', 'jump'],
    ['KeyS', 'block'],
    ['KeyF', 'punch'],
    ['KeyG', 'kick'],
    ['KeyH', 'special'],
  ]),
  p2: bindingTable([
    ['ArrowLeft', 'left'],
    ['ArrowRight', 'right'],
    ['ArrowUp', 'jump'],
    ['ArrowDown', 'block'],
    ['KeyK', 'punch'],
    ['KeyL', 'kick'],
    ['Semicolon', 'special'],
  ]),
};

// Menu keys: DOM code -> the queued action. Only the confirm keys also
// swallow the browser's default behaviour (space scrolls the page).
const MENU_KEYS = {
  Enter: ACTION_CONFIRM,
  Space: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyR: ACTION_RESTART,
  KeyM: ACTION_MUTE,
};

export function createInput(canvas) {
  // action -> true while the key is down, per player.
  const down = { p1: {}, p2: {} };
  // action -> true once, until the world consumes it, per player.
  const edges = { p1: {}, p2: {} };
  // Menu actions queued since the last read.
  let queued = 0;

  // Which player and action a key code belongs to, or null for a menu key.
  function lookup(code) {
    if (code in BINDINGS.p1) return { player: 'p1', action: BINDINGS.p1[code] };
    if (code in BINDINGS.p2) return { player: 'p2', action: BINDINGS.p2[code] };
    return null;
  }

  function onKeyDown(event) {
    const mapped = lookup(event.code);
    if (mapped) {
      // A fresh press (not a held-key repeat) is an edge the world consumes.
      if (!down[mapped.player][mapped.action]) edges[mapped.player][mapped.action] = true;
      down[mapped.player][mapped.action] = true;
      event.preventDefault();
      return;
    }
    const action = MENU_KEYS[event.code];
    if (action === undefined) return;
    queued |= action;
    if (action === ACTION_CONFIRM) event.preventDefault();
  }

  function onKeyUp(event) {
    const mapped = lookup(event.code);
    if (mapped) down[mapped.player][mapped.action] = false;
  }

  function onPointer(event) {
    event.preventDefault();
    queued |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointer);

  return {
    // What one player ('p1' | 'p2') is holding down right now.
    heldFor(player) {
      return down[player];
    },
    // Edge-triggered presses since the last call; each is consumed once.
    takePresses(player) {
      const out = edges[player];
      edges[player] = {};
      return out;
    },
    // Menu actions queued since the last call; each is consumed once.
    takeActions() {
      const out = queued;
      queued = 0;
      return out;
    },
  };
}
