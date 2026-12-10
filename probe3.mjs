import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { countText } = require('./main.ts');

const TARGET = Math.ceil(5.3 * 1024 * 1024);
const src = fs.readFileSync(
  '/home/ubuntu/mf/kit-vow/u-neon-autonomous-vowel-counter-sprint-fastest-node-c2ed2faa-kit/examples/input/p1-practice.in'
);
const parts = [];
let total = 0;
while (total < TARGET) { parts.push(src); total += src.length; }
const buf = Buffer.concat(parts).subarray(0, TARGET);

const VOWEL = new Uint8Array(256);
for (const c of 'aeiouAEIOU') VOWEL[c.charCodeAt(0)] = 1;
const PAIR = new Uint8Array(65536);
const PLUS = new Uint8Array(256);
for (let i = 0; i < 256; i++) PLUS[i] = VOWEL[i] + 1;
for (let hi = 0; hi < 256; hi++) PAIR.set(VOWEL[hi] === 1 ? PLUS : VOWEL, hi << 8);

function passA(b) {
  let v = 0;
  const words = new Uint16Array(b.buffer, b.byteOffset, b.length >> 1);
  const n = words.length;
  let k = 0;
  while (k + 1 < n) { v += PAIR[words[k]] + PAIR[words[k + 1]]; k += 2; }
  if (k < n) v += PAIR[words[k]];
  if ((b.length & 1) === 1) v += VOWEL[b[b.length - 1]];
  return v;
}

function passB(b) {
  const len = b.length;
  let lines = 0, pos = 0, calls = 0;
  for (;;) {
    const lf = b.indexOf(10, pos); calls++;
    if (lf < 0) break;
    let clean = 1;
    for (let i = pos; i < lf; i++) if (VOWEL[b[i]] === 1) { clean = 0; break; }
    lines += clean;
    pos = lf + 1;
  }
  if (pos < len) {
    let clean = 1;
    for (let i = pos; i < len; i++) if (VOWEL[b[i]] === 1) { clean = 0; break; }
    lines += clean;
  }
  return lines;
}

function best(fn, rounds = 60) {
  let b = Infinity, out;
  for (let i = 0; i < rounds; i++) {
    const c0 = process.cpuUsage();
    out = fn(buf);
    const c1 = process.cpuUsage(c0);
    const ms = (c1.user + c1.system) / 1000;
    if (ms < b) b = ms;
  }
  return [b.toFixed(3), out];
}

console.log('buffer len', buf.length, 'byteOffset', buf.byteOffset, 'LF', 136408);
console.log('passA   ', best(passA));
console.log('passB   ', best(passB));
console.log('full    ', best(countText));

// how much of passB is the indexOf call itself? measure a pure LF sweep
function sweep(b) { let n = 0, pos = 0; for (;;) { const lf = b.indexOf(10, pos); if (lf < 0) break; n++; pos = lf + 1; } return n; }
console.log('lfSweep ', best(sweep));

// and the same line logic driven by one byte loop instead of indexOf
function passBbyte(b) {
  const len = b.length;
  let lines = 0, clean = 1;
  for (let i = 0; i < len; i++) {
    const x = b[i];
    if (x === 10) { lines += clean; clean = 1; }
    else if (VOWEL[x] === 1) clean = 0;
  }
  if (b[len - 1] !== 10) lines += clean;
  return lines;
}
console.log('passBbyte', best(passBbyte));
