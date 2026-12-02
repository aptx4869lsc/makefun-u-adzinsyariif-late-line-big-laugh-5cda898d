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

function readLines(current: string): string[] {
  const out: string[] = [];
  let entries: import('node:fs').Dirent[];
  try {
    entries = readdirSync(current, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const dirent of entries) {
    const full = join(current, dirent.name);
    if (dirent.isDirectory()) {
      out.push(...readLines(full));
    } else if (dirent.isFile()) {
      try {
        const text = readFileSync(full, 'utf8');
        for (const line of text.split(/\r?\n/)) out.push(line);
      } catch {
        // skip unreadable files
      }
    }
  }
  return out;
}

function parseTs(line: string): number | null {
  // ISO-8601 with optional fractional seconds and Z or +hh:mm offset.
  const m = line.match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, off] = m;
  let ms = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  if (off && off !== 'Z') {
    const sign = off[0] === '-' ? -1 : 1;
    const hh = +off.slice(1, 3);
    const mm = off.length > 3 ? +off.slice(-2) : 0;
    ms -= sign * (hh * 60 + mm) * 60000;
  }
  return ms;
}

function pickLatest(lines: string[]): string {
  let best = '';
  let bestTs = -Infinity;
  for (const line of lines) {
    const ts = parseTs(line);
    if (ts === null) continue;
    if (ts > bestTs || (ts === bestTs && line > best)) {
      bestTs = ts;
      best = line;
    }
  }
  return best;
}

function fnv1a(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function deriveLaugh(line: string): string {
  const clean = line.replace(/\s+/g, ' ').trim();
  const hash = fnv1a(clean);
  const base = 'https://example.com/joke?id=' + hash;
  const laugh = 'LOL-' + hash.toUpperCase();
  return JSON.stringify({
    source_line: clean,
    timestamp: parseTs(line),
    laugh,
    base_url: base,
    seed: hash,
  });
}

function main(): void {
  const dir = resolveInputDir();
  const lines = readLines(dir);
  const latest = pickLatest(lines);
  const payload = deriveLaugh(latest || '(no timestamped lines found)');
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(join(OUTPUT_DIR, 'laugh.json'), payload + '\n', 'utf8');
  writeFileSync(join(OUTPUT_DIR, 'laugh.txt'), payload + '\n', 'utf8');
}

main();
