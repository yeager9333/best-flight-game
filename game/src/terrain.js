// The valley the sorties fly over: one deterministic height function, so the
// terrain a pilot sees is the same every run and the screenshots repeat.
// x is lateral (metres, 0 is the runway centreline), z is distance down the
// course, y is altitude above sea level. The runway strip is flattened.
import { hash2, smoothstep } from './random.js';

export const RUNWAY = { x: 0, halfWidth: 14, z0: 0, z1: 0 };

/** The river's centreline wanders across the valley as z grows. */
export function riverX(z) {
  return 190 * Math.sin(z * 0.0016 + 0.8) - 60;
}

/** A farm road that follows the valley floor. */
export function roadX(z) {
  return -130 + 46 * Math.sin(z * 0.001 + 2.0);
}

function hills(x, z) {
  return (
    15 * Math.sin(x * 0.008 + 1.7) * Math.cos(z * 0.006) +
    9 * Math.sin(x * 0.021 + z * 0.011) +
    5 * Math.sin(z * 0.017 + x * 0.003) +
    3 * Math.sin(x * 0.05 - z * 0.03)
  );
}

/**
 * Ground height at (x, z). `canyon` raises steep walls either side of the
 * course; the runway's own stretch is graded flat whatever the mission.
 */
export function terrainHeight(x, z, canyon) {
  let h = hills(x, z);
  if (canyon) {
    const wall = Math.max(0, Math.abs(x) - 130);
    h += wall * 0.55 + wall * wall * 0.002;
  }
  // Flatten the runway: full flat on the strip, blending out over 60 m.
  const inRunwayZ = smoothstep(RUNWAY.z0 - 120, RUNWAY.z0 + 60, z) * (1 - smoothstep(RUNWAY.z1 - 60, RUNWAY.z1 + 160, z));
  const nearCentre = 1 - smoothstep(RUNWAY.halfWidth + 18, RUNWAY.halfWidth + 70, Math.abs(x));
  const flat = inRunwayZ * nearCentre;
  return h * (1 - flat);
}

/**
 * What the ground looks like at (x, z): 'grass', 'field', 'forest', 'river',
 * 'road' or 'runway'. Fields are 140 m squares with a seeded crop colour.
 */
export function terrainKind(x, z) {
  if (z >= RUNWAY.z0 && z <= RUNWAY.z1 && Math.abs(x) < RUNWAY.halfWidth + 2) return 'runway';
  if (Math.abs(x - riverX(z)) < 17) return 'river';
  if (Math.abs(x - roadX(z)) < 4) return 'road';
  const cellX = Math.floor(x / 140);
  const cellZ = Math.floor(z / 140);
  const roll = hash2(cellX, cellZ);
  if (roll < 0.16) return 'forest';
  if (roll < 0.38) return 'field';
  return 'grass';
}

/** A seeded cloud bank: each cloud has a fixed world position and size. */
export function makeClouds(random, count) {
  const clouds = [];
  for (let i = 0; i < count; i += 1) {
    clouds.push({
      x: (random() - 0.5) * 2600,
      y: 190 + random() * 130,
      z: random() * 4200,
      size: 60 + random() * 130,
    });
  }
  return clouds;
}
