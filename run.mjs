// Fastest Phone Normalizer: one pass over the input bytes, one preallocated
// output buffer, no strings or regular expressions per line.
//
// Each line is read by the seven steps of the brief: drop a well-formed
// extension tail, strip noise characters, take at most one international
// prefix (+, 00 or 011, or the ten-digit North American national form),
// match a calling code from the 46-code table, drop one trunk 0 where the
// table has one, then check the national number's length and first digit.

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + '/' + name);
const N = buf.length;

// The 46 calling codes: [code, trunk 0 or none, allowed national lengths].
const TABLE = [
  [1, 0, 10],
  [20, 1, 8, 9, 10], [27, 1, 9], [30, 0, 10], [31, 1, 9], [32, 1, 8, 9],
  [33, 1, 9], [34, 0, 9], [39, 0, 6, 7, 8, 9, 10, 11], [40, 1, 9],
  [41, 1, 9], [44, 1, 9, 10], [45, 0, 8], [46, 1, 7, 8, 9], [47, 0, 8],
  [48, 0, 9], [49, 1, 6, 7, 8, 9, 10, 11], [51, 1, 8, 9], [52, 0, 10],
  [55, 1, 10, 11], [56, 0, 9], [60, 1, 8, 9, 10], [61, 1, 9],
  [64, 1, 8, 9, 10], [65, 0, 8], [66, 1, 8, 9], [81, 1, 9, 10],
  [82, 1, 8, 9, 10], [84, 1, 9, 10], [86, 1, 10, 11], [90, 1, 10],
  [91, 1, 10], [92, 1, 9, 10], [94, 1, 9],
  [212, 1, 9], [234, 1, 8, 10], [254, 1, 9], [351, 0, 9],
  [353, 1, 7, 8, 9], [380, 1, 9], [420, 0, 9], [852, 0, 8],
  [886, 1, 8, 9], [966, 1, 9], [971, 1, 8, 9], [972, 1, 8, 9],
];

// Lookup by code value, split by code length. No code is a prefix of
// another, so at most one of the three lookups can hit. The packed value is
// (length mask << 2) | (trunk << 1) | italy, where the mask has bit L set
// for every allowed national length L, and italy marks +39, whose national
// number may begin with 0.
const info1 = new Int32Array(10);
const info2 = new Int32Array(100);
const info3 = new Int32Array(1000);
for (const row of TABLE) {
  let mask = 0;
  for (let k = 2; k < row.length; k++) mask |= 1 << row[k];
  const packed = (mask << 2) | (row[1] << 1) | (row[0] === 39 ? 1 : 0);
  if (row[0] < 10) info1[row[0]] = packed;
  else if (row[0] < 100) info2[row[0]] = packed;
  else info3[row[0]] = packed;
}

const INVALID = Buffer.from('INVALID\n');
const digits = new Uint8Array(64); // a line holds at most 64 characters
// The worst expansion is an empty line (1 byte in, "INVALID\n" out).
const out = Buffer.allocUnsafe(N * 8 + 64);
let o = 0;
let i = 0;

