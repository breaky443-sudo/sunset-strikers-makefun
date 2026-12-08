# Sunset Strikers — dossier notes

Game: **Sunset Strikers**, an original five-a-side soccer game. No borrowed names, art,
music or levels.

## What it is

- 5v5 on a striped pitch under floodlights: Sunset Strikers (amber) vs Harbour Blues (blue).
- Two-minute match on a real clock, kickoff countdown, goal celebrations with confetti and
  a GOAL! banner, full-time panel with result, shots, saves and possession.
- HUD (drawn on the canvas, so it is in every screenshot): scoreboard with team chips,
  score and clock, stamina bar under the controlled player, controls hint.
- The pitch is recognisable from one screenshot: mow stripes, chalk lines, centre circle,
  penalty boxes and arcs, corner arcs, nets with posts, advertising boards
  (Sunset Cola, Make.fun Cup, Harbour FC…), and a 520-dot crowd in the stands.

## Controls

- **WASD / Arrows** move the ringed player — control switches automatically to the home
  player nearest the ball.
- **Space** shoot, **X** pass, **Shift** sprint (drains stamina), **P** pause, **R** restart,
  **M** mute, **Enter / click** kick off.
- Sound is 100% synthesised WebAudio (kick thump, whistle, goal cheer). No audio files,
  no network.

## How the match works

- Kickoff goes backwards to a teammate, as a real kickoff does. The conceding team kicks
  off after every goal.
- Dribbling, passing to the best teammate in the facing cone, shooting with distance-based
  spray, tackles that can win the ball or poke it loose, keepers who dive at fast shots,
  smother loose balls and distribute upfield.
- AI teammates press, mark, support and shoot; the title screen plays a live attract
  match behind the menu, and an attract match that reaches full time restarts itself.
- Best result is kept in localStorage between visits.

## Files (one job each)

- `game/index.html` — page + canvas
- `game/src/config.js` — tuning, pitch, teams, palette
- `game/src/random.js` — seeded RNG (mulberry32); the same seed gives the same match
- `game/src/world.js` — rules and state: players, ball physics, goals, clock, phases
- `game/src/ai.js` — team AI + the autopilot that stages screenshots
- `game/src/render.js` — canvas painting, HUD, banners, panels
- `game/src/audio.js` — synthesised WebAudio sound
- `game/src/input.js` — keyboard / mouse / touch
- `game/src/shots.js` — staged screenshot scenes (real sim, fixed seed)
- `game/src/main.js` — boot + fixed-step loop
- `main.ts` — hand-in program (kit starter, unchanged): copies game/ + screenshots/ to
  /output, writes dossier.json with vendor/makefun-game.ts (unchanged)
- `shots.json` — 4 shots: start / play / goal / end

## Screenshots

All four are real renders of the game's own code in headless Chromium
(`?shot=start|play|goal|end&seed=1`, waited for `window.__shotReady`):

1. `1-start.jpg` — title over a live attract match, 0–0, clock running
2. `2-play.jpg` — mid-match, 2–0, ball at the centre spot after a kickoff
3. `3-goal.jpg` — GOAL! banner + confetti, Sunset Strikers 1–0
4. `4-end.jpg` — FULL TIME panel, Harbour Blues win 3–4, shots/saves/possession shown

## Verification (all in this build session, 2026-12-08)

- Competition checked live first: `status=open`, `acceptingSubmissions=true`,
  deadline 2026-12-09 00:00 CST. Kit downloaded from make.fun.
- Node simulation (no browser): determinism PASS (same seed, same play scene,
  byte-identical snapshot); start/goal/end scenes stage correctly; 5/5 seeded matches
  end at full time; pure AI-vs-AI matches are balanced (0–1, 1–4, 1–1, 3–3, 3–0);
  a scripted human-key match also plays to full time.
- Live browser play-test (headless Chromium via Playwright): Enter kicks off, arrow
  keys drive, Space shoots, P pauses/resumes, R restarts, M mutes — no console errors,
  no network requests except localhost.
- `main.ts` run twice into two output dirs: `diff -r` clean — byte-identical output,
  dossier.json valid (4 images, cover 0). All screenshots under the 256 KiB cap.

## Balance notes

- Early testing showed the kickoff tap going forward let the autopilot score ~1 s after
  every kickoff; kickoffs now go backwards. Shooting from range sprays wide with
  distance; keepers dive at fast incoming shots.
- The autopilot that stages screenshots is stronger than the AI (it plays a perfect
  pressing game), so the staged `play`/`goal` scenes favour the home side; AI-vs-AI
  is even. A casual human should find the match winnable but not free.
