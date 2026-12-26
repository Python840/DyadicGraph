function ring(n, radius, offsetDeg = -90) {
  return Array.from({ length: n }, (_, i) => {
    const rad = ((offsetDeg + (360 * i) / n) * Math.PI) / 180;
    return { x: radius * Math.cos(rad), y: radius * Math.sin(rad) };
  });
}

export const EXAMPLE_GRAPHS = {
  petersen: {
    id: "petersen",
    name: "Petersen",
    subtitle: "3-regular · girth 5 · non-bipartite",
    sourcePath: "examples/petersen.edges",
    graph6: "IheA@GUAo",
    order: 10,
    positions: [...ring(5, 168), ...ring(5, 82)],
  },
  k4: {
    id: "k4",
    name: "Complete K₄",
    subtitle: "3-regular · girth 3 · 4 triangles",
    sourcePath: "examples/k4.edges",
    graph6: "C~",
    order: 4,
    positions: [
      { x: 0, y: -135 },
      { x: 135, y: 0 },
      { x: 0, y: 135 },
      { x: -135, y: 0 },
    ],
  },
  c7: {
    id: "c7",
    name: "Cycle C₇",
    subtitle: "2-regular · no dyadic cycle",
    sourcePath: "examples/c7.edges",
    graph6: "FhCKG",
    order: 7,
    positions: ring(7, 150),
  },
  cube: {
    id: "cube",
    name: "Cube Q₃",
    subtitle: "3-regular · bipartite · girth 4",
    sourcePath: "builtin:cube_q3",
    graph6: "Gl`HGs",
    order: 8,
    positions: [
      { x: -130, y: -115 }, { x: 130, y: -115 }, { x: 130, y: 115 }, { x: -130, y: 115 },
      { x: -58, y: -52 }, { x: 58, y: -52 }, { x: 58, y: 52 }, { x: -58, y: 52 },
    ],
  },
  disconnected: {
    id: "disconnected",
    name: "C₄ ∪ K₂",
    subtitle: "2 components · bipartite · δ = 1",
    sourcePath: "builtin:c4_union_k2",
    graph6: "El?G",
    order: 6,
    positions: [
      { x: -145, y: -75 }, { x: -15, y: -75 }, { x: -15, y: 75 }, { x: -145, y: 75 },
      { x: 115, y: -55 }, { x: 115, y: 55 },
    ],
  },
};

export function powersOfTwo(maxLength) {
  const out = [];
  for (let k = 4; k <= maxLength; k *= 2) out.push(k);
  return out;
}
