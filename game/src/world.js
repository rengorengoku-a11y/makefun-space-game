// The sector and the mission state: what is out there, what the pilot has found,
// and what happens when the ship scans, mines, docks or runs out of something.
//
// The world never talks to the canvas or the keyboard. It takes a fixed time
// step and a set of pilot intents, and it answers with the new state.

import {
  ANOMALIES, BELT, GATE, MISSION_SECONDS, SCAN, SHIP, SITES, STARS, WORLD_HEIGHT, WORLD_WIDTH,
} from './config.js';
import { createRandom, range, rangeInt } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export const EVENT_DISCOVERY = 'discovery';
export const EVENT_ANOMALY = 'anomaly';
export const EVENT_COLLISION = 'collision';
export const EVENT_DOCKED = 'docked';
export const EVENT_WIN = 'win';
export const EVENT_LOSE = 'lose';

/** A fresh mission. `seed` fixes the sector; omit it for a new one each flight. */
export function createWorld(random) {
  const rng = random ?? createRandom((Math.random() * 4294967296) >>> 0);

  // The stars are placed once, in three depth layers for parallax.
  const stars = [];
  for (let i = 0; i < STARS.count; i++) {
    stars.push({
      x: rng() * WORLD_WIDTH,
      y: rng() * WORLD_HEIGHT,
      layer: rangeInt(rng, 0, STARS.layers - 1),
      size: range(rng, 0.6, 2.2),
      twinkle: range(rng, 0, Math.PI * 2),
    });
  }

  // The sites sit where config puts them, each jittered a little so no two
  // seeds fly quite the same route. Each carries its own survey flavour.
  const sites = SITES.map((site) => ({
    ...site,
    x: site.x + range(rng, -70, 70),
    y: site.y + range(rng, -70, 70),
    scanned: false,
    progress: 0,
    note: siteNote(site),
  }));

  // The anomalies drift: each one wanders slowly around its anchor point.
  const anomalies = ANOMALIES.map((anomaly, i) => {
    const anchorX = 1500 + i * 550 + range(rng, -120, 120);
    const anchorY = 950 + (i % 2) * 700 + range(rng, -100, 100);
    return {
      ...anomaly,
      anchorX,
      anchorY,
      x: anchorX,
      y: anchorY,
      drift: range(rng, 0, Math.PI * 2),
      scanned: false,
      progress: 0,
    };
  });

  // The belt: rocks scattered between the inner sites and the far ones.
  const asteroids = [];
  for (let i = 0; i < BELT.count; i++) {
    asteroids.push({
      x: range(rng, BELT.xMin, BELT.xMax),
      y: range(rng, BELT.yMin, BELT.yMax),
      radius: range(rng, BELT.minRadius, BELT.maxRadius),
      ore: BELT.oreMax,
      spin: range(rng, -0.6, 0.6),
      angle: range(rng, 0, Math.PI * 2),
      vx: range(rng, -4, 4),
      vy: range(rng, -4, 4),
      craters: Array.from({ length: rangeInt(rng, 2, 4) }, () => ({
        dx: range(rng, -0.5, 0.5),
        dy: range(rng, -0.5, 0.5),
        r: range(rng, 0.15, 0.35),
      })),
    });
  }

  const state = {
    screen: SCREEN_TITLE,
    time: 0, // seconds since launch
    timeLeft: MISSION_SECONDS,
    fuel: SHIP.fuelMax,
    hull: SHIP.hullMax,
    ore: 0,
    data: 0,
    sitesScanned: 0,
    anomaliesScanned: 0,
    outcome: null, // 'complete' | 'hull' | 'fuel' | 'time'
    score: 0,
    docked: false,
    ship: {
      x: GATE.x + 90,
      y: GATE.y + 40,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      thrusting: false,
      collisionCooldown: 0,
      mining: null, // the asteroid being worked, or null
      mineProgress: 0,
    },
    stars,
    sites,
    anomalies,
    asteroids,
    log: [],
    events: [], // events since the last step, drained by the loop
    particles: [],
  };

  log(state, 'Lantern Gate control: survey the seven sites of the Vireo Reach.');
  log(state, 'Scan each site, then bring the survey home before the clock runs out.');
  return state;
}

