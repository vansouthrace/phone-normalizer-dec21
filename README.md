![Competition](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984.svg)
![Rank](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/vansouthrace/phone-normalizer-dec21/rank.svg)
![Reward](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/vansouthrace/phone-normalizer-dec21/reward.svg)
[make.fun](https://make.fun/c/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984) — a one-pass byte-level phone number normalizer that rewrites messy international numbers to E.164, or INVALID, following the brief's seven steps and 46-code table.

## How it works

`main.ts` is a one-line import of `run.mjs`, so Node skips type stripping for the real program. `run.mjs` reads the single input file as a Buffer and makes one pass over its bytes: digits of the current line are collected into a small reused array, an extension tail (`x`, `ext`, `ext.`, `extension` or `#`, then 1 to 6 digits) is validated and dropped, noise characters are skipped, and at most one international prefix (`+`, `00`, `011`, or the ten-digit North American national form) is taken. The calling code is matched against typed-array lookups built from the 46-code table, one trunk 0 is dropped where the table has one, and the national number's length and first digit are checked (Italy keeps its leading 0; under +1 the first digit must be 2 to 9). Answers are written into a preallocated output buffer, so there are no per-line strings, splits or regular expressions. Calling-code lookups try two-digit codes first (33 of the 46), then three-digit, then +1, which is safe because no code in the table is a prefix of another.

## Verification

Checked locally with Node 22 against all four public examples from the kit: the brief's five lines, the 83 rule lines, the 276 country lines (CR LF endings) and the 52,000-line practice test all match the reference output byte for byte. The practice test runs in roughly 0.14 seconds of wall time including Node's start on the build machine, well inside the 1.9 second cap.
