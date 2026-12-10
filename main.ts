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

// One 64 KiB table, not two: VOWEL_PAIR[word] is the vowel count (0, 1 or 2) of
// the two bytes packed into that 16-bit word. A second 64 KiB table does not fit
// in L1, so each extra table read costs more than the branch it would save.
const VOWEL_PAIR: Uint8Array = new Uint8Array(65536);

// The ten vowel bytes, in the same order the VOWEL table was filled.
const VOWEL_BYTES: number[] = [97, 101, 105, 111, 117, 65, 69, 73, 79, 85];

// Sparse build: 10 row fills plus 2560 increments instead of 65536 stores. An
// entry is [high byte is a vowel] + [low byte is a vowel], which is exactly what
// the dense double loop writes, so the two builds are byte-for-byte identical.
for (let i = 0; i < 10; i++) {
  const v = VOWEL_BYTES[i];
  // every pair whose high byte is v: 256 entries, one native fill each
  VOWEL_PAIR.fill(1, v << 8, (v + 1) << 8);
}
for (let i = 0; i < 10; i++) {
  const v = VOWEL_BYTES[i];
  // every pair whose low byte is v: add the low byte's own vowel to the row
  for (let hi = 0; hi < 256; hi++) VOWEL_PAIR[(hi << 8) | v] += 1;
}

function countText(buf: any): number[] {
  const len = buf.length;
  let vowels = 0;

  // Pass A: total vowels, no branch per pair. Two words per iteration halve the
  // loop overhead; nothing about line structure is tracked here.
  if (len >= 2 && (buf.byteOffset & 1) === 0) {
    const words = new Uint16Array(buf.buffer, buf.byteOffset, len >> 1);
    const n = words.length;
    let k = 0;

    while (k + 1 < n) {
      vowels += VOWEL_PAIR[words[k]] + VOWEL_PAIR[words[k + 1]];
      k += 2;
    }
    if (k < n) vowels += VOWEL_PAIR[words[k]];

    // odd length: the final byte has no partner word
    if ((len & 1) === 1) vowels += VOWEL[buf[len - 1]];
  } else {
    // odd byteOffset (or too short for a 16-bit view): walk the bytes instead
    for (let i = 0; i < len; i++) vowels += VOWEL[buf[i]];
  }

  // Pass B: lines holding no vowel, walked with the native scanner. Only the
  // bytes of each line are touched, and the scan stops at the first vowel.
  let noVowelLines = 0;
  let pos = 0;

  for (;;) {
    const lf = buf.indexOf(LF, pos);
    if (lf < 0) break;

    let clean = 1;
    for (let i = pos; i < lf; i++) {
      if (VOWEL[buf[i]] === 1) {
        clean = 0;
        break;
      }
    }
    noVowelLines += clean;
    pos = lf + 1;
  }

  // a final line with no LF after it is still a line; a buffer ending in LF
  // leaves pos === len and adds nothing
  if (pos < len) {
    let clean = 1;
    for (let i = pos; i < len; i++) {
      if (VOWEL[buf[i]] === 1) {
        clean = 0;
        break;
      }
    }
    noVowelLines += clean;
  }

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

  // Read into an unpooled buffer: Buffer.allocUnsafeSlow has byteOffset 0, so
  // the 16-bit view in countText is always aligned. A pooled buffer can sit at
  // an odd offset and force the byte fallback for every byte of the file.
  let buf: any;
  let fd = -1;
  try {
    fd = fs.openSync(inFile, 'r');
    const size = fs.fstatSync(fd).size;
    buf = Buffer.allocUnsafeSlow(size);
    let off = 0;
    while (off < size) {
      const n = fs.readSync(fd, buf, off, size - off, off);
      if (n === 0) break; // file shrank under us: stop rather than spin
      off += n;
    }
    fs.closeSync(fd);
    fd = -1;
  } catch (e) {
    if (fd >= 0) {
      try {
        fs.closeSync(fd);
      } catch (e2) {
        // the error that brought us here is the one worth reporting
      }
    }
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
