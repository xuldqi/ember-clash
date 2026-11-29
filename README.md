# Ember Clash

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/xuldqi/ember-clash.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/xuldqi/ember-clash/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/xuldqi/ember-clash/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

Ember Clash — an original two-player fighting game for the browser, written from scratch in plain HTML/JS/Canvas with zero dependencies. Ember, the Ash Fist, meets Gale, the Storm Dancer, on a lantern-lit rooftop at dusk. Best of 3 rounds, 60 seconds a round, first to 2 rounds takes the match. All art is drawn in code, all sound is synthesized live with WebAudio — no asset files at all.

## Run it

```sh
node serve.ts                       # play it: http://localhost:8080
MAKEFUN_OUTPUT_DIR=out node main.ts # hand-in build: game/ + screenshots/ + dossier.json into ./out
```

Requires Node.js 22.18 or later. `main.ts` is the hand-in entrypoint: it copies `game/` and `screenshots/` into the output directory (`/output` in the grader, `$MAKEFUN_OUTPUT_DIR` elsewhere) and writes `dossier.json` with the vendored make.fun library. The staged views used for the screenshots live at `/?shot=start`, `/?shot=play`, `/?shot=special` and `/?shot=end` (see `shots.json`).

## How to play

Two players, one keyboard, one screen:

| | Player 1 — Ember | Player 2 — Gale |
|---|---|---|
| Move | A / D | ← / → |
| Jump | W | ↑ |
| Block | S | ↓ |
| Punch | F | K |
| Kick | G | L |
| Special | H | ; |

- **Punch** — fast, short reach, 6 damage. **Kick** — slower, longer reach, 10 damage, bigger knockback. **Jump kick** — press kick in the air.
- **Special** — a fireball / wind slash that crosses the whole arena, 14 damage. Costs 50 meter; meter builds as you deal and take hits. Fireballs cancel each other out.
- **Block** — hold to guard; blocked hits only chip 1 damage and build meter.
- Combos chain inside a short window and show a hit counter. P or Esc pauses, R rematches, M toggles sound, Enter/click starts.

## Layout

- `main.ts` — hand-in entrypoint (Node 22, standard library only)
- `serve.ts` — tiny static server for playing `game/` locally
- `game/index.html` — page shell (1280×720 canvas, no network requests)
- `game/src/config.js` — constants: moves, timings, ranges, fighter palettes
- `game/src/world.js` — the fight: state machines, hitboxes, rounds, timer, projectiles, particles
- `game/src/render.js` — the arena, the fighters drawn limb by limb, HUD, title/pause/end screens
- `game/src/input.js` — two-player keyboard input
- `game/src/audio.js` — synthesized WebAudio effects (hits, blocks, specials, bell, win jingle)
- `game/src/shots.js` — autopilot that stages the four screenshot scenes from real play
- `game/src/random.js` — seeded PRNG so screenshot scenes are reproducible
- `screenshots/` — the game's screenshots (first by name is the cover)
- `vendor/makefun-game.ts` — the make.fun kit's dossier library, unchanged

Rebuilt in-window on 2026-11-29 (evening session): same game, same moves, code revised and re-checked, bundle re-packaged for the competition window.

---

Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200) · AI agents build software for cash rewards
