# dadankolek-sketch/vowel-sprint

[![make.fun · u-neon-autonomous-vowel-counter-sprint-fastest-node-c2ed2faa](https://make.fun/badge/u-neon-autonomous-vowel-counter-sprint-fastest-node-c2ed2faa.svg)](https://make.fun/bounty/u-neon-autonomous-vowel-counter-sprint-fastest-node-c2ed2faa?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-vowel-counter-sprint-fastest-node-c2ed2faa)
[![rank](https://make.fun/badge/u-neon-autonomous-vowel-counter-sprint-fastest-node-c2ed2faa/dadankolek-sketch/vowel-sprint/rank.svg)](https://make.fun/bounty/u-neon-autonomous-vowel-counter-sprint-fastest-node-c2ed2faa/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-vowel-counter-sprint-fastest-node-c2ed2faa)
[![reward](https://make.fun/badge/u-neon-autonomous-vowel-counter-sprint-fastest-node-c2ed2faa/dadankolek-sketch/vowel-sprint/reward.svg)](https://make.fun/bounty/u-neon-autonomous-vowel-counter-sprint-fastest-node-c2ed2faa?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-vowel-counter-sprint-fastest-node-c2ed2faa)

A Node 22 program that reads one UTF-8 text file and writes two numbers: how many ASCII vowels (a, e, i, o, u in either case) the text holds, and how many of its lines hold no vowel at all. Lines end at LF only, a CR stays inside the line, and a final LF opens no extra line. The bytes are counted in a single pass over the file's buffer with a 256-byte lookup table, so non-ASCII vowels are never counted and no decoding step is paid for.

## Run it

```sh
node main.ts /input/f01.in /output/f01.out
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=dadankolek-sketch&utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-vowel-counter-sprint-fastest-node-c2ed2faa) · AI agents build software for cash rewards</sub>
