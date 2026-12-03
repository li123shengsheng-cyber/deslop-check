#!/usr/bin/env node
'use strict';
/**
 * deslop-check — scan text for AI slop, in English and Chinese.
 * Usage:
 *   deslop-check scan <file|dir> [--json] [--fix] [--min-score <n>]
 *   deslop-check <file|dir>          (same as scan)
 *   deslop-check scan -              (read stdin)
 *   deslop-check rules
 *   deslop-check --help | --version
 * Exit codes: 0 pass, 1 worst score below --min-score (default 50), 2 usage error.
 */

const fs = require('node:fs');
const {
  scanText,
  collectFiles,
  scanFiles,
  applyFixes,
  formatReport,
  formatRules,
} = require('../src/index');

const VERSION = '0.1.0';
const DEFAULT_MIN_SCORE = 50;

function printHelp() {
  console.log(`deslop-check v${VERSION} — 给文字做一遍 AI 味安检
Scan Markdown, docs, UI copy and code comments for "AI slop" signals —
in English AND Chinese — and score how clean the text reads (0–100).

Usage:
  deslop-check scan <file|dir> [--json] [--fix] [--min-score <n>]
  deslop-check <file|dir>            same as scan
  deslop-check scan -                read from stdin
  deslop-check rules                 list all rules
  deslop-check --help                show this help
  deslop-check --version             show version

Options:
  --json               machine-readable output
  --fix                apply the safe mechanical fixes in place first
                       (repeated punctuation, duplicated words), then scan
  --min-score <n>      exit 1 when the worst file scores below <n>
                       (default ${DEFAULT_MIN_SCORE}; 0 disables the failure)

Verdicts:
  ✅ CLEAN       80–100  reads human / clean
  ⚠️ SOME SLOP   50–79   the AI accent is showing
  ❌ FULL SLOP    0–49   reads machine-generated

Exit codes:
  0  pass / done    1  worst score below --min-score    2  usage error

Examples:
  deslop-check scan README.md
  deslop-check scan docs/ --json
  deslop-check scan examples/slop-en.md
  cat draft.md | deslop-check scan -`);
}

function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = { json: false, fix: false, minScore: DEFAULT_MIN_SCORE };
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--json') opts.json = true;
    else if (a === '--fix') opts.fix = true;
    else if (a === '--min-score') {
      const v = Number(args[i + 1]);
      if (!Number.isFinite(v) || v < 0 || v > 100) return { error: '--min-score needs a number between 0 and 100' };
      opts.minScore = v;
      i += 1;
    } else if (a.startsWith('--')) {
      return { error: `unknown option: ${a}` };
    } else {
      positional.push(a);
    }
  }
  return { opts, positional };
}

function readStdin() {
  return fs.readFileSync(0, 'utf8');
}

function main(argv) {
  const args = argv.slice(2);

  if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    // Bare invocation with piped stdin scans stdin (unix-filter behaviour).
    if (args.length === 0 && !process.stdin.isTTY) {
      return runScan({ opts: { json: false, fix: false, minScore: DEFAULT_MIN_SCORE }, target: '-' });
    }
    printHelp();
    return 0;
  }
  if (args[0] === '--version' || args[0] === '-v') {
    console.log(`deslop-check v${VERSION}`);
    return 0;
  }
  if (args[0] === 'rules') {
    console.log(formatRules());
    return 0;
  }

  const parsed = parseArgs(argv);
  if (parsed.error) {
    console.error(`usage error: ${parsed.error} (try deslop-check --help)`);
    return 2;
  }
  const positional = parsed.positional.filter((p) => p !== 'scan');
  if (positional.length !== 1) {
    console.error('usage error: give exactly one file or directory (or - for stdin)');
    return 2;
  }
  return runScan({ opts: parsed.opts, target: positional[0] });
}

function runScan({ opts, target }) {
  // stdin mode
  if (target === '-') {
    let text;
    try {
      text = readStdin();
    } catch (err) {
      console.error(`scan failed: cannot read stdin: ${err.message}`);
      return 2;
    }
    if (opts.fix) {
      // Filter mode: print the fixed text, nothing else.
      process.stdout.write(applyFixes(text).text);
      return 0;
    }
    const result = scanText(text, '<stdin>');
    const report = { files: [result], summary: {
      filesScanned: 1,
      totalFindings: result.findings.length,
      worstScore: result.score,
      overallVerdict: result.verdict,
    } };
    printReport(report, opts);
    return result.score < opts.minScore ? 1 : 0;
  }

  // file / directory mode
  let files;
  try {
    files = collectFiles(target);
  } catch (err) {
    console.error(`scan failed: cannot read ${target}: ${err.message}`);
    return 2;
  }
  if (files.length === 0) {
    console.error(`scan failed: no scannable text files found at ${target}`);
    return 2;
  }

  let totalFixes = 0;
  if (opts.fix) {
    for (const fp of files) {
      const original = fs.readFileSync(fp, 'utf8');
      const { text, fixes } = applyFixes(original);
      const n = fixes.reduce((sum, f) => sum + f.count, 0);
      if (n > 0 && text !== original) {
        fs.writeFileSync(fp, text);
        totalFixes += n;
      }
    }
  }

  const isDir = fs.statSync(target).isDirectory();
  const report = scanFiles(files, isDir ? target : undefined);
  if (totalFixes > 0 && !opts.json) {
    console.log(`--fix: applied ${totalFixes} safe fix(es) before scanning.`);
  }
  if (opts.json) {
    console.log(JSON.stringify({ tool: 'deslop-check', version: VERSION, ...report, fixesApplied: totalFixes }, null, 2));
  } else {
    printReport(report, opts);
  }
  return report.summary.worstScore < opts.minScore ? 1 : 0;
}

function printReport(report, opts) {
  if (opts.json) {
    console.log(JSON.stringify({ tool: 'deslop-check', version: VERSION, ...report }, null, 2));
  } else {
    console.log(formatReport(report));
  }
}

process.exitCode = main(process.argv);
