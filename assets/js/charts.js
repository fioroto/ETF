/* Wrappers de Chart.js tematizados para o céu noturno.
   Chart.js (UMD, pinado) deve ser carregado antes via <script> nas páginas. */

import { fmtMonth } from './data.js';

const INK_2 = '#b6becd';
const INK_3 = '#8891a1';
const GRID = 'rgba(255,255,255,0.07)';
const SURFACE = '#101828';

export function themeDefaults() {
  const C = window.Chart;
  if (!C) return;
  C.defaults.color = INK_3;
  C.defaults.borderColor = GRID;
  C.defaults.font.family = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  C.defaults.font.size = 12;
  C.defaults.plugins.legend.display = false; // legendas próprias em HTML (.legend-row)
  C.defaults.plugins.tooltip.backgroundColor = '#17223a';
  C.defaults.plugins.tooltip.borderColor = 'rgba(255,255,255,0.12)';
  C.defaults.plugins.tooltip.borderWidth = 1;
  C.defaults.plugins.tooltip.titleColor = '#f3f5f9';
  C.defaults.plugins.tooltip.bodyColor = INK_2;
  C.defaults.plugins.tooltip.padding = 10;
  C.defaults.plugins.tooltip.displayColors = true;
  C.defaults.plugins.tooltip.boxWidth = 8;
  C.defaults.plugins.tooltip.boxHeight = 8;
  C.defaults.plugins.tooltip.usePointStyle = true;
  C.defaults.animation.duration = 400;
}

const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** Gráfico de linhas de séries mensais indexadas (base 100).
    series: [{ label, data: [["YYYY-MM", v], ...], color, dashed?, width? }] */
export function compareChart(canvas, series, { yLabel = 'Base 100' } = {}) {
  const labels = series.reduce((best, s) => (s.data.length > best.length ? s.data.map((d) => d[0]) : best), []);
  const datasets = series.map((s) => {
    const map = new Map(s.data);
    return {
      label: s.label,
      data: labels.map((ym) => map.get(ym) ?? null),
      borderColor: s.color,
      backgroundColor: s.color,
      borderWidth: s.width ?? 2,
      borderDash: s.dashed ? [5, 4] : undefined,
      pointRadius: 0,
      pointHoverRadius: 4,
      spanGaps: false,
      tension: 0.1,
    };
  });
  return new window.Chart(canvas, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        tooltip: {
          callbacks: {
            title: (items) => fmtMonth(items[0]?.label),
            label: (item) => ` ${item.dataset.label}: ${nf1.format(item.parsed.y)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            maxTicksLimit: 8,
            callback(value) { return fmtMonth(this.getLabelForValue(value)); },
          },
        },
        y: {
          title: { display: !!yLabel, text: yLabel, color: INK_3 },
          grid: { color: GRID },
          ticks: { callback: (v) => nf.format(v) },
        },
      },
    },
  });
}

/** Barras horizontais de retornos (%). rows: [{label, value, color}] */
export function returnsBarChart(canvas, rows, { pct = true } = {}) {
  return new window.Chart(canvas, {
    type: 'bar',
    data: {
      labels: rows.map((r) => r.label),
      datasets: [{
        data: rows.map((r) => (r.value == null ? null : r.value * (pct ? 100 : 1))),
        backgroundColor: rows.map((r) => r.color),
        borderRadius: 4,
        borderSkipped: false,
        barPercentage: 0.72,
        categoryPercentage: 0.82,
      }],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        tooltip: {
          callbacks: { label: (item) => ` ${nf1.format(item.parsed.x)}%` },
        },
      },
      scales: {
        x: { grid: { color: GRID }, ticks: { callback: (v) => `${nf.format(v)}%` } },
        y: { grid: { display: false }, ticks: { color: INK_2 } },
      },
    },
  });
}

/** Barra única empilhada de alocação (uma carteira). slices: [{label, value, color}] */
export function allocationBar(canvas, slices) {
  return new window.Chart(canvas, {
    type: 'bar',
    data: {
      labels: [''],
      datasets: slices.map((s) => ({
        label: s.label,
        data: [s.value],
        backgroundColor: s.color,
        borderColor: SURFACE,
        borderWidth: 2, // vão de 2px entre segmentos (spacer sobre a superfície)
        borderSkipped: false,
        borderRadius: 3,
      })),
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        tooltip: { callbacks: { label: (item) => ` ${item.dataset.label}: ${item.parsed.x}%` } },
      },
      scales: {
        x: { stacked: true, max: 100, grid: { display: false }, ticks: { callback: (v) => `${v}%` } },
        y: { stacked: true, grid: { display: false }, ticks: { display: false } },
      },
    },
  });
}

/** Área de drawdown (série mensal → % abaixo do pico histórico). */
export function drawdownChart(canvas, monthly, color = '#e66767') {
  let peak = -Infinity;
  const dd = monthly.map(([ym, v]) => {
    if (v > peak) peak = v;
    return [ym, (v / peak - 1) * 100];
  });
  return new window.Chart(canvas, {
    type: 'line',
    data: {
      labels: dd.map((d) => d[0]),
      datasets: [{
        data: dd.map((d) => d[1]),
        borderColor: color,
        backgroundColor: 'rgba(230,103,103,0.14)',
        fill: 'origin',
        borderWidth: 1.5,
        pointRadius: 0,
        pointHoverRadius: 4,
        tension: 0.1,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        tooltip: {
          callbacks: {
            title: (items) => fmtMonth(items[0]?.label),
            label: (item) => ` ${nf1.format(item.parsed.y)}% abaixo do pico`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { maxTicksLimit: 8, callback(v) { return fmtMonth(this.getLabelForValue(v)); } },
        },
        y: { max: 0, grid: { color: GRID }, ticks: { callback: (v) => `${nf.format(v)}%` } },
      },
    },
  });
}

/** Legenda HTML própria (identidade nunca só pela cor — rótulo textual sempre). */
export function renderLegend(el, items) {
  el.innerHTML = items
    .map((i) => `<span class="key"><span class="swatch" style="--sw:${i.color}${i.dashed ? ';height:0;border-top:2px dashed ' + i.color + ';background:transparent' : ''}"></span>${i.label}</span>`)
    .join('');
}
