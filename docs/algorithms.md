# Algorithms and correctness

## Cycle enumeration

The degree-peeling preprocessing repeatedly removes vertices of current degree
less than two. No vertex on a simple cycle can be the first cycle vertex removed,
since its two cycle neighbors still remain. Thus every cycle is retained in the
2-core.

For each possible least vertex s, DFS enumerates simple paths starting at s
that visit only vertices greater than s, except to close back to s. The visited
set excludes repetitions and a path length bound excludes only cycles that
would be longer than requested. Whenever the current endpoint is adjacent to
s, a path of at least three vertices closes to a simple cycle.
Every simple cycle has a unique least vertex and exactly two traversal
directions starting there; the condition second < last keeps exactly one.

Consequently, a completed traversal enumerates every cycle of each requested
length exactly once. Spectrum counts are exact integers. The finder stops at
the first witness. Positive verification only checks vertex distinctness,
range, target length if supplied, and each required adjacency, independently
of enumeration.

Peeling is O(n+m); the DFS may be exponential or factorial in n, depending on
the target bound and graph density. Its auxiliary space is O(n+m) including the
graph and core, excluding returned results. No polynomial-time performance is
claimed for the general length-constrained problem.

## Labeled enumeration

Fix the list of unordered vertex pairs. Every subset defines exactly one
simple graph on the given labels. A binary recursion selects or excludes each
edge. A branch is pruned only if at least one vertex cannot reach the requested
minimum degree even when all remaining incident edges are selected. Thus every
eligible graph is generated exactly once, in fixed increasing edge-mask order.
Isomorphic relabelings are not quotiented. Unfiltered enumeration has
2^(n(n−1)/2) outputs. The implementation is deliberately limited to n≤7.

## Generic invariants

Breadth-first search labels connected components and constructs a bipartition
unless it encounters an edge joining equally colored vertices. The girth
algorithm performs BFS from each vertex and examines every non-tree edge.
The two BFS tree paths with that edge contain a simple cycle after removing
their shared prefix, so each candidate upper-bounds the true girth. Starting
BFS on a shortest cycle yields a non-tree edge of that cycle whose endpoint
distances sum to at most the cycle length minus one; hence the minimum
candidate is exactly the girth. Forests have no candidate. Bipartition takes O(n+m); components take O(n+m+n log n) including
sorting for canonical output. Girth takes O(n(n+m)).

## Evidence model

The toolkit distinguishes an independently checkable positive cycle witness
from a computational negative result, which depends on search completeness and
the implementation. Tests use an independent subset/permutation reference for
the small-graph case; they are not a formal correctness proof for the software.
