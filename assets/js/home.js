/* Home: estatísticas, destaques de 12 meses e cards por classe. */

import { loadMeta, loadSummary, fmtPctSigned, fmtDate, signClass } from './data.js';
import { themeDefaults, returnsBarChart } from './charts.js';

function statEl(i) {
  return document.querySelectorAll('#home-stats .stat')[i];
}

function setStat(i, value, sub, cls = '') {
  const el = statEl(i);
  if (!el) return;
  const v = el.querySelector('.value');
  const s = el.querySelector('.sub');
  v.textContent = value;
  v.classList.remove('skeleton');
  if (cls) v.classList.add(cls);
  s.textContent = sub;
  s.classList.remove('skeleton');
}

function fail() {
  document.querySelectorAll('#home-stats .skeleton').forEach((el) => {
    el.classList.remove('skeleton');
    el.textContent = '—';
  });
  document.getElementById('class-cards').innerHTML =
    '<div class="empty-state" style="grid-column:1/-1;">Os dados de mercado ainda não foram gerados. Eles chegam com a primeira execução do workflow de atualização.</div>';
}

async function main() {
  themeDefaults();
  let meta, summary;
  try {
    [meta, summary] = await Promise.all([loadMeta(), loadSummary()]);
  } catch {
    return fail();
  }
  const byTicker = summary.etfs || {};
  const rows = meta.etfs
    .map((e) => ({ ...e, s: byTicker[e.ticker] }))
    .filter((e) => e.s);

  if (!rows.length) return fail();

  const with12m = rows.filter((e) => e.s.returns?.m12 != null);
  const sorted = [...with12m].sort((a, b) => b.s.returns.m12 - a.s.returns.m12);
  const top = sorted.slice(0, 5);
  const bottom = sorted.slice(-5).reverse();
  const bova = byTicker.BOVA11;

  setStat(0, String(rows.length), 'em 6 classes de ativos');
  if (top[0]) setStat(1, `${fmtPctSigned(top[0].s.returns.m12)}`, top[0].ticker, 'pos');
  const worst = sorted[sorted.length - 1];
  if (worst) setStat(2, `${fmtPctSigned(worst.s.returns.m12)}`, worst.ticker, signClass(worst.s.returns.m12));
  if (bova?.returns?.m12 != null) setStat(3, fmtPctSigned(bova.returns.m12), `R$ ${bova.price?.toFixed(2).replace('.', ',')} em ${fmtDate(bova.priceDate)}`, signClass(bova.returns.m12));

  const note = document.getElementById('updated-note');
  if (note) note.textContent = `dados de ${fmtDate(summary.updatedAt)}`;

  const color = (e) => meta.classes[e.classe]?.cor || '#8891a1';
  returnsBarChart(document.getElementById('chart-top'),
    top.map((e) => ({ label: e.ticker, value: e.s.returns.m12, color: color(e) })));
  returnsBarChart(document.getElementById('chart-bottom'),
    bottom.map((e) => ({ label: e.ticker, value: e.s.returns.m12, color: color(e) })));

  // Cards por classe
  const cardsEl = document.getElementById('class-cards');
  cardsEl.innerHTML = Object.entries(meta.classes).map(([id, c]) => {
    const members = with12m.filter((e) => e.classe === id);
    const avg = members.length
      ? members.reduce((a, e) => a + e.s.returns.m12, 0) / members.length
      : null;
    return `
      <a class="card" href="./classes.html#${id}">
        <div class="card-title-row">
          <span class="chip"><span class="dot" style="--dot:${c.cor}"></span>${c.nome}</span>
          <span class="num ${signClass(avg)}">${fmtPctSigned(avg)}</span>
        </div>
        <p style="font-size:0.9rem;">${c.resumo || ''}</p>
        <p class="muted" style="font-size:0.82rem; margin-top:8px;">${members.length} ETF${members.length === 1 ? '' : 's'} no portal · média 12m</p>
      </a>`;
  }).join('');
}

main();
