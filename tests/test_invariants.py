import unittest

from dyadicgraph import (
    Graph, bipartition, complete_graph, connected_components, cycle_graph,
    girth, graph_summary, induced_subgraph,
)


class InvariantTests(unittest.TestCase):
    def test_components_and_bipartition(self):
        g = Graph(6, [(0, 1), (1, 2), (3, 4)])
        self.assertEqual(connected_components(g), ((0, 1, 2), (3, 4), (5,)))
        left, right = bipartition(g)
        self.assertEqual(set(left) | set(right), set(range(6)))
        self.assertFalse(set(left) & set(right))
        self.assertTrue(all((u in left) != (v in left) for u, v in g.edges()))
        self.assertIsNone(girth(g))
        self.assertIsNone(bipartition(cycle_graph(5)))
        self.assertEqual(bipartition(Graph(0)), ((), ()))

    def test_girth_and_summary(self):
        self.assertEqual(girth(cycle_graph(7)), 7)
        self.assertEqual(girth(complete_graph(4)), 3)
        self.assertEqual(graph_summary(cycle_graph(4)), {
            "order": 4, "size": 4, "minimum_degree": 2, "maximum_degree": 2,
            "degree_histogram": {2: 4}, "components": 1, "component_sizes": [4],
            "bipartite": True, "girth": 4,
        })

    def test_induced_subgraph(self):
        g = cycle_graph(7)
        h, mapping = induced_subgraph(g, [6, 0, 1])
        self.assertEqual(mapping, (0, 1, 6))
        self.assertEqual(h, Graph(3, [(0, 1), (0, 2)]))
        for bad in ([0, 0], [99], [True]):
            with self.assertRaises(ValueError):
                induced_subgraph(g, bad)
