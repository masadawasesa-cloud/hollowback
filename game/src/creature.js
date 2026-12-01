// creature.js — the Hollowback: a six-legged beast whose animation IS the game.
// Procedural gait (alternating tripod), a body that breathes and bobs, cargo that
// sways a beat behind the body, and a head with behaviours — it turns when called,
// lowers to eat from your hand, pricks its ears at danger, and lies down to sleep.
// No sprites: every frame is drawn from the same skeleton the simulation moves.

export function createCreature(x, y) {
  return {
    x, y, dir: 1, speed: 0, walking: false,
    gait: 0,                 // gait phase, advances with distance travelled
    condition: 100,          // the HOLLOWBACK bar: hunger, wounds and weather all land here
    state: 'rest',           // rest | walk | down (lying at a rest point)
    headMode: 'idle',        // idle | look | eat | alert | sleep
    headT: 0,                // time left in the current head behaviour
    lookX: 1,                // which way the head is turned (-1..1)
    blink: 2 + Math.random() * 3,
    fedToday: false,
    sway: 0,                 // cargo sway, lags the gait
    steamT: 0,
    plants: null,            // planted feet, world space — the ground truth of the gait
    downSmooth: 0,           // eased body-lower for lying down (never a pose swap)
    headDropSmooth: 4,       // eased head height by behaviour
    px: x, py: y,            // last position, for velocity
    dipT: 0, settleT: 0,     // body dip as a tripod plants; the settle after stopping
    lean: 0, walkT: 0,       // forward lean that arrives a beat after the first step
    bobNow: 0, cargoLag: 0, wasWalking: false,
  };
}

const LEG_HIP_X = [-42, -2, 38];
function legHome(c, side, idx) {
  if (c.state === 'down') { // folded under the body for sleep
    return { x: c.x + (LEG_HIP_X[idx] * 0.78 + (idx - 1) * 7) * c.dir, y: c.y + 40 };
  }
  return {
    x: c.x + (LEG_HIP_X[idx] + (idx - 1) * 5) * c.dir + (side < 0 ? -5 * c.dir : 4 * c.dir),
    y: c.y + 47 + (side < 0 ? -7 : 5), // far feet ride higher, near feet lower — the two rows never merge
  };
}
function initPlants(c) {
  c.plants = {};
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const h = legHome(c, side, i);
    c.plants[side + ',' + i] = { x: h.x, y: h.y, sx: h.x, sy: h.y, tx: h.x, ty: h.y, t: 1 };
  }
}

