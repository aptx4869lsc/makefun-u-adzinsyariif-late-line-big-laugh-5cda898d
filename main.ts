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
    if (dir && existsSync(dir)) return dir;
  }
  return INPUT_DIR;
}

function readTextFile(filePath: string): string {
  const buf = readFileSync(filePath);
  let text = buf.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return text;
}

function listTextFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    let entries: string[] = [];
    try { entries = readdirSync(d); } catch { return; }
    for (const name of entries) {
      const full = join(d, name);
      let st: { isDirectory(): boolean } | null = null;
      try { st = require('node:fs').statSync(full); } catch { st = null; }
      if (st && st.isDirectory()) walk(full);
      else if (/\.(txt|log|md|csv|jsonl?)$/i.test(name)) out.push(full);
    }
  };
  walk(dir);
  return out.sort();
}

const TS_RE = /(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?/;

function parseLine(line: string): { ts: string; rest: string } | null {
  const m = line.match(TS_RE);
  if (!m) return null;
  const ts = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7] || 'Z'}`;
  return { ts, rest: line.slice(m.index! + m[0].length).trim() };
}

function pickLatest(files: string[]): { file: string; ts: string; rest: string } | null {
  let best: { file: string; ts: string; rest: string } | null = null;
  for (const file of files) {
    let text = '';
    try { text = readTextFile(file); } catch { continue; }
    const lines = text.split(/\r?\n/);
    for (const raw of lines) {
      const p = parseLine(raw);
      if (!p) continue;
      if (!best || p.ts > best.ts || (p.ts === best.ts && file > best.file)) {
        best = { file, ts: p.ts, rest: p.rest };
      }
    }
  }
  return best;
}

function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function buildPayload(best: { file: string; ts: string; rest: string }): string {
  const seed = best.ts + '|' + best.rest + '|' + best.file;
  const h = hash32(seed);
  const variants = [
    'Ha',
    'Heh',
    'LOL',
    'ROFL',
    'teehee',
    'snort',
    'bahaha',
    'kek',
    'pratfall',
    'wheeze',
  ];
  const v1 = variants[h % variants.length];
  const v2 = variants[Math.floor(h / 7) % variants.length];
  const intensity = (h >>> 8) % 5;
  const line = best.rest || '(empty line)';
  return JSON.stringify({
    entry: 'Late Line, Big Laugh',
    latest_ts: best.ts,
    source_file: best.file,
    line: line,
    laugh: v1,
    echo: v2,
    intensity: intensity,
    checksum: (h >>> 0).toString(16).padStart(8, '0'),
  });
}

function main(): void {
  const dir = resolveInputDir();
  const files = listTextFiles(dir);
  const best = pickLatest(files);
  if (!best) {
    const payload = JSON.stringify({
      entry: 'Late Line, Big Laugh',
      latest_ts: null,
      source_file: null,
      line: '',
      laugh: 'Ha',
      echo: 'Ha',
      intensity: 0,
      checksum: '00000000',
    });
    mkdirSync(OUTPUT_DIR, { recursive: true });
    writeFileSync(join(OUTPUT_DIR, 'result.json'), payload + '\n');
    return;
  }
  const payload = buildPayload(best);
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(join(OUTPUT_DIR, 'result.json'), payload + '\n');
}

main();
