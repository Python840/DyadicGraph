"""Command-line tools for exact graph experiments (stable JSON/JSONL output)."""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from contextlib import nullcontext
from pathlib import Path
from typing import Iterable, TextIO

from . import __version__
from .cycles import cycle_spectrum, find_cycle, powers_of_two, verify_cycle
from .graph import Graph, labeled_graphs
from .invariants import graph_summary
from .io import from_graph6, read_edges, to_graph6


def _nonnegative(value: str) -> int:
    result = int(value)
    if result < 0:
        raise argparse.ArgumentTypeError("must be nonnegative")
    return result


def _cycle_length(value: str) -> int:
    result = int(value)
    if result < 3:
        raise argparse.ArgumentTypeError("cycle length must be >= 3")
    return result


def _read_graph(path: str, fmt: str) -> Graph:
    data = sys.stdin.read() if path == "-" else Path(path).read_text(encoding="utf-8")
    return read_edges(data) if fmt == "edges" else from_graph6(data)


def _records(stream: TextIO) -> Iterable[Graph]:
    for i, line in enumerate(stream, 1):
        if line.strip() in ("", ">>graph6<<"):
            continue
        try:
            yield from_graph6(line)
        except ValueError as exc:
            raise ValueError(f"line {i}: {exc}") from exc


def _targets(args: argparse.Namespace, g: Graph) -> tuple[int, ...]:
    return powers_of_two(g.order) if args.dyadic else tuple(sorted(set(args.length)))


def _result(g: Graph, targets: tuple[int, ...]) -> dict:
    cycle = find_cycle(g, targets)
    return {
        "order": g.order, "size": g.size, "minimum_degree": g.minimum_degree,
        "graph6": to_graph6(g), "lengths": targets, "cycle": cycle,
        "status": "found" if cycle is not None else "absent",
    }


def _emit(data: dict) -> None:
    print(json.dumps(data, sort_keys=True))


def _scan(graphs: Iterable[Graph], args: argparse.Namespace, *, source: str) -> None:
    counts = {"found": 0, "absent": 0, "skipped": 0}
    digest = hashlib.sha256()
    for i, g in enumerate(graphs, 1):
        canonical = to_graph6(g)
        digest.update((canonical + "\n").encode("ascii"))
        if g.minimum_degree < args.min_degree:
            row = {"graph6": canonical, "status": "skipped", "order": g.order,
                   "minimum_degree": g.minimum_degree}
        else:
            row = _result(g, _targets(args, g))
        counts[row["status"]] += 1
        if not args.summary_only:
            _emit({"type": "graph", "index": i, **row})
    _emit({"type": "summary", "version": __version__, "source": source,
           "records": sum(counts.values()), **counts,
           "min_degree": args.min_degree, "dyadic": args.dyadic,
           "lengths": sorted(set(args.length or [])),
           "graph6_sha256": digest.hexdigest(), "complete": True})


def _add_graph(p: argparse.ArgumentParser) -> None:
    p.add_argument("input", help="input file, or '-' for stdin")
    p.add_argument("--format", choices=("edges", "graph6"), default="edges")


def _add_targets(p: argparse.ArgumentParser) -> None:
    group = p.add_mutually_exclusive_group(required=True)
    group.add_argument("--length", type=_cycle_length, action="append",
                       help="target cycle length; repeat to search multiple lengths")
    group.add_argument("--dyadic", action="store_true", help="search power-of-two lengths")


def _add_scan(p: argparse.ArgumentParser) -> None:
    _add_targets(p)
    p.add_argument("--min-degree", type=_nonnegative, default=0)
    p.add_argument("--summary-only", action="store_true")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="dyadicgraph", description=__doc__)
    parser.add_argument("--version", action="version", version=__version__)
    sub = parser.add_subparsers(dest="command", required=True)

    find = sub.add_parser("find", help="find one exact simple-cycle witness")
    _add_graph(find)
    _add_targets(find)

    inspect = sub.add_parser("inspect", help="report standard graph invariants")
    _add_graph(inspect)

    spectrum = sub.add_parser("spectrum", help="count simple cycles by length")
    _add_graph(spectrum)
    spectrum.add_argument("--max-length", type=_nonnegative)

    check = sub.add_parser("verify", help="verify a positive cycle witness")
    _add_graph(check)
    check.add_argument("--cycle", nargs="+", required=True, type=int)

    enum = sub.add_parser("enumerate", help="stream labeled graphs as graph6 (order <= 7)")
    enum.add_argument("order", type=_nonnegative)
    enum.add_argument("--min-degree", type=_nonnegative, default=0)

    scan = sub.add_parser("scan", help="search a graph6 stream with JSONL reporting")
    scan.add_argument("input", help="graph6 file, or '-' for stdin")
    _add_scan(scan)

    census = sub.add_parser("census", help="exhaustively search labeled graphs of one order <= 7")
    census.add_argument("order", type=_nonnegative)
    _add_scan(census)
    args = parser.parse_args(argv)
    try:
        if args.command == "enumerate":
            for g in labeled_graphs(args.order, args.min_degree):
                print(to_graph6(g))
        elif args.command == "census":
            _scan(labeled_graphs(args.order, args.min_degree), args, source=f"labeled-order-{args.order}")
        elif args.command == "scan":
            context = nullcontext(sys.stdin) if args.input == "-" else open(args.input, encoding="utf-8")
            with context as stream:
                _scan(_records(stream), args, source="graph6-stream")
        else:
            graph = _read_graph(args.input, args.format)
            if args.command == "find":
                _emit(_result(graph, _targets(args, graph)))
            elif args.command == "inspect":
                _emit(graph_summary(graph))
            elif args.command == "spectrum":
                _emit({"order": graph.order, "size": graph.size,
                       "max_length": args.max_length,
                       "counts": cycle_spectrum(graph, max_length=args.max_length)})
            elif args.command == "verify":
                valid = verify_cycle(graph, args.cycle)
                _emit({"valid": valid})
                return 0 if valid else 1
    except (OSError, ValueError) as exc:
        print(f"dyadicgraph: {exc}", file=sys.stderr)
        return 2
    return 0
