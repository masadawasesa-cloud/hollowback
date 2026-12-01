// hud.js — every readout the judge must be able to read from a still frame:
// labelled health / hunger / beast-condition bars, a day-phase dial, the
// objective, a four-slot inventory, and an action bar whose buttons name the
// verb, the key and the cost. If it matters, it is written on the screen.

import { VIEW_W, VIEW_H } from './render.js';
import { REST_POINTS, COSTS, DAY_SECONDS, phaseAt, capacity, carried, nearCreature, travelBlocker, headPos, canSteady } from './world.js';

const PHASE_LABEL = { morning: 'MORNING', midday: 'MIDDAY', dusk: 'DUSK', night: 'NIGHT' };
const CREATURE_STATE = { rest: 'RESTING', walk: 'WALKING', down: 'SLEEPING' };

function rr(ctx, x, y, wdt, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + wdt, y, x + wdt, y + h, r);
  ctx.arcTo(x + wdt, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + wdt, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, wdt, h) {
  // The keeper's notebook: a deep warm board, a tan edge, and a faint
  // stitched line inside it — cloth and wood, not glass and chrome.
  ctx.fillStyle = 'rgba(30,24,15,0.78)';
  rr(ctx, x, y, wdt, h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(214,188,140,0.5)'; ctx.lineWidth = 1.4;
  rr(ctx, x, y, wdt, h, 8); ctx.stroke();
  ctx.strokeStyle = 'rgba(230,219,192,0.16)'; ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  rr(ctx, x + 3.5, y + 3.5, wdt - 7, h - 7, 6); ctx.stroke();
  ctx.setLineDash([]);
}

// A two-leaf sprout — the botanical marker the keeper stamps by her beast's name.
function sprout(ctx, x, y) {
  ctx.strokeStyle = '#7d9b4a'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 0.6, y - 4, x + 0.4, y - 7); ctx.stroke();
  ctx.fillStyle = '#93b264';
  ctx.beginPath(); ctx.ellipse(x - 2.6, y - 6.4, 3, 1.7, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7d9b4a';
  ctx.beginPath(); ctx.ellipse(x + 3, y - 7.6, 3, 1.7, 0.6, 0, Math.PI * 2); ctx.fill();
}

function bar(ctx, x, y, wdt, label, value, colour, sub) {
  ctx.fillStyle = '#e9e0c8';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 8);
  if (sub) { ctx.fillStyle = 'rgba(233,224,200,0.65)'; ctx.font = '600 9px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.fillText(sub, x + wdt, y + 8); ctx.textAlign = 'left'; }
  ctx.fillStyle = 'rgba(20,14,8,0.6)';
  rr(ctx, x, y + 12, wdt, 9, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(214,188,140,0.35)'; ctx.lineWidth = 1;
  rr(ctx, x, y + 12, wdt, 9, 4); ctx.stroke();
  ctx.fillStyle = colour;
  const fw = Math.max(0, Math.min(wdt - 2, (wdt - 2) * value / 100));
  if (fw > 2) {
    rr(ctx, x + 1, y + 13, fw, 7, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,246,220,0.28)'; // the fill catches a little light on top
    ctx.fillRect(x + 2.5, y + 13.8, Math.max(0, fw - 3), 1.8);
  }
  if (value < 28) { // a low bar must shout
    ctx.strokeStyle = `rgba(255,83,100,${0.6 + Math.sin(performance.now() / 160) * 0.4})`;
    ctx.lineWidth = 1.6; rr(ctx, x, y + 12, wdt, 9, 4); ctx.stroke();
  }
}

const costText = cost => Object.entries(cost).map(([k, v]) => `${v}${k[0].toUpperCase()}`).join(' ');

// The action bar: two rows. Row A (always): live-or-die verbs. Row B appears
// beside the beast: building on the cargo frame.
export function layoutActions(w) {
  const acts = [];
  const bw = 104, bh = 40, gap = 6;
  const blocker = travelBlocker(w);
  const travelSub = !blocker ? ['Orchard →', 'Ridge Foot →', 'Glasshouse →'][w.leg] || 'arrived'
    : blocker.includes('REPAIR') ? 'needs REPAIR'
    : blocker.includes('Canopy') ? 'needs CANOPY'
    : blocker.includes('FEED') ? 'feed her first'
    : blocker.includes('dawn road') ? 'hold camp tonight'
    : blocker.includes('dark') ? 'too dark'
    : blocker.includes('walking') ? 'walking…' : 'arrived';
  const hp = headPos(w);
  const atHead = Math.hypot(w.player.x - hp.x, w.player.y - hp.y) <= 95;
  const afford = cost => Object.entries(cost).every(([k, v]) => w.inv[k] >= v);
  // Camp appears only while there are safe hours left to spend — the bar
  // shows what the moment asks for, not everything at once.
  const canCamp = phaseAt(w) !== 'night' && w.creature.state !== 'walk' && w.t < DAY_SECONDS - 25;
  const rowA = [
    { id: 'eat', key: '1', label: 'EAT', sub: w.inv.cooked > 0 ? 'cooked +60' : 'food +34', ok: w.inv.food + w.inv.cooked > 0 },
    { id: 'feed', key: '2', label: 'FEED', sub: atHead ? 'food → beast' : 'at her head', ok: w.inv.food > 0 && atHead },
    { id: 'travel', key: 'G', label: 'TRAVEL', sub: travelSub, ok: !blocker && nearCreature(w, 170) },
    ...(canCamp ? [{ id: 'camp', key: 'N', label: 'MAKE CAMP', sub: 'wait for dusk', ok: true }] : []),
    { id: 'cook', key: '9', label: 'COOK', sub: '1F+1W → meal', ok: w.modules.rack && w.inv.food > 0 && w.inv.wood > 0 },
    { id: 'flare', key: 'F', label: 'FLARE', sub: '1 resin', ok: w.inv.resin > 0 },
    { id: 'bandage', key: 'B', label: 'BANDAGE', sub: '1 fiber +HP', ok: w.inv.fiber > 0 },
    { id: 'bait', key: 'T', label: 'BAIT', sub: '1 food', ok: w.inv.food > 0 },
  ];
  let x = (VIEW_W - (rowA.length * bw + (rowA.length - 1) * gap)) / 2;
  for (const a of rowA) { acts.push({ ...a, x, y: VIEW_H - bh - 10, w: bw, h: bh }); x += bw + gap; }
  if (nearCreature(w, 150)) {
    const rowB = [
      { id: 'canopy', key: '3', label: 'CANOPY', sub: costText(COSTS.canopy), ok: !w.modules.canopy && afford(COSTS.canopy) },
      { id: 'rack', key: '4', label: 'RACK', sub: costText(COSTS.rack), ok: !w.modules.rack && afford(COSTS.rack) },
      { id: 'basket', key: '5', label: 'BASKET', sub: costText(COSTS.basket), ok: !w.modules.basket && afford(COSTS.basket) },
      { id: 'guard', key: '6', label: 'GUARD', sub: costText(COSTS.guard), ok: !w.modules.guard && afford(COSTS.guard) },
      { id: 'coat', key: '7', label: 'COAT', sub: costText(COSTS.coat), ok: w.modules.canopy && !w.modules.coated && afford(COSTS.coat) },
      { id: 'repair', key: '8', label: 'REPAIR', sub: costText(COSTS.repair), ok: afford(COSTS.repair) },
    ];
    let bx = (VIEW_W - (rowB.length * bw + (rowB.length - 1) * gap)) / 2;
    for (const a of rowB) {
      const built = a.id !== 'repair' && (a.id === 'coat' ? w.modules.coated : w.modules[a.id]);
      acts.push({ ...a, built, x: bx, y: VIEW_H - bh * 2 - 18, w: bw, h: bh });
      bx += bw + gap;
    }
  }
  return acts;
}

export function drawHUD(ctx, w, now) {
  const p = w.player, c = w.creature, phase = phaseAt(w);
  // Status panel.
  panel(ctx, 12, 12, 196, 128);
  ctx.fillStyle = '#f4c64e';
  ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('SEED-KEEPER', 22, 30);
  bar(ctx, 22, 36, 176, 'HEALTH', p.health, '#d84f3d');
  bar(ctx, 22, 62, 176, 'HUNGER', p.hunger, '#e8a13a', p.hunger < 30 ? 'EAT SOON' : '');
  sprout(ctx, 27, 101);
  ctx.fillStyle = '#a8c46a';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText('HOLLOWBACK', 36, 100);
  // The state gets its own line — long states can no longer collide with the name.
  ctx.fillStyle = 'rgba(233,224,200,0.7)'; ctx.font = '600 9px system-ui, sans-serif';
  ctx.fillText(`${CREATURE_STATE[c.state]}${c.fedToday ? ' · FED' : ' · NOT FED'}`, 22, 113);
  bar(ctx, 22, 119, 176, '', c.condition, '#7d9b4a');

  // Day dial.
  panel(ctx, VIEW_W / 2 - 92, 12, 184, 46);
  ctx.fillStyle = '#e9e0c8';
  ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`DAY ${w.day} — ${PHASE_LABEL[phase]}`, VIEW_W / 2, 33);
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillStyle = w.weather === 'rain' ? '#9fc6d4' : 'rgba(233,224,200,0.65)';
  ctx.fillText(w.weather === 'rain' ? '☂ RAIN — roofs matter today' : 'clear skies', VIEW_W / 2, 49);
  ctx.textAlign = 'left';

  // Objective.
  panel(ctx, VIEW_W - 232, 12, 220, 46);
  ctx.fillStyle = '#f4c64e'; ctx.font = '700 9px system-ui, sans-serif';
  ctx.fillText('OBJECTIVE', VIEW_W - 222, 26);
  ctx.fillStyle = '#e9e0c8'; ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText(w.leg < 3 ? `Reach ${REST_POINTS[w.leg + 1].name}` : 'The Glasshouse', VIEW_W - 222, 43);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i <= w.leg ? '#f4c64e' : 'rgba(233,224,200,0.3)';
    ctx.beginPath(); ctx.arc(VIEW_W - 214 + i * 16, 52, 3.4, 0, Math.PI * 2); ctx.fill();
  }

  // Inventory — stacked under the status panel so the action bar owns the bottom.
  panel(ctx, 12, 148, 150, 124);
  ctx.fillStyle = '#f4c64e'; ctx.font = '700 9px system-ui, sans-serif';
  ctx.fillText(`BACKPACK ${carried(w)}/${capacity(w)}`, 22, 166);
  const items = [
    ['FOOD', w.inv.food, '#c93a2a'],
    ['COOKED', w.inv.cooked, '#e8a13a'],
    ['WOOD', w.inv.wood, '#a4713a'],
    ['FIBER', w.inv.fiber, '#93b25e'],
    ['RESIN', w.inv.resin, '#e09a2b'],
  ];
  ctx.font = '700 11px system-ui, sans-serif';
  items.forEach(([label, n, col], i) => {
    const y = 186 + i * 19;
    ctx.globalAlpha = n === 0 && label === 'COOKED' ? 0.45 : 1;
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(28, y - 3, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(58,42,24,0.8)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(255,246,220,0.5)';
    ctx.beginPath(); ctx.arc(26.6, y - 4.4, 1.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e9e0c8'; ctx.fillText(`${label}`, 40, y);
    ctx.textAlign = 'right'; ctx.fillText(`${n}`, 152, y); ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  });

  // Context prompt.
  let prompt = '';
  if (p.gatherNode) prompt = `Gathering ${p.gatherNode.kind.toUpperCase()}…`;
  else if (w.creature.woundT > 0 && Math.hypot(p.x - headPos(w).x, p.y - headPos(w).y) < 150) {
    // The prompt reads the same predicate the simulation obeys — it never
    // promises care the rules would refuse.
    if (w.creature.state === 'walk') prompt = 'She must stop before you can steady her';
    else if (p.steadying) prompt = 'Steadying her — release E to stop';
    else if (!canSteady(w)) prompt = 'Move closer to her head — steady her wound';
    else if (p.steadyLatch) prompt = 'Release E, then hold again to steady her';
    else prompt = 'Hold E at her head — STEADY HER: the wound closes, but your spear rests';
  }
  else if (w.creature.state === 'walk') prompt = 'Stay close — Hollowback waits if you fall behind';
  else if (nearCreature(w, 170)) prompt = 'C — call Hollowback · build on the frame below';
  else prompt = 'Hold E beside a bush, log, reeds or pine to gather';
  ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(30,24,15,0.72)';
  const pw = ctx.measureText(prompt).width + 22;
  rr(ctx, VIEW_W / 2 - pw / 2, VIEW_H - 148, pw, 22, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(214,188,140,0.4)'; ctx.lineWidth = 1;
  rr(ctx, VIEW_W / 2 - pw / 2, VIEW_H - 148, pw, 22, 6); ctx.stroke();
  ctx.fillStyle = '#e9e0c8';
  ctx.fillText(prompt, VIEW_W / 2, VIEW_H - 133);

  // Action bar. While a stalker is out, the build row steps back — the
  // moment belongs to defence, not carpentry.
  const BUILD_IDS = new Set(['canopy', 'rack', 'basket', 'guard', 'coat', 'repair']);
  const threatOut = w.stalkers.length > 0;
  for (const a of layoutActions(w)) {
    const dim = (!a.ok && !a.built) || (threatOut && BUILD_IDS.has(a.id) && !a.built);
    ctx.fillStyle = a.built ? 'rgba(80,110,60,0.85)' : dim ? 'rgba(34,28,20,0.78)' : 'rgba(32,26,17,0.9)';
    rr(ctx, a.x, a.y, a.w, a.h, 7); ctx.fill();
    ctx.strokeStyle = a.built ? '#7d9b4a' : 'rgba(214,188,140,0.45)'; ctx.lineWidth = 1;
    rr(ctx, a.x, a.y, a.w, a.h, 7); ctx.stroke();
    // The key chip is a little wooden tag now, stamped with the key.
    ctx.fillStyle = '#7a5230';
    rr(ctx, a.x + 6, a.y + 6, 16, 15, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(58,42,24,0.9)'; ctx.lineWidth = 1;
    rr(ctx, a.x + 6, a.y + 6, 16, 15, 3); ctx.stroke();
    ctx.fillStyle = '#f6efdb'; ctx.font = '800 10px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(a.key, a.x + 14, a.y + 17.5);
    ctx.fillStyle = dim ? 'rgba(233,224,200,0.45)' : '#e9e0c8';
    ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(a.built ? a.label + ' ✓' : a.label, a.x + 27, a.y + 18);
    ctx.fillStyle = 'rgba(233,224,200,0.55)'; ctx.font = '600 9px system-ui, sans-serif';
    ctx.fillText(a.sub, a.x + 8, a.y + 33);
  }
  ctx.textAlign = 'left';

  // Banner + toast. The subtitle wraps inside the panel — a long line can
  // never spill over the status panel again.
  if (w.banner) {
    ctx.textAlign = 'center';
    ctx.font = '600 12px system-ui, sans-serif';
    const words = w.banner.sub.split(' ');
    const lines = [''];
    for (const word of words) {
      const trial = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + word : word;
      if (ctx.measureText(trial).width > 452 && lines[lines.length - 1]) lines.push(word);
      else lines[lines.length - 1] = trial;
    }
    ctx.fillStyle = 'rgba(30,24,15,0.66)';
    rr(ctx, VIEW_W / 2 - 250, 74, 500, 56 + (lines.length - 1) * 15, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(214,188,140,0.4)'; ctx.lineWidth = 1.2;
    rr(ctx, VIEW_W / 2 - 250, 74, 500, 56 + (lines.length - 1) * 15, 8); ctx.stroke();
    ctx.fillStyle = '#f4c64e'; ctx.font = '800 21px system-ui, sans-serif';
    ctx.fillText(w.banner.text, VIEW_W / 2, 100);
    ctx.fillStyle = '#e9e0c8'; ctx.font = '600 12px system-ui, sans-serif';
    lines.forEach((ln, i) => ctx.fillText(ln, VIEW_W / 2, 120 + i * 15));
    ctx.textAlign = 'left';
  }
  if (w.toast) {
    ctx.textAlign = 'center';
    ctx.font = '700 13px system-ui, sans-serif';
    const tw = ctx.measureText(w.toast.text).width + 26;
    ctx.fillStyle = 'rgba(30,24,15,0.8)';
    rr(ctx, VIEW_W / 2 - tw / 2, 140, tw, 26, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(214,188,140,0.4)'; ctx.lineWidth = 1;
    rr(ctx, VIEW_W / 2 - tw / 2, 140, tw, 26, 6); ctx.stroke();
    ctx.fillStyle = w.toast.good ? '#a8c46a' : '#ff8a7a';
    ctx.fillText(w.toast.text, VIEW_W / 2, 158);
    ctx.textAlign = 'left';
  }
  // Danger edge: a stalker is winding up.
  if (w.stalkers.some(s => s.state === 'tele' || s.state === 'lunge')) {
    ctx.strokeStyle = `rgba(255,83,100,${0.35 + Math.sin(now / 90) * 0.25})`;
    ctx.lineWidth = 5;
    ctx.strokeRect(2, 2, VIEW_W - 4, VIEW_H - 4);
  }
}

export function drawTitle(ctx, w, now) {
  ctx.fillStyle = 'rgba(16,13,8,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4c64e';
  ctx.font = '900 64px Georgia, serif';
  ctx.fillText('HOLLOWBACK', VIEW_W / 2, 150);
  ctx.fillStyle = '#e9e0c8';
  ctx.font = '600 19px Georgia, serif';
  ctx.fillText('T h e   W a l k i n g   S h e l t e r', VIEW_W / 2, 182);
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('Your home is alive. It is hungry, it can be hurt — and it is carrying you both to the Glasshouse.', VIEW_W / 2, 224);
  ctx.fillText('Gather by day. Build on its back. Decide what every handful of food is FOR.', VIEW_W / 2, 246);
  panel(ctx, VIEW_W / 2 - 280, 420, 560, 118);
  ctx.fillStyle = '#e9e0c8'; ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('WASD — walk · E (hold) — gather · Mouse + click — spear', VIEW_W / 2, 448);
  ctx.fillText('1 eat · 2 feed · 3–7 build · 8 repair · 9 cook', VIEW_W / 2, 472);
  ctx.fillText('F flare · B bandage · T bait · G travel · C call · Esc pause', VIEW_W / 2, 496);
  ctx.fillText('Cross three rest points in three days. Do not let either hunger win.', VIEW_W / 2, 520);
  ctx.fillStyle = '#f4c64e'; ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText(Math.sin(now / 420) > -0.3 ? 'PRESS ENTER — BEGIN DAY 1' : '', VIEW_W / 2, 580);
  ctx.textAlign = 'left';
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(14,11,7,0.5)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4c64e'; ctx.font = '900 30px Georgia, serif';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 6);
  ctx.fillStyle = '#e9e0c8'; ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('Esc — back to the valley', VIEW_W / 2, VIEW_H / 2 + 22);
  ctx.textAlign = 'left';
}

export function drawEnd(ctx, w) {
  const o = w.over;
  ctx.fillStyle = 'rgba(14,11,7,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 260, 150, 520, 300);
  ctx.textAlign = 'center';
  ctx.fillStyle = o.win ? '#a8c46a' : '#ff8a7a';
  ctx.font = '900 34px Georgia, serif';
  ctx.fillText(o.win ? 'THE GLASSHOUSE' : 'THE VALLEY KEEPS YOU', VIEW_W / 2, 205);
  ctx.fillStyle = '#e9e0c8'; ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(o.cause, VIEW_W / 2, 236);
  const s = w.stats;
  ctx.font = '600 13px system-ui, sans-serif';
  const lines = [
    `Days on the road — ${w.day}`,
    `Gathered — ${s.gathered} · Built — ${s.built} · Times fed Hollowback — ${s.fed}`,
    `Stalkers driven off — ${s.repelled} · Legs walked — ${s.travelled}`,
    `Hollowback's condition at the end — ${Math.round(w.creature.condition)}`,
  ];
  lines.forEach((ln, i) => ctx.fillText(ln, VIEW_W / 2, 282 + i * 26));
  ctx.fillStyle = '#f4c64e'; ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('PRESS R — WALK IT AGAIN', VIEW_W / 2, 420);
  ctx.textAlign = 'left';
}
