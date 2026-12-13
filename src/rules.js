'use strict';
// A rule is { id, pattern, flags }. Whatever the (?<name>...) group matches is replaced with [NAME].

const BASE_RULES = [
  { id: 'party-role', pattern: '(?:reclamantul|reclamanta|inculpatul) (?<name>\\p{Lu}\\p{Ll}+ \\p{Lu}\\p{Ll}+)', flags: '' },
];

const NESTED_QUANTIFIER = /\([^()]*[+*}]\)\s*[+*{]/;

/** Model output is untrusted: keep only rules that compile, name a group and have no nested quantifier. */
function compile(rules) {
  const ok = [];
  const rejected = [];
  for (const r of rules || []) {
    try {
      if (typeof r.pattern !== 'string' || r.pattern.length > 4000) throw new Error('bad pattern');
      if (!r.pattern.includes('(?<name>')) throw new Error('no name group');
      if (NESTED_QUANTIFIER.test(r.pattern)) throw new Error('nested quantifier');
      const flags = [...new Set(`${r.flags || ''}dgu`)].filter((f) => 'dgimsu'.includes(f)).join('');
      ok.push({ id: String(r.id), re: new RegExp(r.pattern, flags) });
    } catch (e) {
      rejected.push({ id: r?.id, reason: e.message });
    }
  }
  return { ok, rejected };
}

function redact(text, compiled) {
  let out = text;
  for (const { re } of compiled) {
    const spans = [...out.matchAll(re)].map((m) => m.indices.groups?.name).filter(Boolean);
    for (const [start, end] of spans.reverse()) out = `${out.slice(0, start)}[NAME]${out.slice(end)}`;
  }
  return out;
}

/** Scored against the generator's ground truth. The model never sees it. */
function score(docs, compiled) {
  let names = 0;
  let removed = 0;
  let clean = 0;
  let damaged = 0;
  for (const d of docs) {
    const out = redact(d.text, compiled);
    for (const n of d.names) {
      names += 1;
      if (!n.split(' ').some((part) => part.length > 2 && out.includes(part))) removed += 1;
    }
    if (d.names.length === 0) {
      clean += 1;
      if (out !== d.text) damaged += 1;
    }
  }
  return { names, removed, recall: names ? removed / names : 1, clean, damaged };
}

module.exports = { BASE_RULES, compile, redact, score };
