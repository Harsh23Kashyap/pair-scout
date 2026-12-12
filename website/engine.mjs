export const methods = {
  entity_bm25: "Entity BM25",
  pair_coverage: "Pair coverage",
  full_template: "Full template",
};
export function selectedQueries(index, search, filter) {
  const q = search.trim().toLowerCase();
  return index.queries.filter(
    (c) =>
      (c.id + " " + c.ppi).toLowerCase().includes(q) &&
      (filter === "all" ||
        (filter === "lost" &&
          c.ranks.entity_bm25 <= 5 &&
          c.ranks.pair_coverage > 5) ||
        (filter === "misses" && c.ranks.entity_bm25 > 5)),
  );
}
export function outcome(c, baseline, k) {
  const a = c.arms[baseline].rank <= k,
    b = c.arms.pair_coverage.rank <= k;
  return {
    baseline: a,
    candidate: b,
    change:
      b && !a ? "Recovered" : !b && a ? "Displaced" : "Same cutoff outcome",
  };
}
export function totals(index, method, k) {
  return index.queries.filter((c) => c.ranks[method] <= k).length;
}
export function review(c, baseline, k, note) {
  return {
    study: "Pair Scout: assigned-source retrieval",
    dataset: "Youngseung/RAGPPI",
    revision: "eb247d95374dd1e95ae4cbb28f323004768109d0",
    query: c.ppi,
    set: c.id,
    assigned_reference: c.reference,
    baseline,
    cutoff: k,
    result: outcome(c, baseline, k),
    rankings: c.arms,
    review_note: note,
    scope:
      "Closed4220abstractcorpus,500goldqueries. No biomedical correctness, complete relevance, therapeutic advice or end-to-endRAG quality claim.",
  };
}
