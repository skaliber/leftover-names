'use strict';
// 1. rules redact the corpus  2. Snap flags what still has a name  3. Savant reads ALL of it at once and writes rules.
const fs = require('fs');
const path = require('path');
const { generate } = require('./generate');
const { BASE_RULES, compile, redact, score } = require('./rules');
const { nameLeft, savant } = require('./subq');

const arg = (k, d) => Number(process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d);
const OUT = path.join(__dirname, '..', 'results');

const SYSTEM = `You maintain the redaction rules of a Romanian court records search engine.
A rule is {"id","pattern","flags"}: pattern is a JavaScript regular expression (flags d, g, u are added for you) and the text matched by its (?<name>...) group is replaced with [NAME].
You get the current rules and EVERY document in the corpus, after redaction. Lines starting with ! were flagged by a detector as still containing a private person's name; lines starting with - were not flagged.
Write the full new rule list. Generalise over sentence shapes, never list individual names. No rule may touch companies, institutions, courts, streets or legal wording: check each rule against the whole corpus. No nested quantifiers.
Reply with JSON only: {"rules":[...]}`;

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}

async function detect(docs, compiled) {
  const redacted = docs.map((d) => redact(d.text, compiled));
  const p = await pool(redacted, 12, nameLeft);
  return redacted.map((text, i) => ({ text, flagged: p[i] >= 0.5, truth: docs[i].names.length > 0 && !docs[i].names.every((n) => !text.includes(n)) }));
}

async function writeRules(rows, rules) {
  const corpus = rows.map((r) => `${r.flagged ? '!' : '-'} ${r.text}`).join('\n');
  const reply = await savant(SYSTEM, `CURRENT RULES\n${JSON.stringify(rules)}\n\nCORPUS (${rows.length} documents)\n${corpus}`);
  const json = reply.text.slice(reply.text.indexOf('{'), reply.text.lastIndexOf('}') + 1);
  return { ...reply, rules: JSON.parse(json).rules };
}

async function main() {
  const size = arg('docs', 8000);
  const rounds = arg('rounds', 2);
  const train = generate(size, 1);
  const holdout = generate(2000, 2);
  fs.mkdirSync(OUT, { recursive: true });
  const report = { docs: size, holdoutDocs: holdout.length, before: score(holdout, compile(BASE_RULES).ok), rounds: [] };
  console.log('before', report.before);

  let rules = BASE_RULES;
  for (let round = 1; round <= rounds; round += 1) {
    const compiled = compile(rules).ok;
    const rows = await detect(train, compiled);
    const flagged = rows.filter((r) => r.flagged).length;
    console.log(`round ${round}: Snap flagged ${flagged}/${rows.length}`);
    const reply = await writeRules(rows, rules);
    const next = compile(reply.rules);
    const holdoutScore = score(holdout, next.ok);
    report.rounds.push({
      round, flagged,
      snapHits: rows.filter((r) => r.flagged && r.truth).length,
      snapFalseAlarms: rows.filter((r) => r.flagged && !r.truth).length,
      snapMissed: rows.filter((r) => !r.flagged && r.truth).length,
      usage: reply.usage, seconds: reply.seconds, rules: next.ok.length, rejected: next.rejected, holdout: holdoutScore,
    });
    console.log(report.rounds.at(-1));
    rules = reply.rules;
    fs.writeFileSync(path.join(OUT, `rules-round${round}.json`), JSON.stringify(rules, null, 2));
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  }

  // Same task, same model, but only what fits a 32k-token window (~300 documents).
  const small = arg('small', 300);
  const rows = await detect(train.slice(0, small), compile(BASE_RULES).ok);
  const reply = await writeRules(rows, BASE_RULES);
  report.smallWindow = { docs: small, usage: reply.usage, holdout: score(holdout, compile(reply.rules).ok) };
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log('small window', report.smallWindow);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
