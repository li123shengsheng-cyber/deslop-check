'use strict';
/**
 * deslop-check — bilingual (English + Chinese) rules that detect "AI slop"
 * signals in prose: stock phrases, filler verbs, hype adjectives, buzzword
 * stuffing, structural tics (em-dash floods, parallel-sentence stacking,
 * mechanical enumerations) and formatting tells (emoji bullets, !!! runs).
 *
 * Each rule is a small, self-contained check over a normalized document:
 *   doc = { text, lines, sentences, clauses }
 * A rule returns an array of hits: { line, evidence } — line is 1-based,
 * or null for document-level findings. Rules are deterministic and static:
 * no network, no ML, same input always gives the same output.
 */

const SEVERITY_POINTS = { high: 12, medium: 7, low: 4 };

// ---------------------------------------------------------------------------
// Document model
// ---------------------------------------------------------------------------

function snippet(s, max = 80) {
  const t = String(s).trim().replace(/\s+/g, ' ');
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** Split text into sentences, remembering the 1-based line of each. */
function splitSentences(text) {
  const out = [];
  text.split('\n').forEach((raw, idx) => {
    const parts =
      raw.match(/[^.!?。！？]+[.!?。！？]+["'”’」』)]*|[^.!?。！？]+$/g) || [];
    for (const p of parts) {
      const t = p.trim();
      if (t) out.push({ text: t, line: idx + 1 });
    }
  });
  return out;
}

/**
 * Split text into clauses (split on commas / enumeration marks too).
 * Used by the Chinese parallelism rule, where parallel structure lives
 * inside a single sentence, separated by ，or ；.
 */
function splitClauses(text) {
  const out = [];
  text.split('\n').forEach((raw, idx) => {
    const parts = raw.split(/[。！？；，、!?;,]/);
    for (const p of parts) {
      const t = p.trim();
      if (t) out.push({ text: t, line: idx + 1 });
    }
  });
  return out;
}

function buildDoc(text) {
  return {
    text,
    lines: text.split('\n'),
    sentences: splitSentences(text),
    clauses: splitClauses(text),
  };
}

// ---------------------------------------------------------------------------
// Check factories
// ---------------------------------------------------------------------------

/** A rule that fires once per regex match, line by line. */
function perLine(regex, format) {
  return (doc) => {
    const hits = [];
    doc.lines.forEach((raw, i) => {
      const re = new RegExp(
        regex.source,
        regex.flags.includes('g') ? regex.flags : `${regex.flags}g`,
      );
      let m;
      while ((m = re.exec(raw)) !== null) {
        hits.push({
          line: i + 1,
          evidence: format ? format(m, raw) : `"${m[0]}" in: ${snippet(raw)}`,
        });
        if (m.index === re.lastIndex) re.lastIndex += 1;
      }
    });
    return hits;
  };
}

/** A rule that fires on whole-document conditions (density, structure). */
function perDoc(fn) {
  return (doc) => fn(doc) || [];
}

// ---------------------------------------------------------------------------
// English rules
// ---------------------------------------------------------------------------

const EN_RULES = [
  {
    id: 'EN-01',
    lang: 'en',
    severity: 'high',
    title: 'Stock opening cliché ("in today\'s fast-paced world" …)',
    tip: 'Open with the actual news, number or feature — not a throat-clearing panorama of the modern age.',
    maxCount: 3,
    check: perLine(
      /\b(in today'?s fast-paced world|in today'?s digital (?:age|world|landscape)|in this day and age|in the ever-evolving [a-z]+|in the realm of|look no further|without further ado|welcome to the world of|in a world where)\b/i,
    ),
  },
  {
    id: 'EN-02',
    lang: 'en',
    severity: 'medium',
    title: '"delve" — the classic AI filler verb',
    tip: 'Say what you actually did: read, checked, compared, tested. "Explore" is fine too — anything concrete.',
    maxCount: 3,
    check: perLine(/\bdelv\w*\b/i),
  },
  {
    id: 'EN-03',
    lang: 'en',
    severity: 'medium',
    title: 'Filler verbs: leverage / utilize',
    tip: 'Use "use". "Leverage" and "utilize" add syllables, not meaning.',
    maxCount: 3,
    check: perLine(/\b(leverag\w*|utiliz\w*)\b/i),
  },
  {
    id: 'EN-04',
    lang: 'en',
    severity: 'medium',
    title: 'Transition-word stacking (furthermore / moreover / additionally)',
    tip: 'One transition per paragraph is plenty. If every paragraph starts with one, the text reads like a template.',
    maxCount: 3,
    check: perLine(/\b(furthermore|moreover|additionally)\b/i),
  },
  {
    id: 'EN-05',
    lang: 'en',
    severity: 'medium',
    title: 'Meta filler ("it\'s important to note", "needless to say")',
    tip: 'If it is important, the sentence itself will show it. Just say the thing.',
    maxCount: 3,
    check: perLine(
      /\b(it'?s important to note|it is important to note|it'?s worth noting|it is worth noting|it should be noted|needless to say|it goes without saying)\b/i,
    ),
  },
  {
    id: 'EN-06',
    lang: 'en',
    severity: 'low',
    title: '"In conclusion" / "In summary" filler',
    tip: 'End on the strongest point instead of announcing that you are ending.',
    maxCount: 2,
    check: perLine(/(?:^|[.!?]\s)(in conclusion|in summary|to sum up|in closing)\b/i),
  },
  {
    id: 'EN-07',
    lang: 'en',
    severity: 'medium',
    title: 'Hype words (robust, seamless, cutting-edge, game-changer …)',
    tip: 'Replace hype with evidence: a number, a comparison, a concrete capability.',
    maxCount: 3,
    check: perLine(
      /\b(robust|seamless|seamlessly|cutting-edge|state-of-the-art|game-changer|game-changing|revolutionary|transformative|unparalleled|world-class|next-generation|supercharg\w+|elevat(?:e|es|ed|ing)\b|unlock\w*|harness\w*|empower\w*|boast\w*)\b/i,
    ),
  },
  {
    id: 'EN-08',
    lang: 'en',
    severity: 'low',
    title: 'Metaphor filler nouns (tapestry, landscape, realm, beacon)',
    tip: 'Call the thing by its name. A feature list is not a tapestry.',
    maxCount: 3,
    check: perLine(/\b(tapestry|landscape|realm|beacon|testament)\b/i),
  },
  {
    id: 'EN-09',
    lang: 'en',
    severity: 'medium',
    title: 'Em-dash flood (too many — dashes — per sentence)',
    tip: 'An em dash is seasoning. When every sentence has one, rewrite with commas, colons or full stops.',
    maxCount: 1,
    check: perDoc((doc) => {
      const dashes = (doc.text.match(/—/g) || []).length + (doc.text.match(/–/g) || []).length;
      const sentences = Math.max(1, doc.sentences.length);
      if (dashes >= 4 && dashes > sentences * 0.35) {
        const line = doc.lines.findIndex((l) => l.includes('—') || l.includes('–')) + 1;
        return [
          {
            line: line || null,
            evidence: `${dashes} em/en dashes across ${sentences} sentences`,
          },
        ];
      }
      return [];
    }),
  },
  {
    id: 'EN-10',
    lang: 'en',
    severity: 'low',
    title: 'Repetitive sentence starters',
    tip: 'Vary how sentences begin. Three sentences in a row starting the same way reads machine-made.',
    maxCount: 2,
    check: perDoc((doc) => {
      const counts = new Map();
      for (const s of doc.sentences) {
        const words = s.text
          .split(/\s+/)
          .map((w) => w.replace(/[^A-Za-z'-]/g, ''))
          .filter(Boolean);
        if (words.length === 0) continue;
        const starter = words.slice(0, 2).join(' ').toLowerCase();
        if (!counts.has(starter)) counts.set(starter, { n: 0, line: s.line });
        counts.get(starter).n += 1;
      }
      const hits = [];
      for (const [starter, info] of counts) {
        if (info.n >= 3) {
          hits.push({
            line: info.line,
            evidence: `"${starter}" starts ${info.n} sentences`,
          });
        }
      }
      return hits;
    }),
  },
  {
    id: 'EN-11',
    lang: 'en',
    severity: 'medium',
    title: 'Over-hedging ("may potentially possibly")',
    tip: 'Pick one hedge at most — or better, state the condition that decides it.',
    maxCount: 3,
    check: perLine(
      /\b(may|might|could)\s+(potentially|possibly)\b|\b(potentially|possibly)\s+(potentially|possibly)\b/i,
    ),
  },
  {
    id: 'EN-12',
    lang: 'en',
    severity: 'low',
    title: 'Rhetorical constructions ("not only … but also", "it\'s not just … it\'s")',
    tip: 'These balanced antitheses are an AI signature. Say the second half on its own.',
    maxCount: 2,
    check: perLine(
      /\bnot only\b[^.!?]{1,80}\bbut also\b|\bit'?s not just\b[^.!?]{1,60}\bit'?s\b/i,
    ),
  },
];

// ---------------------------------------------------------------------------
// Chinese rules
// ---------------------------------------------------------------------------

const ZH_RULES = [
  {
    id: 'ZH-01',
    lang: 'zh',
    severity: 'high',
    title: '套话开头（在当今快速发展的时代 / 随着……的不断发展）',
    tip: '直接从事实、数字或结论写起，删掉时代背景式的开场白。',
    maxCount: 3,
    check: perLine(
      /在当今[^，。；]{0,10}的时代|在这个[^，。；]{0,8}的时代|随着[^，。；]{0,12}的(?:不断|快速|日益|持续)发展|日新月异的今天/,
    ),
  },
  {
    id: 'ZH-02',
    lang: 'zh',
    severity: 'medium',
    title: '「综上所述」式总结套话',
    tip: '用最后一句最有分量的话收尾，不要先宣布“我要总结了”。',
    maxCount: 2,
    check: perLine(/综上所述/),
  },
  {
    id: 'ZH-03',
    lang: 'zh',
    severity: 'medium',
    title: '「值得注意的是」式提醒套话',
    tip: '值得注意的内容，让句子本身去证明；直接把事实写出来。',
    maxCount: 3,
    check: perLine(/值得注意的是|需要指出的是|不容忽视的是|值得一提的是/),
  },
  {
    id: 'ZH-04',
    lang: 'zh',
    severity: 'medium',
    title: '「不难发现」式推论套话',
    tip: '把“发现”的过程写出来：数据是什么、对比是什么，结论自然成立。',
    maxCount: 3,
    check: perLine(/不难发现|不难看出|显而易见|众所周知/),
  },
  {
    id: 'ZH-05',
    lang: 'zh',
    severity: 'low',
    title: '「总而言之 / 总的来说」式收尾套话',
    tip: '同 ZH-02：收尾靠内容，不靠信号词。',
    maxCount: 2,
    check: perLine(/总而言之|总的来说/),
  },
  {
    id: 'ZH-06',
    lang: 'zh',
    severity: 'medium',
    title: '空洞热词堆叠（赋能 / 抓手 / 闭环 / 底层逻辑 …）',
    tip: '每个热词都换成具体动作：谁、对谁、做了什么、结果如何。',
    maxCount: 3,
    check: perLine(
      /赋能|抓手|闭环|底层逻辑|颗粒度|降维打击|组合拳|拉齐|生态闭环|沉淀(?=数据|经验|方法论|资产)/,
    ),
  },
  {
    id: 'ZH-07',
    lang: 'zh',
    severity: 'low',
    title: '空洞修饰堆叠（全方位 / 多维度 / 显著提升 …）',
    tip: '删掉程度副词，给出可核对的范围或数字。',
    maxCount: 3,
    check: perLine(/全方位|多维度|深层次|立体式|极大地|显著提升|显著提高|全面提升/),
  },
  {
    id: 'ZH-08',
    lang: 'zh',
    severity: 'medium',
    title: '顿号长串罗列（一句里 5 个以上「、」）',
    tip: '罗列超过四项就分组、换行或做成列表，别让读者一口气读完。',
    maxCount: 3,
    check: perDoc((doc) => {
      const hits = [];
      for (const s of doc.sentences) {
        const n = (s.text.match(/、/g) || []).length;
        if (n >= 5) {
          hits.push({
            line: s.line,
            evidence: `${n} enumeration marks (、) in one sentence: ${snippet(s.text)}`,
          });
        }
      }
      return hits;
    }),
  },
  {
    id: 'ZH-09',
    lang: 'zh',
    severity: 'low',
    title: '排比句堆叠（连续 3 个以上同开头分句）',
    tip: '排比一处是气势，通篇是模板。保留最强的一句，其余改成具体叙述。',
    maxCount: 2,
    check: perDoc((doc) => {
      const clauses = doc.clauses.filter(
        (c) => c.text.length >= 4 && /[一-鿿]/.test(c.text.slice(0, 2)),
      );
      const hits = [];
      let run = [];
      const flush = () => {
        if (run.length >= 3) {
          hits.push({
            line: run[0].line,
            evidence: `${run.length} parallel clauses start with "${run[0].text.slice(0, 2)}": ${snippet(run[0].text)}`,
          });
        }
        run = [];
      };
      for (const c of clauses) {
        if (run.length > 0 && c.text.slice(0, 2) === run[0].text.slice(0, 2)) {
          run.push(c);
        } else {
          flush();
          run = [c];
        }
      }
      flush();
      return hits;
    }),
  },
  {
    id: 'ZH-10',
    lang: 'zh',
    severity: 'low',
    title: '机械序号罗列（首先 / 其次 / 再次 / 最后 全套出动）',
    tip: '序号适合说明书，不适合说服人。改成小标题或按重要性排序叙述。',
    maxCount: 1,
    check: perDoc((doc) => {
      const markers = ['首先', '其次', '再次', '最后', '第一', '第二', '第三', '第四'];
      const found = markers.filter((m) => doc.text.includes(m));
      if (found.length >= 3) {
        return [
          {
            line: null,
            evidence: `${found.length} enumeration markers used: ${found.join(' / ')}`,
          },
        ];
      }
      return [];
    }),
  },
];

// ---------------------------------------------------------------------------
// Language-neutral rules
// ---------------------------------------------------------------------------

const GEN_RULES = [
  {
    id: 'GEN-01',
    lang: 'any',
    severity: 'low',
    title: 'Emoji overuse in documents',
    tip: 'Docs are not chat. Keep emoji out of headings and bullets, or down to one per document.',
    maxCount: 5,
    check: perDoc((doc) => {
      const emojiRe = /\p{Extended_Pictographic}/gu;
      const total = (doc.text.match(emojiRe) || []).length;
      if (total < 3) return [];
      const hits = [];
      doc.lines.forEach((raw, i) => {
        if (/\p{Extended_Pictographic}/u.test(raw)) {
          hits.push({
            line: i + 1,
            evidence: `emoji in line (${total} in the whole document): ${snippet(raw)}`,
          });
        }
      });
      return hits;
    }),
  },
  {
    id: 'GEN-02',
    lang: 'any',
    severity: 'low',
    title: 'Repeated punctuation (!!! / ??? / 。。。)',
    tip: 'One punctuation mark carries the full meaning. Safe to auto-fix with --fix.',
    maxCount: 3,
    fixable: true,
    check: perLine(/([!！?？。])\1+|\.{3,}|…{2,}/),
  },
  {
    id: 'GEN-03',
    lang: 'any',
    severity: 'low',
    title: 'Duplicated consecutive word ("the the", 的的)',
    tip: 'Almost always a typo. Safe to auto-fix with --fix.',
    maxCount: 3,
    fixable: true,
    check: perDoc((doc) => {
      const hits = [];
      doc.lines.forEach((raw, i) => {
        const en = /\b(\w+)\s+\1\b/gi;
        let m;
        while ((m = en.exec(raw)) !== null) {
          hits.push({
            line: i + 1,
            evidence: `"${m[0]}" in: ${snippet(raw)}`,
          });
          if (m.index === en.lastIndex) en.lastIndex += 1;
        }
        if (/的的/.test(raw)) {
          hits.push({ line: i + 1, evidence: `"的的" in: ${snippet(raw)}` });
        }
      });
      return hits;
    }),
  },
];

const RULES = [...EN_RULES, ...ZH_RULES, ...GEN_RULES];

module.exports = {
  RULES,
  SEVERITY_POINTS,
  buildDoc,
  splitSentences,
  splitClauses,
  snippet,
};
