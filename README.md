# makefun-space-game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/rengorengoku-a11y/makefun-space-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/rengorengoku-a11y/makefun-space-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**FARLIGHT — Survey of the Vireo Reach.** Pilot the survey ship *SS Vireo* from Lantern Gate across seven uncharted sites in a procedurally seeded sector. Scan each world, mine the asteroid belt for ore, watch your fuel and the seven-minute mission clock — and bring the survey home before the light runs out.

Fly with WASD or the arrow keys, or click anywhere on the starfield and let the autopilot fly there. Linger inside a site's ring to scan it; hold Space beside a rock to mine ore, and sell the ore at Lantern Gate for fuel. Three drifting anomalies hide extra data for pilots who go looking. Fuel, hull and time are all real: a bad route strands you, a rock strike costs hull, and the clock ends the mission whether you are home or not.

![Title screen](screenshots/1-start.jpg)
![Mid-flight between surveyed worlds](screenshots/2-play.jpg)
![Scanning Thessa, the ice moon](screenshots/3-scan.jpg)
![Survey complete](screenshots/4-end.jpg)

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no dependencies, no network: `game/` is plain static files, and `game/index.html` opens in desktop Chrome and plays offline. `?seed=N` fixes the sector; `?shot=start|play|scan|end&seed=N` stages the screenshot scenes.

## How it is built

| File | One job |
| --- | --- |
| `game/index.html` | The page, the HUD and the overlay screens |
| `game/style.css` | The bridge chrome around the starfield |
| `game/src/main.js` | Boot, the fixed-step loop, screens, autopilot clicks |
| `game/src/config.js` | Every tuning number in one place |
| `game/src/world.js` | The sector, the mission rules, scanning, mining, docking |
| `game/src/physics.js` | Thrust, drift, braking, autopilot steering, exhaust |
| `game/src/render.js` | Everything drawn: planets, ship, rocks, minimap, HUD |
| `game/src/input.js` | Keyboard and pointer input |
| `game/src/audio.js` | Sounds synthesized live with WebAudio — no audio files |
| `game/src/random.js` | The seeded RNG behind every sector |
| `game/src/shots.js` | The staged screenshot scenes, played by the real rules |
| `main.ts` | The program that hands the game in (`/output` + `dossier.json`) |
| `serve.ts` | A tiny static server for local play-testing |

All art is drawn in code (`game/src/render.js`) and all sound is synthesized (`game/src/audio.js`); the game ships no image or audio files. Names, worlds and stories are original.

## Requirements map

| Requirement | Where it is satisfied |
| --- | --- |
| A complete space exploration game: a ship on a map of space, planets worth reaching, a resource figure, a log of what was found | `game/src/world.js` (seven sites, anomalies, belt), `game/src/render.js` (ship, sector map, HUD gauges, discovery log), screenshots `1–4` |
| Played with keyboard and mouse | `game/src/input.js`, `game/src/main.js` (WASD/arrows + click-to-fly autopilot) |
| Fuel and time make a route a decision; discoveries change the next move; the map rewards going further | `game/src/config.js` (`MISSION_SECONDS`, fuel burn, site data rising with distance), `game/src/world.js` (ore sells for fuel at the Gate; anomalies pay bonus data) |
| Static files under `game/`, no build step, no network request | `game/index.html`, `game/src/*.js`, `game/style.css` — relative paths only, no external loads |
| `main.ts` entrypoint at the repository root | `main.ts` (copies `game/` + `screenshots/`, writes `dossier.json` via `vendor/makefun-game.ts`) |
| 3–4 screenshots of the game running, first by name the cover | `screenshots/1-start.jpg`, `2-play.jpg`, `3-scan.jpg`, `4-end.jpg` (1280×800 JPEG, staged by `game/src/shots.js` with `?shot=`) |
| OSI-approved license | `LICENSE` (MIT) |
| Repository proven the entrant's | `.makefun/owner.json` (wallet `6XQKirt9SwBLksj1EjraDn5qxjnjN4HgfeKpjtVLytd2`) |
| Original names, art, sounds and music | All names invented (`FARLIGHT`, `SS Vireo`, Lantern Gate, Cinder, Brine, Thessa, Mire, Hollow, Ashen, Vireo Prime); art drawn in `game/src/render.js`; sound synthesized in `game/src/audio.js` |

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
