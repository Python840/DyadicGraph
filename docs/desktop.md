# Desktop App & Web App Guide

DyadicGraph ships with an interactive graphical interface in `desktop/`. It can be built either as a native **Windows desktop app (`.exe`)** powered by Tauri and the Python `dyadicgraph` library, or as a **standalone static website** that runs directly in any modern browser.

## Download Prebuilt Releases

Prebuilt artifacts are attached to each GitHub Release:

- **`DyadicGraph_0.1.0_x64-setup.exe`** — Windows installer (recommended).
- **`dyadicgraph-desktop.exe`** — Standalone Windows executable.
- **`dyadicgraph-webapp-0.1.0.zip`** — Static website bundle (unzip and serve with any static web server, or deploy to GitHub Pages / Cloudflare Pages / Netlify).

> **Note for Windows desktop builds:** The `.exe` invokes the bundled Python `dyadicgraph` module using your system `python` (Python 3.10+ on `PATH`). The static web app requires no Python installation.

---

## Using the Interface

### Graph Canvas
- **Switch example graphs:** Click the graph selector in the top-left (or press `⌘K` / `Ctrl+K`) to switch between Petersen, $K_4$, $C_7$, Cube $Q_3$, and $C_4 \cup K_2$, or import your own graph.
- **Rearrange & zoom:** Drag any vertex to reposition it, drag the background to pan, and scroll (or press `+`, `-`, `0`) to zoom and reset.
- **Canvas overlays (bottom dock):**
  - **Default** — Neutral graph with active cycle highlights.
  - **Bipartition** — 2-colors the two partition sets when the graph is bipartite.
  - **Components** — Tints each connected component separately.
  - **Induced** — Click vertices on the canvas (or in the inspector) to isolate an induced subgraph and view its `new → old` vertex label mapping.

### Modes (Top Bar)
1. **Inspect (`1`)** — Order, size, girth, bipartiteness, degree histogram ($\delta$ / $\Delta$), connected components, bipartition sets, and induced subgraph selector.
2. **Cycles (`2`)**
   - **Find:** Search for power-of-two lengths (`--dyadic`: $4, 8, 16, \dots \le n$) or custom lengths ($\ge 3$). Found witnesses animate directly on the canvas.
   - **Spectrum:** Count all unoriented simple cycles by length, with an optional `--max-length` cap. Click any bar to highlight a canonical witness of that length.
   - **Verify:** Type a vertex sequence (or click **Click canvas** to pick vertices interactively) and verify whether it forms a valid simple cycle.
3. **Catalog (`3`)**
   - **Census:** Exhaustively search all labeled graphs of order $0\text{–}7$ with a minimum degree and target cycle lengths, producing a SHA-256 `graph6` digest and clickable rows.
   - **Scan:** Paste a multi-line `graph6` catalog to classify each record as `found`, `absent`, or `skipped`.
   - **Enumerate:** Stream labeled graphs of order $0\text{–}7$ as `graph6` records and click any row to inspect it on the canvas.

### Formats & CLI Output
- **Formats & I/O (`⌘I` / `Ctrl+I`):** View, copy, or import graphs in `.edges` or `graph6` format with a configurable `max_order` safety guard (default `10000`).
- **CLI Output (`⌘J` / `Ctrl+J`):** Opens a bottom drawer showing the equivalent `dyadicgraph` CLI command, exit code, and exact JSON/JSONL output for every action.

---

## Building from Source

### Prerequisites
- **For the static website:** [Node.js](https://nodejs.org/) 18+
- **For the Windows `.exe`:** Node.js 18+, [Rust & Cargo](https://rustup.rs/), Python 3.10+, and Microsoft Visual Studio C++ Build Tools (with WebView2, built into Windows 10/11).

### 1. Build the Windows `.exe`

```sh
cd desktop
npm install
npm run build
```

Outputs are written to:
- `desktop/src-tauri/target/release/dyadicgraph-desktop.exe` (standalone executable)
- `desktop/src-tauri/target/release/bundle/nsis/DyadicGraph_0.1.0_x64-setup.exe` (installer)

To run in development mode with live reload:

```sh
cd desktop
npm run dev
```

### 2. Build as a Static Website

```sh
cd desktop
npm run build:web
```

This creates a self-contained static site in `desktop/dist-web/`. You can preview it locally with:

```sh
npm run preview:web
```

Or deploy `desktop/dist-web/` directly to any static host (GitHub Pages, Cloudflare Pages, Netlify, Vercel, or `python -m http.server --directory desktop/dist-web`).
