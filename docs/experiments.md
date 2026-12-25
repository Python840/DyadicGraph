# Reproducible experiments

## Arbitrary cycle lengths

The triangle-free condition asks whether graphs avoid length 3. Other problems
exclude particular collections, such as 3, 4 and 5, or seek a particular length
or parity. For a graph6 catalog, select arbitrary lengths:

```sh
dyadicgraph scan catalog.g6 --length 3 --length 4 --length 5 --summary-only
```

This reports whether each graph contains at least one selected length, not
whether it contains all of them. Use the spectrum API when the full set of
lengths or counts matters.

## Initial case study: Erdős–Gyárfás

The conjecture asks whether every nonempty finite simple graph of minimum degree
at least three has a simple cycle whose length is a power of two. It is an
unrestricted mathematical question; this toolkit is not a proof.

```sh
dyadicgraph census 5 --min-degree 3 --dyadic --summary-only
```

This small labeled experiment counts all eligible graphs on exactly five
vertices. The test suite checks the expected census independently: 26 graphs
(all complements of matchings on five vertices), all with a 4-cycle. See
`tests/test_experiments.py`. Do not interpret that finite case as new research.

## Recording an experiment

Preserve the exact inputs or deterministic generator, software commit/tag,
Python version, command, target and minimum degree, completed summary and
graph6 SHA-256 digest. The digest hashes the ordered canonical records, with one
newline each. It is not an isomorphism invariant or cryptographic proof of
search correctness.

For scan, skipped graphs are included in the hash and record count. For census,
minimum degree is applied by the generator before the stream is constructed.
If any operation fails or is interrupted, do not claim a completed census.
Where possible, reproduce results with a second implementation.

Public fixtures include ordinary named graphs only. No private research
archives, return packets or unpublished mathematical claims are required.
