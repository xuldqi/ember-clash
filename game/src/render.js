// Ember Clash — all drawing: the dusk rooftop arena, the two fighters drawn
// limb by limb from their state, projectiles and particles, the HUD, and the
// title / pause / round-end / match-end screens. No images anywhere: every
// pixel is canvas code.
import { FIGHTERS, FIGHTER, GROUND_Y, H, W } from './config.js';

// The palette: named once so a colour change touches one line.
const GOLD = '#ffd23e';
const WHITE = '#ffffff';
const AMBER = '#ffb347';
const DUSK = '#241a36';

// The screens the main loop asks the renderer to paint.
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_MATCH_END = 'matchEnd';

// --- Tiny canvas helpers -----------------------------------------------------

// A rounded rectangle path, ready to fill or stroke.
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// One limb: a thick round-capped line from joint to joint.
function limb(ctx, x0, y0, x1, y1, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

// Text with a dark outline: stroke first, then fill, same spot.
function outlined(ctx, text, x, y) {
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

// Fill a gradient from a table of [offset, colour] stops.
function paintStops(grad, stops) {
  for (const [at, color] of stops) grad.addColorStop(at, color);
}

// --- Fighters ---------------------------------------------------------------

// One fighter, drawn in local space facing right (the caller mirrors with
// scale). Pose comes from state and stateT: walk cycle, punch/kick
// extension, block guard, hit recoil, KO fall and the winner's raised fist.
function drawFighter(ctx, f) {
  const look = FIGHTERS[f.index];
  const clock = f.stateT;
  const stride = Math.sin(f.walkPhase);
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(f.facing, 1);

  // Ground shadow, shrinking as the fighter rises.
  const airH = Math.max(0, GROUND_Y - f.y);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 46 * (1 - airH / 900), 8 * (1 - airH / 900), 0, 0, Math.PI * 2);
  ctx.fill();

  if (f.state === 'ko') {
    // Fallen flat, head toward the foe: lay the body along the floor.
    ctx.translate(0, -20);
    ctx.rotate(Math.PI / 2);
    drawBody(ctx, look, 'ko', clock, 0);
    ctx.restore();
    return;
  }

  // Crouch the body a touch while blocking.
  const crouch = f.state === 'block' ? 8 : 0;
  ctx.translate(0, crouch);
  const lean = f.state === 'hit' ? -0.22 : f.state === 'kick' ? -0.18 : f.state === 'punch' ? 0.12 : 0;
  ctx.rotate(lean);
  drawBody(ctx, look, f.state, clock, stride);
  ctx.restore();
}

// The body itself: legs, torso, arms and head, posed by `state`.
// The pose is worked out first (pure numbers), then painted in order.
function drawBody(ctx, look, state, clock, stride) {
  const legs = poseLegs(state, clock, stride);
  const arms = poseArms(state, clock);
  paintLegs(ctx, look, legs);
  paintTorso(ctx, look);
  paintArms(ctx, look, arms, clock);
  paintHead(ctx, look, state, clock);
}

// Where each foot and knee sits for the current pose.
function poseLegs(state, clock, stride) {
  let frontFoot = { x: 16, y: 0 };
  let backFoot = { x: -14, y: 0 };
  let frontKnee = { x: 10, y: -38 };
  let backKnee = { x: -8, y: -38 };
  if (state === 'walk') {
    frontFoot = { x: 10 + stride * 16, y: -Math.max(0, Math.cos(stride * 1.0)) * 4 - 2 };
    backFoot = { x: -10 - stride * 16, y: -Math.max(0, -Math.cos(stride * 1.0)) * 4 - 2 };
    frontKnee = { x: 8 + stride * 8, y: -40 };
    backKnee = { x: -6 - stride * 8, y: -40 };
  } else if (state === 'jump') {
    frontFoot = { x: 14, y: -26 };
    backFoot = { x: -12, y: -14 };
    frontKnee = { x: 22, y: -52 };
    backKnee = { x: -16, y: -46 };
  } else if (state === 'kick' || state === 'airkick') {
    // The striking leg snaps straight out; the standing leg braces.
    const ext = state === 'kick'
      ? Math.min(1, Math.max(0, (clock - 0.13) / 0.06)) * (clock < 0.32 ? 1 : Math.max(0, 1 - (clock - 0.32) / 0.15))
      : 1;
    frontFoot = { x: 16 + ext * 86, y: -58 - ext * 6 };
    frontKnee = { x: 12 + ext * 44, y: -56 };
    backFoot = { x: -18, y: 0 };
    backKnee = { x: -10, y: -38 };
  } else if (state === 'block') {
    frontFoot = { x: 20, y: 0 };
    backFoot = { x: -18, y: 0 };
    frontKnee = { x: 14, y: -36 };
    backKnee = { x: -12, y: -36 };
  } else if (state === 'hit') {
    frontFoot = { x: 20, y: -4 };
    backFoot = { x: -20, y: 0 };
  }
  return { frontFoot, backFoot, frontKnee, backKnee };
}

// Where each hand and elbow sits, plus the special's charge (0 when the
// fighter is not charging a projectile).
function poseArms(state, clock) {
  let frontHand = { x: 26, y: -104 };
  let frontElbow = { x: 16, y: -96 };
  let backHand = { x: -6, y: -100 };
  let backElbow = { x: -12, y: -92 };
  let charge = 0;
  if (state === 'punch') {
    const ext = clock < 0.07 ? clock / 0.07 : clock < 0.16 ? 1 : Math.max(0, 1 - (clock - 0.16) / 0.13);
    frontHand = { x: 22 + ext * 62, y: -112 };
    frontElbow = { x: 14 + ext * 30, y: -108 };
    backHand = { x: 2, y: -98 };
    backElbow = { x: -8, y: -90 };
  } else if (state === 'special') {
    // Both palms forward, charging the projectile.
    charge = clock < 0.2 ? clock / 0.2 : 1;
    frontHand = { x: 24 + charge * 18, y: -112 };
    frontElbow = { x: 14, y: -104 };
    backHand = { x: 22 + charge * 18, y: -98 };
    backElbow = { x: 12, y: -92 };
  } else if (state === 'block') {
    frontHand = { x: 30, y: -128 };
    frontElbow = { x: 24, y: -106 };
    backHand = { x: 28, y: -100 };
    backElbow = { x: 20, y: -88 };
  } else if (state === 'hit') {
    frontHand = { x: -14, y: -118 };
    frontElbow = { x: -4, y: -104 };
    backHand = { x: -18, y: -98 };
    backElbow = { x: -6, y: -92 };
  } else if (state === 'win') {
    const bounce = Math.abs(Math.sin(clock * 5)) * 6;
    frontHand = { x: 30, y: -158 - bounce };
    frontElbow = { x: 22, y: -132 };
    backHand = { x: -10, y: -104 };
    backElbow = { x: -14, y: -94 };
  } else if (state === 'jump' || state === 'airkick') {
    frontHand = { x: 30, y: -118 };
    frontElbow = { x: 18, y: -102 };
    backHand = { x: -16, y: -116 };
    backElbow = { x: -10, y: -100 };
  }
  return { frontHand, frontElbow, backHand, backElbow, charge };
}

const HIP_Y = -78;
const SHOULDER_Y = -122;
const HEAD_Y = -142;

// Legs: two limbs per leg, then the feet.
function paintLegs(ctx, look, legs) {
  const { frontFoot, backFoot, frontKnee, backKnee } = legs;
  limb(ctx, 0, HIP_Y, frontKnee.x, frontKnee.y, 15, look.cloth);
  limb(ctx, frontKnee.x, frontKnee.y, frontFoot.x, frontFoot.y, 13, look.cloth);
  limb(ctx, 0, HIP_Y, backKnee.x, backKnee.y, 15, look.dark);
  limb(ctx, backKnee.x, backKnee.y, backFoot.x, backFoot.y, 13, look.dark);
  ctx.fillStyle = look.dark;
  ctx.beginPath();
  ctx.ellipse(frontFoot.x + 4, frontFoot.y - 2, 12, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(backFoot.x + 4, backFoot.y - 2, 12, 6, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Torso: gi top with belt and trim.
function paintTorso(ctx, look) {
  ctx.fillStyle = look.main;
  rr(ctx, -20, SHOULDER_Y - 4, 40, HIP_Y - SHOULDER_Y + 12, 10);
  ctx.fill();
  ctx.fillStyle = look.accent;
  ctx.fillRect(-20, -88, 40, 7); // belt
  ctx.fillStyle = look.light;
  ctx.fillRect(14, SHOULDER_Y - 4, 6, 26); // gi trim
}

// Arms: the charging glow first, then two limbs per arm.
function paintArms(ctx, look, arms, clock) {
  const { frontHand, frontElbow, backHand, backElbow, charge } = arms;
  if (charge > 0 && clock < 0.2) {
    ctx.fillStyle = look.projectile;
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(clock * 40);
    ctx.beginPath();
    ctx.arc(frontHand.x + 12, -105, 8 + charge * 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  const shoulder = { x: 4, y: SHOULDER_Y + 8 };
  limb(ctx, shoulder.x, shoulder.y, frontElbow.x, frontElbow.y, 12, look.main);
  limb(ctx, frontElbow.x, frontElbow.y, frontHand.x, frontHand.y, 11, look.skin);
  limb(ctx, shoulder.x - 6, shoulder.y + 2, backElbow.x, backElbow.y, 12, look.dark);
  limb(ctx, backElbow.x, backElbow.y, backHand.x, backHand.y, 11, look.skin);
}

// Head: face, hair or hood with its flowing tail, and the eye.
function paintHead(ctx, look, state, clock) {
  const hx = 6;
  const hy = HEAD_Y + (state === 'hit' ? -4 : 0);
  ctx.fillStyle = look.skin;
  ctx.beginPath();
  ctx.arc(hx, hy, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = look.hair;
  if (look.name === 'EMBER') {
    // Spiky hair swept back.
    ctx.beginPath();
    ctx.moveTo(hx - 14, hy - 4);
    ctx.lineTo(hx - 18, hy - 22);
    ctx.lineTo(hx - 8, hy - 16);
    ctx.lineTo(hx - 2, hy - 26);
    ctx.lineTo(hx + 6, hy - 18);
    ctx.lineTo(hx + 14, hy - 24);
    ctx.lineTo(hx + 16, hy - 8);
    ctx.lineTo(hx + 12, hy - 14);
    ctx.lineTo(hx - 6, hy - 12);
    ctx.closePath();
    ctx.fill();
    // Headband with flowing tails.
    ctx.fillStyle = look.accent;
    ctx.fillRect(hx - 15, hy - 12, 30, 5);
    const wave = Math.sin(clock * 6) * 4;
    ctx.beginPath();
    ctx.moveTo(hx - 14, hy - 10);
    ctx.lineTo(hx - 34, hy - 16 + wave);
    ctx.lineTo(hx - 32, hy - 8 + wave);
    ctx.closePath();
    ctx.fill();
  } else {
    // Hood framing the face, scarf tail.
    ctx.beginPath();
    ctx.arc(hx, hy - 2, 18, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(hx + 14, hy + 12);
    ctx.lineTo(hx - 14, hy + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = look.accent;
    const wave = Math.sin(clock * 6 + 2) * 4;
    ctx.beginPath();
    ctx.moveTo(hx - 12, hy + 8);
    ctx.lineTo(hx - 32, hy + 2 + wave);
    ctx.lineTo(hx - 30, hy + 12 + wave);
    ctx.closePath();
    ctx.fill();
  }
  // Eye.
  ctx.fillStyle = '#1c1410';
  ctx.beginPath();
  ctx.arc(hx + 8, hy - 2, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

// --- The arena ----------------------------------------------------------------

// Dusk sky, low sun, drifting clouds, mountain ridges, a pagoda and a torii,
// swaying paper lanterns and the wooden rooftop floor.
function drawBackground(ctx, time) {
  paintSky(ctx);
  paintSun(ctx);
  paintClouds(ctx, time);
  paintRidges(ctx);
  paintShrines(ctx);
  paintLanterns(ctx, time);
  paintFloor(ctx);
}

const SKY_STOPS = [[0, '#1b2340'], [0.45, '#5a3a63'], [0.72, '#c65a3c'], [1, '#e08a4a']];

function paintSky(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  paintStops(sky, SKY_STOPS);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
}

const SUN_GLOW_STOPS = [[0, 'rgba(255,214,120,0.85)'], [0.35, 'rgba(255,150,80,0.35)'], [1, 'rgba(255,150,80,0)']];

function paintSun(ctx) {
  const sunX = 960;
  const sunY = 400;
  const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 260);
  paintStops(glow, SUN_GLOW_STOPS);
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 260, sunY - 260, 520, 520);
  ctx.fillStyle = '#ffd678';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
  ctx.fill();
}

function paintClouds(ctx, time) {
  ctx.fillStyle = 'rgba(38,32,64,0.55)';
  for (let i = 0; i < 4; i += 1) {
    const cx = ((i * 360 + time * 6) % 1500) - 120;
    const cy = 90 + i * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 110, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 60, cy + 8, 80, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// A ridge line from a table of [x, y] points, closed along the bottom.
function ridge(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

const RIDGE_BACK = [[0, 480], [180, 330], [330, 450], [520, 310], [700, 460], [900, 340], [1080, 460], [1280, 360], [1280, 620], [0, 620]];
const RIDGE_FRONT = [[0, 520], [220, 410], [430, 510], [640, 400], [860, 510], [1080, 420], [1280, 500], [1280, 620], [0, 620]];

function paintRidges(ctx) {
  ctx.fillStyle = '#2c2140';
  ridge(ctx, RIDGE_BACK);
  ctx.fillStyle = DUSK;
  ridge(ctx, RIDGE_FRONT);
}

function paintShrines(ctx) {
  // Pagoda silhouette on the left.
  ctx.fillStyle = '#1a1226';
  ctx.fillRect(120, 420, 130, 130);
  for (let i = 0; i < 3; i += 1) {
    const y = 428 - i * 34;
    const w = 170 - i * 22;
    ctx.beginPath();
    ctx.moveTo(185 - w / 2, y);
    ctx.lineTo(185 + w / 2, y);
    ctx.lineTo(185 + w / 2 - 14, y - 16);
    ctx.lineTo(185 - w / 2 + 14, y - 16);
    ctx.closePath();
    ctx.fill();
  }
  // Torii on the right.
  ctx.fillStyle = '#3a1520';
  ctx.fillRect(1120, 380, 14, 190);
  ctx.fillRect(1180, 380, 14, 190);
  ctx.fillRect(1096, 372, 124, 14);
  ctx.fillRect(1112, 402, 92, 10);
}

// The three lanterns and their positions (x, y, sway phase).
const LANTERNS = [[330, 500, 0], [940, 516, 1.3], [640, 528, 2.4]];
const LANTERN_GLOW_STOPS = [[0, 'rgba(255,190,90,0.5)'], [1, 'rgba(255,190,90,0)']];

function paintLanterns(ctx, time) {
  for (const [lx, ly, sway] of LANTERNS) {
    const s = Math.sin(time * 1.2 + sway) * 4;
    ctx.strokeStyle = DUSK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lx, ly - 66);
    ctx.lineTo(lx + s, ly - 26);
    ctx.stroke();
    const lg = ctx.createRadialGradient(lx + s, ly, 4, lx + s, ly, 60);
    paintStops(lg, LANTERN_GLOW_STOPS);
    ctx.fillStyle = lg;
    ctx.fillRect(lx + s - 60, ly - 60, 120, 120);
    ctx.fillStyle = '#ff9d45';
    ctx.beginPath();
    ctx.ellipse(lx + s, ly, 17, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c22e12';
    ctx.fillRect(lx + s - 17, ly - 4, 34, 4);
    ctx.fillRect(lx + s - 17, ly + 4, 34, 4);
  }
}

function paintFloor(ctx) {
  // Rooftop floor: wooden planks with a worn fighting circle.
  const floor = ctx.createLinearGradient(0, GROUND_Y, 0, H);
  floor.addColorStop(0, '#6b4a2f');
  floor.addColorStop(1, '#3d2718');
  ctx.fillStyle = floor;
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  for (let x = 0; x < W; x += 86) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y);
    ctx.lineTo(x - 30, H);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,210,62,0.35)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(640, 668, 300, 26, 0, 0, Math.PI * 2);
  ctx.stroke();
}

// --- HUD -------------------------------------------------------------------------

// A health bar with the pale "ghost" of recent damage draining behind it.
// `flip` mirrors the bar for the right-hand fighter.
function healthBar(ctx, x, y, w, h, frac, ghostFrac, color, flip) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, x - 3, y - 3, w + 6, h + 6, 6);
  ctx.fill();
  ctx.fillStyle = '#3a0d0d';
  rr(ctx, x, y, w, h, 4);
  ctx.fill();
  // Ghost (recent damage) drains behind the live bar.
  const gw = w * Math.max(0, Math.min(1, ghostFrac));
  ctx.fillStyle = AMBER;
  if (flip) { rr(ctx, x + w - gw, y, gw, h, 4); }
  else { rr(ctx, x, y, gw, h, 4); }
  ctx.fill();
  const fw = w * Math.max(0, Math.min(1, frac));
  ctx.fillStyle = color;
  if (flip) { rr(ctx, x + w - fw, y, fw, h, 4); }
  else { rr(ctx, x, y, fw, h, 4); }
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  rr(ctx, x, y, w, h, 4);
  ctx.stroke();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  // Ghost health: the pale bar that drains a beat after a hit. Kept here,
  // not in the world, so a screenshot stage can paint it without extra
  // simulation.
  const ghost = [FIGHTER.maxHp, FIGHTER.maxHp];

  function draw(state, screen) {
    const time = state.time;
    ctx.save();
    if (state.shake > 0.4) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }
    drawBackground(ctx, time);
    const [a, b] = state.fighters;

    // Projectiles under the fighters' glow.
    for (const p of state.projectiles) {
      const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 44);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.3, p.core);
      g.addColorStop(0.7, p.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.core;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(p.x - Math.sign(p.vx) * 26, p.y, 22, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fighters, far one first so the near one overlaps.
    const order = a.x < b.x ? [a, b] : [b, a];
    for (const f of order) drawFighter(ctx, f);

    paintParticles(ctx, state);
    paintNumbers(ctx, state);

    drawHud(ctx, state, screen);
    ctx.restore();

    // Hit flash.
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.22, state.flash * 1.6)})`;
      ctx.fillRect(0, 0, W, H);
    }

    if (screen === SCREEN_TITLE) drawTitle(ctx, state);
    else if (screen === SCREEN_PAUSED) drawPaused(ctx);
    else if (screen === SCREEN_MATCH_END) drawMatchEnd(ctx, state);
  }

  // Floating embers and hit sparks.
  function paintParticles(ctx, state) {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      if (p.kind === 'ember') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  // Floating damage numbers.
  function paintNumbers(ctx, state) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px system-ui, sans-serif';
    for (const n of state.numbers) {
      ctx.globalAlpha = Math.max(0, n.life / n.maxLife);
      ctx.fillStyle = n.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 4;
      ctx.strokeText(n.text, n.x, n.y);
      ctx.fillText(n.text, n.x, n.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawHud(ctx, state, screen) {
    const [a, b] = state.fighters;
    const barW = 480;
    const barY = 26;
    // Ghost health drains toward the live value a little every frame.
    for (let i = 0; i < 2; i += 1) {
      const hp = state.fighters[i].hp;
      if (ghost[i] < hp) ghost[i] = hp;
      else ghost[i] = Math.max(hp, ghost[i] - 0.35);
    }
    const ghostA = ghost[0];
    const ghostB = ghost[1];
    ctx.textAlign = 'left';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = WHITE;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 4;
    outlined(ctx, 'P1 · EMBER', 36, barY - 8);
    ctx.textAlign = 'right';
    outlined(ctx, 'GALE · P2', W - 36, barY - 8);
    healthBar(ctx, 36, barY, barW, 22, a.hp / FIGHTER.maxHp, ghostA / FIGHTER.maxHp, '#ff5a2a', false);
    healthBar(ctx, W - 36 - barW, barY, barW, 22, b.hp / FIGHTER.maxHp, ghostB / FIGHTER.maxHp, '#19b8c9', true);

    paintPips(ctx, a, b, barY);
    paintTimer(ctx, state);
    paintMeters(ctx, a, b);
    paintCombo(ctx, a, b);
    paintAnnounce(ctx, state, screen);
  }

  // Round pips under each health bar.
  function paintPips(ctx, a, b, barY) {
    for (let i = 0; i < 2; i += 1) {
      ctx.fillStyle = i < a.roundsWon ? GOLD : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(56 + i * 26, barY + 40, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i < b.roundsWon ? GOLD : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(W - 56 - i * 26, barY + 40, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Timer in the middle, with the round label under it.
  function paintTimer(ctx, state) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.arc(640, 44, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(640, 44, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = WHITE;
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px system-ui, sans-serif';
    const t = Math.max(0, Math.ceil(state.timer));
    ctx.fillText(String(t), 640, 56);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = GOLD;
    ctx.fillText(`ROUND ${state.round}`, 640, 100);
  }

  // Meter bars in the bottom corners, with their READY labels.
  function paintMeters(ctx, a, b) {
    const mw = 300;
    meterBar(ctx, 36, H - 44, mw, a, false);
    meterBar(ctx, W - 36 - mw, H - 44, mw, b, true);
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = a.meter >= FIGHTER.specialCost ? GOLD : 'rgba(255,255,255,0.6)';
    ctx.fillText(a.meter >= FIGHTER.specialCost ? 'SPECIAL READY — H' : 'SPECIAL', 36, H - 52);
    ctx.textAlign = 'right';
    ctx.fillStyle = b.meter >= FIGHTER.specialCost ? GOLD : 'rgba(255,255,255,0.6)';
    ctx.fillText(b.meter >= FIGHTER.specialCost ? 'SPECIAL READY — ;' : 'SPECIAL', W - 36, H - 52);
  }

  // A meter bar: a dark track, a violet-to-gold fill by fraction.
  function meterBar(ctx, x, y, w, f, flip) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, x - 3, y - 3, w + 6, 14, 5);
    ctx.fill();
    const frac = f.meter / FIGHTER.maxMeter;
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#7a4dff');
    grad.addColorStop(1, GOLD);
    ctx.fillStyle = grad;
    const fw = w * frac;
    if (flip) { rr(ctx, x + w - fw, y, fw, 8, 4); }
    else { rr(ctx, x, y, fw, 8, 4); }
    ctx.fill();
  }

  // Combo callout above the fighter who is landing hits.
  function paintCombo(ctx, a, b) {
    for (const f of [a, b]) {
      if (f.combo >= 2 && f.comboT > 0) {
        ctx.textAlign = f.index === 0 ? 'left' : 'right';
        ctx.font = 'bold 30px system-ui, sans-serif';
        ctx.fillStyle = GOLD;
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 5;
        const cx = f.index === 0 ? 36 : W - 36;
        outlined(ctx, `${f.combo} HITS!`, cx, 170);
      }
    }
  }

  // Centre announcements (ROUND 1 / FIGHT! / K.O.! / round winner).
  function paintAnnounce(ctx, state, screen) {
    if (state.announceT > 0 && screen === SCREEN_PLAY) {
      const pop = state.announceT > 1.7 ? 1 + (state.announceT - 1.7) * 1.4 : 1;
      ctx.save();
      ctx.translate(640, 300);
      ctx.scale(pop, pop);
      ctx.globalAlpha = Math.min(1, state.announceT / 0.25);
      ctx.textAlign = 'center';
      ctx.font = 'bold 72px system-ui, sans-serif';
      ctx.fillStyle = state.announce === 'K.O.!' ? '#ff3b1f' : WHITE;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 10;
      outlined(ctx, state.announce, 0, 0);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  // --- Screens -----------------------------------------------------------------

  function drawTitle(ctx, state) {
    ctx.fillStyle = 'rgba(10,10,26,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('T W O   P L A Y E R S  ·  O N E   R O O F T O P', 640, 150);
    ctx.fillStyle = WHITE;
    ctx.font = 'bold 110px system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 12;
    outlined(ctx, 'EMBER CLASH', 640, 260);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = AMBER;
    ctx.fillText('Ember, the Ash Fist  ×  Gale, the Storm Dancer', 640, 308);
    ctx.fillStyle = WHITE;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Best of 3 rounds · 60 seconds a round · First to 2 rounds takes the match', 640, 348);

    // Controls, two columns.
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#ff8a5c';
    ctx.fillText('PLAYER 1 — EMBER', 300, 420);
    ctx.fillStyle = '#5fd8e8';
    ctx.fillText('PLAYER 2 — GALE', 700, 420);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = WHITE;
    const p1 = [
      'A / D — move',
      'W — jump',
      'S — block',
      'F — punch',
      'G — kick',
      'H — special (50 meter)',
    ];
    const p2 = [
      '← / → — move',
      '↑ — jump',
      '↓ — block',
      'K — punch',
      'L — kick',
      '; — special (50 meter)',
    ];
    p1.forEach((line, i) => ctx.fillText(line, 300, 452 + i * 28));
    p2.forEach((line, i) => ctx.fillText(line, 700, 452 + i * 28));

    const blink = Math.sin(state.time * 4) > -0.2;
    if (blink) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillStyle = GOLD;
      ctx.fillText('PRESS ENTER OR CLICK TO FIGHT', 640, 648);
    }
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('P pause · M sound · R rematch', 640, 682);
  }

  function drawPaused(ctx) {
    ctx.fillStyle = 'rgba(10,10,26,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = WHITE;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('PAUSED', 640, 340);
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('Press P or Enter to resume', 640, 388);
  }

  function drawMatchEnd(ctx, state) {
    const look = FIGHTERS[state.matchWinner];
    ctx.fillStyle = 'rgba(10,10,26,0.45)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = look.light;
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText(`${look.name} — ${look.title}`, 640, 210);
    ctx.fillStyle = WHITE;
    ctx.font = 'bold 96px system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 12;
    outlined(ctx, `${look.name} WINS!`, 640, 320);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = GOLD;
    ctx.fillText(`Rounds  ${state.fighters[0].roundsWon} — ${state.fighters[1].roundsWon}`, 640, 372);
    const blink = Math.sin(state.time * 4) > -0.2;
    if (blink) {
      ctx.font = 'bold 28px system-ui, sans-serif';
      ctx.fillStyle = WHITE;
      ctx.fillText('PRESS ENTER OR R FOR A REMATCH', 640, 440);
    }
  }

  return { draw };
}
