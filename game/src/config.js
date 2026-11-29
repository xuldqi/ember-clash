// Ember Clash — every number the fight runs on, in one place.
//
// Units: times in seconds, distances in canvas pixels. The arena is a
// 1280x720 rooftop; both fighters stand on its floor at GROUND_Y. Nothing
// here is read at run time from anywhere else: tune the fight by editing
// this file alone.

// --- The arena -------------------------------------------------------------
export const W = 1280; // canvas width
export const H = 720; // canvas height
export const GROUND_Y = 604; // the rooftop floor fighters stand on
export const STEP = 1 / 60; // one fixed simulation step
export const ROUND_TIME = 60; // seconds on the clock each round
export const ROUNDS_TO_WIN = 2; // rounds to take the match (best of 3)

// Local record of match wins, so the title screen can count them.
export const BEST_KEY = 'ember-clash-wins';

// --- A fighter's body ------------------------------------------------------
// Feet at (x, y); facing 1 looks right, -1 looks left.
export const FIGHTER = {
  halfWidth: 34, // half the body's width, for hitboxes and pushing apart
  height: 158, // head to feet, for the body box
  walkSpeed: 270, // pixels per second
  jumpSpeed: 860, // launch speed, pixels per second
  gravity: 2500, // pull back down, pixels per second squared
  maxHp: 100,
  maxMeter: 100,
  specialCost: 50, // meter a special spends
};

// --- Moves -----------------------------------------------------------------
// One move's timing and effect, built by the helper below so the table
// stays readable: startup / active / recover in seconds, reach in pixels
// from the fighter's front edge, damage, hitstun and knockback. Punch is
// quick and short; kick is slower, longer and hits harder; the air kick is
// the one move that works off the ground.
function move(startup, active, recover, reach, damage, hitstun, knock, meter) {
  return { startup, active, recover, reach, damage, hitstun, knock, meter };
}
export const MOVES = {
  punch: move(0.07, 0.09, 0.13, 82, 6, 0.30, 140, 9),
  kick: move(0.13, 0.10, 0.22, 118, 10, 0.40, 260, 13),
  airkick: move(0.05, 0.16, 0.18, 96, 9, 0.36, 220, 12),
};

// The special: a fireball / wind slash that crosses the whole arena.
export const SPECIAL = { startup: 0.20, recover: 0.34, damage: 14, speed: 560, hitstun: 0.42, knock: 200 };

// --- Feel ------------------------------------------------------------------
export const BLOCK_CHIP = 1; // what a blocked hit still costs
export const HITSTOP = 0.055; // the freeze on a clean hit, to sell the impact
export const COMBO_WINDOW = 1.4; // seconds hits may chain inside to count up

// --- The two fighters ------------------------------------------------------
// Original characters, names and palettes of our own. Built by the helper
// so each fighter is one readable line: name, title, then the palette.
function fighter(name, title, main, dark, light, skin, cloth, accent, hair, projectile, projectileCore) {
  return { name, title, main, dark, light, skin, cloth, accent, hair, projectile, projectileCore };
}
export const FIGHTERS = [
  fighter('EMBER', 'the Ash Fist', '#ff5a2a', '#c22e12', '#ffb347', '#f2c094', '#7a1f0e', '#ffd23e', '#2b1608', '#ff7a1a', '#ffe27a'),
  fighter('GALE', 'the Storm Dancer', '#19b8c9', '#0d6e7d', '#7fe7f2', '#e8b98d', '#0b3d4a', '#b8f53d', '#12303a', '#2fd4e8', '#d8fbff'),
];
