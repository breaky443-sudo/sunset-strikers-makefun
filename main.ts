// Sunset Strikers — make.fun best-game-01 entry (Node 22, standard library only).
//
// The game lives in game/ beside this file: plain static files a desktop browser
// loads offline (game/index.html plus its ES modules, no library, no network).
// This program hands the entry in. It stages a copy of game/ and screenshots/
// into the output directory (MAKEFUN_OUTPUT_DIR outside the grader, /output
// inside it) and writes /output/dossier.json there with the vendored make.fun
// library, the summary the judge reads. Run it with:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// To play the game locally instead, `node serve.ts` serves game/ on
// http://localhost:8080.

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DOSSIER_SCHEMA,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

/** The directory this file sits in: game/ and screenshots/ live beside it. */
const ENTRY_DIR = fileURLToPath(new URL('.', import.meta.url));
/** Where the entry goes: the grader's /output, or a local stand-in. */
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/**
 * The scorer's own caps (reference/gate.json). Only text_max_bytes shapes the
 * dossier's bytes; the rest refuse an entry the scorer would refuse: more than
 * 4 screenshots or one over 256 KiB, more than 993 files in game/ or 48 MiB
 * of game files in all, or a path under game/ over 1000 bytes. game/ counts
 * beside /output's own 1000-entry cap, with screenshots/ and dossier.json.
 */
const GATE: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** A number with thousands separators, for the refusal report. */
const grouped = (value: number): string => value.toLocaleString('en-US');

/** A directory's listing, or null when it cannot be read at all. */
function readDirEntries(dir: string): Array<{ name: string; isDir: boolean; isFile: boolean }> | null {
  try {
    return readdirSync(dir, { withFileTypes: true }).map((entry) => ({
      name: entry.name,
      isDir: entry.isDirectory(),
      isFile: entry.isFile(),
    }));
  } catch {
    return null;
  }
}