export function updateCreature(c, dt, player, fx) {
  // Gait phase follows distance, so feet never slide.
  if (c.walking) c.gait += dt * (c.speed / 26);
  c.sway += ((c.walking ? Math.sin(c.gait * 2) * 0.045 : 0) - c.sway) * Math.min(1, dt * 5);

  // Weight, felt in small arrivals: the body dips as a tripod plants, settles
  // a breath after stopping, leans into the first steps, and the cargo rides
  // a half-beat behind the body that carries it.
  if (c.dipT > 0) c.dipT -= dt;
  if (c.settleT > 0) c.settleT -= dt;
  if (c.wasWalking && !c.walking) c.settleT = 0.35;
  c.wasWalking = c.walking;
  c.walkT = c.walking ? c.walkT + dt : 0;
  const leanTarget = c.walking ? Math.min(1, Math.max(0, (c.walkT - 0.15) / 0.45)) * 0.05 : 0;
  c.lean += (leanTarget - c.lean) * Math.min(1, dt * 4);
  c.bobNow = c.walking ? Math.abs(Math.sin(c.gait)) * -3 : 0;
  c.cargoLag += (c.bobNow - (c.cargoLag || 0)) * Math.min(1, dt * 6);

  // Eased pose changes: the body sinks into rest and rises out of it, the head
  // lowers into eating — weight is sold by things arriving a beat apart.
  c.downSmooth += ((c.state === 'down' ? 13 : 0) - c.downSmooth) * Math.min(1, dt * 3.2);
  // Condition shows in the head before it shows in any bar: upright and easy
  // when she is well, sagging as she wears down.
  const sag = c.condition < 35 ? 9 : c.condition < 60 ? 4 : 0;
  const headTarget = c.headMode === 'eat' ? 22 : c.headMode === 'sleep' ? 26 : c.headMode === 'alert' ? -4 : c.headMode === 'calm' ? 15 : 4 + sag;
  c.headDropSmooth += (headTarget - c.headDropSmooth) * Math.min(1, dt * 5);

  // Foot planting: a planted foot stays where it landed while the body travels
  // over it; a leg steps only when its tripod partner group is grounded and
  // its plant has fallen too far behind its home.
  if (!c.plants) initPlants(c);
  const vx = dt > 0 ? (c.x - c.px) / dt : 0;
  const vy = dt > 0 ? (c.y - c.py) / dt : 0;
  c.px = c.x; c.py = c.y;
  const groupOf = (side, idx) => (idx + (side > 0 ? 0 : 1)) % 2;
  const groupGrounded = g => {
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++)
      if (groupOf(side, i) === g && c.plants[side + ',' + i].t < 1) return false;
    return true;
  };
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const key = side + ',' + i;
    const pl = c.plants[key];
    if (pl.t < 1) { // mid-step: arc to the target; tired legs step slower
      const stepDur = 0.17 + (c.condition < 50 ? (50 - c.condition) / 50 * 0.09 : 0);
      pl.t = Math.min(1, pl.t + dt / stepDur);
      const e = pl.t;
      pl.x = pl.sx + (pl.tx - pl.sx) * e;
      pl.y = pl.sy + (pl.ty - pl.sy) * e;
      pl.lift = Math.sin(e * Math.PI) * 11;
      if (pl.t >= 1) { // the foot lands: the body dips over it, the ground answers
        c.dipT = 0.16;
        if (fx && c.walking) {
          const wet = pl.y > 1245;
          for (let k = 0; k < 2; k++) fx.push({ x: pl.x, y: pl.y, vx: (Math.random() - 0.5) * 36, vy: -14 - Math.random() * 22, t: 0, life: 0.38, col: wet ? '#cfe4ea' : '#cbb98a' });
        }
      }
      continue;
    }
    pl.lift = 0;
    const home = legHome(c, side, i);
    const tooFar = Math.hypot(pl.x - home.x, pl.y - home.y) > (c.walking ? 30 : 12);
    if (tooFar && groupGrounded(1 - groupOf(side, i))) {
      pl.sx = pl.x; pl.sy = pl.y;
      pl.tx = home.x + vx * 0.34; pl.ty = home.y + vy * 0.34;
      pl.t = 0;
    } else if (!c.walking) {
      // At rest the feet settle home gently — no skating, just small shifts.
      pl.x += (home.x - pl.x) * Math.min(1, dt * 4);
      pl.y += (home.y - pl.y) * Math.min(1, dt * 4);
    }
  }

  // Head behaviour timers.
  if (c.headT > 0) {
    c.headT -= dt;
    if (c.headT <= 0) c.headMode = c.state === 'down' ? 'sleep' : 'idle';
  }
  if (c.headMode === 'look' && player) {
    c.lookX += (((player.x >= c.x) ? 1 : -1) - c.lookX) * Math.min(1, dt * 6);
  } else if (c.headMode === 'idle') {
    c.lookX += (c.dir - c.lookX) * Math.min(1, dt * 2);
  }
  c.blink -= dt;
  if (c.blink < -0.12) c.blink = 2.2 + Math.random() * 3.4;
  c.steamT -= dt;
}

