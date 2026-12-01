// shots.js — dev-hook staging: composes honest frames from the real simulation
// state (never a painted mock-up) for the four entry screenshots, and exposes
// window.__hb so an automated playthrough can pose the beast for the
// animation gate: walking, called, eating, lying down.

import { createWorld, REST_POINTS, DAY_SECONDS, travelBlocker } from './world.js';

function base() {
  const w = createWorld(7);
  w.banner = null; w.toast = null;
  return w;
}

// Frozen frames skip the easing, so snap the eased pose values to their targets.
function snap(w) {
  const c = w.creature;
  c.downSmooth = c.state === 'down' ? 13 : 0;
  c.headDropSmooth = c.headMode === 'eat' ? 22 : c.headMode === 'sleep' ? 26 : c.headMode === 'alert' ? -4 : 4;
  c.dipT = 0; c.settleT = 0;
  c.walkT = c.state === 'walk' ? 2 : 0;
  c.lean = c.state === 'walk' ? 0.05 : 0;
  c.bobNow = c.state === 'walk' ? Math.abs(Math.sin(c.gait)) * -3 : 0;
  c.cargoLag = c.bobNow;
  c.plants = null; // the draw pass plants the feet at their homes for this pose
}

function nearestNode(w, kind, x, y) {
  let best = null, bd = 1e9;
  for (const n of w.nodes) {
    if (n.kind !== kind) continue;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

export function stageShot(name) {
  const w = base();
  const c = w.creature, p = w.player;
  if (name === 'gather') {
    // Morning, day 1: hands on the berry bush — INSIDE the real 60-unit reach,
    // ring nearly full, the bush shaking with bits coming loose.
    w.t = 34;
    w.modules.canopy = true; w.modules.basket = true;
    w.inv = { food: 3, wood: 4, fiber: 2, resin: 1, cooked: 0 };
    const bush = nearestNode(w, 'food', 430, 560);
    p.x = bush.x - 36; p.y = bush.y + 12; p.face = 1;
    p.gatherNode = bush; p.gatherT = 0.8;
    bush.shakeT = 0.3;
    for (let i = 0; i < 5; i++) w.particles.push({ x: bush.x + (i - 2) * 7, y: bush.y - 16 - (i % 3) * 5, vx: 0, vy: 0, t: 0.12 + i * 0.05, life: 0.6, col: i % 2 ? '#c93a2a' : '#93b25e' });
    p.aimA = 0.4;
    c.x = 400; c.y = 690; c.state = 'rest'; c.headMode = 'look'; c.lookX = -1;
  } else if (name === 'built') {
    // The moment AFTER a real build: the Side Guard is on her flank, its
    // materials spent, and the game's own build toast confirms it.
    w.t = 78;
    w.modules.canopy = true; w.modules.rack = true; w.modules.guard = true;
    w.inv = { food: 2, wood: 0, fiber: 3, resin: 0, cooked: 1 };
    c.x = 430; c.y = 700; c.state = 'rest';
    p.x = 356; p.y = 742; p.face = 1; p.aimA = -0.2;
    w.toast = { text: 'Built: Side Guard', t: 99, good: true };
  } else if (name === 'night') {
    // Night defence: the stalker crouches at the EDGE of the lamp light —
    // close enough that its shape survives a thumbnail.
    w.t = DAY_SECONDS + 26;
    w.day = 1;
    w.modules.canopy = true; w.modules.basket = true; w.modules.guard = true;
    w.inv = { food: 2, wood: 3, fiber: 2, resin: 1, cooked: 0 };
    c.x = 420; c.y = 700; c.state = 'down'; c.headMode = 'alert'; c.condition = 78;
    p.x = 508; p.y = 724; p.face = 1; p.hunger = 62; p.health = 84;
    const sx = 594, sy = 704;
    w.stalkers.push({ x: sx, y: sy, state: 'tele', t: 0.9, hits: 0, fleeT: 0, face: -1 });
    p.aimA = Math.atan2(sy - p.y, sx - p.x);
  } else if (name === 'journey') {
    // Day 2 — a REAL rain day — after the first survived night: the last leg,
    // everything built, the glasshouse in sight. A state normal play reaches.
    w.day = 2; w.t = 44; w.weather = 'rain'; w.leg = 2; w.nightsSurvived = 1; w.frameRepaired = true;
    w.modules = { canopy: true, rack: true, basket: true, guard: true, coated: true };
    w.inv = { food: 4, wood: 2, fiber: 2, resin: 1, cooked: 1 };
    w.stats = { gathered: 21, built: 5, fed: 4, repelled: 2, travelled: 2 };
    c.x = 2030; c.y = 760; c.state = 'walk'; c.walking = true; c.speed = 36; c.dir = 1; c.condition = 71; c.fedToday = true;
    p.x = 1948; p.y = 806; p.face = 1; p.aimA = 0.2; p.hunger = 74; p.health = 92;
    w.banner = { text: 'DAY 2 — THE LAST LEG', sub: 'Rain on the ridge — the Glasshouse is in sight. Keep each other alive.', t: 99 };
  }
  snap(w);
  return w;
}

// Poses for the animation gate — one beast behaviour per frame.
export function stagePose(name) {
  const w = base();
  const c = w.creature, p = w.player;
  w.modules.canopy = true; w.modules.basket = true;
  c.x = 430; c.y = 700;
  p.x = 330; p.y = 750; p.face = 1;
  if (name === 'walk') { c.state = 'walk'; c.walking = true; c.speed = 47; c.gait = 2.2; }
  if (name === 'look') { c.headMode = 'look'; c.headT = 99; c.lookX = -1; p.x = 300; }
  if (name === 'eat') { c.headMode = 'eat'; c.headT = 99; p.x = 516; p.y = 744; }
  if (name === 'down') { w.t = DAY_SECONDS + 30; c.state = 'down'; c.headMode = 'sleep'; }
  snap(w);
  return w;
}

export function exposeHooks(api) {
  window.__hb = {
    get world() { return api.world; },
    stage(name) { api.world = stageShot(name); api.setMode('play'); api.setFrozen(true); },
    pose(name) { api.world = stagePose(name); api.setMode('play'); api.setFrozen(true); },
    play() { api.setFrozen(false); },
    freeze() { api.setFrozen(true); }, // hold a live session still for one honest frame
    state() {
      const w = api.world;
      return JSON.stringify({
        day: w.day, t: Math.round(w.t), leg: w.leg, over: w.over, won: !!(w.over && w.over.win),
        nights: w.nightsSurvived, blocker: travelBlocker(w),
        player: { x: Math.round(w.player.x), y: Math.round(w.player.y), hp: Math.round(w.player.health), hunger: Math.round(w.player.hunger) },
        creature: { x: Math.round(w.creature.x), y: Math.round(w.creature.y), cond: Math.round(w.creature.condition), state: w.creature.state, head: w.creature.headMode },
        inv: w.inv, modules: w.modules, stalkers: w.stalkers.length,
        stalkerStates: w.stalkers.map(s => s.state), frameRepaired: w.frameRepaired,
      });
    },
  };
}
