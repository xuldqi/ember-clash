// Ember Clash — the fight itself: two fighters, physics, moves, rounds and effects.
//
// Everything here is pure state advanced in fixed 1/60 s steps; rendering and
// input live in their own modules, and shots.js steers it with an autopilot.
// Nothing here touches the DOM, the canvas or the clock, so the same steps
// always play the same fight from the same seed.
//
// Shape of the code: the world is one state object; each step runs the
// fighters through their state handlers, then the projectiles and the
// particles, then the round and match rules. Small helpers (settle, clamp,
// damp) keep the repeated one-liners in one place.
import {
  FIGHTER, FIGHTERS, GROUND_Y, H, MOVES, ROUND_TIME, ROUNDS_TO_WIN, SPECIAL,
  BLOCK_CHIP, COMBO_WINDOW, HITSTOP, W,
} from './config.js';

// What one step reports to the main loop, as a bit mask.
export const EVENT_HIT = 1;
export const EVENT_BLOCK = 2;
export const EVENT_KO = 4;
export const EVENT_ROUND_END = 8;
export const EVENT_MATCH_END = 16;
export const EVENT_SPECIAL = 32;

// Attack states are named after their moves.
const ATTACK_STATES = { punch: 'punch', kick: 'kick', airkick: 'airkick' };

// --- Small helpers -----------------------------------------------------------

// Clamp v into [lo, hi].
function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// Decay a velocity toward zero: v *= max(0, 1 - k).
function damp(v, k) {
  return v * Math.max(0, 1 - k);
}

// Put a fighter in a state, restarting its clock.
function settle(f, s) {
  f.state = s;
  f.stateT = 0;
}

// Turn a fighter to face the foe, when it is free to turn.
function faceFoe(f, foe) {
  f.facing = foe.x >= f.x ? 1 : -1;
}

// One fighter, fresh: on their mark, facing the foe, full health, no meter.
function makeFighter(index) {
  return {
    index,
    def: FIGHTERS[index],
    x: index === 0 ? W * 0.32 : W * 0.68,
    y: GROUND_Y,
    vx: 0, vy: 0,
    onGround: true,
    facing: index === 0 ? 1 : -1,
    hp: FIGHTER.maxHp,
    meter: 0,
    roundsWon: 0,
    state: 'idle', // idle | walk | jump | block | punch | kick | airkick | special | hit | ko | win
    stateT: 0, // seconds in this state
    attack: null, // the move in progress, if any
    attackHit: false, // whether it has already landed
    blocking: false,
    combo: 0, comboT: 0, // the chain the fighter is dealing, and its window
    lastHitAt: -99, // world time of the fighter's last landed hit
    walkPhase: 0, // the walk cycle, for the renderer
  };
}

