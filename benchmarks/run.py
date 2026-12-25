"""Repeatable bounded experiment; timings are machine-specific."""
import argparse
import hashlib
import json
import platform
import time

from dyadicgraph import __version__, find_cycle, labeled_graphs, to_graph6

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--order", type=int, default=6)
parser.add_argument("--min-degree", type=int, default=3)
parser.add_argument("--length", type=int, action="append")
args = parser.parse_args()
lengths = sorted(set(args.length or [4]))
if any(k < 3 for k in lengths):
    parser.error("length must be >=3")
digest = hashlib.sha256()
found = total = 0
start = time.perf_counter()
for g in labeled_graphs(args.order, args.min_degree):
    digest.update((to_graph6(g) + "\n").encode())
    total += 1
    found += find_cycle(g, lengths) is not None
elapsed = time.perf_counter() - start
print(json.dumps({
    "order": args.order, "min_degree": args.min_degree, "lengths": lengths,
    "graphs": total, "found": found, "absent": total - found,
    "seconds": elapsed, "graph6_sha256": digest.hexdigest(),
    "python": platform.python_version(), "platform": platform.platform(),
    "dyadicgraph": __version__,
}, sort_keys=True))
