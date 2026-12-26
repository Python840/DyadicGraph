import { EXAMPLE_GRAPHS, powersOfTwo } from "./examples.js";
import { GraphCanvas } from "./canvas.js";
import { callDyadicGraph } from "./backend.js";

function regularPolygon(n, radius = 148, offsetDeg = -90) {
  return Array.from({ length: n }, (_, i) => {
    const rad = ((offsetDeg + (360 * i) / Math.max(n, 1)) * Math.PI) / 180;
    return { x: radius * Math.cos(rad), y: radius * Math.sin(rad) };
  });
}

const state = {
  graph: EXAMPLE_GRAPHS.petersen,
  mode: "inspect",          // inspect | cycles | catalog
  cycleTab: "find",         // find | spectrum | verify
  catalogTab: "census",     // census | scan | enumerate
  overlay: "default",       // default | bipartition | components | induced
  findMode: "dyadic",       // dyadic | custom
  censusMode: "dyadic",     // dyadic | custom
  inducedVertices: new Set([0, 1, 2, 3, 4]),
  verifyClickMode: false,
  drawerOpen: false,
  lastCli: { cmd: "", exit: 0, json: {} },
};

/* ---------- Smooth Animated Floating Tooltip ---------- */
const tooltipEl = document.getElementById("floating-tooltip");
const tipTitleEl = document.getElementById("tip-title");
const tipSubEl = document.getElementById("tip-sub");
const tipKbdEl = document.getElementById("tip-kbd");
let tipTimer = null;

function showTooltip(target, { title, sub = "", kbd = "" }, immediate = false) {
  clearTimeout(tipTimer);
  const open = () => {
    tipTitleEl.textContent = title;
    tipSubEl.textContent = sub;
    tipKbdEl.textContent = kbd;

    const rect = target.getBoundingClientRect();
    const tipRect = tooltipEl.getBoundingClientRect();
    const w = tipRect.width || 200;
    const h = tipRect.height || 42;

    let x = rect.left + rect.width / 2 - w / 2;
    let y = rect.bottom + 8;

    if (y + h > window.innerHeight - 10) {
      y = rect.top - h - 8;
    }
    x = Math.max(10, Math.min(window.innerWidth - w - 10, x));

    tooltipEl.style.setProperty("--tx", `${Math.round(x)}px`);
    tooltipEl.style.setProperty("--ty", `${Math.round(y)}px`);
    tooltipEl.classList.add("is-visible");
    tooltipEl.setAttribute("aria-hidden", "false");
  };

  if (immediate || tooltipEl.classList.contains("is-visible")) {
    open();
  } else {
    tipTimer = setTimeout(open, 220);
  }
}

function hideTooltip() {
  clearTimeout(tipTimer);
  tooltipEl.classList.remove("is-visible");
  tooltipEl.setAttribute("aria-hidden", "true");
}

document.addEventListener("pointerover", (e) => {
  const el = e.target.closest("[data-tip]");
  if (!el) return;
  showTooltip(el, {
    title: el.dataset.tip,
    sub: el.dataset.tipSub || "",
    kbd: el.dataset.tipKbd || "",
  });
});

document.addEventListener("pointerout", (e) => {
  if (e.target.closest("[data-tip]")) hideTooltip();
});

document.addEventListener("focusin", (e) => {
  const el = e.target.closest("[data-tip]");
  if (el) {
    showTooltip(el, {
      title: el.dataset.tip,
      sub: el.dataset.tipSub || "",
      kbd: el.dataset.tipKbd || "",
    }, true);
  }
});

document.addEventListener("focusout", (e) => {
  if (e.target.closest("[data-tip]")) hideTooltip();
});

/* ---------- Canvas Initialization ---------- */
const canvas = new GraphCanvas(document.getElementById("graph-svg"), {
  onNodeClick: handleCanvasNodeClick,
  onTooltipShow: (el, content) => showTooltip(el, content, true),
  onTooltipHide: hideTooltip,
});

function handleCanvasNodeClick(v) {
  if (state.overlay === "induced") {
    if (state.inducedVertices.has(v)) {
      if (state.inducedVertices.size > 1) state.inducedVertices.delete(v);
    } else {
      state.inducedVertices.add(v);
    }
    canvas.setInducedSet(state.inducedVertices);
    renderInducedSection();
    return;
  }

  if (state.mode === "cycles" && state.cycleTab === "verify" && state.verifyClickMode) {
    const input = document.getElementById("verify-cycle-input");
    const tokens = input.value.trim() ? input.value.trim().split(/[\s,]+/) : [];
    tokens.push(String(v));
    input.value = tokens.join(" ");
    runVerify(true);
  }
}

