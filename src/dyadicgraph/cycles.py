"""Exact simple cycles, counted without rotations or reverse duplicates."""

from __future__ import annotations

from collections import Counter, deque
from typing import Iterable, Iterator

from .graph import Graph

Cycle = tuple[int, ...]


def powers_of_two(max_length: int) -> tuple[int, ...]:
    """Return possible simple-cycle lengths that are powers of two."""
    if type(max_length) is not int or max_length < 0:
        raise ValueError("max_length must be a nonnegative integer")
    result = []
    k = 4
    while k <= max_length:
        result.append(k)
        k *= 2
    return tuple(result)


def _normalize_lengths(lengths: Iterable[int]) -> set[int]:
    """Validate before deduplication (e.g. 3 and 3.0 compare equal)."""
    requested = set()
    for k in lengths:
        if type(k) is not int or k < 3:
            raise ValueError("cycle lengths must be integers >= 3")
        requested.add(k)
    return requested


def _core(g: Graph) -> set[int]:
    """The 2-core retains every vertex of every cycle."""
    degree = list(g.degrees)
    alive = set(range(g.order))
    queue = deque(i for i, d in enumerate(degree) if d < 2)
    while queue:
        v = queue.popleft()
        if v not in alive:
            continue
        alive.remove(v)
        for u in g.adjacency[v]:
            if u in alive:
                degree[u] -= 1
                if degree[u] == 1:
                    queue.append(u)
    return alive


def simple_cycles(g: Graph, lengths: Iterable[int] | None = None,
                  *, max_length: int | None = None) -> Iterator[Cycle]:
    """Yield canonical simple cycles with requested lengths, or all lengths.

    A cycle is returned without the repeated starting vertex. Its least vertex
    comes first, and its second vertex is smaller than its last vertex.
    A depth-first traversal uses an explicit stack instead of recursion.
    Runtime can be exponential; results are exact if iteration completes.
    """
    if max_length is not None and (type(max_length) is not int or max_length < 0):
        raise ValueError("max_length must be a nonnegative integer")
    requested = _normalize_lengths(lengths) if lengths is not None else None
    limit = min(g.order, max_length if max_length is not None else g.order)
    if requested is not None:
        requested = {k for k in requested if k <= limit}
        if not requested:
            return
        limit = max(requested)
    if limit < 3:
        return
    core = _core(g)
    for start in sorted(core):
        path = [start]
        seen = {start}
        stack = [iter(g.adjacency[start])]
        while stack:
            v = next(stack[-1], None)
            if v is None:
                stack.pop()
                seen.remove(path.pop())
                continue
            if v == start:
                k = len(path)
                if k >= 3 and path[1] < path[-1] and (requested is None or k in requested):
                    yield tuple(path)
            elif v > start and v in core and v not in seen and len(path) < limit:
                path.append(v)
                seen.add(v)
                stack.append(iter(g.adjacency[v]))


def find_cycle(g: Graph, lengths: Iterable[int]) -> Cycle | None:
    """Return one deterministic witness, or None after an exact search."""
    return next(simple_cycles(g, lengths), None)


def find_dyadic_cycle(g: Graph) -> Cycle | None:
    return find_cycle(g, powers_of_two(g.order))


def cycle_spectrum(g: Graph, *, max_length: int | None = None) -> dict[int, int]:
    """Map each occurring length to its number of unoriented simple cycles."""
    return dict(sorted(Counter(map(len, simple_cycles(g, max_length=max_length))).items()))


def verify_cycle(g: Graph, cycle: Iterable[int], lengths: Iterable[int] | None = None) -> bool:
    """Check a purported positive witness independently of the search algorithm."""
    requested = _normalize_lengths(lengths) if lengths is not None else None
    path = tuple(cycle)
    if len(path) < 3 or any(type(v) is not int or not 0 <= v < g.order for v in path):
        return False
    if len(set(path)) != len(path) or (requested is not None and len(path) not in requested):
        return False
    return all(v in g.adjacency[u] for u, v in zip(path, path[1:] + path[:1]))
