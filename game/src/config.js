// Skyline Courier — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Where the best campaign score is kept between visits (this browser only). */
export const BEST_KEY = 'skyline-courier.best';

/** The three sorties of the campaign, easiest first. */
export const MISSIONS = [
  {
    name: 'First Solo',
    place: 'Meadow Valley',
    brief: 'Thread all 6 rings, then set her down on the strip.',
    rings: 6,
    ringRadius: 26,
    ringGap: 340,
    fuel: 100,
    wind: 0,
    canyon: false,
    dusk: false,
    points: 250,
  },
  {
    name: 'Canyon Run',
    place: 'River Canyon',
    brief: 'Low through the canyon, 8 rings, gusts push you wide.',
    rings: 8,
    ringRadius: 22,
    ringGap: 330,
    fuel: 100,
    wind: 7,
    canyon: true,
    dusk: false,
    points: 300,
  },
  {
    name: 'Storm Landing',
    place: 'Home Runway, dusk',
    brief: '8 tight rings in rain and crosswind, then land — no go-around.',
    rings: 8,
    ringRadius: 20,
    ringGap: 320,
    fuel: 95,
    wind: 11,
    canyon: false,
    dusk: true,
    points: 350,
  },
];

/** Landing bonus, plus this many points per percent of fuel left. */
export const LANDING_BONUS = 1000;
export const FUEL_BONUS_PER_POINT = 10;
export const MISSION_BONUS = 500;

/** The aircraft's flight model. Speeds are metres per second. */
export const PLANE = {
  minSpeed: 34,
  maxSpeed: 122,
  accel: 14,
  climbPenalty: 10,
  maxRoll: 0.95,
  rollRate: 2.6,
  maxPitch: 0.38,
  pitchRate: 2.2,
  turnRate: 0.62,
  startAltitude: 85,
  startSpeed: 62,
};

/** Fuel burn, percent per second, at idle and at full throttle. */
export const FUEL = { idle: 0.32, full: 0.85 };

export const PALETTE = {
  skyTop: '#2f6fb4',
  skyMid: '#7fb2e0',
  skyHorizon: '#cfe6f5',
  duskTop: '#3a2f5e',
  duskMid: '#8a5a7a',
  duskHorizon: '#e8a06a',
  sun: '#fff3c4',
  mountainFar: '#7d94b8',
  mountainNear: '#5d7396',
  grass: '#5da24a',
  grassDark: '#4a8a3c',
  fieldGold: '#c9a94e',
  fieldGreen: '#6fae4e',
  forest: '#2f6b2f',
  river: '#3f8fd2',
  road: '#8d8d94',
  runway: '#5a5f6a',
  runwayLine: '#f2f2e8',
  cloud: '#ffffff',
  ringNext: '#ffb02e',
  ringDone: '#57d977',
  ringLater: '#9fc4e8',
  panel: 'rgba(10, 18, 30, 0.72)',
  panelEdge: 'rgba(140, 200, 255, 0.45)',
  text: '#eef6ff',
  muted: '#a9c4de',
  amber: '#ffc857',
  green: '#57d977',
  red: '#ff5d5d',
  planeBody: '#e8eef4',
  planeAccent: '#e8542f',
  planeDark: '#2c3a4a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
