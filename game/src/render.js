// Drawing only: the world and the aircraft, pixels out. A chase camera sits
// behind and above the plane; terrain is painted as depth rows of small
// quads, far to near, each coloured by what the ground is there (field,
// forest, river, road, runway), so the valley reads as real country from
// the air. Nothing here knows about screens or rules.
import { FIELD, PALETTE } from './config.js';
import { clamp, hash2 } from './random.js';
import { RUNWAY, riverX, terrainHeight, terrainKind } from './terrain.js';

const FOCAL = 760;
const ROWS = 24;
const COLS = 20;
const ROW_RATIO = 1.2;
const ROW_FIRST = 30;

/** The chase camera for this frame: position, heading and look-down angle. */
export function cameraFor(state) {
  const plane = state.plane;
  const heading = plane.heading;
  const forwardX = Math.sin(heading);
  const forwardZ = Math.cos(heading);
  return {
    x: plane.x - forwardX * 17,
    y: plane.y + 5.2,
    z: plane.z - forwardZ * 17,
    heading,
    alpha: -(0.1 + plane.pitch * 0.35),
    focal: FOCAL,
  };
}

/** Project a world point into logical screen space; null when behind the camera. */
export function project(camera, x, y, z) {
  const dx = x - camera.x;
  const dy = y - camera.y;
  const dz = z - camera.z;
  const cosH = Math.cos(camera.heading);
  const sinH = Math.sin(camera.heading);
  const xc = dx * cosH - dz * sinH;
  const zc = dx * sinH + dz * cosH;
  const cosA = Math.cos(camera.alpha);
  const sinA = Math.sin(camera.alpha);
  const y2 = dy * cosA - zc * sinA;
  const z2 = dy * sinA + zc * cosA;
  if (z2 < 2) return null;
  return {
    x: FIELD.width / 2 + (xc / z2) * camera.focal,
    y: FIELD.height / 2 - (y2 / z2) * camera.focal,
    depth: z2,
  };
}

