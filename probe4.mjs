import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const oldCount = require('./bench-old.cjs').countText;
const newCount = require('./main.ts').countText;

const TARGET = Math.ceil(5.3 * 1024 * 1024);

function gen(every) {
  // uniform printable ASCII, one LF every `every` bytes on average
  const buf = Buffer.allocUnsafe(TARGET);
  let seed = 0x2f6e2b1;
  const p = Math.max(1, Math.round(10000 / every));
  for (let i = 0; i < TARGET; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    buf[i] = seed % 10000 < p ? 10 : 0x20 + (seed % 95);
  }
  return buf;
}

function best(fn, buf, rounds = 25) {
  let b = Infinity, out;
  for (let i = 0; i < rounds; i++) {
    const c0 = process.cpuUsage();
    out = fn(buf);
    const c1 = process.cpuUsage(c0);
    const ms = (c1.user + c1.system) / 1000;
    if (ms < b) b = ms;
  }
  return [b, out];
}

// bytes actually inspected by pass B: min(first vowel, line length) per line
const VOWEL = new Uint8Array(256);
for (const c of 'aeiouAEIOU') VOWEL[c.charCodeAt(0)] = 1;
function scannedBytes(b) {
  let n = 0, pos = 0;
  for (let i = 0; i < b.length; i++) {
    if (b[i] === 10 || VOWEL[b[i]] === 1) { n++; pos = 0; }
  }
  return n;
}

for (const every of [200, 80, 41, 20, 12, 8, 4]) {
  const buf = gen(every);
  const a0 = oldCount(buf);
  const a1 = newCount(buf);
  if (a0[0] !== a1[0] || a0[1] !== a1[1]) throw new Error('disagree at every=' + every);
  let lfs = 0;
  for (let i = 0; i < buf.length; i++) if (buf[i] === 10) lfs++;
  for (let i = 0; i < 8; i++) { oldCount(buf); newCount(buf); }
  const [mo] = best(oldCount, buf);
  const [mn] = best(newCount, buf);
  console.log(
    'avg line ' + String(every).padStart(4) + ' B' +
      '  LF=' + String(lfs).padStart(7) +
      '  old=' + mo.toFixed(2).padStart(6) + 'ms' +
      '  new=' + mn.toFixed(2).padStart(6) + 'ms' +
      '  ' + (mo / mn).toFixed(2) + 'x'
  );
}
