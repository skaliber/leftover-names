'use strict';
// Re-score the rules Savant wrote, against a freshly generated holdout. No API key, no network.
const { generate } = require('./generate');
const { BASE_RULES, compile, score } = require('./rules');

const holdout = generate(2000, 2);
for (const [label, rules] of [
  ['starting rule', BASE_RULES],
  ['after round 1', require('../results/rules-round1.json')],
  ['after round 2', require('../results/rules-round2.json')],
]) {
  const s = score(holdout, compile(rules).ok);
  console.log(`${label.padEnd(14)} names removed ${s.removed}/${s.names} (${(100 * s.recall).toFixed(1)}%)   clean rulings damaged ${s.damaged}/${s.clean}`);
}
