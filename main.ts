#!/usr/bin/env node
// Late Line, Big Laugh — deterministic entrypoint.
// Reads text files from the input directory, finds the latest timestamped
// line, and emits a deterministic "laugh" payload derived from that line.

import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUTPUT_DIR = '/output';

function resolveInputDir(): string {
  const candidates = [INPUT_DIR, '/input', process.cwd(), process.cwd() + '/input'];
  for (const dir of candidates) {
    if (dir && existsSync(dir)) return dir;
  }
  return INPUT_DIR;
}

function walk(dir: string, out: string[]): void {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const dirent of entries) {
    const full = join(dir, dirent.name);
    if (dirent.isDirectory()) {
      walk(full, out);
    } else if (dirent.isFile()) {
      out.push(full);
    }
  }
}

function readLines(filePath: string): string[] {
  let raw: string;
  try {
    raw = readFileSync(filePath, 'utf8');
  } catch {
    return [];
  }
  return raw.split(/\r?\n/);
}

function isTimestamped(line: string): boolean {
  return /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?/.test(line.trim());
}

function parseTs(line: string): number {
  const m = line.trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return NaN;
  const [, y, mo, d, h, mi, s] = m;
  return Date.UTC(+y, +mo - 1, +d, +h, +mi, s ? +s : 0);
}

function normalize(line: string): string {
  return line.replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

function pickLatest(files: string[]): { file: string; line: string } | null {
  let best: { file: string; line: string; ts: number } | null = null;
  for (const file of files) {
    for (const line of readLines(file)) {
      if (!isTimestamped(line)) continue;
      const ts = parseTs(line);
      if (Number.isNaN(ts)) continue;
      if (!best || ts > best.ts || (ts === best.ts && line < best.line)) {
        best = { file, line, ts };
      }
    }
  }
  return best ? { file: best.file, line: best.line } : null;
}

function derive(line: string): string {
  const words = normalize(line).split(' ').filter(Boolean);
  const core = words.length ? words.join(' ') : 'late line big laugh';
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < core.length; i++) {
    const c = core.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0;
  }
  const seed = (h1 ^ h2) >>> 0;
  const pick = (arr: string[], k: number) => arr[k % arr.length];
  const setups = [
    'The punchline arrives fashionably late,',
    'A joke told past its deadline,',
    'The last line lands after the show,',
    'A comedy that missed its cue,',
    'The finale shows up late,',
  ];
  const tails = [
    'and the audience laughs anyway.',
    'and the whole room cracks up.',
    'and the late line wins the night.',
    'and the delay becomes the joke.',
    'and nobody minds the wait.',
  ];
  const setups2 = [
    'Late lines hit different:',
    'When the punchline is late,',
    'A delayed joke:',
    'The late line says:',
    'Comedy on a delay:',
  ];
  const tails2 = [
    'the laugh is bigger.',
    'everyone laughs louder.',
    'the wait pays off.',
    'the joke lands twice.',
    'the room roars.',
  ];
  const mode = seed % 2;
  const s = mode === 0 ? pick(setups, seed) : pick(setups2, seed);
  const t = mode === 0 ? pick(tails, seed >>> 3) : pick(tails2, seed >>> 3);
  return `${s} ${core} ${t}`;
}

function main(): void {
  const dir = resolveInputDir();
  const files: string[] = [];
  walk(dir, files);
  const chosen = pickLatest(files);
  const source = chosen ? chosen.line : 'no timestamped line found';
  const sourceFile = chosen ? chosen.file : '';
  const laugh = derive(source);
  const payload = {
    competition: 'Late Line, Big Laugh',
    source_line: source,
    source_file: sourceFile,
    laugh,
  };
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(join(OUTPUT_DIR, 'laugh.json'), JSON.stringify(payload, null, 2) + '\n', 'utf8');
  writeFileSync(join(OUTPUT_DIR, 'laugh.txt'), laugh + '\n', 'utf8');
}

main();
