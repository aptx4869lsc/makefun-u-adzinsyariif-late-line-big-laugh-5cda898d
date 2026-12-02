#!/usr/bin/env node
// Late Line, Big Laugh — deterministic entrypoint.
// Reads text files from the input directory, finds the latest timestamped
// line, and emits a deterministic "laugh" payload derived from that line.

import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUTPUT_DIR = '/output';

function resolveInputDir(): string {
  const candidates = [INPUT_DIR, '/input', join(process.cwd(), 'input')];
  for (const dir of candidates) {
    if (existsSync(dir)) return dir;
  }
  return INPUT_DIR;
}

function readLines(dir: string): string[] {
  const lines: string[] = [];
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const dirent of entries) {
      const full = join(current, dirent.name);
      if (dirent.isDirectory()) {
        stack.push(full);
      } else if (dirent.isFile()) {
        try {
          const content = readFileSync(full, 'utf8');
          for (const raw of content.split(/\r?\n/)) {
            const line = raw.trim();
            if (line.length > 0) lines.push(line);
          }
        } catch {
          // skip unreadable files
        }
      }
    }
  }
  return lines;
}

function parseTimestamp(line: string): number | null {
  const m = line.match(/\[(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)\]/);
  if (!m) return null;
  const t = Date.parse(m[1]);
  return Number.isNaN(t) ? null : t;
}

function pickLatest(lines: string[]): string {
  let best: string | null = null;
  let bestTs = -Infinity;
  for (const line of lines) {
    const ts = parseTimestamp(line);
    if (ts === null) continue;
    if (ts > bestTs) {
      bestTs = ts;
      best = line;
    }
  }
  return best ?? lines[lines.length - 1] ?? '';
}

function deterministicHash(input: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const out = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return out.toString(36).padStart(10, '0');
}

function buildPayload(latest: string): string {
  const hash = deterministicHash(latest);
  const ts = parseTimestamp(latest);
  const stamp = ts !== null ? new Date(ts).toISOString() : 'unknown';
  return [
    'LATE LINE, BIG LAUGH',
    'latest: ' + latest,
    'timestamp: ' + stamp,
    'laugh: ' + hash,
  ].join('\n');
}

function main(): void {
  const dir = resolveInputDir();
  const lines = readLines(dir);
  const latest = pickLatest(lines);
  const payload = buildPayload(latest);
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(join(OUTPUT_DIR, 'laugh.txt'), payload + '\n', 'utf8');
}

main();
// revised in build pass 2: tightened output
