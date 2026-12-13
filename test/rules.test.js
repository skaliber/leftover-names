'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { generate } = require('../src/generate');
const { compile, redact, score, BASE_RULES } = require('../src/rules');

test('corpus is deterministic', () => {
  assert.deepStrictEqual(generate(50, 7), generate(50, 7));
});

test('only the name group is replaced', () => {
  const { ok } = compile(BASE_RULES);
  assert.strictEqual(redact('cererea formulată de reclamantul Vârdescu Ion.', ok), 'cererea formulată de reclamantul [NAME].');
});

test('unsafe or useless model rules are rejected', () => {
  const { ok, rejected } = compile([
    { id: 'redos', pattern: '(?<name>(a+)+)$' },
    { id: 'nogroup', pattern: 'abc' },
    { id: 'broken', pattern: '(?<name>' },
  ]);
  assert.strictEqual(ok.length, 0);
  assert.strictEqual(rejected.length, 3);
});

test('a rule that eats everything is reported as damage', () => {
  const { ok } = compile([{ id: 'greedy', pattern: '(?<name>\\p{Lu}\\p{Ll}+)' }]);
  const s = score(generate(200, 3), ok);
  assert.strictEqual(s.damaged, s.clean);
});
