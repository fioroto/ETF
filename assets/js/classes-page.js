/* Página de classes: narrativa dor→mecanismo por classe + ETFs com dados ao vivo. */

import { loadMeta, loadSummary, fmtPct, fmtPctSigned, signClass } from './data.js';

/* Conteúdo editorial por classe: a dor que a originou, o mecanismo e o alerta (✦3). */
const NARRATIVA = {
  'renda-variavel-br': {
    dor: 'Você entendeu que precisa ser sócio de empresas para o patrimônio crescer de verdade — mas escolher ações uma a uma exige tempo, estômago e uma taxa de acerto que nem profissionais sustentam.',
    mecanismo: 'Os ETFs amplos de bolsa compram o mercado inteiro de uma vez: o Ibovespa (BOVA11, BOVV11), as 50 mais líquidas (PIBB11), as pequenas (SMAL11) ou as boas pagadoras (DIVO11). Você deixa de apostar em empresas e passa a apostar no país.',
    alerta: 'O retorno de longo prazo da bolsa brasileira disputa cabeça a cabeça com o CDI em várias janelas — o prêmio de risco aqui é irregular. É o argumento mais forte para não parar nesta classe.'
  },
  setoriais: {
    dor: 'Com o mercado inteiro na carteira, surge a vontade de inclinar: "bancos lucram em qualquer cenário", "o mundo vai precisar de minério". Comprar o índice todo dilui a tese; escolher ações uma a uma traz de volta o problema original.',
    mecanismo: 'ETFs setoriais e temáticos recortam a fatia desejada: financeiro (FIND11), materiais básicos (MATB11), governança (GOVE11), sustentabilidade (ISUS11). A tese vira um ticker — diversificado dentro do recorte, concentrado fora dele.',
    alerta: 'Inclinação é aposta: se o setor decepcionar, não há outras indústrias na cesta para compensar. Use como tempero da carteira, não como prato principal.'
  },
  'renda-fixa': {
    dor: 'A parte estável da carteira estava em poupança, CDBs e Tesouro Direto — cada um com vencimento, come-cotas ou carência próprios. Faltava um jeito de comprar renda fixa diversificada com a mesma simplicidade de uma ação.',
    mecanismo: 'ETFs de renda fixa empacotam cestas de títulos: Tesouro Selic para o caixa (LFTS11, LFTB11), Tesouro IPCA+ para juro real (IMAB11, B5P211, IB5M11), prefixados (IRFM11) e crédito privado (DEBB11). Sem vencimento, sem come-cotas, negociados no pregão.',
    alerta: 'A quebra de mito da classe: "renda fixa" fixa é só a regra do título — o preço no meio do caminho oscila. Quando o juro sobe, títulos longos caem (marcação a mercado). O IMAB11 já teve quedas de dois dígitos sem nenhum calote envolvido.'
  },
  commodities: {
    dor: 'Ações dependem de lucros; títulos, de juros e crédito. Em crises agudas — guerra, inflação descontrolada, pânico — os dois caem juntos. Faltava na carteira algo que não dependesse de promessa de ninguém.',
    mecanismo: 'ETFs de commodities dão acesso a ativos reais: o GOLD11 replica o preço do ouro em reais, somando a variação do metal com a do dólar — dupla proteção nos piores dias do Brasil.',
    alerta: 'Ouro não rende nada por si (nem cupom, nem dividendo): passa décadas de lado e brilha em surtos. Faz sentido pequeno e permanente, não grande e ocasional.'
  },
  cripto: {
    dor: 'Você queria exposição a Bitcoin e criptoativos, mas o caminho direto exigia corretora estrangeira, carteira digital, chave privada — e um erro operacional pode custar tudo.',
    mecanismo: 'Os ETFs de cripto da B3 (HASH11 para a cesta, QBTC11 e BITH11 para Bitcoin puro) colocam o ativo dentro da estrutura regulada de um fundo de índice: compra e venda no home broker, custódia institucional, IR de renda variável.',
    alerta: 'A conveniência não doma o ativo: quedas de 70% fazem parte do histórico da classe. Posição pequena o suficiente para você não vender no fundo.'
  },
  internacional: {
    dor: 'Carteira pronta — e 100% dependente do Brasil: mesmas empresas, mesma moeda, mesmo governo. Uma crise local atinge seu emprego, seus imóveis e seus investimentos ao mesmo tempo.',
    mecanismo: 'ETFs internacionais listados na B3 compram o exterior em reais: S&P 500 (IVVB11), o mundo inteiro (WRLD11), tecnologia (NASD11), China (XINA11). Dois motores em um: o índice lá fora e o dólar aqui dentro — que costuma subir justamente quando o Brasil apanha.',
    alerta: 'O câmbio amortece crises locais mas adiciona ruído: o índice pode subir lá fora e o ETF cair aqui porque o real se valorizou. No longo prazo os dois motores somam; no curto, qualquer um domina.'
  }
};

async function main() {
  const root = document.getElementById('classes-sections');
  let meta, summary = { etfs: {} };
  try { meta = await loadMeta(); } catch {
    root.innerHTML = '<div class="empty-state">Não foi possível carregar os metadados.</div>';
    return;
  }
  try { summary = await loadSummary(); } catch { /* página funciona sem dados live */ }

  root.innerHTML = Object.entries(meta.classes).map(([id, c]) => {
    const n = NARRATIVA[id] || {};
    const members = meta.etfs.filter((e) => e.classe === id);
    const rows = members.map((e) => {
      const s = summary.etfs?.[e.ticker];
      const r12 = s?.returns?.m12;
      return `<tr>
        <td><a class="ticker" href="./etf.html?ticker=${e.ticker}">${e.ticker}</a><br><small class="muted">${e.nome}</small></td>
        <td><small class="muted">${e.indice}</small></td>
        <td class="num ${signClass(r12)}">${fmtPctSigned(r12)}</td>
        <td class="num">${fmtPct(s?.vol12m)}</td>
        <td class="num">${String(e.taxaAdm).replace('.', ',')}%</td>
      </tr>`;
    }).join('');
    return `
    <article class="card" id="${id}" style="margin-bottom:24px; border-top: 3px solid ${c.cor};">
      <p class="section-kicker" style="color:${c.cor};">${c.nome}</p>
      <div class="prose" style="margin-top:6px;">
        <p><strong>A dor.</strong> ${n.dor || ''}</p>
        <p><strong>O mecanismo.</strong> ${n.mecanismo || ''}</p>
        <div class="callout" style="border-left-color:${c.cor}; background: color-mix(in srgb, ${c.cor} 10%, transparent);">
          <span class="label" style="color:${c.cor};">O que quase todo mundo descobre tarde</span>
          ${n.alerta || ''}
        </div>
      </div>
      <div class="table-wrap" style="margin-top:14px;">
        <table class="data">
          <thead><tr><th>ETF</th><th>Índice</th><th>12 m</th><th>Vol 12 m</th><th>Taxa a.a.</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </article>`;
  }).join('');

  // rolagem para âncora após render dinâmico
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
}

main();