/* ---------- CLI JSON Drawer ---------- */
function setCliPreview(cmd, payload, exitCode = 0) {
  state.lastCli = { cmd, exit: exitCode, json: payload };
  document.getElementById("drawer-cmd").textContent = cmd;
  const exitEl = document.getElementById("drawer-exit");
  exitEl.textContent = `exit ${exitCode}`;
  exitEl.classList.toggle("is-err", exitCode !== 0);
  document.getElementById("drawer-output").textContent =
    typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
}

function toggleDrawer(force) {
  state.drawerOpen = typeof force === "boolean" ? force : !state.drawerOpen;
  const drawer = document.getElementById("json-drawer");
  drawer.classList.toggle("is-open", state.drawerOpen);
  drawer.setAttribute("aria-hidden", String(!state.drawerOpen));
  document.getElementById("btn-json-drawer").classList.toggle("is-active", state.drawerOpen);
}

/* ---------- Graph Selection & Popover Menu ---------- */
function renderGraphMenu() {
  const list = document.getElementById("graph-menu-list");
  list.innerHTML = "";
  for (const g of Object.values(EXAMPLE_GRAPHS)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `menu-item${state.graph.id === g.id ? " is-selected" : ""}`;
    btn.innerHTML = `
      <span class="menu-item-main">
        <span class="menu-item-title">${g.name}</span>
        <span class="menu-item-sub">${g.subtitle}</span>
      </span>
      <span class="kbd">${g.order}v</span>
    `;
    btn.addEventListener("click", () => {
      loadGraph(g);
      document.getElementById("graph-picker-popover").hidePopover?.();
    });
    list.appendChild(btn);
  }
}

async function loadGraph(graph, { refreshFromBackend = true } = {}) {
  let active = graph;
  if (refreshFromBackend) {
    try {
      const live = await callDyadicGraph({
        op: "inspect",
        graph6: graph.graph6,
        format: "graph6",
        name: graph.name,
        source_path: graph.sourcePath || "graph",
      });
      active = {
        ...graph,
        ...live,
        id: graph.id || `g-${live.graph6}`,
        positions: graph.positions || regularPolygon(live.summary.order),
      };
    } catch (err) {
      setCliPreview(`dyadicgraph inspect ${graph.sourcePath || "graph"}`, { error: String(err) }, 2);
    }
  }

  state.graph = active;
  state.inducedVertices = new Set(Array.from({ length: Math.min(4, active.summary.order) }, (_, i) => i));

  document.getElementById("active-graph-name").textContent = active.name;
  document.getElementById("active-graph-meta").textContent = `${active.summary.order}v · ${active.summary.size}e`;
  document.getElementById("caption-g6").textContent = active.graph6;

  canvas.setGraph(active);
  canvas.setInducedSet(state.inducedVertices);
  canvas.setOverlay(state.overlay);

  const slider = document.getElementById("spectrum-max-length");
  slider.max = String(Math.max(3, active.summary.order));
  slider.value = slider.max;
  document.getElementById("spectrum-unbounded").checked = true;

  renderGraphMenu();
  renderInspectView();
  syncIoDialogFields();

  if (state.mode === "cycles") {
    if (state.cycleTab === "find") await runFind(true);
    else if (state.cycleTab === "spectrum") await renderSpectrumView();
    else await runVerify(true);
  } else {
    updateDyadicLabel();
    setCliPreview(`dyadicgraph inspect ${active.sourcePath || "graph"}`, active.summary, 0);
  }
}

