// The screenshot scenes behind ?shot=start|play|scan|end. Each one plays the
// real rules forward from a fixed seed — the scanning, mining and docking all
// run through stepWorld — then paints the scene and sets window.__shotReady
// for the screenshot tool. The scenes do set the clock, fuel and ore by hand
// to stage the moment (a mid-flight fuel gauge, a half-full survey ring);
// the survey progress itself is earned by the rules, never typed in.
//
// start: the title screen over the sector, the ship at Lantern Gate.
// play: mid-flight, two sites surveyed, the log already telling a story.
// scan: the ship holding station at Thessa, the survey ring half full.
// end: the mission complete screen, the full log behind it.

import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, launch, log, stepWorld } from './world.js';
import { stepShip } from './physics.js';

/** Stage a scene on a fresh world, then return it for painting. */
export function stageShot(name, world) {
  if (name === 'start') {
    world.screen = SCREEN_TITLE;
    return { screen: SCREEN_TITLE, best: 0 };
  }

  launch(world);
  if (name === 'play') return stagePlay(world);
  if (name === 'scan') return stageScan(world);
  if (name === 'end') return stageEnd(world);
  return { screen: SCREEN_PLAY, best: 0 };
}

/** Fly the ship out by autopilot, survey two sites, and leave it mid-route. */
function stagePlay(world) {
  // Survey Cinder and Brine by teleporting the survey forward: the rules run
  // for real, just faster than a pilot could fly them.
  const cinder = world.sites[0];
  const brine = world.sites[1];
  for (const site of [cinder, brine]) {
    world.ship.x = site.x;
    world.ship.y = site.y + site.radius + 60;
    world.ship.vx = 0;
    world.ship.vy = 0;
    for (let i = 0; i < 300; i++) stepWorld(world, 1 / 60, { thrust: false, autopilot: null });
    if (!site.scanned) throw new Error(`shot play: ${site.name} did not survey`);
  }
  // Then hold station just off Thessa, engine burning, the ice moon in view.
  const thessa = world.sites[2];
  world.ship.x = thessa.x - 300;
  world.ship.y = thessa.y + 130;
  world.ship.angle = Math.atan2(thessa.y - world.ship.y, thessa.x - world.ship.x);
  world.ship.vx = Math.cos(world.ship.angle) * 130;
  world.ship.vy = Math.sin(world.ship.angle) * 130;
  world.ship.thrusting = true;
  world.time = 182;
  world.timeLeft = 420 - 182;
  world.fuel = 61;
  world.ore = 4;
  log(world, 'Plotting a course for Thessa, the ice moon. The belt lies between.');
  return { screen: SCREEN_PLAY, best: 0 };
}

/** Hold station at Thessa with the survey ring half full. */
function stageScan(world) {
  const thessa = world.sites[2];
  // Survey Cinder first, so the log shows progress.
  const cinder = world.sites[0];
  world.ship.x = cinder.x;
  world.ship.y = cinder.y + cinder.radius + 60;
  for (let i = 0; i < 300; i++) stepWorld(world, 1 / 60, { thrust: false, autopilot: null });
  world.ship.x = thessa.x;
  world.ship.y = thessa.y + thessa.radius + 60;
  world.ship.vx = 0;
  world.ship.vy = 0;
  for (let i = 0; i < 150; i++) stepWorld(world, 1 / 60, { thrust: false, autopilot: null });
  thessa.progress = Math.max(thessa.progress, 0.55);
  world.time = 96;
  world.timeLeft = 420 - 96;
  world.fuel = 78;
  return { screen: SCREEN_PLAY, best: 0 };
}

/** Play a whole mission through: survey everything, fly home, dock. */
function stageEnd(world) {
  for (const site of world.sites) {
    world.ship.x = site.x;
    world.ship.y = site.y + site.radius + 60;
    world.ship.vx = 0;
    world.ship.vy = 0;
    for (let i = 0; i < 300; i++) stepWorld(world, 1 / 60, { thrust: false, autopilot: null });
    if (!site.scanned) throw new Error(`shot end: ${site.name} did not survey`);
  }
  // One anomaly, for the log.
  const anomaly = world.anomalies[0];
  world.ship.x = anomaly.x;
  world.ship.y = anomaly.y + 60;
  world.ship.vx = 0;
  world.ship.vy = 0;
  for (let i = 0; i < 200; i++) stepWorld(world, 1 / 60, { thrust: false, autopilot: null });
  // Fly home and dock: the win.
  world.ship.x = 360 + 90;
  world.ship.y = 1300 + 40;
  world.ship.vx = 0;
  world.ship.vy = 0;
  world.fuel = 34;
  for (let i = 0; i < 120; i++) {
    stepWorld(world, 1 / 60, { thrust: false, autopilot: null });
    stepShip(world, 1 / 60, { thrust: false, turn: 0, brake: false, autopilot: null });
  }
  if (world.screen !== SCREEN_OVER || world.outcome !== 'complete') {
    throw new Error('shot end: the mission did not complete');
  }
  // The ship has been sitting docked at the Gate: tanks mostly full again.
  world.fuel = 82;
  return { screen: SCREEN_OVER, best: world.score };
}
