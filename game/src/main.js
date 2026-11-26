// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title, play, paused, game over and sortie complete.
// ?seed=N fixes the ring pattern. ?shot=start|play|landed|crash (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, MISSIONS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CRASH, EVENT_FUEL_EMPTY, EVENT_LANDED, EVENT_LOW_FUEL, EVENT_MISSION_DONE, EVENT_RING } from './world.js';
import { ACTION_CONFIRM, ACTION_MISSION_1, ACTION_MISSION_2, ACTION_MISSION_3, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer } from './render.js';
import { SCREEN_DONE, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, drawDone, drawHud, drawOver, drawPaused, drawTitle, titleButtons } from './hud.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  world.state.campaignScore = world.state.score;
  const context = renderer.context();
  const view = renderer.view();
  let painted = 0;
  function paint() {
    const camera = renderer.draw(world.state, { now: 12000, screen: scene.screen });
    if (scene.screen === SCREEN_TITLE) drawTitle(context, 0);
    else if (scene.screen === SCREEN_PLAY) drawHud(context, world.state, camera, scene.best, { now: 12000 });
    else if (scene.screen === SCREEN_DONE) drawDone(context, world.state, scene.best, true);
    else drawOver(context, world.state, scene.best, scene.cause === 'fuel' ? 'fuel' : 'crash');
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
  let overCause = 'crash';
  let selectedMission = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startMission(index) {
    selectedMission = index;
    world.reset(index);
    world.state.campaignScore = 0;
    input.setThrottle(0.65);
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.click();
    announce(`Flying ${MISSIONS[index].name}. ${MISSIONS[index].brief}`);
  }

  function nextMission() {
    const next = selectedMission + 1;
    if (next >= MISSIONS.length) {
      screen = SCREEN_TITLE;
      announce('Campaign complete. Pick a sortie to fly again.');
      return;
    }
    startMission(next);
  }

  function finishSortie() {
    world.state.campaignScore += world.state.score;
    if (world.state.campaignScore > best) {
      best = world.state.campaignScore;
      saveBest(best);
    }
    screen = SCREEN_DONE;
    announce(`Sortie complete. Score ${world.state.score}. Campaign ${world.state.campaignScore}.`);
  }

  function endGame(cause) {
    overCause = cause;
    world.state.campaignScore += world.state.score;
    if (world.state.campaignScore > best) {
      best = world.state.campaignScore;
      saveBest(best);
    }
    screen = SCREEN_OVER;
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_MISSION_1) startMission(0);
      else if (actions & ACTION_MISSION_2) startMission(1);
      else if (actions & ACTION_MISSION_3) startMission(2);
      else if (actions & ACTION_CONFIRM) startMission(selectedMission);
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_MISSION_1) startMission(0);
      else if (actions & ACTION_MISSION_2) startMission(1);
      else if (actions & ACTION_MISSION_3) startMission(2);
      else if (actions & ACTION_CONFIRM) startMission(selectedMission);
    } else if (screen === SCREEN_DONE) {
      if (actions & ACTION_MISSION_1) startMission(0);
      else if (actions & ACTION_MISSION_2) startMission(1);
      else if (actions & ACTION_MISSION_3) startMission(2);
      else if (actions & ACTION_CONFIRM) nextMission();
    }
  }

  // Clicking a mission row on the title screen starts that sortie.
  canvas.addEventListener('pointerdown', (event) => {
    if (screen !== SCREEN_TITLE) return;
    const point = renderer.toLogical(event.clientX, event.clientY);
    for (const button of titleButtons()) {
      if (point.x >= button.x && point.x <= button.x + button.width && point.y >= button.y && point.y <= button.y + button.height) {
        startMission(button.index);
        return;
      }
    }
  });

  function step() {
    if (screen === SCREEN_TITLE) {
      // Attract mode: the plane flies itself behind the title.
      world.step(STEP, { pitch: 0, roll: Math.sin(world.state.elapsed * 0.2) * 0.3, throttle: 0.6 }, true);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const controls = input.controls(STEP);
    const events = world.step(STEP, controls, false);
    audio.engine(controls.throttle, world.state.plane.speed, true);
    if (events & EVENT_RING) audio.ring();
    if (events & EVENT_LOW_FUEL) announce('Low fuel.');
    if (events & EVENT_FUEL_EMPTY) announce('Fuel empty — gliding.');
    if (events & EVENT_LANDED) {
      audio.fanfare();
      finishSortie();
    } else if (events & EVENT_CRASH) {
      audio.crash();
      endGame(world.state.fuelEmpty ? 'fuel' : 'crash');
    } else if (events & EVENT_MISSION_DONE) {
      finishSortie();
    }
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
      audio.engine(0, 0, false);
    }
    const camera = renderer.draw(world.state, { now, screen });
    const context = renderer.context();
    if (screen === SCREEN_TITLE) drawTitle(context, best);
    else if (screen === SCREEN_PLAY) drawHud(context, world.state, camera, best, { now });
    else if (screen === SCREEN_PAUSED) {
      drawHud(context, world.state, camera, best, { now });
      drawPaused(context);
    } else if (screen === SCREEN_OVER) drawOver(context, world.state, best, overCause);
    else if (screen === SCREEN_DONE) drawDone(context, world.state, best, selectedMission >= MISSIONS.length - 1);
  }

  // Leaving the tab pauses a running game rather than letting it fly unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Skyline Courier. Press Space or click a sortie to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
