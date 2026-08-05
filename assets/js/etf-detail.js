/* Ficha do ETF: características, indicadores e gráficos comparados. */

import {
  loadMeta, loadSummary, loadBenchmarks, loadQuotes, queryParam,
  fmtPct, fmtPctSigned, fmtBrl, fmtDate, fmtMonth, signClass,
  toBase100, sliceMonthly, chainPctSeries,
} from './data.js';
import { themeDefaults, compareChart, drawdownChart, returnsBarChart, renderLegend } from './charts.js';

const IBOV_COLOR = '#8891a1';
const CDI_COLOR = '#b6becd';

function notFound(msg) {
  document.getElementById('etf-main').innerHTML = `
    <section class="hero text-center">
      <h1>ETF <em>não encontrado</em></h1>
      <p class="lead" style="margin:16px auto 0;">${msg}</p>
      <div class="hero-actions" style="justify-content:center;"><a class="btn btn-gold" href="./etfs.html">Ver todos os ETFs</a></div>
    </section>`;
}

function stat(label, value, sub = '', cls = '') {
  return `<div class="stat"><span class="label">${label}</span><span class="value ${cls}">${value}</span>${sub ? `<span class="sub">${sub}</span>` : ''}</div>`;
}

async function main() {
  themeDefaults();
  const ticker = (queryParam('ticker') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!ticker) return notFound('Nenhum ticker informado. Use etf.html?ticker=BOVA11, por exemplo.');

  let meta;
  try { meta = await loadMeta(); } catch { return notFound('Não foi possível carregar os metadados.'); }
  const etf = meta.etfs.find((e) => e.ticker === ticker);
  if (!etf) return notFound(`O ticker ${ticker} não está entre os ETFs cobertos pelo portal.`);
  const classe = meta.classes[etf.classe] || {};

  document.title = `${ticker} — ${etf.nome} · Atlas ETF`;
  document.getElementById('etf-classe-kicker').textContent = classe.nome || 'ETF';
  document.getElementById('etf-title').innerHTML = `${ticker} <em style="font-size:0.6em;">${etf.nome}</em>`;
  document.getElementById('etf-desc').textContent = etf.descricao || '';
  document.getElementById('etf-facts').innerHTML = [
    `<span class="chip"><span class="dot" style="--dot:${classe.cor}"></span>${classe.nome}</span>`,
    `<span class="chip">Índice: ${etf.indice}</span>`,
    `<span class="chip">Gestora: ${etf.gestora}</span>`,
    `<span class="chip">Taxa: ${String(etf.taxaAdm).replace('.', ',')}% a.a.</span>`,
    etf.inicio ? `<span class="chip">Desde ${fmtDate(etf.inicio)}</span>` : '',
  ].join('');

  let summary, quotes;
  try {
    [summary, quotes] = await Promise.all([loadSummary(), loadQuotes(ticker)]);
  } catch {
    document.getElementById('etf-stats').innerHTML =
      '<div class="empty-state" style="grid-column:1/-1;">Dados de mercado ainda não gerados para este ETF.</div>';
    return;
  }
  const s = summary.etfs?.[ticker];
  const monthly = quotes.monthly || [];
  if (!s || monthly.length < 2) {
    document.getElementById('etf-stats').innerHTML =
      '<div class="empty-state" style="grid-column:1/-1;">Histórico insuficiente para exibir indicadores.</div>';
    return;
  }

  const r = s.returns || {};
  document.getElementById('etf-stats').innerHTML = [
    stat('Cota', fmtBrl(s.price), `em ${fmtDate(s.priceDate)}${s.status === 'stale' ? ' · desatualizado' : ''}`),
    stat('Retorno 12 meses', fmtPctSigned(r.m12), 'proventos reinvestidos', signClass(r.m12)),
    stat('Volatilidade 12 m', fmtPct(s.vol12m), 'anualizada'),
    stat('Queda máxima', fmtPct(s.maxDrawdown), 'pico ao vale, desde o início', 'neg'),
    stat('No ano', fmtPctSigned(r.ytd), '', signClass(r.ytd)),
    stat('3 anos (a.a.)', fmtPctSigned(r.y3a), '', signClass(r.y3a)),
    stat('5 anos (a.a.)', fmtPctSigned(r.y5a), '', signClass(r.y5a)),
    stat('Desde o início (a.a.)', fmtPctSigned(s.cagr), `desde ${fmtMonth(s.cagrDesde)}`, signClass(s.cagr)),
  ].join('');

  // Crescimento comparado (base 100) — janela = história do ETF
  const from = monthly[0][0];
  const series = [{ label: ticker, data: toBase100(monthly), color: classe.cor || '#3987e5', width: 2.5 }];
  try {
    const bench = await loadBenchmarks();
    if (bench.ibov?.monthly && ticker !== 'BOVA11') {
      const ibov = sliceMonthly(bench.ibov.monthly, from, null);
      if (ibov.length > 1) series.push({ label: 'Ibovespa', data: toBase100(ibov), color: IBOV_COLOR, dashed: true, width: 1.5 });
    }
    if (bench.cdi?.monthlyPct) {
      const cdi = chainPctSeries(bench.cdi.monthlyPct, from, null);
      if (cdi.length > 1) series.push({ label: 'CDI', data: cdi, color: CDI_COLOR, dashed: true, width: 1.5 });
    }
  } catch { /* benchmarks são opcionais */ }

  document.getElementById('growth-since').textContent = `· desde ${fmtMonth(from)}`;
  compareChart(document.getElementById('chart-growth'), series);
  renderLegend(document.getElementById('growth-legend'), series.map((x) => ({ label: x.label, color: x.color, dashed: x.dashed })));

  drawdownChart(document.getElementById('chart-dd'), monthly);

  const periods = [
    ['3 meses', r.m3], ['6 meses', r.m6], ['12 meses', r.m12],
    ['No ano', r.ytd], ['3 anos a.a.', r.y3a], ['5 anos a.a.', r.y5a],
  ].filter(([, v]) => v != null);
  returnsBarChart(document.getElementById('chart-returns'),
    periods.map(([label, v]) => ({ label, value: v, color: v >= 0 ? '#0ca30c' : '#e66767' })));

  // Tabela acessível (últimos 24 meses)
  const tb = document.querySelector('#monthly-table tbody');
  const last24 = monthly.slice(-25);
  tb.innerHTML = last24.slice(1).map(([ym, v], i) => {
    const prev = last24[i][1];
    const ret = v / prev - 1;
    return `<tr><td>${fmtMonth(ym)}</td><td class="num">${fmtBrl(v)}</td><td class="num ${signClass(ret)}">${fmtPctSigned(ret)}</td></tr>`;
  }).reverse().join('');
}

main();
