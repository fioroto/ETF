/* Orquestrador da trilha: carrega o mapa, liga estado + render + sheet. */

import { loadJson } from '../data.js';
import { loadDone, saveDone, resetProgress, progressPct, patenteAtual, ecoAceso } from './estado.js';
import { renderMapa, eraScrollY } from './mapa.js';
import { initSheet, openSheet, showToast } from './sheet.js';

const $ = (s) => document.querySelector(s);

let trilha = null;
let done = loadDone();

function updateStatus() {
  const pct = progressPct(trilha.nos, done);
  $('#progress-fill').style.width = `${pct}%`;
  $('#progress-pct').textContent = `${pct}%`;
  $('#patente').textContent = patenteAtual(trilha.patentes, pct).titulo;
  return pct;
}

function rerender() {
  renderMapa($('#mapa-svg'), trilha, done, (no, locked) => openSheet(no, locked));
  return updateStatus();
}

function onConcluir(no) {
  const pctAntes = progressPct(trilha.nos, done);
  const patAntes = patenteAtual(trilha.patentes, pctAntes).titulo;
  done.add(no.id);
  saveDone(done);

  // ecos recém-completos deste nó
  const novos = trilha.ecos.filter((e) => e.entre.includes(no.id) && ecoAceso(e, done));
  const pct = rerender();
  const patDepois = patenteAtual(trilha.patentes, pct).titulo;

  if (pct === 100) {
    $('#fim-texto').textContent = trilha.conclusao;
    $('#overlay-fim').hidden = false;
  } else if (novos.length) {
    showToast(`🜂 Eco revelado: “${novos[0].frase}”`, 4200);
  } else if (patDepois !== patAntes) {
    showToast(`✦ Nova patente: ${patDepois}`, 3600);
  } else {
    showToast(`✦ ${no.titulo} acesa`);
  }
}

async function main() {
  trilha = await loadJson('trilha.json');
  initSheet({ trilha, get done() { return done; }, onConcluir });

  // nav de eras
  $('#era-nav').innerHTML = trilha.eras
    .map((e, i) => `<button data-era="${e.id}">${i + 1} · ${e.titulo}</button>`)
    .join('');
  $('#era-nav').addEventListener('click', (ev) => {
    const btn = ev.target.closest('button');
    if (btn) window.scrollTo({ top: eraScrollY($('#mapa-svg'), btn.dataset.era), behavior: 'smooth' });
  });
  $('#trilha-topbar').hidden = false;

  // intro (primeira visita)
  if (!done.size && !localStorage.getItem('trilha-intro-v1')) {
    $('#intro-titulo').textContent = trilha.intro.titulo;
    $('#intro-tese').textContent = trilha.intro.tese;
    $('#overlay-intro').hidden = false;
    $('#btn-comecar').addEventListener('click', () => {
      localStorage.setItem('trilha-intro-v1', '1');
      $('#overlay-intro').hidden = true;
    });
  }

  $('#btn-fechar-fim').addEventListener('click', () => { $('#overlay-fim').hidden = true; });
  $('#btn-reset').addEventListener('click', () => {
    if (confirm('Apagar todo o progresso da trilha neste navegador?')) {
      resetProgress();
      done = loadDone();
      rerender();
    }
  });

  rerender();
}

main();