// One leg, drawn from its PLANTED foot: the foot is a world fact, the hip
// rides the body — so the body visibly travels over feet that hold the ground.
function drawLeg(ctx, c, side, idx, dark, hipLift) {
  if (!c.plants) initPlants(c);
  const pl = c.plants[side + ',' + idx];
  const hipX = LEG_HIP_X[idx];
  const hipY = 16 + hipLift;
  const footX = (pl.x - c.x) * c.dir;
  const footY = (pl.y - c.y) - (pl.lift || 0);
  const kneeX = hipX + (footX - hipX) * 0.45 + 6;
  const kneeY = hipY + (footY - hipY) * 0.5 + 5;
  // Two passes, per the study: the warm outline rides outside, the leg's own
  // tone inside — the line follows the same planted-foot skeleton.
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#3a2a18';
  ctx.lineWidth = (side < 0 ? 5.8 : 7.4) + 2.6;
  ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(kneeX, kneeY); ctx.lineTo(footX, footY); ctx.stroke();
  ctx.strokeStyle = dark ? '#54432c' : '#6f5c3d';
  ctx.lineWidth = side < 0 ? 5.8 : 7.4;
  ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(kneeX, kneeY); ctx.lineTo(footX, footY); ctx.stroke();
  ctx.fillStyle = dark ? '#42331f' : '#54432c';
  ctx.beginPath(); ctx.ellipse(footX + 2, footY + 1, 7, 3.4, 0, 0, Math.PI * 2); ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Modules built on the cargo frame — each one must READ in a screenshot.
function drawModules(ctx, c, modules) {
  const swayY = Math.sin(c.sway * 22) * 1.6;
  ctx.save();
  ctx.translate(0, swayY);
  // Cargo basket (rear): woven box with gathered goods poking out.
  if (modules.basket) {
    ctx.fillStyle = '#9a6b43';
    roundRect(ctx, -56, -44, 34, 22, 3); ctx.fill();
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(-56, -27, 34, 5); // the basket's shaded underside
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-56, -38 + i * 6); ctx.lineTo(-22, -38 + i * 6); ctx.stroke(); }
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.6;
    roundRect(ctx, -56, -44, 34, 22, 3); ctx.stroke();
    ctx.fillStyle = '#b8452f'; ctx.beginPath(); ctx.arc(-46, -44, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7d9b4a'; ctx.beginPath(); ctx.arc(-36, -45, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a4713a'; ctx.beginPath(); ctx.arc(-28, -44, 4, 0, Math.PI * 2); ctx.fill();
  }
  // Cooking rack (middle): iron grill, pot, a curl of smoke when used recently.
  if (modules.rack) {
    ctx.strokeStyle = '#3a3a3e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-18, -34); ctx.lineTo(8, -34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, -34); ctx.lineTo(-14, -24); ctx.moveTo(4, -34); ctx.lineTo(4, -24); ctx.stroke();
    ctx.fillStyle = '#2f2f33';
    roundRect(ctx, -12, -44, 16, 11, 3); ctx.fill();
    ctx.fillStyle = '#57575e'; ctx.fillRect(-12, -44, 16, 3);
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.4;
    roundRect(ctx, -12, -44, 16, 11, 3); ctx.stroke();
  }
  // Side guard (near flank): five lashed planks over the ribs — heights and
  // tones vary a little on purpose, with the shadow showing in the gaps.
  if (modules.guard) {
    ctx.fillStyle = '#4a3018';
    roundRect(ctx, -31, -7, 65, 33, 3); ctx.fill();
    const plankTop = [0, 2, -1, 3, 1], plankBot = [1, -2, 2, 0, -1];
    for (let i = 0; i < 5; i++) {
      // A full value step darker than the flank behind it — the guard must
      // separate from the body by light, not by outline alone.
      ctx.fillStyle = i % 2 ? '#6f4a2a' : '#7d5732';
      roundRect(ctx, -29 + i * 13, -5 + plankTop[i], 11, 29 + plankBot[i] - plankTop[i], 2.5); ctx.fill();
      ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.4;
      roundRect(ctx, -29 + i * 13, -5 + plankTop[i], 11, 29 + plankBot[i] - plankTop[i], 2.5); ctx.stroke();
    }
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-22, -8); ctx.lineTo(-19, 27); ctx.moveTo(24, -8); ctx.lineTo(27, 27); ctx.stroke();
  }
  ctx.restore();

  // Rain canopy (over the hollow): cream canvas on poles, pitched roof line.
  if (modules.canopy) {
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-52, -26); ctx.lineTo(-52, -58);
    ctx.moveTo(34, -26); ctx.lineTo(34, -58);
    ctx.stroke();
    // Pole joints: a dark knob where each pole meets the cloth.
    ctx.fillStyle = '#3a2a18';
    ctx.beginPath(); ctx.arc(-52, -57, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(34, -57, 2.6, 0, Math.PI * 2); ctx.fill();
    // The cloth has thickness: the same shape drawn once more, shifted down
    // in the shade tone, so the edge is a band and not a cut line.
    const clothPath = () => {
      ctx.beginPath();
      ctx.moveTo(-62, -56); ctx.lineTo(-9, -72); ctx.lineTo(44, -56); ctx.lineTo(44, -50); ctx.lineTo(-9, -65); ctx.lineTo(-62, -50);
      ctx.closePath();
    };
    ctx.fillStyle = modules.coated ? '#b3a077' : '#c4b28a';
    ctx.save(); ctx.translate(0, 4.5); clothPath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = modules.coated ? '#d9c9a3' : '#e6dbc0';
    clothPath(); ctx.fill();
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 2.2; ctx.stroke();
    // One highlight along the ridge — the light the cloth catches.
    ctx.strokeStyle = 'rgba(246,239,219,0.75)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-58, -55.5); ctx.lineTo(-9, -70.5); ctx.lineTo(40, -55.5); ctx.stroke();
    if (modules.coated) { // resin sheen: two amber drip lines
      ctx.strokeStyle = '#c98a3d';
      ctx.beginPath(); ctx.moveTo(-40, -54); ctx.lineTo(-12, -64); ctx.moveTo(6, -62); ctx.lineTo(30, -54); ctx.stroke();
    }
    // Hanging lamp — the night light pool is centred here (render.js reads lampPos).
    const lx = 30, ly = -38 + Math.sin(c.sway * 22) * 2;
    ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(34, -56); ctx.lineTo(lx, ly - 6); ctx.stroke();
    ctx.fillStyle = '#ffb054';
    ctx.beginPath(); ctx.arc(lx, ly, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#ffd98f';
    ctx.beginPath(); ctx.arc(lx, ly, 2, 0, Math.PI * 2); ctx.fill();
    c.lampX = lx; c.lampY = ly;
  } else {
    c.lampX = null;
  }
}

