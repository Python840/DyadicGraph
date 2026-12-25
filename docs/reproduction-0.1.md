# Initial release candidate: local reproduction

A source wheel was built and installed with Python 3.12.16 on Linux. All 20
unittest methods passed, including independent permutation enumeration over
1,100 simple labeled graphs (all orders 0 through 5) and checks of graph6
round trips, girth, bipartitions and witnesses. The [CI run](https://github.com/Python840/DyadicGraph/actions/runs/51783843281)
passed installation, tests and a census on Python 3.10, 3.11, 3.12 and 3.13.

Two bounded baseline runs:

| Labeled order | Minimum degree | Requested lengths | Eligible graphs | Found | Absent | SHA-256 of records |
| --- | ---: | --- | ---: | ---: | ---: | --- |
| 5 | 3 | powers of two | 26 | 26 | 0 | `f3d979c2cdcf7c4cd2e09fcdac2f6559d06ec6fe1705fe45a45e4575d1bd3167` |
| 6 | 3 | exactly 4 | 1858 | 1858 | 0 | `4f36ea4700e459c43e9971e4bf7b59863b4f1ac626612898aa78debce82485d4` |

Commands:

```sh
python -m pip install .
python -m unittest discover -s tests -v
dyadicgraph census 5 --min-degree 3 --dyadic --summary-only
python benchmarks/run.py --order 6 --min-degree 3 --length 4
```

These are bounded regression checks, not new mathematical discoveries or evidence
of external adoption. The order-six run was performed with the toolkit's own
generator and finder; the initial independent exhaustive differential tests had covered through
order five.

An independent follow-up differential check on all 32,768 labeled graphs of
order six compared cycle spectra, girth, bipartiteness, target-cycle existence,
and degree-filtered enumeration to raw edge masks and permutation references.
It reproduced the 1,858 minimum-degree-three graphs and all contain a 4-cycle.
The reference is retained in `tests/test_order6_reference.py` for replay.
