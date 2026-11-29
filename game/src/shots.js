// The screenshot scenes behind ?shot=start|play|special|end.
//
// Each one plays the real rules forward from a fresh match for a fixed
// number of steps, steered by a simple autopilot — close in, attack in
// range, block sometimes, fire the special when the meter is full — so every
// frame is what a real game looks like, and the same seed always gives the
// same frame.
import { STEP } from './config.js';
import { EVENT_HIT } from './world.js';
import { SCREEN_MATCH_END, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

// The autopilot's input for one fighter this step.
function autopilot(world, index, skill) {
  const state = world.state;
  const me = state.fighters[index];
  const foe = state.fighters[1 - index];
  const held = {};
  const pressed = {};
  if (state.phase !== 'fight') return { held, pressed };
  const dist = Math.abs(foe.x - me.x);
  const toward = foe.x > me.x ? 'right' : 'left';
  const r = world.random.next.bind(world.random);

  if (me.state === 'hit' || me.state === 'ko' || me.state === 'win') return { held, pressed };
  if (me.state === 'block') {
    // Hold the guard a beat, then let go.
    if (r() < 0.75) {
      held.block = true;
      return { held, pressed };
    }
  }
  // Occasionally duck into a block when the foe is winding up.
  if ((foe.state === 'punch' || foe.state === 'kick' || foe.state === 'special') && dist < 190 && r() < skill.block) {
    held.block = true;
    return { held, pressed };
  }
  if (me.meter >= 50 && dist > 240 && r() < 0.5) {
    pressed.special = true;
    return { held, pressed };
  }
  if (dist > 120) {
    held[toward] = true;
    if (r() < 0.02) pressed.jump = true;
    return { held, pressed };
  }
  // In range: throw hands. The passive pilot (skill 0) never attacks.
  if (skill.attack > 0) {
    const roll = r();
    if (dist < 95 && roll < skill.attack * 0.55) pressed.punch = true;
    else if (roll < skill.attack) pressed.kick = true;
    else if (me.meter >= 50 && roll < skill.attack + 0.25) pressed.special = true;
  }
  return { held, pressed };
}

// Three pilot temperaments: one that hunts, one that stands still, one that guards.
const AGGRESSIVE = { attack: 0.5, block: 0.3 };
const PASSIVE = { attack: 0, block: 0 };
const DEFENSIVE = { attack: 0.18, block: 0.55 };

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * - start: the title screen over two fighters squaring off.
 * - play: mid-fight, stopped just after a hit lands so the spark is visible.
 * - special: a fireball crossing the arena.
 * - end: the match-end screen with a winner.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'special' && name !== 'end') {
    // Title: let the intro settle so both fighters stand ready.
    for (let i = 0; i < 70; i += 1) world.step(STEP, [{}, {}]);
    return { screen: SCREEN_TITLE };
  }

  if (name === 'play') {
    // Fight until a clean hit lands, then a few frames more: the spark is fresh.
    for (let i = 0; i < 60 * 20; i += 1) {
      const a = autopilot(world, 0, AGGRESSIVE);
      const b = autopilot(world, 1, DEFENSIVE);
      const events = world.step(STEP, [a, b]);
      if (events & EVENT_HIT) {
        for (let j = 0; j < 4; j += 1) world.step(STEP, [{}, {}]);
        break;
      }
      if (world.state.phase !== 'fight' && world.state.phase !== 'intro') break;
    }
    return { screen: SCREEN_PLAY };
  }

  if (name === 'special') {
    // Fight until Ember's meter is full, then walk clear of Gale, fire the
    // special, and freeze the frame with the fireball crossing the arena.
    // Gale stays passive so the startup is never interrupted.
    for (let i = 0; i < 60 * 60; i += 1) {
      const a = autopilot(world, 0, AGGRESSIVE);
      const b = autopilot(world, 1, PASSIVE);
      world.step(STEP, [a, b]);
      if (world.state.fighters[0].meter >= 50) break;
      if (world.state.phase === 'matchEnd') break;
    }
    if (world.state.phase === 'fight' && world.state.fighters[0].meter >= 50) {
      // Back off until there is open arena between the fighters.
      for (let i = 0; i < 60 * 4; i += 1) {
        const me = world.state.fighters[0];
        const foe = world.state.fighters[1];
        if (Math.abs(foe.x - me.x) > 430) break;
        const away = foe.x > me.x ? 'left' : 'right';
        world.step(STEP, [{ held: { [away]: true }, pressed: {} }, {}]);
        if (world.state.phase !== 'fight') break;
      }
      // Fire, then let the fireball travel a short way: clearly mid-flight,
      // well short of Gale.
      world.step(STEP, [{ held: {}, pressed: { special: true } }, {}]);
      for (let j = 0; j < 22; j += 1) world.step(STEP, [{}, {}]);
    }
    return { screen: SCREEN_PLAY };
  }

  // end: Ember batters a passive Gale until the match is won.
  for (let i = 0; i < 60 * 120 && world.state.phase !== 'matchEnd'; i += 1) {
    const a = autopilot(world, 0, AGGRESSIVE);
    const b = autopilot(world, 1, PASSIVE);
    world.step(STEP, [a, b]);
  }
  if (world.state.phase !== 'matchEnd') world.forceMatchEnd(0);
  return { screen: SCREEN_MATCH_END };
}
