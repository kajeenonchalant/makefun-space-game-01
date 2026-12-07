# Starlight Salvage

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/kajeenonchalant/makefun-space-game-01/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/kajeenonchalant/makefun-space-game-01/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Starlight Salvage** is a complete 2D space exploration game that runs in the browser with no build step, no assets and no network. You pilot a survey skiff with real drift physics through the Veridia Sector — a seeded star map (4,200 × 3,000) of 8 planets, 2 stations, 4 hidden anomalies and 3 lost beacon fragments, all generated deterministically from the seed. You thrust, scan, dock and harvest your way across the sector while a HUD, sector minimap, discovery log and beacon tracker keep the run readable at a glance. All sound is synthesized WebAudio; there are no audio files.

## The mission

The Veridia Sector went dark thirty years ago, when its beacon chain failed. Your job is to bring it back on the map.

**You win when both are true at once:**

- the sector is **100% charted** — every planet, anomaly and fragment site found and visited, and
- all **3 beacon fragments** are recovered (fly close to a revealed fragment to pick it up).

When both conditions are met, the victory screen reports your charted percentage, fragments, discoveries, resources, credits and time in sector.

## The pressure: fuel

Fuel is the core decision of the game. Every second of thrust burns fuel, and every scan pulse costs 4 fuel on top. A route that looks short on the minimap can still strand you if you burn hard, scan often, or skip a refuelling stop.

- Run dry with at least 25 CR and you can call a **rescue** (R): a tug tows you back to Halcyon Gate and gives you 50 fuel — for 25 CR.
- Run dry with less than 25 CR and no speed, and you are **stranded**: the run is over and you restart.
- Stations refuel you to full for 10 CR, so a station detour is often the difference between finishing a route and drifting in the dark.

## Upgrades

Bought at either station with credits (keys 1 / 2 / 3, or click the button). Each is bought once.

| Upgrade | Cost | Effect |
|---|---|---|
| Extended Fuel Tank | 40 CR | +50 max fuel (100 → 150) |
| Long-Range Scanner | 35 CR | +180 scan range — reveals hidden sites from further away |
| Ion Drive Mk II | 50 CR | +35% thrust — cross the sector faster, at the same burn rate per second |

## Resources

Docking (F) at a charted planet or anomaly and harvesting it pays out:

- **Helium-3 (He-3)** — from helium-rich planets and anomalies.
- **Minerals (MIN)** — from mineral planets and anomalies.
- **Relics (REL)** — from ruins and relic anomalies; the rarest payout.
- **Credits (CR)** — salvage paid alongside every harvest; credits are what stations take for fuel and upgrades, and what a rescue costs.

## Controls

| Input | Action |
|---|---|
| WASD / arrow keys | Thrust (with drift — ease off early) |
| E or Space | Scan pulse — reveals hidden anomalies and beacon fragments in range |
| F | Dock / undock; harvest when docked at a site |
| Click a discovered body | Set an autopilot waypoint that parks you beside it |
| 1 / 2 / 3 | Buy an upgrade while docked at a station |
| R | Rescue when stranded (25 CR); restart on the victory / pause screens |
| Esc | Pause / resume |
| M | Mute |
| Enter | Launch from the title screen |

## How a run flows

1. Launch from **Halcyon Gate**, your home station, with 100 fuel and 20 CR.
2. Fly out and **scan (E)** — anomalies and beacon fragments are hidden until a pulse reveals them.
3. **Dock (F)** at planets and anomalies and harvest Helium-3, minerals, relics and credits.
4. Spend credits at **Halcyon Gate** or **Nyx Anchorage** on fuel and the upgrade that unlocks the next leg — usually the tank first, then the scanner.
5. Work the far rim: chart every site and recover all **3 beacon fragments**.
6. At 100% charted with all 3 fragments aboard, the beacon chain lights and the run ends on the victory screen.

## File structure

| File | Job |
|---|---|
| `game/index.html` | The page: canvas, styling and the module boot tag |
| `game/src/config.js` | Tuning, names and fiction constants every other file reads |
| `game/src/random.js` | The seeded RNG — same seed, same sector, every time |
| `game/src/world.js` | Sector generation (planets, stations, anomalies, fragments, backdrop) and chart/fragment counts |
| `game/src/input.js` | Keyboard and mouse state |
| `game/src/audio.js` | Synthesized WebAudio sound — no audio files |
| `game/src/log.js` | The discovery log shown in the HUD |
| `game/src/render.js` | All drawing: sector, ship, HUD, minimap, overlays and screens |
| `game/src/shots.js` | Deterministic screenshot states behind the `?shot=` URLs |
| `game/src/main.js` | The game loop and rules: physics, scanning, docking, harvesting, upgrades, rescue, win check |
| `main.ts` | The hand-in program: copies `game/` and `screenshots/` to the output dir and writes `dossier.json` |
| `serve.ts` | A tiny static server for local play-testing |
| `vendor/makefun-game.ts` | The vendored make.fun dossier library used by `main.ts` |

## Run it locally

Play the game (Node 22, standard library only):

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Then open <http://localhost:8080>. Any other static file server pointed at `game/` works too.

Run the hand-in program the way the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

Deterministic screenshots: `?shot=play` and `?shot=discovery` (seed 517), `?shot=station` and `?shot=end` (seed 1) put the game into fixed states — see `shots.json`. The play and discovery states search the sector itself for the densest framing: a flight at a ringed planet with a beacon fragment and an anomaly in frame, and the moment a fragment is recovered. The images in `screenshots/` are real renders of this game's own code in a browser, captured from those states.

---

<sub>Entered on [make.fun](https://make.fun/?ref=w2n3ja7k&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