/* ---------- MODE 1: INSPECT ---------- */
function renderInspectView() {
  const { summary, components, bipartition } = state.graph;

  const metrics = [
    { label: "Order (n)", value: summary.order, tip: "Number of vertices" },
    { label: "Size (m)", value: summary.size, tip: "Number of undirected edges" },
    { label: "Girth", value: summary.girth ?? "∞", tip: "Shortest simple cycle length (null for forest)", cls: summary.girth ? "" : "is-muted" },
    { label: "Bipartite", value: summary.bipartite ? "Yes" : "No", tip: "2-colorable without odd cycles", cls: summary.bipartite ? "is-green" : "is-muted" },
  ];

  document.getElementById("metrics-grid").innerHTML = metrics
    .map(
      (m) => `
      <div class="metric-cell" data-tip="${m.label}" data-tip-sub="${m.tip}">
        <span class="metric-label">${m.label}</span>
        <span class="metric-value ${m.cls || ""}">${m.value}</span>
      </div>`
    )
    .join("");

  document.getElementById("degree-range-meta").textContent = `δ = ${summary.minimum_degree} · Δ = ${summary.maximum_degree}`;
  const histEl = document.getElementById("degree-histogram");
  const entries = Object.entries(summary.degree_histogram);
  const maxCount = Math.max(...entries.map(([, c]) => c), 1);
  histEl.innerHTML = entries
    .map(
      ([deg, count]) => `
      <div class="hist-row">
        <span class="hist-key">deg ${deg}</span>
        <div class="hist-track"><div class="hist-fill" style="width:${(count / maxCount) * 100}%"></div></div>
        <span class="hist-val">${count}</span>
      </div>`
    )
    .join("");

  document.getElementById("components-meta").textContent =
    `${components.length} ${components.length === 1 ? "component" : "components"} · sizes [${summary.component_sizes.join(", ")}]`;
  const compEl = document.getElementById("components-list");
  compEl.innerHTML = "";
  components.forEach((comp, idx) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.textContent = `C${idx + 1}: {${comp.join(", ")}}`;
    chip.dataset.tip = `Component ${idx + 1}`;
    chip.dataset.tipSub = "Click to tint connected components on canvas";
    chip.addEventListener("click", () => setOverlay("components"));
    compEl.appendChild(chip);
  });

  document.getElementById("bipartite-status").textContent = bipartition ? "2-colorable" : "Odd cycle present";
  const bipBox = document.getElementById("bipartition-box");
  if (bipartition) {
    bipBox.innerHTML = `
      <div class="partition-row"><span class="partition-dot" style="background:var(--accent-blue)"></span>A = {${bipartition[0].join(", ")}}</div>
      <div class="partition-row"><span class="partition-dot" style="background:var(--accent-green)"></span>B = {${bipartition[1].join(", ")}}</div>
    `;
  } else {
    bipBox.innerHTML = `<div class="inline-note">None — graph contains an odd simple cycle.</div>`;
  }

  renderInducedSection();
}

async function renderInducedSection() {
  const n = state.graph.summary.order;
  const picker = document.getElementById("induced-vertex-picker");
  picker.innerHTML = "";
  for (let i = 0; i < n; i++) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `v-chip${state.inducedVertices.has(i) ? " is-selected" : ""}`;
    b.textContent = String(i);
    b.addEventListener("click", () => {
      if (state.inducedVertices.has(i)) {
        if (state.inducedVertices.size > 1) state.inducedVertices.delete(i);
      } else {
        state.inducedVertices.add(i);
      }
      setOverlay("induced");
      canvas.setInducedSet(state.inducedVertices);
      renderInducedSection();
    });
    picker.appendChild(b);
  }

  const vertices = [...state.inducedVertices].sort((a, b) => a - b);
  try {
    const res = await callDyadicGraph({
      op: "induced_subgraph",
      graph6: state.graph.graph6,
      format: "graph6",
      vertices,
    });
    const mapStr = res.mapping.map((oldV, newV) => `${newV}→${oldV}`).join(", ");
    document.getElementById("induced-mapping-preview").textContent =
      `n′=${res.subgraph.summary.order}, m′=${res.subgraph.summary.size} · g6 ${res.subgraph.graph6} · [${mapStr}]`;
  } catch (err) {
    document.getElementById("induced-mapping-preview").textContent = String(err);
  }
}

/* ---------- MODE 2: CYCLES (Find / Spectrum / Verify) ---------- */
function parseLengths(text) {
  return [...new Set(
    text
      .split(/[\s,]+/)
      .map((s) => Number(s))
      .filter((v) => Number.isInteger(v) && v >= 3)
  )].sort((a, b) => a - b);
}

function updateDyadicLabel() {
  const n = state.graph.summary.order;
  const dyadic = powersOfTwo(n);
  document.getElementById("dyadic-n").textContent = String(n);
  document.getElementById("dyadic-targets").textContent = dyadic.length ? dyadic.join(", ") : "none (n < 4)";
}

