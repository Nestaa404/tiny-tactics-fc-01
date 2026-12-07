// TINY TACTICS FC hand-in program (Node 22, standard library only).
// Copies this repository's game/ and screenshots/ into the output
// directory and writes dossier.json there using the kit's vendored
// buildDossier, exactly as the bounty gate will rebuild it. Run locally
// with:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

const gameSource = join(repoDir, 'game');
const shotsSource = join(repoDir, 'screenshots');
if (!existsSync(join(gameSource, 'index.html'))) {
  fail('game/index.html is missing - the game must live in game/ beside this file');
}
if (!existsSync(shotsSource)) {
  fail('screenshots/ is missing - put 3 or 4 PNG or JPEG screenshots there');
}

mkdirSync(outputDir, { recursive: true });
cpSync(gameSource, join(outputDir, 'game'), { recursive: true });
cpSync(shotsSource, join(outputDir, 'screenshots'), { recursive: true });

// The scorer's caps for this bounty: 160 KiB of dossier text, at most 4
// screenshots of 256 KiB, and game/ held to 993 entries / 48 MiB with
// paths of at most 1000 bytes.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`main.ts: wrote dossier.json (${dossier.length} bytes) to ${outputDir}`);
} catch (err) {
  if (err instanceof DossierError) {
    fail(`the dossier builder refused this entry: ${err.message}`);
  }
  throw err;
}
