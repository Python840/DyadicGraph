"""Text formats: an explicit-order edge list and standard graph6."""

from __future__ import annotations

from .graph import Graph


def read_edges(text: str, *, max_order: int = 10000) -> Graph:
    """Read 'n ORDER' followed by edge pairs; # comments; configurable order guard."""
    if type(max_order) is not int or max_order < 0:
        raise ValueError("max_order must be a nonnegative integer")
    lines = [line.partition("#")[0].strip() for line in text.splitlines()]
    tokens = [line.split() for line in lines if line]
    if not tokens or len(tokens[0]) != 2 or tokens[0][0] != "n":
        raise ValueError("first non-comment line must be 'n ORDER'")
    if any(len(row) != 2 for row in tokens[1:]):
        raise ValueError("each edge line needs exactly two integers")
    try:
        n = int(tokens[0][1])
        edges = [(int(u), int(v)) for u, v in tokens[1:]]
    except ValueError as exc:
        raise ValueError("order and vertex labels must be integers") from exc
    if n > max_order:
        raise ValueError("edge-list order exceeds configured limit")
    return Graph(n, edges)


def write_edges(g: Graph) -> str:
    return "\n".join([f"n {g.order}", *(f"{u} {v}" for u, v in g.edges())]) + "\n"


def _encode_int(n: int, chunks: int) -> str:
    return "".join(chr(63 + ((n >> shift) & 63)) for shift in range(6 * (chunks - 1), -1, -6))


def to_graph6(g: Graph) -> str:
    n = g.order
    if n <= 62:
        head = _encode_int(n, 1)
    elif n <= 258047:
        head = "~" + _encode_int(n, 3)
    elif n < 2**36:
        head = "~~" + _encode_int(n, 6)
    else:
        raise ValueError("graph6 order exceeds 36 bits")
    edges = set(g.edges())
    output = [head]
    value = count = 0
    for v in range(n):
        for u in range(v):
            value = (value << 1) | ((u, v) in edges)
            count += 1
            if count == 6:
                output.append(chr(63 + value))
                value = count = 0
    if count:
        output.append(chr(63 + (value << (6 - count))))
    return "".join(output)


def from_graph6(text: str, *, max_order: int = 10000) -> Graph:
    """Decode one graph6 record, validating size, padding and header.

    The default order guard prevents excessive allocations on malformed inputs.
    """
    if type(max_order) is not int or max_order < 0:
        raise ValueError("max_order must be a nonnegative integer")
    text = text.strip().removeprefix(">>graph6<<")
    if not text or any(not 63 <= ord(c) <= 126 for c in text):
        raise ValueError("invalid graph6 characters or empty record")
    values = [ord(c) - 63 for c in text]
    if values[0] != 63:
        n, offset = values[0], 1
    else:
        offset = 8 if len(values) >= 2 and values[1] == 63 else 4
        if len(values) < offset:
            raise ValueError("truncated graph6 header")
        n = 0
        for value in values[2 if offset == 8 else 1:offset]:
            n = (n << 6) | value
        if n < (258048 if offset == 8 else 63):
            raise ValueError("noncanonical graph6 header")
    if n > max_order:
        raise ValueError("graph6 order exceeds configured limit")
    bits = n * (n - 1) // 2
    payload = values[offset:]
    if len(payload) != (bits + 5) // 6:
        raise ValueError("graph6 payload length does not match order")
    if bits % 6 and payload[-1] & ((1 << (6 - bits % 6)) - 1):
        raise ValueError("nonzero graph6 padding bits")

    def get_edges():
        i = 0
        for v in range(n):
            for u in range(v):
                if payload[i // 6] & (1 << (5 - i % 6)):
                    yield u, v
                i += 1

    return Graph(n, get_edges())
