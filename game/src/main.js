// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and mission over.
//
// ?seed=N fixes the sector. ?shot=start|play|scan|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { MISSION_SECONDS, SHIP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_ANOMALY, EVENT_COLLISION, EVENT_DISCOVERY, EVENT_DOCKED, EVENT_LOSE, EVENT_WIN,
  SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
  createWorld, launch, stepWorld,
} from './world.js';
import { stepShip } from './physics.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
/** One simulation step. */
const STEP = 1 / 60;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const world = createWorld(createRandom(seed));
const audio = createAudio();
const renderer = createRenderer(canvas, {
  fuelBar: document.getElementById('fuel-bar'),
  fuelText: document.getElementById('fuel-text'),
  hullBar: document.getElementById('hull-bar'),
  hullText: document.getElementById('hull-text'),
  oreText: document.getElementById('ore-text'),
  dataText: document.getElementById('data-text'),
  sitesText: document.getElementById('sites-text'),
  clockText: document.getElementById('clock-text'),
  dockHint: document.getElementById('dock-hint'),
  log: document.getElementById('log'),
});

// The overlays: title, pause and mission-over screens, shown and hidden by id.
const overlays = {
  [SCREEN_TITLE]: document.getElementById('screen-title'),
  [SCREEN_PAUSED]: document.getElementById('screen-paused'),
  [SCREEN_OVER]: document.getElementById('screen-over'),
};
const overTitle = document.getElementById('over-title');
const overText = document.getElementById('over-text');
const overScore = document.getElementById('over-score');
const muteButton = document.getElementById('mute-button');

/** The autopilot's destination in world coordinates, or null. */
let waypoint = null;

const input = createInput(canvas, (clientX, clientY) => {
  // A click on the starfield is a destination — but only while flying, and
  // only when the click misses the HUD (the canvas sits behind it).
  if (world.screen !== SCREEN_PLAY) return;
  waypoint = screenToWorld(clientX, clientY);
  audio.unlock();
});

/** Convert a click on the screen to a point in the sector. */
function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const cameraX = Math.max(0, Math.min(3600 - rect.width, world.ship.x - rect.width / 2));
  const cameraY = Math.max(0, Math.min(2600 - rect.height, world.ship.y - rect.height / 2));
  return { x: clientX - rect.left + cameraX, y: clientY - rect.top + cameraY };
}

function showOverlay(screen) {
  for (const [name, element] of Object.entries(overlays)) {
    if (element) element.classList.toggle('hidden', name !== screen);
  }
  if (screen === SCREEN_OVER) {
    const won = world.outcome === 'complete';
    overTitle.textContent = won ? 'SURVEY COMPLETE' : 'MISSION FAILED';
    overTitle.classList.toggle('won', won);
    overText.textContent = won
      ? `All seven sites surveyed and the survey brought home to Lantern Gate with ${Math.ceil(world.timeLeft)} seconds to spare.`
      : {
        hull: 'The hull gave out among the rocks of the belt.',
        fuel: 'Out of fuel, adrift in the Reach. The Gate was so close.',
        time: 'The mission clock ran out before the survey came home.',
      }[world.outcome] ?? 'The mission ended.';
    overScore.textContent = `Score ${world.score}  ·  Data ${world.data}  ·  Sites ${world.sitesScanned} / ${world.sites.length}  ·  Anomalies ${world.anomaliesScanned}`;
  }
}

/** The sounds each world event plays. */
function handleEvents() {
  for (const event of world.events) {
    if (event.type === EVENT_DISCOVERY) audio.discovery();
    else if (event.type === EVENT_ANOMALY) audio.anomaly();
    else if (event.type === EVENT_COLLISION) audio.collision();
    else if (event.type === EVENT_DOCKED) audio.docked();
    else if (event.type === EVENT_WIN) audio.win();
    else if (event.type === EVENT_LOSE) audio.lose();
  }
  world.events.length = 0;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    showOverlay(scene.screen);
    renderer.draw(world, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

if (shot) {
  runShot(shot);
} else {
  showOverlay(SCREEN_TITLE);
  let last = performance.now();
  let accumulator = 0;
  let time = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    time += elapsed;

    const presses = input.takePresses();
    if (presses.has(ACTION_MUTE)) {
      const muted = audio.toggleMute();
      if (muteButton) muteButton.textContent = muted ? 'Sound: off' : 'Sound: on';
    }
    if (presses.has(ACTION_CONFIRM)) {
      audio.unlock();
      if (world.screen === SCREEN_TITLE || world.screen === SCREEN_OVER) {
        // A fresh mission: a new sector, the ship home.
        const fresh = createWorld();
        Object.assign(world, fresh);
        waypoint = null;
        launch(world);
        showOverlay(SCREEN_PLAY);
      }
    }
    if (presses.has(ACTION_PAUSE)) {
      if (world.screen === SCREEN_PLAY) {
        world.screen = SCREEN_PAUSED;
        showOverlay(SCREEN_PAUSED);
      } else if (world.screen === SCREEN_PAUSED) {
        world.screen = SCREEN_PLAY;
        showOverlay(SCREEN_PLAY);
      }
    }

    if (world.screen === SCREEN_PLAY) {
      const steering = input.read();
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const intent = {
          thrust: steering.thrust,
          turn: steering.turn,
          brake: steering.brake,
          mine: steering.mine,
          autopilot: waypoint,
        };
        stepWorld(world, STEP, intent);
        stepShip(world, STEP, intent);
        // The autopilot lets go when it arrives; the intent carries that back.
        waypoint = intent.autopilot;
        if (world.screen !== SCREEN_PLAY) break;
      }
      handleEvents();
      if (world.screen === SCREEN_OVER) showOverlay(SCREEN_OVER);
    }

    world.autopilot = waypoint;
    renderer.draw(world, time);
  }

  requestAnimationFrame(frame);
}

// The mute button in the corner, for pilots who fly in silence.
if (muteButton) {
  muteButton.addEventListener('click', () => {
    const muted = audio.toggleMute();
    muteButton.textContent = muted ? 'Sound: off' : 'Sound: on';
  });
}

// Keep the mission length honest in the HUD even before launch.
document.getElementById('clock-text').textContent = `${Math.floor(MISSION_SECONDS / 60)}:${String(MISSION_SECONDS % 60).padStart(2, '0')}`;
