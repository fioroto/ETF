/* Explorador: tabela ordenável com filtro por classe e busca. */

import { loadMeta, loadSummary, fmtPct, fmtPctSigned, fmtDate, signClass } from './data.js';

let rows = [];
let meta = null;
let sortKey = 'm12';
let sortDir = -1; // -1 desc, 1 asc
let activeClass = '';
let query = '';

const tbody = document.getElementById('etfs-tbody');

function getVal(row, key) {
  if (key === 'ticker') return row.ticker;
  if (key === 'taxaAdm') return row.taxaAdm;
  if (key === 'vol12m') return row.s?.vol12m;
  if (key === 'maxDrawdown') return row.s?.maxDrawdown;
  return row.s?.returns?.[key];
}

function render() {
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="9"><div class="empty-state">Os dados ainda não foram gerados — eles chegam com a primeira execução do workflow de atualização.</div></td></tr>';
    return;
  }
  const q = query.trim().toLowerCase();
  let view = rows.filter((r) =>
    (!activeClass || r.classe === activeClass) &&
    (!q || r.ticker.toLowerCase().includes(q) || r.nome.toLowerCase().includes(q)));

  view.sort((a, b) => {
    const va = getVal(a, sortKey);
    const vb = getVal(b, sortKey);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    return (va < vb ? -1 : va > vb ? 1 : 0) * sortDir;
  });

  tbody.innerHTML = view.map((r) => {
    const c = meta.classes[r.classe] || {};
    const s = r.s || {};
    const ret = s.returns || {};
    const stale = s.status === 'stale' ? ' <span class="stale-note" title="Última atualização falhou; exibindo dados anteriores.">◌</span>' : '';
    const cell = (v, signed = true) =>
      `<td class="num ${signed ? signClass(v) : ''}">${signed ? fmtPctSigned(v) : fmtPct(v)}</td>`;
    return `<tr>
      <td><a class="ticker" href="./etf.html?ticker=${r.ticker}">${r.ticker}</a>${stale}<br><small class="muted">${r.nome}</small></td>
      <td><span class="chip"><span class="dot" style="--dot:${c.cor}"></span>${c.nome || r.classe}</span></td>
      ${cell(ret.m12)}${cell(ret.ytd)}${cell(ret.m3)}${cell(ret.y5a)}
      <td class="num">${fmtPct(s.vol12m)}</td>
      <td class="num neg">${fmtPct(s.maxDrawdown)}</td>
      <td class="num">${r.taxaAdm != null ? String(r.taxaAdm).replace('.', ',') + '%' : '—'}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="9"><div class="empty-state">Nenhum ETF corresponde ao filtro.</div></td></tr>';
}

function bindSort() {
  document.querySelectorAll('th[data-sort]').forEach((th) => {
    th.addEventListener('click', () => {
      const key = th.dataset.sort;
      if (sortKey === key) sortDir *= -1;
      else { sortKey = key; sortDir = key === 'ticker' ? 1 : -1; }
      document.querySelectorAll('th[data-sort]').forEach((t) => t.removeAttribute('aria-sort'));
      th.setAttribute('aria-sort', sortDir === 1 ? 'ascending' : 'descending');
      render();
    });
  });
}

function bindFilters() {
  const box = document.getElementById('class-filters');
  const chips = Object.entries(meta.classes).map(([id, c]) =>
    `<button class="chip" aria-pressed="false" data-classe="${id}"><span class="dot" style="--dot:${c.cor}"></span>${c.nome}</button>`).join('');
  box.querySelector('.spacer').insertAdjacentHTML('beforebegin', chips);
  box.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button.chip');
    if (!btn) return;
    activeClass = btn.dataset.classe;
    box.querySelectorAll('button.chip').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    render();
  });
  document.getElementById('search-box').addEventListener('input', (ev) => {
    query = ev.target.value;
    render();
  });
}

async function main() {
  try {
    const [m, summary] = await Promise.all([loadMeta(), loadSummary()]);
    meta = m;
    rows = m.etfs.map((e) => ({ ...e, s: summary.etfs?.[e.ticker] }));
    const note = document.getElementById('table-note');
    note.textContent = `Fonte: Yahoo Finance (preços ajustados por proventos) · dados de ${fmtDate(summary.updatedAt)}. Retornos acima de 12 meses são anualizados. “—” indica histórico insuficiente.`;
  } catch {
    meta = { classes: {} };
    rows = [];
  }
  if (meta.etfs) bindFilters();
  bindSort();
  document.querySelector('th[data-sort="m12"]')?.setAttribute('aria-sort', 'descending');
  render();
}

main();
