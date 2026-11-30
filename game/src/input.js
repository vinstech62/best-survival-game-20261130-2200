// Emberfall Vale — input.js
// Keyboard + mouse: movement keys, hotbar, build mode, craft menu, pause,
// restart, and click-to-gather / click-to-fight on the canvas.

const keys = {};
const mouse = { x: VIEW_W / 2, y: VIEW_H / 2, wx: WORLD_W / 2, wy: WORLD_H / 2, down: false };

function screenToWorld(sx, sy) {
  return { x: sx + G.cam.x, y: sy + G.cam.y };
}

function initInput(canvas) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys[e.code] = true;

    if (G.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) { startGame(); return; }
    if (G.mode === 'over' && e.code === 'KeyR') { restartGame(); return; }
    if (G.mode !== 'play') return;

    if (e.code === 'KeyP') { togglePause(); return; }
    if (e.code === 'KeyB') { toggleBuildMode(G.buildMode ? null : 'campfire'); return; }
    if (e.code === 'KeyC') { toggleCraftMenu(); return; }
    if (e.code === 'KeyE') { eatBerry(); return; }
    if (e.code === 'Digit1') { selectSlot(0); return; }
    if (e.code === 'Digit2') { selectSlot(1); return; }
    if (e.code === 'Digit3') { selectSlot(2); return; }
    if (e.code === 'Digit4') { selectSlot(3); return; }
    if (e.code === 'KeyM') { G.muted = !G.muted; setMessage(G.muted ? 'Sound off (M to turn back on)' : 'Sound on'); return; }
    if (e.code === 'Escape') { toggleBuildMode(null); toggleCraftMenu(false); return; }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
    const w = screenToWorld(mouse.x, mouse.y);
    mouse.wx = w.x; mouse.wy = w.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    mouse.down = true;
    if (e.button !== 0) return;
    if (G.mode === 'title') { startGame(); return; }
    if (G.mode !== 'play') return;
    const w = screenToWorld(mouse.x, mouse.y);
    if (G.buildMode) { tryPlaceBuild(w.x, w.y); return; }
    swingAxe(w.x, w.y);
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

function selectSlot(i) {
  G.selected = i;
  const slot = SLOTS[i];
  if (slot.key === 'berry') { eatBerry(); return; }
  if (slot.key === 'bandage') { useBandage(); return; }
  setMessage(slot.label + ' ready — click to use it.');
  updateHotbar();
}

function eatBerry() {
  const p = G.player;
  if (G.inv.berry > 0 && p.hunger < 100) {
    G.inv.berry -= 1;
    p.hunger = clamp(p.hunger + 22, 0, 100);
    addFloat(p.x, p.y - 30, '+22 Hunger', '#e5484d');
    sfx('eat');
  } else if (G.inv.cooked > 0 && p.hunger < 100) {
    G.inv.cooked -= 1;
    p.hunger = clamp(p.hunger + 45, 0, 100);
    p.hp = clamp(p.hp + 5, 0, 100);
    addFloat(p.x, p.y - 30, '+45 Hunger', '#ff7a5c');
    sfx('eat');
  } else if (G.inv.berry <= 0 && G.inv.cooked <= 0) {
    setMessage('No food — pick berries from the red bushes.');
  }
  updateHotbar();
}

function useBandage() {
  const p = G.player;
  if (G.inv.bandage > 0 && p.hp < 100) {
    G.inv.bandage -= 1;
    p.hp = clamp(p.hp + 30, 0, 100);
    addFloat(p.x, p.y - 30, '+30 Health', '#7ee081');
    sfx('heal');
  } else if (G.inv.bandage <= 0) {
    setMessage('No bandages — craft one with 2 fiber + 1 berry (C).');
  }
  updateHotbar();
}

function togglePause() {
  if (G.mode === 'play') { G.mode = 'pause'; showPause(true); }
  else if (G.mode === 'pause') { G.mode = 'play'; showPause(false); }
}
