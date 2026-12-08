# Sunset Strikers — 5-a-side soccer

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/breaky443-sudo/sunset-strikers-makefun/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/breaky443-sudo/sunset-strikers-makefun/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A complete, original five-a-side soccer game for the [make.fun best soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600). It runs in a desktop browser from static files, with no network request.

Sunset Strikers vs Harbour Blues, two minutes under the floodlights. Dribble, pass and shoot past a diving keeper, tackle the ball back when you lose it, and hear the whistle at full time. The crowd watches from the stands, the boards advertise Sunset Cola, and the scoreboard never lies.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` from any static server. No build step, no network requests, no external assets — all art is drawn in code and all sound is synthesised with WebAudio.

## Controls

- **WASD / Arrows** move the ringed player (control switches automatically to the home player nearest the ball)
- **Space** shoot at goal
- **X** pass to a teammate
- **Shift** sprint (drains the stamina bar under your player)
- **P** pause, **R** restart, **M** mute, **Enter / click** kick off

## The match

- Two minutes on the clock, counting down only while the ball is in play.
- Kickoff countdown, goal celebrations with confetti and a GOAL! banner, then the conceding team kicks off again.
- Full time shows the result, shots, saves and possession, and keeps your best result in the browser between visits.
- Keepers dive at fast shots and smother loose balls, then distribute upfield. Outfield AI presses, marks, supports and shoots; tackles can win the ball or poke it loose.
- The title screen plays a live attract match behind the menu.

## Files

- `game/` — the playable game as static files: `index.html` plus ES modules under `game/src/`, one file per job (tuning, world rules, AI, rendering, sound, screenshot staging). All art is drawn in code; all sound is synthesised. Nothing is loaded over the network.
- `screenshots/` — four real renders of the game's own code, taken in desktop Chrome (`?shot=start|play|goal|end&seed=1`).
- `main.ts` — the hand-in program: it copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's library, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?ref=&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
