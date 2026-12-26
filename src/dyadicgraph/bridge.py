"""JSON stdin/stdout bridge used by the desktop app."""

from __future__ import annotations

import hashlib
import json
import sys
from typing import Any

from . import __version__
from .cycles import find_cycle, powers_of_two, simple_cycles, verify_cycle
from .graph import Graph, labeled_graphs
from .invariants import bipartition, connected_components, graph_summary, induced_subgraph
from .io import from_graph6, read_edges, to_graph6, write_edges


def _graph_payload(g: Graph, name: str | None = None, source_path: str = "custom") -> dict[str, Any]:
    bip = bipartition(g)
    comps = connected_components(g)
    return {
        "name": name or f"Graph (n={g.order})",
        "sourcePath": source_path,
        "graph6": to_graph6(g),
        "edges": [list(e) for e in g.edges()],
        "edgesText": write_edges(g).strip(),
        "summary": graph_summary(g),
        "components": [list(c) for c in comps],
        "bipartition": [list(bip[0]), list(bip[1])] if bip is not None else None,
    }


def _load_graph(req: dict[str, Any]) -> Graph:
    fmt = req.get("format", "graph6")
    max_order = int(req.get("max_order", 10000))
    text = req.get("text") or (req.get("edges_text") if fmt == "edges" else req.get("graph6"))
    if text is None:
        raise ValueError("missing graph input")
    return read_edges(str(text), max_order=max_order) if fmt == "edges" else from_graph6(str(text), max_order=max_order)


def _targets(req: dict[str, Any], order: int) -> tuple[int, ...]:
    if req.get("dyadic", False):
        return powers_of_two(order)
    return tuple(sorted({int(k) for k in (req.get("lengths") or [])}))


def handle(req: dict[str, Any]) -> dict[str, Any]:
    op = req.get("op")

    if op in ("parse_graph", "inspect"):
        g = _load_graph(req)
        return _graph_payload(g, req.get("name"), req.get("source_path", "graph"))

    if op == "induced_subgraph":
        g = _load_graph(req)
        sub, mapping = induced_subgraph(g, [int(v) for v in req.get("vertices", [])])
        return {
            "subgraph": _graph_payload(sub, f"Induced (n={sub.order})", "induced"),
            "mapping": list(mapping),
        }

    if op == "find":
        g = _load_graph(req)
        targets = _targets(req, g.order)
        cycle = find_cycle(g, targets) if targets else None
        return {
            "order": g.order,
            "size": g.size,
            "minimum_degree": g.minimum_degree,
            "graph6": to_graph6(g),
            "lengths": list(targets),
            "cycle": list(cycle) if cycle is not None else None,
            "status": "found" if cycle is not None else "absent",
        }

    if op == "spectrum":
        g = _load_graph(req)
        cap = int(req["max_length"]) if req.get("max_length") is not None else None
        # Single pass collects both counts and one canonical witness per length.
        counts: dict[int, int] = {}
        samples: dict[str, list[int]] = {}
        for cyc in simple_cycles(g, max_length=cap):
            k = len(cyc)
            counts[k] = counts.get(k, 0) + 1
            key = str(k)
            if key not in samples:
                samples[key] = list(cyc)
        return {
            "order": g.order,
            "size": g.size,
            "max_length": cap,
            "counts": {str(k): counts[k] for k in sorted(counts)},
            "sample_cycles": samples,
        }

    if op == "verify":
        g = _load_graph(req)
        cycle = [int(v) for v in req.get("cycle", [])]
        lengths = [int(k) for k in req["lengths"]] if req.get("lengths") else None
        return {"valid": verify_cycle(g, cycle, lengths)}

    if op == "enumerate":
        order = int(req.get("order", 5))
        min_degree = int(req.get("min_degree", 0))
        limit = int(req.get("limit", 80))
        total = 0
        rows = []
        for idx, g in enumerate(labeled_graphs(order, min_degree), 1):
            total += 1
            if len(rows) < limit:
                rows.append({
                    "index": idx,
                    "graph6": to_graph6(g),
                    "order": g.order,
                    "size": g.size,
                    "minimum_degree": g.minimum_degree,
                    "edges": [list(e) for e in g.edges()],
                })
        return {"order": order, "min_degree": min_degree, "total": total, "rows": rows}

    if op in ("scan", "census"):
        min_degree = int(req.get("min_degree", 0))
        dyadic = bool(req.get("dyadic", True))
        lengths = sorted({int(k) for k in (req.get("lengths") or [])})
        summary_only = bool(req.get("summary_only", False))
        limit = int(req.get("limit", 60))

        if op == "census":
            order = int(req.get("order", 5))
            source = f"labeled-order-{order}"
            graphs_iter = labeled_graphs(order, min_degree)
        else:
            source = "graph6-stream"
            max_order = int(req.get("max_order", 10000))
            parsed = []
            for i, line in enumerate(str(req.get("stream", "")).splitlines(), 1):
                s = line.strip()
                if s in ("", ">>graph6<<"):
                    continue
                try:
                    parsed.append(from_graph6(s, max_order=max_order))
                except ValueError as exc:
                    raise ValueError(f"line {i}: {exc}") from exc
            graphs_iter = iter(parsed)

        counts = {"found": 0, "absent": 0, "skipped": 0}
        digest = hashlib.sha256()
        rows = []
        for idx, g in enumerate(graphs_iter, 1):
            canonical = to_graph6(g)
            digest.update((canonical + "\n").encode("ascii"))
            if g.minimum_degree < min_degree:
                status = "skipped"
                row: dict[str, Any] = {
                    "type": "graph",
                    "index": idx,
                    "graph6": canonical,
                    "status": status,
                    "order": g.order,
                    "size": g.size,
                    "minimum_degree": g.minimum_degree,
                    "edges": [list(e) for e in g.edges()],
                }
            else:
                targets = powers_of_two(g.order) if dyadic else tuple(lengths)
                cyc = find_cycle(g, targets) if targets else None
                status = "found" if cyc is not None else "absent"
                row = {
                    "type": "graph",
                    "index": idx,
                    "order": g.order,
                    "size": g.size,
                    "minimum_degree": g.minimum_degree,
                    "graph6": canonical,
                    "lengths": list(targets),
                    "cycle": list(cyc) if cyc is not None else None,
                    "status": status,
                    "edges": [list(e) for e in g.edges()],
                }
            counts[status] += 1
            if not summary_only and len(rows) < limit:
                rows.append(row)

        summary = {
            "type": "summary",
            "version": __version__,
            "source": source,
            "records": sum(counts.values()),
            **counts,
            "min_degree": min_degree,
            "dyadic": dyadic,
            "lengths": [] if dyadic else lengths,
            "graph6_sha256": digest.hexdigest(),
            "complete": True,
        }
        return {"summary": summary, "rows": rows}

    raise ValueError(f"unknown operation: {op}")


def main() -> int:
    try:
        raw = sys.stdin.read()
        result = handle(json.loads(raw) if raw.strip() else {})
        print(json.dumps({"ok": True, "data": result}, sort_keys=True))
        return 0
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, sort_keys=True))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
