# ✦ Atlas ETF — ETFs no Brasil

Portal educativo e informativo sobre ETFs listados na B3, feito para rodar 100% no
**GitHub Pages**, com dados de mercado atualizados automaticamente em dias úteis.

**Páginas**

| Página | O que tem |
|---|---|
| `index.html` | Visão geral do mercado + destaques de rentabilidade (dados ao vivo) |
| `aprenda.html` | Trilha interativa: 24 conceitos em um mapa estelar, do zero à carteira |
| `etfs.html` | Explorador: tabela comparável de 24 ETFs (retornos, vol, drawdown, taxa) |
| `etf.html?ticker=X` | Ficha do ETF: características + gráficos vs. Ibovespa e CDI |
| `classes.html` | As 6 classes explicadas pela dor que cada uma resolve |
| `carteiras.html` | Montagem de carteiras + 4 carteiras modelo com backtest real |
| `ciclos.html` | Comportamento das classes nos grandes ciclos (2015–16, COVID, Selic 2021–23) |

## Como publicar (uma vez)

1. **Repositório público** (ou plano GitHub pago): GitHub Pages não publica repositório
   privado no plano Free. Em *Settings → General → Danger Zone → Change visibility*.
2. **Ativar o Pages**: *Settings → Pages → Build and deployment → Source:*
   **GitHub Actions**.
3. Faça merge deste branch em `main` (o deploy roda a cada push em `main`).
4. O site fica em `https://<usuario>.github.io/ETF/`.

## Dados sempre atualizados

O workflow **`Atualizar dados`** (`.github/workflows/update-data.yml`) roda de segunda a
sexta às 19h (horário de Brasília, após o fechamento da B3):

1. `scripts/fetch-data.mjs` busca o histórico completo de cada ETF (Yahoo Finance,
   preços ajustados por proventos; fallback opcional [brapi.dev](https://brapi.dev) via
   secret `BRAPI_TOKEN`). CDI e IPCA vêm do SGS/Banco Central com fallbacks
   automáticos (ipeadata, IBGE, FRED) — o SGS bloqueia IPs de fora do Brasil, caso
   dos runners do GitHub; o arquivo `data/benchmarks.json` registra a fonte usada.
2. Calcula série mensal, retornos (1m/3m/6m/12m/ano/3a/5a), volatilidade 12m,
   drawdown máximo e CAGR, e grava `data/summary.json`, `data/quotes/*.json` e
   `data/benchmarks.json`.
3. Commita apenas se houver mudança e chama o deploy do Pages em seguida.

Se uma fonte falhar, os dados anteriores são preservados e marcados como
desatualizados — o site nunca quebra. Para rodar manualmente:
*Actions → Atualizar dados → Run workflow*.

## Estrutura

```
assets/           css, js (ES modules) e Chart.js vendorizado — sem build, sem CDN
data/             etfs-meta.json, carteiras.json, trilha.json (curados)
                  summary.json, benchmarks.json, quotes/ (gerados pelo workflow)
scripts/          fetch-data.mjs + lib/ (indicadores puros) + validadores
.github/workflows update-data.yml (cron) e deploy.yml (Pages)
```

## Desenvolvimento

```bash
# testes dos indicadores (offline, com fixtures)
node --test scripts/test/indicators.test.mjs

# validação do grafo/geometria da trilha
node scripts/validate-trilha.mjs

# servidor local
python3 -m http.server 8000
```

Para adicionar um ETF: inclua-o em `data/etfs-meta.json` (ticker, classe, índice,
gestora, taxa, descrição) — o pipeline e as páginas pegam o resto sozinhos.

## Avisos

Conteúdo educativo; **nada aqui é recomendação de investimento**. Dados de fontes
públicas (Yahoo Finance, Banco Central), podem conter erros ou atrasos. Rentabilidade
passada não garante resultados futuros.
