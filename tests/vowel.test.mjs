import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import ts from '../main.ts';

const { countText, main } = ts;

const VOWELS = 'aeiouAEIOU';

function count(buf) {
  return countText(buf);
}

// plain, obviously-correct reference: decode to latin1 (1 byte = 1 char), split on LF
function reference(buf) {
  const s = buf.toString('latin1');
  let vowels = 0;
  for (let i = 0; i < s.length; i++) if (VOWELS.includes(s[i])) vowels++;
  const lines = s.split('\n');
  if (s.endsWith('\n')) lines.pop();
  let noVowelLines = 0;
  for (const line of lines) {
    let has = false;
    for (let i = 0; i < line.length; i++) if (VOWELS.includes(line[i])) { has = true; break; }
    if (!has) noVowelLines++;
  }
  return [vowels, noVowelLines];
}

test('hello\\nworld -> 3 vowels, 0 vowel-free lines', () => {
  assert.deepStrictEqual(count(Buffer.from('hello\nworld')), [3, 0]);
});

test('rhythm\\nsky -> no vowels at all', () => {
  assert.deepStrictEqual(count(Buffer.from('rhythm\nsky')), [0, 2]);
});

test('y is not a vowel', () => {
  assert.deepStrictEqual(count(Buffer.from('yyyy\nmyth\ngypsy')), [0, 3]);
});

test('single line with no LF', () => {
  assert.deepStrictEqual(count(Buffer.from('banana')), [3, 0]);
  assert.deepStrictEqual(count(Buffer.from('prsnt')), [0, 1]);
});

test('trailing LF ends the last line and starts no new one', () => {
  assert.deepStrictEqual(count(Buffer.from('hello\nworld\n')), [3, 0]);
  assert.deepStrictEqual(count(Buffer.from('bcd\n\n')), [0, 2]);
  assert.deepStrictEqual(count(Buffer.from('only\n')), [1, 0]);
});

test('a single trailing LF on an empty-vowel line is not a third line', () => {
  assert.deepStrictEqual(count(Buffer.from('aeiou\n')), [5, 0]);
  // two LFs: line 1 = "aeiou", line 2 = "" (vowel-free), no third line
  assert.deepStrictEqual(count(Buffer.from('aeiou\n\n')), [5, 1]);
});

test('empty lines count as vowel-free', () => {
  assert.deepStrictEqual(count(Buffer.from('\n\n\n')), [0, 3]);
  assert.deepStrictEqual(count(Buffer.from('the\n\nend')), [2, 1]);
  assert.deepStrictEqual(count(Buffer.from('\nhello\n')), [2, 1]);
});

test('a lone CR inside a line does not end it', () => {
  // one line "ab\rcd" -> 1 vowel, 0 vowel-free
  assert.deepStrictEqual(count(Buffer.from('ab\rcd')), [1, 0]);
  // CR only, no LF: still a single line that holds no vowel -> 1
  assert.deepStrictEqual(count(Buffer.from('\r\r')), [0, 1]);
});

test('CRLF ends a line and the CR stays in the line', () => {
  // "hello\r\nworld\r\n" -> two lines, both with vowels
  assert.deepStrictEqual(count(Buffer.from('hello\r\nworld\r\n')), [3, 0]);
  // a CR is not a vowel, so "x\r" is still vowel-free
  assert.deepStrictEqual(count(Buffer.from('x\r\ny\r')), [0, 2]);
  // CRLF does not create a phantom final line
  assert.deepStrictEqual(count(Buffer.from('ab\r\n')), [1, 0]);
});

test('byte order mark at the start is not a vowel and not a line break', () => {
  const bom = Buffer.from([0xef, 0xbb, 0xbf]);
  assert.deepStrictEqual(count(Buffer.concat([bom, Buffer.from('hello')])), [2, 0]);
  assert.deepStrictEqual(count(Buffer.concat([bom, Buffer.from('rhythm')])), [0, 1]);
});

test('accented and non-ASCII vowels are not counted', () => {
  // pure non-ASCII "vowels": é ü å in UTF-8, fullwidth A/E, Greek alpha, Cyrillic a
  const pure = 'éüå\nＡＥ\nα\nа';
  assert.deepStrictEqual(count(Buffer.from(pure, 'utf8')), [0, 4]);

  // mixed: only the ASCII letters inside those words count
  // "café" -> a | "über" -> e | "råd", fullwidth, Greek, Cyrillic -> none
  const text = 'café\nüber\nråd\nＡＥ\nα\nа';
  assert.deepStrictEqual(count(Buffer.from(text, 'utf8')), [2, 4]);
});

