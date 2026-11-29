// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there.
//
// The game moves between four screens: title, play, paused and match end.
//
//   ?seed=N fixes the fight's randomness.
//   ?shot=start|play|special|end (with &seed=N) stages that scene instead of
//   running the loop, paints it twice and sets window.__shotReady, so a
//   screenshot driver knows the frame is settled.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BLOCK, EVENT_HIT, EVENT_KO, EVENT_MATCH_END, EVENT_SPECIAL } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_MATCH_END, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

// Stage one screenshot scene, paint it twice (so canvas state settles) and
// tell the screenshot driver it is ready.
function runShot(name) {
  const scene = stageShot(name, world);
  // Debug hook for the screenshot driver: what the staged scene actually is.
  window.__shotState = {
    shot: name,
    screen: scene.screen,
    phase: world.state.phase,
    round: world.state.round,
    hp: world.state.fighters.map((f) => f.hp),
    roundsWon: world.state.fighters.map((f) => f.roundsWon),
    matchWinner: world.state.matchWinner,
    projectiles: world.state.projectiles.length,
    announce: world.state.announce,
  };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  // The line screen readers announce; also the only text the game speaks.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    audio.unlock();
    world.reset();
    screen = SCREEN_PLAY;
    audio.bell();
    announce('Round 1. Ember versus Gale. Fight!');
  }

  // Menu keys: mute, rematch, confirm, pause — in that order, one per frame.
  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_MATCH_END)) {
      startMatch();
      return;
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_MATCH_END) startMatch();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  // One fixed step of the fight, plus its sound and announcements.
  function step() {
    if (screen !== SCREEN_PLAY) return;
    const inputs = [0, 1].map((i) => ({
      held: input.heldFor(i === 0 ? 'p1' : 'p2'),
      pressed: input.takePresses(i === 0 ? 'p1' : 'p2'),
    }));
    const events = world.step(STEP, inputs);
    const state = world.state;
    if (events & EVENT_HIT) {
      audio.punch();
      const loser = state.fighters.find((f) => f.state === 'hit' || f.state === 'ko');
      if (loser) announce(`${loser.index === 0 ? 'Ember' : 'Gale'} takes a hit.`);
    }
    if (events & EVENT_BLOCK) audio.block();
    if (events & EVENT_SPECIAL) audio.special();
    if (events & EVENT_KO) {
      audio.ko();
      announce('K.O.!');
    }
    if (events & EVENT_MATCH_END) {
      screen = SCREEN_MATCH_END;
      audio.win();
      const winner = state.fighters[state.matchWinner];
      announce(`${winner.index === 0 ? 'Ember' : 'Gale'} wins the match. Press Enter for a rematch.`);
      try {
        const key = BEST_KEY;
        const wins = Number.parseInt(window.localStorage.getItem(key) ?? '0', 10) || 0;
        window.localStorage.setItem(key, String(wins + 1));
      } catch {
        // Storage can be off: the count then lasts this visit only.
      }
    } else if (state.phase === 'roundEnd' && state.matchWinner < 0) {
      announce(state.announce);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      // The title screen idles the world so the fighters sway; the match-end
      // screen keeps the embers drifting.
      if (screen === SCREEN_TITLE || screen === SCREEN_MATCH_END) {
        world.step(STEP, [{}, {}]);
      }
    }
    renderer.draw(world.state, screen);
  }

  // Leaving the tab pauses a running fight rather than letting the timer run out unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Clash. Two players, one keyboard. Press Enter or click to fight.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
