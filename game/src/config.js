// Every tuning number, colour and team definition for Soccer Showdown lives
// here. The match is played on a fixed 1280x720 logical pitch; the renderer
// scales that to fit the window, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

// The strip at the top holds the scoreboard, the band below it the crowd,
// then the pitch, then a hint strip along the bottom.
export const SCOREBAR = { height: 64 };
export const STANDS = { y: 64, height: 44 };
export const PITCH = { x: 64, y: 112, width: 1152, height: 520 };
export const GOAL = { mouth: 140, depth: 26, barHeight: 30 };

/** The simulation's fixed step: 60 updates a second, whatever the display rate. */
export const STEP = 1 / 60;

/** A full match lasts two minutes of playing time. */
export const MATCH_SECONDS = 120;

/** How long the goal celebration lasts before the next kickoff. */
export const CELEBRATION_SECONDS = 2.6;

export const PLAYER = {
  radius: 13,
  speed: 240,
  sprintBoost: 1.45,
  // Sprinting drains stamina and resting restores it; an empty tank slows a player.
  staminaMax: 100,
  staminaDrain: 32,
  staminaRegain: 13,
  tiredBelow: 20,
  tiredFactor: 0.85,
  // How close a player must be to take a loose ball, and how long an
  // opponent must stay that close to the carrier to win it back.
  pickupRadius: 22,
  tackleRadius: 30,
  tackleSeconds: 1.1,
  tackleRest: 0.6,
  // A carrier dribbles a touch slower than a free runner.
  dribbleFactor: 0.78,
};

export const BALL = {
  radius: 8,
  // A rolling ball loses this share of its speed each second.
  friction: 0.8,
  topSpeed: 950,
  passSpeed: 520,
  shotSlow: 480,
  shotFast: 920,
  // Holding Space charges a shot for up to this long.
  chargeSeconds: 0.8,
  // Shots rise: the vertical speed a fully charged shot leaves with.
  // Kept small so a shot still dips under the bar by the goal line.
  riseSpeed: 140,
  gravity: 1500,
};

export const TEAMS = {
  home: {
    name: 'Ember FC',
    short: 'EMB',
    shirt: '#e8542f',
    trim: '#ffd166',
    keeper: '#f5b301',
    // Home attacks the right-hand goal.
    attacks: 1,
  },
  away: {
    name: 'Azure FC',
    short: 'AZU',
    shirt: '#2f7fe8',
    trim: '#eef1f5',
    keeper: '#ffd166',
    attacks: -1,
  },
};

/** Starting spots as fractions of the pitch, measured from a team's own goal. */
export const LINEUP = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.25 },
  { role: 'DF', x: 0.24, y: 0.75 },
  { role: 'FW', x: 0.58, y: 0.32 },
  { role: 'FW', x: 0.58, y: 0.68 },
];

export const COLOURS = {
  backdrop: '#0c1e13',
  stand: '#122a1b',
  pitchA: '#2f9e4f',
  pitchB: '#2a9148',
  line: 'rgba(255,255,255,0.85)',
  net: 'rgba(255,255,255,0.55)',
  ball: '#f8fafc',
  panel: '#101820',
  panelEdge: '#2a3644',
  text: '#eef1f5',
  muted: '#9aa5b1',
  gold: '#ffd166',
  banner: '#ffd166',
  shadow: 'rgba(0,0,0,0.35)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'soccer-showdown.best';
