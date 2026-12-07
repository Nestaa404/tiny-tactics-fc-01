# TINY TACTICS FC

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Nestaa404/tiny-tactics-fc-01/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Nestaa404/tiny-tactics-fc-01/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Bounty: https://make.fun/c/best-soccer-game-20261207-1600

A 30-second tactical soccer game: you coach the red team while both AIs pick
one of seven named actions every 0.5 s tick (Idle, Move, Pass, Shoot, Sprint,
Tackle, Clear). Sixty ticks, then golden goal. Modes 1v1, 3v3 and 5v5.

## v2

- Bigger, kit-striped players and a larger ball with a speed trail, readable
  even in a thumbnail; action labels (PASS, SHOOT, SPRINT, TACKLE, CLEAR)
  enlarged, MOVE labels subdued.
- Two-tier crowd that jumps with arms up on a goal, denser confetti, lobbed
  shots with a clear ground shadow.
- Formation presets (Balanced / Attacking / Defensive) that set the coach's
  sliders, plus difficulty Casual / Pro / Legend (Pro is the original AI).
- New cover moment: a midfield duel at 2-1 with six seconds left on the
  clock.

## Play

- Move: WASD or arrows. Aim: mouse. Pass: J or click. Shoot: hold K / Space
  to charge. Sprint: Shift. Tackle: L. Switch player: Q / Tab.
- Coach's tactics screen: pressing, tempo and width sliders, formation
  presets, difficulty, mode select, then KICK OFF.
- Team stamina bars, live decisions ticker, shots / possession / tackles
  stats, full-time result with rematch and replay.

## Run

```sh
node serve.ts   # serves game/ at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes the dossier
node playtest.mjs   # full local gate: matches, actions, dossier, browser
```

Source is split by function under `game/src/` (world, ai, ball, teams,
render, hud, input, audio, shots, rng, config). Deterministic: same seed,
same match.
