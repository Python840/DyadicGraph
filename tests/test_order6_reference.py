"""Exhaustive independent order-six differential test using cycle edge masks."""
import itertools
import unittest

from dyadicgraph import (
    Graph, bipartition, cycle_spectrum, find_cycle, from_graph6, girth,
    labeled_graphs, to_graph6,
)


class OrderSixReference(unittest.TestCase):
    def test_all_order_six_graphs(self):
        n = 6
        pairs = list(itertools.combinations(range(n), 2))
        bit = {edge: 1 << i for i, edge in enumerate(pairs)}
        masks = {
            k: {sum(bit[tuple(sorted(e))] for e in zip(p, p[1:] + p[:1]))
                for p in itertools.permutations(range(n), k)}
            for k in range(3, n + 1)
        }
        self.assertEqual([len(masks[k]) for k in range(3, 7)], [20, 45, 72, 60])
        expected = [set() for _ in range(n)]
        for mask in range(1 << len(pairs)):
            g = Graph(n, [e for i, e in enumerate(pairs) if mask >> i & 1])
            ref = {k: sum((m & mask) == m for m in subset) for k, subset in masks.items()}
            ref = {k: c for k, c in ref.items() if c}
            self.assertEqual(cycle_spectrum(g), ref, mask)
            self.assertEqual(girth(g), min(ref, default=None), mask)
            self.assertEqual(bipartition(g) is not None, all(k % 2 == 0 for k in ref), mask)
            self.assertEqual(find_cycle(g, [4, 6]) is not None, bool(4 in ref or 6 in ref), mask)
            self.assertEqual(from_graph6(to_graph6(g)), g, mask)
            for d in range(min(g.degrees) + 1):
                expected[d].add(mask)
            if min(g.degrees) >= 3:
                self.assertIn(4, ref, mask)
        self.assertEqual(list(map(len, expected)), [32768, 27449, 12068, 1858, 76, 1])
        for d in range(n):
            self.assertEqual([sum(bit[e] for e in g.edges()) for g in labeled_graphs(n, d)],
                             sorted(expected[d]))
