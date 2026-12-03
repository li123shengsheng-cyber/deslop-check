'use strict';
/**
 * End-to-end CLI tests: run the real binary against the shipped examples,
 * stdin, directories and --fix on a temp file.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const BIN = path.join(__dirname, '..', 'bin', 'deslop-check.js');
const EXAMPLES = path.join(__dirname, '..', 'examples');

function run(args, input) {
  return spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', input });
}

test('CLI: clean EN example exits 0 with ✅ CLEAN and 100/100', () => {
  const r = run(['scan', path.join(EXAMPLES, 'clean-en.md')]);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.match(r.stdout, /✅ CLEAN/);
  assert.match(r.stdout, /100\/100/);
  assert.match(r.stdout, /No slop signals found/);
});

test('CLI: clean ZH example exits 0 with ✅ CLEAN', () => {
  const r = run(['scan', path.join(EXAMPLES, 'clean-zh.md')]);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.match(r.stdout, /✅ CLEAN/);
});

test('CLI: slop EN example exits 1 with ❌ FULL SLOP', () => {
  const r = run(['scan', path.join(EXAMPLES, 'slop-en.md')]);
  assert.equal(r.status, 1, r.stderr || r.stdout);
  assert.match(r.stdout, /❌ FULL SLOP/);
  assert.match(r.stdout, /EN-01/);
  assert.match(r.stdout, /line 3/);
});

test('CLI: slop ZH example exits 1 with ❌ FULL SLOP', () => {
  const r = run(['scan', path.join(EXAMPLES, 'slop-zh.md')]);
  assert.equal(r.status, 1, r.stderr || r.stdout);
  assert.match(r.stdout, /❌ FULL SLOP/);
  assert.match(r.stdout, /ZH-01/);
});

test('CLI: --min-score 0 disables the failure exit', () => {
  const r = run(['scan', path.join(EXAMPLES, 'slop-en.md'), '--min-score', '0']);
  assert.equal(r.status, 0, r.stderr || r.stdout);
});

test('CLI: --json output parses and carries score + verdict', () => {
  const r = run(['scan', path.join(EXAMPLES, 'clean-zh.md'), '--json']);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  const report = JSON.parse(r.stdout);
  assert.equal(report.tool, 'deslop-check');
  assert.equal(report.files[0].score, 100);
  assert.equal(report.files[0].verdict.key, 'CLEAN');
  assert.equal(report.summary.filesScanned, 1);
});

test('CLI: directory scan covers all four examples, worst file decides', () => {
  const r = run(['scan', EXAMPLES]);
  assert.equal(r.status, 1, r.stderr || r.stdout);
  assert.match(r.stdout, /4 file\(s\) scanned/);
  assert.match(r.stdout, /clean-en\.md/);
  assert.match(r.stdout, /slop-zh\.md/);
});

test('CLI: stdin scan works and flags slop', () => {
  const r = run(
    ['scan', '-'],
    "In today's fast-paced world, let us delve into this robust, seamless tapestry!!! Furthermore, it is important to note the the results.",
  );
  assert.equal(r.status, 1, r.stderr || r.stdout);
  assert.match(r.stdout, /<stdin>/);
  assert.match(r.stdout, /EN-02/);
  assert.match(r.stdout, /❌ FULL SLOP/);
});

test('CLI: bare positional path works without the scan keyword', () => {
  const r = run([path.join(EXAMPLES, 'clean-en.md')]);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.match(r.stdout, /✅ CLEAN/);
});

test('CLI: rules subcommand lists EN and ZH rules', () => {
  const r = run(['rules']);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.match(r.stdout, /EN-01/);
  assert.match(r.stdout, /ZH-01/);
  assert.match(r.stdout, /GEN-03/);
});

test('CLI: missing file is a usage error (exit 2)', () => {
  const r = run(['scan', path.join(EXAMPLES, 'does-not-exist.md')]);
  assert.equal(r.status, 2);
});

test('CLI: --help and --version exit 0', () => {
  assert.equal(run(['--help']).status, 0);
  const v = run(['--version']);
  assert.equal(v.status, 0);
  assert.match(v.stdout, /deslop-check v0\.1\.0/);
});

test('CLI: --fix rewrites a temp file conservatively, then it scans clean', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deslop-'));
  const file = path.join(dir, 'draft.md');
  fs.writeFileSync(file, 'Great!!! This is is fine??');
  const r = run(['scan', file, '--fix']);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.match(r.stdout, /--fix: applied 3 safe fix\(es\)/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'Great! This is fine?');
  assert.match(r.stdout, /✅ CLEAN/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('CLI: stdin --fix acts as a filter and prints only the fixed text', () => {
  const r = run(['scan', '-', '--fix'], 'Wow!!! the the end');
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.equal(r.stdout, 'Wow! the end');
});
