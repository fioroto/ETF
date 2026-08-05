/* Geometria do mapa estelar — compartilhada entre o render (browser) e o
   validador offline (node). Funções puras. */

export const NODE_R = 34;
export const FINALE_R = 42;

export function nodeRadius(no, nos) {
  const isLeafFinale = !nos.some((n) => n.pais.includes(no.id));
  return isLeafFinale && no.magnitude === 3 && no.era === 'era-6' ? FINALE_R : NODE_R;
}

/** Pontos de uma bezier cúbica entre a base do pai e o topo do filho. */
export function edgeControlPoints(pai, filho, rPai = NODE_R, rFilho = NODE_R) {
  const p1 = { x: pai.pos.x, y: pai.pos.y + rPai };
  const p2 = { x: filho.pos.x, y: filho.pos.y - rFilho };
  const dy = p2.y - p1.y;
  const k = Math.min(80, Math.max(36, dy * 0.42));
  return { p1, c1: { x: p1.x, y: p1.y + k }, c2: { x: p2.x, y: p2.y - k }, p2 };
}

export function edgePathD({ p1, c1, c2, p2 }) {
  return `M ${p1.x} ${p1.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`;
}

/** Amostra a bezier em N pontos (para checagem de colisão). */
export function sampleBezier({ p1, c1, c2, p2 }, n = 100) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    pts.push({
      x: u ** 3 * p1.x + 3 * u ** 2 * t * c1.x + 3 * u * t ** 2 * c2.x + t ** 3 * p2.x,
      y: u ** 3 * p1.y + 3 * u ** 2 * t * c1.y + 3 * u * t ** 2 * c2.y + t ** 3 * p2.y,
    });
  }
  return pts;
}

/** Folga mínima (px) entre uma aresta e um nó que não é endpoint dela. */
export function edgeNodeClearance(edge, no, r) {
  const pts = sampleBezier(edge);
  let min = Infinity;
  for (const p of pts) {
    const d = Math.hypot(p.x - no.pos.x, p.y - no.pos.y) - r;
    if (d < min) min = d;
  }
  return min;
}
