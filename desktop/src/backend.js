// Uses the native Tauri Python bridge when running as a desktop app,
// and falls back to an exact in-browser engine for static website builds.

export function isTauriRuntime() {
  return Boolean(window.__TAURI__?.core?.invoke);
}

function buildAdj(order, edges) {
  const adj = Array.from({ length: order }, () => new Set());
  for (const [u, v] of edges) {
    if (!Number.isInteger(u) || !Number.isInteger(v) || u < 0 || v < 0 || u >= order || v >= order) {
      throw new Error("vertex out of range");
    }
    if (u === v) throw new Error("loops are not allowed");
    if (adj[u].has(v)) throw new Error("duplicate edge");
    adj[u].add(v);
    adj[v].add(u);
  }
  return adj.map((s) => [...s].sort((a, b) => a - b));
}

function canonicalEdges(adj) {
  const edges = [];
  for (let u = 0; u < adj.length; u++) {
    for (const v of adj[u]) {
      if (u < v) edges.push([u, v]);
    }
  }
  return edges;
}

function encodeInt(n, chunks) {
  let out = "";
  for (let shift = 6 * (chunks - 1); shift >= 0; shift -= 6) {
    out += String.fromCharCode(63 + ((n >> shift) & 63));
  }
  return out;
}

function toGraph6(order, adj) {
  const head = order <= 62 ? encodeInt(order, 1) : "~" + encodeInt(order, 3);
  const out = [head];
  let value = 0;
  let count = 0;
  for (let v = 0; v < order; v++) {
    const nbrs = adj[v];
    for (let u = 0; u < v; u++) {
      value = (value << 1) | (nbrs.includes(u) ? 1 : 0);
      if (++count === 6) {
        out.push(String.fromCharCode(63 + value));
        value = 0;
        count = 0;
      }
    }
  }
  if (count) out.push(String.fromCharCode(63 + (value << (6 - count))));
  return out.join("");
}

function fromGraph6(raw, maxOrder = 10000) {
  const text = raw.trim().replace(/^>>graph6<</, "");
  if (!text) throw new Error("empty graph6 record");
  const values = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 63 || c > 126) throw new Error("invalid graph6 characters");
    values[i] = c - 63;
  }

  let n;
  let offset;
  if (values[0] !== 63) {
    n = values[0];
    offset = 1;
  } else {
    offset = values.length >= 2 && values[1] === 63 ? 8 : 4;
    if (values.length < offset) throw new Error("truncated graph6 header");
    n = 0;
    for (let i = offset === 8 ? 2 : 1; i < offset; i++) n = n * 64 + values[i];
  }
  if (n > maxOrder) throw new Error("graph6 order exceeds configured limit");

  const bits = (n * (n - 1)) / 2;
  const payload = values.subarray(offset);
  if (payload.length !== Math.floor((bits + 5) / 6)) {
    throw new Error("graph6 payload length does not match order");
  }

  const edges = [];
  let idx = 0;
  for (let v = 0; v < n; v++) {
    for (let u = 0; u < v; u++) {
      if (payload[Math.floor(idx / 6)] & (1 << (5 - (idx % 6)))) {
        edges.push([u, v]);
      }
      idx++;
    }
  }
  return { order: n, edges, adj: buildAdj(n, edges) };
}

function readEdges(text, maxOrder = 10000) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.split("#")[0].trim())
    .filter(Boolean)
    .map((l) => l.split(/\s+/));

  if (!lines.length || lines[0].length !== 2 || lines[0][0] !== "n") {
    throw new Error("first non-comment line must be 'n ORDER'");
  }
  const order = Number(lines[0][1]);
  if (!Number.isInteger(order) || order < 0) throw new Error("invalid order");
  if (order > maxOrder) throw new Error("edge-list order exceeds configured limit");

  const edges = [];
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].length !== 2) throw new Error("each edge line needs exactly two integers");
    const u = Number(lines[i][0]);
    const v = Number(lines[i][1]);
    if (!Number.isInteger(u) || !Number.isInteger(v)) throw new Error("vertex labels must be integers");
    edges.push([u, v]);
  }
  return { order, edges, adj: buildAdj(order, edges) };
}