/** One line of flavour per site, shown in the log when it is surveyed. */
function siteNote(site) {
  const notes = {
    cinder: 'Basalt plains under a sulphur sky. Old lava tubes, still warm.',
    brine: 'A world ocean, unbroken. Something vast moves under the ice shelf.',
    thessa: 'Glacial crevasses glitter with trapped methane light.',
    mire: 'Spore clouds over black water. The air itself tastes of rain.',
    hollow: 'A dead ring station, its docks open, its crew log intact.',
    ashen: 'Dune seas of grey ash. A buried beacon answers the scan.',
    vireo: 'The signal source. A structure that should not be here.',
  };
  return notes[site.id] ?? 'Uncharted ground.';
}

/** Append a line to the discovery log (the newest lines are what the pilot reads). */
export function log(state, text) {
  state.log.push({ time: state.time, text });
  if (state.log.length > 40) state.log.shift();
}

function emit(state, type, data) {
  state.events.push({ type, ...data });
}

/** The nearest unscanned site or anomaly inside scan range of the ship, if any. */
export function scanTarget(state) {
  const { ship } = state;
  for (const site of state.sites) {
    if (site.scanned) continue;
    const d = Math.hypot(site.x - ship.x, site.y - ship.y);
    if (d < SCAN.range + site.radius) return { target: site, kind: 'site', distance: d };
  }
  for (const anomaly of state.anomalies) {
    if (anomaly.scanned) continue;
    const d = Math.hypot(anomaly.x - ship.x, anomaly.y - ship.y);
    if (d < SCAN.range) return { target: anomaly, kind: 'anomaly', distance: d };
  }
  return null;
}

