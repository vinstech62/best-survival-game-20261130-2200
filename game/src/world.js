// Emberfall Vale — world.js
// Seeded world generation (trees, rocks, berry bushes, decoration) and the
// day-night clock: light level, sun/moon position, clock label.

function genWorld(seed) {
  const rng = mulberry32(seed);
  G.trees = []; G.rocks = []; G.bushes = []; G.decor = [];
  G.fires = []; G.walls = []; G.wolves = []; G.floats = [];
  const cx = WORLD_W / 2, cy = WORLD_H / 2;

  function farFromSpawn(x, y, min) { return dist(x, y, cx, cy) > min; }
  function scatter(count, minSpawn, place) {
    let made = 0, guard = 0;
    while (made < count && guard < count * 40) {
      guard++;
      const x = 80 + rng() * (WORLD_W - 160);
      const y = 80 + rng() * (WORLD_H - 160);
      if (!farFromSpawn(x, y, minSpawn)) continue;
      place(x, y, rng);
      made++;
    }
  }

  scatter(95, 130, (x, y, r) => G.trees.push({ x, y, r: 16 + r() * 6, hp: 3, maxHp: 3, sway: r() * Math.PI * 2 }));
  scatter(48, 130, (x, y, r) => G.rocks.push({ x, y, r: 18 + r() * 10, hp: 3, maxHp: 3, tone: r() }));
  scatter(38, 120, (x, y, r) => G.bushes.push({ x, y, r: 18 + r() * 6, berries: 3, regrow: 0 }));
  scatter(260, 0, (x, y, r) => G.decor.push({ x, y, kind: r() < 0.6 ? 'grass' : (r() < 0.5 ? 'flower' : 'pebble'), tone: r() }));
}

// ---- day-night clock ----

// 0 = full daylight, 1 = deep night. Smooth dawn/dusk ramps.
function darkness() {
  const t = G.dayTime;
  if (t < 0.38) return 0;
  if (t < 0.5) return (t - 0.38) / 0.12; // dusk falls
  if (t < 0.88) return 1;
  return 1 - (t - 0.88) / 0.12; // dawn breaks
}
function isNight() { return darkness() > 0.5; }
function lightLevel() { return 1 - darkness() * 0.75; }

// Clock label: the day starts at 06:00.
function clockLabel() {
  const mins = Math.floor(G.dayTime * 24 * 60) + 6 * 60;
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}
function dayPart() {
  const t = G.dayTime;
  if (t < 0.08) return 'Dawn';
  if (t < 0.38) return 'Day';
  if (t < 0.5) return 'Dusk';
  if (t < 0.88) return 'Night';
  return 'Dawn';
}

// Advance the clock; roll over to a new day at dawn.
function tickClock(dt) {
  const before = G.dayTime;
  G.dayTime += dt / DAY_LEN;
  if (G.dayTime >= 1) {
    G.dayTime -= 1;
    G.day += 1;
    G.spawnedForNight = false;
    addFloat(G.player.x, G.player.y - 40, 'Day ' + G.day + ' — you survived the night!', '#ffd76a');
    sfx('dawn');
  }
  // Dusk: the wolves come out.
  if (before < 0.46 && G.dayTime >= 0.46 && !G.spawnedForNight) {
    G.spawnedForNight = true;
    spawnNightWolves();
    setMessage('Dusk falls — wolves are stirring in the dark…');
    sfx('howl');
  }
}

// ---- collision helpers ----

function circleHitsWalls(x, y, r) {
  for (const w of G.walls) {
    const nx = clamp(x, w.x - 23, w.x + 23);
    const ny = clamp(y, w.y - 23, w.y + 23);
    if (dist(x, y, nx, ny) < r) return w;
  }
  return null;
}
function pushOutOfSolids(e, r) {
  for (const t of G.trees) {
    const d = dist(e.x, e.y, t.x, t.y);
    if (d < r + 13 && d > 0.01) { e.x = t.x + (e.x - t.x) / d * (r + 13); e.y = t.y + (e.y - t.y) / d * (r + 13); }
  }
  for (const rock of G.rocks) {
    const d = dist(e.x, e.y, rock.x, rock.y);
    if (d < r + rock.r * 0.8 && d > 0.01) { e.x = rock.x + (e.x - rock.x) / d * (r + rock.r * 0.8); e.y = rock.y + (e.y - rock.y) / d * (r + rock.r * 0.8); }
  }
  const w = circleHitsWalls(e.x, e.y, r);
  if (w) {
    const nx = clamp(e.x, w.x - 23, w.x + 23);
    const ny = clamp(e.y, w.y - 23, w.y + 23);
    const d = dist(e.x, e.y, nx, ny) || 0.01;
    e.x = nx + (e.x - nx) / d * r;
    e.y = ny + (e.y - ny) / d * r;
  }
  e.x = clamp(e.x, 30, WORLD_W - 30);
  e.y = clamp(e.y, 30, WORLD_H - 30);
}

// Nearest lit campfire to a point, or null.
function nearestFire(x, y, maxDist) {
  let best = null, bestD = maxDist;
  for (const f of G.fires) {
    const d = dist(x, y, f.x, f.y);
    if (d < bestD) { best = f; bestD = d; }
  }
  return best;
}
