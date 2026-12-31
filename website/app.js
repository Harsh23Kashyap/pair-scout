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
  timer = null,
  walkIndex = -1;
const cache = new Map();
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const ready = () => current && !$("#workspace").hidden;
function stop(clear = true) {
  clearInterval(timer);
  timer = null;
  $("#walk").textContent = motion.matches
    ? "Next saved rank"
    : "Walk the top ten";
  if (clear) {
    walkIndex = -1;
    $("#walk-status").textContent = "No rank highlighted.";
    document
      .querySelectorAll("#ranking tr.inspecting")
      .forEach((row) => row.classList.remove("inspecting"));
  }
}
function markRank() {
  const rows = [...$("#ranking").rows];
  rows.forEach((row, i) => row.classList.toggle("inspecting", i === walkIndex));
  rows[walkIndex]?.scrollIntoView({
    block: "nearest",
    inline: "nearest",
    behavior: "instant",
  });
  $("#walk-status").textContent =
    walkIndex < 0
      ? "No rank highlighted."
      : `Inspecting saved rank ${walkIndex + 1} of 10${timer ? "; walk running." : "; walk stopped."}`;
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
  if (!index) return;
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
  if (focused)
    document.querySelector(`#cases button[data-id="${focused}"]`)?.focus();
  $("#list-count").textContent =
    rows.length + " matching saved queries. Selected review: " + selected + ".";
  $("#empty").hidden = rows.length > 0;
  $("#clear-search").hidden =
    !$("#search").value && $("#filter").value === "all";
  const selectedPosition = rows.findIndex((row) => row.id === selected);
  $("#selection-note").hidden =
    selectedPosition >= page * 20 && selectedPosition < (page + 1) * 20;
  $("#selection-note").textContent =
    selectedPosition < 0
      ? `${selected} remains selected, outside the current search or filter. Show all queries to return to it.`
      : `${selected} remains selected while you browse another page.`;
  $("#page").textContent = rows.length
    ? "Page " + (page + 1) + " / " + Math.ceil(rows.length / 20)
    : "No pages";
  $("#previous").disabled = page === 0;
  $("#next").disabled = (page + 1) * 20 >= rows.length;
}
function drawCurve() {
  if (!index) return;
  const svg = $("#curve"),
    width = svg.parentElement.getBoundingClientRect().width;
  if (!width) return;
  const left = 44,
    right = width - 16,
    top = 28,
    bottom = 240,
    x = (k) => left + ((k - 1) / 9) * (right - left),
    y = (count) => bottom - ((count / 500 - 0.88) / 0.12) * (bottom - top);
  svg.setAttribute("viewBox", `0 0 ${width} 300`);
  svg.replaceChildren();
  elSVG(
    svg,
    "title",
    { id: "curve-title" },
    "Assigned-source recovery at top one, five and ten; exact counts are listed below the plot",
  );
  for (let percent = 88; percent <= 100; percent += 2) {
    const yy = bottom - ((percent - 88) / 12) * (bottom - top);
    elSVG(svg, "line", {
      x1: left,
      x2: right,
      y1: yy,
      y2: yy,
      class: "plot-grid",
    });
    elSVG(
      svg,
      "text",
      { x: left - 8, y: yy + 5, "text-anchor": "end" },
      `${percent}%`,
    );
  }
  for (const [method, cls] of [
    ["entity_bm25", "baseline"],
    ["pair_coverage", "candidate"],
    ["full_template", "third"],
  ]) {
    const points = [1, 5, 10].map((k) => [
      x(k),
      y(totals(index, method, k)),
      k,
    ]);
    elSVG(svg, "path", {
      d: points.map(([xx, yy], i) => (i ? "L" : "M") + xx + " " + yy).join(""),
      class: cls + "-stroke recovery-line",
      fill: "none",
      "stroke-width": 2,
      "stroke-dasharray": method === "full_template" ? "5 5" : "none",
    });
    for (const [xx, yy, k] of points) {
      const attrs = {
        "data-method": method,
        "data-cutoff": k,
        class: cls + "-fill",
      };
      if (method === "pair_coverage")
        elSVG(svg, "path", { ...attrs, d: `M${xx} ${yy - 5}l5 5-5 5-5-5Z` });
      else if (method === "full_template")
        elSVG(svg, "rect", {
          ...attrs,
          x: xx - 4,
          y: yy - 4,
          width: 8,
          height: 8,
        });
      else elSVG(svg, "circle", { ...attrs, cx: xx, cy: yy, r: 4 });
    }
  }
  for (const k of [1, 5, 10])
    elSVG(
      svg,
      "text",
      { x: x(k), y: 272, "text-anchor": k === 10 ? "end" : "middle" },
      `Top ${k}`,
    );
}
function drawRankMap() {
  if (!current) return;
  const svg = $("#rank-map"),
    width = svg.parentElement.getBoundingClientRect().width;
  if (!width) return;
  const left = 12,
    ten = width - 72,
    beyond = width - 18,
    x = (rank) => (rank > 10 ? beyond : left + ((rank - 1) / 9) * (ten - left));
  svg.setAttribute("viewBox", `0 0 ${width} 190`);
  svg.replaceChildren();
  elSVG(
    svg,
    "title",
    { id: "rank-title" },
    `Assigned-source rank ${current.arms[baseline].rank} before, ${current.arms.pair_coverage.rank} after`,
  );
  for (const [method, cls, y] of [
    [baseline, "baseline", 56],
    ["pair_coverage", "candidate", 132],
  ]) {
    const rank = current.arms[method].rank;
    elSVG(
      svg,
      "text",
      { x: left, y: y - 24 },
      `${methods[method]} · rank ${rank}`,
    );
    elSVG(svg, "line", { x1: left, x2: ten, y1: y, y2: y, class: "rank-rail" });
    elSVG(svg, "line", {
      x1: ten + 8,
      x2: beyond,
      y1: y,
      y2: y,
      class: "rank-gap",
    });
    elSVG(svg, "circle", {
      cx: x(rank),
      cy: y,
      r: 6,
      class: cls + "-fill",
      "data-rank-method": method,
      "data-rank": rank,
    });
  }
  for (const k of [1, 5, 10])
    elSVG(svg, "text", { x: x(k), y: 174, "text-anchor": "middle" }, k);
  elSVG(svg, "text", { x: width - 4, y: 174, "text-anchor": "end" }, ">10");
}
function render() {
  if (!current) return;
  stop();
  const result = outcome(current, baseline, cutoff),
    a = current.arms[baseline],
    b = current.arms.pair_coverage;
  $("#baseline").value = baseline;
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
    ". Ranks 1–10 are evenly spaced; the separated >10 endpoint groups all larger ranks. Whole-corpus recovery at this cutoff: " +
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
  drawRankMap();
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
async function loadCase(id, focusTarget) {
  if (!index) return false;
  const ticket = ++request;
  stop();
  selected = id;
  current = undefined;
  list();
  $("#workspace").hidden = true;
  $("#export").disabled = true;
  $("#walk").disabled = true;
  if ($("#retry").getAttribute("aria-disabled") !== "true")
    $("#retry").hidden = true;
  $("#status").textContent = "Loading and verifying " + id + "…";
  try {
    const q = index.queries.find((c) => c.id === id);
    let pack = cache.get(q.pack);
    if (!pack) {
      pack = await readJSON("packs/" + q.pack + ".json", index.packs[q.pack]);
      cache.set(q.pack, pack);
    }
    if (ticket !== request) return false;
    current = pack.find((c) => c.id === id);
    if (!current) throw Error("Case missing from verified pack");
    try {
      const saved = localStorage.getItem("pair-scout-" + id);
      $("#note").value = saved || "";
      $("#note-status").textContent = saved
        ? "Saved note restored for this query; export includes it."
        : "No saved note for this query. Notes stay in this browser; export includes the current note.";
    } catch {
      $("#note").value = "";
      $("#note-status").textContent =
        "Storage unavailable. Export to retain this note.";
    }
    render();
    $("#workspace").hidden = false;
    $("#export").disabled = false;
    $("#walk").disabled = false;
    drawRankMap();
    $("#status").textContent =
      "Verified " +
      id +
      ". Saved source-retrieval evidence; no biomedical answer generated.";
    const active = document.activeElement;
    if (
      focusTarget === "case" &&
      (active === document.body ||
        active.id === "retry" ||
        active.closest("#cases"))
    )
      (
        document.querySelector(`#cases button[data-id="${id}"]`) ||
        $("#query-title")
      ).focus({ preventScroll: true });
    $("#retry").hidden = true;
    return true;
  } catch (e) {
    if (ticket !== request) return false;
    current = null;
    $("#status").textContent =
      "Evidence unavailable: " +
      e.message +
      ". Stale review hidden; export disabled.";
    $("#retry").hidden = false;
  }
}
async function loadIndex(focusRetry = false) {
  const ticket = ++request;
  stop();
  index = undefined;
  current = undefined;
  $("#curve").replaceChildren();
  elSVG(
    $("#curve"),
    "title",
    { id: "curve-title" },
    "Recovery plot unavailable until the saved index is verified",
  );
  $("#curve-legend").replaceChildren();
  $("#census-rows").replaceChildren();
  $("#curve-status").textContent =
    "The recovery plot appears after the saved index is verified.";
  $("#workspace").hidden = true;
  $("#review-layout").hidden = true;
  $("#export").disabled = true;
  $("#walk").disabled = true;
  if ($("#retry").getAttribute("aria-disabled") !== "true")
    $("#retry").hidden = true;
  $("#status").textContent = "Loading and verifying the study index…";
  try {
    const r = await fetch("release.json");
    if (!r.ok) throw Error("Release " + r.status);
    const meta = await r.json();
    if (
      meta.index_sha256 !==
      "7ac9a105fa8e9c3c344f26fc82dac7bb41877e7389f060b7d3c3341bdd080689"
    )
      throw Error("Release does not match the recorded index");
    const nextIndex = await readJSON("index.json", meta.index_sha256);
    if (ticket !== request) return false;
    index = nextIndex;
    if (index.queries.length !== 500) throw Error("Incomplete query census");
    drawCurve();
    for (const [method, shape] of [
      ["entity_bm25", "Circle"],
      ["pair_coverage", "Diamond"],
      ["full_template", "Square"],
    ]) {
      const counts = [1, 5, 10].map((k) => totals(index, method, k)),
        item = document.createElement("p"),
        title = document.createElement("strong"),
        values = document.createElement("span");
      title.textContent = `${shape}: ${methods[method]}`;
      values.textContent = `${counts.join(" / ")} of 500`;
      item.append(title, values);
      $("#curve-legend").append(item);
      const row = document.createElement("tr");
      [
        methods[method],
        ...counts.map((n) => `${n} / 500 (${(n / 5).toFixed(1)}%)`),
      ].forEach((text, i) => {
        const cell = document.createElement(i ? "td" : "th");
        if (!i) cell.scope = "row";
        cell.textContent = text;
        row.append(cell);
      });
      $("#census-rows").append(row);
    }
    $("#curve-status").textContent =
      "All 500 saved queries. The vertical scale spans 88–100%; counts below are top 1 / top 5 / top 10. Shapes identify methods as well as color.";
    page = Math.floor(index.queries.findIndex((c) => c.id === selected) / 20);
    $("#review-layout").hidden = false;
    await loadCase(selected, focusRetry ? "case" : undefined);
  } catch (e) {
    if (ticket !== request) return false;
    $("#status").textContent =
      "Study index unavailable: " + e.message + ". Export disabled.";
    $("#retry").hidden = false;
  }
}
$("#retry").onclick = async () => {
  const retry = $("#retry");
  if (retry.getAttribute("aria-disabled") === "true") return;
  retry.setAttribute("aria-disabled", "true");
  try {
    if (index) await loadCase(selected, "case");
    else await loadIndex(true);
  } finally {
    retry.removeAttribute("aria-disabled");
  }
};
$("#search").oninput = () => {
  if (!index) return;
  stop();
  page = 0;
  list();
};
$("#filter").onchange = () => {
  if (!index) return;
  stop();
  page = 0;
  list();
};
$("#previous").onclick = () => {
  if (!index) return;
  stop();
  page--;
  list();
};
$("#next").onclick = () => {
  if (!index) return;
  stop();
  page++;
  list();
};
$("#baseline").onchange = () => {
  if (!ready()) return;
  baseline = $("#baseline").value;
  render();
};
document.querySelectorAll("#cutoffs button").forEach(
  (b) =>
    (b.onclick = () => {
      if (!ready()) return;
      cutoff = Number(b.dataset.k);
      render();
    }),
);
$("#note").oninput = () => {
  if (!ready()) return;
  stop();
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
  if (!ready()) return;
  if (timer) {
    stop(false);
    markRank();
    return;
  }
  if (motion.matches) {
    walkIndex = (walkIndex + 1) % 10;
    markRank();
    return;
  }
  stop();
  $("#ranking").parentElement.parentElement.scrollIntoView({
    block: "center",
    behavior: "instant",
  });
  walkIndex = 0;
  $("#walk").textContent = "Pause rank walk";
  timer = setInterval(() => {
    walkIndex++;
    if (walkIndex >= 9) {
      walkIndex = 9;
      stop(false);
    }
    markRank();
  }, 500);
  markRank();
};
new IntersectionObserver(
  (es) => {
    if (!es[0].isIntersecting) stop();
  },
  { threshold: 0.05 },
).observe($(".ranking-scroll"));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
$("#theme").onclick = () => {
  const dark = document.documentElement.dataset.theme !== "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $("#theme").textContent = dark ? "Light mode" : "Dark mode";
};
$("#export").onclick = () => {
  if (!ready()) return;
  stop(false);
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
$("#clear-search").onclick = () => {
  if (!index) return;
  stop();
  $("#search").value = "";
  $("#filter").value = "all";
  page = Math.floor(index.queries.findIndex((c) => c.id === selected) / 20);
  list();
  (
    document.querySelector(`#cases button[data-id="${selected}"]`) ||
    $("#search")
  ).focus({ preventScroll: true });
};
document.querySelector(".primary").onclick = async (event) => {
  if (!index) return;
  event.preventDefault();
  const source = event.currentTarget;
  history.replaceState(null, "", "#desk");
  $("#search").value = "";
  $("#filter").value = "all";
  baseline = "entity_bm25";
  cutoff = 5;
  $("#baseline").value = baseline;
  page = Math.floor(index.queries.findIndex((c) => c.id === "Set_70") / 20);
  if (await loadCase("Set_70")) {
    if (
      document.activeElement === source ||
      document.activeElement === document.body
    )
      $("#query-title").focus();
  }
};
$("#note").addEventListener("focus", () => stop());
motion.addEventListener("change", () => {
  stop();
  $("#walk-status").textContent = "No rank highlighted.";
});
new ResizeObserver(() => {
  drawCurve();
  drawRankMap();
}).observe($("#curve").parentElement);
new ResizeObserver(drawRankMap).observe($("#rank-map").parentElement);
stop();
loadIndex();
