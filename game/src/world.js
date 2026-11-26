// The game's rules and state, with no drawing and no browser in it: the
// aircraft, its fuel, the rings, the runway, wind, score and the three
// missions. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react without the world knowing about screens or
// sound. Nothing here allocates after createWorld returns.
import { FUEL, LANDING_BONUS, FUEL_BONUS_PER_POINT, MISSION_BONUS, MISSIONS, PLANE, STEP } from './config.js';
import { clamp, wrapAngle } from './random.js';
import { RUNWAY, makeClouds, riverX, terrainHeight } from './terrain.js';

export const EVENT_RING = 1;
export const EVENT_MISSED_RING = 2;
export const EVENT_LANDED = 4;
export const EVENT_CRASH = 8;
export const EVENT_FUEL_EMPTY = 16;
export const EVENT_MISSION_DONE = 32;
export const EVENT_LOW_FUEL = 64;

const MAX_RINGS = 8;

/** Where the next ring sits: far enough ahead to fly to, close enough to see. */
function ringAltitude(mission, index, random) {
  const base = 55 + random() * 30;
  return mission.canyon ? base * 0.8 : base;
}

export function createWorld(random) {
  const clouds = makeClouds(random, 16);
  const rings = [];
  for (let i = 0; i < MAX_RINGS; i += 1) {
    rings.push({ x: 0, y: 0, z: 0, radius: 20, state: 'later' });
  }
  const plane = {
    x: 0, y: PLANE.startAltitude, z: 0,
    heading: 0, pitch: 0, roll: 0,
    speed: PLANE.startSpeed, throttle: 0.65,
    verticalSpeed: 0,
  };
  const state = {
    plane,
    rings,
    clouds,
    missionIndex: 0,
    mission: MISSIONS[0],
    score: 0,
    campaignScore: 0,
    ringsPassed: 0,
    ringsTotal: MISSIONS[0].rings,
    fuel: MISSIONS[0].fuel,
    fuelEmpty: false,
    lowFuelWarned: false,
    elapsed: 0,
    wind: 0,
    windGust: 0,
    landed: false,
    crashed: false,
    missionDone: false,
    message: '',
    messageTimer: 0,
  };

  function courseEnd() {
    return RUNWAY.z1 + 60;
  }

  function placeRings() {
    const mission = state.mission;
    let x = 0;
    for (let i = 0; i < MAX_RINGS; i += 1) {
      const ring = rings[i];
      if (i >= mission.rings) {
        ring.state = 'off';
        continue;
      }
      // The course weaves: each ring steps sideways, never beyond the valley.
      x = clamp(x + (random() - 0.5) * 260, -190, 190);
      if (mission.canyon) x = clamp(x, -110, 110);
      ring.x = x;
      ring.z = 420 + i * mission.ringGap;
      ring.y = terrainHeight(x, ring.z, mission.canyon) + ringAltitude(mission, i, random);
      ring.radius = mission.ringRadius;
      ring.state = 'later';
    }
    // The runway waits past the last ring.
    RUNWAY.z0 = 420 + (mission.rings - 1) * mission.ringGap + 480;
    RUNWAY.z1 = RUNWAY.z0 + 620;
    rings[0].state = 'next';
  }

  function reset(missionIndex) {
    state.missionIndex = missionIndex;
    state.mission = MISSIONS[missionIndex];
    state.ringsTotal = state.mission.rings;
    state.score = 0;
    state.ringsPassed = 0;
    state.fuel = state.mission.fuel;
    state.fuelEmpty = false;
    state.lowFuelWarned = false;
    state.elapsed = 0;
    state.landed = false;
    state.crashed = false;
    state.missionDone = false;
    state.message = '';
    state.messageTimer = 0;
    plane.x = 0;
    plane.y = PLANE.startAltitude;
    plane.z = 0;
    plane.heading = 0;
    plane.pitch = 0;
    plane.roll = 0;
    plane.speed = PLANE.startSpeed;
    plane.throttle = 0.65;
    plane.verticalSpeed = 0;
    placeRings();
  }

  function nextRing() {
    for (let i = 0; i < state.ringsTotal; i += 1) {
      if (rings[i].state === 'next') return rings[i];
    }
    return null;
  }

  /** Promote the first ring still waiting to be the next one to fly. */
  function advanceNextRing() {
    for (let i = 0; i < state.ringsTotal; i += 1) {
      if (rings[i].state === 'later') {
        rings[i].state = 'next';
        return;
      }
    }
  }

  function markMessage(text, seconds) {
    state.message = text;
    state.messageTimer = seconds;
  }

  /**
   * One fixed step. `controls` is { pitch: -1..1 (up positive), roll: -1..1
   * (right positive), throttle: 0..1 }. With `harmless` set (the title
   * screen's backdrop) the plane flies itself and nothing scores or ends.
   */
  function step(dt, controls, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;

    // Wind: a steady push plus slow gusts that grow with the mission.
    const mission = state.mission;
    state.windGust = mission.wind * Math.sin(state.elapsed * 0.35) + mission.wind * 0.5 * Math.sin(state.elapsed * 1.1 + 2);
    state.wind = state.windGust;

    const targetRoll = clamp(controls.roll, -1, 1) * PLANE.maxRoll;
    const targetPitch = clamp(controls.pitch, -1, 1) * PLANE.maxPitch;
    const rollRate = PLANE.rollRate * dt;
    plane.roll += clamp(targetRoll - plane.roll, -rollRate, rollRate);
    const pitchRate = PLANE.pitchRate * dt;
    plane.pitch += clamp(targetPitch - plane.pitch, -pitchRate, pitchRate);

    if (!harmless && !state.fuelEmpty) {
      plane.throttle = clamp(controls.throttle, 0, 1);
    } else if (state.fuelEmpty) {
      plane.throttle = 0;
    }
    const targetSpeed = PLANE.minSpeed + plane.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
    const speedRate = PLANE.accel * dt;
    plane.speed += clamp(targetSpeed - plane.speed, -speedRate, speedRate);
    // Climbing bleeds speed; diving buys a little back.
    plane.speed = clamp(plane.speed - Math.sin(plane.pitch) * PLANE.climbPenalty * dt, PLANE.minSpeed * 0.55, PLANE.maxSpeed * 1.08);

    plane.heading = wrapAngle(plane.heading + plane.roll * PLANE.turnRate * dt * (0.35 + plane.speed / 130));
    const forwardX = Math.sin(plane.heading) * Math.cos(plane.pitch);
    const forwardY = Math.sin(plane.pitch);
    const forwardZ = Math.cos(plane.heading) * Math.cos(plane.pitch);
    const prevZ = plane.z;
    plane.x += (forwardX * plane.speed + state.wind) * dt;
    plane.y += forwardY * plane.speed * dt;
    plane.z += forwardZ * plane.speed * dt;
    plane.verticalSpeed = forwardY * plane.speed;
    // The valley is wide but not endless: soft walls push the plane back.
    if (plane.x > 420) { plane.x = 420; plane.heading -= 0.02; }
    if (plane.x < -420) { plane.x = -420; plane.heading += 0.02; }

    if (!harmless) {
      // Fuel: throttle is what drinks it.
      if (!state.fuelEmpty) {
        state.fuel -= (FUEL.idle + plane.throttle * FUEL.full) * dt;
        if (state.fuel <= 20 && !state.lowFuelWarned) {
          state.lowFuelWarned = true;
          events |= EVENT_LOW_FUEL;
          markMessage('LOW FUEL — make the runway count', 3);
        }
        if (state.fuel <= 0) {
          state.fuel = 0;
          state.fuelEmpty = true;
          events |= EVENT_FUEL_EMPTY;
          markMessage('FUEL EMPTY — gliding, find the strip', 4);
        }
      }

      // Rings: crossing a ring's plane inside its circle scores.
      const ring = nextRing();
      if (ring !== null && prevZ < ring.z && plane.z >= ring.z) {
        const dx = plane.x - ring.x;
        const dy = plane.y - ring.y;
        if (dx * dx + dy * dy < ring.radius * ring.radius) {
          ring.state = 'done';
          state.ringsPassed += 1;
          const points = mission.points;
          state.score += points;
          events |= EVENT_RING;
          markMessage(`RING ${state.ringsPassed}/${state.ringsTotal}  +${points}`, 1.6);
          advanceNextRing();
          const following = nextRing();
          if (following === null) {
            // Last ring: missions 1 and 2 end here; mission 3 needs the landing.
            if (missionIndexIsLanding(state.missionIndex)) {
              markMessage('ALL RINGS — line up for the runway', 3);
            } else {
              state.missionDone = true;
              state.score += MISSION_BONUS;
              events |= EVENT_MISSION_DONE;
            }
          }
        } else {
          ring.state = 'missed';
          events |= EVENT_MISSED_RING;
          markMessage('RING MISSED — keep flying', 1.6);
          advanceNextRing();
          const following = nextRing();
          if (following === null && !missionIndexIsLanding(state.missionIndex)) {
            state.missionDone = true;
            events |= EVENT_MISSION_DONE;
          }
        }
      }

      // Ground: a gentle touchdown on the strip lands; anything else crashes.
      const ground = terrainHeight(plane.x, plane.z, mission.canyon);
      const overRunway = plane.z >= RUNWAY.z0 && plane.z <= RUNWAY.z1 && Math.abs(plane.x) < RUNWAY.halfWidth + 6;
      if (plane.y <= ground + 1.5) {
        if (overRunway && Math.abs(plane.roll) < 0.18 && plane.verticalSpeed > -6.5 && plane.speed < 78) {
          state.landed = true;
          state.missionDone = true;
          const fuelBonus = Math.round(state.fuel) * FUEL_BONUS_PER_POINT;
          state.score += LANDING_BONUS + fuelBonus;
          events |= EVENT_LANDED | EVENT_MISSION_DONE;
          markMessage(`TOUCHDOWN! Landing +${LANDING_BONUS}, fuel +${fuelBonus}`, 4);
        } else {
          state.crashed = true;
          events |= EVENT_CRASH;
        }
      }
      // Past the runway with no landing: the sortie is over.
      if (!state.missionDone && !state.crashed && plane.z > courseEnd()) {
        if (missionIndexIsLanding(state.missionIndex)) {
          state.missionDone = true;
          events |= EVENT_MISSION_DONE;
          markMessage('OVERSHOT THE STRIP — sortie over', 3);
        } else {
          state.missionDone = true;
          events |= EVENT_MISSION_DONE;
        }
      }
    }
    return events;
  }

  function missionIndexIsLanding(index) {
    return index === MISSIONS.length - 1;
  }

  reset(0);
  return { state, reset, step, nextRing, courseEnd };
}
