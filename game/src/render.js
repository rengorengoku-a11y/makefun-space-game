// The renderer: everything the pilot sees. The world is drawn on one canvas
// with a camera that follows the ship; the HUD (gauges, log, overlays) is DOM,
// updated from the state each frame. Planets, stars and the ship are all drawn
// from code — the game ships no image files.
//
// Palette: deep indigo space, amber for the ship and the things that pay,
// teal for scanned things, red only for danger.

import { GATE, SHIP, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';
import { scanTarget } from './world.js';

const SHIP_AMBER = '#ffb454';
const SHIP_WHITE = '#ffe9c4';
const SCANNED_TEAL = '#5eead4';
const DANGER_RED = '#f87171';

/** Create the renderer for a canvas. `hud` holds the DOM nodes it updates. */
export function createRenderer(canvas, hud) {
  const ctx = canvas.getContext('2d');
  let camera = { x: 0, y: 0 };
  let flash = 0; // a red flash over the screen, fading, after a collision

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  /** Keep the camera centred on the ship, clamped to the sector. */
  function follow(ship) {
    camera.x = Math.max(0, Math.min(WORLD_WIDTH - canvas.width, ship.x - canvas.width / 2));
    camera.y = Math.max(0, Math.min(WORLD_HEIGHT - canvas.height, ship.y - canvas.height / 2));
  }

  /** Draw the whole scene: space, sites, rocks, the ship, then the HUD. */
  function draw(state, time) {
    follow(state.ship);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawSpace(state, time);
    drawGate(state, time);
    for (const site of state.sites) drawSite(state, site, time);
    for (const anomaly of state.anomalies) drawAnomaly(anomaly, time);
    for (const rock of state.asteroids) drawAsteroid(rock);
    drawParticles(state);
    drawShip(state, time);
    drawWaypoint(state);
    if (flash > 0) {
      ctx.fillStyle = `rgba(248, 113, 113, ${flash * 0.22})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      flash = Math.max(0, flash - 0.03);
    }
    drawMinimap(state);
    updateHud(state);
  }

  /** The starfield, in parallax layers, with a slow twinkle. */
  function drawSpace(state, time) {
    const gradient = ctx.createRadialGradient(
      canvas.width * 0.7, canvas.height * 0.3, 80,
      canvas.width * 0.7, canvas.height * 0.3, Math.max(canvas.width, canvas.height),
    );
    gradient.addColorStop(0, '#0d1530');
    gradient.addColorStop(1, '#05070f');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const star of state.stars) {
      const parallax = 0.25 + star.layer * 0.25;
      const sx = star.x - camera.x * parallax;
      const sy = star.y - camera.y * parallax;
      if (sx < -4 || sx > canvas.width + 4 || sy < -4 || sy > canvas.height + 4) continue;
      const alpha = 0.45 + 0.35 * Math.sin(time * 0.9 + star.twinkle);
      ctx.globalAlpha = Math.max(0.15, alpha);
      ctx.fillStyle = star.layer === 2 ? '#cfe4ff' : '#ffffff';
      ctx.fillRect(sx, sy, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  /** Lantern Gate: a ring station with a docking glow and a beacon pulse. */
  function drawGate(state, time) {
    const sx = GATE.x - camera.x;
    const sy = GATE.y - camera.y;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.strokeStyle = state.docked ? SCANNED_TEAL : '#8ea2c8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#5b6b8c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.stroke();
    // Spokes and a lit hub.
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + time * 0.05;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 30, Math.sin(a) * 30);
      ctx.lineTo(Math.cos(a) * 46, Math.sin(a) * 46);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath();
    ctx.arc(0, 0, 8 + pulse * 2, 0, Math.PI * 2);
    ctx.fill();
    // The docking ring: green while docked, amber while in range.
    const dockDistance = Math.hypot(state.ship.x - GATE.x, state.ship.y - GATE.y);
    if (dockDistance < 260) {
      ctx.strokeStyle = state.docked ? SCANNED_TEAL : SHIP_AMBER;
      ctx.globalAlpha = 0.55 + pulse * 0.3;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 150, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    label(sx, sy - 62, 'LANTERN GATE', '#c9d6f2', 12);
    label(sx, sy + 66, state.docked ? 'DOCKED — refuelling' : 'home station', '#8ea2c8', 11);
  }

  /** A survey site: a planet with its own colour, craters, and a scan ring. */
  function drawSite(state, site, time) {
    const sx = site.x - camera.x;
    const sy = site.y - camera.y;
    if (sx < -160 || sx > canvas.width + 160 || sy < -160 || sy > canvas.height + 160) return;
    const r = site.radius;
    // Atmosphere glow.
    const glow = ctx.createRadialGradient(sx, sy, r * 0.7, sx, sy, r * 1.5);
    glow.addColorStop(0, `hsla(${site.hue}, 80%, 55%, 0.20)`);
    glow.addColorStop(1, `hsla(${site.hue}, 80%, 55%, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 1.5, 0, Math.PI * 2);
    ctx.fill();
    // The body: a shaded disc with bands.
    const body = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.1, sx, sy, r);
    body.addColorStop(0, `hsl(${site.hue}, 70%, 62%)`);
    body.addColorStop(0.7, `hsl(${site.hue}, 65%, 42%)`);
    body.addColorStop(1, `hsl(${site.hue}, 70%, 26%)`);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    // Bands and speckles so each world reads as a place, not a ball.
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = `hsla(${site.hue}, 60%, 75%, 0.35)`;
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(sx - r, sy - r + (i * r) / 1.4 + ((site.x + i * 37) % 20), r * 2, r * 0.18);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let i = 0; i < 4; i++) {
      const cx = sx + Math.sin(site.x * 0.7 + i * 2.1) * r * 0.55;
      const cy = sy + Math.cos(site.y * 0.5 + i * 1.7) * r * 0.55;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // A ring for the ringed world, and a surveyed check for a finished one.
    if (site.id === 'hollow') {
      ctx.strokeStyle = 'rgba(220, 200, 160, 0.8)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 1.5, r * 0.42, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (site.scanned) {
      ctx.strokeStyle = SCANNED_TEAL;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, r + 10, 0, Math.PI * 2);
      ctx.stroke();
    }
    // The scan ring: an arc that fills as the survey fills.
    const target = scanTarget(state);
    if (target && target.kind === 'site' && target.target === site) {
      ctx.strokeStyle = SHIP_AMBER;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sx, sy, r + 22, -Math.PI / 2, -Math.PI / 2 + site.progress * Math.PI * 2);
      ctx.stroke();
      label(sx, sy - r - 34, `SCANNING ${Math.round(site.progress * 100)}%`, SHIP_AMBER, 12);
    }
    label(sx, sy - r - 16, site.name.toUpperCase(), site.scanned ? SCANNED_TEAL : '#e8eefc', 13);
    label(sx, sy + r + 18, site.scanned ? 'surveyed' : site.kind, '#93a5cf', 11);
  }

  /** An anomaly: a pulsing diamond of light with a question mark of a signal. */
  function drawAnomaly(anomaly, time) {
    const sx = anomaly.x - camera.x;
    const sy = anomaly.y - camera.y;
    if (sx < -80 || sx > canvas.width + 80 || sy < -80 || sy > canvas.height + 80) return;
    if (anomaly.scanned) return; // logged anomalies fade from the map
    const pulse = 0.5 + 0.5 * Math.sin(time * 3 + anomaly.anchorX);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = `rgba(196, 141, 255, ${0.5 + pulse * 0.5})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.fillStyle = `rgba(196, 141, 255, ${0.25 + pulse * 0.25})`;
    ctx.fillRect(-11, -11, 22, 22);
    ctx.restore();
    ctx.fillStyle = '#d9b8ff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', sx, sy + 4);
    if (anomaly.progress > 0) {
      label(sx, sy - 30, `SCANNING ${Math.round(anomaly.progress * 100)}%`, '#d9b8ff', 12);
    } else {
      label(sx, sy - 30, 'strange signal', '#b79ce0', 11);
    }
  }

  /** An asteroid: a tumbling grey rock with craters, amber while it holds ore. */
  function drawAsteroid(rock) {
    const sx = rock.x - camera.x;
    const sy = rock.y - camera.y;
    if (sx < -60 || sx > canvas.width + 60 || sy < -60 || sy > canvas.height + 60) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rock.angle);
    ctx.fillStyle = '#6b7280';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rr = rock.radius * (0.82 + 0.18 * Math.sin(i * 2.7 + rock.x));
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    for (const crater of rock.craters) {
      ctx.beginPath();
      ctx.arc(crater.dx * rock.radius, crater.dy * rock.radius, crater.r * rock.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (rock.ore > 0) {
      ctx.fillStyle = SHIP_AMBER;
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`◆ ${rock.ore}`, sx, sy - rock.radius - 6);
    }
  }

  /** Exhaust puffs, amber and fading. */
  function drawParticles(state) {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.8;
      ctx.fillStyle = '#ffb454';
      ctx.beginPath();
      ctx.arc(p.x - camera.x, p.y - camera.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** The ship: a swept dart silhouette, amber-edged, with a lit engine. */
  function drawShip(state, time) {
    const { ship } = state;
    const sx = ship.x - camera.x;
    const sy = ship.y - camera.y;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle + Math.PI / 2);
    // Engine flame while thrusting.
    if (ship.thrusting) {
      const flicker = 12 + Math.random() * 10;
      ctx.fillStyle = 'rgba(255, 180, 84, 0.9)';
      ctx.beginPath();
      ctx.moveTo(-5, 12);
      ctx.lineTo(0, 12 + flicker + 8);
      ctx.lineTo(5, 12);
      ctx.closePath();
      ctx.fill();
    }
    // The hull: a dart with swept wings and a cockpit glint.
    ctx.fillStyle = '#e8edf7';
    ctx.strokeStyle = SHIP_AMBER;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(10, 10);
    ctx.lineTo(4, 7);
    ctx.lineTo(0, 11);
    ctx.lineTo(-4, 7);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, -4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // The mining beam, while the laser is working a rock.
    if (ship.mining) {
      ctx.strokeStyle = `rgba(255, 180, 84, ${0.5 + 0.4 * Math.sin(time * 12)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ship.mining.x - camera.x, ship.mining.y - camera.y);
      ctx.stroke();
    }
    // A brief red flash on a hit.
    if (ship.collisionCooldown > SHIP.collisionCooldown - 0.25) flash = 1;
  }

  /** The autopilot's destination: a small crosshair where the ship is headed. */
  function drawWaypoint(state) {
    const target = state.autopilot;
    if (!target) return;
    const sx = target.x - camera.x;
    const sy = target.y - camera.y;
    ctx.strokeStyle = 'rgba(255, 180, 84, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, 10, 0, Math.PI * 2);
    ctx.moveTo(sx - 16, sy);
    ctx.lineTo(sx - 6, sy);
    ctx.moveTo(sx + 6, sy);
    ctx.lineTo(sx + 16, sy);
    ctx.moveTo(sx, sy - 16);
    ctx.lineTo(sx, sy - 6);
    ctx.moveTo(sx, sy + 6);
    ctx.lineTo(sx, sy + 16);
    ctx.stroke();
  }

  /** The sector map in the corner: gate, sites, anomalies, rocks and the ship. */
  function drawMinimap(state) {
    const width = 190;
    const height = Math.round((width * WORLD_HEIGHT) / WORLD_WIDTH);
    const x0 = canvas.width - width - 16;
    const y0 = canvas.height - height - 16;
    const scaleX = width / WORLD_WIDTH;
    const scaleY = height / WORLD_HEIGHT;
    ctx.fillStyle = 'rgba(5, 8, 18, 0.72)';
    ctx.fillRect(x0 - 6, y0 - 6, width + 12, height + 26);
    ctx.strokeStyle = 'rgba(142, 162, 200, 0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 - 6, y0 - 6, width + 12, height + 26);
    ctx.fillStyle = '#8ea2c8';
    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SECTOR MAP', x0, y0 + height + 8);
    for (const site of state.sites) {
      ctx.fillStyle = site.scanned ? SCANNED_TEAL : `hsl(${site.hue}, 70%, 60%)`;
      ctx.beginPath();
      ctx.arc(x0 + site.x * scaleX, y0 + site.y * scaleY, site.scanned ? 3 : 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const anomaly of state.anomalies) {
      if (anomaly.scanned) continue;
      ctx.fillStyle = '#c48dff';
      ctx.fillRect(x0 + anomaly.x * scaleX - 2, y0 + anomaly.y * scaleY - 2, 4, 4);
    }
    ctx.strokeStyle = '#ffd9a0';
    ctx.beginPath();
    ctx.arc(x0 + GATE.x * scaleX, y0 + GATE.y * scaleY, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x0 + state.ship.x * scaleX, y0 + state.ship.y * scaleY, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  /** A canvas text label, centred, with a soft shadow so it reads over stars. */
  function label(x, y, text, color, size) {
    ctx.font = `${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(3, 5, 12, 0.65)';
    const width = ctx.measureText(text).width;
    ctx.fillRect(x - width / 2 - 4, y - size, width + 8, size + 5);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  /** The DOM HUD: gauges, figures and the discovery log. */
  function updateHud(state) {
    if (!hud) return;
    const setWidth = (el, percent) => {
      if (el) el.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    };
    setWidth(hud.fuelBar, (state.fuel / SHIP.fuelMax) * 100);
    setWidth(hud.hullBar, (state.hull / SHIP.hullMax) * 100);
    if (hud.fuelText) hud.fuelText.textContent = `${Math.round(state.fuel)}`;
    if (hud.hullText) hud.hullText.textContent = `${Math.round(state.hull)}`;
    if (hud.oreText) hud.oreText.textContent = `${state.ore}`;
    if (hud.dataText) hud.dataText.textContent = `${state.data}`;
    if (hud.sitesText) hud.sitesText.textContent = `${state.sitesScanned} / ${state.sites.length}`;
    if (hud.clockText) {
      const left = Math.max(0, Math.ceil(state.timeLeft));
      const minutes = Math.floor(left / 60);
      const seconds = String(left % 60).padStart(2, '0');
      hud.clockText.textContent = `${minutes}:${seconds}`;
      hud.clockText.classList.toggle('low', state.timeLeft < 60);
    }
    if (hud.hullBar) hud.hullBar.classList.toggle('low', state.hull < 30);
    if (hud.fuelBar) hud.fuelBar.classList.toggle('low', state.fuel < 25);
    if (hud.dockHint) hud.dockHint.style.display = state.docked ? 'block' : 'none';
    // The log: the last five entries, newest first.
    if (hud.log) {
      const entries = state.log.slice(-5).reverse();
      const html = entries.map((entry) => `<li>${escapeHtml(entry.text)}</li>`).join('');
      if (hud.log.innerHTML !== html) hud.log.innerHTML = html;
    }
  }

  function escapeHtml(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  return { draw, resize };
}
