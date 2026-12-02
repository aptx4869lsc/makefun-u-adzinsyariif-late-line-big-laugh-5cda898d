#!/usr/bin/env node
// Late Line, Big Laugh — deterministic entrypoint.
// Reads text files from the input directory, finds the latest timestamped
// line, and emits a deterministic "laugh" payload derived from that line.

import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUTPUT_DIR = '/output';

function resolveInputDir(): string {
  const candidates = [INPUT_DIR, '/input'];
  for (const dir of candidates) {
    if (existsSync(dir)) return dir;
  }
  return candidates[0];
}

function readLines(current: string): string[] {
  const entries = readdirSync(current, { withFileTypes: true });
  const lines: string[] = [];
  for (const dirent of entries) {
    const full = join(current, dirent.name);
    if (dirent.isDirectory()) {
      lines.push(...readLines(full));
    } else if (dirent.isFile()) {
      const text = readFileSync(full, 'utf8');
      for (const raw of text.split(/\r?\n/)) {
        if (raw.length > 0) lines.push(raw);
      }
    }
  }
  return lines;
}

function extractTimestamp(line: string): number | null {
  const m = line.match(/\[(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z\]/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m;
  return Date.UTC(
    Number(y), Number(mo) - 1, Number(d),
    Number(h), Number(mi), Number(s),
  ) / 1000;
}

function pickLatest(lines: string[]): string {
  let best: string | null = null;
  let bestTs = -Infinity;
  for (const line of lines) {
    const ts = extractTimestamp(line);
    if (ts === null) continue;
    if (ts > bestTs) {
      bestTs = ts;
      best = line;
    }
  }
  if (best !== null) return best;
  // No timestamped line: fall back to the last non-empty line.
  return lines.length > 0 ? lines[lines.length - 1] : '';
}

function hash64(input: string): string {
  // FNV-1a 64-bit style deterministic hash (no crypto dependency needed).
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = (1n << 64n) - 1n;
  for (let i = 0; i < input.length; i++) {
    h ^= BigInt(input.charCodeAt(i));
    h = (h * prime) & mask;
  }
  return h.toString(16).padStart(16, '0');
}

function buildLaugh(line: string): string {
  const ts = extractTimestamp(line);
  const body = line.replace(/\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z\]/, '').trim();
  const h = hash64(line);
  const laughCount = 3 + (Number(h.slice(0, 2), 16) % 5);
  const laugh = 'ha'.repeat(laughCount);
  const tag = ts !== null
    ? `[${new Date(ts * 1000).toISOString()}]`
    : '[no-timestamp]';
  return `${tag} ${laugh} (${h}) ${body}`.replace(/\s+/g, ' ').trim();
}

function main(): void {
  const inputDir = resolveInputDir();
  const lines = existsSync(inputDir) ? readLines(inputDir) : [];
  const latest = pickLatest(lines);
  const laugh = buildLaugh(latest);

  mkdirSync(OUTPUT_DIR, { recursive: true });
  const outPath = join(OUTPUT_DIR, 'laugh.txt');
  writeFileSync(outPath, laugh + '\n', 'utf8');

  // Also emit a JSON summary for downstream consumers.
  const summary = {
    inputDir,
    lineCount: lines.length,
    latest,
    laugh,
    hash: hash64(latest),
  };
  writeFileSync(join(OUTPUT_DIR, 'laugh.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
}

main();
