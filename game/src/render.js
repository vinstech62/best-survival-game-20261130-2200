// Emberfall Vale — render.js
// All drawing: the world, its creatures and light, plus the DOM HUD
// (health, hunger, day/time, inventory, hotbar, messages).

let lightCanvas = null;

function drawWorld(ctx) {
  const p = G.player;
  G.cam.x = clamp(p.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  G.cam.y = clamp(p.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  const ox = -G.cam.x, oy = -G.cam.y;
  const t = G.elapsed;

  // Ground: two-tone grass checker with a soft vignette of variation.
  const dark = darkness();
  ctx.fillStyle = dark > 0.5 ? '#2c3d24' : '#5d8a48';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x0 = Math.max(0, Math.floor(G.cam.x / TILE) - 1);
  const y0 = Math.max(0, Math.floor(G.cam.y / TILE) - 1);
  const x1 = Math.min(Math.ceil((G.cam.x + VIEW_W) / TILE) + 1, Math.ceil(WORLD_W / TILE));
  const y1 = Math.min(Math.ceil((G.cam.y + VIEW_H) / TILE) + 1, Math.ceil(WORLD_H / TILE));
  for (let gy = y0; gy < y1; gy++) {
    for (let gx = x0; gx < x1; gx++) {
      const shade = ((gx * 7 + gy * 13) % 5 === 0);
      ctx.fillStyle = shade ? (dark > 0.5 ? '#33482a' : '#679654') : (dark > 0.5 ? '#2c3d24' : '#5d8a48');
      ctx.fillRect(gx * TILE + ox, gy * TILE + oy, TILE, TILE);
    }
  }
  // World edge: darker forest border.
  ctx.fillStyle = 'rgba(20, 40, 18, 0.55)';
  ctx.fillRect(0, 0, 60 + ox, VIEW_H);
  ctx.fillRect(WORLD_W - 60 + ox, 0, 60, VIEW_H);
  ctx.fillRect(0, 0, VIEW_W, 60 + oy);
  ctx.fillRect(0, WORLD_H - 60 + oy, VIEW_W, 60);

  // Decoration: grass tufts, flowers, pebbles.
  for (const d of G.decor) {
    const sx = d.x + ox, sy = d.y + oy;
    if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
    if (d.kind === 'grass') {
      ctx.strokeStyle = dark > 0.5 ? '#4a6b3a' : '#4c7a3d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - 4, sy); ctx.lineTo(sx - 6, sy - 9);
      ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 11);
      ctx.moveTo(sx + 4, sy); ctx.lineTo(sx + 6, sy - 9);
      ctx.stroke();
    } else if (d.kind === 'flower') {
      ctx.fillStyle = d.tone < 0.5 ? '#e8a2c0' : '#f2d06b';
      ctx.beginPath(); ctx.arc(sx, sy - 4, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3f6b34'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 4); ctx.stroke();
    } else {
      ctx.fillStyle = '#7d8478';
      ctx.beginPath(); ctx.ellipse(sx, sy, 4, 3, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Everything standing on the ground, drawn back-to-front by y.
  const drawables = [];
  for (const b of G.bushes) drawables.push({ y: b.y, f: () => drawBush(ctx, b, ox, oy) });
  for (const r of G.rocks) drawables.push({ y: r.y, f: () => drawRock(ctx, r, ox, oy) });
  for (const tr of G.trees) drawables.push({ y: tr.y, f: () => drawTree(ctx, tr, ox, oy, t) });
  for (const w of G.walls) drawables.push({ y: w.y, f: () => drawWall(ctx, w, ox, oy) });
  for (const f of G.fires) drawables.push({ y: f.y, f: () => drawFire(ctx, f, ox, oy, t) });
  for (const w of G.wolves) drawables.push({ y: w.y, f: () => drawWolf(ctx, w, ox, oy, t) });
  drawables.push({ y: p.y, f: () => drawPlayer(ctx, p, ox, oy, t) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.f();

  // Build ghost at the mouse.
  if (G.buildMode && G.mode === 'play') {
    const gx = mouse.wx, gy = mouse.wy;
    const ok = hasCost(RECIPES[G.buildMode].cost) && dist(gx, gy, p.x, p.y) <= 170;
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = ok ? '#7ee081' : '#ff6b5e';
    if (G.buildMode === 'campfire') {
      ctx.beginPath(); ctx.arc(gx + ox, gy + oy, 26, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillRect(gx + ox - 23, gy + oy - 23, 46, 46);
    }
    ctx.globalAlpha = 1;
  }

  // Floating combat/gather text.
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px system-ui, sans-serif';
  for (const f of G.floats) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x + ox, f.y + oy);
  }
  ctx.globalAlpha = 1;

  drawLighting(ctx, t);
  drawSkyBody(ctx, t);
}

function drawTree(ctx, tr, ox, oy, t) {
  const sx = tr.x + ox, sy = tr.y + oy;
  const sway = Math.sin(t * 1.2 + tr.sway) * 2;
  ctx.fillStyle = '#6d4a2a';
  ctx.fillRect(sx - 5, sy - 8, 10, 22);
  ctx.fillStyle = '#2f6b2f';
  ctx.beginPath(); ctx.arc(sx + sway, sy - 26, 24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a7d38';
  ctx.beginPath(); ctx.arc(sx - 10 + sway, sy - 16, 16, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(sx + 11 + sway, sy - 18, 15, 0, Math.PI * 2); ctx.fill();
  if (tr.hp < tr.maxHp) drawHpPips(ctx, sx, sy - 56, tr.hp, tr.maxHp);
}
function drawRock(ctx, r, ox, oy) {
  const sx = r.x + ox, sy = r.y + oy;
  ctx.fillStyle = r.tone < 0.5 ? '#8b9096' : '#767c84';
  ctx.beginPath();
  ctx.moveTo(sx - r.r, sy + r.r * 0.5);
  ctx.lineTo(sx - r.r * 0.6, sy - r.r * 0.7);
  ctx.lineTo(sx + r.r * 0.5, sy - r.r * 0.8);
  ctx.lineTo(sx + r.r, sy + r.r * 0.4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.ellipse(sx - r.r * 0.25, sy - r.r * 0.35, r.r * 0.4, r.r * 0.2, -0.4, 0, Math.PI * 2); ctx.fill();
  if (r.hp < r.maxHp) drawHpPips(ctx, sx, sy - r.r - 14, r.hp, r.maxHp);
}
function drawBush(ctx, b, ox, oy) {
  const sx = b.x + ox, sy = b.y + oy;
  ctx.fillStyle = '#2e6b2e';
  ctx.beginPath(); ctx.arc(sx, sy - 6, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3f8a3a';
  ctx.beginPath(); ctx.arc(sx - 8, sy - 2, b.r * 0.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(sx + 9, sy - 3, b.r * 0.55, 0, Math.PI * 2); ctx.fill();
  if (b.berries > 0) {
    ctx.fillStyle = '#e5484d';
    for (let i = 0; i < b.berries; i++) {
      const a = -0.4 + i * 0.7;
      ctx.beginPath(); ctx.arc(sx + Math.cos(a) * 10, sy - 8 + Math.sin(a) * 8, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
}
function drawWall(ctx, w, ox, oy) {
  const sx = w.x + ox, sy = w.y + oy;
  ctx.fillStyle = '#8a5f33';
  ctx.fillRect(sx - 23, sy - 23, 46, 46);
  ctx.fillStyle = '#a8763f';
  ctx.fillRect(sx - 23, sy - 23, 46, 12);
  ctx.strokeStyle = '#5d3f1e'; ctx.lineWidth = 2;
  ctx.strokeRect(sx - 23, sy - 23, 46, 46);
  ctx.beginPath(); ctx.moveTo(sx - 23, sy); ctx.lineTo(sx + 23, sy); ctx.stroke();
}
function drawFire(ctx, f, ox, oy, t) {
  const sx = f.x + ox, sy = f.y + oy;
  const flick = Math.sin(t * 9 + f.flame) * 3 + Math.sin(t * 23 + f.flame) * 1.5;
  ctx.fillStyle = '#7d8478';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(sx + Math.cos(a) * 20, sy + Math.sin(a) * 14, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ff7a2a';
  ctx.beginPath();
  ctx.moveTo(sx - 12, sy + 4);
  ctx.quadraticCurveTo(sx - 8, sy - 22 - flick, sx, sy - 30 - flick);
  ctx.quadraticCurveTo(sx + 9, sy - 20 - flick, sx + 12, sy + 4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(sx - 6, sy + 4);
  ctx.quadraticCurveTo(sx - 3, sy - 12 - flick, sx, sy - 18 - flick);
  ctx.quadraticCurveTo(sx + 4, sy - 12 - flick, sx + 6, sy + 4);
  ctx.closePath(); ctx.fill();
}
function drawWolf(ctx, w, ox, oy, t) {
  const sx = w.x + ox, sy = w.y + oy;
  const p = G.player;
  const ang = Math.atan2(p.y - w.y, p.x - w.x);
  const bob = Math.sin(t * 8 + w.seed) * 1.5;
  ctx.save();
  ctx.translate(sx, sy + bob);
  ctx.rotate(ang);
  ctx.fillStyle = w.flash > 0 ? '#e8e8e8' : '#6f7480';
  ctx.beginPath(); ctx.ellipse(0, 0, 22, 12, 0, 0, Math.PI * 2); ctx.fill(); // body
  ctx.beginPath(); ctx.arc(20, 0, 10, 0, Math.PI * 2); ctx.fill(); // head
  ctx.beginPath(); ctx.moveTo(14, -8); ctx.lineTo(18, -17); ctx.lineTo(22, -7); ctx.closePath(); ctx.fill(); // ear
  ctx.beginPath(); ctx.moveTo(14, 8); ctx.lineTo(18, 17); ctx.lineTo(22, 7); ctx.closePath(); ctx.fill(); // ear
  ctx.fillStyle = '#4a4e58';
  ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(-32, -6 - Math.sin(t * 6 + w.seed) * 3); ctx.lineTo(-30, 4); ctx.closePath(); ctx.fill(); // tail
  ctx.fillStyle = isNight() ? '#ff5a4d' : '#ffd76a';
  ctx.beginPath(); ctx.arc(24, -3.5, 2, 0, Math.PI * 2); ctx.fill(); // eye
  ctx.beginPath(); ctx.arc(24, 3.5, 2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (w.hp < 50) drawHpPips(ctx, sx, sy - 28, Math.ceil(w.hp / 25), 2);
}
function drawPlayer(ctx, p, ox, oy, t) {
  const sx = p.x + ox, sy = p.y + oy;
  const bob = p.moving ? Math.sin(t * 12) * 2 : Math.sin(t * 2) * 1;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 14, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  ctx.fillStyle = p.hurt > 0 ? '#e5484d' : '#2e7d6b';
  ctx.beginPath();
  ctx.moveTo(sx - 13, sy + 12);
  ctx.quadraticCurveTo(sx - 15, sy - 8, sx, sy - 14);
  ctx.quadraticCurveTo(sx + 15, sy - 8, sx + 13, sy + 12);
  ctx.closePath(); ctx.fill();
  // Hood + face.
  ctx.fillStyle = '#256b5c';
  ctx.beginPath(); ctx.arc(sx, sy - 14, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath(); ctx.arc(sx + p.face * 3, sy - 13, 6, 0, Math.PI * 2); ctx.fill();
  // Axe swing arc.
  if (p.swing > 0) {
    const prog = 1 - p.swing / 0.35;
    const a0 = Math.atan2(p.swingY - p.y, p.swingX - p.x) - 1.2 + prog * 2.4;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(sx, sy, 34, a0 - 0.5, a0 + 0.5); ctx.stroke();
    ctx.fillStyle = '#b07a3e';
    ctx.beginPath(); ctx.arc(sx + Math.cos(a0) * 34, sy + Math.sin(a0) * 34, 5, 0, Math.PI * 2); ctx.fill();
  }
  if (p.hp < 100) drawHpPips(ctx, sx, sy - 32, Math.ceil(p.hp / 10), 10, '#7ee081');
}

function drawHpPips(ctx, x, y, n, max, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(x - max * 4, y - 3, max * 8, 6);
  ctx.fillStyle = color || '#ff6b5e';
  ctx.fillRect(x - max * 4 + 1, y - 2, Math.max(0, (n / max) * (max * 8 - 2)), 4);
}

// Night darkness with holes of light around the player and every fire.
function drawLighting(ctx, t) {
  const d = darkness();
  if (d <= 0.02) return;
  if (!lightCanvas) { lightCanvas = document.createElement('canvas'); lightCanvas.width = VIEW_W; lightCanvas.height = VIEW_H; }
  const lc = lightCanvas.getContext('2d');
  lc.clearRect(0, 0, VIEW_W, VIEW_H);
  lc.globalCompositeOperation = 'source-over';
  lc.fillStyle = 'rgba(5, 8, 26,' + (d * 0.62).toFixed(3) + ')';
  lc.fillRect(0, 0, VIEW_W, VIEW_H);
  lc.globalCompositeOperation = 'destination-out';
  const p = G.player;
  const torchLight = G.inv.torch > 0 ? 150 : 95;
  punchLight(lc, p.x - G.cam.x, p.y - G.cam.y, torchLight);
  for (const f of G.fires) punchLight(lc, f.x - G.cam.x, f.y - G.cam.y, 230 + Math.sin(t * 7 + f.flame) * 8);
  ctx.drawImage(lightCanvas, 0, 0);
}
function punchLight(lc, x, y, r) {
  const g = lc.createRadialGradient(x, y, r * 0.15, x, y, r);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  lc.fillStyle = g;
  lc.beginPath(); lc.arc(x, y, r, 0, Math.PI * 2); lc.fill();
}

// Sun by day, moon by night, arcing across the top of the screen.
function drawSkyBody(ctx, t) {
  const tt = G.dayTime;
  const x = 90 + tt * (VIEW_W - 180);
  const arcY = 66 - Math.sin(tt * Math.PI) * 34;
  if (tt < 0.5) {
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(x, arcY, 20, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,106,0.5)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, arcY, 28, 0, Math.PI * 2); ctx.stroke();
  } else {
    ctx.fillStyle = '#e8ecf4';
    ctx.beginPath(); ctx.arc(x, arcY, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c3c9d8';
    ctx.beginPath(); ctx.arc(x - 5, arcY - 3, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 5, arcY + 5, 3, 0, Math.PI * 2); ctx.fill();
  }
}

// ---- DOM HUD ----

function el(id) { return document.getElementById(id); }

function updateHUD() {
  const p = G.player;
  el('hpFill').style.width = p.hp + '%';
  el('hpText').textContent = Math.ceil(p.hp) + ' / 100';
  el('hungerFill').style.width = p.hunger + '%';
  el('hungerText').textContent = Math.ceil(p.hunger) + ' / 100';
  el('dayLabel').textContent = 'Day ' + G.day;
  el('clockLabel').textContent = clockLabel() + ' · ' + dayPart();
  el('dayIcon').textContent = isNight() ? '🌙' : '☀️';
  el('scoreLabel').textContent = 'Score ' + score();
  el('wolvesLabel').textContent = G.wolves.length > 0
    ? '🐺 ' + G.wolves.length + (G.wolves.length === 1 ? ' wolf near!' : ' wolves near!')
    : '🐺 No wolves in sight';
  const inv = el('invRow');
  inv.innerHTML = ['wood', 'stone', 'berry', 'fiber', 'torch', 'bandage', 'cooked'].map((k) =>
    '<span class="chip"><i style="background:' + ITEM_COLORS[k] + '"></i>' + ITEM_NAMES[k] + ' <b>' + (G.inv[k] || 0) + '</b></span>').join('');
  const msg = el('message');
  if (G.messageTimer > 0 && G.message) { msg.textContent = G.message; msg.classList.remove('hidden'); }
  else msg.classList.add('hidden');
  updateHotbar();
}

function updateHotbar() {
  const bar = el('hotbar');
  if (!bar) return;
  const counts = { axe: '∞', torch: G.inv.torch, berry: G.inv.berry, bandage: G.inv.bandage };
  bar.innerHTML = SLOTS.map((s, i) =>
    '<div class="slot' + (G.selected === i ? ' selected' : '') + '" data-slot="' + i + '">' +
    '<span class="slot-icon">' + s.icon + '</span>' +
    '<span class="slot-label">' + (i + 1) + ' · ' + s.label + '</span>' +
    '<span class="slot-count">' + counts[s.key] + '</span></div>').join('');
  bar.querySelectorAll('[data-slot]').forEach((node) => {
    node.addEventListener('click', () => selectSlot(Number(node.getAttribute('data-slot'))));
  });
}

function showPause(show) { el('pauseOverlay').classList.toggle('hidden', !show); }
function showGameOver() {
  el('overTitle').textContent = 'You did not survive the Vale';
  el('overStats').textContent = 'Days survived: ' + G.day + '  ·  Wolves slain: ' + G.kills +
    '  ·  Gathered: ' + G.gathered + '  ·  Score: ' + score();
  el('overReason').textContent = G.overReason;
  el('gameoverOverlay').classList.remove('hidden');
}
function hideOverlays() {
  el('titleOverlay').classList.add('hidden');
  el('gameoverOverlay').classList.add('hidden');
  el('pauseOverlay').classList.add('hidden');
}
