import unittest
from dyadicgraph import Graph, complete_graph, from_graph6, labeled_graphs, read_edges, to_graph6, write_edges


class FormatTests(unittest.TestCase):
    def test_known_graph6(self):
        for g, encoded in [(Graph(0), "?"), (Graph(1), "@"), (Graph(2), "A?"),
                            (Graph(2, [(0, 1)]), "A_"), (complete_graph(4), "C~")]:
            self.assertEqual(to_graph6(g), encoded)
            self.assertEqual(from_graph6(encoded), g)
            self.assertEqual(from_graph6(">>graph6<<" + encoded), g)

    def test_graph6_round_trip(self):
        for n in range(6):
            for g in labeled_graphs(n):
                self.assertEqual(from_graph6(to_graph6(g)), g)
                self.assertEqual(read_edges(write_edges(g)), g)

    def test_large_header(self):
        g = Graph(63, [(0, 62), (27, 62), (1, 30)])
        s = to_graph6(g)
        self.assertTrue(s.startswith("~??~"))
        self.assertEqual(from_graph6(s), g)
        with self.assertRaises(ValueError):
            from_graph6(s, max_order=62)

    def test_malformed_graph6(self):
        for s in ["", "A", "A~~", "A@", "~~", "~???", "A!", ">>sparse6<<"]:
            with self.subTest(s=s), self.assertRaises(ValueError):
                from_graph6(s)

    def test_edge_list(self):
        self.assertEqual(read_edges("# comment\nn 4\n0 2 # edge\n"), Graph(4, [(0, 2)]))
        for s in ["", "4\n0 1", "n -1", "n 4\n0 1 2", "n 3\n0 a", "n 3\n0 1\n1 0"]:
            with self.subTest(s=s), self.assertRaises(ValueError):
                read_edges(s)

    def test_edge_order_guard(self):
        with self.assertRaises(ValueError):
            read_edges("n 10001")
        with self.assertRaises(ValueError):
            read_edges("n 5", max_order=4)
        self.assertEqual(read_edges("n 5", max_order=5), Graph(5))
