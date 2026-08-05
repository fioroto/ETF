/* Orquestrador do pipeline de dados.
   - Lê data/etfs-meta.json (fonte única de tickers)
   - Busca histórico de cada ETF (Yahoo → brapi fallback), calcula indicadores
   - Busca benchmarks: ^BVSP (Yahoo), CDI e IPCA (BCB/SGS)
   - Grava data/quotes/{TICKER}.json, data/summary.json, data/benchmarks.json
   Regras de resiliência: falha de um ticker preserva o arquivo anterior e marca
   "stale"; falha total termina com exit 0 sem alterar nada (o site nunca quebra). */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchYahoo, fetchBrapi, fetchBcbMonthly, fetchCdiFallback, fetchIpcaIbge, sleep } from './lib/sources.mjs';
import { toDailySeries, toMonthly, lastDays, summarize, roundSeries } from './lib/indicators.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const QUOTES = path.join(DATA, 'quotes');
const BRAPI_TOKEN = process.env.BRAPI_TOKEN || '';

const writeJson = (file, obj) => writeFile(file, JSON.stringify(obj) + '\n');

async function readJsonIfExists(file) {
  if (!existsSync(file)) return null;
  try { return JSON.parse(await readFile(file, 'utf8')); } catch { return null; }
}

async function fetchTicker(ticker) {
  try {
    return { raw: await fetchYahoo(`${ticker}.SA`, 'max'), source: 'yahoo' };
  } catch (e) {
    if (!BRAPI_TOKEN) throw e;
    return { raw: await fetchBrapi(ticker, BRAPI_TOKEN), source: 'brapi' };
  }
}

async function main() {
  const meta = JSON.parse(await readFile(path.join(DATA, 'etfs-meta.json'), 'utf8'));
  const prevSummary = (await readJsonIfExists(path.join(DATA, 'summary.json'))) || { etfs: {} };
  await mkdir(QUOTES, { recursive: true });

  const nowIso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const today = nowIso.slice(0, 10);
  const summaryEtfs = {};
  let okCount = 0;

  for (const etf of meta.etfs) {
    const t = etf.ticker;
    try {
      const { raw, source } = await fetchTicker(t);
      const daily = toDailySeries(raw.timestamps, raw.values);
      if (daily.length < 30) throw new Error(`${t}: série curta demais (${daily.length} pontos)`);
      const monthly = toMonthly(daily);
      const ind = summarize(monthly);

      await writeJson(path.join(QUOTES, `${t}.json`), {
        ticker: t,
        updatedAt: nowIso,
        source,
        currency: 'BRL',
        monthly: roundSeries(monthly),
        daily1y: roundSeries(lastDays(daily, 366)),
      });

      const last = daily[daily.length - 1];
      summaryEtfs[t] = {
        price: Number(last[1].toFixed(2)),
        priceDate: last[0],
        ...ind,
        status: 'ok',
        lastSuccess: today,
      };
      okCount++;
      console.log(`✓ ${t} (${source}, ${monthly.length} meses)`);
    } catch (e) {
      const prev = prevSummary.etfs?.[t];
      if (prev) {
        summaryEtfs[t] = { ...prev, status: 'stale' };
        console.warn(`⚠ ${t}: ${e.message} — mantendo dados de ${prev.lastSuccess || 'data anterior'}`);
      } else {
        console.warn(`✗ ${t}: ${e.message} — sem dados anteriores, ticker ficará ausente`);
      }
    }
    await sleep(500);
  }

  if (okCount === 0) {
    console.error('Nenhum ticker atualizado — mantendo todos os arquivos como estão (exit 0).');
    return;
  }

  await writeJson(path.join(DATA, 'summary.json'), { updatedAt: nowIso, etfs: summaryEtfs });

  // Benchmarks (best-effort: falha não derruba o pipeline)
  try {
    const prevBench = await readJsonIfExists(path.join(DATA, 'benchmarks.json'));
    const bench = { updatedAt: nowIso };
    try {
      const ibovRaw = await fetchYahoo('^BVSP', 'max');
      bench.ibov = { monthly: roundSeries(toMonthly(toDailySeries(ibovRaw.timestamps, ibovRaw.values)), 0) };
    } catch (e) {
      console.warn(`⚠ IBOV: ${e.message}`);
      if (prevBench?.ibov) bench.ibov = prevBench.ibov;
    }
    try {
      bench.cdi = { monthlyPct: await fetchBcbMonthly(4391), fonte: 'bcb:sgs4391' };
    } catch (e) {
      console.warn(`⚠ CDI/BCB: ${e.message} — tentando fontes alternativas`);
      try {
        const alt = await fetchCdiFallback(2004, BRAPI_TOKEN);
        bench.cdi = { monthlyPct: alt.rows, fonte: alt.fonte };
        console.log(`✓ CDI via ${alt.fonte} (${alt.rows.length} meses)`);
      } catch (e2) {
        console.warn(`⚠ CDI: ${e2.message}`);
        if (prevBench?.cdi) bench.cdi = prevBench.cdi;
      }
    }
    try {
      bench.ipca = { monthlyPct: await fetchBcbMonthly(433) };   // IPCA variação mensal (%)
    } catch (e) {
      console.warn(`⚠ IPCA/BCB: ${e.message} — tentando IBGE`);
      try {
        bench.ipca = { monthlyPct: await fetchIpcaIbge() };
      } catch (e2) {
        console.warn(`⚠ IPCA/IBGE: ${e2.message}`);
        if (prevBench?.ipca) bench.ipca = prevBench.ipca;
      }
    }
    if (bench.ibov || bench.cdi) await writeJson(path.join(DATA, 'benchmarks.json'), bench);
  } catch (e) {
    console.warn(`⚠ benchmarks: ${e.message}`);
  }

  console.log(`Concluído: ${okCount}/${meta.etfs.length} tickers atualizados.`);
}

main().catch((e) => {
  // Falha catastrófica (ex.: meta ilegível): não derrubar o workflow — nada foi alterado.
  console.error('Pipeline abortado:', e.message);
});
