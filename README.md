# Pair Scout

A small assigned-source retrieval study related to Jeon and colleagues’ [RAGPPI benchmark](https://aclanthology.org/2026.eacl-long.203/), including Xiang “Anthony” Chen.

[Interactive source review](https://harsh23kashyap.github.io/pair-scout/)

The registered protein-name coverage rule **lost two sources** at the primary top-five cutoff: 491/500 versus 493/500 for entity-only BM25. Paired conditional cluster-bootstrap interval: −1.0 to 0.0 percentage points. There were no fixes and two regressions. The small top-one difference is secondary and does not reverse this result.

## What was run

All 500 gold queries against all 4,220 released abstracts. Three fixed lexical rankings; no gold answers or source-row protein labels used as ranking features. A separate scalar checker reconstructs 4,220,000 score values, 2,110,000 literal-coverage values, all 1,500 rankings and top-ten lists, and the registered bootstrap. A fresh execution reproduced the first records, summary and score archive byte for byte.

This is a lexical retrieval diagnostic, not a reproduction of the authors’ embedding, generation or evaluation pipeline. Assigned references are incomplete relevance labels. Literal name coverage does not establish biomedical correctness. The paper’s corpus counts and evaluation percentage have unresolved internal differences, documented in READING_NOTES.md. No clinical or biological recommendation is produced.

## Reproduce

Use Python 3.14 and Node 24. Install `requirements.txt`, then run:

```sh
python study/check_seals.py
python study/acquire.py
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python study/check.py
node study/check_site.mjs
python study/run.py results/fresh
```

The final command writes a new output directory; it does not overwrite first results. See PROTOCOL.md for the frozen definitions and RESEARCH_STATE.md for the source and execution boundaries.

The website supports all 500 query reviews, comparison baselines, three cutoffs, regression filtering, saved notes and an evidence export. It replays saved rankings and does not run a biomedical model. See LOCAL_QA.md for actual checks and remaining manual gaps.

## Sources and permissions

The dataset is pinned to revision eb247d95374dd1e95ae4cbb28f323004768109d0 and adapted under CC BY 4.0; see THIRD_PARTY_NOTICES.md. Raw corpus and upstream code are not bundled. No upstream root code license was found, and that code was neither executed nor redistributed. This implementation is independently written.