function powersOfTwo(maxLen) {
  const out = [];
  for (let k = 4; k <= maxLen; k *= 2) out.push(k);
  return out;
}

function connectedComponents(adj) {
  const seen = new Uint8Array(adj.length);
  const comps = [];
  for (let r = 0; r < adj.length; r++) {
    if (seen[r]) continue;
    const q = [r];
    seen[r] = 1;
    const comp = [];
    for (let head = 0; head < q.length; head++) {
      const u = q[head];
      comp.push(u);
      for (const v of adj[u]) {
        if (!seen[v]) {
          seen[v] = 1;
          q.push(v);
        }
      }
    }
    comps.push(comp.sort((a, b) => a - b));
  }
  return comps;
}

function bipartition(adj) {
  const color = new Int8Array(adj.length).fill(-1);
  for (let r = 0; r < adj.length; r++) {
    if (color[r] !== -1) continue;
    color[r] = 0;
    const q = [r];
    for (let head = 0; head < q.length; head++) {
      const u = q[head];
      for (const v of adj[u]) {
        if (color[v] === -1) {
          color[v] = 1 - color[u];
          q.push(v);
        } else if (color[v] === color[u]) {
          return null;
        }
      }
    }
  }
  const a = [];
  const b = [];
  for (let i = 0; i < color.length; i++) (color[i] === 0 ? a : b).push(i);
  return [a, b];
}

function girth(adj) {
  let best = null;
  const dist = new Int32Array(adj.length);
  const parent = new Int32Array(adj.length);
  for (let root = 0; root < adj.length; root++) {
    dist.fill(-1);
    parent.fill(-1);
    dist[root] = 0;
    const q = [root];
    for (let head = 0; head < q.length; head++) {
      const u = q[head];
      for (const v of adj[u]) {
        if (dist[v] < 0) {
          dist[v] = dist[u] + 1;
          parent[v] = u;
          q.push(v);
        } else if (parent[u] !== v && parent[v] !== u) {
          const cand = dist[u] + dist[v] + 1;
          if (best === null || cand < best) {
            best = cand;
            if (best === 3) return 3;
          }
        }
      }
    }
  }
  return best;
}

function twoCore(adj) {
  const n = adj.length;
  const deg = new Int32Array(n);
  const alive = new Uint8Array(n).fill(1);
  const q = [];
  for (let i = 0; i < n; i++) {
    deg[i] = adj[i].length;
    if (deg[i] < 2) q.push(i);
  }
  for (let head = 0; head < q.length; head++) {
    const v = q[head];
    if (!alive[v]) continue;
    alive[v] = 0;
    for (const u of adj[v]) {
      if (alive[u] && --deg[u] === 1) q.push(u);
    }
  }
  return alive;
}

function* simpleCycles(adj, requested = null, maxLength = null) {
  const n = adj.length;
  let limit = Math.min(n, maxLength === null ? n : maxLength);
  let req = requested;
  if (req !== null) {
    req = new Set([...req].filter((k) => k <= limit));
    if (!req.size) return;
    limit = Math.max(...req);
  }
  if (limit < 3) return;

  const alive = twoCore(adj);
  const seen = new Uint8Array(n);
  for (let start = 0; start < n; start++) {
    if (!alive[start]) continue;
    const path = [start];
    seen[start] = 1;
    const stack = [{ list: adj[start], idx: 0 }];
    while (stack.length) {
      const top = stack[stack.length - 1];
      if (top.idx >= top.list.length) {
        stack.pop();
        seen[path.pop()] = 0;
        continue;
      }
      const v = top.list[top.idx++];
      if (v === start) {
        const k = path.length;
        if (k >= 3 && path[1] < path[k - 1] && (req === null || req.has(k))) {
          yield [...path];
        }
      } else if (v > start && alive[v] && !seen[v] && path.length < limit) {
        path.push(v);
        seen[v] = 1;
        stack.push({ list: adj[v], idx: 0 });
      }
    }
  }
}

function findCycle(adj, lengths) {
  if (!lengths.length) return null;
  for (const cyc of simpleCycles(adj, new Set(lengths), null)) return cyc;
  return null;
}