/** Whether a path is a directory; false when it is missing or unreadable. */
function isDirectory(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** One entry under game/: a file, a directory, or something else entirely. */
interface TreeEntry {
  /** Path relative to game/, POSIX-style. */
  rel: string;
  kind: 'file' | 'directory' | 'special';
  /** A file's size in bytes; 0 for anything else. */
  size: number;
}

/**
 * Every entry under `dir`, walked depth-first. Unreadable directories and
 * entries whose status cannot be read are reported as problems and skipped;
 * symbolic links and other special files are reported and counted as entries
 * but never treated as files. Paths come back in walk order.
 */
function walkTree(dir: string, problems: string[], shown: string): TreeEntry[] {
  const collected: TreeEntry[] = [];
  const visit = (current: string, prefix: string): void => {
    const listing = readDirEntries(current);
    if (listing === null) {
      problems.push(`dossier: ${shown}${prefix === '' ? '' : `${prefix}/`} cannot be read`);
      return;
    }
    for (const entry of listing) {
      const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      let stats;
      try {
        stats = lstatSync(join(current, entry.name));
      } catch {
        problems.push(`dossier: ${shown}${rel} cannot be read`);
        continue;
      }
      if (stats.isDirectory()) {
        collected.push({ rel, kind: 'directory', size: 0 });
        visit(join(current, entry.name), rel);
      } else if (stats.isFile()) {
        collected.push({ rel, kind: 'file', size: stats.size });
      } else {
        problems.push(`dossier: ${shown}${rel} is a symbolic link or special file (${shown} holds plain files and directories only)`);
        collected.push({ rel, kind: 'special', size: 0 });
      }
    }
  };
  visit(dir, '');
  return collected;
}

/**
 * The first three of a list, best first by `rank`, ties broken by `name` so
 * the order is the same on every machine however the directory was walked.
 */
function topThree<T>(items: readonly T[], rank: (item: T) => number, name: (item: T) => string): T[] {
  return [...items]
    .sort((a, b) => rank(b) - rank(a) || (name(a) < name(b) ? -1 : name(a) > name(b) ? 1 : 0))
    .slice(0, 3);
}

/** The three largest files, named with their sizes, for the refusal report. */
function largestFiles(files: TreeEntry[]): string {
  return topThree(files, (file) => file.size, (file) => file.rel)
    .map((file) => `game/${file.rel} (${grouped(file.size)} bytes)`)
    .join(', ');
}

/** The three top-level directories holding the most nested entries. */
function busiestFolders(entries: TreeEntry[]): string {
  const nested = new Map<string, number>();
  for (const entry of entries) {
    if (!entry.rel.includes('/')) continue;
    const top = entry.rel.split('/')[0]!;
    nested.set(top, (nested.get(top) ?? 0) + 1);
  }
  return topThree([...nested], ([, count]) => count, ([top]) => top)
    .map(([top, count]) => `game/${top}/ (${grouped(count)})`)
    .join(', ');
}

/**
 * Every reason buildDossier would refuse game/ under the caps: the tree's
 * size, the entry count, over-long paths, special files, and index.html
 * missing, a directory, or too large. Only directory listings are read here.
 */
function gameProblems(outDir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const gameDir = join(outDir, 'game');
  if (!isDirectory(gameDir)) {
    problems.push('dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
    return problems;
  }
  const entries = walkTree(gameDir, problems, 'game/');
  const files = entries.filter((entry) => entry.kind === 'file');
  const maxPath = caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;
  const overlong = entries
    .filter((entry) => Buffer.byteLength(entry.rel) > maxPath)
    .sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
  for (const entry of overlong.slice(0, 5)) {
    problems.push(`dossier cap: game/${entry.rel} is a path of ${grouped(Buffer.byteLength(entry.rel))} bytes (max ${grouped(maxPath)})`);
  }
  if (overlong.length > 5) {
    problems.push(`dossier cap: ... and ${grouped(overlong.length - 5)} more paths under game/ over ${grouped(maxPath)} bytes`);
  }
  const maxEntries = caps.game_max_files ?? Infinity;
  if (entries.length > maxEntries) {
    const busiest = busiestFolders(entries);
    problems.push(
      `dossier cap: game/ has ${grouped(entries.length)} files and directories (max ${grouped(maxEntries)})` +
        (busiest === '' ? '' : `; the most in ${busiest}`),
    );
  }
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  const maxBytes = caps.game_max_bytes ?? Infinity;
  if (totalBytes > maxBytes) {
    problems.push(`dossier cap: game/'s files come to ${grouped(totalBytes)} bytes (max ${grouped(maxBytes)}); the largest: ${largestFiles(files)}`);
  }
  const index = files.find((file) => file.rel === 'index.html');
  if (entries.some((entry) => entry.rel === 'index.html' && entry.kind === 'directory')) {
    problems.push('dossier: game/index.html is a directory, not the page');
  } else if (index === undefined) {
    problems.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  } else if (index.size > INDEX_HTML_MAX_BYTES) {
    problems.push(`dossier cap: game/index.html is ${grouped(index.size)} bytes (max ${grouped(INDEX_HTML_MAX_BYTES)})`);
  }
  return problems;
}

/** The 8 magic bytes of a PNG file. */
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Whether the first bytes of a file are a PNG or a JPEG. */
function looksLikeImage(path: string): boolean {
  const head = Buffer.alloc(8);
  const fd = openSync(path, 'r');
  try {
    readSync(fd, head, 0, 8, 0);
  } finally {
    closeSync(fd);
  }
  return head.equals(PNG_MAGIC) || (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff);
}

/** A screenshot name the dossier accepts: letters, digits and . _ -, 1-128 chars. */
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/**
 * Every reason buildDossier would refuse screenshots/ under the caps: the
 * directory missing, no image, too many, a bad name, an oversize file, or a
 * file that is neither PNG nor JPEG. Only the listing and each file's first
 * 8 bytes are read here.
 */
function screenshotProblems(outDir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const shotsDir = join(outDir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
    return problems;
  }
  const listing = readDirEntries(shotsDir);
  if (listing === null) {
    problems.push('dossier: screenshots/ cannot be read');
    return problems;
  }
  const shots = listing
    .filter((entry) => entry.isFile)
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith('.'))
    .sort();
  if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) {
    problems.push(`dossier cap: screenshots/ has ${grouped(shots.length)} files (max ${grouped(maxShots)}): ${shots.join(', ')}`);
  }
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!SHOT_NAME.test(name)) {
      problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    let size = 0;
    try {
      size = lstatSync(path).size;
    } catch {
      problems.push(`dossier: screenshots/${name} cannot be read`);
      continue;
    }
    if (size > maxShotBytes) {
      problems.push(`dossier cap: screenshots/${name} is ${grouped(size)} bytes (max ${grouped(maxShotBytes)})`);
    }
    if (!looksLikeImage(path)) {
      problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
    }
  }
  return problems;
}

