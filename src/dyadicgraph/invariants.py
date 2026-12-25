"""Standard graph invariants, independent of any particular conjecture."""

from __future__ import annotations

from collections import Counter, deque
from typing import Iterable

from .graph import Graph


def connected_components(g: Graph) -> tuple[tuple[int, ...], ...]:
    """Return components sorted by their least vertex; include isolated vertices."""
    seen: set[int] = set()
    components = []
    for root in range(g.order):
        if root in seen:
            continue
        queue = deque([root])
        seen.add(root)
        component = []
        while queue:
            u = queue.popleft()
            component.append(u)
            for v in g.adjacency[u]:
                if v not in seen:
                    seen.add(v)
                    queue.append(v)
        components.append(tuple(sorted(component)))
    return tuple(components)


def bipartition(g: Graph) -> tuple[tuple[int, ...], tuple[int, ...]] | None:
    """Return a valid bipartition, or None if the graph is not bipartite."""
    color = [-1] * g.order
    for root in range(g.order):
        if color[root] != -1:
            continue
        color[root] = 0
        queue = deque([root])
        while queue:
            u = queue.popleft()
            for v in g.adjacency[u]:
                if color[v] == -1:
                    color[v] = 1 - color[u]
                    queue.append(v)
                elif color[v] == color[u]:
                    return None
    return tuple(i for i, c in enumerate(color) if c == 0), tuple(i for i, c in enumerate(color) if c == 1)


def girth(g: Graph) -> int | None:
    """Return the shortest simple-cycle length, or None for a forest.

    BFS from every root gives an exact O(n(n+m)) upper bound on runtime.
    """
    best = None
    for root in range(g.order):
        distance = [-1] * g.order
        parent = [-1] * g.order
        distance[root] = 0
        queue = deque([root])
        while queue:
            u = queue.popleft()
            for v in g.adjacency[u]:
                if distance[v] < 0:
                    distance[v] = distance[u] + 1
                    parent[v] = u
                    queue.append(v)
                elif parent[u] != v and parent[v] != u:
                    candidate = distance[u] + distance[v] + 1
                    if best is None or candidate < best:
                        best = candidate
                        if best == 3:
                            return 3
    return best


def induced_subgraph(g: Graph, vertices: Iterable[int]) -> tuple[Graph, tuple[int, ...]]:
    """Return the induced subgraph plus its new-label-to-old-label mapping."""
    values = tuple(vertices)
    if any(type(v) is not int or not 0 <= v < g.order for v in values):
        raise ValueError("invalid induced subgraph vertex")
    if len(set(values)) != len(values):
        raise ValueError("duplicate induced subgraph vertex")
    mapping = tuple(sorted(values))
    lookup = {old: new for new, old in enumerate(mapping)}
    subgraph = Graph(len(mapping), ((lookup[u], lookup[v]) for u, v in g.edges()
                                   if u in lookup and v in lookup))
    return subgraph, mapping


def graph_summary(g: Graph) -> dict:
    components = connected_components(g)
    return {
        "order": g.order, "size": g.size, "minimum_degree": g.minimum_degree,
        "maximum_degree": max(g.degrees, default=0),
        "degree_histogram": dict(sorted(Counter(g.degrees).items())),
        "components": len(components),
        "component_sizes": sorted(map(len, components)),
        "bipartite": bipartition(g) is not None, "girth": girth(g),
    }
