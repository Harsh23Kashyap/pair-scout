import {
  methods,
  selectedQueries,
  outcome,
  totals,
  review,
} from "./engine.mjs";
const $ = (s) => document.querySelector(s),
  ns = "http://www.w3.org/2000/svg";
let index,
  current,
  selected = "Set_70",
  baseline = "entity_bm25",
  cutoff = 5,
  page = 0,
  request = 0,
  timer = null;
const cache = new Map();
function stop() {
  clearInterval(timer);
  timer = null;
  $("#walk").textContent = "Walk the top ten";
  document
    .querySelectorAll("tr.inspecting")
    .forEach((r) => r.classList.remove("inspecting"));
}
function elSVG(parent, name, attrs, text) {
  const e = document.createElementNS(ns, name);
  Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, String(v)));
  if (text !== undefined) e.textContent = text;
  parent.append(e);
  return e;
}
async function readJSON(path, hash) {
  const r = await fetch(path);
  if (!r.ok) throw Error(path + " returned " + r.status);
  const b = await r.arrayBuffer(),
    h = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", b)),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
  if (h !== hash) throw Error(path + " evidence hash mismatch");
  return JSON.parse(new TextDecoder().decode(b));
}
function list() {
  const focused = document.activeElement?.closest("#cases button")?.dataset.id;
  const rows = selectedQueries(index, $("#search").value, $("#filter").value);
  page = Math.max(
    0,
    Math.min(page, Math.max(0, Math.ceil(rows.length / 20) - 1)),
  );
  $("#cases").replaceChildren();
  rows.slice(page * 20, page * 20 + 20).forEach((c) => {
    const b = document.createElement("button"),
      title = document.createElement("strong"),
      sub = document.createElement("span");
    title.textContent = c.ppi;
    sub.textContent =
      c.id +
      " · source ranks " +
      c.ranks.entity_bm25 +
      " → " +
      c.ranks.pair_coverage;
    b.dataset.id = c.id;
    b.append(title, sub);
    b.setAttribute("aria-pressed", String(c.id === selected));
    b.onclick = () => loadCase(c.id);
    $("#cases").append(b);
  });
  if (focused) document.querySelector(`#cases button[data-id="${focused}"]`)?.focus();
  $("#list-count").textContent =
    rows.length + " matching saved queries. Selected review: " + selected + ".";
  $("#empty").hidden = rows.length > 0;
  $("#page").textContent = rows.length
    ? "Page " + (page + 1) + " / " + Math.ceil(rows.length / 20)
    : "No pages";
  $("#previous").disabled = page === 0;
  $("#next").disabled = (page + 1) * 20 >= rows.length;
}
function drawCurve() {
  const svg = $("#curve");
  svg.replaceChildren();
  elSVG(
    svg,
    "title",
    { id: "curve-title" },
    "Assigned-source recovery at cutoffs one, five and ten: full template 449, 486, 491; entity BM25 458, 493, 496; pair coverage 460, 491, 494.",
  );
  for (let v = 0.88; v <= 1.0001; v += 0.02) {
    const y = 270 - ((v - 0.88) / 0.12) * 220;
    elSVG(svg, "path", {
      d: `M70 ${y}H650`,
      stroke: "#aea999",
      "stroke-width": 1,
    });
    elSVG(svg, "text", { x: 10, y: y + 5 }, Math.round(v * 100) + "%");
  }
  const x = (k) => 70 + ((k - 1) / 9) * 580,
    y = (n) => 270 - ((n / 500 - 0.88) / 0.12) * 220;
  for (const [method, cls] of [
    ["entity_bm25", "baseline"],
    ["pair_coverage", "candidate"],
    ["full_template", "third"],
  ]) {
    const points = [1, 5, 10].map((k) => [x(k), y(totals(index, method, k))]);
    elSVG(svg, "path", {
      d: points.map(([xx, yy], i) => (i ? "L" : "M") + xx + " " + yy).join(""),
      fill: "none",
      class: cls + "-stroke",
      "stroke-width": 3,
      "stroke-dasharray": method === "full_template" ? "5 5" : "none",
    });
    for (const [xx, yy] of points)
      elSVG(svg, "circle", { cx: xx, cy: yy, r: 4, class: cls + "-fill" });
  }
  for (const k of [1, 5, 10])
    elSVG(svg, "text", { x: x(k) - 12, y: 305 }, "Top " + k);
  for (const [i, method] of [
    "entity_bm25",
    "pair_coverage",
    "full_template",
  ].entries()) {
    elSVG(svg, "text", { x: 690, y: 70 + i * 60 }, methods[method]);
    elSVG(
      svg,
      "text",
      { x: 690, y: 94 + i * 60 },
      [1, 5, 10].map((k) => totals(index, method, k)).join(" / "),
    );
  }
}
function render() {
  if (!current) return;
  stop();
  const result = outcome(current, baseline, cutoff),
    a = current.arms[baseline],
    b = current.arms.pair_coverage;
  $("#query-title").textContent = current.ppi;
  $("#reference").textContent =
    "Assigned source " +
    current.reference +
    ". This is the release’s linked abstract, not an exhaustive relevance label.";
  $("#result").textContent =
    result.change +
    " at top " +
    cutoff +
    ". " +
    methods[baseline] +
    ": " +
    (result.baseline ? "recovered" : "outside cutoff") +
    "; pair coverage: " +
    (result.candidate ? "recovered" : "outside cutoff") +
    ".";
  $("#ranks").textContent =
    "Full assigned-source ranks: " +
    methods[baseline] +
    " " +
    a.rank +
    "; pair coverage " +
    b.rank +
    ". Display below clips ranks beyond ten. Whole-corpus recovery at this cutoff: " +
    totals(index, baseline, cutoff) +
    " vs " +
    totals(index, "pair_coverage", cutoff) +
    " of 500.";
  document
    .querySelectorAll("#cutoffs button")
    .forEach((btn) =>
      btn.setAttribute(
        "aria-pressed",
        String(Number(btn.dataset.k) === cutoff),
      ),
    );
  const svg = $("#rank-map");
  svg.replaceChildren();
  elSVG(
    svg,
    "title",
    { id: "rank-title" },
    "Assigned-source rank " + a.rank + " before, " + b.rank + " after",
  );
  const x = (r) => (r > 10 ? 665 : 40 + ((r - 1) / 9) * 520);
  elSVG(svg, "path", {
    d: "M40 55H560M40 115H560",
    stroke: "#aea999",
    "stroke-width": 2,
  });
  for (const k of [1, 5, 10]) elSVG(svg, "text", { x: x(k) - 5, y: 155 }, k);
  elSVG(svg, "text", { x: 630, y: 155 }, ">10");
  elSVG(svg, "circle", { cx: x(a.rank), cy: 55, r: 8, class: "baseline-fill" });
  elSVG(svg, "circle", {
    cx: x(b.rank),
    cy: 115,
    r: 8,
    class: "candidate-fill",
  });
  elSVG(svg, "text", { x: 40, y: 25 }, methods[baseline] + " · rank " + a.rank);
  elSVG(svg, "text", { x: 40, y: 95 }, "Pair coverage · rank " + b.rank);
  $("#ranking").replaceChildren();
  for (let i = 0; i < 10; i++) {
    const tr = document.createElement("tr"),
      th = document.createElement("th");
    th.scope = "row";
    th.textContent = i + 1;
    tr.append(th);
    for (const doc of [a.top10[i], b.top10[i]]) {
      const td = document.createElement("td"),
        p = document.createElement("p"),
        label = document.createElement("small"),
        score = document.createElement("small");
      p.textContent =
        doc.id + (doc.assigned_reference ? " · assigned source" : "");
      label.textContent =
        doc.ppi + " · " + doc.protein_coverage + "/2 literal names";
      score.textContent = "BM25 score " + doc.score.toFixed(4);
      td.append(p, label, score);
      if (doc.assigned_reference) td.className = "assigned";
      tr.append(td);
    }
    $("#ranking").append(tr);
  }
  $("#table-caption").textContent =
    methods[baseline] + " versus pair coverage: top ten";
  $("#source-link").href =
    "https://huggingface.co/datasets/Youngseung/RAGPPI/blob/eb247d95374dd1e95ae4cbb28f323004768109d0/GroundTruth.csv";
}
async function loadCase(id) {
  const ticket = ++request;
  stop();
  selected = id;
  list();
  $("#workspace").hidden = true;
  $("#export").disabled = true;
  $("#retry").hidden = true;
  $("#status").textContent = "Loading and verifying " + id + "…";
  try {
    const q = index.queries.find((c) => c.id === id);
    let pack = cache.get(q.pack);
    if (!pack) {
      pack = await readJSON("packs/" + q.pack + ".json", index.packs[q.pack]);
      cache.set(q.pack, pack);
    }
    if (ticket !== request) return;
    current = pack.find((c) => c.id === id);
    if (!current) throw Error("Case missing from verified pack");
    try {
      $("#note").value = localStorage.getItem("pair-scout-" + id) || "";
    } catch {
      $("#note").value = "";
    }
    render();
    $("#workspace").hidden = false;
    $("#export").disabled = false;
    $("#status").textContent =
      "Verified " +
      id +
      ". Saved source-retrieval evidence; no biomedical answer generated.";
  } catch (e) {
    if (ticket !== request) return;
    current = null;
    $("#status").textContent =
      "Evidence unavailable: " +
      e.message +
      ". Stale review hidden; export disabled.";
    $("#retry").hidden = false;
  }
}
async function loadIndex() {
  ++request;
  stop();
  $("#workspace").hidden = true;
  $("#review-layout").hidden = true;
  $("#export").disabled = true;
  $("#retry").hidden = true;
  $("#status").textContent = "Loading and verifying the study index…";
  try {
    const r = await fetch("release.json");
    if (!r.ok) throw Error("Release " + r.status);
    const meta = await r.json();
    index = await readJSON("index.json", meta.index_sha256);
    if (index.queries.length !== 500) throw Error("Incomplete query census");
    drawCurve();
    page = Math.floor(index.queries.findIndex((c) => c.id === selected) / 20);
    $("#review-layout").hidden = false;
    await loadCase(selected);
  } catch (e) {
    $("#status").textContent =
      "Study index unavailable: " + e.message + ". Export disabled.";
    $("#retry").hidden = false;
  }
}
$("#retry").onclick = () => (index ? loadCase(selected) : loadIndex());
$("#search").oninput = () => {
  page = 0;
  list();
};
$("#filter").onchange = () => {
  page = 0;
  list();
};
$("#previous").onclick = () => {
  page--;
  list();
};
$("#next").onclick = () => {
  page++;
  list();
};
$("#baseline").onchange = () => {
  baseline = $("#baseline").value;
  render();
};
document.querySelectorAll("#cutoffs button").forEach(
  (b) =>
    (b.onclick = () => {
      cutoff = Number(b.dataset.k);
      render();
    }),
);
$("#note").oninput = () => {
  try {
    localStorage.setItem("pair-scout-" + selected, $("#note").value);
    $("#note-status").textContent =
      "Note saved in this browser; export includes it.";
  } catch {
    $("#note-status").textContent =
      "Storage unavailable. Export to retain this note.";
  }
};
$("#walk").onclick = () => {
  if (timer) {
    stop();
    return;
  }
  const rows = [...document.querySelectorAll("#ranking tr")];
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const i = rows.findIndex((r) => r.classList.contains("inspecting"));
    rows.forEach((r) => r.classList.remove("inspecting"));
    rows[(i + 1) % rows.length].classList.add("inspecting");
    return;
  }
  let i = 0;
  $("#walk").textContent = "Stop walk";
  timer = setInterval(() => {
    rows.forEach((r) => r.classList.remove("inspecting"));
    if (i >= rows.length) {
      stop();
      return;
    }
    rows[i++].classList.add("inspecting");
  }, 500);
};
new IntersectionObserver(
  (es) => {
    if (!es[0].isIntersecting) stop();
  },
  { threshold: 0.05 },
).observe($("#desk"));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
$("#theme").onclick = () => {
  const dark = document.documentElement.dataset.theme !== "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $("#theme").textContent = dark ? "Light mode" : "Dark mode";
};
$("#export").onclick = () => {
  if (!current || $("#workspace").hidden) return;
  const blob = new Blob(
      [
        JSON.stringify(
          review(current, baseline, cutoff, $("#note").value),
          null,
          2,
        ) + "\n",
      ],
      { type: "application/json" },
    ),
    u = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = u;
  a.download = "pair-scout-review.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
};
loadIndex();
