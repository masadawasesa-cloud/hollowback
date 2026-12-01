// render.js — draws the valley: layered ground, a trampled path between rest
// points, reed clumps built blade by blade, the glasshouse at the ridge, and a
// night that falls as indigo with warm pools of lamplight — never a black void.
// Everything is culled to the camera; decorations are seeded once so the valley
// is identical in every screenshot.

import { WORLD_W, WORLD_H, REST_POINTS, phaseAt, darknessAt, lcg } from './world.js';
import { drawCreature } from './creature.js';

export const VIEW_W = 960;
export const VIEW_H = 640;

// Seeded decoration field.
const rnd = lcg(1234);
const blotches = [];
for (let i = 0; i < 420; i++) blotches.push({ x: rnd() * WORLD_W, y: rnd() * WORLD_H, r: 22 + rnd() * 70, tone: rnd() });
const clumps = [];
for (let i = 0; i < 340; i++) {
  // Reeds crowd the water (south) and the wet hollows; grass thins on the path.
  const nearWater = rnd() < 0.55;
  clumps.push({ x: rnd() * WORLD_W, y: nearWater ? 1080 + rnd() * 380 : rnd() * WORLD_H, seed: rnd() * 100, tall: nearWater });
}
const rocks = [];
for (let i = 0; i < 90; i++) rocks.push({ x: rnd() * WORLD_W, y: rnd() * WORLD_H, r: 4 + rnd() * 10, seed: rnd() * 9 });
const flowers = [];
for (let i = 0; i < 130; i++) flowers.push({ x: rnd() * WORLD_W, y: rnd() * WORLD_H, c: rnd() });
const specks = []; // fine ground strokes — the third texture layer, so the grass is not wallpaper
for (let i = 0; i < 900; i++) specks.push({ x: rnd() * WORLD_W, y: rnd() * WORLD_H, a: rnd() * Math.PI, l: 4 + rnd() * 6, tone: rnd() });

const lightCanvas = document.createElement('canvas');
lightCanvas.width = VIEW_W; lightCanvas.height = VIEW_H;

let playerWalk = 0, lastPX = 0, lastPY = 0;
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

