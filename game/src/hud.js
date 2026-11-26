// Drawing only: the HUD and the screens. The instruments are lit glass
// panels over the world: altitude, speed and heading tapes, a compass strip,
// an artificial horizon, throttle and fuel bars, and the mission panels.
import { FIELD, FONT, LANDING_BONUS, MISSIONS, PALETTE } from './config.js';
import { clamp } from './random.js';
import { project } from './render.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_DONE = 'done';

/** The three mission rows on the title screen, in logical coordinates. */
export function titleButtons() {
  return MISSIONS.map((mission, index) => ({
    index,
    x: 340,
    y: 296 + index * 78,
    width: 600,
    height: 64,
  }));
}

function panel(context, x, y, width, height) {
  context.fillStyle = PALETTE.panel;
  context.strokeStyle = PALETTE.panelEdge;
  context.lineWidth = 1;
  context.beginPath();
  context.roundRect(x, y, width, height, 10);
  context.fill();
  context.stroke();
}

function text(context, value, x, y, size, color, align, weight) {
  context.font = `${weight || 400} ${size}px ${FONT}`;
  context.fillStyle = color;
  context.textAlign = align || 'left';
  context.textBaseline = 'alphabetic';
  context.fillText(value, x, y);
}

function bar(context, x, y, width, height, fraction, colour, label) {
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.beginPath();
  context.roundRect(x, y, width, height, 4);
  context.fill();
  context.fillStyle = colour;
  context.beginPath();
  context.roundRect(x, y, width * clamp(fraction, 0, 1), height, 4);
  context.fill();
  text(context, label, x, y - 6, 11, PALETTE.muted, 'left', 600);
}

function headingDegrees(state) {
  const degrees = Math.round(((state.plane.heading * 180) / Math.PI) % 360);
  return (degrees + 360) % 360;
}

function drawCompass(context, state) {
  const cx = FIELD.width / 2;
  const heading = headingDegrees(state);
  panel(context, cx - 190, 14, 380, 44);
  context.save();
  context.beginPath();
  context.rect(cx - 190, 14, 380, 44);
  context.clip();
  const labels = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let offset = -180; offset <= 180; offset += 15) {
    const deg = (heading + offset + 360) % 360;
    const x = cx + offset * 2.1;
    const isCardinal = deg % 45 === 0;
    context.strokeStyle = isCardinal ? PALETTE.text : PALETTE.muted;
    context.lineWidth = isCardinal ? 2 : 1;
    context.beginPath();
    context.moveTo(x, 22);
    context.lineTo(x, isCardinal ? 36 : 30);
    context.stroke();
    if (isCardinal) text(context, labels[Math.round(deg / 45) % 8], x, 52, 12, PALETTE.text, 'center', 700);
  }
  context.restore();
  context.fillStyle = PALETTE.amber;
  context.beginPath();
  context.moveTo(cx - 6, 14);
  context.lineTo(cx + 6, 14);
  context.lineTo(cx, 24);
  context.closePath();
  context.fill();
  text(context, `${String(heading).padStart(3, '0')}°`, cx, 76, 13, PALETTE.amber, 'center', 700);
}

function drawHorizon(context, state) {
  const cx = FIELD.width - 92;
  const cy = FIELD.height - 92;
  const radius = 56;
  context.save();
  context.beginPath();
  context.arc(cx, cy, radius, 0, Math.PI * 2);
  context.clip();
  context.translate(cx, cy);
  context.rotate(-state.plane.roll);
  context.translate(0, state.plane.pitch * 90);
  context.fillStyle = '#5fa8dd';
  context.fillRect(-radius, -radius * 2, radius * 2, radius * 2);
  context.fillStyle = '#7a5a34';
  context.fillRect(-radius, 0, radius * 2, radius * 2);
  context.strokeStyle = PALETTE.text;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(-radius, 0);
  context.lineTo(radius, 0);
  context.stroke();
  context.restore();
  context.strokeStyle = PALETTE.panelEdge;
  context.lineWidth = 2;
  context.beginPath();
  context.arc(cx, cy, radius, 0, Math.PI * 2);
  context.stroke();
  // Fixed aircraft marker.
  context.fillStyle = PALETTE.amber;
  context.fillRect(cx - 22, cy - 2, 16, 4);
  context.fillRect(cx + 6, cy - 2, 16, 4);
  context.beginPath();
  context.arc(cx, cy, 3, 0, Math.PI * 2);
  context.fill();
  text(context, 'ATTITUDE', cx, cy + radius + 18, 11, PALETTE.muted, 'center', 600);
}