async function runFind(highlightOnCanvas = true) {
  updateDyadicLabel();
  const g = state.graph;
  const dyadic = state.findMode === "dyadic";
  const customLengths = parseLengths(document.getElementById("find-lengths-input").value);
  const card = document.getElementById("find-result-card");

  if (!dyadic && !customLengths.length) {
    card.innerHTML = `<span class="badge invalid">Invalid Lengths</span><div class="input-help">Provide at least one integer ≥ 3.</div>`;
    return;
  }

  try {
    const res = await callDyadicGraph({
      op: "find",
      graph6: g.graph6,
      format: "graph6",
      dyadic,
      lengths: dyadic ? [] : customLengths,
    });

    if (res.cycle) {
      card.innerHTML = `
        <span class="badge found">Found · length ${res.cycle.length}</span>
        <div class="witness-seq">[${res.cycle.join(", ")}]</div>
        <div class="input-help">Canonical witness (starts at least vertex, v₁ &lt; vₖ₋₁)</div>
      `;
      if (highlightOnCanvas) canvas.setHighlightCycle(res.cycle, "blue");
    } else {
      card.innerHTML = `
        <span class="badge absent">Absent</span>
        <div class="input-help">Exact search exhausted target lengths [${res.lengths.join(", ")}] with no simple cycle.</div>
      `;
      if (highlightOnCanvas) canvas.setHighlightCycle(null);
    }

    const flagStr = dyadic ? "--dyadic" : customLengths.map((k) => `--length ${k}`).join(" ");
    setCliPreview(`dyadicgraph find ${g.sourcePath || "graph"} ${flagStr}`, res, 0);
  } catch (err) {
    card.innerHTML = `<span class="badge invalid">Error</span><div class="input-help">${err}</div>`;
    setCliPreview(`dyadicgraph find ${g.sourcePath || "graph"}`, { error: String(err) }, 2);
  }
}

async function renderSpectrumView() {
  const g = state.graph;
  const unbounded = document.getElementById("spectrum-unbounded").checked;
  const slider = document.getElementById("spectrum-max-length");
  const cap = unbounded ? null : Number(slider.value);

  document.getElementById("spectrum-max-label").textContent = unbounded ? `All (≤ ${g.summary.order})` : `≤ ${cap}`;
  slider.disabled = unbounded;

  const chart = document.getElementById("spectrum-chart");
  try {
    const res = await callDyadicGraph({
      op: "spectrum",
      graph6: g.graph6,
      format: "graph6",
      max_length: cap,
    });

    const entries = Object.entries(res.counts).sort((a, b) => Number(a[0]) - Number(b[0]));
    const maxVal = Math.max(...entries.map(([, v]) => v), 1);
    chart.innerHTML = "";

    if (!entries.length) {
      chart.innerHTML = `<div class="inline-note">No simple cycles within length cap.</div>`;
    } else {
      entries.forEach(([k, count]) => {
        const len = Number(k);
        const isDyadic = len >= 4 && (len & (len - 1)) === 0;
        const row = document.createElement("button");
        row.type = "button";
        row.className = "spec-row";
        row.dataset.tip = `${count} simple ${len}-cycle${count === 1 ? "" : "s"}`;
        row.dataset.tipSub = isDyadic ? "Power-of-two (dyadic) length · click to highlight" : "Click to highlight a canonical witness";
        row.innerHTML = `
          <span>L=${len}</span>
          <div class="spec-bar-track"><div class="spec-bar-fill${isDyadic ? " is-dyadic" : ""}" style="width:${(count / maxVal) * 100}%"></div></div>
          <span style="text-align:right">${count}</span>
        `;
        row.addEventListener("click", () => {
          chart.querySelectorAll(".spec-row").forEach((r) => r.classList.remove("is-active"));
          row.classList.add("is-active");
          const sample = res.sample_cycles && res.sample_cycles[k];
          if (sample) canvas.setHighlightCycle(sample, isDyadic ? "valid" : "blue");
        });
        chart.appendChild(row);
      });
    }

    const cliPayload = { order: res.order, size: res.size, max_length: res.max_length, counts: res.counts };
    setCliPreview(`dyadicgraph spectrum ${g.sourcePath || "graph"}${cap !== null ? ` --max-length ${cap}` : ""}`, cliPayload, 0);
  } catch (err) {
    chart.innerHTML = `<div class="inline-note">${err}</div>`;
  }
}

async function runVerify(highlightOnCanvas = true) {
  const g = state.graph;
  const raw = document.getElementById("verify-cycle-input").value.trim();
  const path = raw ? raw.split(/[\s,]+/).map(Number) : [];
  const lengthFilter = parseLengths(document.getElementById("verify-lengths-input").value);
  const card = document.getElementById("verify-result-card");

  if (path.some((v) => !Number.isInteger(v))) {
    card.innerHTML = `<span class="badge invalid">Invalid Input</span><div class="input-help">Vertices must be integers in [0, ${g.summary.order - 1}].</div>`;
    return;
  }

  try {
    const res = await callDyadicGraph({
      op: "verify",
      graph6: g.graph6,
      format: "graph6",
      cycle: path,
      lengths: lengthFilter.length ? lengthFilter : null,
    });

    if (res.valid) {
      card.innerHTML = `
        <span class="badge valid">Valid Witness · exit 0</span>
        <div class="witness-seq">[${path.join(" → ")} → ${path[0]}]</div>
        <div class="input-help">Independently verified simple ${path.length}-cycle.</div>
      `;
      if (highlightOnCanvas) canvas.setHighlightCycle(path, "valid");
    } else {
      card.innerHTML = `
        <span class="badge invalid">Invalid Witness · exit 1</span>
        <div class="input-help">Not a valid simple cycle${lengthFilter.length ? ` of length in [${lengthFilter.join(", ")}]` : ""} in this graph.</div>
      `;
      if (highlightOnCanvas) {
        const validVerts = path.filter((v) => v >= 0 && v < g.summary.order);
        canvas.setHighlightCycle(validVerts.length >= 2 ? validVerts : null, "invalid");
      }
    }

    setCliPreview(`dyadicgraph verify ${g.sourcePath || "graph"} --cycle ${path.join(" ")}`, { valid: res.valid }, res.valid ? 0 : 1);
  } catch (err) {
    card.innerHTML = `<span class="badge invalid">Error</span><div class="input-help">${err}</div>`;
  }
}

