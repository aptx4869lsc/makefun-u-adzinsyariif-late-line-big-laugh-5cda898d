#!/usr/bin/env node
// Late Line, Big Laugh — deterministic entrypoint.
// Reads a text file from the input directory, finds the latest timestamped
// line, and emits a deterministic "laugh" payload derived from that line.

import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUTPUT_DIR = '/output';

function resolveInputDir(): string {
  const candidates = [INPUT_DIR, '/input', process.cwd(), process.cwd() + '/input'];
  for (const c of candidates) {
    if (c && existsSync(c)) return resolve(c);
  }
  return resolve(INPUT_DIR);
}

function readLines(dir: string): string[] {
  let files: string[] = [];
  try {
    files = readdirSync(dir).filter((f) => /\.(txt|log|md|csv)$/i.test(f)).sort();
  } catch {
    files = [];
  }
  const lines: string[] = [];
  for (const f of files) {
    try {
      const text = readFileSync(join(dir, f), 'utf8');
      for (const raw of text.split(/\r?\n/)) {
        const t = raw.trim();
        if (t.length > 0) lines.push(t);
      }
    } catch {
      // skip unreadable files
    }
  }
  return lines;
}

// Extract a leading ISO-ish timestamp like 2026-12-02T16:04:37 or 2026-12-02 16:04:37
function tsOf(line: string): number | null {
  const m = line.match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  return Number.isNaN(dt.getTime()) ? null : dt.getTime();
}

function pickLateLine(lines: string[]): string {
  let best: string | null = null;
  let bestTs = -Infinity;
  for (const line of lines) {
    const ts = tsOf(line);
    const key = ts ?? -Infinity;
    if (key > bestTs || (key === bestTs && (best === null || line < best))) {
      bestTs = key;
      best = line;
    }
  }
  return best ?? lines[0] ?? '';
}

// FNV-1a 32-bit hash for deterministic derivation
function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function main(): void {
  const dir = resolveInputDir();
  const lines = readLines(dir);
  const late = pickLateLine(lines);
  const hash = fnv1a(late || '(no input)');
  const laugh = 'HA'.repeat(1 + (hash % 8));
  const payload = JSON.stringify({
    late_line: late,
    hash: hash.toString(16).padStart(8, '0'),
    laugh,
    deterministic: true,
  });

  try {
    mkdirSync(OUTPUT_DIR, { recursive: true });
    writeFileSync(join(OUTPUT_DIR, 'result.json'), payload + '\n', 'utf8');
  } catch {
    // output dir may be absent in some local runs; still print
  }
  process.stdout.write(payload + '\n');
}

main();
