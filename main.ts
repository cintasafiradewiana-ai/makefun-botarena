// BotArena entry program (Node 22, standard library only).
// Copies game/ and screenshots/ to /output and writes dossier.json there.
// Both runs write identical bytes: file lists are sorted, no timestamps.
import { createHash } from 'node:crypto';
import {
  copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync,
  statSync, writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot: string = dirname(fileURLToPath(import.meta.url));
const outputRoot: string = process.env.OUTPUT_DIR || '/output';

function listFiles(root: string): string[] {
  const found: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) found.push(relative(root, full));
    }
  };
  walk(root);
  return found.sort();
}

function sha256(data: Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

function copyTree(name: string): { path: string; size: number; sha256: string }[] {
  const source = join(repoRoot, name);
  const target = join(outputRoot, name);
  const manifest: { path: string; size: number; sha256: string }[] = [];
  for (const rel of listFiles(source)) {
    const from = join(source, rel);
    const to = join(target, rel);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
    const data = readFileSync(from);
    manifest.push({ path: `${name}/${rel}`, size: data.length, sha256: sha256(data) });
  }
  return manifest;
}

// Dossier of the handed-in app: file manifest plus the text source of
// game/ (capped), so a reviewer can see what was submitted.
function buildDossier(
  gameFiles: { path: string; size: number; sha256: string }[],
  screenshots: { path: string; size: number; sha256: string }[],
): string {
  const sourceCap = 160 * 1024;
  let sourceBytes = 0;
  const source: { path: string; text: string }[] = [];
  for (const file of gameFiles) {
    if (!/\.(html|css|js|mjs|json|txt|md)$/.test(file.path)) continue;
    const text = readFileSync(join(repoRoot, file.path), 'utf8');
    const bytes = Buffer.byteLength(text, 'utf8');
    if (sourceBytes + bytes > sourceCap) continue;
    sourceBytes += bytes;
    source.push({ path: file.path, text });
  }
  const dossier = {
    format: 'botarena-dossier/1',
    title: 'BotArena: a replayable duel arena for autonomous bots',
    summary: 'Two deterministic bots duel over 30 sealed-bid delivery orders, '
      + 'played twice with seats swapped; arena, replay with seed and log hash, '
      + 'round-robin leaderboard, version comparison, developer page with '
      + 'JSON duel-log export and import. Static files, no network requests.',
    game_files: gameFiles,
    screenshots,
    source,
  };
  return JSON.stringify(dossier, null, 2) + '\n';
}

function main(): void {
  if (!existsSync(join(repoRoot, 'game', 'index.html'))) {
    throw new Error('game/index.html missing');
  }
  mkdirSync(outputRoot, { recursive: true });
  const gameFiles = copyTree('game');
  const screenshots = copyTree('screenshots')
    .filter((file) => /\.(png|jpe?g)$/i.test(file.path));
  if (screenshots.length < 3 || screenshots.length > 4) {
    throw new Error(`need 3-4 screenshots, found ${screenshots.length}`);
  }
  const dossier = buildDossier(gameFiles, screenshots);
  if (Buffer.byteLength(dossier, 'utf8') > 1536 * 1024) {
    throw new Error('dossier.json exceeds the 1.5 MiB cap');
  }
  writeFileSync(join(outputRoot, 'dossier.json'), dossier);
  const total = gameFiles.length + screenshots.length;
  console.log(`BotArena: wrote ${total} files + dossier.json (${statSync(join(outputRoot, 'dossier.json')).size} bytes) to ${outputRoot}`);
}

main();