test('upper-case vowels are counted', () => {
  assert.deepStrictEqual(count(Buffer.from('AEIOU')), [5, 0]);
  assert.deepStrictEqual(count(Buffer.from('AEIOUaeiou')), [10, 0]);
  assert.deepStrictEqual(count(Buffer.from('HELLO\nWORLD')), [3, 0]);
});

test('JSON lines and prose mix', () => {
  const text = '{"a":1,"b":"xyz"}\n{"k":"vwl"}\n';
  assert.deepStrictEqual(count(Buffer.from(text)), reference(Buffer.from(text)));
});

test('5 MB of random printable ASCII matches the reference implementation', () => {
  const size = 5 * 1024 * 1024;
  const buf = Buffer.allocUnsafe(size);
  let seed = 0x2f6e2b1;
  for (let i = 0; i < size; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const r = seed % 100;
    if (r < 12) buf[i] = 10;                       // LF
    else if (r < 14) buf[i] = 13;                  // CR
    else buf[i] = 0x20 + (seed % 95);              // printable ASCII
  }
  const got = count(buf);
  const want = reference(buf);
  assert.deepStrictEqual(got, want);
  assert.ok(got[0] > 0 && got[1] > 0);
});

test('5 MB with a stray final LF is handled identically', () => {
  const size = 5 * 1024 * 1024;
  const buf = Buffer.allocUnsafe(size);
  let seed = 12345;
  for (let i = 0; i < size; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    buf[i] = seed % 7 === 0 ? 10 : 0x61 + (seed % 26);
  }
  buf[size - 1] = 10;
  assert.deepStrictEqual(count(buf), reference(buf));
});

test('positional arguments win over the directory environment', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vowel-args-'));
  const inFile = path.join(tmp, 'case1.in');
  const outFile = path.join(tmp, 'case1.out');
  fs.writeFileSync(inFile, 'hello\nworld');

  const savedArgv = process.argv.slice();
  const savedIn = process.env.MAKEFUN_INPUT_DIR;
  const savedOut = process.env.MAKEFUN_OUTPUT_DIR;
  try {
    process.env.MAKEFUN_INPUT_DIR = path.join(tmp, 'does-not-exist');
    process.argv[2] = inFile;
    process.argv[3] = outFile;
    assert.strictEqual(main(), 0);
  } finally {
    process.argv = savedArgv;
    process.env.MAKEFUN_INPUT_DIR = savedIn;
    process.env.MAKEFUN_OUTPUT_DIR = savedOut;
  }
  assert.strictEqual(fs.readFileSync(outFile, 'utf8'), '3\n0\n');
});

test('directory mode reads the only file and writes <stem>.out', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vowel-dir-'));
  const inDir = path.join(tmp, 'in');
  const outDir = path.join(tmp, 'nested', 'out');
  fs.mkdirSync(inDir, { recursive: true });
  fs.writeFileSync(path.join(inDir, 'f01.in'), 'rhythm\nsky\n');

  const savedArgv = process.argv.slice();
  const savedIn = process.env.MAKEFUN_INPUT_DIR;
  const savedOut = process.env.MAKEFUN_OUTPUT_DIR;
  try {
    process.argv[2] = undefined;
    process.argv[3] = undefined;
    process.env.MAKEFUN_INPUT_DIR = inDir;
    process.env.MAKEFUN_OUTPUT_DIR = outDir;
    assert.strictEqual(main(), 0);
  } finally {
    process.argv = savedArgv;
    process.env.MAKEFUN_INPUT_DIR = savedIn;
    process.env.MAKEFUN_OUTPUT_DIR = savedOut;
  }
  assert.strictEqual(fs.readFileSync(path.join(outDir, 'f01.out'), 'utf8'), '0\n2\n');
});

test('missing input file exits non-zero with a stderr message', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vowel-empty-'));
  const inDir = path.join(tmp, 'in');
  fs.mkdirSync(inDir, { recursive: true });

  const savedArgv = process.argv.slice();
  const savedIn = process.env.MAKEFUN_INPUT_DIR;
  const savedErr = process.stderr.write;
  let errText = '';
  try {
    process.argv[2] = undefined;
    process.argv[3] = undefined;
    process.env.MAKEFUN_INPUT_DIR = inDir;
    process.stderr.write = (chunk) => { errText += chunk; return true; };
    assert.notStrictEqual(main(), 0);
  } finally {
    process.argv = savedArgv;
    process.env.MAKEFUN_INPUT_DIR = savedIn;
    process.stderr.write = savedErr;
  }
  assert.match(errText, /no input file/i);
});

