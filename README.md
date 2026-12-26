# DyadicGraph

**Exact computational graph theory, in a small repeatable toolkit.**

DyadicGraph is a dependency-free Python library and command-line toolkit for finite,
simple, undirected graphs. It searches for simple cycles of arbitrary prescribed
lengths, counts cycle spectra, computes standard graph invariants, verifies positive witnesses, enumerates small
labeled graphs, and scans graph catalogs in reproducible experiments.

The initial use case grew out of work on the Erdős–Gyárfás conjecture, but the
algorithms do not depend on that conjecture, or on target lengths being powers
of two. Any prescribed integer lengths of at least 3 can be used.

## Install from source

Python 3.10 or later is required. From a checkout:

```sh
python -m pip install .
dyadicgraph --version
```

This initial release is not published to a package registry. The library has no
runtime dependencies. Use a virtual environment if preferred.

## Python API

```python
from dyadicgraph import cycle_graph, cycle_spectrum, find_cycle, verify_cycle

g = cycle_graph(7)
assert cycle_spectrum(g) == {7: 1}
witness = find_cycle(g, [5, 7, 9])
assert witness is not None and verify_cycle(g, witness, [5, 7, 9])
assert find_cycle(g, [4, 8]) is None
```

Vertices are numbered from 0 to n−1. Graphs are immutable, and loops, duplicate
edges and out-of-range vertices are rejected. Cycles omit the repeated closing
vertex. Each begins at its least vertex with the smaller of its two neighboring
vertices appearing second.

The library also provides exact girth, components, bipartitions, degree
histograms, and induced subgraphs with label mappings.

## CLI quickstart

```sh
dyadicgraph inspect examples/k4.edges
dyadicgraph spectrum examples/k4.edges
dyadicgraph find examples/k4.edges --length 4
dyadicgraph find examples/petersen.edges --length 5 --length 7
dyadicgraph verify examples/k4.edges --cycle 0 1 2 3
dyadicgraph census 5 --min-degree 3 --dyadic --summary-only
dyadicgraph enumerate 5 --min-degree 3 > graphs.g6
dyadicgraph scan graphs.g6 --length 4 --summary-only
```

The K4 spectrum contains four triangles and three 4-cycles. A successful find
returns a positive witness; an absent result means the exact search exhausted the
requested lengths. Scan and census emit JSON Lines, followed by a summary with
counts, parameters and a SHA-256 digest of the canonical graph6 records.
An interrupted scan has no completed summary and is not an exhaustive result.
For batch use, prefer `--summary-only` if individual witness records are not needed.

### Input and output

- [Desktop App & Web App Guide](docs/desktop.md)
- [Formats and CLI contract](docs/formats.md)
- [Algorithm correctness and complexity](docs/algorithms.md)
- [Example experiments and reproducibility protocol](docs/experiments.md)

## Desktop App (`.exe`) & Static Website

An interactive UI lives in `desktop/` and covers every `dyadicgraph` command (`inspect`, `find`, `spectrum`, `verify`, `enumerate`, `scan`, `census`, plus `.edges`/`graph6` import and induced subgraphs).

- **Prebuilt binaries & web bundle:** Download from the [GitHub Releases](https://github.com/Python840/DyadicGraph/releases) page.
- **Build the Windows `.exe` (Tauri v2):**
  ```sh
  cd desktop
  npm install
  npm run build
  ```
- **Build as a static website (`desktop/dist-web/`):**
  ```sh
  cd desktop
  npm run build:web
  npm run preview:web
  ```

See [docs/desktop.md](docs/desktop.md) for full usage instructions, keyboard shortcuts, and prerequisites.

## Scope and limitations

- Exact search may take exponential time. Use bounded target lengths or
  externally generated small graph catalogs; this is not a replacement for
  specialized large-graph enumeration or high-performance solving systems.
- Built-in exhaustive generation supports orders 0–7 and enumerates **labeled**
  graphs, not isomorphism classes.
- The minimum-degree convention for the empty graph is zero.
- Computational absence is only a claim about a supplied finite graph or an
  explicitly completed finite catalog. It is not a proof of an unrestricted
  graph-theoretic conjecture.
- The code is initially alpha-quality; contributions and independent review are
  welcome. The original research archive and unpublished proof drafts are not
  included.

## Provenance

The original implementation and documentation were AI-assisted and prepared for
this independent, maintainer-led project. Claims in the reproduction record
refer to explicitly bounded computations and tests, not external peer review or
verified mathematical breakthroughs.

## Development

```sh
python -m pip install -e .
python -m unittest discover -s tests -v
python benchmarks/run.py --order 6 --min-degree 3 --length 4
```

See [CONTRIBUTING.md](CONTRIBUTING.md), [CHANGELOG.md](CHANGELOG.md),
[ROADMAP.md](ROADMAP.md), and the [initial reproduction record](docs/reproduction-0.1.md).
