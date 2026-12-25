# Roadmap

The project aims to make finite graph experiments easier to run, inspect and
independently reproduce. The implementation is intentionally small at first.

## 0.1
- [x] Exact cycle queries and spectra
- [x] Basic graph invariants and edge-list/graph6 exchange
- [x] Deterministic small labeled graph generation and catalog reporting
- [x] Tests against an independent small-graph reference

## Candidate next milestones
- Streaming adapters for additional graph catalog formats.
- Optional NetworkX interoperability and cross-library differential testing.
- More efficient bounded-length searches with independently reviewed pruning.
- Biconnected decomposition and graph transformations.
- Isomorphism-free generation via an explicitly documented external generator.
- Parallel catalog scanning with auditable shards and deterministic merging.
- Versioned reusable public datasets and examples.

These are intentions, not promises or existing capabilities. Issues and review
from people using the tools for actual mathematical or teaching workflows will
help set priorities.
