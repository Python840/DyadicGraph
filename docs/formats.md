# Formats and CLI

## Edge lists

The first noncomment line is `n ORDER`. Each subsequent noncomment line contains
two distinct vertex numbers in the range [0, ORDER). Whitespace and # comments
are permitted. The default order guard is 10,000 (configurable via the Python\nAPI). All edges are undirected; duplicate edges (including reversed
ones) are rejected. An explicit order preserves isolates.

## graph6

The library reads and writes standard graph6 using the upper-triangular edge
order (0,1), (0,2), (1,2), (0,3), … . It accepts the optional graph6 header and
validates record sizes, canonical order encoding, characters and trailing padding.
The parser defaults to a maximum order of 10,000 as an input guard; callers can
set a different limit. This does not imply a graph of that size can be exhausted.

A catalog has one graph6 record per line; blank lines and a standalone graph6
header are ignored. Sparse6 and digraph6 are not supported. See the [graph6
specification](https://users.cecs.anu.edu.au/~bdm/data/formats.txt).

## Commands

| Command | Input | Result |
| --- | --- | --- |
| find | edge list or graph6 | JSON with status, target lengths and one cycle or null |
| inspect | edge list or graph6 | JSON with degrees, component sizes, bipartiteness and girth |
| spectrum | edge list or graph6 | JSON with exact length-to-count mapping |
| verify | edge list or graph6, cycle vertices | JSON validity, exit 1 if invalid |
| enumerate | order up to 7 | one graph6 record per line |
| scan | graph6 stream | JSONL graph rows and terminal summary |
| census | order up to 7 | JSONL rows and terminal summary of labeled graphs |

`find`, `scan` and `census` require one or more `--length L` flags or `--dyadic`,
which searches 4, 8, 16, … up to the graph order. Inputs to the single-graph
commands default to edge lists; use `--format graph6` for graph6 and `-` for stdin.

A missing cycle is a valid result, not a process failure. Invalid input returns
exit status 2; an invalid submitted witness returns 1. Negative search results
do not certify anything outside the given graph and selected lengths.
