'use strict';
/**
 * Unit tests for the rule engine: every rule must fire on a slop input
 * and stay silent on clean input.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { RULES, buildDoc } = require('../src/rules');

function rule(id) {
  const r = RULES.find((x) => x.id === id);
  assert.ok(r, `rule ${id} exists`);
  return r;
}

function hits(id, text) {
  return rule(id).check(buildDoc(text));
}

test('registry: at least 20 rules, unique ids, valid severities, both languages', () => {
  assert.ok(RULES.length >= 20, `expected >= 20 rules, got ${RULES.length}`);
  const ids = new Set(RULES.map((r) => r.id));
  assert.equal(ids.size, RULES.length, 'rule ids must be unique');
  for (const r of RULES) {
    assert.ok(['high', 'medium', 'low'].includes(r.severity), r.id);
    assert.ok(r.title && r.tip, r.id);
    assert.equal(typeof r.check, 'function', r.id);
  }
  assert.ok(RULES.some((r) => r.lang === 'en'), 'has English rules');
  assert.ok(RULES.some((r) => r.lang === 'zh'), 'has Chinese rules');
  assert.ok(RULES.some((r) => r.lang === 'any'), 'has language-neutral rules');
});

test('EN-01 fires on stock openings, silent on a plain opening', () => {
  assert.ok(hits('EN-01', "In today's fast-paced world, data matters.").length >= 1);
  assert.ok(hits('EN-01', 'Look no further — here it is.').length >= 1);
  assert.equal(hits('EN-01', 'The backup runs at 02:30 every night.').length, 0);
});

test('EN-02 fires on delve, silent otherwise', () => {
  assert.ok(hits('EN-02', 'Let us delve into the details.').length >= 1);
  assert.equal(hits('EN-02', 'Let us read the details.').length, 0);
});

test('EN-03 fires on leverage/utilize, silent on "use"', () => {
  assert.ok(hits('EN-03', 'We leverage caching and utilize queues.').length >= 2);
  assert.equal(hits('EN-03', 'We use caching and queues.').length, 0);
});

test('EN-04 fires on furthermore/moreover, silent on plain prose', () => {
  assert.ok(hits('EN-04', 'Furthermore, it works. Moreover, it is fast.').length >= 2);
  assert.equal(hits('EN-04', 'It works and it is fast.').length, 0);
});

test('EN-05 fires on meta filler, silent otherwise', () => {
  assert.ok(hits('EN-05', "It's important to note that the file is big.").length >= 1);
  assert.ok(hits('EN-05', 'Needless to say, it works.').length >= 1);
  assert.equal(hits('EN-05', 'The file is big.').length, 0);
});

test('EN-06 fires on "In conclusion" at a sentence start', () => {
  assert.ok(hits('EN-06', 'It works. In conclusion, ship it.').length >= 1);
  assert.equal(hits('EN-06', 'Ship it today.').length, 0);
});

test('EN-07 fires on hype words, silent on plain adjectives', () => {
  assert.ok(hits('EN-07', 'A robust, seamless, cutting-edge tool.').length >= 3);
  assert.equal(hits('EN-07', 'A small, fast, tested tool.').length, 0);
});

test('EN-08 fires on metaphor filler nouns', () => {
  assert.ok(hits('EN-08', 'A rich tapestry of features, a beacon in the landscape.').length >= 3);
  assert.equal(hits('EN-08', 'Three features and a settings page.').length, 0);
});

test('EN-09 fires on an em-dash flood, silent on sparse dashes', () => {
  const flood = 'One — two — three — four — five. Six — seven.';
  assert.ok(hits('EN-09', flood).length >= 1);
  const sparse = 'The tool — written in Node — scans text. It is fast.';
  assert.equal(hits('EN-09', sparse).length, 0);
});

test('EN-10 fires when a sentence starter repeats 3+ times', () => {
  const text = 'The tool scans files. The tool prints scores. The tool exits quietly.';
  assert.ok(hits('EN-10', text).length >= 1);
  const varied = 'The tool scans files. It prints scores. Exit code is 0.';
  assert.equal(hits('EN-10', varied).length, 0);
});

test('EN-11 fires on stacked hedges', () => {
  assert.ok(hits('EN-11', 'This may potentially possibly break.').length >= 1);
  assert.equal(hits('EN-11', 'This may break.').length, 0);
});

test('EN-12 fires on rhetorical antithesis', () => {
  assert.ok(hits('EN-12', "It's not just a linter — it's a mindset.").length >= 1);
  assert.ok(hits('EN-12', 'It is not only fast but also small.').length >= 1);
  assert.equal(hits('EN-12', 'It is a linter. It is small.').length, 0);
});

test('ZH-01 fires on stock openings, silent on a factual opening', () => {
  assert.ok(hits('ZH-01', '在当今快速发展的时代，工具越来越多。').length >= 1);
  assert.ok(hits('ZH-01', '随着技术的不断发展，工具越来越多。').length >= 1);
  assert.equal(hits('ZH-01', '门店每天早上六点开工。').length, 0);
});

test('ZH-02/ZH-05 fire on summary filler, silent otherwise', () => {
  assert.ok(hits('ZH-02', '综上所述，这个方案可行。').length >= 1);
  assert.ok(hits('ZH-05', '总而言之，先这样定。').length >= 1);
  assert.equal(hits('ZH-02', '这个方案可行，先试一周。').length, 0);
});

test('ZH-03/ZH-04 fire on reminder/inference filler', () => {
  assert.ok(hits('ZH-03', '值得注意的是，库存只剩两箱。').length >= 1);
  assert.ok(hits('ZH-04', '不难发现，问题出在第二步。').length >= 1);
  assert.equal(hits('ZH-03', '库存只剩两箱了。').length, 0);
});

test('ZH-06 fires on buzzword stuffing, silent on plain work notes', () => {
  assert.ok(hits('ZH-06', '以赋能为抓手，形成闭环，打通底层逻辑。').length >= 3);
  assert.equal(hits('ZH-06', '把表格填好，交给仓库发货。').length, 0);
});

test('ZH-07 fires on hollow modifiers', () => {
  assert.ok(hits('ZH-07', '全方位、多维度地显著提升了效率。').length >= 3);
  assert.equal(hits('ZH-07', '这次快了大概两成。').length, 0);
});

test('ZH-08 fires on a 5+ 、enumeration in one sentence', () => {
  assert.ok(hits('ZH-08', '支持文档、表格、图片、音频、视频、链接等格式。').length >= 1);
  assert.equal(hits('ZH-08', '支持文档、表格和图片。').length, 0);
});

test('ZH-09 fires on 3+ parallel clauses with the same opening', () => {
  assert.ok(hits('ZH-09', '我们要坚持创新，我们要拥抱变化，我们要追求卓越。').length >= 1);
  assert.equal(hits('ZH-09', '先把货备好，再核对一遍数量，最后封箱。').length, 0);
});

test('ZH-10 fires when the full 首先/其次/再次/最后 set shows up', () => {
  assert.ok(hits('ZH-10', '首先看货，其次点数，再次封箱，最后贴单。').length >= 1);
  assert.equal(hits('ZH-10', '第二天优先出清，不再回冻。').length, 0);
});

test('GEN-01 fires on 3+ emoji, silent on one', () => {
  assert.ok(hits('GEN-01', 'Launch 🚀 day ✨ is here 🎉.').length >= 1);
  assert.equal(hits('GEN-01', 'Release day 🚀.').length, 0);
});

test('GEN-02 fires on repeated punctuation', () => {
  assert.ok(hits('GEN-02', 'Great!!! Really?? Yes。。。').length >= 3);
  assert.equal(hits('GEN-02', 'Great! Really? Yes.').length, 0);
});

test('GEN-03 fires on duplicated consecutive words (EN and ZH)', () => {
  assert.ok(hits('GEN-03', 'Check the the log file.').length >= 1);
  assert.ok(hits('GEN-03', '这是你的的书。').length >= 1);
  assert.equal(hits('GEN-03', 'Check the log file. 这是你的书。').length, 0);
});