while (i < N) {
  let n = 0; // digits collected from the number part
  let plus = 0;
  let bad = 0;

  // Steps 1 and 2: scan the number part; a letter or # opens the tail.
  scan: while (i < N) {
    const c = buf[i];
    if (c >= 48 && c <= 57) { // digit
      digits[n++] = c - 48;
      i++;
    } else if (c === 32 || c === 9 || c === 45 || c === 46 ||
               c === 47 || c === 40 || c === 41) { // noise: blank - . / ( )
      i++;
    } else if (c === 10 || c === 13) { // LF, or the CR of a CR LF ending
      break;
    } else if (c === 43) { // +
      if (plus || n > 0) { bad = 1; break; }
      plus = 1;
      i++;
    } else if (c === 35 || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)) {
      // Step 1: the tail from here must be exactly a marker (x, ext, ext.,
      // extension or #, any letter case), blanks, 1 to 6 digits, blanks.
      let j = i;
      if (c === 35 || (c | 32) === 120) { // # or x
        j++;
      } else if ((c | 32) === 101) { // e: must continue "xt"
        if ((buf[j + 1] | 32) !== 120 || (buf[j + 2] | 32) !== 116) {
          bad = 1;
          break scan;
        }
        j += 3;
        if (buf[j] === 46) { // ext.
          j++;
        } else if ((buf[j] | 32) === 101) { // extension: "ension" must follow
          if ((buf[j + 1] | 32) !== 110 || (buf[j + 2] | 32) !== 115 ||
              (buf[j + 3] | 32) !== 105 || (buf[j + 4] | 32) !== 111 ||
              (buf[j + 5] | 32) !== 110) {
            bad = 1;
            break scan;
          }
          j += 6;
        }
      } else {
        bad = 1;
        break scan;
      }
      while (buf[j] === 32 || buf[j] === 9) j++;
      let extDigits = 0;
      while (buf[j] >= 48 && buf[j] <= 57) { j++; extDigits++; }
      while (buf[j] === 32 || buf[j] === 9) j++;
      if (extDigits < 1 || extDigits > 6 ||
          (j < N && buf[j] !== 10 && buf[j] !== 13)) {
        bad = 1;
      }
      i = j;
      break;
    } else {
      bad = 1;
      break;
    }
  }

  if (bad) {
    while (i < N && buf[i] !== 10) i++; // skip to the end of the line
    out.set(INVALID, o);
    o += 8;
  } else if (n === 0) {
    out.set(INVALID, o);
    o += 8;
  } else {
    // Step 3: at most one international prefix.
    let s = 0; // index of the first digit after the prefix
    let nanp = 0; // ten digits, no prefix: a North American national number
    if (plus) {
      s = 0;
    } else if (n >= 2 && digits[0] === 0 && digits[1] === 0) {
      s = 2;
    } else if (n >= 3 && digits[0] === 0 && digits[1] === 1 && digits[2] === 1) {
      s = 3;
    } else if (digits[0] === 0) {
      bad = 1; // a trunk 0 naming no country
    } else if (n === 10 && digits[0] >= 2) {
      nanp = 1;
    }

    if (bad) {
      out.set(INVALID, o);
      o += 8;
    } else if (nanp) {
      out[o++] = 43; // +
      out[o++] = 49; // 1
      for (let k = 0; k < 10; k++) out[o++] = digits[k] + 48;
      out[o++] = 10;
    } else {
      // Step 4: the calling code. No code is a prefix of another, so the
      // lookups may run in any order; two-digit codes are 33 of the 46, so
      // they are tried first, then three-digit, then the lone +1.
      const m = n - s;
      let info = 0;
      let codeLen = 0;
      if (m >= 2) {
        info = info2[digits[s] * 10 + digits[s + 1]];
        if (info) codeLen = 2;
      }
      if (!info && m >= 3) {
        info = info3[digits[s] * 100 + digits[s + 1] * 10 + digits[s + 2]];
        if (info) codeLen = 3;
      }
      if (!info && m >= 1) {
        info = info1[digits[s]];
        if (info) codeLen = 1;
      }

      let ns = s + codeLen; // start of the national part
      let natLen = m - codeLen;
      // Step 5: drop one trunk 0 where the table has one.
      if (info && (info & 2) && natLen > 0 && digits[ns] === 0) {
        ns++;
        natLen--;
      }
      // Step 6: length in the table's set, and the first digit.
      if (!info || natLen < 6 || natLen > 11 ||
          !((info >> 2) & (1 << natLen)) ||
          (digits[ns] === 0 && !(info & 1)) ||
          (codeLen === 1 && digits[ns] < 2)) {
        out.set(INVALID, o);
        o += 8;
      } else {
        // Step 7: + then the calling code, then the national number.
        out[o++] = 43;
        for (let k = s; k < s + codeLen; k++) out[o++] = digits[k] + 48;
        for (let k = ns; k < n; k++) out[o++] = digits[k] + 48;
        out[o++] = 10;
      }
    }
  }

  // Consume the line ending (LF, or CR LF); a final line may lack one.
  if (i < N && buf[i] === 13) i++;
  if (i < N && buf[i] === 10) i++;
}

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync(outDir + '/' + outName, out.subarray(0, o));
