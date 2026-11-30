// Emberfall Vale — main.js
// Game loop, state machine (title / play / pause / game over), scene presets
// for screenshots, and tiny WebAudio bleeps generated in code (no files).

let canvas, ctx;
let lastTs = 0;
let audioCtx = null;

function init() {
  canvas = document.getElementById('game');
  ctx = canvas.getContext('2d');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  genWorld(1337);
  initInput(canvas);
  applyScene();
  updateHUD();
  document.getElementById('startBtn').addEventListener('click', startGame);
  document.getElementById('restartBtn').addEventListener('click', restartGame);
  document.getElementById('muteBtn').addEventListener('click', () => {
    G.muted = !G.muted;
    document.getElementById('muteBtn').textContent = G.muted ? '🔇 Sound off' : '🔊 Sound on';
  });
  window.addEventListener('resize', fitCanvas);
  fitCanvas();
  requestAnimationFrame(loop);
}

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H, 1);
  canvas.style.width = Math.floor(VIEW_W * scale) + 'px';
  canvas.style.height = Math.floor(VIEW_H * scale) + 'px';
}

// Scene presets (?scene=day|night|build|fight) set up a real, playable state
// for screenshots. The game is fully playable with no parameter at all.
function applyScene() {
  const params = new URLSearchParams(window.location.search);
  const scene = params.get('scene');
  if (!scene) return;
  G.scene = scene;
  const p = G.player;
  const putFire = (dx, dy) => G.fires.push({ x: p.x + dx, y: p.y + dy, r: 26, flame: Math.random() * 6 });
  if (scene === 'day') {
    G.dayTime = 0.15; G.day = 1;
    G.inv = { wood: 6, stone: 4, berry: 3, fiber: 2, torch: 1, bandage: 0, cooked: 0 };
    putFire(90, 60);
    spawnWolf(p.x + 320, p.y - 180);
    setMessage('Morning in Emberfall Vale — gather wood and stone before dusk.');
  } else if (scene === 'night') {
    G.dayTime = 0.72; G.day = 2;
    G.inv = { wood: 8, stone: 5, berry: 4, fiber: 3, torch: 2, bandage: 1, cooked: 1 };
    putFire(110, 40);
    spawnWolf(p.x + 260, p.y - 120);
    spawnWolf(p.x - 240, p.y + 140);
    setMessage('Night has fallen — stay in the firelight!');
  } else if (scene === 'build') {
    G.dayTime = 0.2; G.day = 1;
    G.inv = { wood: 12, stone: 8, berry: 5, fiber: 6, torch: 1, bandage: 1, cooked: 0 };
    G.walls.push({ x: p.x + 130, y: p.y - 40 });
    putFire(-100, 70);
    G.craftOpen = true;
    setMessage('Build mode ready — place walls, craft at the campfire.');
  } else if (scene === 'fight') {
    G.dayTime = 0.58; G.day = 3;
    p.hp = 28; p.hunger = 40;
    G.inv = { wood: 5, stone: 3, berry: 6, fiber: 2, torch: 1, bandage: 1, cooked: 2 };
    spawnWolf(p.x + 90, p.y - 60);
    spawnWolf(p.x + 320, p.y + 120);
    setMessage('A wolf is on you — click to swing your axe!');
  }
  G.mode = 'play';
  hideOverlays();
  updateCraftMenu();
}

function startGame() {
  ensureAudio();
  hideOverlays();
  G.mode = 'play';
  if (!G.scene) setMessage('Gather wood, stone and berries — night is coming.');
  updateHUD();
}

function restartGame() {
  const keepScene = G.scene;
  genWorld(1337 + G.day * 7);
  G.day = 1; G.dayTime = 0.12; G.elapsed = 0;
  G.player.x = WORLD_W / 2; G.player.y = WORLD_H / 2;
  G.player.hp = 100; G.player.hunger = 100;
  G.inv = { wood: 0, stone: 0, berry: 0, fiber: 0, torch: 0, bandage: 0, cooked: 0 };
  G.kills = 0; G.gathered = 0; G.crafted = 0;
  G.spawnedForNight = false; G.spawnTimer = 0;
  G.buildMode = null; G.craftOpen = false; G.selected = 0;
  G.scene = keepScene;
  hideOverlays();
  if (keepScene) applyScene();
  else { G.mode = 'play'; setMessage('A new dawn in Emberfall Vale.'); }
  updateCraftMenu();
  updateBuildBar();
  updateHUD();
}

function loop(ts) {
  requestAnimationFrame(loop);
  const dt = Math.min((ts - lastTs) / 1000 || 0, 0.05);
  lastTs = ts;
  if (G.mode === 'play') {
    G.elapsed += dt;
    tickClock(dt);
    updatePlayer(dt, keys);
    updateWolves(dt);
    updateEntities(dt);
  }
  drawWorld(ctx);
  if (G.mode === 'play' || G.mode === 'pause') updateHUD();
}

function showTitle() {
  G.mode = 'title';
  document.getElementById('titleOverlay').classList.remove('hidden');
}

// ---- tiny WebAudio bleeps (generated, no audio files) ----

function ensureAudio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}
function tone(freq, dur, type, vol, slide) {
  if (G.muted || !audioCtx) return;
  try {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, audioCtx.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.08, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* audio is decoration; never break the game */ }
}
function sfx(name) {
  if (G.muted) return;
  ensureAudio();
  switch (name) {
    case 'chop': tone(160, 0.08, 'square', 0.06, 90); break;
    case 'swing': tone(320, 0.1, 'sawtooth', 0.04, 140); break;
    case 'hit': tone(220, 0.12, 'square', 0.09, 70); break;
    case 'kill': tone(520, 0.18, 'sine', 0.1, 880); break;
    case 'pickup': tone(880, 0.1, 'sine', 0.07, 1320); break;
    case 'eat': tone(440, 0.12, 'sine', 0.07, 660); break;
    case 'heal': tone(523, 0.2, 'sine', 0.07, 784); break;
    case 'craft': tone(523, 0.1, 'sine', 0.08); setTimeout(() => tone(784, 0.14, 'sine', 0.08), 90); break;
    case 'build': tone(196, 0.15, 'triangle', 0.1, 294); break;
    case 'hurt': tone(140, 0.25, 'sawtooth', 0.1, 60); break;
    case 'deny': tone(110, 0.15, 'square', 0.06, 80); break;
    case 'howl': tone(320, 0.7, 'sawtooth', 0.05, 520); break;
    case 'dawn': tone(392, 0.25, 'sine', 0.07, 587); break;
    case 'over': tone(220, 0.6, 'sawtooth', 0.08, 55); break;
  }
}

window.addEventListener('DOMContentLoaded', init);
