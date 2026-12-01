// main.js — boot, the fixed-step loop, keyboard/mouse input, and the screens
// (title → play → end). All rules live in world.js; this file only moves
// intent from the player's hands into the simulation and frames the result.

import { createWorld, updateWorld, tryEat, tryFeed, tryBuild, tryRepair, tryCook, tryFlare, tryBandage, tryBait, tryTravel, makeCamp, callCreature } from './world.js';
import { drawWorld, cameraFor, VIEW_W, VIEW_H } from './render.js';
import { drawHUD, drawTitle, drawEnd, drawPaused, layoutActions } from './hud.js';
import { initAudio } from './audio.js';
import { stageShot, exposeHooks } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

// Backing store at 1280x853 — the largest frame the dossier accepts —
// CSS-stretched to the window; the logical view stays 960x640.
canvas.width = 1280;
canvas.height = 853;
ctx.scale(1280 / VIEW_W, 853 / VIEW_H);

let world = createWorld(7);
let mode = 'title';
let frozen = false;
let paused = false;

// Letterbox: the view is 3:2 — fit it whole into any window, never stretch
// one axis against the other.
function fitCanvas() {
  const s = Math.min(innerWidth / VIEW_W, innerHeight / VIEW_H);
  canvas.style.width = Math.floor(VIEW_W * s) + 'px';
  canvas.style.height = Math.floor(VIEW_H * s) + 'px';
}
addEventListener('resize', fitCanvas);
fitCanvas();

const keys = new Set();
const mouse = { x: VIEW_W / 2, y: VIEW_H / 2, down: false };
let jabQueued = false;

function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * VIEW_W, y: (e.clientY - r.top) / r.height * VIEW_H };
}

const ACTIONS = {
  eat: tryEat, feed: tryFeed, travel: tryTravel, cook: tryCook, flare: tryFlare,
  bandage: tryBandage, bait: tryBait, repair: tryRepair, camp: makeCamp,
  canopy: w => tryBuild(w, 'canopy'), rack: w => tryBuild(w, 'rack'),
  basket: w => tryBuild(w, 'basket'), guard: w => tryBuild(w, 'guard'), coat: w => tryBuild(w, 'coat'),
};
const KEYMAP = {
  Digit1: 'eat', Digit2: 'feed', Digit3: 'canopy', Digit4: 'rack', Digit5: 'basket',
  Digit6: 'guard', Digit7: 'coat', Digit8: 'repair', Digit9: 'cook',
  KeyF: 'flare', KeyB: 'bandage', KeyT: 'bait', KeyG: 'travel', KeyN: 'camp',
};

addEventListener('keydown', e => {
  initAudio();
  if ((e.code === 'Escape' || e.code === 'KeyP') && mode === 'play') { paused = !paused; return; }
  if (paused) return;
  if (e.code === 'Space') { jabQueued = true; e.preventDefault(); }
  keys.add(e.code);
  if (mode === 'title' && e.code === 'Enter') { mode = 'play'; world = createWorld(7); return; }
  if (mode === 'over' && e.code === 'KeyR') { mode = 'play'; world = createWorld(7); return; }
  if (mode !== 'play') return;
  if (e.code === 'KeyC') { if (world.player.steadying) world.player.steadyLatch = true; callCreature(world); return; }
  const id = KEYMAP[e.code];
  if (id && ACTIONS[id]) { if (world.player.steadying) world.player.steadyLatch = true; ACTIONS[id](world); }
});
addEventListener('keyup', e => keys.delete(e.code));
canvas.addEventListener('mousemove', e => { const p = toLogical(e); mouse.x = p.x; mouse.y = p.y; });
canvas.addEventListener('mousedown', e => {
  initAudio();
  const p = toLogical(e);
  if (mode === 'play' && !paused && !frozen) { // a paused world does not answer clicks
    for (const a of layoutActions(world)) {
      if (p.x >= a.x && p.x <= a.x + a.w && p.y >= a.y && p.y <= a.y + a.h) { if (world.player.steadying) world.player.steadyLatch = true; ACTIONS[a.id](world); return; }
    }
    jabQueued = true;
  }
});

function currentInput() {
  const cam = cameraFor(world);
  return {
    up: keys.has('KeyW') || keys.has('ArrowUp'),
    down: keys.has('KeyS') || keys.has('ArrowDown'),
    left: keys.has('KeyA') || keys.has('ArrowLeft'),
    right: keys.has('KeyD') || keys.has('ArrowRight'),
    interact: keys.has('KeyE'),
    jab: jabQueued,
    aimX: mouse.x + cam.x,
    aimY: mouse.y + cam.y,
  };
}

let last = performance.now();
let statusT = 0;
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (mode === 'play' && !frozen && !paused) {
    if (world.hitstop > 0) world.hitstop -= dt; // a breath held at the moment of contact
    else {
      updateWorld(world, currentInput(), dt);
      if (world.over) mode = 'over';
    }
    jabQueued = false;
  }
  drawWorld(ctx, world, now);
  if (mode === 'title') drawTitle(ctx, world, now);
  else { drawHUD(ctx, world, now); if (mode === 'over') drawEnd(ctx, world); if (paused) drawPaused(ctx); }
  statusT -= dt;
  if (statusT <= 0) {
    statusT = 1.5;
    status.textContent = `Day ${world.day}. Health ${Math.round(world.player.health)}, hunger ${Math.round(world.player.hunger)}, Hollowback ${Math.round(world.creature.condition)}.`;
  }
  requestAnimationFrame(frame);
}

// Screenshot staging: ?shot=cover|build|night|final freezes a composed frame.
const shotName = new URLSearchParams(location.search).get('shot');
if (shotName) {
  world = stageShot(shotName);
  mode = 'play';
  frozen = true;
}
exposeHooks({
  get world() { return world; },
  set world(w) { world = w; },
  setFrozen(v) { frozen = v; },
  setMode(m) { mode = m; },
});
requestAnimationFrame(frame);
