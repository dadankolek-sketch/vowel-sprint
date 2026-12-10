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

// one pass over the bytes: no decoding, no regex, no line splitting
function countText(buf: any): number[] {
  const table = VOWEL;
  const len = buf.length;
  let vowels = 0;
  let noVowelLines = 0;
  let hasVowel = 0;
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
