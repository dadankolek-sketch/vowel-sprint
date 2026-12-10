import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const oldCount = require('./bench-old.cjs').countText;
const newCount = require('./main.ts').countText;

const size = Math.floor(5.3 * 1024 * 1024);

// gen(lfPercent): printable ASCII, LF every ~(100/lfPercent) bytes, a few CR
function gen(lfPercent) {
  const buf = Buffer.allocUnsafe(size);
  let seed = 0x2f6e2b1;
  for (let i = 0; i < size; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const r = seed % 10000;
    if (r < lfPercent) buf[i] = 10;
    else buf[i] = 0x20 + (seed % 95);
  }
  return buf;
}

function timeIt(fn, buf, rounds) {
  let best = Infinity, out;
  for (let i = 0; i < rounds; i++) {
    const c0 = process.cpuUsage();
    out = fn(buf);
    const c1 = process.cpuUsage(c0);
    const ms = (c1.user + c1.system) / 1000;
    if (ms < best) best = ms;
  }
  return [best, out];
}

const rounds = Number(process.argv[2] || 40);
const cases = [
  ['practice-like 2.45% LF', gen(245)],
  ['dense 12% LF', gen(1200)],
  ['prose 1.2% LF', gen(120)],
];

for (const [label, buf] of cases) {
  let lfs = 0;
  for (let i = 0; i < buf.length; i++) if (buf[i] === 10) lfs++;
  const a0 = oldCount(buf);
  const a1 = newCount(buf);
  if (a0[0] !== a1[0] || a0[1] !== a1[1]) {
    throw new Error(label + ' disagree: old=' + JSON.stringify(a0) + ' new=' + JSON.stringify(a1));
  }
  let bestOld = Infinity, bestNew = Infinity;
  for (let i = 0; i < rounds; i++) {
    const [mo] = timeIt(oldCount, buf, 1);
    const [mn] = timeIt(newCount, buf, 1);
    if (mo < bestOld) bestOld = mo;
    if (mn < bestNew) bestNew = mn;
  }
  console.log(
    label +
      ' | LF=' + lfs +
      ' | answer=' + JSON.stringify(a1) +
      ' | old=' + bestOld.toFixed(3) + 'ms' +
      ' | new=' + bestNew.toFixed(3) + 'ms' +
      ' | ' + (bestOld / bestNew).toFixed(2) + 'x'
  );
}