/** The nearest mineable asteroid inside mining range, if any. */
export function mineTarget(state) {
  const { ship } = state;
  let best = null;
  let bestDistance = Infinity;
  for (const rock of state.asteroids) {
    if (rock.ore <= 0) continue;
    const d = Math.hypot(rock.x - ship.x, rock.y - ship.y) - rock.radius;
    if (d < SHIP.mineRange && d < bestDistance) {
      best = rock;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * One fixed step of the mission. `intent` is what the pilot is asking for this
 * step: { thrust, turn, brake, mine, autopilot: {x, y} | null }. The ship's
 * motion itself lives in physics.js; this file owns the mission rules.
 */
export function stepWorld(state, dt, intent) {
  if (state.screen !== SCREEN_PLAY) return;

  state.time += dt;
  state.timeLeft = Math.max(0, MISSION_SECONDS - state.time);
  const { ship } = state;

  if (ship.collisionCooldown > 0) ship.collisionCooldown -= dt;

  // Docking: slow and close to Lantern Gate. Docked means refuel, repair, and
  // the ore is sold for fuel — the loop that makes the far sites reachable.
  const gateDistance = Math.hypot(GATE.x - ship.x, GATE.y - ship.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  const wasDocked = state.docked;
  state.docked = gateDistance < GATE.dockRange && speed < GATE.dockSpeed;
  if (state.docked && !wasDocked) {
    emit(state, EVENT_DOCKED, {});
    // Ore sells only while the tanks have room for it; the rest stays aboard.
    const room = SHIP.fuelMax - state.fuel;
    const sell = Math.min(state.ore, Math.floor(room / GATE.fuelPerOre));
    if (sell > 0) {
      state.ore -= sell;
      state.fuel += sell * GATE.fuelPerOre;
      log(state, `Docked at Lantern Gate. Sold ${sell} ore for ${sell * GATE.fuelPerOre} fuel. Refuelling and patching hull.`);
    } else {
      log(state, 'Docked at Lantern Gate. Refuelling and patching hull.');
    }
  }
  if (state.docked) {
    state.fuel = Math.min(SHIP.fuelMax, state.fuel + GATE.refuelPerSecond * dt);
    state.hull = Math.min(SHIP.hullMax, state.hull + GATE.repairPerSecond * dt);
    // A full survey brought home ends the mission in triumph.
    if (state.sitesScanned === SITES.length) {
      finish(state, 'complete');
      return;
    }
  }

  // Fuel: thrust and autopilot both burn it. Empty tanks, away from the Gate,
  // mean the survey ends adrift.
  if (intent.thrust || intent.autopilot) {
    const burn = intent.autopilot ? SHIP.autopilotBurnPerSecond : SHIP.burnPerSecond;
    state.fuel = Math.max(0, state.fuel - burn * dt);
    if (state.fuel <= 0 && !state.docked) {
      finish(state, 'fuel');
      return;
    }
  }

  // Scanning: hold still-ish inside a site's ring and the survey fills up.
  const found = scanTarget(state);
  if (found) {
    const rate = found.kind === 'site' ? SCAN.ratePerSecond : SCAN.anomalyRatePerSecond;
    found.target.progress = Math.min(1, found.target.progress + rate * dt);
    if (found.target.progress >= 1 && !found.target.scanned) {
      found.target.scanned = true;
      if (found.kind === 'site') {
        state.sitesScanned += 1;
        state.data += found.target.data;
        log(state, `Surveyed ${found.target.name} (+${found.target.data} data). ${found.target.note}`);
        emit(state, EVENT_DISCOVERY, { name: found.target.name, data: found.target.data });
        if (state.sitesScanned === SITES.length) {
          log(state, 'All seven sites surveyed. Bring the survey home to Lantern Gate.');
        }
      } else {
        state.anomaliesScanned += 1;
        state.data += 12;
        log(state, `Anomaly logged (+12 data). ${found.target.text}`);
        emit(state, EVENT_ANOMALY, { text: found.target.text });
      }
    }
  }

  // Mining: hold the beam on a rock and ore comes aboard, one chunk at a time.
  const rock = mineTarget(state);
  if (intent.mine && rock) {
    ship.mining = rock;
    ship.mineProgress += SHIP.orePerSecond * dt;
    if (ship.mineProgress >= 1) {
      ship.mineProgress = 0;
      rock.ore -= 1;
      state.ore += 1;
      if (rock.ore <= 0) log(state, 'Asteroid worked out. Its ore is aboard.');
    }
  } else {
    ship.mining = null;
    ship.mineProgress = 0;
  }

  // Collisions: a rock hit costs hull and knocks the ship away.
  for (const asteroid of state.asteroids) {
    const d = Math.hypot(asteroid.x - ship.x, asteroid.y - ship.y);
    if (d < asteroid.radius + SHIP.radius && ship.collisionCooldown <= 0) {
      ship.collisionCooldown = SHIP.collisionCooldown;
      state.hull = Math.max(0, state.hull - SHIP.collisionDamage);
      const push = Math.atan2(ship.y - asteroid.y, ship.x - asteroid.x);
      ship.vx += Math.cos(push) * 140;
      ship.vy += Math.sin(push) * 140;
      emit(state, EVENT_COLLISION, {});
      log(state, `Hull strike on an asteroid. Hull ${Math.round(state.hull)}%.`);
      if (state.hull <= 0) {
        finish(state, 'hull');
        return;
      }
    }
  }

  // The anomalies wander, slowly, around their anchor points.
  for (const anomaly of state.anomalies) {
    anomaly.drift += dt * 0.12;
    anomaly.x = anomaly.anchorX + Math.cos(anomaly.drift) * 60;
    anomaly.y = anomaly.anchorY + Math.sin(anomaly.drift * 0.8) * 45;
  }

  // The clock is the other way a mission ends.
  if (state.timeLeft <= 0) {
    finish(state, 'time');
  }
}

/** End the mission, with the score the pilot takes home. */
function finish(state, outcome) {
  state.outcome = outcome;
  state.screen = SCREEN_OVER;
  if (outcome === 'complete') {
    const timeBonus = Math.round(state.timeLeft * 2);
    const hullBonus = Math.round(state.hull * 1);
    state.score = state.data + timeBonus + hullBonus;
    log(state, `Survey complete. Data ${state.data}, time bonus ${timeBonus}, hull bonus ${hullBonus}. Score ${state.score}.`);
    emit(state, EVENT_WIN, { score: state.score });
  } else {
    state.score = state.data;
    const why = {
      hull: 'The hull gave out among the rocks.',
      fuel: 'Out of fuel, adrift in the Reach.',
      time: 'The mission clock ran out.',
    }[outcome];
    log(state, `Mission failed — ${why} Data recovered: ${state.data}.`);
    emit(state, EVENT_LOSE, { outcome });
  }
}

/** Start a fresh mission from the title screen. */
export function launch(state) {
  state.screen = SCREEN_PLAY;
  log(state, 'Launch. Survey the seven sites, then come home.');
}
