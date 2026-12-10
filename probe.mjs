import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { countText } = require('./main.ts');

const size = Math.floor(5.3 * 1024 * 1024);
const buf = Buffer.allocUnsafe(size);
let seed = 0x2f6e2b1;
for (let i = 0; i < size; i++) {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  const r = seed % 100;
  if (r < 12) buf[i] = 10;
  else if (r < 14) buf[i] = 13;
  else buf[i] = 0x20 + (seed % 95);
}

const VOWEL = new Uint8Array(256);
for (const c of 'aeiouAEIOU') VOWEL[c.charCodeAt(0)] = 1;
const PAIR = new Uint8Array(65536);
const PLUS_ONE = new Uint8Array(256);
for (let i = 0; i < 256; i++) PLUS_ONE[i] = VOWEL[i] + 1;
for (let hi = 0; hi < 256; hi++) PAIR.set(VOWEL[hi] === 1 ? PLUS_ONE : VOWEL, hi << 8);

function passA2(b) {
  let v = 0;
  const words = new Uint16Array(b.buffer, b.byteOffset, b.length >> 1);
  const n = words.length;
  let k = 0;
  while (k + 1 < n) { v += PAIR[words[k]] + PAIR[words[k + 1]]; k += 2; }
  if (k < n) v += PAIR[words[k]];
  if ((b.length & 1) === 1) v += VOWEL[b[b.length - 1]];
  return v;
}

function passA1(b) {
  let v = 0;
  const words = new Uint16Array(b.buffer, b.byteOffset, b.length >> 1);
  for (let k = 0; k < words.length; k++) v += PAIR[words[k]];
  if ((b.length & 1) === 1) v += VOWEL[b[b.length - 1]];
  return v;
}

function passB(b) {
  const len = b.length;
  let lines = 0, pos = 0;
  for (;;) {
    const lf = b.indexOf(10, pos);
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

// pass B variant: count LFs natively, then separately track vowel-free lines
function passBidx(b) { return b.indexOf(10, 0) < 0 ? -1 : 0; }

function timeIt(fn, rounds = 40) {
  let best = Infinity, out;
  for (let i = 0; i < rounds; i++) {
    const c0 = process.cpuUsage();
    out = fn(buf);
    const c1 = process.cpuUsage(c0);
    const ms = (c1.user + c1.system) / 1000;
    if (ms < best) best = ms;
  }
  return [+best.toFixed(3), out];
}

console.log('passA_2per :', timeIt(passA2));
console.log('passA_1per :', timeIt(passA1));
console.log('passB      :', timeIt(passB));
console.log('full new   :', timeIt(countText));

// how many indexOf calls, and what does a bare indexOf sweep cost?
let lfs = 0;
for (let i = 0; i < size; i++) if (buf[i] === 10) lfs++;
console.log('LF count   :', lfs);

// a single native scan pattern: indexOf per LF vs one byte loop
function lfSweep(b) {
  let n = 0, pos = 0;
  for (;;) { const lf = b.indexOf(10, pos); if (lf < 0) break; n++; pos = lf + 1; }
  return n;
}
console.log('lfSweep    :', timeIt(lfSweep));

function byteSweep(b) {
  let n = 0;
  for (let i = 0; i < b.length; i++) if (b[i] === 10) n++;
  return n;
}
console.log('byteSweep  :', timeIt(byteSweep));
