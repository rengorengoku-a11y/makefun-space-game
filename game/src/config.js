// FARLIGHT — tuning constants. One place holds every number that shapes how the
// game feels, so balancing is editing this file, not hunting through the code.

// The sector the ship flies in, in world units (the camera follows the ship).
export const WORLD_WIDTH = 3600;
export const WORLD_HEIGHT = 2600;

// The mission clock, in seconds of play. The clock is what makes a route a
// decision: every detour costs time you cannot get back.
export const MISSION_SECONDS = 420;

// The ship.
export const SHIP = {
  radius: 14,
  thrust: 260, // acceleration while the engine burns, world units / s^2
  turn: 3.4, // radians / s
  drag: 0.35, // velocity kept per second while coasting (1 = no drag)
  fuelMax: 120,
  burnPerSecond: 2.2, // fuel burned while thrusting
  autopilotBurnPerSecond: 1.5, // fuel burned while the autopilot flies
  hullMax: 100,
  collisionDamage: 9,
  collisionCooldown: 1.0, // seconds of mercy after a hit
  mineRange: 110, // how close an asteroid must be to mine it
  orePerSecond: 1.25,
};

// Scanning a site: stay inside the scan ring and the survey fills up.
export const SCAN = {
  range: 170, // world units from a site's centre
  ratePerSecond: 0.22, // a site takes about 5 s of steady scanning
  anomalyRatePerSecond: 0.34, // drifting signals scan faster
};

// Lantern Gate, the home station: docking here refuels, repairs and sells ore.
export const GATE = {
  x: 360,
  y: 1300,
  dockRange: 150, // inside this, slow and close means docked
  dockSpeed: 60, // the ship must be slower than this to dock
  refuelPerSecond: 22,
  repairPerSecond: 6,
  fuelPerOre: 9, // each ore sold at the Gate buys this much fuel
};

// The seven survey sites, in the order a pilot meets them flying outward.
// data is the survey value of the site; the far sites pay for the longer trip.
export const SITES = [
  { id: 'cinder', name: 'Cinder', kind: 'Scorched world', x: 920, y: 880, radius: 64, data: 10, hue: 18 },
  { id: 'brine', name: 'Brine', kind: 'Ocean world', x: 1300, y: 1750, radius: 72, data: 12, hue: 205 },
  { id: 'thessa', name: 'Thessa', kind: 'Ice moon', x: 1820, y: 760, radius: 52, data: 14, hue: 195 },
  { id: 'mire', name: 'Mire', kind: 'Swamp world', x: 2240, y: 1830, radius: 66, data: 16, hue: 95 },
  { id: 'hollow', name: 'Hollow', kind: 'Derelict ring', x: 2620, y: 1080, radius: 58, data: 18, hue: 45 },
  { id: 'ashen', name: 'Ashen', kind: 'Ash desert', x: 3050, y: 1930, radius: 70, data: 20, hue: 30 },
  { id: 'vireo', name: 'Vireo Prime', kind: 'The far signal', x: 3320, y: 560, radius: 78, data: 25, hue: 280 },
];

// The drifting anomalies: strange signals worth a scan, each with its own story.
export const ANOMALIES = [
  { id: 'signal-a', text: 'A repeating prime-number pulse, beamed from nowhere.' },
  { id: 'signal-b', text: 'A buoy in a dead language, still blinking its warning.' },
  { id: 'signal-c', text: 'A frozen comet singing at 1420 MHz — the hydrogen line.' },
];

// The asteroid belt: the hazard between the inner sites and the far ones.
export const BELT = {
  count: 26,
  xMin: 1450,
  xMax: 2700,
  yMin: 500,
  yMax: 2200,
  minRadius: 12,
  maxRadius: 30,
  oreMax: 3, // ore a single rock holds before it is worked out
};

// The starfield behind everything.
export const STARS = { count: 420, layers: 3 };

// Scoring: data surveyed, plus a bonus for time and hull left at the end.
export const SCORE = {
  timeBonusPerSecond: 2, // each second left on the clock at the finish
  hullBonusPerPoint: 1, // each hull point left at the finish
};

// Keys. WASD or arrows fly; Space mines; P pauses; M mutes; Enter starts.
export const KEYS = {
  thrust: ['KeyW', 'ArrowUp'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  brake: ['KeyS', 'ArrowDown'],
  mine: ['Space'],
  pause: ['KeyP', 'Escape'],
  mute: ['KeyM'],
  confirm: ['Enter'],
};
