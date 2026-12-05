// Starlight Salvage — the game itself: loop, physics, scanning, docking,
// harvesting, upgrades, rescue and the win arc. Rendered by render.js.

import { FRAGMENT_COUNT, REFUEL_AMOUNT, REFUEL_COST, SCAN, SHIP, UPGRADES, VIEW_HEIGHT, VIEW_WIDTH, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';
import { Input } from './input.js';
import { DiscoveryLog } from './log.js';
import { SoundEngine } from './audio.js';
import { buildSector, chartPercent, dockableNear, fragmentsFound, sectorComplete } from './world.js';
import {
  drawBackground, drawBanner, drawBodies, drawDockedPanel, drawHud,
  drawParticles, drawPauseScreen, drawScanRing, drawShip, drawTitleScreen,
  drawVictoryScreen,
} from './render.js';
import { applyShot } from './shots.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new Input(canvas);
    this.sound = new SoundEngine();
    this.log = new DiscoveryLog();
    this.time = 0;
    this.elapsed = 0;
    this.mode = 'title';
    this.buttons = {};
    this.banner = null;
    this.nearDock = null;
    this.dockedBody = null;
    this.particles = [];
    this.scan = { active: false, x: 0, y: 0, radius: 0, maxRadius: 0 };
    this.scanCooldown = 0;
    this.thrustSoundAt = 0;
    this.shot = null;
    this.seed = 1;
    this.reset(1);
  }

  reset(seed) {
    this.seed = seed;
    this.sector = buildSector(seed);
    this.state = {
      ship: {
        x: this.sector.home.x + 95, y: this.sector.home.y + 45,
        vx: 0, vy: 0, angle: -0.6, waypoint: null,
      },
      fuel: SHIP.fuelMax,
      fuelMax: SHIP.fuelMax,
      credits: 20,
      resources: { helium: 0, mineral: 0, relic: 0 },
      fragments: 0,
      upgrades: {},
      scanLevel: 0,
      engineLevel: 0,
    };
    this.log.clear();
    this.log.add('Launched from Halcyon Gate. Chart the Veridia Sector.', 'info');
    this.mode = 'title';
    this.banner = null;
    this.dockedBody = null;
    this.nearDock = null;
    this.particles = [];
    this.scan.active = false;
    this.scanCooldown = 0;
    this.elapsed = 0;
  }

  get chartPercent() {
    return chartPercent(this.sector);
  }

  get ship() {
    return this.state.ship;
  }

  get cam() {
    const s = this.ship;
    return {
      x: clamp(s.x - VIEW_WIDTH / 2, 0, WORLD_WIDTH - VIEW_WIDTH),
      y: clamp(s.y - VIEW_HEIGHT / 2, 0, WORLD_HEIGHT - VIEW_HEIGHT),
    };
  }

  elapsedText() {
    const m = Math.floor(this.elapsed / 60);
    const s = Math.floor(this.elapsed % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  showBanner(title, sub, color) {
    this.banner = { title, sub: sub || '', color: color || '#ffd94d', born: this.time };
  }

  startRun() {
    this.mode = 'play';
    this.sound.resume();
    this.sound.discovery();
  }

  // ---- actions -----------------------------------------------------------

  tryScan() {
    if (this.mode !== 'play' || this.scanCooldown > 0) return;
    if (this.state.fuel < SHIP.scanCost) {
      this.showBanner('NOT ENOUGH FUEL TO SCAN', 'Refuel at a station', '#ff5f5f');
      this.sound.denied();
      return;
    }
    this.state.fuel -= SHIP.scanCost;
    this.scanCooldown = SCAN.cooldownSeconds;
    const range = SCAN.baseRadius + this.state.scanLevel * SCAN.rangePerLevel;
    this.scan = { active: true, x: this.ship.x, y: this.ship.y, radius: 20, maxRadius: range };
    this.sound.scanPing();
    // Reveal hidden bodies inside the scan's reach.
    let revealed = 0;
    for (const b of this.sector.bodies) {
      if (!b.hidden || b.discovered) continue;
      const d = Math.hypot(b.x - this.ship.x, b.y - this.ship.y);
      if (d < SCAN.revealRadius + this.state.scanLevel * SCAN.rangePerLevel) {
        b.discovered = true;
        revealed += 1;
        this.spawnBurst(b.x, b.y, '#7fe7ff');
      }
    }
    this.log.addScan(revealed);
    if (revealed > 0) {
      this.showBanner(`SCAN: ${revealed} NEW SITE${revealed === 1 ? '' : 'S'} REVEALED`, 'Fly there — or click it to set autopilot', '#7fe7ff');
    }
  }

  tryDock() {
    if (this.mode === 'docked') {
      this.undock();
      return;
    }
    if (this.mode !== 'play' || !this.nearDock) return;
    const body = this.nearDock;
    const speed = Math.hypot(this.ship.vx, this.ship.vy);
    if (speed > 90) {
      this.showBanner('TOO FAST TO DOCK', 'Slow down first', '#ff5f5f');
      this.sound.denied();
      return;
    }
    this.dockedBody = body;
    this.mode = 'docked';
    this.ship.vx = 0;
    this.ship.vy = 0;
    this.ship.waypoint = null;
    body.charted = true;
    body.discovered = true;
    this.sound.dock();
    if (body.kind === 'station') {
      this.log.add(`Docked at ${body.name} — station services open`, 'info');
    } else {
      this.log.add(`Docked at ${body.name}`, 'info');
    }
    this.checkWin();
  }

  undock() {
    if (this.mode !== 'docked') return;
    this.mode = 'play';
    this.dockedBody = null;
    // Nudge the ship clear of the body so it does not instantly re-dock.
    const b = this.nearDock;
    if (b) {
      const dx = this.ship.x - b.x;
      const dy = this.ship.y - b.y;
      const d = Math.hypot(dx, dy) || 1;
      this.ship.x = b.x + (dx / d) * (b.radius + 60);
      this.ship.y = b.y + (dy / d) * (b.radius + 60);
    }
  }

  harvest() {
    const body = this.dockedBody;
    if (!body || body.kind === 'station' || !body.resource || body.harvested) return;
    body.harvested = true;
    body.charted = true;
    const kind = body.resource.kind;
    this.state.resources[kind] += body.resource.amount;
    this.state.credits += body.resource.credits;
    const label = kind === 'helium' ? 'Helium-3' : kind === 'mineral' ? 'minerals' : 'relics';
    this.log.addDiscovery(body, `+${body.resource.amount} ${label}, +${body.resource.credits} CR`);
    this.showBanner(`${body.name.toUpperCase()} HARVESTED`, `+${body.resource.amount} ${label} · +${body.resource.credits} CR`, '#8fd0a8');
    this.spawnBurst(body.x, body.y, '#8fd0a8');
    this.sound.discovery();
    this.checkWin();
  }

  refuel() {
    const s = this.state;
    if (s.fuel >= s.fuelMax || s.credits < REFUEL_COST) {
      this.sound.denied();
      return;
    }
    s.credits -= REFUEL_COST;
    s.fuel = Math.min(s.fuelMax, s.fuel + REFUEL_AMOUNT);
    this.log.add(`Refuelled at ${this.dockedBody.name} — ${REFUEL_COST} CR`, 'info');
    this.sound.buy();
  }

  buyUpgrade(id) {
    const def = UPGRADES.find((u) => u.id === id);
    const s = this.state;
    if (!def || s.upgrades[id]) return;
    if (s.credits < def.cost) {
      this.sound.denied();
      return;
    }
    s.credits -= def.cost;
    s.upgrades[id] = true;
    if (id === 'tank') s.fuelMax += 50;
    if (id === 'scanner') s.scanLevel += 1;
    if (id === 'engine') s.engineLevel += 1;
    this.log.add(`Installed ${def.name} — ${def.cost} CR`, 'info');
    this.showBanner(`${def.name.toUpperCase()} INSTALLED`, def.blurb, '#7fe7ff');
    this.sound.buy();
  }

  rescue() {
    const s = this.state;
    if (s.fuel > 0 || s.credits < SHIP.rescueCost) {
      this.sound.denied();
      return;
    }
    s.credits -= SHIP.rescueCost;
    s.fuel = SHIP.rescueFuel;
    // A tug tows the ship back to the home station.
    const home = this.sector.bodies.find((b) => b.id === 'home');
    s.ship.x = home.x + 95;
    s.ship.y = home.y + 45;
    s.ship.vx = 0;
    s.ship.vy = 0;
    s.ship.waypoint = null;
    this.mode = 'play';
    this.log.add(`Rescue tug towed you to Halcyon Gate — ${SHIP.rescueCost} CR`, 'info');
    this.showBanner('RESCUED', 'The tug towed you home. Fuel is precious — plan routes.', '#ffd94d');
    this.sound.dock();
  }

  collectFragments() {
    for (const b of this.sector.bodies) {
      if (b.kind !== 'fragment' || b.harvested || !b.discovered) continue;
      const d = Math.hypot(this.ship.x - b.x, this.ship.y - b.y);
      if (d < 60) {
        b.harvested = true;
        b.charted = true;
        this.state.fragments += 1;
        this.log.addFragment(b.fragmentIndex);
        this.showBanner(`BEACON FRAGMENT ${b.fragmentIndex} RECOVERED`, `${FRAGMENT_COUNT - this.state.fragments} to go`, '#ffd94d');
        this.spawnBurst(b.x, b.y, '#ffd94d');
        this.sound.fragment();
        this.checkWin();
      }
    }
  }

  checkWin() {
    if (this.mode === 'victory') return;
    if (sectorComplete(this.sector)) {
      this.mode = 'victory';
      this.sound.win();
    }
  }

  spawnBurst(x, y, color) {
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 160;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        size: 1.5 + Math.random() * 2.5, color, life: 0.9, maxLife: 0.9,
      });
    }
  }

  // ---- per-frame update ---------------------------------------------------

  update(dt) {
    this.time += dt;
    if (this.mode === 'play') this.elapsed += dt;
    if (this.scanCooldown > 0) this.scanCooldown -= dt;
    if (this.scan.active && !this.shot) {
      this.scan.radius += SCAN.ringSpeed * dt;
      if (this.scan.radius >= this.scan.maxRadius) this.scan.active = false;
    }
    if (this.shot && this.banner) this.banner.born = this.time - 1;
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    const input = this.input;
    const s = this.state;
    const ship = s.ship;

    if (this.mode === 'title') {
      if (input.wasPressed('enter', ' ')) this.startRun();
      this.updateDrift(dt);
      input.endFrame();
      return;
    }
    if (this.mode === 'victory') {
      if (input.wasPressed('r')) this.reset(this.seed);
      this.updateDrift(dt);
      input.endFrame();
      return;
    }
    if (this.mode === 'paused') {
      if (input.wasPressed('escape', 'p')) this.mode = 'play';
      if (input.wasPressed('r')) this.reset(this.seed);
      input.endFrame();
      return;
    }

    if (this.mode === 'docked') {
      this.handleDockedInput();
      if (input.wasPressed('escape')) this.mode = 'paused';
      input.endFrame();
      return;
    }

    // --- play mode ---
    if (input.wasPressed('escape', 'p')) {
      this.mode = 'paused';
      input.endFrame();
      return;
    }
    if (input.wasPressed('e', ' ')) this.tryScan();
    if (input.wasPressed('f')) this.tryDock();
    if (input.wasPressed('m')) this.sound.toggleMute();
    if (input.wasPressed('r') && s.fuel <= 0) this.rescue();

    // Mouse: click a discovered body to set an autopilot waypoint.
    const click = input.takeClick();
    if (click) {
      this.sound.resume();
      const wx = click.x + this.cam.x;
      const wy = click.y + this.cam.y;
      const target = this.sector.bodies.find((b) => (!b.hidden || b.discovered)
        && Math.hypot(wx - b.x, wy - b.y) < b.radius + 30);
      if (target) {
        // Park just outside the body, inside docking range, instead of
        // flying into its centre and coasting out the other side.
        const dx = ship.x - target.x;
        const dy = ship.y - target.y;
        const d = Math.hypot(dx, dy) || 1;
        const park = target.radius + 70;
        ship.waypoint = { x: target.x + (dx / d) * park, y: target.y + (dy / d) * park };
        this.log.add(`Autopilot set: ${target.name}`, 'info');
      } else {
        ship.waypoint = { x: wx, y: wy };
      }
    }

    // Thrust: keys, or autopilot steering toward the waypoint.
    let ax = 0;
    let ay = 0;
    if (input.down('w', 'arrowup')) ay -= 1;
    if (input.down('s', 'arrowdown')) ay += 1;
    if (input.down('a', 'arrowleft')) ax -= 1;
    if (input.down('d', 'arrowright')) ax += 1;
    if (ax === 0 && ay === 0 && ship.waypoint) {
      const dx = ship.waypoint.x - ship.x;
      const dy = ship.waypoint.y - ship.y;
      const d = Math.hypot(dx, dy);
      if (d < 50) {
        // Arrived: kill most of the drift so the ship parks, not coasts past.
        ship.waypoint = null;
        ship.vx *= 0.15;
        ship.vy *= 0.15;
      } else {
        ax = dx / d;
        ay = dy / d;
        // Ease off as we arrive so the ship does not overshoot and orbit.
        const speed = Math.hypot(ship.vx, ship.vy);
        if (d < 220 && speed > 90) {
          ax = -ship.vx / speed;
          ay = -ship.vy / speed;
        }
      }
    }

    const thrusting = (ax !== 0 || ay !== 0) && s.fuel > 0;
    if (thrusting) {
      const mag = Math.hypot(ax, ay) || 1;
      const accel = SHIP.thrustAccel * (1 + 0.35 * s.engineLevel);
      ship.vx += (ax / mag) * accel * dt;
      ship.vy += (ay / mag) * accel * dt;
      s.fuel = Math.max(0, s.fuel - SHIP.thrustBurnPerSecond * dt);
      ship.angle = Math.atan2(ship.vy, ship.vx);
      if (this.time - this.thrustSoundAt > 0.28) {
        this.thrustSoundAt = this.time;
        this.sound.thrustTick();
      }
      // Exhaust particles.
      if (Math.random() < 0.6) {
        this.particles.push({
          x: ship.x - Math.cos(ship.angle) * 14, y: ship.y - Math.sin(ship.angle) * 14,
          vx: -Math.cos(ship.angle) * 60 + (Math.random() - 0.5) * 30,
          vy: -Math.sin(ship.angle) * 60 + (Math.random() - 0.5) * 30,
          size: 2, color: 'rgba(255, 180, 80, 0.8)', life: 0.4, maxLife: 0.4,
        });
      }
    }

    // Drag and speed cap; drift is the feel of the game.
    ship.vx *= Math.exp(-SHIP.drag * dt);
    ship.vy *= Math.exp(-SHIP.drag * dt);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x = clamp(ship.x + ship.vx * dt, 20, WORLD_WIDTH - 20);
    // Keep the ship clear of the top HUD bar.
    ship.y = clamp(ship.y + ship.vy * dt, 90, WORLD_HEIGHT - 20);

    // Docking proximity.
    const near = dockableNear(this.sector, ship.x, ship.y);
    this.nearDock = near.length > 0 ? near[0].body : null;

    // Fragments are collected by flying close.
    this.collectFragments();

    // Stranded with no fuel and no credits: the run is over, restart offered.
    if (s.fuel <= 0 && s.credits < SHIP.rescueCost && speed < 5) {
      this.showBanner('STRANDED — NO FUEL, NO CREDITS', 'Press R to restart the run', '#ff5f5f');
    }
    if (s.fuel <= 0 && s.credits >= SHIP.rescueCost && speed < 5) {
      this.showBanner('OUT OF FUEL', 'Press R for rescue — 25 CR', '#ff5f5f');
    }

    input.endFrame();
  }

  updateDrift(dt) {
    // Title/victory backdrops: the ship hangs still, stars twinkle.
    const ship = this.state.ship;
    ship.angle = -0.6 + Math.sin(this.time * 0.3) * 0.08;
  }

  handleDockedInput() {
    const input = this.input;
    const click = input.takeClick();
    if (input.wasPressed('f')) {
      const body = this.dockedBody;
      if (body && body.kind !== 'station' && body.resource && !body.harvested) this.harvest();
      else this.undock();
      return;
    }
    if (input.wasPressed('escape')) {
      this.mode = 'paused';
      return;
    }
    for (const u of UPGRADES) {
      if (input.wasPressed(u.key)) this.buyUpgrade(u.id);
    }
    if (click) {
      for (const [id, b] of Object.entries(this.buttons)) {
        if (b.disabled) continue;
        if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
          if (id === 'harvest') this.harvest();
          else if (id === 'refuel') this.refuel();
          else if (id === 'undock') this.undock();
          else if (id.startsWith('buy:')) this.buyUpgrade(id.slice(4));
        }
      }
    }
  }

  // ---- render -------------------------------------------------------------

  render() {
    const ctx = this.ctx;
    const cam = this.cam;
    drawBackground(ctx, cam, this.sector, this.time);
    drawBodies(ctx, this.sector, cam, this.time);
    drawParticles(ctx, this.particles, cam);
    drawScanRing(ctx, this.scan, cam);
    const thrusting = this.mode === 'play'
      && (this.input.down('w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright') || !!this.ship.waypoint);
    drawShip(ctx, this.ship, cam, this.time, thrusting);
    drawHud(ctx, this);
    drawBanner(ctx, this.banner, this.time);
    if (this.mode === 'title') drawTitleScreen(ctx, this);
    else if (this.mode === 'paused') drawPauseScreen(ctx, this);
    else if (this.mode === 'victory') drawVictoryScreen(ctx, this);
    else if (this.mode === 'docked') drawDockedPanel(ctx, this);
  }

  frame(dt) {
    this.update(dt);
    this.render();
  }
}

// ---- boot -----------------------------------------------------------------

function parseQuery() {
  const q = new URLSearchParams(window.location.search);
  return {
    seed: Number(q.get('seed') || '1') || 1,
    shot: q.get('shot') || '',
  };
}

const canvas = document.getElementById('game');
const game = new Game(canvas);
const { seed, shot } = parseQuery();
game.reset(seed);
if (shot) {
  game.shot = shot;
  applyShot(game, shot);
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.frame(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
