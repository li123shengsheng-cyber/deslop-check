'use strict';
/**
 * Fix tests: --fix may only make mechanically safe rewrites
 * (GEN-02 repeated punctuation, GEN-03 duplicated words).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { applyFixes } = require('../src/index');

test('collapses repeated punctuation to a single mark', () => {
  const { text, fixes } = applyFixes('Great!!! Really?? Yes。。。');
  assert.equal(text, 'Great! Really? Yes。');
  assert.ok(fixes.some((f) => f.rule === 'GEN-02' && f.count === 3));
});

test('collapses "..." runs to a single ellipsis', () => {
  const { text } = applyFixes('Wait.... what');
  assert.equal(text, 'Wait... what');
});

test('removes duplicated consecutive English words, keeping the first', () => {
  const { text, fixes } = applyFixes('Check the the log and and see.');
  assert.equal(text, 'Check the log and see.');
  assert.ok(fixes.some((f) => f.rule === 'GEN-03' && f.count === 2));
});

test('removes duplicated 的的', () => {
  const { text } = applyFixes('这是你的的书。');
  assert.equal(text, '这是你的书。');
});

test('clean text is returned unchanged with no fixes', () => {
  const clean = 'The backup runs at night. 日志写在这里。';
  const { text, fixes } = applyFixes(clean);
  assert.equal(text, clean);
  assert.deepEqual(fixes, []);
});

test('fix never rewrites slop wording — only punctuation and duplicates', () => {
  const slop = 'Let us delve into the tapestry!!!';
  const { text } = applyFixes(slop);
  assert.equal(text, 'Let us delve into the tapestry!');
});
