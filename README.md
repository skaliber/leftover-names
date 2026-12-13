# leftover-names

**Your redaction rules miss things. This loop finds what they missed, then writes the missing rules after reading the whole corpus at once.**

Built with [SubQ](https://subq.ai) Snap (decision model) and Savant (long-context model).

![The loop and its results](docs/card.png)

| On 2,000 rulings the models never saw | Names removed | Clean rulings damaged |
|---|---|---|
| Starting rule | 0 of 896 | 46 of 1,121 |
| Savant, whole corpus, round 1 | 839 (93.6%) | 0 |
| Savant, whole corpus, round 2 | **896 (100%)** | **0** |
| Savant, 32k-sized slice, one round | 830 (92.6%) | 12 |

All data here is synthetic. Read [what these numbers do not show](#what-these-numbers-do-not-show) before quoting them.

## The problem

We run [dosarjust.ro](https://dosarjust.ro), a search engine for Romanian court records. Court rulings name people. A company in a lawsuit should be findable; a private person in a divorce should not.

So we redact with rules. Rules are fast, cheap and auditable. They are also whack-a-mole: courts write the same thing in endless ways, and each new phrasing leaks until someone notices. Nobody can notice by reading millions of rulings.

Two examples of the synthetic text (Romanian, with translation):

```
Constată decesul martorului Andrei Branaru şi introduce moştenitorii.
"Notes the death of witness Andrei Branaru and brings in the heirs."

Obligă la plata sumei de 900 lei către Molcea Maria, în calitate de succesor al pârâtului.
"Orders payment of 900 lei to Molcea Maria, as successor of the defendant."
```

The starting rule in this repo also shows the opposite failure: it redacted institutions, because "claimant County Pension Office" looks like "claimant First Last".

## The loop

```mermaid
flowchart TD
    C[8,000 rulings] --> R[apply current rules]
    R --> S{{"SubQ Snap<br/>is a name still readable?<br/>one call per ruling"}}
    S --> P["one prompt, ~780k tokens<br/>every ruling + flag + current rules"]
    P --> V{{"SubQ Savant<br/>writes the full rule list"}}
    V --> G[guard: compiles, has a name group,<br/>no nested quantifier]
    G -->|next round| R
    G --> E[score on unseen rulings]
```

The model never edits text. It writes regular expressions, which a person can read, diff and test. What runs in production stays deterministic.

## Why a decision model

In production there is no answer key. Something has to look at every single ruling after redaction and say whether a name survived, or the loop has no signal at all.

Snap returns a probability for a typed yes/no question, so it plugs into code with a threshold instead of parsing prose. It is cheap and fast enough to run on everything, not on a sample.

In this run, round 1: 3,661 of 8,000 rulings flagged, **no false alarms, 24 leaks missed** (99.3% caught).

What we tried instead, in our own production pipeline: a spaCy NER pass over 370 case files that Snap had flagged surfaced only 9 entries. Rules alone cannot report what they miss.

## Why long context

A rule has two jobs: catch names, and leave everything else alone. The second job is a claim about the **whole** corpus. A model that sees a slice can only guess.

Savant gets every ruling in one request, flagged ones marked `!`, the rest marked `-`. It can check a pattern against the companies, courts and street names it must not touch. No chunking, no retrieval, no merging rule lists that contradict each other.

The honest version of the comparison: with only a slice, Savant still found most names (92.6%, against 93.6% with everything). The difference was **collateral damage: 12 clean rulings altered with the slice, none with the full corpus**. For a public record, silently deleting a company name is a bug too. This is one run of each, so treat it as a result, not a law.

## The long-running part

| Step | Round 1 | Round 2 |
|---|---|---|
| Snap decisions | 8,000 | 8,000 |
| Flagged | 3,661 | 228 |
| Savant input tokens | 786,392 | 778,072 |
| Savant output tokens (with reasoning) | 36,977 | 16,987 |
| Savant request time | 8.6 min | 4.4 min |
| Rules returned | 18 | 20 |

What keeps it reliable: the Savant request is streamed, so a multi-minute answer does not die on a header timeout; 429 and 5xx are retried with backoff; model output is treated as untrusted and checked before it runs; every round writes its rules and report to disk.

One thing that bit us: our guard first rejected patterns over 1,500 characters, and it silently threw away Savant's most important rule. The score said 47% when the rules deserved 93%. Guards need their own tests, and rejected rules belong in the report.

## Where SubQ sits in DosarJust

```mermaid
flowchart LR
    Q[free-text search] --> G{{"Snap: private person?"}}
    G -->|no| OK[results]
    G -->|yes, or model down| NO[blocked]
    T[redacted rulings] --> D{{"Snap: name left?"}}
    D --> H[flagged text gets reviewed,<br/>rules improved]
    F[one case file] --> X{{"Savant, one of several models:<br/>explain it in plain words"}}
```

- **Search gate.** A visitor types anything. Our rules settle the easy cases; for the rest Snap answers "is this a private person?". Median 0.37 s. If it is slow or down, we block.
- **Leak scan.** Snap went through 1.6 million rulings looking for names our rules had missed, in about three hours of run time, for about $12.50.
- **This repo** is the next step of that scan: let Savant turn the flagged text into rules.

DosarJust is a closed-source production product handling sensitive legal data, so its code stays private. This repo is a clean, self-contained version of the idea, written for it, with no production data and none of our production rules.

## Run it

Node 20+, no dependencies.

```bash
npm test          # offline
npm run verify    # offline: re-score the committed rules

SUBQ_API_KEY=... npm run demo -- --docs=8000 --rounds=2 --small=300
```

| File | What it does |
|---|---|
| [`src/generate.js`](src/generate.js) | seeded synthetic rulings with a long tail of phrasings |
| [`src/subq.js`](src/subq.js) | Snap decisions and streamed Savant calls, `store: false` |
| [`src/run.js`](src/run.js) | the loop and the small-slice comparison |
| [`src/rules.js`](src/rules.js) | guard, redaction and scoring |
| [`results/`](results) | report, rules written by Savant, and the raw log |

## What these numbers do not show

- The data is **synthetic**. Real court text is messier; do not expect 100% there.
- The unseen set uses a different random seed but the **same generator**. It measures whether the rules generalised over names and phrasing families present in the corpus, not phrasings that appear nowhere in it.
- Snap's zero false alarms is on this clean data.
- The model never sees the answer key. It is used only for scoring.

## License

MIT
