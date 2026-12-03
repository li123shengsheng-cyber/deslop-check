'use strict';
/**
 * deslop-check — core: scan text for AI-slop signals, score it 0–100,
 * collect files, apply the safe mechanical fixes, format reports.
 * Zero dependencies, Node.js 18+.
 */

const fs = require('node:fs');
const path = require('node:path');
const { RULES, SEVERITY_POINTS, buildDoc } = require('./rules');

const VERDICTS = [
  { min: 80, key: 'CLEAN', label: '✅ CLEAN' },
  { min: 50, key: 'SOME_SLOP', label: '⚠️ SOME SLOP' },
  { min: 0, key: 'FULL_SLOP', label: '❌ FULL SLOP' },
];

function verdictFor(score) {
  for (const v of VERDICTS) {
    if (score >= v.min) return v;
  }
  return VERDICTS[VERDICTS.length - 1];
}

function scoreFindings(findings) {
  const deducted = findings.reduce((sum, f) => sum + f.points, 0);
  return Math.max(0, 100 - deducted);
}

/** Scan one text blob. `name` is only used for display / JSON output. */
function scanText(text, name = '<stdin>') {
  const doc = buildDoc(text);
  const findings = [];
  for (const rule of RULES) {
    let hits = null;
    try {
      hits = rule.check(doc);
    } catch {
      hits = null; // a broken rule must never crash the scan
    }
    if (!hits || hits.length === 0) continue;
    const cap = rule.maxCount ?? 5;
    for (const hit of hits.slice(0, cap)) {
      findings.push({
        rule: rule.id,
        lang: rule.lang,
        severity: rule.severity,
        points: SEVERITY_POINTS[rule.severity],
        title: rule.title,
        tip: rule.tip,
        line: hit.line ?? null,
        evidence: hit.evidence,
      });
    }
  }
  const score = scoreFindings(findings);
  return {
    path: name,
    score,
    verdict: verdictFor(score),
    findings,
    stats: { chars: text.length, lines: doc.lines.length },
  };
}

function scanFile(filePath, displayName) {
  const text = fs.readFileSync(filePath, 'utf8');
  return scanText(text, displayName ?? filePath);
}

// ---------------------------------------------------------------------------
// File collection
// ---------------------------------------------------------------------------

const TEXT_EXTS = new Set([
  '.md', '.markdown', '.txt', '.rst',
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx',
  '.py', '.rb', '.go', '.rs', '.java', '.sh',
  '.yml', '.yaml', '.html', '.css',
]);

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'coverage', '.next']);
const MAX_FILE_BYTES = 1024 * 1024;

function looksBinary(filePath) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(8000);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    for (let i = 0; i < n; i++) {
      if (buf[i] === 0) return true;
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

/** Resolve a file-or-directory target into a sorted list of text files. */
function collectFiles(target) {
  const stat = fs.statSync(target); // throws on missing target — caller handles
  if (stat.isFile()) return [target];
  if (!stat.isDirectory()) return [];
  const out = [];
  const walk = (dir) => {
    const entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(full);
      } else if (e.isFile()) {
        if (!TEXT_EXTS.has(path.extname(e.name).toLowerCase())) continue;
        const st = fs.statSync(full);
        if (st.size > MAX_FILE_BYTES) continue;
        if (!looksBinary(full)) out.push(full);
      }
    }
  };
  walk(target);
  return out;
}

/** Scan many files and build the summary (overall = worst file, house style). */
function scanFiles(filePaths, displayBase) {
  const files = filePaths.map((fp) => {
    const display = displayBase ? path.relative(displayBase, fp) || fp : fp;
    return scanFile(fp, display);
  });
  const worst = files.reduce((a, b) => (a.score <= b.score ? a : b), files[0]);
  return {
    files,
    summary: {
      filesScanned: files.length,
      totalFindings: files.reduce((n, f) => n + f.findings.length, 0),
      worstScore: worst ? worst.score : 100,
      overallVerdict: worst ? worst.verdict : verdictFor(100),
    },
  };
}

