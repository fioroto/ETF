/* Carregamento de dados (JSONs gerados pelo pipeline) + formatadores pt-BR. */

const cache = new Map();

/** Carrega um JSON de data/ (caminho relativo à raiz do site), com cache em memória. */
export function loadJson(name) {
  if (cache.has(name)) return cache.get(name);
  const p = fetch(`./data/${name}`, { cache: 'no-cache' }).then((r) => {
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    return r.json();
  });
  cache.set(name, p);
  p.catch(() => cache.delete(name));
  return p;
}

export const loadMeta = () => loadJson('etfs-meta.json');
export const loadSummary = () => loadJson('summary.json');
export const loadBenchmarks = () => loadJson('benchmarks.json');
export const loadQuotes = (ticker) => loadJson(`quotes/${ticker}.json`);

/* ---------- Formatadores ---------- */
const nfPct = new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nfPct2 = new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nfBrl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const nfNum = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

/** 0.1234 → "12,3%" (fração decimal). null/undefined → "—". */
export const fmtPct = (v) => (v == null || Number.isNaN(v) ? '—' : nfPct.format(v));
export const fmtPct2 = (v) => (v == null || Number.isNaN(v) ? '—' : nfPct2.format(v));
/** Com sinal explícito: +12,3% / −4,1%. */
export const fmtPctSigned = (v) => {
  if (v == null || Number.isNaN(v)) return '—';
  const s = nfPct.format(Math.abs(v));
  return v >= 0 ? `+${s}` : `−${s}`;
};
export const fmtBrl = (v) => (v == null ? '—' : nfBrl.format(v));
export const fmtNum = (v) => (v == null ? '—' : nfNum.format(v));

/** Classe CSS semântica para um retorno. */
export const signClass = (v) => (v == null ? '' : v >= 0 ? 'pos' : 'neg');

/** "2026-08-04" ou ISO → "04/08/2026". */
export function fmtDate(iso) {
  if (!iso) return '—';
  if (iso.length === 7) return fmtMonth(iso); // "2011-10" → "out/2011"
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  return d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** "2020-03" → "mar/2020". */
export function fmtMonth(ym) {
  if (!ym) return '—';
  const [y, m] = ym.split('-').map(Number);
  return `${MESES[m - 1]}/${y}`;
}

/** Parâmetro da URL (ex.: ?ticker=BOVA11). */
export const queryParam = (k) => new URLSearchParams(location.search).get(k);

/* ---------- Helpers de séries ---------- */

/** Série mensal [["2016-08", 52.31], …] → índice base 100 a partir do 1º ponto. */
export function toBase100(monthly) {
  if (!monthly || !monthly.length) return [];
  const base = monthly[0][1];
  return monthly.map(([ym, v]) => [ym, (v / base) * 100]);
}

/** Recorta série mensal ao intervalo [fromYm, toYm] inclusivo. */
export function sliceMonthly(monthly, fromYm, toYm) {
  return (monthly || []).filter(([ym]) => (!fromYm || ym >= fromYm) && (!toYm || ym <= toYm));
}

/** Compõe série de índice a partir de retornos mensais em % (CDI/IPCA do BCB). */
export function chainPctSeries(monthlyPct, fromYm, toYm) {
  const rows = sliceMonthly(monthlyPct, fromYm, toYm);
  let acc = 100;
  return rows.map(([ym, pct]) => {
    acc *= 1 + pct / 100;
    return [ym, acc];
  });
}
