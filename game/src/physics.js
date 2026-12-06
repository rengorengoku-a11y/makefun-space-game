// The ship's motion: thrust, drift, braking and the autopilot that flies to a
// clicked point. The ship has real inertia — it keeps the velocity it has, and
// the pilot steers against it — which is what makes flying feel like flying.

import { SHIP, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';

/**
 * One fixed step of the ship. `intent` is { thrust, turn (-1, 0, 1), brake,
 * autopilot: {x, y} | null }. The world owns fuel and the mission rules; this
 * file owns only velocity, position and the exhaust.
 */
export function stepShip(state, dt, intent) {
  const { ship } = state;
  ship.thrusting = false;

  // The autopilot turns toward the waypoint and burns until it arrives, then
  // lets go. A click is a promise the ship keeps on its own.
  let autopilotThrust = false;
  if (intent.autopilot) {
    const dx = intent.autopilot.x - ship.x;
    const dy = intent.autopilot.y - ship.y;
    const distance = Math.hypot(dx, dy);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (distance < 26 || (distance < 90 && speed < 24)) {
      intent.autopilot = null; // arrived: hand the ship back to the pilot
    } else {
      const want = Math.atan2(dy, dx);
      const diff = angleDifference(want, ship.angle);
      ship.angle += clamp(diff, -SHIP.turn * dt, SHIP.turn * dt);
      // Burn only while roughly facing the waypoint, and ease off as it nears.
      if (Math.abs(diff) < 0.5 && distance > 60) autopilotThrust = true;
    }
  }

  // Manual steering: left and right turn the ship; the brake kills velocity.
  if (intent.turn !== 0) ship.angle += intent.turn * SHIP.turn * dt;
  if (intent.brake) {
    ship.vx *= Math.max(0, 1 - 3.2 * dt);
    ship.vy *= Math.max(0, 1 - 3.2 * dt);
  }

  // Thrust: accelerate along the nose, and leave exhaust behind.
  if ((intent.thrust || autopilotThrust) && state.fuel > 0) {
    ship.thrusting = true;
    ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
    spawnExhaust(state, dt);
  }

  // Drift: velocity decays a little each second, then the ship moves.
  const keep = Math.pow(SHIP.drag, dt);
  ship.vx *= keep;
  ship.vy *= keep;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // The sector has edges. The ship bounces off them, gently.
  if (ship.x < 20) { ship.x = 20; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD_WIDTH - 20) { ship.x = WORLD_WIDTH - 20; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 20) { ship.y = 20; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD_HEIGHT - 20) { ship.y = WORLD_HEIGHT - 20; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // The asteroids drift too, slowly, and spin as they go.
  for (const rock of state.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.angle += rock.spin * dt;
    if (rock.x < 0 || rock.x > WORLD_WIDTH) rock.vx *= -1;
    if (rock.y < 0 || rock.y > WORLD_HEIGHT) rock.vy *= -1;
  }

  // Exhaust particles age and fade.
  for (const particle of state.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

/** Exhaust puffs behind the engine, amber fading to nothing. */
function spawnExhaust(state, dt) {
  const { ship } = state;
  const back = ship.angle + Math.PI;
  const count = Math.max(1, Math.round(dt * 60));
  for (let i = 0; i < count; i++) {
    const spread = (Math.random() - 0.5) * 0.7;
    const speed = 60 + Math.random() * 60;
    state.particles.push({
      x: ship.x + Math.cos(back) * SHIP.radius,
      y: ship.y + Math.sin(back) * SHIP.radius,
      vx: Math.cos(back + spread) * speed + ship.vx * 0.4,
      vy: Math.sin(back + spread) * speed + ship.vy * 0.4,
      life: 0.45 + Math.random() * 0.3,
      maxLife: 0.75,
      size: 2 + Math.random() * 3,
    });
  }
  if (state.particles.length > 320) state.particles.splice(0, state.particles.length - 320);
}

/** The shortest signed turn from `from` to `to`, in (-PI, PI]. */
export function angleDifference(to, from) {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff <= -Math.PI) diff += Math.PI * 2;
  return diff;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
