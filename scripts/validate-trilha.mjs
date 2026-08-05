/* Valida o grafo e a geometria da trilha (data/trilha.json):
   - DAG, ≤2 pais, todos os nós alcançáveis a partir das raízes
   - verificações bem-formadas, ecos na faixa 0,3–0,5×
   - geometria: folga aresta×nó ≥ 6px por amostragem de bezier
   Uso: node scripts/validate-trilha.mjs */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { edgeControlPoints, edgeNodeClearance, nodeRadius } from '../assets/js/trilha/geometry.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const trilha = JSON.parse(await readFile(path.join(ROOT, 'data', 'trilha.json'), 'utf8'));

const nos = trilha.nos;
const byId = new Map(nos.map((n) => [n.id, n]));
const errors = [];
const warns = [];

// --- Grafo ---
const eraIds = new Set(trilha.eras.map((e) => e.id));
for (const n of nos) {
  if (!eraIds.has(n.era)) errors.push(`${n.id}: era desconhecida "${n.era}"`);
  if (n.pais.length > 2) errors.push(`${n.id}: ${n.pais.length} pais (máx. 2)`);
  for (const p of n.pais) {
    if (!byId.has(p)) errors.push(`${n.id}: pai inexistente "${p}"`);
    else if (byId.get(p).pos.y >= n.pos.y) errors.push(`${n.id}: pai "${p}" não está acima no layout`);
  }
  const v = n.verificacao;
  if (!v || !Array.isArray(v.opcoes) || v.opcoes.length < 2 || v.correta == null || !v.opcoes[v.correta]) {
    errors.push(`${n.id}: verificação malformada`);
  }
}

// ciclos + alcançabilidade
const roots = nos.filter((n) => !n.pais.length).map((n) => n.id);
if (!roots.length || roots.length > 3) errors.push(`raízes: ${roots.length} (esperado 1–3)`);
const reach = new Set(roots);
let grew = true;
while (grew) {
  grew = false;
  for (const n of nos) {
    if (!reach.has(n.id) && n.pais.every((p) => reach.has(p))) { reach.add(n.id); grew = true; }
  }
}
for (const n of nos) if (!reach.has(n.id)) errors.push(`${n.id}: inalcançável a partir das raízes (ciclo ou pai órfão)`);

// ecos
const ratio = trilha.ecos.length / nos.length;
if (ratio < 0.3 || ratio > 0.5) warns.push(`ecos: ${trilha.ecos.length} para ${nos.length} nós (razão ${ratio.toFixed(2)}, alvo 0,3–0,5)`);
for (const e of trilha.ecos) {
  if (!byId.has(e.entre[0]) || !byId.has(e.entre[1])) errors.push(`eco ${e.entre.join('↔')}: nó inexistente`);
}

// --- Geometria ---
const MIN_CLEAR = 6;
for (const n of nos) {
  for (const paiId of n.pais) {
    const pai = byId.get(paiId);
    if (!pai) continue;
    const edge = edgeControlPoints(pai, n, nodeRadius(pai, nos), nodeRadius(n, nos));
    for (const outro of nos) {
      if (outro.id === n.id || outro.id === paiId) continue;
      const clear = edgeNodeClearance(edge, outro, nodeRadius(outro, nos));
      if (clear < MIN_CLEAR) {
        errors.push(`aresta ${paiId}→${n.id} passa a ${clear.toFixed(1)}px de "${outro.id}" (mín. ${MIN_CLEAR}px)`);
      }
    }
  }
}

// distância mínima entre nós da mesma linha
for (let i = 0; i < nos.length; i++) {
  for (let j = i + 1; j < nos.length; j++) {
    const a = nos[i]; const b = nos[j];
    const d = Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y);
    const min = nodeRadius(a, nos) + nodeRadius(b, nos) + 12;
    if (d < min) errors.push(`nós "${a.id}" e "${b.id}" a ${d.toFixed(0)}px (mín. ${min}px)`);
  }
}

for (const w of warns) console.warn('⚠', w);
if (errors.length) {
  for (const e of errors) console.error('✗', e);
  process.exit(1);
}
console.log(`✓ trilha válida: ${nos.length} nós, ${trilha.ecos.length} ecos, ${trilha.eras.length} eras, geometria sem colisões.`);
