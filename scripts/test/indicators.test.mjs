import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  toDailySeries, toMonthly, lastDays, returnMonths, annualizedReturn,
  ytdReturn, vol12m, maxDrawdown, cagr, summarize,
} from '../lib/indicators.mjs';

/* Fixture: série mensal sintética de 25 meses, jan/2024 a jan/2026,
   crescendo 1% ao mês a partir de 100. */
function fixtureMonthly() {
  const out = [];
  let v = 100;
  for (let y = 2024; y <= 2026; y++) {
    for (let m = 1; m <= 12; m++) {
      if (y === 2026 && m > 1) break;
      out.push([`${y}-${String(m).padStart(2, '0')}`, Number(v.toFixed(6))]);
      v *= 1.01;
    }
  }
  return out;
}

test('toDailySeries converte timestamps, remove nulos e ordena', () => {
  // 2024-01-02 15:00 UTC e 2024-01-03 15:00 UTC
  const ts = [1704207600, 1704294000];
  const daily = toDailySeries(ts, [10.5, null]);
  assert.equal(daily.length, 1);
  assert.equal(daily[0][0], '2024-01-02');
  assert.equal(daily[0][1], 10.5);
});

test('toMonthly pega o último pregão de cada mês', () => {
  const daily = [
    ['2024-01-02', 10], ['2024-01-31', 11],
    ['2024-02-01', 12], ['2024-02-29', 13],
  ];
  assert.deepEqual(toMonthly(daily), [['2024-01', 11], ['2024-02', 13]]);
});

test('lastDays recorta janela relativa ao fim da série', () => {
  const daily = [['2024-01-01', 1], ['2024-06-01', 2], ['2024-12-31', 3]];
  const cut = lastDays(daily, 300);
  assert.equal(cut.length, 2); // 2024-01-01 fica fora da janela de 300 dias
  assert.equal(cut[0][0], '2024-06-01');
});

test('returnMonths: 1% ao mês composto', () => {
  const m = fixtureMonthly();
  assert.ok(Math.abs(returnMonths(m, 1) - 0.01) < 1e-6);
  assert.ok(Math.abs(returnMonths(m, 12) - (1.01 ** 12 - 1)) < 1e-4);
  assert.equal(returnMonths(m.slice(0, 3), 12), null); // histórico insuficiente
});

test('annualizedReturn de 24 meses a 1%/mês ≈ 12.68% a.a.', () => {
  const m = fixtureMonthly();
  assert.ok(Math.abs(annualizedReturn(m, 24) - (1.01 ** 12 - 1)) < 1e-4);
  assert.equal(annualizedReturn(m, 60), null);
});

test('ytdReturn usa dezembro do ano anterior como base', () => {
  const m = fixtureMonthly(); // termina em 2026-01
  const dez25 = m.find(([ym]) => ym === '2025-12')[1];
  const jan26 = m[m.length - 1][1];
  assert.ok(Math.abs(ytdReturn(m) - (jan26 / dez25 - 1)) < 1e-6);
  assert.equal(ytdReturn(m.slice(0, 11)), null); // sem dezembro anterior na série
});

test('vol12m de retornos constantes é zero', () => {
  assert.equal(vol12m(fixtureMonthly()), 0);
  assert.equal(vol12m(fixtureMonthly().slice(0, 12)), null);
});

test('maxDrawdown detecta a maior queda pico-vale', () => {
  const m = [['2024-01', 100], ['2024-02', 120], ['2024-03', 60], ['2024-04', 90], ['2024-05', 130]];
  assert.equal(maxDrawdown(m), -0.5); // 120 → 60
});

test('cagr da fixture ≈ 12.68% a.a.', () => {
  assert.ok(Math.abs(cagr(fixtureMonthly()) - (1.01 ** 12 - 1)) < 1e-4);
  assert.equal(cagr(fixtureMonthly().slice(0, 12)), null);
});

test('summarize devolve o pacote completo com nulls onde falta histórico', () => {
  const s = summarize(fixtureMonthly());
  assert.equal(s.returns.y5a, null);
  assert.equal(s.cagrDesde, '2024-01');
  assert.ok(s.returns.m12 > 0.12 && s.returns.m12 < 0.13);
  assert.equal(s.maxDrawdown, 0); // série sempre crescente: drawdown 0
});