export function drawCreature(ctx, c, modules) {
  const breathe = c.state === 'down' ? Math.sin(performance.now() / 900) * 0.02 : Math.sin(performance.now() / 620) * 0.012;
  const bob = c.walking ? Math.abs(Math.sin(c.gait)) * -3 : 0;
  const downShift = c.downSmooth;
  const dipY = c.dipT > 0 ? Math.sin((c.dipT / 0.16) * Math.PI) * 1.7 : 0;
  const settleY = c.settleT > 0 ? Math.sin((c.settleT / 0.35) * Math.PI) * 1.1 : 0;
  const rideY = bob + downShift + dipY + settleY;

  ctx.save();
  ctx.translate(c.x, c.y);
  // Ground shadow.
  ctx.fillStyle = 'rgba(10,14,10,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 49, 76, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.scale(c.dir, 1);

  // Far legs (darker, slimmer), then body, then near legs — feet planted,
  // hips riding the body's bob, dip and sink.
  for (let i = 0; i < 3; i++) drawLeg(ctx, c, -1, i, true, rideY);

  ctx.save();
  ctx.translate(0, rideY);
  ctx.rotate(c.lean || 0);
  ctx.scale(1, 1 + breathe);

  // Tail tuft.
  const tailSway = Math.sin(c.gait * 0.5 + 1) * (c.walking ? 6 : 2);
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 7.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-58, -8); ctx.quadraticCurveTo(-72, -2 + tailSway, -70, 10 + tailSway); ctx.stroke();
  ctx.strokeStyle = '#6f5c3d'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-58, -8); ctx.quadraticCurveTo(-72, -2 + tailSway, -70, 10 + tailSway); ctx.stroke();

  // Body: three shell plates over a warm flank — one ramp of three tones,
  // shadow gathered at the belly, one highlight along the back.
  ctx.fillStyle = '#8f7c58';
  ctx.beginPath(); ctx.ellipse(0, 0, 62, 30, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6f5c3d';
  ctx.beginPath(); ctx.ellipse(2, 9, 57, 21, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(176,154,114,0.55)';
  ctx.beginPath(); ctx.ellipse(-2, -17, 44, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, 0, 62, 30, 0, 0, Math.PI * 2); ctx.stroke();
  const plateCols = ['#ab9768', '#a08b64', '#ab9768'];
  for (let i = 0; i < 3; i++) {
    // A shade crescent under each plate sells its thickness.
    ctx.fillStyle = '#6f5c3d';
    ctx.beginPath(); ctx.ellipse(-34 + i * 33, -13.5, 21, 13, -0.08, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = plateCols[i];
    ctx.beginPath(); ctx.ellipse(-34 + i * 33, -16, 21, 13, -0.08, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  // Moss on the plates — it lives up there, little plants in the cracks.
  ctx.fillStyle = '#6f9150';
  for (const [mx, my, r] of [[-38, -24, 5], [-6, -27, 6], [26, -24, 4.5], [10, -20, 3.4]]) {
    ctx.beginPath(); ctx.arc(mx, my, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#86ab60';
  for (const [mx, my] of [[-8, -29], [24, -26], [-36, -26]]) {
    ctx.beginPath(); ctx.arc(mx, my, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  // An open wound shows on the flank until it closes — the night leaves a
  // mark you can see, not just a number on a bar.
  if (c.woundT > 0) {
    ctx.strokeStyle = 'rgba(122,32,26,0.85)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(-20 + i * 7, -2); ctx.lineTo(-16 + i * 7, 9); ctx.stroke();
    }
  }
  // Cargo frame: posts + crossbar in the back hollow.
  ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-48, -18); ctx.lineTo(-48, -30);
  ctx.moveTo(30, -18); ctx.lineTo(30, -30);
  ctx.moveTo(-50, -30); ctx.lineTo(32, -30);
  ctx.stroke();

  // The load rides a half-beat behind the body: sway the modules by the lag.
  ctx.save();
  ctx.translate(0, ((c.cargoLag || 0) - (c.bobNow || 0)) * 0.7);
  drawModules(ctx, c, modules);
  ctx.restore();

  // Neck + head. Head height eases between behaviours: alert high, eat/sleep low.
  const headDrop = c.headDropSmooth;
  const headX = 62 + c.lookX * 4;
  const headY = -8 + headDrop + (c.headMode === 'eat' ? Math.abs(Math.sin(performance.now() / 130)) * 3 : 0);
  // A soft shadow where the neck leaves the body — head and body read as
  // two masses, not one blob. The neck itself is drawn in two passes.
  ctx.fillStyle = 'rgba(58,42,24,0.28)';
  ctx.beginPath(); ctx.ellipse(46, -6, 10, 13, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 15.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(44, -10); ctx.quadraticCurveTo(56, -8, headX - 8, headY + 2); ctx.stroke();
  ctx.strokeStyle = '#7d6a48'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(44, -10); ctx.quadraticCurveTo(56, -8, headX - 8, headY + 2); ctx.stroke();
  // Ear: perks up on alert/call.
  const earUp = c.headMode === 'alert' || c.headMode === 'look';
  ctx.fillStyle = '#6f5c3d';
  ctx.save();
  ctx.translate(headX - 6, headY - 10);
  ctx.rotate(earUp ? -0.25 : 0.35);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(5, -11); ctx.lineTo(10, 1); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.restore();
  // Head: rounded snout box.
  ctx.fillStyle = '#97866a';
  roundRect(ctx, headX - 12, headY - 11, 30, 21, 8); ctx.fill();
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.6;
  roundRect(ctx, headX - 12, headY - 11, 30, 21, 8); ctx.stroke();
  ctx.fillStyle = '#8d795a'; // the snout stays a step lighter than the keeper's cap beside it
  roundRect(ctx, headX + 4, headY - 5, 15, 12, 5); ctx.fill();
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.2;
  roundRect(ctx, headX + 4, headY - 5, 15, 12, 5); ctx.stroke();
  // Nostril + steam when worn out.
  ctx.fillStyle = '#4c443b';
  ctx.beginPath(); ctx.arc(headX + 15, headY + 1, 1.8, 0, Math.PI * 2); ctx.fill();
  if (c.condition < 35 && c.steamT <= 0) c.steamT = 1.6;
  if (c.steamT > 0.8) {
    ctx.fillStyle = 'rgba(230,230,220,0.35)';
    ctx.beginPath(); ctx.arc(headX + 22, headY - 2 - (1.6 - c.steamT) * 8, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  // Eye: gentle, blinks; a worried arc when condition is low. While she is
  // being steadied it goes half-mast — trust, drawn as one soft arc.
  const eyeOpen = c.blink > 0 && c.headMode !== 'sleep';
  ctx.strokeStyle = '#2e2a24'; ctx.lineWidth = 2;
  if (c.headMode === 'calm') {
    ctx.beginPath(); ctx.arc(headX + 2, headY - 4.5, 3.6, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
  } else if (eyeOpen) {
    ctx.fillStyle = '#2e2a24';
    ctx.beginPath(); ctx.arc(headX + 2, headY - 2, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(headX + 3, headY - 3, 0.9, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.beginPath(); ctx.moveTo(headX - 1, headY - 2); ctx.lineTo(headX + 5, headY - 2); ctx.stroke();
  }
  if (c.condition < 35 && eyeOpen) {
    ctx.beginPath(); ctx.arc(headX + 2, headY - 7, 4, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  }

  ctx.restore(); // body block

  // Near legs, in front of the belly, feet still planted in the world.
  for (let i = 0; i < 3; i++) drawLeg(ctx, c, 1, i, false, rideY);

  ctx.restore();

  // World-space lamp anchor for the light pass.
  if (c.lampX !== null && c.lampX !== undefined) {
    c.lampWorld = { x: c.x + c.lampX * c.dir, y: c.y + rideY + c.lampY };
  } else c.lampWorld = null;
}