function drawClump(ctx, cl, sway) {
  const base = cl.tall ? 30 : 20;
  for (let i = 0; i < 7; i++) {
    const off = (i - 3) * 3.4;
    const h = base + ((cl.seed * (i + 3)) % 13);
    const lean = Math.sin(sway + cl.seed + i) * 2.4 + (i - 3) * 0.8;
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
  ctx.translate(n.x, n.y);
  ctx.fillStyle = 'rgba(10,14,10,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 6, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  if (n.kind === 'food') {
    ctx.fillStyle = '#41602e';
    for (const [bx, by, r] of [[-11, -4, 13], [10, -5, 14], [0, -12, 15]]) { ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#54763c';
    ctx.beginPath(); ctx.arc(-4, -14, 11, 0, Math.PI * 2); ctx.fill();
    if (!dim) {
      ctx.fillStyle = '#c93a2a';
      const spots = [[-13, -10], [-2, -18], [9, -12], [3, -6], [-8, -3], [14, -4]];
      for (let i = 0; i < Math.min(spots.length, n.amount * 2); i++) { ctx.beginPath(); ctx.arc(spots[i][0], spots[i][1], 3.1, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#e86a55';
      ctx.beginPath(); ctx.arc(-3, -19, 1.2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (n.kind === 'wood') {
    ctx.strokeStyle = '#8a6b42'; ctx.lineCap = 'round';
    ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-18, 2); ctx.lineTo(14, -4); ctx.stroke();
    ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-12, 8); ctx.lineTo(18, 3); ctx.stroke();
    ctx.strokeStyle = '#a98f56'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(8, -10); ctx.lineTo(16, -16); ctx.stroke();
  } else if (n.kind === 'fiber') {
    for (let i = 0; i < 9; i++) {
      const off = (i - 4) * 3.6;
      blade(ctx, off, 6, 34 + ((n.seed * (i + 2)) % 12), Math.sin(now / 700 + n.seed + i) * 2, i % 2 ? '#7d9b4a' : '#93b25e');
    }
    ctx.fillStyle = '#c9b458';
    ctx.beginPath(); ctx.ellipse(0, -36, 3, 7, 0.2, 0, Math.PI * 2); ctx.fill();
  } else { // resin pine
    ctx.fillStyle = '#5d4630'; ctx.fillRect(-3, -6, 6, 12);
    ctx.fillStyle = '#33502e';
    for (let i = 0; i < 3; i++) {
      const wdt = 30 - i * 7, yy = -8 - i * 13;
      ctx.beginPath(); ctx.moveTo(-wdt / 2, yy); ctx.lineTo(0, yy - 17); ctx.lineTo(wdt / 2, yy); ctx.closePath(); ctx.fill();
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
  if (moved) playerWalk += 0.28;
  lastPX = p.x; lastPY = p.y;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = 'rgba(10,14,10,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 14, 13, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  const hurt = p.hurtT > 0.6;
  // Legs.
  ctx.strokeStyle = '#3d4450'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  const lp = moved ? Math.sin(playerWalk) * 6 : 0;
  ctx.beginPath(); ctx.moveTo(-3, 2); ctx.lineTo(-3 + lp, 13); ctx.moveTo(3, 2); ctx.lineTo(3 - lp, 13); ctx.stroke();
  // Body: brick-red seed-keeper jacket.
  ctx.fillStyle = hurt ? '#e8e2d4' : '#b4502f';
  ctx.beginPath();
  ctx.moveTo(-8, 3); ctx.lineTo(-7, -12); ctx.quadraticCurveTo(0, -16, 7, -12); ctx.lineTo(8, 3); ctx.closePath(); ctx.fill();
  // Seed box on the back — the whole point of the journey.
  ctx.fillStyle = '#7d9b4a'; ctx.fillRect(-5, -10, 10, 8);
  ctx.fillStyle = '#a8c46a'; ctx.fillRect(-5, -10, 10, 2.6);
  // Head + cap.
  ctx.fillStyle = '#d9a877';
  ctx.beginPath(); ctx.arc(0, -19, 6.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a5a34';
  ctx.beginPath(); ctx.arc(0, -21, 6.6, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(-6.6, -21.5, 13.2, 2.4);
  // Spear arm toward the aim.
  const a = p.aimA;
  ctx.strokeStyle = '#d9a877'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(3, -8); ctx.lineTo(3 + Math.cos(a) * 9, -8 + Math.sin(a) * 9); ctx.stroke();
  const jab = p.jabT > 0.28 ? 13 : 0;
  ctx.strokeStyle = '#a98f56'; ctx.lineWidth = 3;
  const sx = 3 + Math.cos(a) * (10 + jab), sy = -8 + Math.sin(a) * (10 + jab);
  ctx.beginPath(); ctx.moveTo(3, -8); ctx.lineTo(sx + Math.cos(a) * 15, sy + Math.sin(a) * 15); ctx.stroke();
  ctx.fillStyle = '#cfd6da';
  ctx.beginPath();
  const tx = sx + Math.cos(a) * 19, ty = sy + Math.sin(a) * 19;
  ctx.moveTo(tx, ty); ctx.lineTo(tx - Math.cos(a - 0.4) * 7, ty - Math.sin(a - 0.4) * 7); ctx.lineTo(tx - Math.cos(a + 0.4) * 7, ty - Math.sin(a + 0.4) * 7);
  ctx.closePath(); ctx.fill();
  // Gathering: a ring that fills — the verb must read at a glance.
  if (p.gatherNode) {
    ctx.strokeStyle = '#f4c64e'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(0, -30, 8, -Math.PI / 2, -Math.PI / 2 + p.gatherT * Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawStalker(ctx, s, now) {
  ctx.save();
  ctx.translate(s.x, s.y);
  if (s.state === 'tele') ctx.translate((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2);
  ctx.scale(s.face || 1, 1);
  ctx.fillStyle = 'rgba(10,10,14,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 10, 30, 6, 0, 0, Math.PI * 2); ctx.fill();
  const crouch = s.state === 'tele' ? 3 : 0;
  ctx.fillStyle = '#2f3542';
  ctx.beginPath(); ctx.ellipse(0, 0 + crouch, 30, 10.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(24, -3 + crouch, 12, 7.6, 0, 0, Math.PI * 2); ctx.fill(); // head
  ctx.strokeStyle = '#2f3542'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-28, 0); ctx.quadraticCurveTo(-44, -4, -50, 3 + Math.sin(now / 300) * 2); ctx.stroke(); // tail
  ctx.lineWidth = 4.4;
  for (const lx of [-16, 12]) { ctx.beginPath(); ctx.moveTo(lx, 7); ctx.lineTo(lx + 3, 14); ctx.stroke(); }
  // The tell: coral eyes. In stalk they are all you see of it.
  const eyeGlow = s.state === 'stalk' ? 0.75 : 1;
  ctx.fillStyle = `rgba(255,83,100,${eyeGlow})`;
  ctx.beginPath(); ctx.arc(28, -5 + crouch, 2.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(21, -5 + crouch, 2, 0, Math.PI * 2); ctx.fill();
  if (s.state === 'tele') { // bared teeth in the last second
    ctx.fillStyle = '#e8e2d4';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(31 + i * 3, 0); ctx.lineTo(32.4 + i * 3, 3.6); ctx.lineTo(33.6 + i * 3, 0); ctx.fill(); }
  }
  ctx.restore();
  // Rustling grass at the telegraph — sound you can see.
  if (s.state === 'tele' || s.state === 'stalk') {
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
  ctx.fillStyle = '#6d675c'; ctx.fillRect(-78, 8, 156, 16);
  ctx.fillStyle = 'rgba(174,214,224,0.5)';
  ctx.beginPath();
  ctx.moveTo(-78, 8); ctx.lineTo(-78, -44); ctx.lineTo(0, -72); ctx.lineTo(78, -44); ctx.lineTo(78, 8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3c4148'; ctx.lineWidth = 3.4;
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
  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // Ground: layered tones — base, blotches, worn earth at camps, the path.
  const g = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  g.addColorStop(0, '#67784a'); g.addColorStop(0.6, '#5c7042'); g.addColorStop(1, '#50663e');
  ctx.fillStyle = g; ctx.fillRect(cam.x - 10, cam.y - 10, VIEW_W + 20, VIEW_H + 20);
  for (const b of blotches) {
    if (b.x < cam.x - 90 || b.x > cam.x + VIEW_W + 90 || b.y < cam.y - 90 || b.y > cam.y + VIEW_H + 90) continue;
    ctx.fillStyle = b.tone > 0.5 ? 'rgba(122,140,84,0.35)' : 'rgba(74,94,52,0.35)';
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
    ctx.fillStyle = '#7d7668';
    ctx.beginPath(); ctx.ellipse(rp.x - 66, rp.y - 6, 9, 15, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i <= w.leg ? '#f4c64e' : '#9aa08e';
    ctx.beginPath(); ctx.moveTo(rp.x - 66, rp.y - 20); ctx.lineTo(rp.x - 52, rp.y - 15); ctx.lineTo(rp.x - 66, rp.y - 10); ctx.fill();
  }
  for (const r of rocks) {
    if (r.x < cam.x - 20 || r.x > cam.x + VIEW_W + 20 || r.y < cam.y - 20 || r.y > cam.y + VIEW_H + 20) continue;
    ctx.fillStyle = '#7d7668';
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.66, r.seed, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath(); ctx.ellipse(r.x - r.r * 0.3, r.y - r.r * 0.25, r.r * 0.45, r.r * 0.25, r.seed, 0, Math.PI * 2); ctx.fill();
  }
  const sway = now / 600;
  for (const cl of clumps) {
    if (cl.x < cam.x - 30 || cl.x > cam.x + VIEW_W + 30 || cl.y < cam.y - 50 || cl.y > cam.y + VIEW_H + 20) continue;
    drawClump(ctx, cl, sway);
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
    ...w.stalkers.map(s => ({ y: s.y + 8, fn: () => drawStalker(ctx, s, now) })),
  ].sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();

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
      const gr = ctx.createRadialGradient(lx, ly, 0, lx, ly, 120);
      gr.addColorStop(0, 'rgba(247,183,51,0.20)'); gr.addColorStop(1, 'rgba(247,183,51,0)');
      ctx.fillStyle = gr; ctx.fillRect(lx - 120, ly - 120, 240, 240);
    }
  }
  // Vignette — mood without muting colour.
  const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vg.addColorStop(0, 'rgba(8,10,14,0)'); vg.addColorStop(1, `rgba(8,10,14,${0.24 + dark * 0.2})`);
  ctx.fillStyle = vg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}
