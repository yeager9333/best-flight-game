// The screenshot scenes behind ?shot=start|play|landed|crash. Each one flies
// the real rules forward from a fresh world for a fixed number of steps,
// steered by a simple autopilot (aim at the next ring, flare for the strip),
// so the frame is what a real game looks like and the same seed always
// gives the same frame.
import { STEP } from './config.js';
import { EVENT_CRASH, EVENT_LANDED, EVENT_MISSION_DONE } from './world.js';
import { SCREEN_DONE, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './hud.js';
import { clamp, wrapAngle } from './random.js';
import { RUNWAY, terrainHeight } from './terrain.js';

const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 240;

/** Steer toward a point ahead: bank into the heading error, pitch to its height. */
function steerTo(plane, targetX, targetY, targetZ, throttle) {
  const dx = targetX - plane.x;
  const dz = Math.max(1, targetZ - plane.z);
  const wantedHeading = Math.atan2(dx, dz);
  const headingError = wrapAngle(wantedHeading - plane.heading);
  const roll = clamp(headingError * 1.6, -1, 1);
  const pitch = clamp((targetY - plane.y) / 55, -1, 1);
  return { pitch, roll, throttle };
}

/** The final approach: slow down, line up on the centreline, flare low. */
function landApproach(world) {
  const state = world.state;
  const plane = state.plane;
  const groundAhead = terrainHeight(0, plane.z + 250, false);
  const groundHere = terrainHeight(plane.x, plane.z, false);
  // Aim upwind of the centreline with a short lookahead, so a crosswind
  // cannot carry the plane off the strip before the heading catches up.
  const aimX = 0 - state.wind * 2.5;
  const wantedHeading = Math.atan2(aimX - plane.x, 150);
  const headingError = wrapAngle(wantedHeading - plane.heading);
  const roll = clamp(headingError * 2.2, -1, 1);
  let throttle = 0.3;
  let pitch;
  if (plane.z < RUNWAY.z0 - 300) {
    // Still on the way in: descend firmly toward 25 m over the threshold.
    pitch = clamp((groundAhead + 25 - plane.y) / 100, -0.3, 0.4);
    throttle = 0.45;
  } else if (plane.y - groundHere > 14) {
    // Over the strip, easing down toward a few metres.
    pitch = clamp((groundHere + 4 - plane.y) / 80, -0.4, 0.3);
    throttle = 0.25;
  } else {
    // Flare: power right back, keep a small descent so she settles onto
    // the strip instead of floating past it.
    pitch = plane.y - groundHere > 5 ? -0.15 : -0.25;
    throttle = 0.1;
  }
  return { pitch, roll, throttle };
}

/** The autopilot for one step: rings first, then the runway. */
function autopilot(world) {
  const state = world.state;
  const plane = state.plane;
  const ring = world.nextRing();
  if (ring !== null) return steerTo(plane, ring.x, ring.y, ring.z, 0.72);
  return landApproach(world);
}

/**
 * Set `world` to the named scene (start, play, landed or crash; any other
 * name is start) and return the screen to draw over it and the best score.
 */
export function stageShot(name, world) {
  // The landing scene flies the third sortie: it is the one that ends on
  // the runway. The other scenes fly the first sortie.
  world.reset(name === 'landed' ? 2 : 0);
  if (name !== 'play' && name !== 'landed' && name !== 'crash') {
    for (let index = 0; index < 5 / STEP; index += 1) world.step(STEP, autopilot(world), true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
      world.step(STEP, autopilot(world), false);
      if (world.state.crashed || world.state.missionDone) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // landed / crash: fly the whole first sortie on autopilot.
  let events = 0;
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
    // The crash scene dives for the ground twelve seconds in.
    const controls = name === 'crash' && index > 12 * 60 ? { pitch: -1, roll: 0.4, throttle: 1 } : autopilot(world);
    events = world.step(STEP, controls, false);
    if (events & EVENT_LANDED) break;
    if (events & EVENT_CRASH) break;
    if (events & EVENT_MISSION_DONE) break;
  }
  if (world.state.crashed) return { screen: SCREEN_OVER, best: world.state.score, cause: 'crash' };
  return { screen: SCREEN_DONE, best: world.state.score, cause: 'landed' };
}
