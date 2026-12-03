'use strict';
/**
 * Scoring tests: the shipped fixtures must separate cleanly —
 * clean EN/ZH at 100 CLEAN, slop EN/ZH deep in FULL SLOP territory.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { scanText, verdictFor, scoreFindings } = require('../src/index');

const EXAMPLES = path.join(__dirname, '..', 'examples');

function scanExample(name) {
  return scanText(fs.readFileSync(path.join(EXAMPLES, name), 'utf8'), name);
}

test('verdict boundaries: 80 CLEAN, 50–79 SOME SLOP, below 50 FULL SLOP', () => {
  assert.equal(verdictFor(100).key, 'CLEAN');
  assert.equal(verdictFor(80).key, 'CLEAN');
  assert.equal(verdictFor(79).key, 'SOME_SLOP');
  assert.equal(verdictFor(50).key, 'SOME_SLOP');
  assert.equal(verdictFor(49).key, 'FULL_SLOP');
  assert.equal(verdictFor(0).key, 'FULL_SLOP');
});

test('scoreFindings: 100 minus points, floored at 0', () => {
  assert.equal(scoreFindings([]), 100);
  assert.equal(scoreFindings([{ points: 7 }, { points: 4 }]), 89);
  assert.equal(scoreFindings([{ points: 70 }, { points: 70 }]), 0);
});

test('fixture clean-en.md: 100/100, CLEAN, zero findings', () => {
  const r = scanExample('clean-en.md');
  assert.equal(r.findings.length, 0, JSON.stringify(r.findings, null, 2));
  assert.equal(r.score, 100);
  assert.equal(r.verdict.key, 'CLEAN');
});

test('fixture clean-zh.md: 100/100, CLEAN, zero findings', () => {
  const r = scanExample('clean-zh.md');
  assert.equal(r.findings.length, 0, JSON.stringify(r.findings, null, 2));
  assert.equal(r.score, 100);
  assert.equal(r.verdict.key, 'CLEAN');
});

test('fixture slop-en.md: FULL SLOP, hits the signature English rules', () => {
  const r = scanExample('slop-en.md');
  assert.equal(r.verdict.key, 'FULL_SLOP');
  assert.ok(r.score < 50, `score was ${r.score}`);
  const ids = new Set(r.findings.map((f) => f.rule));
  for (const id of ['EN-01', 'EN-02', 'EN-03', 'EN-04', 'EN-05', 'EN-07', 'EN-09', 'GEN-01', 'GEN-02', 'GEN-03']) {
    assert.ok(ids.has(id), `expected ${id} to fire`);
  }
  for (const f of r.findings) {
    assert.ok(f.line === null || f.line >= 1, 'findings carry line numbers');
    assert.ok(f.evidence && f.tip, 'findings carry evidence and a tip');
  }
});

test('fixture slop-zh.md: FULL SLOP, hits the signature Chinese rules', () => {
  const r = scanExample('slop-zh.md');
  assert.equal(r.verdict.key, 'FULL_SLOP');
  assert.ok(r.score < 50, `score was ${r.score}`);
  const ids = new Set(r.findings.map((f) => f.rule));
  for (const id of ['ZH-01', 'ZH-02', 'ZH-03', 'ZH-04', 'ZH-06', 'ZH-07', 'ZH-08', 'ZH-09', 'ZH-10', 'GEN-02']) {
    assert.ok(ids.has(id), `expected ${id} to fire`);
  }
});

test('scanning is deterministic: same input, same output', () => {
  const text = fs.readFileSync(path.join(EXAMPLES, 'slop-en.md'), 'utf8');
  const a = scanText(text, 'x.md');
  const b = scanText(text, 'x.md');
  assert.deepEqual(a, b);
});

test('empty text scans clean', () => {
  const r = scanText('', 'empty.md');
  assert.equal(r.score, 100);
  assert.equal(r.verdict.key, 'CLEAN');
});
