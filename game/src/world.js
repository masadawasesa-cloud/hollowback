// world.js — the Reed Basin simulation: one valley, three rest points and a
// glasshouse; four resources that each answer more than one problem; a day/night
// rhythm that changes what is safe; rain that punishes an unroofed home; and the
// Reedstalker, which hunts by sound and smell at night. Pure state + step
// functions — rendering and input live elsewhere.

import { createCreature, updateCreature } from './creature.js';
import { sfx, setRain } from './audio.js';

export const WORLD_W = 2600;
export const WORLD_H = 1500;
export const DAY_SECONDS = 150;
export const NIGHT_SECONDS = 80;
export const CYCLE = DAY_SECONDS + NIGHT_SECONDS;

export const REST_POINTS = [
  { x: 300, y: 760, name: 'Reed Basin Camp' },
  { x: 1010, y: 590, name: 'Broken Orchard' },
  { x: 1720, y: 850, name: 'Glass Ridge Foot' },
  { x: 2400, y: 700, name: 'The Glasshouse' },
];

export const COSTS = {
  canopy: { wood: 4, fiber: 2 },
  rack: { wood: 3, fiber: 2 },
  basket: { wood: 3, fiber: 3 },
  guard: { wood: 4, resin: 2 },
  coat: { resin: 2 },
  repair: { wood: 2 },
};