test('16-bit path and byte path agree on odd-length buffers with LFs at even and odd offsets', () => {
  // the two code paths are selected by alignment of the backing store:
  // a fresh Buffer.alloc starts at byteOffset 0 (16-bit path), a subarray(1)
  // view sits at byteOffset 1 (byte fallback). Same bytes, both paths run.
  function bothPaths(bytes) {
    const aligned = Buffer.alloc(bytes.length);
    bytes.copy(aligned);
    assert.strictEqual(aligned.byteOffset % 2, 0, 'aligned copy must hit the 16-bit path');

    const base = Buffer.alloc(bytes.length + 1);
    bytes.copy(base, 1, 0, bytes.length);
    const unaligned = base.subarray(1, 1 + bytes.length);
    assert.strictEqual(unaligned.byteOffset % 2, 1, 'subarray(1) must hit the byte path');
    assert.strictEqual(unaligned.length, bytes.length);

    return [count(aligned), count(unaligned), reference(bytes)];
  }

  // hand-built odd-length fixture: LFs land on 2, 4, 7, 9, 13, 15
  const bytes = Buffer.from('ab\nc\nde\nf\nghi\nj\nk', 'latin1');
  assert.strictEqual(bytes.length, 17);
  const lfOffsets = [];
  for (let i = 0; i < bytes.length; i++) if (bytes[i] === 10) lfOffsets.push(i);
  assert.ok(lfOffsets.some((o) => o % 2 === 0), 'needs an LF at an even offset');
  assert.ok(lfOffsets.some((o) => o % 2 === 1), 'needs an LF at an odd offset');

  const [fast, slow, want] = bothPaths(bytes);
  assert.deepStrictEqual(fast, slow);
  assert.deepStrictEqual(fast, want);

  // and the degenerate lengths either side of the pair boundary
  for (const text of ['', 'a', '\n', 'e\n', '\nx', 'uu', 'xx\ny']) {
    const b = Buffer.from(text, 'latin1');
    const [f, s, w] = bothPaths(b);
    assert.deepStrictEqual(f, s, 'paths disagree on ' + JSON.stringify(text));
    if (b.length > 0) {
      // the reference splits '' into one empty line, so it only applies non-empty
      assert.deepStrictEqual(f, w, 'fast path disagrees with reference on ' + JSON.stringify(text));
    } else {
      assert.deepStrictEqual(f, [0, 0], 'empty buffer must yield no lines');
    }
  }

  // seeded odd-length buffers, LFs forced onto both parities
  let seed = 0x51ed77;
  for (let round = 0; round < 64; round++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    let size = 1 + ((seed >>> 3) % 997);
    if (size % 2 === 0) size++;                    // odd length on purpose
    const b = Buffer.allocUnsafe(size);
    for (let i = 0; i < size; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      b[i] = seed % 5 === 0 ? 10 : 0x20 + (seed % 95);
    }
    b[0] = 10;                                     // LF at an even offset
    b[1 % size] = 10;                              // LF at an odd offset (size >= 3)
    const [f, s, w] = bothPaths(b);
    assert.deepStrictEqual(f, s, 'paths disagree on odd buffer of length ' + size);
    assert.deepStrictEqual(f, w, 'fast path disagrees with reference on length ' + size);
  }

  // exhaustive: every one of the 65536 byte pairs, through both paths, against
  // the reference. This pins the whole pair table, not just sampled entries.
  const pairBuf = Buffer.alloc(2);        // byteOffset 0 -> 16-bit path
  const wideBuf = Buffer.alloc(3);
  const view = wideBuf.subarray(1, 3);    // byteOffset 1 -> byte path
  assert.strictEqual(view.byteOffset % 2, 1);
  for (let x = 0; x < 256; x++) {
    for (let y = 0; y < 256; y++) {
      pairBuf[0] = x;
      pairBuf[1] = y;
      wideBuf[1] = x;
      wideBuf[2] = y;
      const fast2 = count(pairBuf);
      const slow2 = count(view);
      const want2 = reference(Buffer.from([x, y]));
      if (
        fast2[0] !== slow2[0] || fast2[1] !== slow2[1] ||
        fast2[0] !== want2[0] || fast2[1] !== want2[1]
      ) {
        assert.fail(
          'pair ' + x + ',' + y + ': 16-bit ' + JSON.stringify(fast2) +
          ', byte ' + JSON.stringify(slow2) + ', reference ' + JSON.stringify(want2)
        );
      }
    }
  }
});