// ---------------------------------------------------------------------------
// --fix: only mechanically safe rewrites (GEN-02, GEN-03)
// ---------------------------------------------------------------------------

function applyFixes(text) {
  const fixes = [];
  let out = text;

  let punct = 0;
  out = out.replace(/([!！?？。])\1+/g, (_m, p1) => {
    punct += 1;
    return p1;
  });
  out = out.replace(/\.{3,}/g, () => {
    punct += 1;
    return '...';
  });
  out = out.replace(/…{2,}/g, () => {
    punct += 1;
    return '…';
  });
  if (punct > 0) fixes.push({ rule: 'GEN-02', count: punct });

  let dup = 0;
  out = out.replace(/\b(\w+)(\s+)\1\b/gi, (_m, w) => {
    dup += 1;
    return w;
  });
  const beforeZh = out;
  out = out.replace(/的的/g, '的');
  if (out !== beforeZh) {
    dup += (beforeZh.match(/的的/g) || []).length;
  }
  if (dup > 0) fixes.push({ rule: 'GEN-03', count: dup });

  return { text: out, fixes };
}

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

const SEVERITY_ORDER = ['high', 'medium', 'low'];

function formatFileReport(result) {
  const lines = [];
  lines.push(
    `  ${result.path}  ·  Verdict: ${result.verdict.label}   Cleanliness: ${result.score}/100`,
  );
  if (result.findings.length === 0) {
    lines.push('    No slop signals found.');
    return lines.join('\n');
  }
  for (const sev of SEVERITY_ORDER) {
    for (const f of result.findings.filter((x) => x.severity === sev)) {
      const where = f.line ? `line ${f.line}` : 'document';
      lines.push(`    [${sev}][${f.rule}] ${f.title}`);
      lines.push(`      ${where}: ${f.evidence}`);
      lines.push(`      tip: ${f.tip}`);
    }
  }
  return lines.join('\n');
}

function formatReport(report) {
  const lines = [];
  lines.push('deslop-check scan report');
  lines.push('----------------------------------------');
  for (const r of report.files) {
    lines.push(formatFileReport(r));
    lines.push('');
  }
  const s = report.summary;
  lines.push(
    `Summary: ${s.filesScanned} file(s) scanned · Worst score: ${s.worstScore}/100 · Findings: ${s.totalFindings} · Overall: ${s.overallVerdict.label}`,
  );
  if (s.overallVerdict.key === 'CLEAN') {
    lines.push('Reads clean. Ship it.');
  } else if (s.overallVerdict.key === 'SOME_SLOP') {
    lines.push('Readable, but the AI accent is showing — work through the findings above.');
  } else {
    lines.push('This reads machine-generated. Rewrite the flagged passages in your own words.');
  }
  return lines.join('\n');
}

function formatRules() {
  const lines = ['deslop-check rules', '----------------------------------------'];
  for (const r of RULES) {
    lines.push(`[${r.id}] (${r.lang}, ${r.severity}, -${SEVERITY_POINTS[r.severity]} pts) ${r.title}`);
    lines.push(`       ${r.tip}`);
  }
  lines.push('');
  lines.push(`${RULES.length} rules. Scoring: start at 100, deduct per finding (per-rule caps apply).`);
  lines.push('Verdicts: ✅ CLEAN 80–100 · ⚠️ SOME SLOP 50–79 · ❌ FULL SLOP 0–49.');
  return lines.join('\n');
}

module.exports = {
  RULES,
  SEVERITY_POINTS,
  VERDICTS,
  verdictFor,
  scoreFindings,
  scanText,
  scanFile,
  collectFiles,
  scanFiles,
  applyFixes,
  formatFileReport,
  formatReport,
  formatRules,
  TEXT_EXTS,
};
