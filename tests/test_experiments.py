import hashlib
import itertools
import json
import subprocess
import sys
import unittest
from pathlib import Path

from dyadicgraph import find_dyadic_cycle, labeled_graphs, to_graph6

ROOT = Path(__file__).resolve().parents[1]


def cli(*args, input=None):
    return subprocess.run([sys.executable, "-m", "dyadicgraph", *args], input=input,
                          text=True, capture_output=True, cwd=ROOT)


class EnumerationTests(unittest.TestCase):
    def test_population_and_degree_filter(self):
        for n in range(6):
            graphs = list(labeled_graphs(n))
            pairs = list(itertools.combinations(range(n), 2))
            self.assertEqual(len(graphs), 2 ** len(pairs))
            self.assertEqual(len(set(graphs)), len(graphs))
            masks = [sum(1 << pairs.index(e) for e in g.edges()) for g in graphs]
            self.assertEqual(masks, list(range(len(graphs))))
            for d in range(n + 1):
                self.assertEqual(list(labeled_graphs(n, d)), [g for g in graphs if g.minimum_degree >= d])
        with self.assertRaises(ValueError):
            list(labeled_graphs(8))

    def test_order_five_census(self):
        graphs = list(labeled_graphs(5, 3))
        self.assertEqual(len(graphs), 26)
        self.assertTrue(all(find_dyadic_cycle(g) is not None for g in graphs))
        digest = hashlib.sha256("".join(to_graph6(g) + "\n" for g in graphs).encode()).hexdigest()
        result = cli("census", "5", "--min-degree", "3", "--dyadic", "--summary-only")
        self.assertEqual(result.returncode, 0, result.stderr)
        summary = json.loads(result.stdout)
        self.assertEqual(summary["found"], 26)
        self.assertEqual(summary["absent"], 0)
        self.assertEqual(summary["records"], 26)
        self.assertEqual(summary["graph6_sha256"], digest)
        self.assertTrue(summary["complete"])

    def test_scan_stream_and_filters(self):
        inputs = ">>graph6<<\nC~\nA_\n"
        result = cli("scan", "-", "--length", "4", "--min-degree", "2", input=inputs)
        self.assertEqual(result.returncode, 0, result.stderr)
        rows = [json.loads(line) for line in result.stdout.splitlines()]
        self.assertEqual([r["status"] for r in rows[:-1]], ["found", "skipped"])
        self.assertEqual(rows[-1]["records"], 2)
        self.assertEqual(rows[-1]["found"], 1)
        self.assertEqual(rows[-1]["skipped"], 1)
        bad = cli("scan", "-", "--dyadic", input="C~\ninvalid\n")
        self.assertEqual(bad.returncode, 2)
        self.assertNotIn('"type": "summary"', bad.stdout)

    def test_cli_examples_and_witness(self):
        r = cli("spectrum", "examples/k4.edges")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.loads(r.stdout)["counts"], {"3": 4, "4": 3})
        r = cli("find", "examples/petersen.edges", "--length", "5", "--length", "7")
        self.assertEqual(r.returncode, 0, r.stderr)
        cycle = json.loads(r.stdout)["cycle"]
        v = cli("verify", "examples/petersen.edges", "--cycle", *map(str, cycle))
        self.assertEqual(v.returncode, 0, v.stderr)
        bad = cli("verify", "examples/k4.edges", "--cycle", "0", "1", "1")
        self.assertEqual(bad.returncode, 1)
        self.assertEqual(cli("find", "examples/k4.edges").returncode, 2)
        self.assertEqual(cli("enumerate", "8").returncode, 2)
