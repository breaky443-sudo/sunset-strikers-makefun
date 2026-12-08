// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The pitch itself (inside the stands). */
export const PITCH = { x: 96, y: 96, width: 1088, height: 528 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match lasts two minutes of play. */
export const MATCH_SECONDS = 120;

/** Goal mouth: centred vertically on the pitch, this tall. */
export const GOAL = { mouth: 150, depth: 30 };

export const BALL = {
  radius: 9,
  /** Rolling friction: velocity decays by this factor per second. */
  friction: 0.55,
  /** Top speed a shot can reach. */
  maxSpeed: 900,
};

export const PLAYER = {
  radius: 14,
  speed: 265,
  sprintSpeed: 345,
  accel: 2400,
  /** How much speed a sprint costs per second; it refills while not sprinting. */
  staminaDrain: 34,
  staminaRefill: 22,
  /** Seconds after a tackle before the same player can tackle again. */
  tackleCooldown: 0.9,
};

export const TEAM = {
  home: { name: 'Sunset Strikers', short: 'SUN', color: '#ff9f1c', dark: '#e07b00', trim: '#fff3d6' },
  away: { name: 'Harbour Blues', short: 'HAR', color: '#2e6bff', dark: '#1d49b8', trim: '#dbe7ff' },
};

/** 5-a-side: one keeper and four outfield players, in a 1-2-1 diamond. */
export const FORMATION = [
  { role: 'GK', x: 0.06, y: 0.5 },
  { role: 'DF', x: 0.28, y: 0.28 },
  { role: 'DF', x: 0.28, y: 0.72 },
  { role: 'MF', x: 0.5, y: 0.5 },
  { role: 'FW', x: 0.68, y: 0.5 },
];

export const PALETTE = {
  backdrop: '#0d1f16',
  stand: '#12291d',
  crowdA: '#e8b4b8',
  crowdB: '#9fc3e8',
  crowdC: '#f2d38a',
  crowdD: '#b7e3a8',
  grassA: '#2fae5f',
  grassB: '#2aa355',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.75)',
  post: '#ffffff',
  ball: '#ffffff',
  ballPatch: '#1c2733',
  shadow: 'rgba(0,0,0,0.28)',
  panel: 'rgba(9, 26, 18, 0.92)',
  panelEdge: 'rgba(255,255,255,0.16)',
  text: '#f4f7f2',
  muted: '#b9c8bd',
  gold: '#ffd166',
  banner: '#ffd166',
  bannerText: '#231a05',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-strikers.best';
