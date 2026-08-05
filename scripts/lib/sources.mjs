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
      const body = await res.text();
      try {
        return JSON.parse(body);
      } catch {
        throw new Error(`resposta não-JSON: ${body.slice(0, 120).replace(/\s+/g, ' ')}`);
      }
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

/* O WAF do api.bcb.gov.br às vezes devolve uma página XHTML em vez de JSON
   (observado a partir de runners fora do Brasil). Tentamos variações de headers;
   se nada funcionar, quem chama decide o fallback. */
async function fetchJsonVariants(url) {
  const variants = [
    {},
    { Accept: 'application/json' },
    { 'User-Agent': UA, Accept: 'application/json' },
  ];
  let lastErr;
  for (const headers of variants) {
    try {
      const res = await fetch(url, { headers });
      const body = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return JSON.parse(body);
    } catch (e) {
      lastErr = e;
      await sleep(800);
    }
  }
  throw lastErr;
}

/** Série mensal do SGS/BCB → [["YYYY-MM", valorPct], ...].
    Códigos úteis: 4391 = CDI acumulado no mês (%), 433 = IPCA variação mensal (%).
    A API limita consultas longas, então buscamos em janelas e concatenamos. */
export async function fetchBcbMonthly(codigo, anoInicial = 2004) {
  const anoFinal = new Date().getUTCFullYear();
  const out = new Map();
  for (let a = anoInicial; a <= anoFinal; a += 9) {
    const fim = Math.min(a + 8, anoFinal);
    const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${codigo}/dados?formato=json` +
      `&dataInicial=01/01/${a}&dataFinal=31/12/${fim}`;
    let rows;
    try {
      rows = await fetchJsonVariants(url);
    } catch (e) {
      throw new Error(`SGS ${codigo} (${a}–${fim}): ${e.message.slice(0, 140)}`);
    }
    if (!Array.isArray(rows)) throw new Error(`SGS ${codigo} (${a}–${fim}): resposta não é lista`);
    for (const r of rows) {
      const [, mm, yyyy] = r.data.split('/'); // "01/08/2016"
      const v = Number(String(r.valor).replace(',', '.'));
      if (Number.isFinite(v)) out.set(`${yyyy}-${mm}`, v);
    }
    await sleep(300);
  }
  if (!out.size) throw new Error(`SGS ${codigo}: nenhum dado`);
  return [...out.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1));
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

const dedupSortMonthly = (rows) => [...new Map(rows).entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));

/** Sanidade de uma série mensal de juros (% ao mês): tamanho e atualidade. */
function serieRecente(rows, minLen = 120) {
  if (rows.length < minLen) return false;
  const last = rows[rows.length - 1][0];
  const cutoff = new Date();
  cutoff.setUTCMonth(cutoff.getUTCMonth() - 6);
  return last >= cutoff.toISOString().slice(0, 7);
}

/** CDI mensal por fontes alternativas quando o SGS/BCB está inacessível.
    Retorna { rows: [["YYYY-MM", pct]], fonte }. Ordem:
    1. ipeadata (OData aberto; BM12_TJOVER12 = Selic acumulada no mês — proxy do CDI, difere <0,1pp/ano)
    2. FRED (CSV público; IRSTCB01BRM156N = taxa imediata BR, % a.a. → convertida ao mês)
    3. brapi prime-rate (exige BRAPI_TOKEN) */
export async function fetchCdiFallback(anoInicial = 2004, brapiToken = '') {
  const falhas = [];

  for (const cod of ['BM12_TJOVER12', 'GM366_TJOVER366']) {
    try {
      const data = await fetchJson(`http://www.ipeadata.gov.br/api/odata4/ValoresSerie(SERCODIGO='${cod}')`);
      const rows = dedupSortMonthly(
        (data?.value || [])
          .map((r) => [String(r.VALDATA).slice(0, 7), Number(r.VALVALOR)])
          .filter(([ym, v]) => ym >= `${anoInicial}-01` && Number.isFinite(v) && v > -1 && v < 6)
      );
      if (serieRecente(rows)) return { rows, fonte: `ipeadata:${cod}` };
      falhas.push(`ipeadata:${cod}: ${rows.length} linhas/desatualizada`);
    } catch (e) {
      falhas.push(`ipeadata:${cod}: ${e.message.slice(0, 80)}`);
    }
  }

  try {
    const csv = await fetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id=IRSTCB01BRM156N');
    const rows = dedupSortMonthly(
      csv.trim().split('\n').slice(1)
        .map((l) => l.split(','))
        .map(([d, v]) => [String(d).slice(0, 7), Number(v)])
        .filter(([ym, v]) => ym >= `${anoInicial}-01` && Number.isFinite(v) && v > 0 && v < 60)
        .map(([ym, aa]) => [ym, Number(((Math.pow(1 + aa / 100, 1 / 12) - 1) * 100).toFixed(4))])
    );
    if (serieRecente(rows)) return { rows, fonte: 'fred:IRSTCB01BRM156N' };
    falhas.push(`fred: ${rows.length} linhas/desatualizada`);
  } catch (e) {
    falhas.push(`fred: ${e.message.slice(0, 80)}`);
  }

  if (brapiToken) {
    try {
      const data = await fetchJson(
        `https://brapi.dev/api/v2/prime-rate?country=brazil&historical=true&start=${anoInicial}-01-01&sortBy=date&sortOrder=asc&token=${brapiToken}`
      );
      const porMes = new Map();
      for (const r of data?.['prime-rate'] || []) {
        const ym = String(r.date).slice(0, 7).replace('/', '-');
        const aa = Number(r.value);
        if (Number.isFinite(aa)) porMes.set(ym, Number(((Math.pow(1 + aa / 100, 1 / 12) - 1) * 100).toFixed(4)));
      }
      const rows = dedupSortMonthly([...porMes.entries()]);
      if (serieRecente(rows, 24)) return { rows, fonte: 'brapi:prime-rate' };
      falhas.push(`brapi: ${rows.length} linhas/desatualizada`);
    } catch (e) {
      falhas.push(`brapi: ${e.message.slice(0, 80)}`);
    }
  }

  throw new Error(`nenhuma fonte de CDI funcionou — ${falhas.join(' | ')}`);
}

/** IPCA mensal pela API de agregados do IBGE (aberta, sem geo-bloqueio conhecido).
    Agregado 1737, variável 63 = IPCA variação mensal (%). */
export async function fetchIpcaIbge(anoInicial = 2004) {
  const fim = `${new Date().getUTCFullYear()}12`;
  const url = `https://servicodados.ibge.gov.br/api/v3/agregados/1737/periodos/${anoInicial}01-${fim}` +
    '/variaveis/63?localidades=N1[all]';
  const data = await fetchJson(url);
  const serie = data?.[0]?.resultados?.[0]?.series?.[0]?.serie;
  if (!serie) throw new Error('IBGE 1737/63: resposta inesperada');
  const out = [];
  for (const [period, val] of Object.entries(serie)) {
    const v = Number(String(val).replace(',', '.'));
    if (/^\d{6}$/.test(period) && Number.isFinite(v)) {
      out.push([`${period.slice(0, 4)}-${period.slice(4)}`, v]);
    }
  }
  if (!out.length) throw new Error('IBGE 1737/63: série vazia');
  return out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

export { sleep };
