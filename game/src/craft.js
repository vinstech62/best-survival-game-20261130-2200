// Emberfall Vale — craft.js
// Inventory rules: paying recipe costs, crafting items, and build mode
// (campfire + wooden wall placement on the ground).

function hasCost(cost) {
  for (const k in cost) if ((G.inv[k] || 0) < cost[k]) return false;
  return true;
}
function payCost(cost) {
  for (const k in cost) G.inv[k] -= cost[k];
}

function craftItem(key) {
  const recipe = RECIPES[key];
  if (!recipe) return;
  if (recipe.needsFire && !nearestFire(G.player.x, G.player.y, 160)) {
    setMessage('Cooked berries need a campfire nearby — build one first (B).');
    sfx('deny');
    return;
  }
  if (!hasCost(recipe.cost)) {
    const missing = Object.keys(recipe.cost).filter((k) => (G.inv[k] || 0) < recipe.cost[k])
      .map((k) => ITEM_NAMES[k]).join(', ');
    setMessage('Not enough: need ' + missing + '.');
    sfx('deny');
    return;
  }
  payCost(recipe.cost);
  G.crafted++;
  if (key === 'cooked') {
    G.inv.cooked += 1;
    addFloat(G.player.x, G.player.y - 30, '+1 Cooked Berry', '#ff7a5c');
  } else if (key === 'torch') {
    G.inv.torch += 1;
    addFloat(G.player.x, G.player.y - 30, '+1 Torch', '#ffb347');
  } else if (key === 'bandage') {
    G.inv.bandage += 1;
    addFloat(G.player.x, G.player.y - 30, '+1 Bandage', '#f2ead8');
  }
  sfx('craft');
  updateHotbar();
  updateCraftMenu();
}

// ---- build mode ----

function toggleBuildMode(kind) {
  G.buildMode = kind;
  if (kind) {
    G.craftOpen = false;
    setMessage(kind === 'campfire'
      ? 'Build mode: click the ground to place a Campfire (4 wood + 2 stone). B to cancel.'
      : 'Build mode: click the ground to place a Wooden Wall (3 wood). B to cancel.');
  }
  updateBuildBar();
  updateCraftMenu();
}

function tryPlaceBuild(wx, wy) {
  const kind = G.buildMode;
  if (!kind) return;
  const recipe = RECIPES[kind];
  const p = G.player;
  if (dist(wx, wy, p.x, p.y) > 170) {
    setMessage('Too far — build closer to where you stand.');
    sfx('deny');
    return;
  }
  if (!hasCost(recipe.cost)) {
    setMessage('Not enough materials for a ' + recipe.name + ' (need ' +
      Object.entries(recipe.cost).map(([k, v]) => v + ' ' + ITEM_NAMES[k]).join(' + ') + ').');
    sfx('deny');
    return;
  }
  if (kind === 'campfire') {
    if (nearestFire(wx, wy, 90)) { setMessage('Too close to another campfire.'); sfx('deny'); return; }
    payCost(recipe.cost);
    G.fires.push({ x: wx, y: wy, r: 26, flame: Math.random() * 6 });
    G.crafted++;
    addFloat(wx, wy - 34, 'Campfire lit!', '#ffb347');
    setMessage('Campfire lit — its light keeps the wolves back.');
  } else {
    if (circleHitsWalls(wx, wy, 24)) { setMessage('Something is already there.'); sfx('deny'); return; }
    payCost(recipe.cost);
    G.walls.push({ x: wx, y: wy });
    G.crafted++;
    addFloat(wx, wy - 34, 'Wall built!', '#b07a3e');
  }
  sfx('build');
  updateHotbar();
  updateBuildBar();
}

// ---- craft menu (DOM) ----

function toggleCraftMenu(force) {
  G.craftOpen = force !== undefined ? force : !G.craftOpen;
  if (G.craftOpen) G.buildMode = null;
  updateCraftMenu();
  updateBuildBar();
}

function updateCraftMenu() {
  const panel = document.getElementById('craftPanel');
  if (!panel) return;
  panel.classList.toggle('hidden', !G.craftOpen);
  if (!G.craftOpen) return;
  const nearFire = !!nearestFire(G.player.x, G.player.y, 160);
  panel.innerHTML = '<h2>Craft &amp; Cook <span class="close-hint">C to close</span></h2>' +
    Object.keys(RECIPES).map((key) => {
      const r = RECIPES[key];
      const ok = hasCost(r.cost) && (!r.needsFire || nearFire);
      const cost = Object.entries(r.cost).map(([k, v]) =>
        '<span class="' + ((G.inv[k] || 0) >= v ? 'have' : 'lack') + '">' + v + ' ' + ITEM_NAMES[k] + '</span>').join(' + ');
      const note = r.needsFire && !nearFire ? ' <span class="lack">(needs a campfire nearby)</span>' : '';
      return '<button class="craft-row' + (ok ? '' : ' disabled') + '" data-craft="' + key + '">' +
        '<b>' + r.name + '</b><span class="cost">' + cost + '</span>' +
        '<span class="desc">' + r.desc + note + '</span></button>';
    }).join('');
  panel.querySelectorAll('[data-craft]').forEach((btn) => {
    btn.addEventListener('click', () => craftItem(btn.getAttribute('data-craft')));
  });
}

function updateBuildBar() {
  const bar = document.getElementById('buildBar');
  if (!bar) return;
  if (!G.buildMode) { bar.classList.add('hidden'); return; }
  bar.classList.remove('hidden');
  const r = RECIPES[G.buildMode];
  bar.innerHTML = '<b>Building: ' + r.name + '</b> — click the ground to place. ' +
    '<span class="cost">' + Object.entries(r.cost).map(([k, v]) => v + ' ' + ITEM_NAMES[k]).join(' + ') + '</span>' +
    ' <button id="buildCancel">Cancel (B)</button> ' +
    '<button id="buildSwitch">' + (G.buildMode === 'campfire' ? 'Switch to Wall' : 'Switch to Campfire') + '</button>';
  document.getElementById('buildCancel').addEventListener('click', () => toggleBuildMode(null));
  document.getElementById('buildSwitch').addEventListener('click', () =>
    toggleBuildMode(G.buildMode === 'campfire' ? 'wall' : 'campfire'));
}
