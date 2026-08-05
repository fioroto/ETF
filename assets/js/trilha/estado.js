/* Estado da trilha: progresso em localStorage + fog-of-war. */

const KEY = 'trilha-progress-v1';

export function loadDone() {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); }
  catch { return new Set(); }
}

export function saveDone(done) {
  localStorage.setItem(KEY, JSON.stringify([...done]));
}

export function resetProgress() {
  localStorage.removeItem(KEY);
}

/** 'done' | 'available' | 'locked' — disponível quando TODOS os pais estão feitos. */
export function nodeState(no, done) {
  if (done.has(no.id)) return 'done';
  return no.pais.every((p) => done.has(p)) ? 'available' : 'locked';
}

export function progressPct(nos, done) {
  return Math.round((100 * [...done].filter((id) => nos.some((n) => n.id === id)).length) / nos.length);
}

export function patenteAtual(patentes, pct) {
  let atual = patentes[0];
  for (const p of patentes) if (pct >= p.pct) atual = p;
  return atual;
}

/** Ecos completos: ambos os lados feitos. */
export function ecoAceso(eco, done) {
  return done.has(eco.entre[0]) && done.has(eco.entre[1]);
}
