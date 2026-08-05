/* Bottom sheet do nó: template do método (problema → mecanismo → destrava),
   visual/interativo, verificação como portão do "acender", filhos e ecos. */

import { ecoAceso } from './estado.js';

const $ = (sel, root = document) => root.querySelector(sel);

let ctx = null; // { trilha, done, onConcluir }
let atual = null;

export function initSheet(context) {
  ctx = context;
  $('#sheet-backdrop').addEventListener('click', closeSheet);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') closeSheet(); });
}

export function closeSheet() {
  $('#sheet').classList.remove('open');
  $('#sheet-backdrop').classList.remove('open');
  atual = null;
}

export function showToast(msg, ms = 3200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), ms);
}

/* ---------- Visuais interativos ---------- */

const INTERATIVOS = {
  'taxa-adm': {
    titulo: 'O custo composto, ao vivo',
    render(box) {
      box.innerHTML = `
        <label class="iv-label">Prazo: <strong><span id="iv-anos">30</span> anos</strong>
          <input type="range" id="iv-slider" min="1" max="40" value="30" step="1"></label>
        <div class="iv-bars">
          <div class="iv-bar-row"><span>Taxa 0,1% a.a.</span><div class="iv-bar"><div id="iv-b1" class="iv-fill" style="background:#0ca30c;"></div></div><strong id="iv-v1" class="num"></strong></div>
          <div class="iv-bar-row"><span>Taxa 1,0% a.a.</span><div class="iv-bar"><div id="iv-b2" class="iv-fill" style="background:#e66767;"></div></div><strong id="iv-v2" class="num"></strong></div>
        </div>
        <p class="iv-note">R$ 10 mil crescendo 9% a.a. antes de custos. A diferença é só a taxa — composta.</p>`;
      const upd = () => {
        const anos = +$('#iv-slider', box).value;
        $('#iv-anos', box).textContent = anos;
        const v1 = 10000 * Math.pow(1.09 * (1 - 0.001), anos);
        const v2 = 10000 * Math.pow(1.09 * (1 - 0.010), anos);
        const max = v1;
        $('#iv-b1', box).style.width = '100%';
        $('#iv-b2', box).style.width = `${(100 * v2 / max).toFixed(1)}%`;
        const brl = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
        $('#iv-v1', box).textContent = brl(v1);
        $('#iv-v2', box).textContent = brl(v2);
      };
      $('#iv-slider', box).addEventListener('input', upd);
      upd();
    },
  },
  diversificacao: {
    titulo: 'Quantas moedas bastam?',
    render(box) {
      box.innerHTML = `
        <label class="iv-label">Ativos independentes na cesta: <strong><span id="iv-n">1</span></strong>
          <input type="range" id="iv-slider" min="1" max="50" value="1" step="1"></label>
        <div class="iv-bar-row"><span>Risco específico restante</span><div class="iv-bar"><div id="iv-b1" class="iv-fill" style="background:#d95926;"></div></div><strong id="iv-v1" class="num"></strong></div>
        <p class="iv-note">O risco específico encolhe com ~1/√N: cai rápido nas primeiras dezenas, devagar depois. O risco de mercado (não mostrado) nunca some — é o que remunera.</p>`;
      const upd = () => {
        const n = +$('#iv-slider', box).value;
        $('#iv-n', box).textContent = n;
        const rest = 100 / Math.sqrt(n);
        $('#iv-b1', box).style.width = `${rest.toFixed(1)}%`;
        $('#iv-v1', box).textContent = `${rest.toFixed(0)}%`;
      };
      $('#iv-slider', box).addEventListener('input', upd);
      upd();
    },
  },
  'gangorra-juros': {
    titulo: 'A gangorra: juro × preço do título',
    render(box) {
      box.innerHTML = `
        <label class="iv-label">Movimento do juro: <strong><span id="iv-dj">+2,0</span> pontos</strong>
          <input type="range" id="iv-slider" min="-3" max="3" value="2" step="0.5"></label>
        <div class="iv-bars">
          <div class="iv-bar-row"><span>Título curto (2 anos)</span><div class="iv-bar iv-bar-center"><div id="iv-b1" class="iv-fill"></div></div><strong id="iv-v1" class="num"></strong></div>
          <div class="iv-bar-row"><span>Título longo (10 anos)</span><div class="iv-bar iv-bar-center"><div id="iv-b2" class="iv-fill"></div></div><strong id="iv-v2" class="num"></strong></div>
        </div>
        <p class="iv-note">Aproximação: variação de preço ≈ −prazo × variação do juro. O braço longo da gangorra balança 5× mais.</p>`;
      const upd = () => {
        const dj = +$('#iv-slider', box).value;
        $('#iv-dj', box).textContent = (dj > 0 ? '+' : '') + dj.toFixed(1).replace('.', ',');
        for (const [id, dur] of [['1', 2], ['2', 10]]) {
          const dp = -dur * dj;
          const bar = $(`#iv-b${id}`, box);
          const half = Math.min(Math.abs(dp) * 1.6, 50);
          bar.style.width = `${half}%`;
          bar.style.marginLeft = dp < 0 ? `${50 - half}%` : '50%';
          bar.style.background = dp < 0 ? '#e66767' : '#0ca30c';
          $(`#iv-v${id}`, box).textContent = `${dp > 0 ? '+' : ''}${dp.toFixed(0)}%`;
        }
      };
      $('#iv-slider', box).addEventListener('input', upd);
      upd();
    },
  },
  correlacao: {
    titulo: 'Duas ondas, um barco',
    render(box) {
      box.innerHTML = `
        <div class="iv-toggle-row" role="group" aria-label="Correlação entre os dois ativos">
          <button class="chip" data-c="1">Caem juntos (+1)</button>
          <button class="chip" data-c="0" aria-pressed="true">Independentes (0)</button>
          <button class="chip" data-c="-1">Opostos (−1)</button>
        </div>
        <div class="iv-bar-row"><span>Balanço da carteira 50/50</span><div class="iv-bar"><div id="iv-b1" class="iv-fill" style="background:#3987e5;"></div></div><strong id="iv-v1" class="num"></strong></div>
        <p class="iv-note">Dois ativos, cada um balançando 20%. O balanço da mistura depende só da correlação: 20% se caem juntos, ~14% se independentes, 0% se perfeitamente opostos.</p>`;
      const upd = (c) => {
        const vol = Math.sqrt(0.25 * 0.04 + 0.25 * 0.04 + 2 * 0.25 * c * 0.04) * 100;
        $('#iv-b1', box).style.width = `${vol * 4}%`;
        $('#iv-v1', box).textContent = `${vol.toFixed(0)}%`;
      };
      box.querySelectorAll('button.chip').forEach((b) => b.addEventListener('click', () => {
        box.querySelectorAll('button.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        upd(+b.dataset.c);
      }));
      upd(0);
    },
  },
};

/* ---------- Sheet ---------- */

export function openSheet(no, locked = false) {
  const { trilha, done } = ctx;
  atual = no;
  const era = trilha.eras.find((e) => e.id === no.era);
  const feito = done.has(no.id);

  if (locked) {
    const pais = no.pais.map((p) => trilha.nos.find((n) => n.id === p)?.titulo).filter(Boolean);
    showToast(`🔒 Acenda antes: ${pais.join(' e ')}`);
    return;
  }

  const filhos = trilha.nos.filter((n) => n.pais.includes(no.id));
  const ecosDoNo = trilha.ecos.filter((e) => e.entre.includes(no.id));

  $('#sheet-content').innerHTML = `
    <p class="section-kicker">${era ? era.titulo : ''} · ${'✦'.repeat(no.magnitude)}</p>
    <h2 style="margin:4px 0 14px;">${no.glifo} ${no.titulo}</h2>

    <div class="sheet-bloco">
      <h4>O problema</h4>
      <p>${no.problema}</p>
    </div>
    <div class="sheet-bloco">
      <h4>Como se resolve</h4>
      <p>${no.mecanismo}</p>
    </div>
    <div class="sheet-visual">
      <span class="label">Para guardar na retina</span>
      ${no.visual}
    </div>
    ${no.interativo && INTERATIVOS[no.interativo] ? `
      <div class="sheet-interativo" id="interativo-box">
        <h4>${INTERATIVOS[no.interativo].titulo}</h4>
        <div id="interativo-body"></div>
      </div>` : ''}
    <div class="sheet-bloco sheet-destrava">
      <h4>O que isso destrava</h4>
      <p>${no.destrava}</p>
    </div>

    ${feito ? `
      <div class="sheet-feito">✦ Estrela acesa</div>
    ` : `
      <div class="sheet-verificacao" id="verificacao">
        <h4>Prove que entendeu <small class="muted">(é o que acende a estrela)</small></h4>
        <p class="verif-pergunta">${no.verificacao.pergunta}</p>
        <div class="verif-opcoes">
          ${no.verificacao.opcoes.map((o, i) => `<button class="verif-op" data-i="${i}">${o}</button>`).join('')}
        </div>
        <p class="verif-feedback" id="verif-feedback" role="status"></p>
      </div>
    `}

    ${filhos.length ? `
      <div class="sheet-links">
        <span class="label">Destrava</span>
        ${filhos.map((f) => `<span class="chip">${f.glifo} ${f.titulo}</span>`).join('')}
      </div>` : ''}
    ${ecosDoNo.length ? `
      <div class="sheet-links">
        <span class="label">Ecos</span>
        ${ecosDoNo.map((e) => {
          const outroId = e.entre.find((id) => id !== no.id);
          const outro = trilha.nos.find((n) => n.id === outroId);
          return ecoAceso(e, done)
            ? `<div class="eco eco-aceso">🜂 <em>“${e.frase}”</em> <small class="muted">· com ${outro?.titulo}</small></div>`
            : `<div class="eco">🜂 <small class="muted">eco adormecido — conversa com <strong>${outro?.titulo || '?'}</strong></small></div>`;
        }).join('')}
      </div>` : ''}
  `;

  if (no.interativo && INTERATIVOS[no.interativo]) {
    INTERATIVOS[no.interativo].render($('#interativo-body'));
  }

  if (!feito) {
    document.querySelectorAll('.verif-op').forEach((btn) => {
      btn.addEventListener('click', () => responder(+btn.dataset.i, btn));
    });
  }

  $('#sheet').classList.add('open');
  $('#sheet-backdrop').classList.add('open');
  $('#sheet').scrollTop = 0;
}

function responder(i, btn) {
  const no = atual;
  const fb = $('#verif-feedback');
  if (i === no.verificacao.correta) {
    btn.classList.add('certa');
    document.querySelectorAll('.verif-op').forEach((b) => (b.disabled = true));
    fb.innerHTML = `<strong class="pos">Exato.</strong> ${no.verificacao.explicacao}`;
    setTimeout(() => {
      closeSheet();
      ctx.onConcluir(no);
    }, 1600);
  } else {
    btn.classList.add('errada');
    btn.disabled = true;
    fb.textContent = 'Ainda não — releia o mecanismo acima e tente outra opção.';
  }
}
