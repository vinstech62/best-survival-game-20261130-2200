// Emberfall Vale — entities.js
// Player movement and survival needs, wolves (the threat), gathering,
// pickups and floating text. Everything the player and the wolves do.

function addFloat(x, y, text, color) {
  G.floats.push({ x, y, text, color: color || '#fff', life: 1.4 });
  if (G.floats.length > 24) G.floats.shift();
}
function setMessage(text) { G.message = text; G.messageTimer = 4; }

function score() {
  return G.day * 100 + G.kills * 50 + G.gathered * 2 + G.crafted * 10;
}

// ---- player ----

function updatePlayer(dt, keys) {
  const p = G.player;
  let mx = 0, my = 0;
  if (keys['KeyW'] || keys['ArrowUp']) my -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) my += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
  p.moving = mx !== 0 || my !== 0;
  if (p.moving) {
    const len = Math.hypot(mx, my);
    p.x += (mx / len) * p.speed * dt;
    p.y += (my / len) * p.speed * dt;
    if (Math.abs(mx) > 0) p.face = mx > 0 ? 1 : -1;
  }
  pushOutOfSolids(p, p.r);
  if (p.swing > 0) p.swing -= dt;
  if (p.hurt > 0) p.hurt -= dt;

  // Hunger drains; near a campfire it drains half as fast and you heal.
  const nearFire = nearestFire(p.x, p.y, 240);
  p.hunger = clamp(p.hunger - dt * (100 / 300) * (nearFire ? 0.5 : 1), 0, 100);
  if (nearFire && p.hp < 100) p.hp = clamp(p.hp + dt * 1.5, 0, 100);
  if (p.hunger <= 0) {
    p.hp -= dt * 2;
    if (Math.random() < dt * 0.5) addFloat(p.x, p.y - 30, 'Starving!', '#ff6b5e');
  }
  if (p.hp <= 0) {
    p.hp = 0;
    gameOver('Hunger and the dark took you on day ' + G.day + '.');
  }
}

function damagePlayer(amount, fromX, fromY) {
  const p = G.player;
  if (G.mode !== 'play' || p.hurt > 0) return;
  p.hp -= amount;
  p.hurt = 0.5;
  sfx('hurt');
  addFloat(p.x, p.y - 30, '-' + amount + ' HP', '#ff6b5e');
  // Knockback away from the bite.
  const d = dist(p.x, p.y, fromX, fromY) || 1;
  p.x += (p.x - fromX) / d * 18;
  p.y += (p.y - fromY) / d * 18;
  pushOutOfSolids(p, p.r);
  if (p.hp <= 0) { p.hp = 0; gameOver('A wolf brought you down on day ' + G.day + '.'); }
}

function gameOver(reason) {
  if (G.mode === 'over') return;
  G.mode = 'over';
  G.overReason = reason;
  sfx('over');
  showGameOver();
}

// ---- gathering & fighting (mouse click) ----

function swingAxe(wx, wy) {
  const p = G.player;
  if (p.swing > 0 || G.mode !== 'play') return;
  p.swing = 0.35;
  p.swingX = wx; p.swingY = wy;
  sfx('swing');

  // A wolf in range of the click takes the hit.
  let wolf = null, wolfD = 80;
  for (const w of G.wolves) {
    const d = dist(wx, wy, w.x, w.y);
    if (d < wolfD && dist(p.x, p.y, w.x, w.y) < 150) { wolf = w; wolfD = d; }
  }
  if (wolf) {
    wolf.hp -= 25;
    wolf.flash = 0.2;
    addFloat(wolf.x, wolf.y - 26, '-25', '#ffd76a');
    sfx('hit');
    if (wolf.hp <= 0) {
      wolf.dead = true;
      G.kills++;
      G.inv.fiber += 1;
      addFloat(wolf.x, wolf.y - 26, 'Wolf down! +1 fiber', '#ffd76a');
      sfx('kill');
    }
    return;
  }

  // Otherwise gather whatever the click landed on, if the player can reach it.
  const reach = 140;
  let best = null, bestD = 70, bestKind = '';
  for (const t of G.trees) { const d = dist(wx, wy, t.x, t.y); if (d < bestD && dist(p.x, p.y, t.x, t.y) < reach) { best = t; bestD = d; bestKind = 'tree'; } }
  for (const r of G.rocks) { const d = dist(wx, wy, r.x, r.y); if (d < bestD && dist(p.x, p.y, r.x, r.y) < reach) { best = r; bestD = d; bestKind = 'rock'; } }
  for (const b of G.bushes) { const d = dist(wx, wy, b.x, b.y); if (d < bestD && dist(p.x, p.y, b.x, b.y) < reach) { best = b; bestD = d; bestKind = 'bush'; } }
  if (!best) return;

  if (bestKind === 'tree') {
    best.hp -= 1; sfx('chop');
    addFloat(best.x, best.y - 30, 'Chop… ' + best.hp + '/3', '#d8c26a');
    if (best.hp <= 0) {
      G.trees.splice(G.trees.indexOf(best), 1);
      G.inv.wood += 3; G.gathered += 3;
      addFloat(best.x, best.y - 30, '+3 Wood', '#b07a3e');
      sfx('pickup');
    }
  } else if (bestKind === 'rock') {
    best.hp -= 1; sfx('chop');
    addFloat(best.x, best.y - 30, 'Mine… ' + best.hp + '/3', '#c8ccd2');
    if (best.hp <= 0) {
      G.rocks.splice(G.rocks.indexOf(best), 1);
      G.inv.stone += 3; G.gathered += 3;
      addFloat(best.x, best.y - 30, '+3 Stone', '#9aa0a8');
      sfx('pickup');
    }
  } else {
    if (best.berries > 0) {
      G.inv.berry += 2; G.inv.fiber += 1; G.gathered += 3;
      best.berries = 0; best.regrow = 60;
      addFloat(best.x, best.y - 30, '+2 Berry  +1 Fiber', '#e5484d');
      sfx('pickup');
    } else {
      addFloat(best.x, best.y - 30, 'No berries yet…', '#c8ccd2');
    }
  }
}

