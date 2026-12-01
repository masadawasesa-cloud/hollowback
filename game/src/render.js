// render.js — draws the valley: layered ground, a trampled path between rest
// points, reed clumps built blade by blade, the glasshouse at the ridge, and a
// night that falls as indigo with warm pools of lamplight — never a black void.
// Everything is culled to the camera; decorations are seeded once so the valley
// is identical in every screenshot.

import { WORLD_W, WORLD_H, REST_POINTS, phaseAt, darknessAt, lcg, headPos } from './world.js';
import { drawCreature } from './creature.js';

export const VIEW_W = 960;
export const VIEW_H = 640;

// Seeded decoration field.
const rnd = lcg(1234);
const blotches = [];
for (let i = 0; i < 240; i++) blotches.push({ x: rnd() * WORLD_W, y: rnd() * WORLD_H, r: 16 + rnd() * 46, tone: rnd() });
// Sector dressing: the Broken Orchard earns its name (stumps, a fallen fence),
// and Glass Ridge is stonier and wind-bent.
const stumps = [];
const stumpCentres = [{ x: 980, y: 560 }, { x: 1330, y: 760 }];
for (let i = 0; i < 7; i++) { const c0 = stumpCentres[i % 2]; stumps.push({ x: c0.x + (rnd() - 0.5) * 150, y: c0.y + (rnd() - 0.5) * 120, r: 10 + rnd() * 8, seed: rnd() * 9 }); }
const ridgeRocks = [];
for (let i = 0; i < 26; i++) ridgeRocks.push({ x: 1560 + rnd() * 420, y: 640 + rnd() * 420, r: 6 + rnd() * 15, seed: rnd() * 9 });
const clumps = [];
for (let i = 0; i < 340; i++) {
  // Same reeds, three rhythms: the Basin crowds them by the water, the
  // Orchard keeps a middle density, the Ridge thins to wind-bent tufts.
  const sector = i < 150 ? 0 : i < 270 ? 1 : 2;
  const x = sector === 0 ? rnd() * 780 : sector === 1 ? 780 + rnd() * 780 : 1560 + rnd() * 1080;
  const nearWater = sector === 0 && rnd() < 0.55;
  clumps.push({ x, y: nearWater ? 1080 + rnd() * 380 : rnd() * WORLD_H, seed: rnd() * 100, tall: nearWater || (sector === 0 && rnd() < 0.3) });
}
const rocks = [];
const rockCentres = Array.from({ length: 6 }, () => ({ x: 1620 + rnd() * 900, y: 300 + rnd() * 1000 }));
for (let i = 0; i < 90; i++) {
  // Two-thirds of the loose stone gathers in Ridge clusters; the rest strays.
  if (i < 55) { const c0 = rockCentres[i % 6]; rocks.push({ x: c0.x + (rnd() - 0.5) * 130, y: c0.y + (rnd() - 0.5) * 110, r: 4 + rnd() * 10, seed: rnd() * 9 }); }
  else rocks.push({ x: rnd() * WORLD_W, y: rnd() * WORLD_H, r: 4 + rnd() * 10, seed: rnd() * 9 });
}
const flowers = [];
const meadows = [{ x: 330, y: 480 }, { x: 1180, y: 540 }];
for (let i = 0; i < 130; i++) { const m = meadows[i % 2]; flowers.push({ x: m.x + ((rnd() + rnd()) / 2 - 0.5) * 560, y: m.y + ((rnd() + rnd()) / 2 - 0.5) * 420, c: rnd() }); }
const specks = []; // fine ground strokes — the third texture layer, so the grass is not wallpaper
for (let i = 0; i < 900; i++) specks.push({ x: rnd() * WORLD_W, y: rnd() * WORLD_H, a: rnd() * Math.PI, l: 4 + rnd() * 6, tone: rnd() });

// Approved ambient effects (from the seed-1207 prototype, STYLE_GUIDE):
// low patchy ground tufts with dense bases, and night motes drifting in
// the lamp's family. Both fields are generated ONCE from a fixed seed —
// nothing is re-randomised per frame; only sway and drift move, as fixed
// functions of time.
const TUFT_TONES = ['#6d8a48', '#51703a', '#93b264'];
const fx = lcg(1207);
const tuftPatches = [];
for (let i = 0; i < 46; i++) tuftPatches.push({ x: fx() * WORLD_W, y: fx() * WORLD_H, r: 34 + fx() * 40 });
// Tufts are grouped by patch and baked ONCE into three sprites per patch
// (sway left / rest / right — a patch sways as one, like a gust passing).
// Measured on this machine: stroking every blade per frame cost ~+7.5 ms,
// per-tuft sprites ~+3 ms, one big ground-tile blit ~+6 ms; ~10 patch
// blits per frame is the cheap path that keeps the approved look.
const patchFields = [];
for (let pi = 0; pi < tuftPatches.length; pi++) {
  const p = tuftPatches[pi];
  const members = [];
  for (let i = pi; i < 320; i += tuftPatches.length) {
    const x = p.x + (fx() + fx() - 1) * p.r;
    const y = p.y + (fx() + fx() - 1) * p.r * 0.52;
    if (x < 14 || x > WORLD_W - 14 || y < 14 || y > 1230) continue; // never in the water
    if (REST_POINTS.some(rp => Math.hypot(x - rp.x, y - rp.y) < 74)) continue; // camp clearings stay clear
    const blades = [];
    const n = 8 + Math.floor(fx() * 7);
    for (let j = 0; j < n; j++) blades.push({ dx: (fx() - 0.5) * 10, h: 6 + Math.pow(fx(), 1.35) * 24, lean: (fx() - 0.5) * 14, cf: 0.25 + fx() * 0.75, tone: Math.floor(fx() * 3) });
    members.push({ x, y, blades });
  }
  if (!members.length) continue;
  const left = Math.floor(p.x - p.r - 12), top = Math.floor(p.y - p.r * 0.52 - 38);
  const W = Math.ceil(2 * p.r + 24), H = Math.ceil(2 * p.r * 0.52 + 44);
  const imgs = [];
  for (const v of [-2, 0, 2]) {
    const img = document.createElement('canvas');
    img.width = W; img.height = H;
    const ig = img.getContext('2d');
    ig.lineWidth = 2; ig.lineCap = 'round';
    for (const m of members) {
      for (const b of m.blades) {
        const shift = v * (b.h / 30);
        ig.strokeStyle = TUFT_TONES[b.tone];
        ig.beginPath(); ig.moveTo(m.x - left + b.dx, m.y - top);
        ig.quadraticCurveTo(m.x - left + b.dx + b.lean * b.cf * 0.3 + shift * 0.3, m.y - top - b.h * 0.6, m.x - left + b.dx + b.lean * b.cf + shift, m.y - top - b.h);
        ig.stroke();
      }
    }
    imgs.push(img);
  }
  patchFields.push({ imgs, left, top, w: W, h: H, phase: fx() * Math.PI * 2 });
}
const motes = [];
for (let i = 0; i < 30; i++) motes.push({ ox: (fx() - 0.5) * 520, oy: -170 + fx() * 260, r: 0.9 + fx() * 1.5, ph: fx() * Math.PI * 2, sp: 0.7 + fx() * 0.6, a: 70 + fx() * 60 });
const moteGlow = document.createElement('canvas');
moteGlow.width = 40; moteGlow.height = 40;
{
  const mg = moteGlow.getContext('2d');
  const gr = mg.createRadialGradient(20, 20, 0, 20, 20, 20);
  gr.addColorStop(0, 'rgba(255,217,143,0.85)'); gr.addColorStop(1, 'rgba(255,217,143,0)');
  mg.fillStyle = gr; mg.fillRect(0, 0, 40, 40);
}

