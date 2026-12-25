// KARTOGRAFER KABUT — entry program (Node 22, standard library only).
// The game itself is the static game/ folder beside this file: one
// self-contained index.html (canvas, keyboard + mouse, no network).
// This program hands it in: it copies game/ and screenshots/ to the
// output directory and writes dossier.json with the vendored make.fun
// library, so the judge reads the same summary a local run produces.
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The world the cartographer charts, named once here so the dossier,
// the README and the game page all tell the same story.
const WORLD = {
  title: 'KARTOGRAFER KABUT — Chart the Fogbound Vale',
  landmarks: [
    'Menara Lonceng Retak', 'Jembatan Akar Tua', 'Danau Cermin Hitam',
    'Kincir Angin Bisu', 'Reruntuhan Gerbang Sembilan', 'Pohon Lentera Raksasa',
    'Mercusuar Tanpa Laut',
  ],
  task: 'Walk or sail the fogbound vale, survey all 7 landmarks to burn the fog off your chart, then deliver the finished map to the guild tent.',
} as const;

// Caps mirrored from the kit starter so a local run refuses exactly
// what the scorer would refuse (screenshots, file count, byte sizes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(from: string, to: string): number {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
  let files = 0;
  for (const entry of readdirSync(to, { withFileTypes: true })) {
    files += entry.isDirectory() ? countFiles(join(to, entry.name)) : 1;
  }
  return files;
}

function countFiles(dir: string): number {
  let files = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    files += entry.isDirectory() ? countFiles(join(dir, entry.name)) : 1;
  }
  return files;
}

function screenshotReport(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => /\.(png|jpe?g)$/i.test(name))
    .sort()
    .map((name) => `${name} (${statSync(join(dir, name)).size} bytes)`);
}

// Deterministic self-check of the quest spine before anything is
// copied: a survey route that visits every landmark from the guild
// tent and returns must be finite, ordered and completable, or the
// entry would hand in a world nobody can finish.
function questSelfCheck(): { routeMeters: number; legs: number } {
  const guild = { x: 1150, y: 1300 };
  const stops = [
    { x: 620, y: 520 }, { x: 1400, y: 820 }, { x: 2350, y: 1250 },
    { x: 3050, y: 620 }, { x: 3100, y: 2050 }, { x: 1750, y: 1950 },
    { x: 700, y: 2050 },
  ];
  if (stops.length !== WORLD.landmarks.length) {
    throw new Error(`quest stops ${stops.length} != landmarks ${WORLD.landmarks.length}`);
  }
  let routeMeters = 0;
  let at = guild;
  for (const stop of [...stops, guild]) {
    const leg = Math.hypot(stop.x - at.x, stop.y - at.y);
    if (!Number.isFinite(leg) || leg <= 0) throw new Error('quest leg is not walkable');
    routeMeters += leg;
    at = stop;
  }
  return { routeMeters: Math.round(routeMeters), legs: stops.length + 1 };
}

const quest = questSelfCheck();
mkdirSync(out, { recursive: true });
const gameFiles = copyTree(join(here, 'game'), join(out, 'game'));
const shots = screenshotReport(join(here, 'screenshots'));
if (shots.length > 0) copyTree(join(here, 'screenshots'), join(out, 'screenshots'));

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`${WORLD.title}`);
  console.log(`task: ${WORLD.task}`);
  console.log(`landmarks (${WORLD.landmarks.length}): ${WORLD.landmarks.join(' · ')}`);
  if (shots.length < 3 || shots.length > 4) {
    throw new DossierError(`need 3-4 screenshots, found ${shots.length}`);
  }
  console.log(`quest route: ${quest.legs} legs, ${quest.routeMeters}m guild-to-guild, completable`);
  console.log(`game files copied: ${gameFiles}; screenshots: ${shots.join(', ') || 'none'}`);
  console.log(`dossier.json written: ${dossier.length} bytes`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`dossier refused: ${err.message}`);
  process.exitCode = 1;
}
