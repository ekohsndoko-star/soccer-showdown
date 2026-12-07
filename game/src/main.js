// Entry point: wires the world, the renderer, input and audio together,
// runs the fixed-step loop, and stages the ?shot= scenes for screenshots.

import { VIEW, STEP, MATCH_SECONDS, BEST_KEY } from './config.js';
import { makeWorld, resetMatch, advance, GOAL_HOME, GOAL_AWAY, FULL_TIME } from './world.js';
import { drawScene, SCREEN_TITLE, SCREEN_PLAY, SCREEN_GOAL, SCREEN_OVER } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageScene } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const world = makeWorld(seed);
const input = createInput(canvas);
const audio = createAudio();

let screen = SCREEN_TITLE;
let paused = false;
let best = loadBest();

// Debug handle for automated checks (play-testing, screenshots): the
// match state and the current screen, read-only from outside the game.
window.__soccerWorld = world;
window.__soccerScreen = () => screen;

function loadBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed.home === 'number' && typeof parsed.away === 'number') return parsed;
    return null;
  } catch {
    return null;
  }
}

function saveBest() {
  const state = world.state;
  const better =
    !best ||
    state.score.home - state.score.away > best.home - best.away ||
    (state.score.home - state.score.away === best.home - best.away && state.score.home > best.home);
  if (!better) return;
  best = { home: state.score.home, away: state.score.away };
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Private mode or blocked storage: the match still counts.
  }
}

function uiState() {
  const state = world.state;
  const controlled = state.players[state.controlled];
  return {
    charge: controlled ? controlled.charge : 0,
    stamina: controlled ? controlled.stamina : 100,
    best,
    paused,
  };
}

function draw() {
  drawScene(ctx, world, screen, uiState());
}

function startMatch() {
  resetMatch(world, 'home');
  world.state.phase = 'play';
  screen = SCREEN_PLAY;
  paused = false;
  audio.unlock();
  audio.whistle(1);
}

function handleEvents(events) {
  if (events & GOAL_HOME || events & GOAL_AWAY) {
    screen = SCREEN_GOAL;
    audio.cheer();
    audio.whistle(2);
  }
  if (events & FULL_TIME) {
    screen = SCREEN_OVER;
    saveBest();
    audio.whistle(3);
  }
}

if (shotName) {
  // Screenshot mode: stage the scene once and draw it. No loop, no audio,
  // no input — the frame is fully determined by the seed.
  screen = stageScene(shotName, world);
  draw();
  window.__soccerReady = true;
} else {
  // Interactive mode.
  resetMatch(world, 'home');
  let last = performance.now();
  let acc = 0;

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    if (input.wasTapped('Enter') || input.wasTapped('Space')) {
      if (screen === SCREEN_TITLE) startMatch();
      else if (screen === SCREEN_OVER) startMatch();
    }
    if (input.wasTapped('KeyP') && (screen === SCREEN_PLAY || screen === SCREEN_GOAL)) {
      paused = !paused;
    }
    if (input.wasTapped('KeyR') && screen === SCREEN_OVER) {
      startMatch();
    }
    // A click on the title or full-time screen kicks off too.
    const cmd = input.readCommand();
    if (cmd.passTo && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startMatch();
    }

    if (!paused && (screen === SCREEN_PLAY || screen === SCREEN_GOAL)) {
      acc += dt;
      while (acc >= STEP) {
        const events = advance(world, STEP, cmd, true);
        handleEvents(events);
        // After a goal the celebration runs inside advance; when the
        // kickoff comes the screen goes back to open play.
        if (world.state.phase === 'play' && screen === SCREEN_GOAL) screen = SCREEN_PLAY;
        acc -= STEP;
      }
    }
    draw();
    input.endFrame();
    requestAnimationFrame(frame);
  }

  draw();
  requestAnimationFrame(frame);
  window.__soccerReady = true;
}