// ---- wolves ----

function spawnWolf(x, y) {
  G.wolves.push({ x, y, r: 15, hp: 50, speed: 92 + G.day * 5, bite: 0, flash: 0, dead: false, seed: Math.random() * 6 });
}

function spawnNightWolves() {
  const p = G.player;
  const count = Math.min(1 + G.day, 4);
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const d = 480 + Math.random() * 220;
    spawnWolf(clamp(p.x + Math.cos(ang) * d, 60, WORLD_W - 60), clamp(p.y + Math.sin(ang) * d, 60, WORLD_H - 60));
  }
  addFloat(p.x, p.y - 50, count + (count === 1 ? ' wolf' : ' wolves') + ' in the dark!', '#ff8a7a');
}

function updateWolves(dt) {
  const p = G.player;
  // Trickle in one more wolf now and then while it is dark.
  G.spawnTimer += dt;
  if (isNight() && G.spawnTimer > 25 && G.wolves.length < Math.min(2 + G.day, 6)) {
    G.spawnTimer = 0;
    spawnWolf(clamp(p.x + (Math.random() < 0.5 ? -560 : 560), 60, WORLD_W - 60), clamp(p.y + (Math.random() * 500 - 250), 60, WORLD_H - 60));
  }
  for (const w of G.wolves) {
    if (w.flash > 0) w.flash -= dt;
    if (w.bite > 0) w.bite -= dt;
    const d = dist(w.x, w.y, p.x, p.y);
    const fire = nearestFire(w.x, w.y, 210);
    let tx = p.x, ty = p.y;
    if (fire) {
      // Wolves circle a campfire instead of charging through its light.
      const fd = dist(w.x, w.y, fire.x, fire.y);
      if (fd < 210) { tx = w.x + (w.x - fire.x) / (fd || 1) * 60; ty = w.y + (w.y - fire.y) / (fd || 1) * 60; }
    }
    if (d > 34) {
      const dx = tx - w.x, dy = ty - w.y, len = Math.hypot(dx, dy) || 1;
      w.x += (dx / len) * w.speed * dt;
      w.y += (dy / len) * w.speed * dt;
    } else if (w.bite <= 0) {
      w.bite = 1.2;
      damagePlayer(8, w.x, w.y);
    }
    pushOutOfSolids(w, w.r);
    w.x = clamp(w.x, 30, WORLD_W - 30);
    w.y = clamp(w.y, 30, WORLD_H - 30);
  }
  G.wolves = G.wolves.filter((w) => !w.dead);
  // Dawn sends the pack home.
  if (!isNight() && G.dayTime < 0.1 && G.wolves.length > 0) {
    G.wolves = [];
    setMessage('The wolves melt back into the forest.');
  }
}

// ---- per-frame entity updates ----

function updateEntities(dt) {
  for (const b of G.bushes) {
    if (b.berries === 0) {
      b.regrow -= dt;
      if (b.regrow <= 0) b.berries = 3;
    }
  }
  for (const f of G.floats) { f.y -= 22 * dt; f.life -= dt; }
  G.floats = G.floats.filter((f) => f.life > 0);
  if (G.messageTimer > 0) G.messageTimer -= dt;
}
