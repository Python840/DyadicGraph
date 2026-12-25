import itertools
import unittest
from collections import Counter

from dyadicgraph import (
    Graph, complete_graph, cycle_graph, cycle_spectrum, find_cycle, girth, bipartition,
    find_dyadic_cycle, labeled_graphs, petersen_graph, powers_of_two,
    simple_cycles, verify_cycle,
)


def independent_spectrum(graph):
    """Enumerate vertex subsets and permutations, independent of DFS or peeling."""
    edges = {frozenset(e) for e in graph.edges()}
    counts = Counter()
    for k in range(3, graph.order + 1):
        for subset in itertools.combinations(range(graph.order), k):
            for tail in itertools.permutations(subset[1:]):
                seq = subset[:1] + tail
                if all(frozenset((u, v)) in edges for u, v in zip(seq, seq[1:] + seq[:1])):
                    counts[k] += 1
        if counts[k]:
            if counts[k] % 2:
                raise AssertionError("each unoriented cycle should appear twice")
            counts[k] //= 2
        else:
            del counts[k]
    return dict(counts)


class GraphTests(unittest.TestCase):
    def test_graph_validation(self):
        for n, edges in [(-1, []), (3, [(0, 0)]), (3, [(0, 3)]),
                         (3, [(1, 0), (0, 1)]), (3, [(True, 2)]), (True, [])]:
            with self.subTest(n=n, edges=edges), self.assertRaises(ValueError):
                Graph(n, edges)

    def test_graph_properties(self):
        g = Graph(4, [(2, 1), (0, 2)])
        self.assertEqual(list(g.edges()), [(0, 2), (1, 2)])
        self.assertEqual(g.degrees, (1, 1, 2, 0))
        self.assertEqual((g.order, g.size, g.minimum_degree), (4, 2, 0))
        self.assertEqual(Graph(0).minimum_degree, 0)
        with self.assertRaises(AttributeError):
            g.adjacency = ()

    def test_named_graphs(self):
        self.assertEqual(cycle_spectrum(complete_graph(4)), {3: 4, 4: 3})
        self.assertEqual(cycle_spectrum(complete_graph(5)), {3: 10, 4: 15, 5: 12})
        self.assertEqual(cycle_spectrum(cycle_graph(7)), {7: 1})
        p = petersen_graph()
        self.assertEqual(p.degrees, (3,) * 10)
        self.assertEqual(cycle_spectrum(p), {5: 12, 6: 10, 8: 15, 9: 20})

    def test_targets_and_bounds(self):
        g = complete_graph(5)
        self.assertEqual(powers_of_two(17), (4, 8, 16))
        self.assertEqual(powers_of_two(3), ())
        self.assertEqual(cycle_spectrum(g, max_length=4), {3: 10, 4: 15})
        self.assertEqual(cycle_spectrum(g, max_length=2), {})
        self.assertEqual(len(list(simple_cycles(g, [4, 9, 4]))), 15)
        self.assertEqual(len(list(simple_cycles(g, [4, 5], max_length=4))), 15)
        self.assertEqual(list(simple_cycles(g, [])), [])
        self.assertIsNone(find_cycle(g, [9]))
        self.assertTrue(verify_cycle(g, find_dyadic_cycle(g), [4]))
        self.assertIsNone(find_dyadic_cycle(cycle_graph(7)))
        for bad in ([2], [-3], [3.5], [True], [3, 3.0], [3.0, 3]):
            with self.assertRaises(ValueError):
                list(simple_cycles(g, bad))
            with self.assertRaises(ValueError):
                verify_cycle(g, [0, 1, 2], bad)

    def test_witness_validation(self):
        g = cycle_graph(4)
        self.assertTrue(verify_cycle(g, (3, 0, 1, 2), [4]))
        for bad in [(0, 1), (0, 1, 2), (0, 1, 1, 2), (0, 1, 2, 3, 0),
                    (0, 1, 2, 99), (0, True, 2, 3), (0, 2, 1, 3)]:
            self.assertFalse(verify_cycle(g, bad))
        self.assertFalse(verify_cycle(g, [0, 1, 2, 3], [5]))

    def test_disconnected_and_peeled_vertices(self):
        g = Graph(9, [(0, 1), (1, 2), (2, 0), (2, 3), (3, 4),
                      (5, 6), (6, 7), (7, 8), (8, 5)])
        self.assertEqual(cycle_spectrum(g), {3: 1, 4: 1})
        self.assertEqual(list(simple_cycles(Graph(0))), [])

    def test_iterative_long_path(self):
        # A long ring exercises explicit stack traversal without hitting recursion limits.
        g = cycle_graph(1100)
        w = find_cycle(g, [1100])
        self.assertTrue(verify_cycle(g, w, [1100]))

    def test_every_labeled_graph_through_five(self):
        checked = 0
        for n in range(6):
            for g in labeled_graphs(n):
                with self.subTest(n=n, edges=list(g.edges())):
                    expected = independent_spectrum(g)
                    cycles = list(simple_cycles(g))
                    self.assertEqual(len(cycles), len(set(cycles)))
                    self.assertTrue(all(c[0] == min(c) and c[1] < c[-1] for c in cycles))
                    self.assertTrue(all(verify_cycle(g, c) for c in cycles))
                    self.assertEqual(cycle_spectrum(g), expected)
                    self.assertEqual(girth(g), min(expected, default=None))
                    self.assertEqual(bipartition(g) is not None, all(k % 2 == 0 for k in expected))
                    self.assertEqual(find_dyadic_cycle(g) is not None, 4 in expected)
                checked += 1
        self.assertEqual(checked, 1100)