function verifyCycle(adj, cycle, lengths = null) {
  if (!Array.isArray(cycle) || cycle.length < 3) return false;
  const seen = new Set();
  for (const v of cycle) {
    if (!Number.isInteger(v) || v < 0 || v >= adj.length || seen.has(v)) return false;
    seen.add(v);
  }
  if (lengths?.length && !lengths.includes(cycle.length)) return false;
  for (let i = 0; i < cycle.length; i++) {
    if (!adj[cycle[i]].includes(cycle[(i + 1) % cycle.length])) return false;
  }
  return true;
}

function* labeledGraphs(order, minDegree = 0) {
  if (order < 0 || order > 7) throw new Error("labeled_graphs supports orders 0..7");
  const pairs = [];
  for (let u = 0; u < order; u++) {
    for (let v = u + 1; v < order; v++) pairs.push([u, v]);
  }
  const total = 1 << pairs.length;
  const deg = new Uint8Array(order);
  for (let mask = 0; mask < total; mask++) {
    deg.fill(0);
    const adj = Array.from({ length: order }, () => []);
    const edges = [];
    for (let i = 0; i < pairs.length; i++) {
      if (mask & (1 << i)) {
        const [u, v] = pairs[i];
        edges.push([u, v]);
        adj[u].push(v);
        adj[v].push(u);
        deg[u]++;
        deg[v]++;
      }
    }
    let minD = order === 0 ? 0 : deg[0];
    for (let i = 1; i < order; i++) if (deg[i] < minD) minD = deg[i];
    if (minD >= minDegree) yield { order, edges, adj, minDegree: minD };
  }
}

async function sha256Hex(text) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function graphPayload(order, adj, name, sourcePath) {
  const edges = canonicalEdges(adj);
  const degrees = adj.map((a) => a.length);
  const hist = {};
  for (const d of degrees) hist[String(d)] = (hist[String(d)] || 0) + 1;
  const comps = connectedComponents(adj);
  const bip = bipartition(adj);
  return {
    name: name || `Graph (n=${order})`,
    sourcePath: sourcePath || "graph",
    graph6: toGraph6(order, adj),
    edges,
    edgesText: [`n ${order}`, ...edges.map(([u, v]) => `${u} ${v}`)].join("\n"),
    summary: {
      order,
      size: edges.length,
      minimum_degree: order === 0 ? 0 : Math.min(...degrees),
      maximum_degree: order === 0 ? 0 : Math.max(...degrees),
      degree_histogram: hist,
      components: comps.length,
      component_sizes: comps.map((c) => c.length).sort((a, b) => a - b),
      bipartite: bip !== null,
      girth: girth(adj),
    },
    components: comps,
    bipartition: bip,
  };
}

