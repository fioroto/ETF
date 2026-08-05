/* Carteiras modelo: alocação + backtest mensal com rebalanceamento. */

import {
  loadMeta, loadJson, loadBenchmarks, loadQuotes,
  fmtPct, fmtPctSigned, fmtMonth, signClass, chainPctSeries, sliceMonthly,
} from './data.js';
import { themeDefaults, compareChart, allocationBar, renderLegend } from './charts.js';

const GOLD = '#e8b84b';
const CDI_COLOR = '#b6becd';

/** Séries mensais dos constituintes → série da carteira (base 100, rebalanceada todo mês). */
function backtest(alocacao, quotesByTicker) {
  // Retornos mensais por ticker
  const retMaps = alocacao.map(({ ticker }) => {
    const m = quotesByTicker[ticker]?.monthly || [];
    const map = new Map();
    for (let i = 1; i < m.length; i++) map.set(m[i][0], m[i][1] / m[i - 1][1] - 1);
    return map;
  });
  if (retMaps.some((m) => !m.size)) return null;

  // Janela comum: todos os tickers precisam ter retorno no mês
  const first = retMaps.map((m) => [...m.keys()][0]).sort().pop();
  const last = retMaps.map((m) => [...m.keys()].pop()).sort()[0];
  const months = [...retMaps[0].keys()].filter((ym) => ym >= first && ym <= last);
  if (months.length < 12) return null;

  const weights = alocacao.map((a) => a.peso / 100);
  let acc = 100;
  const series = [];
  const rets = [];
  for (const ym of months) {
    let r = 0;
    for (let i = 0; i < weights.length; i++) {
      const ri = retMaps[i].get(ym);
      if (ri == null) { r = null; break; }
      r += weights[i] * ri;
    }
    if (r == null) continue;
    acc *= 1 + r;
    rets.push(r);
    series.push([ym, acc]);
  }
  if (series.length < 12) return null;

  const years = series.length / 12;
  const cagr = Math.pow(acc / 100, 1 / years) - 1;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const vol = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1)) * Math.sqrt(12);
  let peak = -Infinity; let mdd = 0;
  for (const [, v] of series) { if (v > peak) peak = v; mdd = Math.min(mdd, v / peak - 1); }

  return { series, cagr, vol, mdd, total: acc / 100 - 1, from: series[0][0], to: series[series.length - 1][0] };
}

function carteiraCard(c, meta) {
  const chips = c.alocacao.map(({ ticker, peso }) => {
    const etf = meta.etfs.find((e) => e.ticker === ticker);
    const cor = meta.classes[etf?.classe]?.cor || '#8891a1';
    return `<a class="chip" href="./etf.html?ticker=${ticker}" title="${etf?.nome || ''}"><span class="dot" style="--dot:${cor}"></span>${ticker} · ${peso}%</a>`;
  }).join('');
  return `
  <article class="card" id="carteira-${c.id}">
    <div class="card-title-row">
      <h3 style="font-size:1.3rem;">${c.nome} <span class="muted" style="font-family:var(--font-body);font-size:0.85rem;">· ${c.perfil}</span></h3>
    </div>
    <p style="max-width:70ch;">${c.resumo}</p>
    <div class="chart-box" style="height:64px;margin:14px 0 6px;"><canvas id="alloc-${c.id}" role="img" aria-label="Alocação da carteira ${c.nome}"></canvas></div>
    <div class="filter-row" style="margin:4px 0 14px;">${chips}</div>
    <div class="grid grid-4" id="stats-${c.id}"></div>
    <div class="chart-box" style="height:260px;margin-top:14px;"><canvas id="bt-${c.id}" role="img" aria-label="Backtest da carteira ${c.nome} contra o CDI"></canvas></div>
    <div class="legend-row" id="legend-${c.id}"></div>
    <details class="deeper" style="margin-top:14px;">
      <summary>Por que essa composição?</summary>
      <p style="margin-top:8px;">${c.racional}</p>
    </details>
  </article>`;
}

const stat = (label, value, sub = '', cls = '') =>
  `<div class="stat"><span class="label">${label}</span><span class="value" style="font-size:1.2rem;"><span class="${cls}">${value}</span></span><span class="sub">${sub}</span></div>`;

async function main() {
  themeDefaults();
  const listEl = document.getElementById('carteiras-list');
  let meta, data;
  try {
    [meta, data] = await Promise.all([loadMeta(), loadJson('carteiras.json')]);
  } catch {
    listEl.innerHTML = '<div class="empty-state">Não foi possível carregar as carteiras.</div>';
    return;
  }

  listEl.innerHTML = data.carteiras.map((c) => carteiraCard(c, meta)).join('');

  // Quotes necessários (união dos tickers)
  const tickers = [...new Set(data.carteiras.flatMap((c) => c.alocacao.map((a) => a.ticker)))];
  const quotesByTicker = {};
  await Promise.all(tickers.map(async (t) => {
    try { quotesByTicker[t] = await loadQuotes(t); } catch { /* fica ausente */ }
  }));
  let bench = null;
  try { bench = await loadBenchmarks(); } catch { /* opcional */ }

  for (const c of data.carteiras) {
    allocationBar(document.getElementById(`alloc-${c.id}`), c.alocacao.map(({ ticker, peso }) => {
      const etf = meta.etfs.find((e) => e.ticker === ticker);
      return { label: ticker, value: peso, color: meta.classes[etf?.classe]?.cor || '#8891a1' };
    }));

    const bt = backtest(c.alocacao, quotesByTicker);
    const statsEl = document.getElementById(`stats-${c.id}`);
    if (!bt) {
      statsEl.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">Backtest indisponível — os dados históricos ainda não foram gerados.</div>';
      continue;
    }
    const cdiWindow = bench?.cdi?.monthlyPct
      ? chainPctSeries(sliceMonthly(bench.cdi.monthlyPct, bt.from, bt.to))
      : [];
    let cdiCagr = null;
    if (cdiWindow.length > 12) {
      cdiCagr = Math.pow(cdiWindow[cdiWindow.length - 1][1] / 100, 12 / cdiWindow.length) - 1;
    }

    statsEl.innerHTML = [
      stat('Retorno (a.a.)', fmtPctSigned(bt.cagr), `desde ${fmtMonth(bt.from)}`, signClass(bt.cagr)),
      stat('CDI no período (a.a.)', cdiCagr != null ? fmtPct(cdiCagr) : '—', 'a régua do custo de oportunidade'),
      stat('Volatilidade', fmtPct(bt.vol), 'anualizada'),
      stat('Queda máxima', fmtPct(bt.mdd), 'pico ao vale no período', 'neg'),
    ].join('');

    const series = [{ label: c.nome, data: bt.series, color: GOLD, width: 2.5 }];
    if (cdiWindow.length > 1) series.push({ label: 'CDI', data: cdiWindow, color: CDI_COLOR, dashed: true, width: 1.5 });
    compareChart(document.getElementById(`bt-${c.id}`), series);
    renderLegend(document.getElementById(`legend-${c.id}`), series.map((s) => ({ label: s.label, color: s.color, dashed: s.dashed })));
  }
}

main();