/* ---------- MODE 3: CATALOG (Census / Scan / Enumerate) ---------- */
async function renderCensusView() {
  const order = Number(document.getElementById("census-order").value);
  const minDeg = Number(document.getElementById("census-min-deg").value);
  const summaryOnly = document.getElementById("census-summary-only").checked;
  const dyadic = state.censusMode === "dyadic";
  const lengths = parseLengths(document.getElementById("census-lengths").value);

  const banner = document.getElementById("census-summary-banner");
  const list = document.getElementById("census-rows-list");
  banner.innerHTML = `<div class="inline-note subtle">Running exact census (order ${order}, δ ≥ ${minDeg})…</div>`;

  try {
    const res = await callDyadicGraph({
      op: "census",
      order,
      min_degree: minDeg,
      dyadic,
      lengths: dyadic ? [] : lengths,
      summary_only: summaryOnly,
      limit: 50,
    });

    const s = res.summary;
    banner.innerHTML = `
      <div class="section-row">
        <strong>${s.source}</strong>
        <span class="badge found">complete: true</span>
      </div>
      <div class="summary-counts">
        <span>records ${s.records.toLocaleString()}</span>
        <span style="color:var(--accent-green)">found ${s.found.toLocaleString()}</span>
        <span style="color:var(--accent-red)">absent ${s.absent.toLocaleString()}</span>
      </div>
      <div class="sha-line" data-tip="Canonical graph6 SHA-256 digest" data-tip-sub="${s.graph6_sha256}">sha256: ${s.graph6_sha256}</div>
    `;

    list.innerHTML = "";
    if (summaryOnly) {
      list.innerHTML = `<div class="inline-note">Individual JSONL graph records suppressed (<code>--summary-only</code>).</div>`;
    } else if (!res.rows.length) {
      list.innerHTML = `<div class="inline-note">No labeled graphs match order ${order} with δ ≥ ${minDeg}.</div>`;
    } else {
      res.rows.forEach((row) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "jsonl-row";
        btn.innerHTML = `
          <span>#${row.index} <strong>${row.graph6}</strong> · δ=${row.minimum_degree}</span>
          <span class="badge ${row.status}">${row.status}</span>
        `;
        btn.addEventListener("click", async () => {
          await loadGraph({
            id: `cat-${row.graph6}`,
            name: `Record ${row.graph6}`,
            sourcePath: `census:${row.graph6}`,
            graph6: row.graph6,
            positions: regularPolygon(row.order),
          });
          if (row.cycle) canvas.setHighlightCycle(row.cycle, "blue");
        });
        list.appendChild(btn);
      });
    }

    const targetFlag = dyadic ? "--dyadic" : lengths.map((k) => `--length ${k}`).join(" ");
    setCliPreview(
      `dyadicgraph census ${order} --min-degree ${minDeg} ${targetFlag}${summaryOnly ? " --summary-only" : ""}`,
      s,
      0
    );
  } catch (err) {
    banner.innerHTML = `<span class="badge invalid">Error</span><div class="input-help">${err}</div>`;
    list.innerHTML = "";
  }
}

