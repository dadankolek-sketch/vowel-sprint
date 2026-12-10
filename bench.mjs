import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);

const oldCount = require('./bench-old.cjs').countText;
const newCount = require('./main.ts').countText;

const TARGET = Math.ceil(5.3 * 1024 * 1024);

// real text: the public practice input, repeated up to 5.3 MB
const src = fs.readFileSync(
  '/home/ubuntu/mf/kit-vow/u-neon-autonomous-vowel-counter-sprint-fastest-node-c2ed2faa-kit/examples/input/p1-practice.in'
);
const parts = [];
let total = 0;
while (total < TARGET) {
  parts.push(src);
  total += src.length;
}
const real = Buffer.concat(parts).subarray(0, TARGET);

// synthetic: printable ASCII with 12% LF, i.e. one newline every 8 bytes
const dense = Buffer.allocUnsafe(TARGET);
{
  let seed = 0x2f6e2b1;
  for (let i = 0; i < TARGET; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const r = seed % 100;
    if (r < 12) dense[i] = 10;
    else if (r < 14) dense[i] = 13;
    else dense[i] = 0x20 + (seed % 95);
  }
}

function lfCount(b) {
  let n = 0;
  for (let i = 0; i < b.length; i++) if (b[i] === 10) n++;
  return n;
}

function once(fn, buf) {
  const c0 = process.cpuUsage();
  const out = fn(buf);
  const c1 = process.cpuUsage(c0);
  return [(c1.user + c1.system) / 1000, out];
}

const ROUNDS = Number(process.argv[2] || 60);

for (const [label, buf] of [
  ['real text (practice, repeated)', real],
  ['synthetic 12% LF', dense],
]) {
  const a0 = oldCount(buf);
  const a1 = newCount(buf);
  if (a0[0] !== a1[0] || a0[1] !== a1[1]) {
    throw new Error(label + ': disagree old=' + JSON.stringify(a0) + ' new=' + JSON.stringify(a1));
  }
  let bestOld = Infinity;
  let bestNew = Infinity;
  for (let i = 0; i < ROUNDS; i++) {
    // interleaved, so neither shape gets a friendlier CPU window
    const [mo] = once(oldCount, buf);
    const [mn] = once(newCount, buf);
    if (mo < bestOld) bestOld = mo;
    if (mn < bestNew) bestNew = mn;
  }
  console.log(
    label.padEnd(32) +
      ' bytes=' + buf.length +
      ' LF=' + lfCount(buf) +
      '\n  old=' + bestOld.toFixed(2) + ' ms/call' +
      '  new=' + bestNew.toFixed(2) + ' ms/call' +
      '  ratio=' + (bestOld / bestNew).toFixed(2) + 'x' +
      '  answer=' + JSON.stringify(a1)
  );
}