/**
 * What this program prints on stderr when buildDossier refuses: every
 * refusal the checks above find, then buildDossier's own words. A directory
 * that vanishes mid-check still leaves buildDossier's words below.
 */
function refusalReport(outDir: string, err: Error): string {
  let found: string[] = [];
  try {
    found = [...gameProblems(outDir, GATE), ...screenshotProblems(outDir, GATE)];
  } catch {
    // A file that went away mid-walk: buildDossier's own words still name it.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

/**
 * Stage the entry into the output directory: game/ copied whole, then
 * screenshots/ when it sits beside this file. Nothing is cleaned first, so a
 * second run over the same directory merges into what is already there.
 */
function stageEntry(): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  cpSync(join(ENTRY_DIR, 'game'), join(OUTPUT_DIR, 'game'), { recursive: true });
  mkdirSync(join(OUTPUT_DIR, 'screenshots'), { recursive: true });
  if (existsSync(join(ENTRY_DIR, 'screenshots'))) {
    cpSync(join(ENTRY_DIR, 'screenshots'), join(OUTPUT_DIR, 'screenshots'), { recursive: true });
  }
}

/**
 * Read the dossier back and check it is what buildDossier promised: valid
 * JSON, the dossier schema, and one image per staged screenshot. A partial
 * write (a full disk, a killed process) must fail here, loudly, rather than
 * hand in a file the scorer cannot read. Throws on anything wrong.
 */
function verifyDossier(outDir: string): void {
  const shotsDir = join(outDir, 'screenshots');
  const staged = (readDirEntries(shotsDir) ?? [])
    .filter((entry) => entry.isFile && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
  const written = JSON.parse(readFileSync(join(outDir, 'dossier.json'), 'utf8')) as {
    schema?: unknown;
    images?: unknown[];
  };
  if (written.schema !== DOSSIER_SCHEMA) {
    throw new Error(`main.ts: dossier.json has schema ${JSON.stringify(written.schema)}, not ${JSON.stringify(DOSSIER_SCHEMA)}`);
  }
  if (!Array.isArray(written.images) || written.images.length !== staged.length) {
    throw new Error(
      `main.ts: dossier.json holds ${Array.isArray(written.images) ? written.images.length : 'no'} images for ${staged.length} staged screenshots`,
    );
  }
}

/** Copy the game in, then write its dossier; refuse loudly when it is refused. */
function main(): void {
  stageEntry();
  try {
    writeFileSync(join(OUTPUT_DIR, 'dossier.json'), buildDossier(OUTPUT_DIR, GATE));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // buildDossier stops at its first refusal; the report below lists them
    // all, each path with the cap it is over. The grader keeps a run's
    // output from you, so a local run is where you read this before you submit.
    console.error(refusalReport(OUTPUT_DIR, err));
    process.exitCode = 1;
    return;
  }
  verifyDossier(OUTPUT_DIR);
}

main();