async function runWebEngine(req) {
  const op = req.op;
  const maxOrder = Number(req.max_order ?? 10000);
  const load = () => {
    const fmt = req.format || "graph6";
    return fmt === "edges"
      ? readEdges(req.text || req.edges_text || "", maxOrder)
      : fromGraph6(req.graph6 || req.text || "", maxOrder);
  };

  if (op === "parse_graph" || op === "inspect") {
    const g = load();
    return graphPayload(g.order, g.adj, req.name, req.source_path);
  }

  if (op === "induced_subgraph") {
    const g = load();
    const mapping = [...new Set(req.vertices.map(Number))].sort((a, b) => a - b);
    const lookup = new Map(mapping.map((oldV, newV) => [oldV, newV]));
    const subEdges = g.edges
      .filter(([u, v]) => lookup.has(u) && lookup.has(v))
      .map(([u, v]) => [lookup.get(u), lookup.get(v)]);
    return {
      subgraph: graphPayload(mapping.length, buildAdj(mapping.length, subEdges), `Induced (n=${mapping.length})`, "induced"),
      mapping,
    };
  }

  if (op === "find") {
    const g = load();
    const targets = req.dyadic
      ? powersOfTwo(g.order)
      : [...new Set((req.lengths || []).map(Number))].sort((a, b) => a - b);
    const cycle = findCycle(g.adj, targets);
    const degrees = g.adj.map((a) => a.length);
    return {
      order: g.order,
      size: g.edges.length,
      minimum_degree: g.order === 0 ? 0 : Math.min(...degrees),
      graph6: toGraph6(g.order, g.adj),
      lengths: targets,
      cycle,
      status: cycle ? "found" : "absent",
    };
  }

  if (op === "spectrum") {
    const g = load();
    const cap = req.max_length == null ? null : Number(req.max_length);
    const counts = {};
    const sample_cycles = {};
    for (const cyc of simpleCycles(g.adj, null, cap)) {
      const k = String(cyc.length);
      counts[k] = (counts[k] || 0) + 1;
      if (!sample_cycles[k]) sample_cycles[k] = cyc;
    }
    return { order: g.order, size: g.edges.length, max_length: cap, counts, sample_cycles };
  }

  if (op === "verify") {
    const g = load();
    return { valid: verifyCycle(g.adj, req.cycle || [], req.lengths || null) };
  }

  if (op === "enumerate") {
    const order = Number(req.order ?? 5);
    const minDegree = Number(req.min_degree ?? 0);
    const limit = Number(req.limit ?? 80);
    let total = 0;
    const rows = [];
    for (const g of labeledGraphs(order, minDegree)) {
      total++;
      if (rows.length < limit) {
        rows.push({
          index: total,
          graph6: toGraph6(g.order, g.adj),
          order: g.order,
          size: g.edges.length,
          minimum_degree: g.minDegree,
          edges: g.edges,
        });
      }
    }
    return { order, min_degree: minDegree, total, rows };
  }

  if (op === "scan" || op === "census") {
    const minDegree = Number(req.min_degree ?? 0);
    const dyadic = Boolean(req.dyadic);
    const lengths = [...new Set((req.lengths || []).map(Number))].sort((a, b) => a - b);
    const summaryOnly = Boolean(req.summary_only);
    const limit = Number(req.limit ?? 60);

    let iter;
    let source;
    if (op === "census") {
      const order = Number(req.order ?? 5);
      source = `labeled-order-${order}`;
      iter = labeledGraphs(order, minDegree);
    } else {
      source = "graph6-stream";
      const lines = String(req.stream || "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && l !== ">>graph6<<");
      iter = lines.map((line) => {
        const g = fromGraph6(line, maxOrder);
        return { ...g, minDegree: g.order === 0 ? 0 : Math.min(...g.adj.map((a) => a.length)) };
      });
    }

    const counts = { found: 0, absent: 0, skipped: 0 };
    const digestChunks = [];
    const rows = [];
    let idx = 0;
    for (const g of iter) {
      idx++;
      const canonical = toGraph6(g.order, g.adj);
      digestChunks.push(canonical + "\n");
      let row;
      if (g.minDegree < minDegree) {
        counts.skipped++;
        row = { type: "graph", index: idx, graph6: canonical, status: "skipped", order: g.order, size: g.edges.length, minimum_degree: g.minDegree, edges: g.edges };
      } else {
        const targets = dyadic ? powersOfTwo(g.order) : lengths;
        const cycle = findCycle(g.adj, targets);
        const status = cycle ? "found" : "absent";
        counts[status]++;
        row = { type: "graph", index: idx, graph6: canonical, status, order: g.order, size: g.edges.length, minimum_degree: g.minDegree, lengths: targets, cycle, edges: g.edges };
      }
      if (!summaryOnly && rows.length < limit) rows.push(row);
    }

    const summary = {
      type: "summary",
      version: "0.1.0",
      source,
      records: counts.found + counts.absent + counts.skipped,
      ...counts,
      min_degree: minDegree,
      dyadic,
      lengths: dyadic ? [] : lengths,
      graph6_sha256: await sha256Hex(digestChunks.join("")),
      complete: true,
    };
    return { summary, rows };
  }

  throw new Error(`unknown operation: ${op}`);
}

export async function callDyadicGraph(request) {
  if (isTauriRuntime()) {
    return window.__TAURI__.core.invoke("dyadicgraph_call", { request });
  }
  return runWebEngine(request);
}
