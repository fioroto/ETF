/* Injeta header, footer e fundo estrelado em todas as páginas.
   URLs sempre relativos — o site vive em /ETF/ no GitHub Pages. */

const NAV = [
  ['index.html', 'Início'],
  ['aprenda.html', 'Aprenda'],
  ['etfs.html', 'ETFs'],
  ['classes.html', 'Classes'],
  ['carteiras.html', 'Carteiras'],
  ['ciclos.html', 'Ciclos'],
];

function currentPage() {
  const file = location.pathname.split('/').pop();
  if (file === '' || file === 'index.html') return 'index.html';
  if (file === 'etf.html') return 'etfs.html'; // ficha pertence à seção ETFs
  return file;
}

function renderHeader() {
  const page = currentPage();
  const header = document.createElement('header');
  header.className = 'site-header';
  header.innerHTML = `
    <div class="container">
      <a class="brand" href="./index.html"><span class="star">✦</span> Atlas <em>ETF</em></a>
      <nav class="site-nav" aria-label="Navegação principal">
        ${NAV.map(([href, label]) =>
          `<a href="./${href}"${href === page ? ' aria-current="page"' : ''}>${label}</a>`
        ).join('')}
      </nav>
    </div>`;
  document.body.prepend(header);

  const stars = document.createElement('div');
  stars.className = 'sky-stars';
  stars.setAttribute('aria-hidden', 'true');
  document.body.prepend(stars);
}

function renderFooter() {
  const footer = document.createElement('footer');
  footer.className = 'site-footer';
  footer.innerHTML = `
    <div class="container">
      <div class="updated" id="footer-updated">Dados: carregando…</div>
      <div class="disclaimer">
        <strong>Atlas ETF</strong> é um portal educativo e informativo sobre ETFs listados na B3.
        Nada aqui é recomendação de investimento. Rentabilidade passada não garante resultados
        futuros. Dados de mercado obtidos de fontes públicas (Yahoo Finance, Banco Central do
        Brasil), atualizados automaticamente em dias úteis — podem conter atrasos ou erros.
      </div>
      <div>Feito com dados abertos · <a href="https://github.com/fioroto/ETF" rel="noopener">código-fonte no GitHub</a></div>
    </div>`;
  document.body.append(footer);

  import('./data.js').then(({ loadJson, fmtDate }) =>
    loadJson('summary.json').then((s) => {
      const el = document.getElementById('footer-updated');
      if (el && s && s.updatedAt) el.textContent = `Dados atualizados em ${fmtDate(s.updatedAt)}`;
      else if (el) el.textContent = 'Dados ainda não gerados — aguardando primeira atualização automática.';
    }).catch(() => {
      const el = document.getElementById('footer-updated');
      if (el) el.textContent = 'Dados ainda não gerados — aguardando primeira atualização automática.';
    })
  );
}

renderHeader();
renderFooter();