function mix(hexA, hexB, t) {
  const a = Number.parseInt(hexA.slice(1), 16);
  const b = Number.parseInt(hexB.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
  const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
  return `rgb(${r},${g},${bl})`;
}

function kindColour(kind, cellX, cellZ) {
  const roll = hash2(cellX, cellZ);
  if (kind === 'river') return PALETTE.river;
  if (kind === 'road') return PALETTE.road;
  if (kind === 'runway') return PALETTE.runway;
  if (kind === 'forest') return roll < 0.5 ? PALETTE.forest : '#356f33';
  if (kind === 'field') return roll < 0.5 ? PALETTE.fieldGold : PALETTE.fieldGreen;
  return roll < 0.5 ? PALETTE.grass : PALETTE.grassDark;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, dpr: 1 };
  let frame = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    view.dpr = ratio;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  function horizonY(camera) {
    return FIELD.height / 2 + Math.tan(camera.alpha) * camera.focal;
  }

  function drawSky(state, camera) {
    const horizon = horizonY(camera);
    const dusk = state.mission.dusk;
    const gradient = context.createLinearGradient(0, 0, 0, Math.max(horizon, 1));
    gradient.addColorStop(0, dusk ? PALETTE.duskTop : PALETTE.skyTop);
    gradient.addColorStop(0.55, dusk ? PALETTE.duskMid : PALETTE.skyMid);
    gradient.addColorStop(1, dusk ? PALETTE.duskHorizon : PALETTE.skyHorizon);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, Math.max(horizon, 1));
    // The sun hangs low ahead-left; its place on screen slides with heading.
    const sunX = FIELD.width * 0.72 - wrapHeading(camera.heading) * 260;
    const sunY = horizon - 130;
    context.fillStyle = dusk ? '#ffcf8a' : PALETTE.sun;
    context.beginPath();
    context.arc(sunX, sunY, dusk ? 34 : 28, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = dusk ? 'rgba(255, 190, 120, 0.25)' : 'rgba(255, 243, 196, 0.35)';
    context.beginPath();
    context.arc(sunX, sunY, 52, 0, Math.PI * 2);
    context.fill();
    // Mountain ridges, two layers, parallaxed by heading.
    drawRidge(horizon, camera.heading * 300, 150, PALETTE.mountainFar, 0.011, 3);
    drawRidge(horizon, camera.heading * 520 + 400, 95, PALETTE.mountainNear, 0.017, 7);
  }

  function wrapHeading(heading) {
    let h = heading;
    while (h > Math.PI) h -= Math.PI * 2;
    while (h < -Math.PI) h += Math.PI * 2;
    return h;
  }

  function drawRidge(horizon, offset, height, colour, frequency, seed) {
    context.fillStyle = colour;
    context.beginPath();
    context.moveTo(0, horizon);
    for (let x = 0; x <= FIELD.width; x += 16) {
      const peak = height * (0.45 + 0.55 * Math.abs(Math.sin((x + offset) * frequency + seed)));
      context.lineTo(x, horizon - peak);
    }
    context.lineTo(FIELD.width, horizon);
    context.closePath();
    context.fill();
  }

  function drawTerrain(state, camera) {
    const horizon = horizonY(camera);
    const canyon = state.mission.canyon;
    // Haze below the horizon first: the farthest terrain row never quite
    // reaches it, and the gap would otherwise show the page behind.
    context.fillStyle = state.mission.dusk ? PALETTE.duskHorizon : PALETTE.skyHorizon;
    context.fillRect(0, horizon, FIELD.width, FIELD.height - horizon);
    const cosH = Math.cos(camera.heading);
    const sinH = Math.sin(camera.heading);
    // right vector in world space
    const rightX = cosH;
    const rightZ = -sinH;
    const forwardX = sinH;
    const forwardZ = cosH;
    // Projected points per row, reused across strips.
    let prev = null;
    let depth = ROW_FIRST;
    for (let row = 0; row < ROWS; row += 1) {
      const spread = depth * 0.95;
      const points = [];
      for (let col = 0; col <= COLS; col += 1) {
        const u = (col / COLS) * 2 - 1;
        const wx = camera.x + forwardX * depth + rightX * u * spread;
        const wz = camera.z + forwardZ * depth + rightZ * u * spread;
        const wy = terrainHeight(wx, wz, canyon);
        points.push({ p: project(camera, wx, wy, wz), wx, wz });
      }
      if (prev !== null) {
        for (let col = 0; col < COLS; col += 1) {
          const a = prev.points[col];
          const b = prev.points[col + 1];
          const c = points[col + 1];
          const d = points[col];
          if (!a.p || !b.p || !c.p || !d.p) continue;
          const midX = (a.wx + b.wx + c.wx + d.wx) / 4;
          const midZ = (a.wz + b.wz + c.wz + d.wz) / 4;
          const kind = terrainKind(midX, midZ);
          let colour = kindColour(kind, Math.floor(midX / 140), Math.floor(midZ / 140));
          // Fog: far ground fades into the horizon haze.
          const fog = clamp((prev.depth - 240) / 1500, 0, 0.72);
          if (fog > 0) colour = mix(colour, state.mission.dusk ? PALETTE.duskHorizon : PALETTE.skyHorizon, fog);
          context.fillStyle = colour;
          context.beginPath();
          context.moveTo(a.p.x, a.p.y);
          context.lineTo(b.p.x, b.p.y);
          context.lineTo(c.p.x, c.p.y);
          context.lineTo(d.p.x, d.p.y);
          context.closePath();
          context.fill();
          // Runway centreline dashes.
          if (kind === 'runway' && Math.abs(midX) < 3 && Math.floor(midZ / 40) % 2 === 0) {
            context.fillStyle = PALETTE.runwayLine;
            context.beginPath();
            context.moveTo(a.p.x, a.p.y);
            context.lineTo(b.p.x, b.p.y);
            context.lineTo(c.p.x, c.p.y);
            context.lineTo(d.p.x, d.p.y);
            context.closePath();
            context.fill();
          }
        }
      }
      prev = { points, depth };
      depth *= ROW_RATIO;
    }
    // Fill any gap between the horizon and the farthest row.
    context.fillStyle = state.mission.dusk ? PALETTE.duskHorizon : PALETTE.skyHorizon;
    context.fillRect(0, horizon - 2, FIELD.width, 4);
  }

  function drawClouds(state, camera) {
    const clouds = state.clouds;
    for (let i = 0; i < clouds.length; i += 1) {
      const cloud = clouds[i];
      if (cloud.z < state.plane.z - 80) cloud.z += 4200;
      const p = project(camera, cloud.x, cloud.y, cloud.z);
      if (!p || p.x < 40 || p.x > FIELD.width - 40 || p.y < 20 || p.y > FIELD.height - 40) continue;
      // A cloud the plane is about to fly through would be thousands of
      // pixels wide: leave it out until it is a sensible size.
      if (p.depth < 150) continue;
      const size = Math.min(240, (cloud.size * camera.focal) / p.depth);
      if (size < 4) continue;
      const alpha = clamp(1.15 - p.depth / 2600, 0.25, 0.9);
      context.fillStyle = state.mission.dusk ? `rgba(255, 214, 180, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
      // One fill per puff: ellipses in a single path are joined by straight
      // lines when filled, which cuts a notch out of the cloud's edge.
      for (const [ox, oy, rx, ry] of [[0, 0, 1, 0.36], [-0.55, 0.08, 0.6, 0.28], [0.55, 0.06, 0.65, 0.3]]) {
        context.beginPath();
        context.ellipse(p.x + ox * size, p.y + oy * size, rx * size, ry * size, 0, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawRings(state, camera) {
    const ordered = [];
    for (let i = 0; i < state.ringsTotal; i += 1) {
      const ring = state.rings[i];
      if (ring.state === 'off') continue;
      const p = project(camera, ring.x, ring.y, ring.z);
      if (!p) continue;
      ordered.push({ ring, p });
    }
    ordered.sort((a, b) => b.p.depth - a.p.depth);
    for (const entry of ordered) {
      const { ring, p } = entry;
      // A ring the plane has just flown through is a few metres ahead: its
      // circle would be thousands of pixels wide, so leave it out.
      if (p.depth < 30) continue;
      const radius = (ring.radius * camera.focal) / p.depth;
      if (radius < 2) continue;
      const colour = ring.state === 'next' ? PALETTE.ringNext : ring.state === 'done' ? PALETTE.ringDone : PALETTE.ringLater;
      const alpha = ring.state === 'later' ? 0.55 : 1;
      context.globalAlpha = alpha;
      if (ring.state === 'next') {
        const pulse = 1 + 0.08 * Math.sin(frame * 0.12);
        context.strokeStyle = colour;
        context.lineWidth = 10;
        context.globalAlpha = 0.25 * alpha;
        context.beginPath();
        context.arc(p.x, p.y, radius * pulse, 0, Math.PI * 2);
        context.stroke();
        context.globalAlpha = alpha;
      }
      context.strokeStyle = colour;
      context.lineWidth = Math.max(2, radius * 0.09);
      context.beginPath();
      context.arc(p.x, p.y, radius, 0, Math.PI * 2);
      context.stroke();
      // One small light at each compass point of the ring. Each dot gets
      // its own path: arcs in one path are joined by lines when filled,
      // which would paint a diamond across the whole ring.
      context.fillStyle = colour;
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
        context.beginPath();
        context.arc(p.x + dx * radius, p.y + dy * radius, 5, 0, Math.PI * 2);
        context.fill();
      }
      if (ring.state === 'next') {
        context.fillStyle = PALETTE.text;
        context.font = `600 ${Math.max(13, Math.min(20, radius * 0.5))}px ${'system-ui, sans-serif'}`;
        context.textAlign = 'center';
        context.fillText(`${Math.round(p.depth)} m`, p.x, p.y - radius - 12);
      }
      context.globalAlpha = 1;
    }
  }

  function drawPlaneShadow(state, camera) {
    const plane = state.plane;
    const ground = terrainHeight(plane.x, plane.z, state.mission.canyon);
    const p = project(camera, plane.x, ground + 1, plane.z);
    if (!p) return;
    const heightAbove = Math.max(1, plane.y - ground);
    const size = clamp(2600 / heightAbove, 8, 90);
    context.fillStyle = `rgba(10, 20, 10, ${clamp(0.4 - heightAbove / 500, 0.06, 0.35)})`;
    context.beginPath();
    context.ellipse(p.x, p.y, size, size * 0.28, 0, 0, Math.PI * 2);
    context.fill();
  }

  function drawPlane(state, view) {
    const plane = state.plane;
    const cx = FIELD.width / 2;
    const cy = FIELD.height * 0.66 + plane.pitch * 40;
    context.save();
    context.translate(cx, cy);
    context.rotate(plane.roll);
    const scale = 1 + plane.throttle * 0.08;
    context.scale(scale, scale);
    // Wings, seen from behind and slightly above.
    context.fillStyle = PALETTE.planeBody;
    context.beginPath();
    context.moveTo(-118, 6);
    context.lineTo(-30, -6);
    context.lineTo(30, -6);
    context.lineTo(118, 6);
    context.lineTo(112, 16);
    context.lineTo(28, 12);
    context.lineTo(-28, 12);
    context.lineTo(-112, 16);
    context.closePath();
    context.fill();
    // Wingtip navigation lights, blinking. Each dot gets its own path:
    // arcs in one path are joined by lines when filled.
    const blink = Math.floor(view.now / 450) % 2 === 0;
    if (blink) {
      context.fillStyle = '#ff4d4d';
      context.beginPath();
      context.arc(-116, 10, 5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#4dff88';
      context.beginPath();
      context.arc(116, 10, 5, 0, Math.PI * 2);
      context.fill();
    }
    // Horizontal stabiliser at the tail, so the silhouette reads as a plane.
    context.fillStyle = '#d5dde6';
    context.beginPath();
    context.moveTo(-44, 44);
    context.lineTo(-10, 38);
    context.lineTo(10, 38);
    context.lineTo(44, 44);
    context.lineTo(40, 50);
    context.lineTo(10, 48);
    context.lineTo(-10, 48);
    context.lineTo(-40, 50);
    context.closePath();
    context.fill();
    // Fuselage, tail at the bottom (near the camera), nose away at the top.
    const body = context.createLinearGradient(-16, 0, 16, 0);
    body.addColorStop(0, '#c9d4de');
    body.addColorStop(0.5, PALETTE.planeBody);
    body.addColorStop(1, '#b9c6d2');
    context.fillStyle = body;
    context.beginPath();
    context.moveTo(-13, 52);
    context.lineTo(-9, -58);
    context.lineTo(0, -72);
    context.lineTo(9, -58);
    context.lineTo(13, 52);
    context.lineTo(0, 60);
    context.closePath();
    context.fill();
    // Orange cheatline down the fuselage.
    context.fillStyle = PALETTE.planeAccent;
    context.fillRect(-2.5, -58, 5, 108);
    // Canopy.
    context.fillStyle = '#9fd4ef';
    context.beginPath();
    context.ellipse(0, -34, 7, 16, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.65)';
    context.beginPath();
    context.ellipse(-2, -40, 2.5, 6, 0, 0, Math.PI * 2);
    context.fill();
    // Tail fin with the call sign.
    context.fillStyle = PALETTE.planeAccent;
    context.beginPath();
    context.moveTo(-3, 52);
    context.lineTo(-3, 74);
    context.lineTo(10, 74);
    context.lineTo(12, 52);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.text;
    context.font = 'bold 9px system-ui, sans-serif';
    context.textAlign = 'center';
    context.fillText('SK-01', 4, 66);
    // Spinning propeller disc at the nose.
    const prop = 0.5 + 0.5 * Math.sin(frame * 0.9);
    context.fillStyle = `rgba(200, 210, 220, ${0.25 + prop * 0.3})`;
    context.beginPath();
    context.ellipse(0, -70, 26, 5, 0, 0, Math.PI * 2);
    context.fill();
    // Exhaust shimmer when the throttle is open.
    if (plane.throttle > 0.55) {
      context.fillStyle = `rgba(255, 150, 60, ${0.25 + 0.2 * Math.sin(frame * 0.7)})`;
      context.beginPath();
      context.ellipse(0, 62, 7, 10 + plane.throttle * 8, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawRain(state) {
    if (!state.mission.dusk) return;
    context.strokeStyle = 'rgba(200, 215, 235, 0.28)';
    context.lineWidth = 1.5;
    context.beginPath();
    for (let i = 0; i < 90; i += 1) {
      const x = ((i * 173 + frame * 9) % 1400) - 60;
      const y = (i * 97 + frame * 26) % 760;
      context.moveTo(x, y);
      context.lineTo(x - 7, y + 22);
    }
    context.stroke();
  }

  function drawSpeedLines(state, view) {
    // Motion streaks at the screen edges, only while actually flying: a
    // frozen crash or landing frame must not keep them.
    if (view.screen !== 'play' || state.plane.speed < 100) return;
    const strength = clamp((state.plane.speed - 100) / 22, 0, 1);
    context.strokeStyle = `rgba(255, 255, 255, ${0.25 * strength})`;
    context.lineWidth = 2;
    context.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const y = 60 + i * 68 + ((frame * 3 + i * 53) % 68);
      context.moveTo(0, y);
      context.lineTo(46, y);
      context.moveTo(FIELD.width, y);
      context.lineTo(FIELD.width - 46, y);
    }
    context.stroke();
  }

  /** Paint one frame of the world (sky, terrain, rings, aircraft). */
  function draw(state, view) {
    frame += 1;
    resize();
    const camera = cameraFor(state);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(state, camera);
    drawTerrain(state, camera);
    drawClouds(state, camera);
    drawRings(state, camera);
    drawPlaneShadow(state, camera);
    drawPlane(state, view);
    drawRain(state);
    drawSpeedLines(state, view);
    return camera;
  }

  return {
    draw,
    /** Convert a client (mouse) position into logical playfield coordinates. */
    toLogical(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * FIELD.width;
      const y = ((clientY - rect.top) / rect.height) * FIELD.height;
      return { x, y };
    },
    context() {
      return context;
    },
    view() {
      return view;
    },
  };
}
