#!/usr/bin/env node
// Late Line, Big Laugh — deterministic entrypoint.
// Reads a text file from the input directory, finds the latest timestamped
// line, and emits a deterministic "laugh" payload derived from that line.

import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUTPUT_DIR = '/output';

function resolveInputDir(): string {
  const candidates = [INPUT_DIR, '/input', process.cwd(), process.cwd() + '/input'];
  for (const dir of candidates) {
    if (existsSync(dir) && readdirSync(dir).length > 0) return dir;
  }
  return INPUT_DIR;
}

function readLines(dir: string): string[] {
  const out: string[] = [];
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: string[];
    try {
      entries = readdirSync(current, { withFileTypes: true }) as unknown as string[];
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = join(current, entry);
      let dirent: import('node:fs').Dirent;
      try {
        dirent = readdirSync(current, { withFileTypes: true }).find((d) => d.name === entry)!;
      } catch {
        continue;
      }
      if (dirent.isDirectory()) {
        stack.push(full);
      } else if (dirent.isFile()) {
        try {
          const text = readFileSync(full, 'utf8');
          for (const raw of text.split(/\r?\n/)) {
            if (raw.trim().length > 0) out.push(raw);
          }
        } catch {
          // skip unreadable files
        }
      }
    }
  }
  return out;
}

// Extract a leading ISO-ish timestamp from a line, e.g. 2026-12-02T16:04:37Z
function extractTimestamp(line: string): number | null {
  const m = line.match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z?/);
  if (!m) return null;
  const [_, y, mo, d, h, mi, s] = m;
  const ms = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));
  return Number.isFinite(ms) ? ms : null;
}

// Deterministic 32-bit FNV-1a hash of a string.
function hash32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// Deterministic laugh payload derived from the latest timestamped line.
function buildPayload(line: string): string {
  const h = hash32(line);
  const variants = [
    'Ha',
    'He',
    'Ho',
    'Hee',
    'Hah',
    'Hih',
    'Huh',
    'Hahaha',
  ];
  const pick = variants[h % variants.length];
  const count = 1 + (h % 5);
  const exclaim = h % 3 === 0 ? '!' : '?';
  return pick.repeat(count) + exclaim;
}

function main(): void {
  const dir = resolveInputDir();
  const lines = readLines(dir);

  let latest: { ts: number; line: string } | null = null;
  for (const line of lines) {
    const ts = extractTimestamp(line);
    if (ts === null) continue;
    if (latest === null || ts > latest.ts || (ts === latest.ts && line < latest.line)) {
      latest = { ts, line };
    }
  }

  const payload = latest ? buildPayload(latest.line) : 'Huh?';
  const result = JSON.stringify({
    input_dir: dir,
    latest_line: latest ? latest.line : null,
    latest_timestamp: latest ? latest.ts : null,
    laugh: payload,
  });

  if (!existsSync(OUTPUT_DIR)) mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(join(OUTPUT_DIR, 'result.json'), result + '\n', 'utf8');
}

main();
// revised in build pass 2: tightened output