// Small deterministic RNG so the valley is the same valley every run.
export function lcg(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const NODE_KINDS = ['food', 'wood', 'fiber', 'resin'];

export function createWorld(seed = 7) {
  const rnd = lcg(seed);
  const nodes = [];
  // Resource nodes clustered in loose groves, denser near the path, some far
  // enough that fetching them is a real decision against the daylight.
  const groves = [
    { x: 430, y: 560, r: 190 }, { x: 620, y: 980, r: 200 }, { x: 880, y: 380, r: 180 },
    { x: 1180, y: 830, r: 210 }, { x: 1420, y: 480, r: 200 }, { x: 1560, y: 1080, r: 190 },
    { x: 1900, y: 560, r: 200 }, { x: 2050, y: 1020, r: 210 }, { x: 2280, y: 880, r: 170 },
  ];
  for (const g of groves) {
    const kinds = [...NODE_KINDS].sort(() => rnd() - 0.5);
    for (let i = 0; i < 4; i++) {
      const a = rnd() * Math.PI * 2, d = 30 + rnd() * g.r;
      nodes.push({
        kind: kinds[i], x: g.x + Math.cos(a) * d, y: g.y + Math.sin(a) * d * 0.8,
        amount: 2 + Math.floor(rnd() * 2), max: 3, seed: rnd() * 10,
      });
    }
  }
  const w = {
    t: 20,                       // time inside the current cycle (starts mid-morning)
    day: 1,
    weather: 'clear',            // day 2 rains; the forecast is announced at dawn
    player: {
      x: 240, y: 800, face: 0, moveA: 0, health: 100, hunger: 100,
      gatherT: 0, gatherNode: null, jabT: 0, hurtT: 0, wetT: 0,
      walkPhase: 0, feedT: 0, feedA: 0, steadyT: 0, steadying: false, steadyLatch: false,
    },
    creature: createCreature(330, 730),
    frameRepaired: false,        // the cargo frame starts cracked — leg 1 is earned, not given
    nightsSurvived: 0,           // the last crossing is a dawn road: one night must be lived first
    particles: [],
    hitstop: 0,
    inv: { food: 2, wood: 2, fiber: 1, resin: 0, cooked: 0 },
    modules: { canopy: false, rack: false, basket: false, guard: false, coated: false },
    leg: 0,                      // which rest point the creature is based at
    nodes, stalkers: [], baits: [],
    flareT: 0, cookSmokeT: 0,
    banner: { text: 'DAY 1 — REED BASIN', sub: 'Her cargo frame is cracked — repair it (8) before the first walk.', t: 5 },
    toast: null,
    stats: { gathered: 0, built: 0, fed: 0, repelled: 0, travelled: 0 },
    over: null,                  // { win, cause } once the run ends
    stalkerTimer: 14,
    calmT: 0,                    // after a hit lands, the night holds its breath: no new hunters while you mend
    msg: '',
  };
  w.creature.state = 'rest';
  w.creature.condition = 72; // the rescue left her hurt and the frame cracked
  w.creature.woundT = 0;      // a stalker's slash leaves a wound: no recovery until it closes
  w.creature.woundMax = 0;    // the wound's full length when it was dealt (for the steadying ring)
  w.creature.steadyGain = 0;  // condition regained by steadying this wound (capped — help is not a refill)
  return w;
}

// Why the beast will not walk yet — the journey's gates are survival decisions,
// not locks: repair the rescue damage, roof her before the exposed ridge,
// and never ask her to climb the last leg unfed.
export function travelBlocker(w) {
  const c = w.creature;
  if (w.leg >= REST_POINTS.length - 1) return 'The Glasshouse is here';
  if (c.state === 'walk') return 'Already walking';
  if (phaseAt(w) === 'night') return 'Too dark to travel — stalkers own the night paths';
  if (w.leg === 0 && !w.frameRepaired) return 'Frame cracked — REPAIR (8) with 2 wood first';
  if (w.leg === 1 && !w.modules.canopy) return 'The ridge crossing is exposed — build the Rain Canopy (3) first';
  if (w.leg === 2 && w.nightsSurvived < 1) return 'The high crossing is a dawn road — hold camp here tonight first';
  if (w.leg === 2 && !(c.fedToday && c.condition >= 40)) return 'She will not climb unfed — FEED her (2) and mend her first';
  return null;
}

// 0 = exposed, 1 = under the canopy at rest, 2 = under a resin-sealed canopy.
// Shelter is a place, not a toast: it checks where you stand against the roof.
export function shelterLevel(w) {
  if (!w.modules.canopy || !nearCreature(w, 135)) return 0;
  if (w.modules.coated) return 2;
  return w.creature.state === 'walk' ? 0 : 1;
}

// STEADY HER has ONE predicate, shared by the simulation and the HUD prompt:
// she is wounded, she is standing still, and you are close enough to her head
// that the hand drawn on her neck can honestly reach it. Care is a contact,
// not an aura — step in, or it does not count.
export const STEADY_R = 64;
export function canSteady(w) {
  const c = w.creature;
  if (c.woundT <= 0 || c.state === 'walk') return false;
  const h = headPos(w);
  return Math.hypot(w.player.x - h.x, w.player.y - h.y) < STEADY_R;
}

export function headPos(w) {
  const c = w.creature;
  return { x: c.x + 72 * c.dir, y: c.y - 4 };
}

export function phaseAt(w) {
  const t = w.t % CYCLE;
  if (t < 50) return 'morning';
  if (t < 100) return 'midday';
  if (t < DAY_SECONDS) return 'dusk';
  return 'night';
}

// 0 in full day, 1 in deep night — smooth shoulders at dawn and dusk.
export function darknessAt(w) {
  const t = w.t % CYCLE;
  if (t < DAY_SECONDS - 25) return 0;
  if (t < DAY_SECONDS) return (t - (DAY_SECONDS - 25)) / 25 * 0.85;
  if (t < CYCLE - 20) return 0.85 + Math.sin((t - DAY_SECONDS) / NIGHT_SECONDS * Math.PI) * 0.15;
  return 1 - (t - (CYCLE - 20)) / 20;
}

export function capacity(w) { return 12 + (w.modules.basket ? 8 : 0); }
export function carried(w) { return w.inv.food + w.inv.cooked + w.inv.wood + w.inv.fiber + w.inv.resin; }
export function nearCreature(w, d = 150) {
  const c = w.creature;
  return Math.hypot(w.player.x - c.x, w.player.y - c.y) < d;
}

function toast(w, text, good = true) { w.toast = { text, t: 2.4, good }; }
function canAfford(w, cost) { return Object.entries(cost).every(([k, v]) => w.inv[k] >= v); }
function pay(w, cost) { for (const [k, v] of Object.entries(cost)) w.inv[k] -= v; }

// ---- player actions (the decision web: every resource answers 2+ problems) ----

export function tryEat(w) {
  const p = w.player;
  if (w.inv.cooked > 0) { w.inv.cooked--; p.hunger = Math.min(100, p.hunger + 60); sfx.eat(); toast(w, 'Cooked meal — hunger restored'); return true; }
  if (w.inv.food > 0) { w.inv.food--; p.hunger = Math.min(100, p.hunger + 34); sfx.eat(); toast(w, 'You eat — hunger restored'); return true; }
  sfx.error(); toast(w, 'No food — gather berries first', false); return false;
}

export function tryFeed(w) {
  const c = w.creature;
  const h = headPos(w);
  if (Math.hypot(w.player.x - h.x, w.player.y - h.y) > 95) { sfx.error(); toast(w, 'Feed her at her head — she eats from your hand', false); return false; }
  if (w.inv.food <= 0) { sfx.error(); toast(w, 'No food to give', false); return false; }
  w.inv.food--;
  // A meal steadies her; it does not erase a night. A wounded beast gains
  // half — the wound, not the hunger, is what needs answering.
  const gain = c.woundT > 0 ? 7 : 14;
  c.condition = Math.min(100, c.condition + gain); c.fedToday = true;
  c.headMode = 'eat'; c.headT = 1.6;
  w.player.feedT = 0.8; w.player.feedA = Math.atan2(h.y - w.player.y, h.x - w.player.x); // your arm reaches as hers lowers
  c.lookX = w.player.x >= c.x ? 1 : -1;
  w.stats.fed++; sfx.feed(); toast(w, c.woundT > 0 ? 'She eats — but the wound needs quiet to close' : 'Hollowback eats from your hand');
  return true;
}

export function tryBuild(w, kind) {
  const c = w.creature;
  if (!nearCreature(w)) { sfx.error(); toast(w, 'Build at the cargo frame — stand by Hollowback', false); return false; }
  if (kind === 'coat') {
    if (!w.modules.canopy) { sfx.error(); toast(w, 'Needs the Rain Canopy first', false); return false; }
    if (w.modules.coated) { sfx.error(); toast(w, 'Canopy already resin-coated', false); return false; }
  } else if (w.modules[kind]) { sfx.error(); toast(w, 'Already built', false); return false; }
  const cost = COSTS[kind];
  if (!canAfford(w, cost)) { sfx.error(); toast(w, `Not enough: needs ${Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(' + ')}`, false); return false; }
  pay(w, cost);
  if (kind === 'coat') w.modules.coated = true; else w.modules[kind] = true;
  w.stats.built++; sfx.build();
  toast(w, kind === 'coat' ? 'Canopy sealed with resin — rain will shed off' : `Built: ${{ canopy: 'Rain Canopy', rack: 'Cooking Rack', basket: 'Cargo Basket', guard: 'Side Guard' }[kind]}`);
  return true;
}

export function tryRepair(w) {
  if (!nearCreature(w)) { sfx.error(); toast(w, 'Stand by Hollowback to repair', false); return false; }
  if (!canAfford(w, COSTS.repair)) { sfx.error(); toast(w, 'Repair needs 2 wood', false); return false; }
  pay(w, COSTS.repair);
  w.creature.condition = Math.min(100, w.creature.condition + 18);
  if (!w.frameRepaired) { w.frameRepaired = true; toast(w, 'Frame mended — she can walk now (G)'); }
  else toast(w, 'Frame mended — Hollowback steadier');
  sfx.build();
  return true;
}

export function tryCook(w) {
  if (!w.modules.rack) { sfx.error(); toast(w, 'Build the Cooking Rack first', false); return false; }
  if (!nearCreature(w)) { sfx.error(); toast(w, 'Cook at the rack on Hollowback', false); return false; }
  if (w.inv.food < 1 || w.inv.wood < 1) { sfx.error(); toast(w, 'Cooking needs 1 food + 1 wood', false); return false; }
  w.inv.food--; w.inv.wood--; w.inv.cooked++;
  w.cookSmokeT = 20; // smoke draws stalkers after dark — a real trade-off
  sfx.build(); toast(w, 'Cooked a meal (worth double) — mind the smoke tonight');
  return true;
}

export function tryFlare(w) {
  if (w.inv.resin < 1) { sfx.error(); toast(w, 'A flare needs 1 resin', false); return false; }
  w.inv.resin--; w.flareT = 6; sfx.flare();
  for (const s of w.stalkers) if (Math.hypot(s.x - w.player.x, s.y - w.player.y) < 340) { s.state = 'flee'; s.fleeT = 2; w.stats.repelled++; }
  toast(w, 'Flare lit — the dark backs off');
  return true;
}

export function tryBandage(w) {
  if (w.inv.fiber < 1) { sfx.error(); toast(w, 'A bandage needs 1 fiber', false); return false; }
  w.inv.fiber--; w.player.health = Math.min(100, w.player.health + 30);
  sfx.eat(); toast(w, 'Bound your wounds');
  return true;
}

export function tryBait(w) {
  if (w.inv.food < 1) { sfx.error(); toast(w, 'Bait needs 1 food', false); return false; }
  w.inv.food--;
  w.baits.push({ x: w.player.x, y: w.player.y + 10, t: 40 });
  sfx.gather(); toast(w, 'Bait dropped — a stalker will choose it over you');
  return true;
}

export function tryTravel(w) {
  const c = w.creature;
  if (!nearCreature(w, 170)) { sfx.error(); toast(w, 'Give the order beside Hollowback', false); return false; }
  const blocker = travelBlocker(w);
  if (blocker) { sfx.error(); toast(w, blocker, false); return false; }
  c.state = 'walk'; c.walking = true;
  w.stats.travelled++;
  sfx.feed(); toast(w, `Walking to ${REST_POINTS[w.leg + 1].name} — stay close`);
  return true;
}

// Make camp: the safe, empty hours after preparing are yours to spend or to
// skip — but the night itself is never skipped. Time fast-forwards through
// the real simulation, so hunger and condition pay for every hour waited.
export function makeCamp(w) {
  const target = DAY_SECONDS - 25; // duskfall: where the light starts to go
  if (w.over || w.creature.state === 'walk' || phaseAt(w) === 'night' || w.t >= target) {
    sfx.error(); toast(w, 'No safe hours left to spend', false); return false;
  }
  const idle = { up: false, down: false, left: false, right: false, interact: false, jab: false, aimX: w.player.x + 40, aimY: w.player.y };
  let guard = 0;
  while (w.t < target && !w.over && guard++ < 400) updateWorld(w, idle, 0.5);
  if (!w.over) toast(w, 'You make camp and watch the light go — night is coming');
  return true;
}

export function callCreature(w) {
  const c = w.creature;
  c.headMode = 'look'; c.headT = 1.8;
}

// ---- the step ----

export function updateWorld(w, input, dt) {
  if (w.over) return;
  const p = w.player, c = w.creature;
  w.t += dt;
  if (w.t >= CYCLE) {
    w.t -= CYCLE; w.day++;
    w.nightsSurvived++; // dawn: a whole night was lived through, wherever it was spent
    c.fedToday = false;
    for (const n of w.nodes) n.amount = n.max; // the valley regrows overnight
    w.weather = w.day === 2 || w.day === 4 ? 'rain' : 'clear';
    if (c.state !== 'walk') c.state = 'down';
    if (w.day <= 3) {
      w.banner = { text: `DAY ${w.day}`, sub: w.weather === 'rain' ? 'Rain today — an uncoated canopy leaks; resin seals it.' : w.day === 3 ? 'Last day — reach the Glasshouse.' : 'Cross to the next rest point before nightfall.', t: 5 };
    } else {
      w.banner = { text: 'DAY 4 — THE FOG THICKENS', sub: 'One last day. Hunger bites twice as hard.', t: 5 };
    }
    sfx.dawn();
    if (w.day > 4) { endRun(w, false, 'The spore fog took the valley.'); return; }
  }
  const phase = phaseAt(w);
  const dark = darknessAt(w);
  setRain(w.weather === 'rain' && phase !== 'night' ? 1 : w.weather === 'rain' ? 0.4 : 0);
  if (w.banner && (w.banner.t -= dt) <= 0) w.banner = null;
  if (w.toast && (w.toast.t -= dt) <= 0) w.toast = null;
  if (w.flareT > 0) w.flareT -= dt;
  if (w.cookSmokeT > 0) w.cookSmokeT -= dt;
  if (w.calmT > 0) w.calmT -= dt;

  // Player movement.
  const mvx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const mvy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const ml = Math.hypot(mvx, mvy) || 1;
  const speed = p.y > 1245 ? 96 : 172; // wading the basin shallows is slow going
  if (mvx || mvy) {
    p.x = Math.max(30, Math.min(WORLD_W - 30, p.x + mvx / ml * speed * dt));
    p.y = Math.max(60, Math.min(1300, p.y + mvy / ml * speed * dt)); // the channel is too deep past the shallows
    p.moveA = Math.atan2(mvy, mvx);
    p.walkPhase += speed * dt * 0.055; // step rhythm follows distance, never the frame rate
    if (Math.abs(mvx) > 0.1) p.face = mvx > 0 ? 1 : -1;
  }
  if (p.feedT > 0) p.feedT -= dt;
  p.aimA = Math.atan2(input.aimY - p.y, input.aimX - p.x);

  // STEADY HER: when she is wounded, holding E at her head is not gathering —
  // it is staying with her. Her wound closes three times as fast and her
  // breathing settles, but your spear rests and your hands are hers.
  // The care policy has one source of truth: moving, jabbing or using
  // anything releases the hold FIRST, and the hold stays released
  // (steadyLatch) until E is let go and taken up again on purpose. A jab
  // already in flight dies the moment care begins — the spear is set down,
  // not swung by a ghost. A choice, not a chore.
  const hp0 = headPos(w);
  const moving = !!(mvx || mvy);
  if (!input.interact) p.steadyLatch = false;
  if (moving && (p.steadying || (input.interact && canSteady(w)))) p.steadyLatch = true;
  if (input.jab && p.steadying) p.steadyLatch = true;
  p.steadying = !!(input.interact && !p.steadyLatch && !moving && canSteady(w));
  if (p.steadying && p.jabT > 0) p.jabT = 0;
  if (p.steadying) {
    p.steadyT += dt;
    p.gatherNode = null;
    p.gatherT = Math.max(0, p.gatherT - dt * 3);
    c.woundT = Math.max(0, c.woundT - dt * 2.0); // on top of the natural close below
    if (c.steadyGain < 6) {
      const g = Math.min(6 - c.steadyGain, 0.55 * dt);
      c.condition = Math.min(100, c.condition + g); c.steadyGain += g;
    }
    c.headMode = 'calm'; c.headT = 0.35;
    c.lookX = p.x >= c.x ? 1 : -1;
    p.feedA = Math.atan2(hp0.y - p.y, hp0.x - p.x);
    if (!c.steadyToast && p.steadyT > 0.35) {
      c.steadyToast = true;
      toast(w, 'You steady her — her breathing slows, the wound closes');
    }
    if (Math.floor(p.steadyT / 0.9) !== Math.floor((p.steadyT - dt) / 0.9)) sfx.calm();
  } else p.steadyT = 0;

  // Gathering: hold E beside a node.
  p.gatherNode = null;
  if (input.interact && !p.steadying) {
    let best = null, bd = 60;
    for (const n of w.nodes) {
      if (n.amount <= 0) continue;
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d < bd) { bd = d; best = n; }
    }
    if (best) {
      p.gatherNode = best;
      p.gatherT += dt;
      if (p.gatherT >= 1.0) {
        p.gatherT = 0;
        if (carried(w) < capacity(w)) {
          best.amount--; w.inv[best.kind]++; w.stats.gathered++; sfx.gather();
          best.shakeT = 0.45; // the plant answers being picked: a shake and a scatter of bits
          const cols = { food: '#c93a2a', wood: '#a98f56', fiber: '#93b25e', resin: '#e09a2b' };
          for (let i = 0; i < 5; i++) w.particles.push({ x: best.x, y: best.y - 10, vx: (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 50, t: 0, life: 0.5, col: cols[best.kind] });
          toast(w, `+1 ${best.kind.toUpperCase()}`, true);
        } else { sfx.error(); toast(w, 'Hands full — a Cargo Basket carries more', false); }
      }
    } else p.gatherT = Math.max(0, p.gatherT - dt * 3);
  } else p.gatherT = Math.max(0, p.gatherT - dt * 3);

  // Spear jab: the direction locks when the jab starts, damage lands only in
  // the contact phase, along the spear's cone — position is a real decision.
  if (p.jabT > 0) p.jabT -= dt;
  if (input.jab && p.jabT <= 0 && !p.steadying) { // steadying her means the spear rests
    p.jabT = 0.45; p.jabA = p.aimA; p.jabId = (p.jabId || 0) + 1; sfx.jab();
  }
  if (p.jabT > 0.24 && p.jabT <= 0.37) { // contact phase: after the 80 ms wind-up, before recovery
    for (const s of w.stalkers) {
      if (s.lastJab === p.jabId || s.state === 'flee' || s.state === 'eat') continue;
      const dx = s.x - p.x, dy = s.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 68) continue;
      let da = Math.atan2(dy, dx) - p.jabA;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) > 0.62) continue;
      s.lastJab = p.jabId;
      const cxp = p.x + Math.cos(p.jabA) * 44, cyp = p.y + Math.sin(p.jabA) * 44;
      for (let i = 0; i < 7; i++) w.particles.push({ x: cxp, y: cyp, vx: Math.cos(p.jabA + (Math.random() - 0.5)) * (60 + Math.random() * 90), vy: Math.sin(p.jabA + (Math.random() - 0.5)) * (60 + Math.random() * 90) - 24, t: 0, life: 0.34, col: '#ffd98a' });
      // The body answers the spear: a hard jolt back along the blow, lit for
      // a frame — sharp but short, so the follow-up strike stays honest.
      s.kx = Math.cos(p.jabA) * 120; s.ky = Math.sin(p.jabA) * 120; s.flashT = 0.1;
      w.stats.repelled++;
      if (s.state === 'stagger') {
        s.dead = true; w.hitstop = 0.095; sfx.kill();
        w.inv.food = Math.min(99, w.inv.food + 1); toast(w, 'Stalker down — its meat is food, if you are desperate');
      } else {
        s.state = 'stagger'; s.t = 1.15; s.hits = 1; w.hitstop = 0.055; sfx.hit();
        toast(w, 'Staggered — strike again, now!');
      }
    }
  }
  // Impact sparks live and die fast.
  for (const pt of w.particles) { pt.t += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 260 * dt; }
  w.particles = w.particles.filter(pt => pt.t < pt.life);
  if (p.hurtT > 0) p.hurtT -= dt;

  // Needs. Hunger is the clock; health is the punishment.
  const hungerRate = w.day >= 4 ? 100 / 150 : 100 / 250;
  p.hunger = Math.max(0, p.hunger - hungerRate * dt);
  if (p.hunger <= 0) p.health = Math.max(0, p.health - 2.2 * dt);
  // Rain soaks the unprotected — shelter is where you stand against the roof:
  // an unsealed canopy leaks a little and does not travel with you; a
  // resin-sealed one sheds water for both of you, even on the move.
  if (w.weather === 'rain') {
    const sh = shelterLevel(w);
    if (sh > 0) p.wetT = Math.max(0, p.wetT - dt * 3);
    else { p.wetT += dt; if (p.wetT > 7) p.health = Math.max(0, p.health - 0.5 * dt); }
    if (!w.modules.canopy) c.condition = Math.max(0, c.condition - (c.state === 'walk' ? 0.3 : 0.55) * dt);
    else if (!w.modules.coated) c.condition = Math.max(0, c.condition - (c.state === 'walk' ? 0.3 : 0.22) * dt);
  } else p.wetT = Math.max(0, p.wetT - dt * 2);

  // Creature travel between rest points; it waits if you fall behind.
  if (c.state === 'walk') {
    const target = REST_POINTS[w.leg + 1];
    const dx = target.x - c.x, dy = target.y - c.y;
    const dist = Math.hypot(dx, dy);
    const playerDist = Math.hypot(p.x - c.x, p.y - c.y);
    c.speed = playerDist > 330 ? 0 : 36;
    c.walking = c.speed > 0;
    if (c.walking) {
      c.x += dx / dist * c.speed * dt; c.y += dy / dist * c.speed * dt;
      c.dir = dx >= 0 ? 1 : -1;
      c.condition = Math.max(0, c.condition - 0.32 * dt);
    }
    if (dist < 26) {
      w.leg++; c.state = phase === 'night' ? 'down' : 'rest'; c.walking = false;
      toast(w, `Reached ${target.name}`);
      if (w.leg === 2 && w.nightsSurvived < 1) {
        w.banner = { text: 'GLASS RIDGE FOOT', sub: 'A dawn road — hold this camp tonight: prepare, eat, keep her safe.', t: 6 };
      }
      if (w.leg >= REST_POINTS.length - 1) { endRun(w, true, 'You reached the Glasshouse — together.'); return; }
    }
  } else if (phase === 'night' && c.state === 'rest') c.state = 'down';
  else if (phase !== 'night' && c.state === 'down') c.state = 'rest';
  // A fed creature recovers at rest; a starved one fades. But recovery is not
  // armour: while she is hunted it crawls, and after a slash it stops until
  // she has had quiet seconds — standing still through a night now costs.
  if (c.state !== 'walk') {
    const nightRate = phaseAt(w) === 'night' || w.stalkers.length > 0;
    const regen = !c.fedToday ? -0.16 : c.woundT > 0 ? 0 : nightRate ? 0.2 : 0.55;
    c.condition = Math.max(0, Math.min(100, c.condition + regen * dt));
  }
  if (c.woundT > 0) c.woundT -= dt;
  updateCreature(c, dt, p, w.particles);
  for (const n of w.nodes) if (n.shakeT > 0) n.shakeT -= dt;

  // Baits decay.
  for (const b of w.baits) b.t -= dt;
  w.baits = w.baits.filter(b => b.t > 0);

  // Reedstalkers: night hunters with a readable tell.
  const nightActive = dark > 0.5;
  if (nightActive && w.calmT <= 0) { // a landed hit buys a breath — no new hunters while you mend
    w.stalkerTimer -= dt * (w.cookSmokeT > 0 ? 1.7 : 1);
    if (w.stalkerTimer <= 0 && w.stalkers.length < 2) {
      w.stalkerTimer = 24 + Math.random() * 8;
      const a = Math.random() * Math.PI * 2;
      const d = 330 + Math.random() * 120;
      // The night announces itself first: a lurk at the light's edge — eyes
      // and moving grass — before anything approaches. A sign, then a hunter.
      w.stalkers.push({
        x: Math.max(40, Math.min(WORLD_W - 40, p.x + Math.cos(a) * d)),
        y: Math.max(70, Math.min(WORLD_H - 40, p.y + Math.sin(a) * d)),
        state: 'lurk', t: 2.4 + Math.random() * 0.8, hits: 0, fleeT: 0, face: 1,
      });
      sfx.rustle();
      if (nearCreature(w, 999)) { c.headMode = 'alert'; c.headT = 1.4; }
    }
  }
  for (const s of w.stalkers) {
    s.t -= dt;
    if (s.flashT > 0) s.flashT -= dt;
    const dp = Math.hypot(p.x - s.x, p.y - s.y);
    const dc = Math.hypot(c.x - s.x, c.y - s.y);
    const bait = w.baits.find(b => Math.hypot(b.x - s.x, b.y - s.y) < 250);
    if (s.state === 'lurk') {
      // Present but not yet hunting: it watches, and you can watch it back.
      s.face = (dp < dc ? p.x : c.x) >= s.x ? 1 : -1;
      if (s.t <= 0) { s.state = 'stalk'; s.t = 2 + Math.random() * 2; }
    } else if (s.state === 'stalk') {
      const goal = bait || (dp < dc ? p : c);
      const gd = Math.hypot(goal.x - s.x, goal.y - s.y);
      if (gd > (bait ? 18 : 120)) { s.x += (goal.x - s.x) / gd * 34 * dt; s.y += (goal.y - s.y) / gd * 34 * dt; s.face = goal.x >= s.x ? 1 : -1; }
      else if (bait) { s.state = 'eat'; s.t = 4; const i = w.baits.indexOf(bait); w.baits.splice(i, 1); }
      else if (s.t <= 0) {
        s.state = 'tele'; s.t = 0.9;
        // The target is chosen NOW, in the open — the telegraph declares who
        // it means to hit, and the render draws that intention for you.
        s.target = dp < dc ? 'player' : 'creature';
        sfx.rustle(); if (nearCreature(w, 999)) { c.headMode = 'alert'; c.headT = 1.2; }
      }
    } else if (s.state === 'tele') {
      if (s.t <= 0) { s.state = 'lunge'; s.t = 0.55; const goal = s.target === 'creature' ? c : p; s.vx = (goal.x - s.x) / Math.max(1, Math.hypot(goal.x - s.x, goal.y - s.y)) * 330; s.vy = (goal.y - s.y) / Math.max(1, Math.hypot(goal.x - s.x, goal.y - s.y)) * 330; s.face = s.vx >= 0 ? 1 : -1; sfx.screech(); }
    } else if (s.state === 'lunge') {
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (dp < 30 && p.hurtT <= 0) {
        const blunted = w.modules.guard && nearCreature(w, 200);
        p.health = Math.max(0, p.health - (blunted ? 11 : 16));
        p.hurtT = 1.1; w.calmT = Math.max(w.calmT, 7); sfx.hurt(); toast(w, blunted ? 'The Side Guard blunts the rake!' : 'The Reedstalker raked you!', false);
        s.state = 'flee'; s.fleeT = 1.8;
      } else if (dc < 56) {
        const turned = w.modules.guard;
        c.condition = Math.max(0, c.condition - (turned ? 6 : 12));
        c.woundT = turned ? 20 : 45; // the guard shortens the wound as well as the cut
        c.woundMax = c.woundT; c.steadyGain = 0; c.steadyToast = false;
        w.calmT = Math.max(w.calmT, 7);
        sfx.hit(); toast(w, turned ? 'The Side Guard turns the slash — a shallow cut' : 'It slashed at Hollowback — she is wounded!', false);
        s.state = 'flee'; s.fleeT = 1.8;
      }
      if (s.t <= 0 && s.state === 'lunge') { s.state = 'stalk'; s.t = 2.5; }
    } else if (s.state === 'eat') {
      if (s.t <= 0) s.dead = true; // fed and gone
    } else if (s.state === 'stagger') {
      // Reeling from the first hit — knocked back, the one honest moment to finish it.
      if (s.kx || s.ky) {
        s.x += s.kx * dt; s.y += s.ky * dt;
        const damp = Math.exp(-10 * dt); s.kx *= damp; s.ky *= damp;
      }
      if (s.t <= 0) { s.state = 'flee'; s.fleeT = 1.8; }
    } else if (s.state === 'flee') {
      const away = Math.atan2(s.y - p.y, s.x - p.x);
      s.x += Math.cos(away) * 150 * dt; s.y += Math.sin(away) * 150 * dt;
      if ((s.fleeT -= dt) <= 0) s.dead = true;
    }
    if (w.flareT > 0 && s.state !== 'flee' && Math.hypot(s.x - p.x, s.y - p.y) < 340) { s.state = 'flee'; s.fleeT = 2; }
  }
  w.stalkers = w.stalkers.filter(s => !s.dead && s.x > -60 && s.x < WORLD_W + 60 && s.y > -60 && s.y < WORLD_H + 60);

  // Endings.
  if (p.health <= 0) endRun(w, false, p.hunger <= 0 ? 'Starvation took you within sight of shelter.' : 'Your wounds were too much for the valley.');
  else if (c.condition <= 0) endRun(w, false, 'Hollowback can go no further. Neither of you reaches the Glasshouse.');
}

function endRun(w, win, cause) {
  w.over = { win, cause };
  if (win) sfx.win(); else sfx.lose();
}