function drawRingArrow(context, state, camera) {
  const ring = state.rings.find((item) => item.state === 'next');
  if (!ring) return;
  const p = project(camera, ring.x, ring.y, ring.z);
  if (p && p.x > 60 && p.x < FIELD.width - 60 && p.y > 90 && p.y < FIELD.height - 90) return;
  // The next ring is off screen: point at it from the screen edge.
  const dx = ring.x - state.plane.x;
  const dz = ring.z - state.plane.z;
  const angle = Math.atan2(dx, dz) - state.plane.heading;
  const ax = FIELD.width / 2 + Math.sin(angle) * 300;
  const ay = FIELD.height / 2 - 40 - Math.cos(angle) * 180;
  const ex = clamp(ax, 80, FIELD.width - 80);
  const ey = clamp(ay, 110, FIELD.height - 110);
  context.save();
  context.translate(ex, ey);
  context.rotate(Math.atan2(ax - ex, -(ay - ey)) + Math.PI);
  context.fillStyle = PALETTE.ringNext;
  context.beginPath();
  context.moveTo(0, -14);
  context.lineTo(10, 10);
  context.lineTo(-10, 10);
  context.closePath();
  context.fill();
  context.restore();
  text(context, `NEXT RING ${Math.round(Math.hypot(dx, dz))} m`, ex, ey + 28, 12, PALETTE.ringNext, 'center', 700);
}

/** The in-flight instruments, drawn over the world every frame. */
export function drawHud(context, state, camera, best, view) {
  const plane = state.plane;
  const speedKmh = Math.round(plane.speed * 3.6);
  const altitude = Math.max(0, Math.round(plane.y));
  // Top-left: the flight instruments.
  panel(context, 16, 14, 208, 108);
  text(context, 'ALT', 30, 40, 11, PALETTE.muted, 'left', 600);
  text(context, `${altitude} m`, 30, 66, 24, PALETTE.text, 'left', 700);
  text(context, 'SPD', 30, 92, 11, PALETTE.muted, 'left', 600);
  text(context, `${speedKmh} km/h`, 30, 112, 20, PALETTE.text, 'left', 700);
  text(context, 'VSI', 150, 92, 11, PALETTE.muted, 'left', 600);
  text(context, `${plane.verticalSpeed >= 0 ? '+' : ''}${plane.verticalSpeed.toFixed(1)}`, 150, 112, 16, plane.verticalSpeed < -6 ? PALETTE.red : PALETTE.text, 'left', 700);
  drawCompass(context, state);
  // Top-right: the mission.
  panel(context, FIELD.width - 224, 14, 208, 108);
  text(context, state.mission.name.toUpperCase(), FIELD.width - 210, 40, 12, PALETTE.amber, 'left', 700);
  text(context, state.mission.place, FIELD.width - 210, 60, 12, PALETTE.muted, 'left');
  text(context, `SCORE ${state.score}`, FIELD.width - 210, 88, 18, PALETTE.text, 'left', 700);
  text(context, `RINGS ${state.ringsPassed}/${state.ringsTotal}   BEST ${best}`, FIELD.width - 210, 110, 12, PALETTE.muted, 'left', 600);
  // Bottom-left: throttle, fuel and wind.
  panel(context, 16, FIELD.height - 118, 250, 102);
  bar(context, 30, FIELD.height - 88, 222, 12, plane.throttle, PALETTE.green, `THROTTLE ${Math.round(plane.throttle * 100)}%`);
  bar(context, 30, FIELD.height - 52, 222, 12, state.fuel / 100, state.fuel < 20 ? PALETTE.red : PALETTE.amber, `FUEL ${Math.max(0, Math.round(state.fuel))}%`);
  const windText = state.wind >= 0 ? `WIND → ${Math.abs(state.wind).toFixed(0)} m/s` : `WIND ← ${Math.abs(state.wind).toFixed(0)} m/s`;
  text(context, windText, 30, FIELD.height - 26, 12, PALETTE.muted, 'left', 600);
  drawHorizon(context, state);
  drawRingArrow(context, state, camera);
  // Centre message, e.g. a ring scored or low fuel.
  if (state.messageTimer > 0 && state.message) {
    context.save();
    context.globalAlpha = clamp(state.messageTimer, 0, 1);
    text(context, state.message, FIELD.width / 2, 150, 26, PALETTE.amber, 'center', 800);
    context.restore();
  }
  // Pull-up warning when the ground is close and the nose is down.
  const groundBelow = plane.y - 20;
  if (groundBelow < 26 && plane.verticalSpeed < -2) {
    const blink = Math.floor(view.now / 200) % 2 === 0;
    if (blink) text(context, '⚠ PULL UP', FIELD.width / 2, FIELD.height * 0.52, 30, PALETTE.red, 'center', 800);
  }
  if (state.elapsed < 9) {
    text(context, '↑↓ pitch   ←→ bank & turn   SHIFT / CTRL throttle   mouse steers   P pause   M sound', FIELD.width / 2, FIELD.height - 18, 13, 'rgba(238,246,255,0.75)', 'center');
  }
}

function dim(context) {
  context.fillStyle = 'rgba(8, 14, 24, 0.55)';
  context.fillRect(0, 0, FIELD.width, FIELD.height);
}

function centrePanel(context, width, height) {
  const x = (FIELD.width - width) / 2;
  const y = (FIELD.height - height) / 2;
  panel(context, x, y, width, height);
  return { x, y };
}