async function renderScanView() {
  const stream = document.getElementById("scan-stream-input").value;
  const minDeg = Number(document.getElementById("scan-min-deg").value);
  const mode = document.getElementById("scan-target-mode").value;
  const summaryOnly = document.getElementById("scan-summary-only").checked;

  const dyadic = mode === "dyadic";
  const lengths = mode === "length4" ? [4] : mode === "length57" ? [5, 7] : [];

  const banner = document.getElementById("scan-summary-banner");
  const list = document.getElementById("scan-rows-list");

  try {
    const res = await callDyadicGraph({
      op: "scan",
      stream,
      min_degree: minDeg,
      dyadic,
      lengths,
      summary_only: summaryOnly,
      limit: 60,
    });

    const s = res.summary;
    banner.innerHTML = `
      <div class="section-row">
        <strong>${s.source}</strong>
        <span class="badge found">complete: true</span>
      </div>
      <div class="summary-counts">
        <span>records ${s.records}</span>
        <span style="color:var(--accent-green)">found ${s.found}</span>
        <span style="color:var(--accent-red)">absent ${s.absent}</span>
        <span style="color:var(--accent-amber)">skipped ${s.skipped}</span>
      </div>
      <div class="sha-line" data-tip="Canonical graph6 SHA-256 digest" data-tip-sub="${s.graph6_sha256}">sha256: ${s.graph6_sha256}</div>
    `;

    list.innerHTML = "";
    if (summaryOnly) {
      list.innerHTML = `<div class="inline-note">Summary-only enabled — showing terminal summary record only.</div>`;
    } else {
      res.rows.forEach((r) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "jsonl-row";
        btn.innerHTML = `
          <span>#${r.index} <strong>${r.graph6}</strong> · n=${r.order}</span>
          <span class="badge ${r.status}">${r.status}</span>
        `;
        btn.addEventListener("click", async () => {
          await loadGraph({
            id: `scan-${r.graph6}`,
            name: `Record ${r.graph6}`,
            sourcePath: `scan:${r.graph6}`,
            graph6: r.graph6,
            positions: regularPolygon(r.order),
          });
          if (r.cycle) canvas.setHighlightCycle(r.cycle, "blue");
        });
        list.appendChild(btn);
      });
    }

    const flag = dyadic ? "--dyadic" : lengths.map((k) => `--length ${k}`).join(" ");
    setCliPreview(`dyadicgraph scan catalog.g6 --min-degree ${minDeg} ${flag}${summaryOnly ? " --summary-only" : ""}`, s, 0);
  } catch (err) {
    banner.innerHTML = `<span class="badge invalid">Parse Error · exit 2</span><div class="input-help">${err}</div>`;
    list.innerHTML = "";
    setCliPreview("dyadicgraph scan catalog.g6", { error: String(err) }, 2);
  }
}

async function renderEnumerateView() {
  const order = Number(document.getElementById("enum-order").value);
  const minDeg = Number(document.getElementById("enum-min-deg").value);
  const note = document.getElementById("enum-meta-note");
  const list = document.getElementById("enum-stream-list");

  try {
    const res = await callDyadicGraph({
      op: "enumerate",
      order,
      min_degree: minDeg,
      limit: 60,
    });

    note.textContent = `${res.total.toLocaleString()} labeled graphs (showing first ${res.rows.length}) · click to preview`;
    list.innerHTML = "";
    res.rows.forEach((row) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "g6-row";
      btn.innerHTML = `<span>${row.graph6}</span><span style="color:var(--text-tertiary)">n=${row.order} · m=${row.size}</span>`;
      btn.addEventListener("click", () =>
        loadGraph({
          id: `enum-${row.graph6}`,
          name: `Record ${row.graph6}`,
          sourcePath: `enumerate:${row.graph6}`,
          graph6: row.graph6,
          positions: regularPolygon(row.order),
        })
      );
      list.appendChild(btn);
    });

    setCliPreview(
      `dyadicgraph enumerate ${order} --min-degree ${minDeg}`,
      res.rows.map((r) => r.graph6).join("\n") + (res.total > res.rows.length ? "\n…" : ""),
      0
    );
  } catch (err) {
    note.textContent = String(err);
    list.innerHTML = "";
  }
}

/* ---------- Navigation & Overlays ---------- */
function setMode(mode) {
  state.mode = mode;
  const modes = ["inspect", "cycles", "catalog"];
  const idx = modes.indexOf(mode);
  document.getElementById("main-segment-thumb").style.transform = `translateX(${idx * 100}%)`;

  document.querySelectorAll(".main-segments .segment-btn").forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", String(active));
  });

  document.querySelectorAll(".inspector-view").forEach((v) => v.classList.remove("is-active"));
  document.getElementById(`view-${mode}`).classList.add("is-active");

  if (mode === "inspect") {
    canvas.setHighlightCycle(null);
    setCliPreview(`dyadicgraph inspect ${state.graph.sourcePath || "graph"}`, state.graph.summary, 0);
  } else if (mode === "cycles") {
    if (state.cycleTab === "find") runFind(true);
    else if (state.cycleTab === "spectrum") renderSpectrumView();
    else runVerify(true);
  } else if (mode === "catalog") {
    if (state.catalogTab === "census") renderCensusView();
    else if (state.catalogTab === "scan") renderScanView();
    else renderEnumerateView();
  }
}

