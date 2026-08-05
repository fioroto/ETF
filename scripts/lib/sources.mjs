/* Fontes de dados: Yahoo Finance (primária), brapi.dev (fallback opcional via
   BRAPI_TOKEN) e Banco Central (SGS) para CDI e IPCA. Sem dependências. */

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, { tries = 3, backoff = 1500 } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { fatal: true });
      return await res.json();
    } catch (e) {
      lastErr = e;
      if (e.fatal) break;
      await sleep(backoff * (i + 1));
    }
  }
  throw lastErr;
}

/** Série diária bruta {timestamps, values} de um símbolo Yahoo (ex.: "BOVA11.SA", "^BVSP"). */
export async function fetchYahoo(symbol, range = '10y') {
  const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d&events=div%2Csplit`;
  let data;
  try {
    data = await fetchJson(`https://query1.finance.yahoo.com${path}`);
  } catch {
    data = await fetchJson(`https://query2.finance.yahoo.com${path}`);
  }
  const result = data?.chart?.result?.[0];
  if (!result?.timestamp?.length) throw new Error(`${symbol}: resposta Yahoo sem timestamps`);
  const quote = result.indicators?.quote?.[0]?.close || [];
  const adj = result.indicators?.adjclose?.[0]?.adjclose || quote;
  return { timestamps: result.timestamp, values: adj.map((v, i) => v ?? quote[i] ?? null) };
}

/** Fallback brapi.dev (exige token). Normaliza para o mesmo formato do Yahoo. */
export async function fetchBrapi(ticker, token) {
  if (!token) throw new Error('BRAPI_TOKEN ausente');
  const url = `https://brapi.dev/api/quote/${encodeURIComponent(ticker)}?range=max&interval=1d&token=${token}`;
  const data = await fetchJson(url);
  const hist = data?.results?.[0]?.historicalDataPrice;
  if (!hist?.length) throw new Error(`${ticker}: resposta brapi sem histórico`);
  return {
    timestamps: hist.map((h) => h.date),
    values: hist.map((h) => h.adjustedClose ?? h.close ?? null),
  };
}

/** Série mensal do SGS/BCB → [["YYYY-MM", valorPct], ...].
    Códigos úteis: 4391 = CDI acumulado no mês (%), 433 = IPCA variação mensal (%). */
export async function fetchBcbMonthly(codigo, dataInicial = '01/01/2004') {
  const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${codigo}/dados?formato=json&dataInicial=${dataInicial}`;
  const rows = await fetchJson(url);
  if (!Array.isArray(rows) || !rows.length) throw new Error(`SGS ${codigo}: resposta vazia`);
  return rows
    .map((r) => {
      const [, mm, yyyy] = r.data.split('/'); // "01/08/2016"
      return [`${yyyy}-${mm}`, Number(String(r.valor).replace(',', '.'))];
    })
    .filter(([, v]) => Number.isFinite(v));
}

export { sleep };
