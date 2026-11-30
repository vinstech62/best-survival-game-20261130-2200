// Emberfall Vale — main.ts (hand-written, Node 22 stdlib only)
// Hands the game in: copies game/ and screenshots/ from beside this file to
// /output (or $MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with buildDossier from the vendored make.fun library.
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: text_max_bytes shapes the dossier bytes; the rest refuse
// an entry the scorer would refuse (too many/large screenshots, too many
// game files, game/ too big, a path too long).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('main.ts: dossier.json written to ' + out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- refusal report: every rule buildDossier would refuse, one line each ----

function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');

  // game/: walk the tree the way buildDossier does — every entry counts.
  const gameDir = join(dir, 'game');
  let entries = 0, bytes = 0, indexBytes: number | undefined;
  const stack: string[] = [''];
  try {
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const abs = rel === '' ? gameDir : join(gameDir, rel);
      for (const e of readdirSync(abs, { withFileTypes: true })) {
        const path = rel === '' ? e.name : rel + '/' + e.name;
        if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
          found.push('dossier cap: game/' + path + ' is a path of ' + n(Buffer.byteLength(path)) + ' bytes (max ' + n(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES) + ')');
        }
        entries++;
        const st = lstatSync(join(gameDir, path));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) {
          bytes += st.size;
          if (path === 'index.html') indexBytes = st.size;
        } else {
          found.push('dossier: game/' + path + ' is a symbolic link or special file (game/ holds plain files and directories only)');
        }
      }
    }
  } catch {
    found.push('dossier: game/ cannot be read');
  }
  if (entries > (caps.game_max_files ?? Infinity)) found.push('dossier cap: game/ has ' + n(entries) + ' files and directories (max ' + n(caps.game_max_files ?? 0) + ')');
  if (bytes > (caps.game_max_bytes ?? Infinity)) found.push('dossier cap: game/ files come to ' + n(bytes) + ' bytes (max ' + n(caps.game_max_bytes ?? 0) + ')');
  if (indexBytes === undefined) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (indexBytes > INDEX_HTML_MAX_BYTES) found.push('dossier cap: game/index.html is ' + n(indexBytes) + ' bytes (max ' + n(INDEX_HTML_MAX_BYTES) + ')');

  // screenshots/: plain files, in name order, as buildDossier reads them.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch {
    found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  }
  if (shots.length === 0 && found.every((l) => !l.startsWith('dossier: screenshots/ is missing'))) {
    found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  }
  if (shots.length > maxShots) found.push('dossier cap: screenshots/ has ' + n(shots.length) + ' files (max ' + n(maxShots) + '): ' + shots.join(', '));
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push('dossier: screenshots/' + name + ': a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -');
    const size = lstatSync(path).size;
    if (size > maxShotBytes) found.push('dossier cap: screenshots/' + name + ' is ' + n(size) + ' bytes (max ' + n(maxShotBytes) + ')');
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
    if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      found.push('dossier: screenshots/' + name + ' is neither a PNG nor a JPEG');
    }
  }

  if (found.length === 0) return 'main.ts: no dossier.json written: ' + err.message;
  return [
    'main.ts: no dossier.json written: buildDossier refuses this entry (' + found.length + (found.length === 1 ? ' reason' : ' reasons') + '):',
    ...found.map((line) => '  ' + line),
    '(buildDossier stopped at the first it met: ' + err.message + ')',
  ].join('\n');
}