const lightCanvas = document.createElement('canvas');
lightCanvas.width = VIEW_W; lightCanvas.height = VIEW_H;

let lastPX = 0, lastPY = 0;
const rainDrops = Array.from({ length: 130 }, () => ({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, s: 500 + Math.random() * 300 }));

export function cameraFor(w) {
  const cx = Math.max(0, Math.min(WORLD_W - VIEW_W, w.player.x - VIEW_W / 2));
  const cy = Math.max(0, Math.min(WORLD_H - VIEW_H, w.player.y - VIEW_H / 2));
  return { x: cx, y: cy };
}

function blade(ctx, x, y, h, lean, col) {
  ctx.strokeStyle = col; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + lean * 0.4, y - h * 0.6, x + lean, y - h);
  ctx.stroke();
}

function drawClump(ctx, cl, sway, bend = 0) {
  const base = cl.tall ? 30 : 20;
  for (let i = 0; i < 7; i++) {
    const off = (i - 3) * 3.4;
    const h = base + ((cl.seed * (i + 3)) % 13);
    const lean = Math.sin(sway + cl.seed + i) * 2.4 + (i - 3) * 0.8 + bend;
    blade(ctx, cl.x + off, cl.y, h, lean, i % 2 ? '#5c7d3c' : '#6d9150');
  }
  if (cl.tall) { // seed head
    ctx.fillStyle = '#a98f56';
    ctx.beginPath(); ctx.ellipse(cl.x + 2, cl.y - base - 12, 2.6, 6, 0.3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawNode(ctx, n, now) {
  const dim = n.amount <= 0;
  ctx.save();
  ctx.globalAlpha = dim ? 0.35 : 1;
  const shake = n.shakeT > 0 ? Math.sin(n.shakeT * 45) * 2.6 * (n.shakeT / 0.45) : 0;
  ctx.translate(n.x + shake, n.y);
  ctx.fillStyle = 'rgba(10,14,10,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 6, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  if (n.kind === 'food') {
    // Leaf ramp, three tones: the shade mass sits low, the base over it,
    // one highlight crown on top — the bush has volume before it has berries.
    ctx.fillStyle = '#51703a';
    for (const [bx, by, r] of [[-11, -1, 13], [10, -2, 14], [0, -9, 15]]) { ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#6d8a48';
    for (const [bx, by, r] of [[-11, -4, 13], [10, -5, 14], [0, -12, 15]]) { ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#93b264';
    ctx.beginPath(); ctx.arc(-4, -15, 10, 0, Math.PI * 2); ctx.fill();
    if (!dim) {
      ctx.fillStyle = '#c93a2a';
      const spots = [[-13, -10], [-2, -18], [9, -12], [3, -6], [-8, -3], [14, -4]];
      for (let i = 0; i < Math.min(spots.length, n.amount * 2); i++) { ctx.beginPath(); ctx.arc(spots[i][0], spots[i][1], 3.1, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#e86a55';
      ctx.beginPath(); ctx.arc(-3, -19, 1.2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (n.kind === 'wood') {
    if (dim) { // taken wood leaves a stump, not a ghost
      ctx.fillStyle = '#7a5230';
      ctx.fillRect(-5, -4, 10, 10);
      ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.2; ctx.strokeRect(-5, -4, 10, 10);
      ctx.fillStyle = '#b58554';
      ctx.beginPath(); ctx.ellipse(0, -4, 5, 2.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a2a18'; ctx.stroke();
    } else {
      // Logs in two passes like every other woody thing: warm line, then bark.
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#3a2a18';
      ctx.lineWidth = 10.4; ctx.beginPath(); ctx.moveTo(-18, 2); ctx.lineTo(14, -4); ctx.stroke();
      ctx.lineWidth = 8.4; ctx.beginPath(); ctx.moveTo(-12, 8); ctx.lineTo(18, 3); ctx.stroke();
      ctx.strokeStyle = '#9a6b43';
      ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-18, 2); ctx.lineTo(14, -4); ctx.stroke();
      ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-12, 8); ctx.lineTo(18, 3); ctx.stroke();
      // The cut face catches the light — a log reads as cut wood, not a stick.
      ctx.fillStyle = '#b58554';
      ctx.beginPath(); ctx.ellipse(-18, 2, 3.4, 3.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.1; ctx.stroke();
      ctx.strokeStyle = '#b58554'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(8, -10); ctx.lineTo(16, -16); ctx.stroke();
    }
  } else if (n.kind === 'fiber') {
    for (let i = 0; i < 9; i++) {
      const off = (i - 4) * 3.6;
      blade(ctx, off, 6, 34 + ((n.seed * (i + 2)) % 12), Math.sin(now / 700 + n.seed + i) * 2, i % 2 ? '#6d8a48' : '#93b264');
    }
    ctx.fillStyle = '#c9b458';
    ctx.beginPath(); ctx.ellipse(0, -36, 3, 7, 0.2, 0, Math.PI * 2); ctx.fill();
  } else { // resin pine
    ctx.fillStyle = '#7a5230'; ctx.fillRect(-3, -6, 6, 12);
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.2; ctx.strokeRect(-3, -6, 6, 12);
    // Three tiers climbing the leaf ramp — darkest at the skirt, lit at the tip.
    const tierCols = ['#51703a', '#5f7f40', '#6d8a48'];
    for (let i = 0; i < 3; i++) {
      const wdt = 30 - i * 7, yy = -8 - i * 13;
      ctx.fillStyle = tierCols[i];
      ctx.beginPath(); ctx.moveTo(-wdt / 2, yy); ctx.lineTo(0, yy - 17); ctx.lineTo(wdt / 2, yy); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    if (!dim) {
      ctx.fillStyle = '#e09a2b';
      ctx.beginPath(); ctx.arc(5, -2, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-6, -12, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawPlayer(ctx, w, now) {
  const p = w.player;
  const moved = Math.hypot(p.x - lastPX, p.y - lastPY) > 0.2;
  lastPX = p.x; lastPY = p.y;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = 'rgba(10,14,10,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 14, 13, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  // Wading reads on the water itself: a small ring walks with your feet.
  if (p.y > 1245) {
    ctx.strokeStyle = 'rgba(207,228,234,0.55)'; ctx.lineWidth = 1.6;
    const rr = 10 + Math.sin(p.walkPhase * 2) * 2.4;
    ctx.beginPath(); ctx.ellipse(0, 13, rr, rr * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
  }
  const hurt = p.hurtT > 0.6;
  // The whole body rides the step: a 1–2 px bob on the distance-driven phase.
  const bobY = moved ? -Math.abs(Math.sin(p.walkPhase)) * 1.7 : 0;
  ctx.translate(0, bobY);
  // The jab has a shape now: a short wind-up back, a fast drive, a slower
  // return — and the body follows the spear through all three.
  const jabbing = p.jabT > 0;
  const jabA = jabbing && p.jabA !== undefined ? p.jabA : p.aimA;
  let lunge = 0;
  if (jabbing) {
    // Deeper shape: a real pull-back, a hard drive, a recovery that takes
    // its time coming back — the body throws the spear, not just the arm.
    const t = 0.45 - p.jabT;
    lunge = t < 0.08 ? -4.5 * (t / 0.08) : t < 0.21 ? -4.5 + (t - 0.08) / 0.13 * 12 : Math.max(0, 7.5 - (t - 0.21) / 0.24 * 7.5);
  }
  if (Math.abs(lunge) > 0.2) ctx.translate(Math.cos(jabA) * lunge, Math.sin(jabA) * lunge * 0.5);
  if (jabbing) ctx.rotate(Math.sin(jabA) * 0.15); // the body's line backs the spear's direction
  if (p.steadyT > 0) ctx.translate(Math.cos(p.feedA) * 3.5, 1.5 + Math.sin(p.feedA) * 1.2); // staying with her lowers you to her — and leans you in toward her head
  // The keeper's scarf streams against the facing — direction you can read
  // at thumbnail size, whichever way the body is working.
  const sDir = jabbing ? (Math.cos(jabA) >= 0 ? 1 : -1) : (p.face || 1);
  const flutter = Math.sin(now * 0.011 + p.x * 0.05) * 2;
  ctx.strokeStyle = '#d96f4e'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-1 * sDir, -27);
  ctx.quadraticCurveTo(-8 * sDir, -25 + flutter * 0.4, -13 * sDir, -21 + flutter); ctx.stroke();
  // Gathering bends you to the work: shoulders down toward the plant.
  const gathering = !!p.gatherNode;
  if (gathering) {
    const ga = Math.atan2(p.gatherNode.y - p.y, p.gatherNode.x - p.x);
    ctx.translate(Math.cos(ga) * 2.2, 1.8 + Math.abs(Math.sin(ga)) * 1.2);
  }
  // Legs — two passes like everything else now: warm line outside, tone in.
  ctx.lineCap = 'round';
  const lp = moved ? Math.sin(p.walkPhase) * 6 : 0;
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 6.8;
  ctx.beginPath(); ctx.moveTo(-3, 2); ctx.lineTo(-3 + lp, 13); ctx.moveTo(3, 2); ctx.lineTo(3 - lp, 13); ctx.stroke();
  ctx.strokeStyle = '#463c31'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-3, 2); ctx.lineTo(-3 + lp, 13); ctx.moveTo(3, 2); ctx.lineTo(3 - lp, 13); ctx.stroke();
  // Body: brick-red seed-keeper jacket — shade gathered at the hem, the
  // warm outline holding the silhouette together.
  const jacketPath = () => {
    ctx.beginPath();
    ctx.moveTo(-8, 3); ctx.lineTo(-7, -12); ctx.quadraticCurveTo(0, -16, 7, -12); ctx.lineTo(8, 3); ctx.closePath();
  };
  // A full value step darker than her flank and the guard's wood, so the
  // keeper reads as his own dark figure against the beast in any light.
  ctx.fillStyle = hurt ? '#e8e2d4' : '#9c3d22';
  jacketPath(); ctx.fill();
  if (!hurt) {
    ctx.save(); jacketPath(); ctx.clip();
    ctx.fillStyle = 'rgba(84,30,14,0.55)'; ctx.fillRect(-9, -3, 18, 7);
    ctx.restore();
  }
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.6; jacketPath(); ctx.stroke();
  // Seed box on the back — the whole point of the journey.
  ctx.fillStyle = '#7d9b4a'; ctx.fillRect(-5, -10, 10, 8);
  ctx.fillStyle = '#a8c46a'; ctx.fillRect(-5, -10, 10, 2.6);
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.3; ctx.strokeRect(-5, -10, 10, 8);
  // Head + cap.
  ctx.fillStyle = '#d9a877';
  ctx.beginPath(); ctx.arc(0, -19, 6.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(0, -19, 6.4, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#7a4e2c';
  ctx.beginPath(); ctx.arc(0, -21, 6.6, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(-6.6, -21.5, 13.2, 2.4);
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(-6.6, -21.5); ctx.lineTo(6.6, -21.5); ctx.stroke();
  // A pale band on the cap and one eye on the facing side — the keeper's
  // face must read as a face even pressed against her snout.
  ctx.fillStyle = 'rgba(246,239,219,0.8)';
  ctx.fillRect(-5.2, -24.6, 10.4, 1.5);
  ctx.fillStyle = '#3a2a18';
  ctx.beginPath(); ctx.arc(sDir >= 0 ? 2.4 : -2.4, -18.4, 0.95, 0, Math.PI * 2); ctx.fill();
  // Spear arm toward the aim — or the locked jab direction while lunging.
  // While steadying her, the spear rests, angled down: your hands are busy.
  const a = p.steadyT > 0 ? (sDir > 0 ? 0.6 : Math.PI - 0.6) : jabA;
  ctx.strokeStyle = '#d9a877'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(3, -8); ctx.lineTo(3 + Math.cos(a) * 9, -8 + Math.sin(a) * 9); ctx.stroke();
  const jab = lunge * 1.9;
  const sx = 3 + Math.cos(a) * (10 + jab), sy = -8 + Math.sin(a) * (10 + jab);
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 4.6;
  ctx.beginPath(); ctx.moveTo(3, -8); ctx.lineTo(sx + Math.cos(a) * 15, sy + Math.sin(a) * 15); ctx.stroke();
  ctx.strokeStyle = '#a98f56'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(3, -8); ctx.lineTo(sx + Math.cos(a) * 15, sy + Math.sin(a) * 15); ctx.stroke();
  ctx.fillStyle = '#cfd6da';
  ctx.beginPath();
  const tx = sx + Math.cos(a) * 19, ty = sy + Math.sin(a) * 19;
  ctx.moveTo(tx, ty); ctx.lineTo(tx - Math.cos(a - 0.4) * 7, ty - Math.sin(a - 0.4) * 7); ctx.lineTo(tx - Math.cos(a + 0.4) * 7, ty - Math.sin(a + 0.4) * 7);
  ctx.closePath(); ctx.fill();
  // The free arm works too: it swings against the legs, reaches for the
  // plant while gathering, and offers the food when feeding.
  ctx.strokeStyle = '#d9a877'; ctx.lineWidth = 3.6;
  if (p.steadyT > 0) {
    // The free hand rests on her neck and stays there — care, held. It is
    // drawn to the edge of her head nearest you, as far as an arm honestly
    // reaches (at most 21 units past the shoulder): never a rubber arm
    // faking a contact that is not there.
    const hp = headPos(w);
    const dx = hp.x - (p.x + 2), dy = hp.y - (p.y - 8);
    const dist = Math.hypot(dx, dy) || 1;
    const reach = Math.max(Math.min(dist - 13, 21), 6);
    const hx = 2 + (dx / dist) * reach, hy = -8 + (dy / dist) * reach;
    ctx.beginPath(); ctx.moveTo(2, -8); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = '#d9a877';
    ctx.beginPath(); ctx.arc(hx, hy, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(246,239,219,0.7)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(hx, hy, 3.5, 0, Math.PI * 2); ctx.stroke();
  } else if (gathering) {
    const ga = Math.atan2(p.gatherNode.y - p.y, p.gatherNode.x - p.x);
    const hx = -2 + Math.cos(ga) * 12, hy = -6 + Math.sin(ga) * 10 + 2;
    ctx.beginPath(); ctx.moveTo(-2, -8); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = '#93b25e';
    ctx.beginPath(); ctx.arc(hx, hy, 2.2, 0, Math.PI * 2); ctx.fill();
  } else if (p.feedT > 0) {
    const hx = 2 + Math.cos(p.feedA) * 13, hy = -7 + Math.sin(p.feedA) * 11;
    ctx.beginPath(); ctx.moveTo(2, -8); ctx.lineTo(hx, hy); ctx.stroke();
    // The offered berry gets a pale ring — the meeting point of hand and
    // mouth stays readable where the two faces come together.
    ctx.fillStyle = '#c93a2a';
    ctx.beginPath(); ctx.arc(hx, hy, 3.1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(246,239,219,0.75)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(hx, hy, 3.9, 0, Math.PI * 2); ctx.stroke();
  } else if (moved) {
    ctx.beginPath(); ctx.moveTo(-3, -8); ctx.lineTo(-3 - lp * 0.8, -1); ctx.stroke();
  }
  // Gathering: a ring that fills — the verb must read at a glance.
  if (p.gatherNode) {
    ctx.strokeStyle = '#f4c64e'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(0, -30, 8, -Math.PI / 2, -Math.PI / 2 + p.gatherT * Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

// Telegraph sight-lines are collected in world space but drawn AFTER the
// night pass (see drawWorld): a warning the darkness swallows is no warning.
const teleLines = [];

function drawStalker(ctx, s, w, now) {
  // The telegraph declares its target: a thin coral sight-line from its eyes
  // to the one it means to hit. You are never killed by a secret.
  if (s.state === 'tele' && w) {
    const tgt = s.target === 'creature'
      ? { x: w.creature.x + 56 * w.creature.dir, y: w.creature.y - 4 }
      : { x: w.player.x, y: w.player.y - 8 };
    teleLines.push({ x1: s.x + 22 * (s.face || 1), y1: s.y - 4, x2: tgt.x, y2: tgt.y, now });
  }
  ctx.save();
  ctx.translate(s.x, s.y);
  if (s.state === 'tele') ctx.translate((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2);
  if (s.state === 'stagger') { ctx.translate(Math.sin(now / 25) * 2 * Math.min(1, s.t), 0); ctx.rotate(((s.kx || 0) >= 0 ? 1 : -1) * 0.12 * Math.min(1, s.t)); } // the hit still rings through it — and tips it
  ctx.scale(s.face || 1, 1);
  if (s.state === 'lunge') ctx.scale(1.13, 0.94); // the whole body commits to the leap
  if (s.state === 'tele') ctx.scale(1.07, 0.92); // braced wide and low — a different silhouette from stalking
  ctx.fillStyle = 'rgba(10,10,14,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 10, 30, 6, 0, 0, Math.PI * 2); ctx.fill();
  const crouch = s.state === 'tele' ? 4.5 : s.state === 'stalk' ? 1.5 : 0;
  ctx.fillStyle = '#2f3542';
  ctx.beginPath(); ctx.ellipse(0, 0 + crouch, 30, 10.5, 0, 0, Math.PI * 2); ctx.fill();
  // The lamp catches its top line only — a rim of light, never an outline.
  ctx.strokeStyle = 'rgba(196,208,224,0.30)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(0, 0 + crouch, 30, 10.5, 0, Math.PI * 1.08, Math.PI * 1.72); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(24, -3 + crouch, 12, 7.6, 0, 0, Math.PI * 2); ctx.fill(); // head
  ctx.strokeStyle = '#2f3542'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-28, 0); ctx.quadraticCurveTo(-44, -4, -50, 3 + Math.sin(now / 300) * 2); ctx.stroke(); // tail
  // Four legs that actually travel: pairs alternate while it stalks or
  // lunges, brace wide in the telegraph, and fold when it reels.
  ctx.lineWidth = 4.4;
  const moving = s.state === 'stalk' || s.state === 'lunge';
  const ph = now / (s.state === 'lunge' ? 55 : 95);
  [-17, -5, 7, 19].forEach((lx, i) => {
    let fx = lx + 3, fy = 14;
    if (moving) fx = lx + Math.sin(ph + (i % 2) * Math.PI) * 5;
    else if (s.state === 'tele') { fx = lx + (i < 2 ? -3 : 4); fy = 15; }
    else if (s.state === 'stagger') { fx = lx + (i % 2 ? 3 : -2); }
    ctx.beginPath(); ctx.moveTo(lx, 7); ctx.lineTo(fx, fy); ctx.stroke();
  });
  // The tell: coral eyes. In stalk they are all you see of it; in the lurk
  // they are dimmer still — a rumour of a hunter at the light's edge.
  const eyeGlow = s.state === 'stalk' ? 0.75 : s.state === 'lurk' ? 0.5 : 1;
  ctx.fillStyle = `rgba(255,83,100,${eyeGlow})`;
  ctx.beginPath(); ctx.arc(28, -5 + crouch, 2.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(21, -5 + crouch, 2, 0, Math.PI * 2); ctx.fill();
  if (s.state === 'tele') { // bared teeth in the last second
    ctx.fillStyle = '#e8e2d4';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(31 + i * 3, 0); ctx.lineTo(32.4 + i * 3, 3.6); ctx.lineTo(33.6 + i * 3, 0); ctx.fill(); }
  }
  // The frame a spear lands: the whole body flashes pale for a breath.
  if (s.flashT > 0) {
    ctx.fillStyle = `rgba(240,238,228,${(s.flashT / 0.1) * 0.38})`;
    ctx.beginPath(); ctx.ellipse(0, crouch, 30, 10.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(24, -3 + crouch, 12, 7.6, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Rustling grass at the telegraph — sound you can see. The lurk rustles
  // too, wider and slower: the night clearing its throat.
  if (s.state === 'tele' || s.state === 'stalk' || s.state === 'lurk') {
    ctx.strokeStyle = 'rgba(125,155,74,0.8)'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const gx = s.x + (i - 2) * 13, gy = s.y + 12;
      const lean = Math.sin(now / 60 + i * 2) * 4;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + lean, gy - 10, gx + lean * 1.6, gy - 17); ctx.stroke();
    }
  }
}

function drawGlasshouse(ctx, gh, now) {
  ctx.save();
  ctx.translate(gh.x, gh.y);
  ctx.fillStyle = 'rgba(10,14,10,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 26, 86, 14, 0, 0, Math.PI * 2); ctx.fill();
  // Stone base + iron frame + panes that catch the light.
  ctx.fillStyle = '#776e5f'; ctx.fillRect(-78, 8, 156, 16);
  ctx.fillStyle = 'rgba(246,239,219,0.22)'; ctx.fillRect(-78, 8, 156, 3); // the base's lit top edge
  ctx.fillStyle = 'rgba(174,214,224,0.5)';
  ctx.beginPath();
  ctx.moveTo(-78, 8); ctx.lineTo(-78, -44); ctx.lineTo(0, -72); ctx.lineTo(78, -44); ctx.lineTo(78, 8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3a3128'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-78, 8); ctx.lineTo(-78, -44); ctx.lineTo(0, -72); ctx.lineTo(78, -44); ctx.lineTo(78, 8);
  ctx.moveTo(-78, -18); ctx.lineTo(78, -18); ctx.moveTo(-39, -56); ctx.lineTo(-39, 8); ctx.moveTo(39, -56); ctx.lineTo(39, 8); ctx.moveTo(0, -72); ctx.lineTo(0, 8);
  ctx.stroke();
  // Green life inside, and a warm door — home, at last.
  ctx.fillStyle = '#4d7038';
  for (const [px, ph] of [[-52, 22], [-24, 30], [26, 26], [54, 20]]) { ctx.beginPath(); ctx.arc(px, 6, ph / 2.4, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#f7b733';
  ctx.fillRect(-10, -14, 20, 22);
  ctx.fillStyle = `rgba(255,220,140,${0.5 + Math.sin(now / 400) * 0.12})`;
  ctx.beginPath(); ctx.arc(0, -4, 17, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawWorld(ctx, w, now) {
  const cam = cameraFor(w);
  const phase = phaseAt(w);
  const dark = darknessAt(w);
  teleLines.length = 0;
  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // Ground: layered tones — base, blotches, worn earth at camps, the path.
  const g = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  g.addColorStop(0, '#67784a'); g.addColorStop(0.6, '#5c7042'); g.addColorStop(1, '#50663e');
  ctx.fillStyle = g; ctx.fillRect(cam.x - 10, cam.y - 10, VIEW_W + 20, VIEW_H + 20);
  for (const b of blotches) {
    if (b.x < cam.x - 90 || b.x > cam.x + VIEW_W + 90 || b.y < cam.y - 90 || b.y > cam.y + VIEW_H + 90) continue;
    ctx.fillStyle = b.tone > 0.5 ? 'rgba(122,140,84,0.20)' : 'rgba(74,94,52,0.20)';
    ctx.beginPath(); ctx.ellipse(b.x, b.y, b.r, b.r * 0.6, b.tone * 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineWidth = 1.6;
  for (const s of specks) {
    if (s.x < cam.x - 12 || s.x > cam.x + VIEW_W + 12 || s.y < cam.y - 12 || s.y > cam.y + VIEW_H + 12) continue;
    ctx.strokeStyle = s.tone > 0.5 ? 'rgba(140,160,96,0.5)' : 'rgba(66,86,46,0.5)';
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + Math.cos(s.a) * s.l, s.y + Math.sin(s.a) * s.l - 2); ctx.stroke();
  }
  // The path: trampled earth from camp to camp to the glasshouse.
  ctx.strokeStyle = '#8a7a56'; ctx.lineCap = 'round';
  ctx.lineWidth = 30; ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.moveTo(REST_POINTS[0].x, REST_POINTS[0].y);
  for (let i = 1; i < REST_POINTS.length; i++) {
    const p0 = REST_POINTS[i - 1], p1 = REST_POINTS[i];
    ctx.quadraticCurveTo((p0.x + p1.x) / 2, (p0.y + p1.y) / 2 + 60, p1.x, p1.y);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Water: the basin channel along the south.
  const wg = ctx.createLinearGradient(0, 1230, 0, WORLD_H);
  wg.addColorStop(0, '#4d7d8a'); wg.addColorStop(1, '#3a6474');
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.moveTo(0, 1260);
  for (let x = 0; x <= WORLD_W; x += 130) ctx.lineTo(x, 1252 + Math.sin(x / 210) * 14);
  ctx.lineTo(WORLD_W, WORLD_H); ctx.lineTo(0, WORLD_H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(220,240,244,0.35)'; ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const sx = cam.x + ((i * 173 + Math.floor(now / 90) * 7) % (VIEW_W + 60)) - 30;
    const sy = 1290 + (i * 47) % 170;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 26, sy); ctx.stroke();
  }
  // Camps: worn clearings with a marker stone.
  for (let i = 0; i < REST_POINTS.length - 1; i++) {
    const rp = REST_POINTS[i];
    ctx.fillStyle = 'rgba(146,128,90,0.5)';
    ctx.beginPath(); ctx.ellipse(rp.x, rp.y + 16, 92, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a7d6b';
    ctx.beginPath(); ctx.ellipse(rp.x - 66, rp.y - 6, 9, 15, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = i <= w.leg ? '#f4c64e' : '#9aa08e';
    ctx.beginPath(); ctx.moveTo(rp.x - 66, rp.y - 20); ctx.lineTo(rp.x - 52, rp.y - 15); ctx.lineTo(rp.x - 66, rp.y - 10); ctx.fill();
  }
  for (const r of [...rocks, ...ridgeRocks]) {
    if (r.x < cam.x - 20 || r.x > cam.x + VIEW_W + 20 || r.y < cam.y - 20 || r.y > cam.y + VIEW_H + 20) continue;
    // Stone in the body's own family — but hierarchy matters: big stones
    // earn the full treatment, small decorative ones stay quiet (soft line,
    // dim facet) so the eye rests on the keeper and the beast, not gravel.
    // Shape and facet direction vary a little per stone, by seed.
    const big = r.r >= 11;
    const squash = 0.66 + Math.sin(r.seed * 5.3) * 0.07;
    const hx = Math.sin(r.seed * 3.1) * 0.3, hy = -0.24 + Math.cos(r.seed * 2.2) * 0.07;
    ctx.fillStyle = '#8a7d6b';
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * squash, r.seed, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(111,92,61,${big ? 0.55 : 0.4})`;
    ctx.beginPath(); ctx.ellipse(r.x + r.r * 0.12, r.y + r.r * 0.2, r.r * 0.62, r.r * 0.34, r.seed, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(176,154,114,${big ? 0.7 : 0.3})`;
    ctx.beginPath(); ctx.ellipse(r.x + hx * r.r, r.y + hy * r.r, r.r * 0.42, r.r * 0.22, r.seed, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = big ? '#3a2a18' : 'rgba(58,42,24,0.38)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * squash, r.seed, 0, Math.PI * 2); ctx.stroke();
  }
  // Broken Orchard: stumps with bare branches and a fence that gave up.
  for (const st of stumps) {
    if (st.x < cam.x - 40 || st.x > cam.x + VIEW_W + 40 || st.y < cam.y - 60 || st.y > cam.y + VIEW_H + 20) continue;
    ctx.fillStyle = 'rgba(10,14,10,0.25)';
    ctx.beginPath(); ctx.ellipse(st.x, st.y + 6, st.r + 4, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(st.x - st.r * 0.4, st.y - st.r * 1.5, st.r * 0.8, st.r * 1.5);
    ctx.fillStyle = '#573e28'; // the trunk's shaded side
    ctx.fillRect(st.x + st.r * 0.12, st.y - st.r * 1.5, st.r * 0.28, st.r * 1.5);
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.3;
    ctx.strokeRect(st.x - st.r * 0.4, st.y - st.r * 1.5, st.r * 0.8, st.r * 1.5);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(st.x, st.y - st.r * 1.4); ctx.lineTo(st.x - st.r * 1.1, st.y - st.r * 2.1);
    ctx.moveTo(st.x, st.y - st.r * 1.4); ctx.lineTo(st.x + st.r * 0.9, st.y - st.r * 2.2);
    ctx.stroke();
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(st.x, st.y - st.r * 1.4); ctx.lineTo(st.x - st.r * 1.1, st.y - st.r * 2.1);
    ctx.moveTo(st.x, st.y - st.r * 1.4); ctx.lineTo(st.x + st.r * 0.9, st.y - st.r * 2.2);
    ctx.stroke();
    ctx.fillStyle = '#b58554';
    ctx.beginPath(); ctx.ellipse(st.x, st.y - st.r * 1.5, st.r * 0.42, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.1; ctx.stroke();
  }
  ctx.lineCap = 'round';
  const fencePass = (col, lw) => {
    ctx.strokeStyle = col; ctx.lineWidth = lw;
    for (let i = 0; i < 5; i++) {
      const fx = 860 + i * 64, fy = 700 + Math.sin(i * 1.7) * 14;
      if (fx < cam.x - 30 || fx > cam.x + VIEW_W + 30) continue;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + 3, fy - 22); ctx.stroke();
      if (i < 4) { ctx.beginPath(); ctx.moveTo(fx + 2, fy - 16); ctx.lineTo(fx + 62, fy - 8 + Math.sin((i + 1) * 1.7) * 6); ctx.stroke(); }
    }
    ctx.beginPath(); ctx.moveTo(900, 742); ctx.lineTo(958, 758); ctx.stroke(); // one rail on the ground
  };
  fencePass('#3a2a18', 5.6);
  fencePass('#7a5230', 4);
  const sway = now / 600;
  for (const cl of clumps) {
    if (cl.x < cam.x - 30 || cl.x > cam.x + VIEW_W + 30 || cl.y < cam.y - 50 || cl.y > cam.y + VIEW_H + 20) continue;
    // Grass answers a body passing through it — a bend away, then back.
    let bend = 0;
    const pd = Math.hypot(cl.x - w.player.x, cl.y - w.player.y);
    if (pd < 46) bend = Math.sign(cl.x - w.player.x || 1) * (1 - pd / 46) * 7;
    const cd = Math.hypot(cl.x - w.creature.x, cl.y - w.creature.y);
    if (cd < 100) bend = Math.sign(cl.x - w.creature.x || 1) * (1 - cd / 100) * 5;
    drawClump(ctx, cl, sway, bend);
  }
  // Patchy ground tufts (approved effect): baked patch sprites in the
  // ground pass, so actors and resource nodes always render over them.
  for (const pf of patchFields) {
    if (pf.left > cam.x + VIEW_W + 10 || pf.left + pf.w < cam.x - 10 || pf.top > cam.y + VIEW_H + 10 || pf.top + pf.h < cam.y - 10) continue;
    const s = Math.sin(now / 1400 + pf.phase);
    ctx.drawImage(pf.imgs[s < -0.35 ? 0 : s > 0.35 ? 2 : 1], pf.left, pf.top);
  }
  ctx.fillStyle = '#d9d3e8';
  for (const f of flowers) {
    if (f.x < cam.x - 10 || f.x > cam.x + VIEW_W + 10 || f.y < cam.y - 10 || f.y > cam.y + VIEW_H + 10) continue;
    ctx.beginPath(); ctx.arc(f.x, f.y, 1.9, 0, Math.PI * 2); ctx.fill();
  }

  drawGlasshouse(ctx, REST_POINTS[3], now);
  for (const n of w.nodes) {
    if (n.x < cam.x - 50 || n.x > cam.x + VIEW_W + 50 || n.y < cam.y - 60 || n.y > cam.y + VIEW_H + 40) continue;
    drawNode(ctx, n, now);
  }
  // Baits.
  for (const b of w.baits) {
    ctx.fillStyle = '#c93a2a';
    ctx.beginPath(); ctx.arc(b.x, b.y, 5, 0, Math.PI * 2); ctx.arc(b.x + 7, b.y + 2, 4, 0, Math.PI * 2); ctx.fill();
  }

  // Entities, sorted by depth.
  const drawables = [
    { y: w.creature.y + 30, fn: () => drawCreature(ctx, w.creature, w.modules) },
    { y: w.player.y + 10, fn: () => drawPlayer(ctx, w, now) },
    ...w.stalkers.map(s => ({ y: s.y + 8, fn: () => drawStalker(ctx, s, w, now) })),
  ].sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();

  // Impact sparks.
  for (const pt of w.particles || []) {
    ctx.fillStyle = pt.col;
    ctx.globalAlpha = 1 - pt.t / pt.life;
    ctx.fillRect(pt.x - 1.6, pt.y - 1.6, 3.2, 3.2);
  }
  ctx.globalAlpha = 1;
  // While you steady her, the wound closes in the open: an amber ring over
  // her head, filling as the wound's remaining time drains away.
  if (w.creature.woundT > 0 && w.creature.woundMax > 0 && w.player.steadyT > 0) {
    const hp = headPos(w);
    const hx = hp.x, hy = hp.y - 26;
    const frac = 1 - w.creature.woundT / w.creature.woundMax;
    ctx.strokeStyle = 'rgba(30,26,20,0.55)'; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.arc(hx, hy, 11, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#f4c64e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(hx, hy, 11, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.stroke();
  }
  // Rain dripping off the canopy edge — the roof's benefit you can see.
  if (w.weather === 'rain' && w.modules.canopy) {
    const c = w.creature;
    ctx.strokeStyle = 'rgba(200,225,240,0.65)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const dx = c.x + (-58 + i * 19) * c.dir;
      const fall = ((now / 3.4 + i * 47) % 34);
      ctx.moveTo(dx, c.y - 48 + fall * 0.4);
      ctx.lineTo(dx, c.y - 44 + fall * 0.4);
    }
    ctx.stroke();
  }

  ctx.restore();

  // Weather + light pass (screen space).
  if (w.weather === 'rain') {
    ctx.strokeStyle = 'rgba(200,220,235,0.4)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (const d of rainDrops) {
      const y = (d.y + now / 1000 * d.s) % (VIEW_H + 30);
      ctx.moveTo(d.x, y); ctx.lineTo(d.x - 3, y + 13);
    }
    ctx.stroke();
  }
  const duskGlow = phase === 'dusk' ? 0.16 : phase === 'morning' ? 0.08 : 0;
  if (duskGlow > 0) { ctx.fillStyle = `rgba(244,150,60,${duskGlow})`; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }

  if (dark > 0.02 || w.flareT > 0) {
    const lctx = lightCanvas.getContext('2d');
    lctx.clearRect(0, 0, VIEW_W, VIEW_H);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = `rgba(18,22,52,${dark * 0.78})`;
    lctx.fillRect(0, 0, VIEW_W, VIEW_H);
    lctx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, strength) => {
      const gr = lctx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(0,0,0,${strength})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = gr;
      lctx.beginPath(); lctx.arc(x, y, r, 0, Math.PI * 2); lctx.fill();
    };
    if (w.creature.lampWorld) hole(w.creature.lampWorld.x - cam.x, w.creature.lampWorld.y - cam.y, 200, 0.95);
    hole(w.player.x - cam.x, w.player.y - cam.y, 100, 0.8); // the keeper's lantern
    const gh = REST_POINTS[3];
    hole(gh.x - cam.x, gh.y - cam.y, 130, 0.7);
    if (w.flareT > 0) hole(w.player.x - cam.x, w.player.y - cam.y, 300, Math.min(1, w.flareT / 2));
    ctx.drawImage(lightCanvas, 0, 0);
    // Warm tint at the lamp.
    if (w.creature.lampWorld && dark > 0.2) {
      const lx = w.creature.lampWorld.x - cam.x, ly = w.creature.lampWorld.y - cam.y;
      const gr = ctx.createRadialGradient(lx, ly, 0, lx, ly, 170);
      gr.addColorStop(0, 'rgba(255,176,84,0.26)'); gr.addColorStop(1, 'rgba(255,176,84,0)');
      ctx.fillStyle = gr; ctx.fillRect(lx - 170, ly - 170, 340, 340);
      // A wider, fainter warmth, so the ground between keeper and beast
      // stays in the lamp's family and not the night's.
      const gr2 = ctx.createRadialGradient(lx, ly, 0, lx, ly, 300);
      gr2.addColorStop(0, 'rgba(255,176,84,0.10)'); gr2.addColorStop(1, 'rgba(255,176,84,0)');
      ctx.fillStyle = gr2; ctx.fillRect(lx - 300, ly - 300, 600, 600);
    }
  }
  // Night motes (approved effect): spores drifting in the lamp's family —
  // brighter near the lamp, dust-faint far from it. Drawn after the light
  // pass but before the telegraph lines, so the warning stays on top.
  if (dark > 0.05 && w.creature.lampWorld) {
    const t = now / 1000;
    const lx = w.creature.lampWorld.x - cam.x, ly = w.creature.lampWorld.y - cam.y;
    for (const m of motes) {
      const wx = w.creature.x + m.ox + 42 * Math.sin(t * 0.10 * m.sp + m.ph) + 16 * Math.sin(t * 0.041 + m.ph * 2.7);
      const wy = w.creature.y + m.oy + 26 * Math.cos(t * 0.083 * m.sp + m.ph) + 9 * Math.sin(t * 0.06 + m.ph);
      const sx = wx - cam.x, sy = wy - cam.y;
      if (sx < -30 || sx > VIEW_W + 30 || sy < -30 || sy > VIEW_H + 30) continue;
      const near = Math.max(0, 1 - Math.hypot(sx - lx, sy - ly) / 330);
      const tw = 0.75 + 0.25 * Math.sin(t * 0.8 * m.sp + m.ph * 3.1);
      const a = (m.a / 255) * (0.28 + 0.95 * near) * tw * Math.min(1, dark * 2);
      const s = m.r * 13 * (1 + near * 0.4);
      ctx.globalAlpha = a * 0.55;
      ctx.drawImage(moteGlow, sx - s / 2, sy - s / 2, s, s);
      ctx.globalAlpha = Math.min(1, a * 1.6);
      ctx.fillStyle = 'rgb(255,226,168)';
      ctx.beginPath(); ctx.arc(sx, sy, m.r * (0.9 + 0.45 * near), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // Telegraph sight-lines, on top of the night: the one readable warning.
  for (const L of teleLines) {
    ctx.strokeStyle = `rgba(255,83,100,${0.42 + Math.sin(L.now / 45) * 0.15})`;
    ctx.lineWidth = 1.8; ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(L.x1 - cam.x, L.y1 - cam.y); ctx.lineTo(L.x2 - cam.x, L.y2 - cam.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,83,100,0.85)';
    ctx.beginPath(); ctx.arc(L.x2 - cam.x, L.y2 - cam.y, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  // Vignette — mood without muting colour.
  const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vg.addColorStop(0, 'rgba(8,10,14,0)'); vg.addColorStop(1, `rgba(8,10,14,${0.24 + dark * 0.2})`);
  ctx.fillStyle = vg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}
