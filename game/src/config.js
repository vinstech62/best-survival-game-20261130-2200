// Emberfall Vale — config.js
// Constants, tuning, recipes and the shared game state.
// No libraries, no network: plain canvas + DOM HUD.

const TILE = 48;
const WORLD_W = 2400;
const WORLD_H = 1800;
const VIEW_W = 1280;
const VIEW_H = 720;
const DAY_LEN = 120; // seconds per full day/night cycle

// Crafting and building recipes. Costs are paid from the inventory.
const RECIPES = {
  campfire: { name: 'Campfire', cost: { wood: 4, stone: 2 }, desc: 'Light and warmth. Wolves keep their distance.' },
  wall: { name: 'Wooden Wall', cost: { wood: 3 }, desc: 'Blocks wolves. Place it between you and the night.' },
  torch: { name: 'Torch', cost: { wood: 1, fiber: 1 }, desc: 'Carried light. +1 torch in your pack.' },
  bandage: { name: 'Bandage', cost: { fiber: 2, berry: 1 }, desc: 'Heals 30 health when used.' },
  cooked: { name: 'Cooked Berry', cost: { berry: 1 }, needsFire: true, desc: 'Cook at a campfire. Restores 45 hunger.' },
};

const ITEM_NAMES = {
  wood: 'Wood', stone: 'Stone', berry: 'Berry', fiber: 'Fiber',
  torch: 'Torch', bandage: 'Bandage', cooked: 'Cooked Berry',
};

const ITEM_COLORS = {
  wood: '#b07a3e', stone: '#9aa0a8', berry: '#e5484d', fiber: '#d8c26a',
  torch: '#ffb347', bandage: '#f2ead8', cooked: '#ff7a5c',
};

// Hotbar slots: 1 axe, 2 torch, 3 berry, 4 bandage.
const SLOTS = [
  { key: 'axe', label: 'Axe', icon: '🪓' },
  { key: 'torch', label: 'Torch', icon: '🔥' },
  { key: 'berry', label: 'Berry', icon: '🫐' },
  { key: 'bandage', label: 'Bandage', icon: '🩹' },
];

// ---- tiny helpers ----

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function dist(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); }
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- shared game state (one object, every module reads/writes it) ----

const G = {
  mode: 'title', // title | play | pause | over
  day: 1,
  dayTime: 0.12, // 0..1 across one day: 0 dawn, 0.25 noon, 0.5 dusk, 0.75 midnight
  elapsed: 0,
  player: {
    x: WORLD_W / 2, y: WORLD_H / 2, r: 16,
    hp: 100, hunger: 100, speed: 185,
    face: 1, swing: 0, swingX: 0, swingY: 0, hurt: 0, moving: false,
  },
  inv: { wood: 0, stone: 0, berry: 0, fiber: 0, torch: 0, bandage: 0, cooked: 0 },
  selected: 0,
  trees: [], rocks: [], bushes: [], wolves: [], fires: [], walls: [],
  floats: [], decor: [],
  cam: { x: 0, y: 0 },
  buildMode: null, // 'campfire' | 'wall' | null
  craftOpen: false,
  kills: 0, gathered: 0, crafted: 0,
  spawnTimer: 0, spawnedForNight: false,
  message: '', messageTimer: 0,
  muted: false,
  scene: null,
  overReason: '',
};
