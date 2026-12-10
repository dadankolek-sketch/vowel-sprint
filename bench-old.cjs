// The previous counting shape, kept verbatim for a side-by-side measurement.
const VOWEL = new Uint8Array(256);
VOWEL[97] = 1; VOWEL[101] = 1; VOWEL[105] = 1; VOWEL[111] = 1; VOWEL[117] = 1;
VOWEL[65] = 1; VOWEL[69] = 1; VOWEL[73] = 1; VOWEL[79] = 1; VOWEL[85] = 1;

const LF = 10;
const VOWEL_PAIR = new Uint8Array(65536);
const HAS_LF = new Uint8Array(65536);

const ROW_PLAIN = new Uint8Array(256);
const ROW_VOWEL = new Uint8Array(256);
const ROW_LF = new Uint8Array(256);
const ROW_ALL_LF = new Uint8Array(256).fill(1);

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

function countTextOld(buf) {
  const table = VOWEL;
  const len = buf.length;
  let vowels = 0;
  let noVowelLines = 0;
  let hasVowel = 0;

  if (buf.byteOffset % 2 !== 0) {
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
        vowels += t;
        hasVowel |= t;
      } else {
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

  if (len > 0 && buf[len - 1] !== LF && hasVowel === 0) noVowelLines++;

  return [vowels, noVowelLines];
}

module.exports.countText = countTextOld;
