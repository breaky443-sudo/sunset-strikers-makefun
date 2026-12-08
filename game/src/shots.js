// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by the same autopilot that
// drives the AI, so the frame is what a short game really looks like and the same seed always
// gives the same frame.
import { STEP } from './config.js';
import { autopilotCmd, drive, drivePlayer } from './ai.js';
import { EVENT_GOAL, EVENT_OVER, PHASE_GOAL, PHASE_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 26;
const GOAL_LIMIT_SECONDS = 150;
const END_LIMIT_SECONDS = 400;

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is start) and return
 * the screen to draw over it and the best result to show.
 */
export function stageShot(name, world, random) {
  const state = world.state;
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    // Title over a live attract match: both teams AI-driven, goals silent.
    world.reset(true);
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { mx: 0, my: 0, sprint: false, shoot: false, pass: false }, (s, dt) => drive(s, dt, random, -1), true);
    }
    return { screen: SCREEN_TITLE, best: 'Sunset Strikers 2 – 1 Harbour Blues' };
  }

  world.reset(false);
  // The full-time scene is a pure AI-vs-AI match, so the final score reads like a real
  // game; the other scenes let the autopilot drive the home side for action.
  if (name === 'end') {
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      for (const p of state.players) drivePlayer(state, p, STEP, random);
      world.step(STEP, null, null, false);
      if (state.phase === PHASE_OVER) break;
    }
    return { screen: state.phase === PHASE_OVER ? SCREEN_OVER : SCREEN_PLAY, best: '' };
  }
  const driver = (s, dt) => drive(s, dt, random, s.controlled);
  const limit = name === 'play' ? PLAY_SECONDS : GOAL_LIMIT_SECONDS;
  let scored = false;
  for (let index = 0; index < limit / STEP; index += 1) {
    const cmd = autopilotCmd(state, STEP, random);
    const events = world.step(STEP, cmd, driver, false);
    if (events & EVENT_GOAL) {
      scored = true;
      if (name === 'goal') break;
    }
    if (events & EVENT_OVER) break;
    if (state.phase === PHASE_OVER) break;
  }
  if (name === 'goal' && scored) {
    // Let the celebration run a beat so the banner and confetti are mid-flight.
    for (let index = 0; index < 0.7 / STEP; index += 1) {
      world.step(STEP, { mx: 0, my: 0, sprint: false, shoot: false, pass: false }, driver, false);
      if (state.phase !== PHASE_GOAL) break;
    }
    return { screen: SCREEN_PLAY, best: '' };
  }
  return { screen: SCREEN_PLAY, best: '' };
}