function setOverlay(overlay) {
  state.overlay = overlay;
  document.querySelectorAll(".dock-btn[data-overlay]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.overlay === overlay);
  });
  const note = document.getElementById("caption-note");
  if (overlay === "induced") note.textContent = "Click vertices to toggle induced subgraph";
  else if (overlay === "bipartition") note.textContent = state.graph.bipartition ? "Showing 2-coloring (A / B)" : "Graph is not bipartite";
  else if (overlay === "components") note.textContent = `Tinting ${state.graph.components.length} connected component(s)`;
  else note.textContent = "Drag vertices to rearrange";

  canvas.setOverlay(overlay);
}

/* ---------- Formats & I/O Dialog ---------- */
const ioDialog = document.getElementById("io-dialog");

function syncIoDialogFields() {
  document.getElementById("io-edges-text").value = state.graph.edgesText;
  document.getElementById("io-g6-text").value = state.graph.graph6;
}

function openIoDialog() {
  syncIoDialogFields();
  ioDialog.showModal();
}

async function applyIoImport() {
  const activeTab = document.querySelector("[data-io-tab].is-active").dataset.ioTab;
  const maxOrder = Number(document.getElementById("io-max-order").value || 10000);
  const text = activeTab === "edges"
    ? document.getElementById("io-edges-text").value
    : document.getElementById("io-g6-text").value;

  try {
    const parsed = await callDyadicGraph({
      op: "parse_graph",
      format: activeTab,
      text,
      max_order: maxOrder,
      name: activeTab === "edges" ? "Custom (.edges)" : `graph6 ${text.trim().slice(0, 10)}`,
      source_path: activeTab === "edges" ? "stdin.edges" : "stdin.g6",
    });
    ioDialog.close();
    await loadGraph(
      {
        ...parsed,
        id: `custom-${parsed.graph6}`,
        positions: regularPolygon(parsed.summary.order),
      },
      { refreshFromBackend: false }
    );
  } catch (err) {
    setCliPreview(`dyadicgraph inspect --format ${activeTab} -`, { error: String(err) }, 2);
    toggleDrawer(true);
  }
}

/* ---------- Event Listeners ---------- */
document.querySelectorAll(".main-segments .segment-btn").forEach((btn) => {
  btn.addEventListener("click", () => setMode(btn.dataset.mode));
});

document.querySelectorAll(".dock-btn[data-overlay]").forEach((btn) => {
  btn.addEventListener("click", () => setOverlay(btn.dataset.overlay));
});

document.getElementById("btn-zoom-in").addEventListener("click", () => canvas.setZoom(canvas.zoom * 1.18));
document.getElementById("btn-zoom-out").addEventListener("click", () => canvas.setZoom(canvas.zoom * 0.85));
document.getElementById("btn-reset-view").addEventListener("click", () => canvas.resetView());
document.getElementById("btn-toggle-induced-select").addEventListener("click", () => setOverlay("induced"));

// Cycles sub-tabs
document.querySelectorAll("[data-cycle-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.cycleTab = btn.dataset.cycleTab;
    document.querySelectorAll("[data-cycle-tab]").forEach((b) => {
      b.classList.toggle("is-active", b === btn);
      b.setAttribute("aria-selected", String(b === btn));
    });
    document.querySelectorAll("#view-cycles .sub-panel").forEach((p) => p.classList.remove("is-active"));
    document.getElementById(`cycle-panel-${state.cycleTab}`).classList.add("is-active");
    if (state.cycleTab === "find") runFind(true);
    else if (state.cycleTab === "spectrum") renderSpectrumView();
    else runVerify(true);
  });
});

// Find mode pills
document.querySelectorAll("[data-find-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.findMode = btn.dataset.findMode;
    document.querySelectorAll("[data-find-mode]").forEach((b) => b.classList.toggle("is-active", b === btn));
    document.getElementById("find-dyadic-info").classList.toggle("is-hidden", state.findMode !== "dyadic");
    document.getElementById("find-custom-wrap").classList.toggle("is-hidden", state.findMode !== "custom");
    runFind(true);
  });
});

document.getElementById("btn-run-find").addEventListener("click", () => runFind(true));
document.getElementById("spectrum-max-length").addEventListener("input", renderSpectrumView);
document.getElementById("spectrum-unbounded").addEventListener("change", renderSpectrumView);
document.getElementById("btn-run-verify").addEventListener("click", () => runVerify(true));
document.getElementById("btn-clear-verify").addEventListener("click", () => {
  document.getElementById("verify-cycle-input").value = "";
  canvas.setHighlightCycle(null);
  runVerify(false);
});

