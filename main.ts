// main.ts — BotArena entry program (Node 22, standard library only).
// Copies game/ and screenshots/ from this repository to /output and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts,
// unchanged. Deterministic: two runs write identical bytes. Never writes to
// the repository (it is read-only when scored); output files are 0644.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync, chmodSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputRoot = process.env.BOTARENA_OUTPUT || '/output';

function copyTreeIntoOutput(name: string): void {
  const from = join(repoRoot, name);
  const to = join(outputRoot, name);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
}

function makeOutputReadable(dir: string): void {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      chmodSync(path, 0o755);
      makeOutputReadable(path);
    } else {
      chmodSync(path, 0o644);
    }
  }
}

if (!existsSync(join(repoRoot, 'game', 'index.html'))) {
  throw new Error('game/index.html is missing next to main.ts; refusing to write a partial dossier');
}
mkdirSync(outputRoot, { recursive: true });
copyTreeIntoOutput('game');
copyTreeIntoOutput('screenshots');

const dossier = buildDossier(outputRoot, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputRoot, 'dossier.json'), dossier);
makeOutputReadable(outputRoot);
console.log('BotArena: wrote game/, screenshots/ and dossier.json (' + dossier.length + ' bytes) to ' + outputRoot);
