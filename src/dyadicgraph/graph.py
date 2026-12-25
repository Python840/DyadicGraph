"""Immutable finite simple undirected graphs on vertices 0 through n-1."""

from __future__ import annotations

from dataclasses import dataclass
from itertools import combinations
from typing import Iterable, Iterator


@dataclass(frozen=True, slots=True, init=False)
class Graph:
    """A graph with validated, sorted adjacency. Isolated vertices are retained."""

    adjacency: tuple[tuple[int, ...], ...]

    def __init__(self, order: int, edges: Iterable[tuple[int, int]] = ()):
        if type(order) is not int or order < 0:
            raise ValueError("order must be a nonnegative integer")
        neighbors: list[set[int]] = [set() for _ in range(order)]
        for u, v in edges:
            if type(u) is not int or type(v) is not int or not (0 <= u < order and 0 <= v < order):
                raise ValueError(f"invalid edge: {(u, v)}")
            if u == v:
                raise ValueError(f"loop: {u}")
            if v in neighbors[u]:
                raise ValueError(f"duplicate edge: {(u, v)}")
            neighbors[u].add(v)
            neighbors[v].add(u)
        object.__setattr__(self, "adjacency", tuple(tuple(sorted(row)) for row in neighbors))

    @property
    def order(self) -> int:
        return len(self.adjacency)

    @property
    def size(self) -> int:
        return sum(map(len, self.adjacency)) // 2

    @property
    def degrees(self) -> tuple[int, ...]:
        return tuple(map(len, self.adjacency))

    @property
    def minimum_degree(self) -> int:
        return min(self.degrees, default=0)

    def edges(self) -> Iterator[tuple[int, int]]:
        for u, row in enumerate(self.adjacency):
            for v in row:
                if u < v:
                    yield u, v


def complete_graph(n: int) -> Graph:
    if type(n) is not int or n < 0:
        raise ValueError("order must be a nonnegative integer")
    return Graph(n, combinations(range(n), 2))


def cycle_graph(n: int) -> Graph:
    if type(n) is not int or n < 3:
        raise ValueError("a simple cycle needs at least three vertices")
    return Graph(n, ((i, (i + 1) % n) for i in range(n)))


def petersen_graph() -> Graph:
    """Standard Petersen graph: an outer pentagon, five spokes, an inner star."""
    return Graph(10, [(i, (i + 1) % 5) for i in range(5)]
                 + [(i, 5 + i) for i in range(5)]
                 + [(5 + i, 5 + (i + 2) % 5) for i in range(5)])


def labeled_graphs(n: int, min_degree: int = 0) -> Iterator[Graph]:
    """Enumerate labeled graphs exactly once, in increasing edge-mask order.

    This exhaustive generator intentionally permits only 0 <= n <= 7.
    Isomorphic graphs are NOT identified. Degree pruning is exact.
    """
    if type(n) is not int or not 0 <= n <= 7:
        raise ValueError("exhaustive labeled enumeration supports orders 0 through 7")
    if type(min_degree) is not int or min_degree < 0:
        raise ValueError("min_degree must be a nonnegative integer")
    if min_degree > max(n - 1, 0):
        return
    edges = list(combinations(range(n), 2))
    remaining = [n - 1] * n
    degrees = [0] * n
    selected: list[tuple[int, int]] = []

    def visit(i: int) -> Iterator[Graph]:
        if any(degrees[v] + remaining[v] < min_degree for v in range(n)):
            return
        if i < 0:
            yield Graph(n, selected)
            return
        u, v = edges[i]
        remaining[u] -= 1
        remaining[v] -= 1
        yield from visit(i - 1)
        selected.append((u, v))
        degrees[u] += 1
        degrees[v] += 1
        yield from visit(i - 1)
        degrees[u] -= 1
        degrees[v] -= 1
        selected.pop()
        remaining[u] += 1
        remaining[v] += 1

    yield from visit(len(edges) - 1)
