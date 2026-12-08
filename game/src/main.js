// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GOAL, EVENT_KICK, EVENT_OVER, EVENT_PASS, EVENT_SAVE, EVENT_SHOT, EVENT_WHISTLE } from './world.js';
import { drive } from './ai.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function resultText() {
  const home = world.state.score[0];
  const away = world.state.score[1];
  const verdict = home > away ? 'Won' : away > home ? 'Lost' : 'Drew';
  return `${verdict} ${home} – ${away} vs Harbour Blues`;
}

function runShot(name) {
  const scene = stageShot(name, world, random);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.click();
    world.reset(false);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Sunset Strikers versus Harbour Blues, two minutes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const result = resultText();
    if (world.state.score[0] > world.state.score[1] || best === '') {
      best = result;
      saveBest(best);
    }
    announce(`Full time. ${result}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_KICK) audio.kick();
    if (events & EVENT_SHOT) audio.shoot();
    if (events & EVENT_PASS) audio.kick();
    if (events & EVENT_SAVE) audio.kick();
    if (events & EVENT_WHISTLE) audio.whistle((events & EVENT_OVER) !== 0);
    if (events & EVENT_GOAL) {
      audio.goal();
      announce(`Goal! ${world.state.score[0]} – ${world.state.score[1]}.`);
    }
    if (events & EVENT_OVER) endGame();
  }

  let pendingShoot = false;
  let pendingPass = false;

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_SHOOT) pendingShoot = true;
    if (actions & ACTION_PASS) pendingPass = true;
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { mx: 0, my: 0, sprint: false, shoot: false, pass: false }, (s, dt) => drive(s, dt, random, -1), true);
      return;
    }
    const move = input.move();
    const shoot = pendingShoot;
    const pass = pendingPass;
    pendingShoot = false;
    pendingPass = false;
    const events = world.step(
      STEP,
      { mx: move.x, my: move.y, sprint: input.sprinting(), shoot, pass },
      (s, dt) => drive(s, dt, random, s.controlled),
      false,
    );
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Strikers. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