/** Title screen: the game, its three sorties and how to fly. */
export function drawTitle(context, best) {
  dim(context);
  text(context, 'SKYLINE COURIER', FIELD.width / 2, 118, 58, PALETTE.text, 'center', 800);
  text(context, 'RING RUN  ·  a three-sortie flight game', FIELD.width / 2, 152, 18, PALETTE.amber, 'center', 600);
  text(context, 'Fly the rings, mind the fuel, and bring her home to the strip.', FIELD.width / 2, 182, 15, PALETTE.muted, 'center');
  for (const button of titleButtons()) {
    const mission = MISSIONS[button.index];
    panel(context, button.x, button.y, button.width, button.height);
    text(context, `${button.index + 1} · ${mission.name}`, button.x + 18, button.y + 26, 18, PALETTE.text, 'left', 700);
    text(context, mission.place, button.x + 18, button.y + 48, 13, PALETTE.muted, 'left');
    text(context, `${mission.rings} rings · ${mission.points} pts each`, button.x + button.width - 18, button.y + 26, 13, PALETTE.amber, 'right', 600);
    text(context, mission.brief, button.x + button.width - 18, button.y + 48, 12, PALETTE.muted, 'right');
  }
  text(context, 'Press 1, 2 or 3 to pick a sortie — or click one. SPACE starts.', FIELD.width / 2, 560, 15, PALETTE.text, 'center', 600);
  text(context, '↑↓ pitch · ←→ bank & turn · SHIFT / CTRL throttle · mouse steers · wheel trims throttle · P pause · M sound', FIELD.width / 2, 588, 13, PALETTE.muted, 'center');
  if (best > 0) text(context, `BEST CAMPAIGN SCORE ${best}`, FIELD.width / 2, 622, 13, PALETTE.amber, 'center', 700);
}

export function drawPaused(context) {
  dim(context);
  const { x, y } = centrePanel(context, 420, 170);
  text(context, 'PAUSED', x + 210, y + 66, 34, PALETTE.text, 'center', 800);
  text(context, 'Press P or SPACE to keep flying', x + 210, y + 108, 15, PALETTE.muted, 'center');
  text(context, 'M toggles sound', x + 210, y + 136, 13, PALETTE.muted, 'center');
}

export function drawOver(context, state, best, cause) {
  dim(context);
  const { x, y } = centrePanel(context, 560, 300);
  text(context, cause === 'fuel' ? 'OUT OF FUEL' : 'CRASHED', x + 280, y + 70, 40, PALETTE.red, 'center', 800);
  text(context, cause === 'fuel' ? 'The engine quit over the valley.' : 'The valley wins this round.', x + 280, y + 104, 15, PALETTE.muted, 'center');
  text(context, `${state.mission.name}  ·  Rings ${state.ringsPassed}/${state.ringsTotal}`, x + 280, y + 150, 16, PALETTE.text, 'center', 600);
  text(context, `SCORE ${state.score}`, x + 280, y + 190, 26, PALETTE.amber, 'center', 700);
  text(context, `BEST ${Math.max(best, state.campaignScore)}`, x + 280, y + 222, 14, PALETTE.muted, 'center', 600);
  text(context, 'SPACE — fly again    ·    1/2/3 — pick a sortie', x + 280, y + 264, 14, PALETTE.text, 'center', 600);
}

export function drawDone(context, state, best, lastMission) {
  dim(context);
  const { x, y } = centrePanel(context, 600, 340);
  const landed = state.landed;
  text(context, landed ? 'TOUCHDOWN!' : 'SORTIE COMPLETE', x + 300, y + 66, 38, PALETTE.green, 'center', 800);
  text(context, `${state.mission.name} — ${state.mission.place}`, x + 300, y + 100, 15, PALETTE.muted, 'center');
  text(context, `Rings flown  ${state.ringsPassed}/${state.ringsTotal}`, x + 300, y + 146, 17, PALETTE.text, 'center', 600);
  text(context, `Landing bonus  ${landed ? LANDING_BONUS : 0}`, x + 300, y + 176, 17, PALETTE.text, 'center', 600);
  text(context, `Fuel left  ${Math.max(0, Math.round(state.fuel))}%`, x + 300, y + 206, 17, PALETTE.text, 'center', 600);
  text(context, `SORTIE SCORE ${state.score}`, x + 300, y + 246, 24, PALETTE.amber, 'center', 700);
  text(context, `CAMPAIGN ${state.campaignScore}   ·   BEST ${Math.max(best, state.campaignScore)}`, x + 300, y + 276, 14, PALETTE.muted, 'center', 600);
  if (lastMission) {
    text(context, 'That was the last sortie — campaign complete! SPACE flies again.', x + 300, y + 312, 14, PALETTE.text, 'center', 600);
  } else {
    text(context, 'SPACE — next sortie    ·    1/2/3 — pick a sortie', x + 300, y + 312, 14, PALETTE.text, 'center', 600);
  }
}
