#!/usr/bin/env node
// Late Line, Big Laugh — deterministic entrypoint.
// Reads a text file from the input directory, finds the latest timestamped
// line, and emits a deterministic "laugh" payload derived from that line.

import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUTPUT_DIR = '/output';

function resolveInputDir(): string {
  const env = process.env.MAKEFUN_INPUT_DIR;
  if (env && env.length > 0) {
    return env;
  }
  if (existsSync('/input')) {
    return '/input';
  }
  return '.';
}

function listFiles(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
}

function readText(path: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}

// ISO-like timestamp prefix: YYYY-MM-DDTHH:MM:SS(.fff)?Z?
const TS_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:?\d{2})?/;

interface ParsedLine {
  raw: string;
  sortKey: string;
}

function parseTimestampedLines(text: string): ParsedLine[] {
  const out: ParsedLine[] = [];
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const m = TS_RE.exec(line);
    if (!m) continue;
    const frac = (m[7] || '0').padEnd(9, '0').slice(0, 9);
    const tz = m[8] || 'Z';
    const sortKey = `${m[1]}${m[2]}${m[3]}${m[4]}${m[5]}${m[6]}${frac}${tz}`;
    out.push({ raw: line, sortKey });
  }
  return out;
}

function pickLatest(parsed: ParsedLine[]): ParsedLine | null {
  if (parsed.length === 0) return null;
  let best = parsed[0];
  for (let i = 1; i < parsed.length; i++) {
    if (parsed[i].sortKey > best.sortKey) best = parsed[i];
  }
  return best;
}

// FNV-1a 64-bit-ish deterministic hash (two 32-bit halves).
function hash64(s: string): [number, number] {
  let lo = 0x811c9dc5;
  let hi = 0x1000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    lo ^= c;
    lo = Math.imul(lo, 0x01000193) >>> 0;
    hi = (hi ^ c) >>> 0;
    hi = (Math.imul(hi, 0x01000193) + Math.imul(lo, 0x00000001)) >>> 0;
  }
  return [lo >>> 0, hi >>> 0];
}

function toHex32(n: number): string {
  return (n >>> 0).toString(16).padStart(8, '0');
}

const LAUGH_WORDS = [
  'ha', 'hee', 'ho', 'heehaw', 'bah', 'wah', 'zuni',
];

function buildLaugh(seed: string): string {
  const [lo, hi] = hash64(seed);
  const a = (lo ^ (hi >>> 16)) >>> 0;
  const b = (lo >>> 16) ^ (hi & 0xffff) >>> 0;
  const n = 3 + (a % 5); // 3..7 syllables
  let out = '';
  let s = a;
  for (let i = 0; i < n; i++) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const idx = (s >>> 16) % LAUGH_WORDS.length;
    out += LAUGH_WORDS[idx];
    if (i < n - 1) out += ' ';
  }
  const tag = toHex32(b);
  return `${out} (${tag})`;
}

function main(): void {
  const inDir = resolveInputDir();
  const files = listFiles(inDir);

  let chosenFile = '';
  let chosenText = '';
  let latest: ParsedLine | null = null;

  for (const name of files) {
    const text = readText(join(inDir, name));
    const parsed = parseTimestampedLines(text);
    const pick = pickLatest(parsed);
    if (!pick) continue;
    if (!latest || pick.sortKey > latest.sortKey) {
      latest = pick;
      chosenFile = name;
      chosenText = text;
    }
  }

  if (!latest) {
    // Fallback: use the first non-empty file's first non-empty line.
    for (const name of files) {
      const text = readText(join(inDir, name));
      const first = text.split(/\r?\n/).find((l) => l.trim().length > 0);
      if (first) {
        latest = { raw: first, sortKey: '0000000000000000000000000000' };
        chosenFile = name;
        chosenText = text;
        break;
      }
    }
  }

  const seed = latest ? latest.raw : 'no-input';
  const laugh = buildLaugh(seed);

  const payload = {
    entry: 'late-line-big-laugh',
    file: chosenFile || '(none)',
    latest_line: seed,
    laugh,
  };

  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(join(OUTPUT_DIR, 'result.json'), JSON.stringify(payload, null, 2) + '\n', 'utf8');
  writeFileSync(join(OUTPUT_DIR, 'laugh.txt'), laugh + '\n', 'utf8');
}

main();