document.getElementById("btn-verify-pick").addEventListener("click", (e) => {
  state.verifyClickMode = !state.verifyClickMode;
  e.currentTarget.textContent = state.verifyClickMode ? "Picking… (done)" : "Click canvas";
  document.getElementById("caption-note").textContent = state.verifyClickMode
    ? "Click vertices on canvas to append to witness"
    : "Drag vertices to rearrange";
});

// Catalog sub-tabs
document.querySelectorAll("[data-cat-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.catalogTab = btn.dataset.catTab;
    document.querySelectorAll("[data-cat-tab]").forEach((b) => {
      b.classList.toggle("is-active", b === btn);
      b.setAttribute("aria-selected", String(b === btn));
    });
    document.querySelectorAll("#view-catalog .sub-panel").forEach((p) => p.classList.remove("is-active"));
    document.getElementById(`cat-panel-${state.catalogTab}`).classList.add("is-active");
    if (state.catalogTab === "census") renderCensusView();
    else if (state.catalogTab === "scan") renderScanView();
    else renderEnumerateView();
  });
});

document.querySelectorAll("[data-census-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.censusMode = btn.dataset.censusMode;
    document.querySelectorAll("[data-census-mode]").forEach((b) => b.classList.toggle("is-active", b === btn));
    document.getElementById("census-lengths").classList.toggle("is-hidden", state.censusMode !== "custom");
    renderCensusView();
  });
});

["census-order", "census-min-deg", "census-summary-only", "census-lengths"].forEach((id) => {
  document.getElementById(id).addEventListener("change", renderCensusView);
});
document.getElementById("btn-run-scan").addEventListener("click", renderScanView);
["scan-min-deg", "scan-target-mode", "scan-summary-only"].forEach((id) => {
  document.getElementById(id).addEventListener("change", renderScanView);
});
["enum-order", "enum-min-deg"].forEach((id) => {
  document.getElementById(id).addEventListener("change", renderEnumerateView);
});

// I/O Dialog & Drawer
document.getElementById("btn-io-sheet").addEventListener("click", openIoDialog);
document.getElementById("open-io-from-menu").addEventListener("click", () => {
  document.getElementById("graph-picker-popover").hidePopover?.();
  openIoDialog();
});
document.getElementById("btn-close-io").addEventListener("click", () => ioDialog.close());
document.getElementById("btn-apply-io").addEventListener("click", applyIoImport);
document.querySelectorAll("[data-io-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-io-tab]").forEach((b) => b.classList.toggle("is-active", b === btn));
    document.querySelectorAll(".io-pane").forEach((p) => p.classList.remove("is-active"));
    document.getElementById(`io-pane-${btn.dataset.ioTab}`).classList.add("is-active");
  });
});

document.getElementById("btn-copy-io").addEventListener("click", (e) => {
  const activeTab = document.querySelector("[data-io-tab].is-active").dataset.ioTab;
  const text = activeTab === "edges"
    ? document.getElementById("io-edges-text").value
    : document.getElementById("io-g6-text").value;
  navigator.clipboard?.writeText(text);
  e.currentTarget.textContent = "Copied";
  setTimeout(() => (e.currentTarget.textContent = "Copy Format"), 1200);
});

document.getElementById("btn-json-drawer").addEventListener("click", () => toggleDrawer());
document.getElementById("btn-close-drawer").addEventListener("click", () => toggleDrawer(false));
document.getElementById("btn-copy-json").addEventListener("click", (e) => {
  navigator.clipboard?.writeText(document.getElementById("drawer-output").textContent);
  e.currentTarget.textContent = "Copied";
  setTimeout(() => (e.currentTarget.textContent = "Copy JSON"), 1200);
});

document.getElementById("caption-g6").addEventListener("click", (e) => {
  navigator.clipboard?.writeText(state.graph.graph6);
  showTooltip(e.currentTarget, { title: "Copied graph6", sub: state.graph.graph6 }, true);
});

// Keyboard Shortcuts
window.addEventListener("keydown", (e) => {
  if (e.target.matches("input, textarea, select")) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    document.getElementById("graph-picker-popover").togglePopover?.();
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "i") {
    e.preventDefault();
    openIoDialog();
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
    e.preventDefault();
    toggleDrawer();
  } else if (e.key === "1") setMode("inspect");
  else if (e.key === "2") setMode("cycles");
  else if (e.key === "3") setMode("catalog");
  else if (e.key === "0") canvas.resetView();
  else if (e.key === "+" || e.key === "=") canvas.setZoom(canvas.zoom * 1.15);
  else if (e.key === "-") canvas.setZoom(canvas.zoom * 0.87);
});

/* ---------- Boot ---------- */
loadGraph(EXAMPLE_GRAPHS.petersen);
