const SVG_NS = "http://www.w3.org/2000/svg";

const COMPONENT_GRADIENTS = [
  "url(#node-grad-blue)",
  "url(#node-grad-green)",
  "url(#node-grad-amber)",
  "url(#node-grad-red)",
];

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export class GraphCanvas {
  constructor(svgElement, { onNodeClick, onTooltipShow, onTooltipHide }) {
    this.svg = svgElement;
    this.viewport = svgElement.querySelector("#viewport-group");
    this.edgesLayer = svgElement.querySelector("#edges-layer");
    this.highlightLayer = svgElement.querySelector("#highlight-layer");
    this.nodesLayer = svgElement.querySelector("#nodes-layer");

    this.onNodeClick = onNodeClick;
    this.onTooltipShow = onTooltipShow;
    this.onTooltipHide = onTooltipHide;

    this.graph = null;
    this.positions = [];
    this.overlay = "default"; // default | bipartition | components | induced
    this.highlightCycle = null; // { vertices: number[], tone: 'blue' | 'valid' | 'invalid' }
    this.inducedSet = new Set();

    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;

    this._dragNode = null;
    this._didDragNode = false;
    this._panning = false;
    this._panStart = { x: 0, y: 0, px: 0, py: 0 };

    this._bindEvents();
  }

  _bindEvents() {
    this.svg.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".graph-node")) return;
      this._panning = true;
      this._panStart = { x: e.clientX, y: e.clientY, px: this.panX, py: this.panY };
      this.svg.setPointerCapture(e.pointerId);
    });

    this.svg.addEventListener("pointermove", (e) => {
      if (this._dragNode !== null) {
        const pt = this._clientToWorld(e.clientX, e.clientY);
        this.positions[this._dragNode] = pt;
        this._didDragNode = true;
        this.renderGeometry();
        return;
      }
      if (this._panning) {
        this.panX = this._panStart.px + (e.clientX - this._panStart.x);
        this.panY = this._panStart.py + (e.clientY - this._panStart.y);
        this._applyTransform();
      }
    });

    const endInteraction = () => {
      this._dragNode = null;
      this._panning = false;
    };

    this.svg.addEventListener("pointerup", endInteraction);
    this.svg.addEventListener("pointercancel", endInteraction);

    this.svg.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      this.setZoom(this.zoom * factor);
    }, { passive: false });

    window.addEventListener("resize", () => this._applyTransform());
  }

  _clientToWorld(clientX, clientY) {
    const rect = this.svg.getBoundingClientRect();
    const cx = rect.width / 2 + this.panX;
    const cy = rect.height / 2 + this.panY;
    return {
      x: (clientX - rect.left - cx) / this.zoom,
      y: (clientY - rect.top - cy) / this.zoom,
    };
  }

  _applyTransform() {
    const rect = this.svg.getBoundingClientRect();
    const tx = rect.width / 2 + this.panX;
    const ty = rect.height / 2 + this.panY;
    this.viewport.setAttribute("transform", `translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) scale(${this.zoom.toFixed(3)})`);
  }

  setZoom(nextZoom) {
    this.zoom = Math.max(0.45, Math.min(2.4, nextZoom));
    this._applyTransform();
  }

  resetView() {
    if (!this.graph) return;
    this.positions = this.graph.positions.map((p) => ({ ...p }));
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this._applyTransform();
    this.render();
  }

  setGraph(graph) {
    this.graph = graph;
    this.positions = graph.positions.map((p) => ({ ...p }));
    this.highlightCycle = null;
    this.inducedSet = new Set(Array.from({ length: Math.min(4, graph.summary.order) }, (_, i) => i));
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this._applyTransform();
    this.render();
  }

  setOverlay(mode) {
    this.overlay = mode;
    this.render();
  }

  setHighlightCycle(vertices, tone = "blue") {
    this.highlightCycle = vertices && vertices.length >= 2 ? { vertices, tone } : null;
    this.render();
  }

  setInducedSet(vertexSet) {
    this.inducedSet = new Set(vertexSet);
    this.render();
  }

  _adjacencyList() {
    const adj = Array.from({ length: this.graph.summary.order }, () => []);
    for (const [u, v] of this.graph.edges) {
      adj[u].push(v);
      adj[v].push(u);
    }
    return adj;
  }

  _nodeFill(idx) {
    if (this.overlay === "bipartition" && this.graph.bipartition) {
      return this.graph.bipartition[0].includes(idx)
        ? "url(#node-grad-blue)"
        : "url(#node-grad-green)";
    }
    if (this.overlay === "components") {
      const compIdx = this.graph.components.findIndex((c) => c.includes(idx));
      return COMPONENT_GRADIENTS[Math.max(0, compIdx) % COMPONENT_GRADIENTS.length];
    }
    if (this.overlay === "induced") {
      return this.inducedSet.has(idx) ? "url(#node-grad-blue)" : "url(#node-grad-default)";
    }
    if (this.highlightCycle && this.highlightCycle.vertices.includes(idx)) {
      if (this.highlightCycle.tone === "valid") return "url(#node-grad-green)";
      if (this.highlightCycle.tone === "invalid") return "url(#node-grad-red)";
      return "url(#node-grad-blue)";
    }
    return "url(#node-grad-default)";
  }

  render() {
    if (!this.graph) return;
    this.edgesLayer.innerHTML = "";
    this.highlightLayer.innerHTML = "";
    this.nodesLayer.innerHTML = "";

    const adj = this._adjacencyList();
    const isInducedMode = this.overlay === "induced";
    const hasCycle = Boolean(this.highlightCycle);

    // 1. Base Edges
    for (const [u, v] of this.graph.edges) {
      const p1 = this.positions[u];
      const p2 = this.positions[v];
      let cls = "graph-edge";
      if (isInducedMode) {
        cls += this.inducedSet.has(u) && this.inducedSet.has(v) ? " is-induced" : " is-dimmed";
      } else if (hasCycle) {
        cls += " is-dimmed";
      }
      const line = svgEl("line", {
        class: cls,
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        "data-u": u,
        "data-v": v,
      });
      this.edgesLayer.appendChild(line);
    }

    // 2. Highlighted Cycle Overlay
    if (this.highlightCycle) {
      const { vertices, tone } = this.highlightCycle;
      const pts = vertices.map((v) => this.positions[v]).filter(Boolean);
      if (pts.length >= 2) {
        const d = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ") + " Z";
        let totalLen = 0;
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          totalLen += Math.hypot(b.x - a.x, b.y - a.y);
        }
        const toneCls = tone === "valid" ? " is-valid" : tone === "invalid" ? " is-invalid" : "";
        const path = svgEl("path", {
          d,
          class: `cycle-highlight-edge${toneCls}`,
          "stroke-dasharray": tone === "invalid" ? "5 5" : totalLen.toFixed(1),
        });
        path.style.setProperty("--dash-len", totalLen.toFixed(1));
        this.highlightLayer.appendChild(path);
      }
    }

    // 3. Vertices
    for (let i = 0; i < this.graph.summary.order; i++) {
      const p = this.positions[i];
      const g = svgEl("g", {
        class: `graph-node${isInducedMode && !this.inducedSet.has(i) ? " is-dimmed" : ""}${isInducedMode && this.inducedSet.has(i) ? " is-selected" : ""}`,
        transform: `translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`,
        "data-vertex": i,
      });

      const ring = svgEl("circle", { r: 21, class: "graph-node-ring" });
      const circle = svgEl("circle", { r: 16, class: "graph-node-circle", fill: this._nodeFill(i) });
      const label = svgEl("text", { class: "graph-node-label" });
      label.textContent = String(i);

      g.append(ring, circle, label);

      g.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        this._dragNode = i;
        this._didDragNode = false;
        this.svg.setPointerCapture(e.pointerId);
      });

      g.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!this._didDragNode && this.onNodeClick) {
          this.onNodeClick(i);
        }
      });

      g.addEventListener("pointerenter", () => {
        const neighbors = adj[i].sort((a, b) => a - b);
        const compIdx = this.graph.components.findIndex((c) => c.includes(i));
        let detail = `deg ${neighbors.length} · N(${i}) = {${neighbors.join(", ")}}`;
        if (this.graph.bipartition) {
          const side = this.graph.bipartition[0].includes(i) ? "A" : "B";
          detail += ` · part ${side}`;
        } else if (this.graph.components.length > 1) {
          detail += ` · comp ${compIdx + 1}`;
        }
        this.onTooltipShow(g, { title: `Vertex ${i}`, sub: detail });
      });

      g.addEventListener("pointerleave", () => {
        this.onTooltipHide();
      });

      this.nodesLayer.appendChild(g);
    }
  }

  renderGeometry() {
    if (!this.graph) return;
    this.edgesLayer.querySelectorAll("line").forEach((line) => {
      const u = Number(line.dataset.u);
      const v = Number(line.dataset.v);
      line.setAttribute("x1", this.positions[u].x);
      line.setAttribute("y1", this.positions[u].y);
      line.setAttribute("x2", this.positions[v].x);
      line.setAttribute("y2", this.positions[v].y);
    });
    this.nodesLayer.querySelectorAll(".graph-node").forEach((node) => {
      const i = Number(node.dataset.vertex);
      node.setAttribute("transform", `translate(${this.positions[i].x.toFixed(1)}, ${this.positions[i].y.toFixed(1)})`);
    });
    if (this.highlightCycle) {
      const path = this.highlightLayer.querySelector("path");
      if (path) {
        const pts = this.highlightCycle.vertices.map((v) => this.positions[v]).filter(Boolean);
        path.setAttribute(
          "d",
          pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ") + " Z"
        );
      }
    }
  }
}
