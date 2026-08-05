/* Ciclos de mercado: janelas históricas com comportamento por classe. */

import {
  loadMeta, loadBenchmarks, loadQuotes,
  fmtPctSigned, fmtMonth, signClass, toBase100, sliceMonthly, chainPctSeries,
} from './data.js';
import { themeDefaults, compareChart, renderLegend } from './charts.js';

const CDI_COLOR = '#b6becd';
const IBOV_COLOR = '#8891a1';

/* Tickers representativos de cada classe para os gráficos de ciclo. */
const REPRESENTANTES = ['BOVA11', 'SMAL11', 'IVVB11', 'IMAB11', 'GOLD11', 'HASH11'];

const CICLOS = [
  {
    id: 'recessao-2015',
    titulo: 'A recessão e a crise fiscal (2014–2016)',
    de: '2014-06', ate: '2016-12',
    texto: `Dois anos de PIB encolhendo, inflação de dois dígitos e Selic a 14,25%. A bolsa
      brasileira derreteu até o fundo de janeiro de 2016 — e então, com o impeachment precificado
      e os juros no teto, começou uma das maiores recuperações da história. Quem tinha dólar
      (via ETFs internacionais, recém-chegados à B3) atravessou quase sem sentir: o real saiu de
      R$ 2,20 para mais de R$ 4,00. O CDI, a 14% ao ano, pagava o investidor para esperar.`,
  },
  {
    id: 'covid-2020',
    titulo: 'O crash da COVID (2020)',
    de: '2019-12', ate: '2021-06',
    texto: `O choque mais rápido da história: o Ibovespa caiu ~45% em cinco semanas, com seis
      circuit breakers em março de 2020. E então a recuperação veio quase tão rápido — juros
      cortados a 2%, estímulos globais, bolsa de volta ao patamar anterior em meses. A lição
      clássica de ciclo: quem vendeu no pânico travou a perda; quem rebalanceou comprou barato.
      Os ETFs internacionais caíram menos (o dólar disparou) e se recuperaram primeiro.`,
  },
  {
    id: 'alta-selic-2021',
    titulo: 'O ciclo de alta da Selic (2021–2023)',
    de: '2021-02', ate: '2023-07',
    texto: `Para conter a inflação pós-pandemia, a Selic saiu de 2% para 13,75% em 17 meses — o
      aperto mais rápido em décadas. A gravidade voltou com força: small caps e títulos longos
      (IMA-B) sofreram, cripto viveu seu inverno, e o pós-fixado voltou a ser o porto seguro.
      É o ciclo que melhor mostra por que "renda fixa" oscila: o preço dos títulos longos cai
      quando o juro sobe, mesmo sem calote nenhum.`,
  },
  {
    id: 'ciclo-atual',
    titulo: 'O ciclo recente (2024–hoje)',
    de: '2024-01', ate: null,
    texto: `Juros reais brasileiros entre os mais altos do mundo, bolsa barata em múltiplos,
      dólar pressionado e o exterior puxado pela tecnologia. Este gráfico se atualiza sozinho
      com os dados do portal — o ciclo ainda está sendo escrito.`,
  },
];

function cicloCard(c) {
  return `
  <article class="card" id="${c.id}" style="margin-bottom:24px;">
    <p class="section-kicker">${fmtMonth(c.de)} → ${c.ate ? fmtMonth(c.ate) : 'hoje'}</p>
    <h2 style="margin:4px 0 10px;">${c.titulo}</h2>
    <p style="max-width:75ch;">${c.texto}</p>
    <div class="chart-box" style="margin-top:16px;"><canvas id="chart-${c.id}" role="img" aria-label="Comportamento das classes no ciclo: ${c.titulo}"></canvas></div>
    <div class="legend-row" id="legend-${c.id}"></div>
    <div class="filter-row" id="rets-${c.id}" style="margin-top:12px;"></div>
  </article>`;
}

async function main() {
  themeDefaults();
  const listEl = document.getElementById('ciclos-list');
  let meta;
  try { meta = await loadMeta(); } catch {
    listEl.innerHTML = '<div class="empty-state">Não foi possível carregar os metadados.</div>';
    return;
  }

  listEl.innerHTML = CICLOS.map(cicloCard).join('');

  const quotes = {};
  await Promise.all(REPRESENTANTES.map(async (t) => {
    try { quotes[t] = await loadQuotes(t); } catch { /* pode não existir ainda */ }
  }));
  let bench = null;
  try { bench = await loadBenchmarks(); } catch { /* opcional */ }

  for (const c of CICLOS) {
    const series = [];
    const badges = [];

    for (const t of REPRESENTANTES) {
      const monthly = quotes[t]?.monthly;
      if (!monthly) continue;
      const win = sliceMonthly(monthly, c.de, c.ate);
      // exige cobertura desde o início do ciclo (tolerância de 1 mês)
      if (win.length < 6 || win[0][0] > nextMonth(c.de)) continue;
      const etf = meta.etfs.find((e) => e.ticker === t);
      const cor = meta.classes[etf?.classe]?.cor || '#8891a1';
      series.push({ label: t, data: toBase100(win), color: cor, width: 2 });
      const total = win[win.length - 1][1] / win[0][1] - 1;
      badges.push({ label: t, total, cor });
    }

    // Benchmarks: IBOV para ciclos antigos (sem BOVA na lista o IBOV é a bolsa), CDI sempre
    if (bench?.ibov?.monthly && !series.some((s) => s.label === 'BOVA11')) {
      const win = sliceMonthly(bench.ibov.monthly, c.de, c.ate);
      if (win.length > 6) series.unshift({ label: 'Ibovespa', data: toBase100(win), color: IBOV_COLOR, width: 2 });
    }
    if (bench?.cdi?.monthlyPct) {
      const cdi = chainPctSeries(bench.cdi.monthlyPct, c.de, c.ate);
      if (cdi.length > 1) {
        series.push({ label: 'CDI', data: cdi, color: CDI_COLOR, dashed: true, width: 1.5 });
        badges.push({ label: 'CDI', total: cdi[cdi.length - 1][1] / 100 - 1, cor: CDI_COLOR });
      }
    }

    const canvas = document.getElementById(`chart-${c.id}`);
    if (!series.length) {
      canvas.closest('.chart-box').outerHTML = '<div class="empty-state">Dados históricos ainda não gerados para este ciclo.</div>';
      continue;
    }
    compareChart(canvas, series);
    renderLegend(document.getElementById(`legend-${c.id}`), series.map((s) => ({ label: s.label, color: s.color, dashed: s.dashed })));
    document.getElementById(`rets-${c.id}`).innerHTML = badges
      .sort((a, b) => b.total - a.total)
      .map((b) => `<span class="chip"><span class="dot" style="--dot:${b.cor}"></span>${b.label}: <span class="num ${signClass(b.total)}">&nbsp;${fmtPctSigned(b.total)}</span></span>`)
      .join('');
  }
}

function nextMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

main();
