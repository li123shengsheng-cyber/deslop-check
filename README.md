# deslop-check

Scan text for **AI slop** — and score how clean it reads.

AI-generated text is flooding READMEs, docs, product pages and commit
messages. It all sounds the same: *delve*, *leverage*, *in today's
fast-paced world*, a *rich tapestry* of *seamless*, *robust* features —
and in Chinese: 在当今快速发展的时代，值得注意的是，本产品以赋能为抓手，形成完整闭环，综上所述……

`deslop-check` reads your text first and flags those signals with
**deterministic rules** — no ML, no API calls, no vibes. Same input,
same output, every time. It is **bilingual**: 12 English rules and
10 Chinese rules (plus 3 language-neutral ones). Most slop detectors
are English-only; Chinese AI prose has its own clichés, and this tool
knows them.

From the same workshop as
[skill-guard](https://github.com/li123shengsheng-cyber/skill-guard) and
[mcp-guard-cli](https://github.com/li123shengsheng-cyber/mcp-guard-cli):
zero dependencies, a 0–100 score, and a plain-language verdict.

## Install

Requires Node.js 18+.

```bash
npm install -g deslop-check
# or run it without installing:
npx deslop-check scan examples/slop-en.md
# or just clone and run:
node bin/deslop-check.js scan <file|dir>
```

## Usage

```bash
deslop-check scan <file|dir> [--json] [--fix] [--min-score <n>]
deslop-check <file|dir>          # same as scan
deslop-check scan -              # read from stdin
deslop-check rules               # list all 25 rules
deslop-check --help
deslop-check --version
```

Directories are scanned recursively (`.md`, `.txt`, `.js`, `.ts`,
`.py`, and other text files; `node_modules`, `.git` and binaries are
skipped). Code files are scanned as text, so comments and string
literals are checked too.

### Verdicts

| Verdict | Score | Meaning |
| ------- | ----- | ------- |
| ✅ CLEAN | 80–100 | Reads human / clean |
| ⚠️ SOME SLOP | 50–79 | The AI accent is showing |
| ❌ FULL SLOP | 0–49 | Reads machine-generated |

The overall verdict for a multi-file scan follows the **worst** file.
Exit codes: `0` = pass, `1` = worst score below `--min-score`
(default `50`, set `0` to disable), `2` = usage error — so it drops
straight into CI:

```bash
deslop-check scan docs/ --min-score 80
```

`--json` prints the full machine-readable report (per-file scores,
findings with line numbers, summary).

### `--fix` — conservative, mechanical only

`--fix` rewrites only what cannot change meaning:

- repeated punctuation: `!!!` → `!`, `???` → `?`, `。。。` → `。`
- duplicated consecutive words: `the the` → `the`, `的的` → `的`

It never touches wording — *delve* stays *delve*; rewriting is your
job. With files it edits in place and then scans the fixed text; with
stdin it acts as a filter and prints only the fixed text.

## Example: a clean file

```bash
$ deslop-check scan examples/clean-en.md
deslop-check scan report
----------------------------------------
  examples/clean-en.md  ·  Verdict: ✅ CLEAN   Cleanliness: 100/100
    No slop signals found.

Summary: 1 file(s) scanned · Worst score: 100/100 · Findings: 0 · Overall: ✅ CLEAN
Reads clean. Ship it.
```

## Example: full slop (English)

```bash
$ deslop-check scan examples/slop-en.md
deslop-check scan report
----------------------------------------
  examples/slop-en.md  ·  Verdict: ❌ FULL SLOP   Cleanliness: 0/100
    [high][EN-01] Stock opening cliché ("in today's fast-paced world" …)
      line 3: "In today's fast-paced world" in: In today's fast-paced world, businesses need to delve into data to stay ahead. …
      tip: Open with the actual news, number or feature — not a throat-clearing panorama of the modern age.
    [medium][EN-02] "delve" — the classic AI filler verb
      line 3: "delve" in: In today's fast-paced world, businesses need to delve into data to stay ahead. …
      tip: Say what you actually did: read, checked, compared, tested. "Explore" is fine too — anything concrete.
    [medium][EN-07] Hype words (robust, seamless, cutting-edge, game-changer …)
      line 3: "cutting-edge" in: In today's fast-paced world, businesses need to delve into data to stay ahead. …
      tip: Replace hype with evidence: a number, a comparison, a concrete capability.
    … (17 more findings)

Summary: 1 file(s) scanned · Worst score: 0/100 · Findings: 20 · Overall: ❌ FULL SLOP
This reads machine-generated. Rewrite the flagged passages in your own words.
```

## Example: full slop (Chinese)

```bash
$ deslop-check scan examples/slop-zh.md
deslop-check scan report
----------------------------------------
  examples/slop-zh.md  ·  Verdict: ❌ FULL SLOP   Cleanliness: 0/100
    [high][ZH-01] 套话开头（在当今快速发展的时代 / 随着……的不断发展）
      line 3: "在当今快速发展的时代" in: 在当今快速发展的时代，随着技术的不断发展，数字化工具层出不穷。…
      tip: 直接从事实、数字或结论写起，删掉时代背景式的开场白。
    [medium][ZH-06] 空洞热词堆叠（赋能 / 抓手 / 闭环 / 底层逻辑 …）
      line 3: "赋能" in: 在当今快速发展的时代，随着技术的不断发展，数字化工具层出不穷。…
      tip: 每个热词都换成具体动作：谁、对谁、做了什么、结果如何。
    … (15 more findings)

Summary: 1 file(s) scanned · Worst score: 0/100 · Findings: 17 · Overall: ❌ FULL SLOP
```

## Rules (25)

Run `deslop-check rules` for the full list with tips. Summary:

**English** — EN-01 stock opening clichés · EN-02 *delve* · EN-03 filler
verbs (*leverage*, *utilize*) · EN-04 transition stacking (*furthermore*,
*moreover*) · EN-05 meta filler (*it's important to note*, *needless to
say*) · EN-06 *in conclusion* filler · EN-07 hype words (*robust*,
*seamless*, *cutting-edge*, *game-changer*…) · EN-08 metaphor filler
(*tapestry*, *landscape*, *realm*) · EN-09 em-dash flood · EN-10 repetitive
sentence starters · EN-11 over-hedging (*may potentially possibly*) ·
EN-12 rhetorical antithesis (*not only … but also*, *it's not just … it's*)

**Chinese** — ZH-01 套话开头（在当今……的时代 / 随着……的发展）· ZH-02 综上所述 ·
ZH-03 值得注意的是 · ZH-04 不难发现 · ZH-05 总而言之 · ZH-06 空洞热词
（赋能 / 抓手 / 闭环 / 底层逻辑…）· ZH-07 空洞修饰（全方位 / 多维度 / 显著提升…）·
ZH-08 顿号长串罗列 · ZH-09 排比句堆叠 · ZH-10 机械序号（首先 / 其次 / 再次 / 最后）

**Any language** — GEN-01 emoji overuse in docs · GEN-02 repeated
punctuation *(fixable)* · GEN-03 duplicated consecutive words *(fixable)*

## Scoring

Start at 100. Each finding deducts by severity: high −12, medium −7,
low −4. Per-rule caps stop one repeated word from zeroing a long
document on its own (phrase rules count at most 3 hits; structural
rules fire once or twice). The result is floored at 0. Deterministic:
no randomness, no network, no model calls.

A rule firing is an opinion, not a conviction — *robust* is sometimes
the right word. Treat findings as a checklist for a human pass, not as
an auto-reject.

## Development

```bash
npm test   # 52 tests: rules, scoring/fixtures, --fix, CLI end-to-end
```

## License

MIT © li123shengsheng-cyber
