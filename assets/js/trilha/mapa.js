/* Render do mapa estelar em SVG. */

import { edgeControlPoints, edgePathD, nodeRadius } from './geometry.mjs';
import { nodeState } from './estado.js';

const NS = 'http://www.w3.org/2000/svg';
const GOLD = '#e8b84b';

function el(tag, attrs = {}, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}

/** Desenha o mapa completo dentro de `svg`. onNodeClick(no) é o callback. */
export function renderMapa(svg, trilha, done, onNodeClick) {
  const nos = trilha.nos;
  const byId = new Map(nos.map((n) => [n.id, n]));
  const maxY = Math.max(...nos.map((n) => n.pos.y));
  const H = maxY + 130;
  svg.setAttribute('viewBox', `0 -60 460 ${H + 60}`);
  svg.innerHTML = '';

  // Estrelas decorativas de fundo (determinísticas)
  const bg = el('g', { 'aria-hidden': 'true' });
  for (let i = 0; i < 90; i++) {
    const x = (i * 137.5) % 460;
    const y = (i * 293.3) % H;
    bg.append(el('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: (0.6 + (i % 3) * 0.35).toFixed(2), fill: 'rgba(255,255,255,0.22)' }));
  }
  svg.append(bg);

  // Faixas de era: rótulo na fronteira superior de cada era
  const eraFirstY = new Map();
  for (const n of nos) {
    if (!eraFirstY.has(n.era) || n.pos.y < eraFirstY.get(n.era)) eraFirstY.set(n.era, n.pos.y);
  }
  trilha.eras.forEach((era, i) => {
    const y = (eraFirstY.get(era.id) ?? 0) - 88;
    const g = el('g', { id: `era-label-${era.id}` });
    g.append(el('text', { x: 230, y, 'text-anchor': 'middle', fill: GOLD, 'font-style': 'italic', 'font-family': 'Georgia, serif', 'font-size': 15 }, `${i + 1} · ${era.titulo}`));
    g.append(el('text', { x: 230, y: y + 20, 'text-anchor': 'middle', fill: '#8891a1', 'font-size': 11.5 }, era.pergunta));
    g.append(el('line', { x1: 16, y1: y + 34, x2: 444, y2: y + 34, stroke: 'rgba(255,255,255,0.08)', 'stroke-dasharray': '2 6' }));
    svg.append(g);
  });

  // Arestas de sangue
  const edges = el('g');
  for (const n of nos) {
    for (const paiId of n.pais) {
      const pai = byId.get(paiId);
      const d = edgePathD(edgeControlPoints(pai, n, nodeRadius(pai, nos), nodeRadius(n, nos)));
      const lit = done.has(paiId);
      edges.append(el('path', {
        d,
        fill: 'none',
        stroke: lit ? 'rgba(232,184,75,0.55)' : 'rgba(255,255,255,0.14)',
        'stroke-width': 1.6,
        'stroke-dasharray': '4 5',
        class: lit ? 'edge-lit' : 'edge',
      }));
    }
  }
  svg.append(edges);

  // Nós
  for (const n of nos) {
    const state = nodeState(n, done);
    const r = nodeRadius(n, nos);
    const g = el('g', {
      class: `no no-${state}`,
      transform: `translate(${n.pos.x} ${n.pos.y})`,
      tabindex: state === 'locked' ? -1 : 0,
      role: 'button',
      'aria-label': `${n.titulo} — ${state === 'done' ? 'concluído' : state === 'available' ? 'disponível' : 'bloqueado'}`,
    });

    // órbita tracejada
    g.append(el('circle', {
      r: r + 7, fill: 'none',
      stroke: state === 'done' ? 'rgba(232,184,75,0.5)' : state === 'available' ? 'rgba(232,184,75,0.35)' : 'rgba(255,255,255,0.10)',
      'stroke-dasharray': '3 5',
      class: state === 'available' ? 'orbit orbit-pulse' : 'orbit',
    }));
    // corpo
    g.append(el('circle', {
      r,
      fill: state === 'done' ? 'rgba(232,184,75,0.16)' : '#101828',
      stroke: state === 'done' ? GOLD : state === 'available' ? 'rgba(232,184,75,0.8)' : 'rgba(255,255,255,0.16)',
      'stroke-width': state === 'locked' ? 1 : 1.8,
    }));
    // glifo
    g.append(el('text', {
      y: 7, 'text-anchor': 'middle', 'font-size': state === 'locked' ? 16 : 20,
      opacity: state === 'locked' ? 0.35 : 1,
    }, state === 'locked' ? '🔒' : n.glifo));
    // rótulo
    const label = el('text', {
      y: r + 22, 'text-anchor': 'middle',
      fill: state === 'locked' ? '#5a6274' : state === 'done' ? GOLD : '#d6dbe6',
      'font-size': 10.5, 'letter-spacing': '0.08em', 'font-weight': 600,
    }, n.rotulo || n.titulo.toUpperCase());
    g.append(label);
    // badge de magnitude (pontos)
    const dots = el('g', { transform: `translate(0 ${r + 34})` });
    for (let i = 0; i < 3; i++) {
      dots.append(el('circle', {
        cx: (i - 1) * 9, r: 2.1,
        fill: i < n.magnitude ? (state === 'locked' ? '#5a6274' : GOLD) : 'rgba(255,255,255,0.15)',
      }));
    }
    g.append(dots);

    if (state !== 'locked') {
      g.style.cursor = 'pointer';
      g.addEventListener('click', () => onNodeClick(n));
      g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onNodeClick(n); } });
    } else {
      g.addEventListener('click', () => onNodeClick(n, true));
    }
    svg.append(g);
  }
}

/** Posição Y (px na página) do rótulo de uma era, para navegação. */
export function eraScrollY(svg, eraId) {
  const label = svg.querySelector(`#era-label-${eraId}`);
  if (!label) return 0;
  const rect = label.getBoundingClientRect();
  return rect.top + window.scrollY - 130;
}
