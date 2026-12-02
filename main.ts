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
  if (env && env.trim().length > 0) return env;
  return INPUT_DIR;
}

function readInputFile(filePath: string): string {
  return readFileSync(filePath, 'utf8');
}

function parseLines(text: string): string[] {
  return text.split(/\r?\n/);
}

function extractTimestamp(line: string): number | null {
  const m = line.match(/\[(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)\]/);
  if (!m) return null;
  const t = Date.parse(m[1]);
  return Number.isNaN(t) ? null : t;
}

function pickLatestLine(lines: string[]): string {
  let best: string | null = null;
  let bestTs = -Infinity;
  for (const line of lines) {
    const ts = extractTimestamp(line);
    if (ts === null) continue;
    if (ts >= bestTs) {
      bestTs = ts;
      best = line;
    }
  }
  return best ?? lines[lines.length - 1] ?? '';
}

function hashLine(line: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < line.length; i++) {
    h ^= line.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function buildPayload(latest: string): string {
  const h = hashLine(latest);
  const laugh = (parseInt(h.slice(0, 2), 16) % 5) + 1;
  return JSON.stringify({
    latest_line: latest,
    hash: h,
    laugh_count: laugh,
    message: `Late line found — big laugh #${laugh}!`,
  });
}

function main(): void {
  const dir = resolveInputDir();
  if (!existsSync(dir)) {
    mkdirSync(OUTPUT_DIR, { recursive: true });
    writeFileSync(join(OUTPUT_DIR, 'result.json'), buildPayload(''));
    return;
  }

  const entries = readdirSync(dir);
  const textFile = entries.find((f) => f.endsWith('.txt') || f.endsWith('.log'));
  const target = textFile ? join(dir, textFile) : join(dir, entries[0]);

  if (!existsSync(target)) {
    mkdirSync(OUTPUT_DIR, { recursive: true });
    writeFileSync(join(OUTPUT_DIR, 'result.json'), buildPayload(''));
    return;
  }

  const text = readInputFile(target);
  const lines = parseLines(text);
  const latest = pickLatestLine(lines);
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(join(OUTPUT_DIR, 'result.json'), buildPayload(latest));
}

main();