export function createWorld(random) {
  const state = {
    fighters: [], // the two fighters, filled in by resetMatch
    projectiles: [], // live fireballs
    particles: [], // sparks, dust and embers
    numbers: [], // floating damage numbers drifting up
    round: 1, // first round
    phase: 'intro', // intro | fight | roundEnd | matchEnd
    phaseT: 0, // seconds in this phase
    timer: ROUND_TIME, // seconds left in the round
    time: 0, // world time, in (slowed) seconds
    winner: -1, // the round's winner, a fighter index, or -1 for a draw
    matchWinner: -1, // the match's winner, or -1 while it is undecided
    announce: 'ROUND 1', // the centre-screen banner
    announceT: 0, // seconds the banner stays up
    hitstop: 0, // the freeze after a clean hit
    slowmo: 0, // the slow motion after a KO
    shake: 0, // screen shake, in pixels
    flash: 0, // the white hit flash, in seconds
    introDone: false, // whether the opening banner has played
  };

  // Raise the shake to at least n pixels (never lower it).
  function shakeAtLeast(n) {
    if (state.shake < n) state.shake = n;
  }

  // --- Match and round setup ---------------------------------------------

  // Clear the arena's transient lists between rounds and matches.
  function clearArena() {
    state.projectiles = [];
    state.particles = [];
    state.numbers = [];
  }

  function resetMatch() {
    state.fighters = [makeFighter(0), makeFighter(1)];
    clearArena();
    state.round = 1;
    state.matchWinner = -1;
    startRound();
  }

  // One fighter back to their mark, fresh for the round.
  function resetFighter(fighter) {
    fighter.x = fighter.index === 0 ? W * 0.32 : W * 0.68;
    fighter.y = GROUND_Y;
    fighter.vx = 0;
    fighter.vy = 0;
    fighter.onGround = true;
    fighter.facing = fighter.index === 0 ? 1 : -1;
    fighter.hp = FIGHTER.maxHp;
    // Meter does not carry between rounds: every round starts empty.
    fighter.meter = 0;
    settle(fighter, 'idle');
    fighter.attack = null;
    fighter.attackHit = false;
    fighter.blocking = false;
    fighter.combo = 0;
    fighter.comboT = 0;
  }

  function startRound() {
    for (const fighter of state.fighters) resetFighter(fighter);
    // Only the fireballs are cleared between rounds: the embers from the
    // round-end celebration drift on into the next round's intro.
    state.projectiles = [];
    state.timer = ROUND_TIME;
    state.phase = 'intro';
    state.phaseT = 0;
    state.winner = -1;
    state.announce = `ROUND ${state.round}`;
    state.announceT = 1.1;
    state.hitstop = 0;
    state.slowmo = 0;
    state.shake = 0;
    state.flash = 0;
  }

  // --- Effects ---------------------------------------------------------------

  function addParticles(x, y, count, colors, speed, size, kind) {
    for (let i = 0; i < count; i += 1) {
      // Random draws stay in the original order (angle, speed, life, size,
      // colour) so a seeded run sheds exactly the same particles.
      const angle = random.range(0, Math.PI * 2);
      const velocity = random.range(speed * 0.3, speed);
      const life = random.range(0.25, 0.6);
      const radius = random.range(size * 0.5, size);
      const tint = colors[Math.floor(random.next() * colors.length)];
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - speed * 0.25,
        life,
        maxLife: 0.6,
        size: radius,
        color: tint,
        kind: kind ?? 'spark',
      });
    }
  }

  function addNumber(x, y, text, color) {
    state.numbers.push({ x, y, text, color, life: 0.8, maxLife: 0.8 });
  }

  // --- Hitboxes ---------------------------------------------------------------

  // A box from its edges, the shape every hit test works with.
  function box(x0, y0, x1, y1) {
    return { x0, y0, x1, y1 };
  }

  function bodyBox(fighter) {
    return box(
      fighter.x - FIGHTER.halfWidth, fighter.y - FIGHTER.height,
      fighter.x + FIGHTER.halfWidth, fighter.y,
    );
  }

  // The strike's box: from the fighter's front edge out to the move's reach,
  // across the chest-to-knee band where a body can be.
  function attackBox(fighter, move) {
    const front = fighter.x + fighter.facing * FIGHTER.halfWidth;
    const far = front + fighter.facing * move.reach;
    return box(
      Math.min(front, far), fighter.y - 132,
      Math.max(front, far), fighter.y - 24,
    );
  }

  function boxesOverlap(first, second) {
    return first.x0 < second.x1 && first.x1 > second.x0
      && first.y0 < second.y1 && first.y1 > second.y0;
  }

  function gainMeter(f, amount) {
    f.meter = Math.min(FIGHTER.maxMeter, f.meter + amount);
  }

  // --- Landing a hit ----------------------------------------------------------

  // Is the defender's guard up against this attacker? Only on the ground,
  // in the block state, facing the blow.
  function isGuarded(defender, attacker) {
    return defender.blocking && defender.onGround
      && defender.state === 'block'
      && Math.sign(defender.facing) === -Math.sign(attacker.facing);
  }

  // Apply one landed strike. Returns the events it raises.
  function applyHit(attacker, defender, move, damage, isProjectile) {
    const hitX = defender.x - defender.facing * 20;
    const hitY = defender.y - 110;
    if (isGuarded(defender, attacker)) {
      defender.hp = Math.max(0, defender.hp - BLOCK_CHIP);
      defender.vx = -defender.facing * 90;
      addParticles(hitX, hitY, 8, ['#cfe8ff', '#ffffff', '#8fd0ff'], 260, 4, 'spark');
      addNumber(hitX, hitY - 30, 'BLOCK', '#9fd8ff');
      gainMeter(defender, 4);
      shakeAtLeast(3);
      return EVENT_BLOCK;
    }
    defender.hp = Math.max(0, defender.hp - damage);
    settle(defender, 'hit');
    defender.hitstun = move.hitstun;
    defender.attack = null;
    defender.vx = -defender.facing * move.knock * (isProjectile ? 0.7 : 1);
    if (!defender.onGround) defender.vy = -160;
    gainMeter(attacker, move.meter ?? 10);
    gainMeter(defender, 5);
    // Combos: hits chained inside the window count up.
    if (state.time - attacker.lastHitAt < COMBO_WINDOW) attacker.combo += 1;
    else attacker.combo = 1;
    attacker.comboT = COMBO_WINDOW;
    attacker.lastHitAt = state.time;
    addParticles(hitX, hitY, 16, ['#ffd23e', '#ff7a1a', '#ffffff'], 420, 5, 'spark');
    addParticles(hitX, hitY + 20, 6, ['#8a8f98', '#6b7280'], 140, 7, 'dust');
    addNumber(hitX, hitY - 34, `-${damage}`, '#ffffff');
    if (attacker.combo >= 2) addNumber(attacker.x, attacker.y - 190, `${attacker.combo} HITS!`, '#ffd23e');
    state.hitstop = HITSTOP;
    shakeAtLeast(7);
    state.flash = 0.12;
    if (defender.hp <= 0) {
      settle(defender, 'ko');
      defender.vx = -defender.facing * 320;
      state.slowmo = 0.9;
      state.shake = 14;
      addParticles(defender.x, defender.y - 80, 30, ['#ffd23e', '#ff5a2a', '#ffffff'], 520, 6, 'spark');
      return EVENT_HIT | EVENT_KO;
    }
    return EVENT_HIT;
  }

  // Begin a strike: freeze in place, mark the move, start its clock.
  function beginAttack(f, name) {
    const move = MOVES[name];
    settle(f, ATTACK_STATES[name]);
    f.attack = name;
    f.attackHit = false;
    f.vx = 0;
    return move;
  }

  // Fire the special's projectile from the fighter's hands.
  function launchProjectile(f) {
    const px = f.x + f.facing * 56;
    const py = f.y - 108;
    state.projectiles.push({
      x: px, y: py,
      vx: f.facing * SPECIAL.speed, owner: f.index,
      color: f.def.projectile, core: f.def.projectileCore,
      life: 2.2,
    });
    addParticles(px, py, 10, [f.def.projectile, '#ffffff'], 300, 4, 'spark');
  }

  // --- One fighter's step -------------------------------------------------------

  // The per-state handlers. Each returns the events its step raises (0 when none).

  function handleHit(f) {
    if (f.stateT >= (f.hitstun ?? 0.3)) settle(f, 'idle');
    return 0;
  }

  function handleAttack(f, foe) {
    const move = f.attack === 'special' ? null : MOVES[f.attack];
    const total = f.attack === 'special'
      ? SPECIAL.startup + SPECIAL.recover
      : move.startup + move.active + move.recover;
    if (f.attack === 'special' && !f.attackHit && f.stateT >= SPECIAL.startup) {
      f.attackHit = true;
      launchProjectile(f);
      return EVENT_SPECIAL;
    }
    if (move && !f.attackHit && f.stateT >= move.startup && f.stateT < move.startup + move.active) {
      if (boxesOverlap(attackBox(f, move), bodyBox(foe))) {
        f.attackHit = true;
        return applyHit(f, foe, move, move.damage, false);
      }
    }
    if (f.stateT >= total) {
      settle(f, f.onGround ? 'idle' : 'jump');
      f.attack = null;
    }
    return 0;
  }

  function handleJump(f, pressed) {
    // The air kick is the one air move.
    if (pressed.kick && !f.attackHit) {
      beginAttack(f, 'airkick');
      return 0;
    }
    if (f.onGround) settle(f, 'idle');
    return 0;
  }

  function handleGround(f, held, pressed) {
    const wantBlock = !!held.block;
    const moveDir = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    if (wantBlock && f.onGround) {
      settle(f, 'block');
      f.blocking = true;
      f.vx = 0;
      return 0;
    }
    f.blocking = false;
    if (pressed.jump && f.onGround) {
      settle(f, 'jump');
      f.vy = -FIGHTER.jumpSpeed;
      f.onGround = false;
      addParticles(f.x, f.y, 6, ['#8a8f98', '#aab0b8'], 120, 6, 'dust');
    } else if (pressed.punch) {
      beginAttack(f, 'punch');
    } else if (pressed.kick) {
      beginAttack(f, 'kick');
    } else if (pressed.special && f.meter >= FIGHTER.specialCost) {
      f.meter -= FIGHTER.specialCost;
      settle(f, 'special');
      f.attack = 'special';
      f.attackHit = false;
      f.vx = 0;
      return EVENT_SPECIAL;
    } else if (moveDir !== 0) {
      // Walking (and idling) do not restart the state clock: the original
      // code leaves stateT running here, and the renderer reads it for the
      // headband and scarf wave, so resetting it would freeze the wave.
      f.state = 'walk';
      f.vx = moveDir * FIGHTER.walkSpeed;
    } else {
      f.state = 'idle';
      f.vx = 0;
    }
    return 0;
  }

  function updateFighter(f, foe, input, dt) {
    const held = input.held ?? {};
    const pressed = input.pressed ?? {};
    f.stateT += dt;
    if (f.comboT > 0) {
      f.comboT -= dt;
      if (f.comboT <= 0) f.combo = 0;
    }

    const attacking = f.state === 'punch' || f.state === 'kick' || f.state === 'airkick' || f.state === 'special';
    // Face the foe whenever free to turn.
    if (!attacking && f.state !== 'hit' && f.state !== 'ko') faceFoe(f, foe);

    // Dispatch on state; fallen and celebrating fighters run no handler.
    let event = 0;
    if (f.state === 'ko' || f.state === 'win') {
      // Only physics.
    } else if (f.state === 'hit') {
      event = handleHit(f);
    } else if (attacking) {
      event = handleAttack(f, foe);
    } else if (f.state === 'jump') {
      event = handleJump(f, pressed);
    } else {
      event = handleGround(f, held, pressed);
    }
    // An air kick starts with no physics step: the original jump branch
    // returned from the fighter update as soon as the kick began, so the
    // fighter does not move that step. stateT is 0 only on the step the
    // kick starts (beginAttack resets it), which is exactly that step.
    if (f.state === 'airkick' && f.stateT === 0) return 0;
    if (event !== 0) return event;

    // Physics: gravity, the ground, the arena walls.
    if (!f.onGround) f.vy += FIGHTER.gravity * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.y >= GROUND_Y) {
      if (!f.onGround && f.vy > 500) addParticles(f.x, GROUND_Y, 8, ['#8a8f98', '#aab0b8'], 150, 6, 'dust');
      f.y = GROUND_Y; f.vy = 0; f.onGround = true;
    }
    f.x = clamp(f.x, 56, W - 56);
    // Friction on the ground when not walking; the walk cycle advances here too.
    if (f.onGround && f.state !== 'walk') f.vx = damp(f.vx, dt * 10);
    if (f.state === 'walk') f.walkPhase += dt * 11;
    return 0;
  }

  // --- Projectiles and particles -------------------------------------------------

  function updateProjectiles(dt) {
    let events = 0;
    for (const p of state.projectiles) {
      p.x += p.vx * dt;
      p.life -= dt;
      // Sparks trailing off the fireball.
      if (random.next() < 0.6) {
        state.particles.push({
          x: p.x - Math.sign(p.vx) * 14, y: p.y + random.range(-12, 12),
          vx: -p.vx * 0.08, vy: random.range(-30, 30),
          life: 0.3, maxLife: 0.3, size: random.range(2, 5),
          color: p.color, kind: 'spark',
        });
      }
      const foe = state.fighters[1 - p.owner];
      const hitBox = box(p.x - 22, p.y - 22, p.x + 22, p.y + 22);
      if (foe.state !== 'ko' && boxesOverlap(hitBox, bodyBox(foe))) {
        const owner = state.fighters[p.owner];
        events |= applyHit(owner, foe, { ...SPECIAL, meter: 8 }, SPECIAL.damage, true);
        addParticles(p.x, p.y, 18, [p.color, '#ffffff', '#ffd23e'], 460, 5, 'spark');
        p.life = 0;
      }
    }
    // Fireballs cancel each other out.
    for (let i = 0; i < state.projectiles.length; i += 1) {
      for (let j = i + 1; j < state.projectiles.length; j += 1) {
        const a = state.projectiles[i];
        const b = state.projectiles[j];
        if (a.owner !== b.owner && Math.abs(a.x - b.x) < 40 && Math.abs(a.y - b.y) < 40) {
          addParticles((a.x + b.x) / 2, (a.y + b.y) / 2, 22, ['#ffffff', '#ffd23e', a.color, b.color], 480, 5, 'spark');
          a.life = 0; b.life = 0;
          shakeAtLeast(5);
        }
      }
    }
    state.projectiles = state.projectiles.filter((p) => p.life > 0 && p.x > -40 && p.x < W + 40);
    return events;
  }

  function updateParticles(dt) {
    for (const p of state.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.kind === 'dust' ? -40 * dt : 500 * dt;
      p.vx = damp(p.vx, dt * 2);
      p.life -= dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const n of state.numbers) {
      n.y -= 46 * dt;
      n.life -= dt;
    }
    state.numbers = state.numbers.filter((n) => n.life > 0);
  }

  // --- Round and match end -------------------------------------------------------

  function endRound(winner) {
    state.winner = winner;
    state.phase = 'roundEnd';
    state.phaseT = 0;
    state.projectiles = [];
    let events = EVENT_ROUND_END;
    if (winner >= 0) {
      const w = state.fighters[winner];
      w.roundsWon += 1;
      settle(w, 'win');
      w.vx = 0;
      state.announce = winner === 0 ? 'EMBER TAKES THE ROUND' : 'GALE TAKES THE ROUND';
      if (w.roundsWon >= ROUNDS_TO_WIN) {
        state.matchWinner = winner;
        state.announce = winner === 0 ? 'EMBER WINS!' : 'GALE WINS!';
        events |= EVENT_MATCH_END;
      }
    } else {
      state.announce = 'DRAW';
    }
    state.announceT = 2.0;
    return events;
  }

  // Keep bodies from passing through each other: push both apart by half
  // the overlap, plus a hair so they never rest exactly touching.
  function separateFighters(first, second) {
    const overlap = FIGHTER.halfWidth * 2 - Math.abs(first.x - second.x);
    if (!first.onGround || !second.onGround) return;
    if (overlap <= 0) return;
    if (first.state === 'ko' || second.state === 'ko') return;
    const push = overlap / 2 + 0.5;
    const dir = first.x <= second.x ? -1 : 1;
    first.x += dir * push;
    second.x -= dir * push;
  }

  // Round end by KO or by time. Returns the events the ending raises.
  function checkRoundEnd(first, second) {
    let events = 0;
    for (const fallen of state.fighters) {
      if (fallen.hp <= 0 && fallen.state === 'ko' && state.phase === 'fight') {
        state.announce = 'K.O.!';
        state.announceT = 1.6;
        // Let the slow-mo land before the banner changes the phase.
        if (state.slowmo <= 0.15) events |= endRound(1 - fallen.index);
        break;
      }
    }
    if (state.phase === 'fight' && state.timer <= 0) {
      state.timer = 0;
      state.announce = 'TIME UP!';
      state.announceT = 1.6;
      const winner = first.hp === second.hp ? -1 : (first.hp > second.hp ? 0 : 1);
      events |= endRound(winner);
    }
    return events;
  }

  // The intro: fighters idle and face each other until FIGHT!
  function updateIntro(dt, sdt) {
    state.phaseT += dt;
    for (const f of state.fighters) {
      f.state = 'idle';
      f.stateT += sdt;
      faceFoe(f, state.fighters[1 - f.index]);
    }
    if (state.phaseT >= 1.15) {
      state.phase = 'fight';
      state.phaseT = 0;
      state.announce = 'FIGHT!';
      state.announceT = 0.8;
    }
    updateParticles(sdt);
  }

  // Between rounds and after the match: the loser stays down, the winner
  // celebrates, embers drift, and the next round starts on time.
  function updateRoundEnd(dt, sdt) {
    state.phaseT += dt;
    for (const f of state.fighters) {
      f.stateT += sdt;
      if (f.state === 'ko') {
        f.x += f.vx * sdt;
        f.vx = damp(f.vx, sdt * 6);
        f.x = clamp(f.x, 56, W - 56);
      }
    }
    if (random.next() < 0.12) {
      state.particles.push({
        x: random.range(0, W), y: H + 6, vx: random.range(-12, 12), vy: random.range(-46, -20),
        life: random.range(2, 4), maxLife: 4, size: random.range(2, 4),
        color: random.next() < 0.5 ? '#ff7a1a' : '#ffd23e', kind: 'ember',
      });
    }
    updateParticles(sdt);
    if (state.phase === 'roundEnd' && state.phaseT >= 2.4) {
      if (state.matchWinner >= 0) {
        state.phase = 'matchEnd';
        state.phaseT = 0;
      } else {
        state.round += 1;
        startRound();
      }
    }
  }

  function step(dt, inputs) {
    // Hit-stop freezes the fight for a beat after a clean hit.
    if (state.hitstop > 0) {
      state.hitstop -= dt;
      return 0;
    }
    let scale = 1;
    if (state.slowmo > 0) { state.slowmo -= dt; scale = 0.35; }
    const sdt = dt * scale;
    state.time += sdt;
    if (state.announceT > 0) state.announceT -= dt;
    if (state.flash > 0) state.flash -= dt;
    state.shake = Math.max(0, state.shake - dt * 26);

    if (state.phase === 'intro') {
      updateIntro(dt, sdt);
      return 0;
    }
    if (state.phase === 'roundEnd' || state.phase === 'matchEnd') {
      const events = 0;
      updateRoundEnd(dt, sdt);
      return events;
    }

    // phase === 'fight'
    state.timer -= sdt;
    const [a, b] = state.fighters;
    let events = 0;
    events |= updateFighter(a, b, inputs[0] ?? {}, sdt);
    events |= updateFighter(b, a, inputs[1] ?? {}, sdt);
    separateFighters(a, b);
    events |= updateProjectiles(sdt);
    updateParticles(sdt);
    events |= checkRoundEnd(a, b);
    return events;
  }

  resetMatch();
  return {
    state,
    random,
    reset: resetMatch,
    startRound,
    step,
    // For the shot stager: force the match to its end screen with a winner.
    forceMatchEnd(winner) {
      const loser = state.fighters[1 - winner];
      const champ = state.fighters[winner];
      champ.hp = 100;
      loser.hp = 0;
      settle(loser, 'ko');
      settle(champ, 'win');
      state.matchWinner = winner;
      state.winner = winner;
      state.phase = 'matchEnd';
      state.phaseT = 0;
      state.announce = winner === 0 ? 'EMBER WINS!' : 'GALE WINS!';
      state.announceT = 0;
    },
  };
}
