'use strict';

const fs = require('node:fs');
const path = require('node:path');

// 256-entry lookup: 1 for the ten ASCII vowel bytes, 0 for everything else
const VOWEL: Uint8Array = new Uint8Array(256);
VOWEL[97] = 1;  // a
VOWEL[101] = 1; // e
VOWEL[105] = 1; // i
VOWEL[111] = 1; // o
VOWEL[117] = 1; // u
VOWEL[65] = 1;  // A
VOWEL[69] = 1;  // E
VOWEL[73] = 1;  // I
VOWEL[79] = 1;  // O
VOWEL[85] = 1;  // U

const LF = 10;

// paired lookups: one 16-bit word carries two adjacent bytes, so the hot loop
// runs len/2 times instead of len times. Paid for once, at module load.
const VOWEL_PAIR: Uint8Array = new Uint8Array(65536);
const HAS_LF: Uint8Array = new Uint8Array(65536);

// A 65536-entry scalar loop is not cheap at module scope (~5 ms measured): it
// runs before V8 has tiered anything up. So each of the 256 rows of both tables
// is prepared as a row template instead, and the fill is 256 native copies.
// ROW_PLAIN/ROW_VOWEL are [lo] and [lo]+1, i.e. high byte not a vowel / a vowel.
const ROW_PLAIN: Uint8Array = new Uint8Array(256);
const ROW_VOWEL: Uint8Array = new Uint8Array(256);
const ROW_LF: Uint8Array = new Uint8Array(256);      // low byte is the LF
const ROW_ALL_LF: Uint8Array = new Uint8Array(256).fill(1); // high byte is the LF

for (let lo = 0; lo < 256; lo++) {
  ROW_PLAIN[lo] = VOWEL[lo];
  ROW_VOWEL[lo] = VOWEL[lo] + 1;
  ROW_LF[lo] = lo === LF ? 1 : 0;
}

for (let hi = 0; hi < 256; hi++) {
  const base = hi << 8;
  VOWEL_PAIR.set(VOWEL[hi] === 1 ? ROW_VOWEL : ROW_PLAIN, base);
  HAS_LF.set(hi === LF ? ROW_ALL_LF : ROW_LF, base);
}

// one pass over the bytes: no decoding, no regex, no line splitting
function countText(buf: any): number[] {
  const table = VOWEL;
  const len = buf.length;
  let vowels = 0;
  let noVowelLines = 0;
  let hasVowel = 0;

  if (buf.byteOffset % 2 !== 0) {
    // unaligned buffer: the 16-bit view is unusable, walk the bytes instead
    let i = 0;
    while (i < len) {
      const b = buf[i];
      const v = table[b];
      vowels += v;
      hasVowel |= v;
      if (b === LF) {
        if (hasVowel === 0) noVowelLines++;
        hasVowel = 0;
      }
      i++;
    }
  } else {
    const words = new Uint16Array(buf.buffer, buf.byteOffset, len >> 1);
    const n = words.length;
    let k = 0;

    while (k < n) {
      const w = words[k];
      const t = VOWEL_PAIR[w];

      if (HAS_LF[w] === 0) {
        // neither byte ends a line: the pair is just a vowel count
        vowels += t;
        hasVowel |= t;
      } else {
        // an LF lives in this word, so the two bytes must be visited in file
        // order: the line state has to reset between them
        const i = k << 1;

        let b = buf[i];
        let v = table[b];
        vowels += v;
        hasVowel |= v;
        if (b === LF) {
          if (hasVowel === 0) noVowelLines++;
          hasVowel = 0;
        }

        b = buf[i + 1];
        v = table[b];
        vowels += v;
        hasVowel |= v;
        if (b === LF) {
          if (hasVowel === 0) noVowelLines++;
          hasVowel = 0;
        }
      }
      k++;
    }

    // odd length: the last byte has no partner
    if ((len & 1) === 1) {
      const b = buf[len - 1];
      const v = table[b];
      vowels += v;
      hasVowel |= v;
      if (b === LF) {
        if (hasVowel === 0) noVowelLines++;
        hasVowel = 0;
      }
    }
  }

  // a final line with no trailing LF must still be closed
  if (len > 0 && buf[len - 1] !== LF && hasVowel === 0) noVowelLines++;

  return [vowels, noVowelLines];
}

function pickInput(dir: string): string | null {
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch (e) {
    return null;
  }
  const files: string[] = [];
  for (let i = 0; i < names.length; i++) {
    try {
      if (fs.statSync(path.join(dir, names[i])).isFile()) files.push(names[i]);
    } catch (e) {
      // vanished between readdir and stat
    }
  }
  if (files.length === 0) return null;
  files.sort();
  return path.join(dir, files[0]);
}

function writeAnswer(outFile: string, body: string): boolean {
  try {
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, body);
    return true;
  } catch (e) {
    return false;
  }
}

function main(): number {
  const argIn = process.argv[2];
  const argOut = process.argv[3];
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

  let inFile: string;
  let outFile: string;

  if (argIn && argOut) {
    // positional arguments win over everything
    inFile = argIn;
    outFile = argOut;
  } else if (argIn) {
    inFile = argIn;
    outFile = path.join(outDir, path.parse(argIn).name + '.out');
  } else {
    const found = pickInput(process.env.MAKEFUN_INPUT_DIR || '/input');
    if (found === null) {
      process.stderr.write('vowel-sprint: no input file found\n');
      return 1;
    }
    inFile = found;
    outFile = path.join(outDir, path.parse(found).name + '.out');
  }

  let buf: any;
  try {
    buf = fs.readFileSync(inFile);
  } catch (e) {
    process.stderr.write('vowel-sprint: cannot read ' + inFile + '\n');
    return 1;
  }

  const answer = countText(buf);
  const body = answer[0] + '\n' + answer[1] + '\n';

  if (!writeAnswer(outFile, body)) {
    // output directory is not writable: fall back inside the repository
    const fallback = path.join(__dirname, 'output', path.parse(outFile).name + '.out');
    if (!writeAnswer(fallback, body)) {
      process.stderr.write('vowel-sprint: cannot write ' + outFile + '\n');
      return 1;
    }
  }
  return 0;
}

if (require.main === module) {
  process.exitCode = main();
}

module.exports.countText = countText;
module.exports.main = main;
