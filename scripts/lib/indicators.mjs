/* Funções puras de séries e indicadores — sem rede, testáveis offline.
   Convenções:
   - série mensal: [["YYYY-MM", close], ...] ordenada
   - série diária: [["YYYY-MM-DD", close], ...] ordenada
   - retornos como fração decimal (0.12 = 12%) */

/** Epoch (segundos) → "YYYY-MM-DD" no fuso de São Paulo. */
export function tsToDateBR(ts) {
  return new Date(ts * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

/** Yahoo chart (timestamps + valores, com buracos) → série diária limpa. */
export function toDailySeries(timestamps, values) {
  const out = [];
  for (let i = 0; i < timestamps.length; i++) {
    const v = values[i];
    if (v == null || !Number.isFinite(v) || v <= 0) continue;
    out.push([tsToDateBR(timestamps[i]), v]);
  }
  // dedup por data (Yahoo às vezes repete o pregão corrente): fica o último
  const map = new Map(out);
  return [...map.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

/** Série diária → mensal (fechamento do último pregão de cada mês). */
export function toMonthly(daily) {
  const map = new Map();
  for (const [date, v] of daily) map.set(date.slice(0, 7), v); // ordenado: o último do mês vence
  return [...map.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

/** Últimos N dias corridos da série diária (relativo à última data da própria série). */
export function lastDays(daily, days) {
  if (!daily.length) return [];
  const end = new Date(`${daily[daily.length - 1][0]}T12:00:00Z`);
  const cut = new Date(end.getTime() - days * 86400_000).toISOString().slice(0, 10);
  return daily.filter(([d]) => d >= cut);
}

const round = (v, p) => (v == null ? null : Number(v.toFixed(p)));

/** Retorno simples entre o último ponto e o ponto N meses atrás (null se não houver histórico). */
export function returnMonths(monthly, months) {
  const n = monthly.length;
  if (n < months + 1) return null;
  const last = monthly[n - 1][1];
  const prev = monthly[n - 1 - months][1];
  return round(last / prev - 1, 4);
}

/** Retorno anualizado no período de N meses. */
export function annualizedReturn(monthly, months) {
  const n = monthly.length;
  if (n < months + 1) return null;
  const total = monthly[n - 1][1] / monthly[n - 1 - months][1];
  return round(Math.pow(total, 12 / months) - 1, 4);
}

/** Retorno no ano corrente: último ponto vs. fechamento de dezembro do ano anterior. */
export function ytdReturn(monthly) {
  const n = monthly.length;
  if (!n) return null;
  const lastYm = monthly[n - 1][0];
  const dezAnterior = `${Number(lastYm.slice(0, 4)) - 1}-12`;
  const base = monthly.find(([ym]) => ym === dezAnterior);
  if (!base) return null;
  return round(monthly[n - 1][1] / base[1] - 1, 4);
}

/** Volatilidade anualizada dos últimos 12 retornos mensais (desvio-padrão amostral × √12). */
export function vol12m(monthly) {
  const n = monthly.length;
  if (n < 13) return null;
  const rets = [];
  for (let i = n - 12; i < n; i++) rets.push(monthly[i][1] / monthly[i - 1][1] - 1);
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const varc = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1);
  return round(Math.sqrt(varc) * Math.sqrt(12), 4);
}

/** Máximo drawdown da série mensal completa (fração negativa, ex.: -0.46). */
export function maxDrawdown(monthly) {
  if (monthly.length < 2) return null;
  let peak = -Infinity;
  let mdd = 0;
  for (const [, v] of monthly) {
    if (v > peak) peak = v;
    const dd = v / peak - 1;
    if (dd < mdd) mdd = dd;
  }
  return round(mdd, 4);
}

/** CAGR da série mensal inteira (exige ≥ 12 meses). */
export function cagr(monthly) {
  const n = monthly.length;
  if (n < 13) return null;
  const years = (n - 1) / 12;
  return round(Math.pow(monthly[n - 1][1] / monthly[0][1], 1 / years) - 1, 4);
}

/** Resumo de indicadores de um ETF a partir da série mensal. */
export function summarize(monthly) {
  return {
    returns: {
      m1: returnMonths(monthly, 1),
      m3: returnMonths(monthly, 3),
      m6: returnMonths(monthly, 6),
      m12: returnMonths(monthly, 12),
      ytd: ytdReturn(monthly),
      y3a: annualizedReturn(monthly, 36),
      y5a: annualizedReturn(monthly, 60),
    },
    vol12m: vol12m(monthly),
    maxDrawdown: maxDrawdown(monthly),
    cagr: cagr(monthly),
    cagrDesde: monthly.length ? monthly[0][0] : null,
  };
}

/** Arredonda preços de uma série para gravação compacta e determinística. */
export const roundSeries = (series, p = 4) => series.map(([k, v]) => [k, round(v, p)]);
