# TINY TACTICS FC — Kala United vs Nusa City

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Nestaa404/tiny-tactics-fc-01/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Nestaa404/tiny-tactics-fc-01/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Bounty: https://make.fun/c/best-soccer-game-20261207-1600


A complete top-down soccer game for the desktop browser, built for the
make.fun bounty **Make the best soccer game**:
https://make.fun/c/best-soccer-game-20261207-1600

You coach **Kala United** (red, attacking right) against **Nusa City**
(blue) in a 90-minute match played in 30 seconds — 60 decision ticks
of half a second, each worth a minute and a half on the match clock.
Every AI player, team-mates included, picks one of seven named
actions each tick: **Idle, Move, Pass, Shoot, Sprint, Tackle, Clear**.
The action labels float over their heads and the decision ticker
narrates the match by name — *Dimas #8 PASS to Raka #9* — so you can
read the game like a coach: shape a passing move, press the carrier,
spend stamina wisely, and finish with a rising shot.

## How to play

- **Move:** WASD or arrow keys · **Aim:** mouse
- **Pass:** J or left-click (passes toward your aim) or the PASS button
- **Shoot:** hold K or Space to charge, release to shoot (or hold SHOOT)
- **Sprint:** Shift (drains stamina) · **Tackle / press:** L
- **Switch player:** Q or Tab · **Pause:** P · **Restart:** R · **Mute:** M
- Every control also has a clickable button in the bottom HUD, so the
  game is playable with the mouse alone.
- **Coach's override:** the `NEXT: SHOOT/PASS/CLEAR` button orders the
  next Kala ball-carrier to do exactly that.

## Modes and tactics

- **1v1** (striker duel with keepers), **3v3**, **5v5** (default), and
  **7v7** (keeper, two defenders, two midfielders, two forwards a side).
  Every shirt number has a name — Raka #9 leads the Kala line, Bayu #9
  the Nusa line — shown on the ticker, the goal banner and the
  full-time scorers list.
- Before kickoff, pick a formation preset (**Balanced / Attacking /
  Defensive**) — each preset sets the three coach sliders for you:
  **Pressing** (how hard both teams hunt the ball), **Tempo** (leg
  speed and decision haste), and **Width** (how far the formation
  spreads). Drag the sliders afterwards to fine-tune the preset; they
  genuinely bend the AI of both teams.
- Pick a **difficulty** — **Casual / Pro / Legend** (key **D** cycles
  it). Difficulty bends the Nusa AI: Casual presses softer and runs a
  touch slower, Legend presses harder and runs a touch faster. Pro is
  the neutral, original game.
- A badly missed tackle can be a **foul**: the referee awards a free
  kick where the carrier fell (shot directly from shooting range,
  otherwise played to a team-mate), a **penalty** when the foul is
  inside the box — one seeded kick bent by the keeper's stamina,
  scored, saved or missed — and a **yellow card** for a hard foul,
  shown over the player's shoulder and counted in the statistics.
- Tied at 90'? **Golden Goal**: the next goal wins; still tied at
  90+5, it is a draw. Every match ends on a full-time screen with the
  goalscorers and their minutes (penalties marked *(pen)*), shots,
  shots on target, possession, tackles won, fouls and cards.
- **Watch replay** replays your exact match: the simulation is seeded
  and deterministic, and your inputs are recorded frame by frame.

## The game in detail

- Full pitch markings, netted goals with solid posts, throw-ins,
  corners, and goal kicks.
- Passes travel to a named receiver who runs to meet the ball; shots
  rise off the grass with an offset shadow; keepers dive, catch, or
  parry.
- Kits read at a glance: Kala wears a white chest band, Nusa a gold
  diagonal sash, keepers their own colours. Key action labels (PASS,
  SHOOT, SPRINT, TACKLE, CLEAR, FOUL) render large while MOVE stays
  quiet, and the four-sided floodlit stadium — two-tier far stand,
  near stand over the boards, short stands behind each goal — leaps
  with arms raised when a goal goes in, under confetti that never
  covers the HUD.
- Stamina drains when sprinting and recovers when a player idles, so
  chasing everything loses to shaping a move.
- Generative WebAudio sound (whistle, kicks, crowd murmur, goal roar) —
  no audio files, no network requests, everything offline.

## Technology

Plain HTML5 canvas and ES modules, no libraries and no build step. The
simulation runs on a fixed 60 Hz timestep, separate from rendering, and
`game/src/world.js` is DOM-free so the same code can be playtested
headlessly in Node (`node playtest.mjs`).

## Run it

```
node serve.ts            # serves game/ at http://localhost:8080
node playtest.mjs        # headless gates: full matches, 7 actions, determinism
node take-shots.mjs      # re-render the 4 screenshots with headless Chrome
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

## Source layout

- `game/src/config.js` — pitch geometry, colours, match timing
- `game/src/rng.js` — seeded random generator and log hashing
- `game/src/teams.js` — squads, formations, home positions
- `game/src/ai.js` — the seven-action decision brain and its execution
- `game/src/ball.js` — ball physics, rising shots, post rebounds
- `game/src/world.js` — match state, fixed-step simulation, statistics
- `game/src/input.js` — keyboard and mouse, HUD buttons, shot charging
- `game/src/render.js` — pitch, goals, crowd, players, ball, confetti
- `game/src/hud.js` — scoreboard, ticker, tactics screen, result screen
- `game/src/audio.js` — synthesised whistle, kicks, and crowd
- `game/src/shots.js` — deterministic screenshot staging (`?shot=`)
- `game/src/main.js` — screen state machine, loop, replay recording
- `main.ts` — hand-in program: copies game/ + screenshots/, writes dossier.json
- `serve.ts` — local static server for game/
