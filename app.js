/**
 * app.js v4
 * Navegação por abas, modo Simples/Avançado, regime previdenciário,
 * meta reversa, saúde financeira, QR com params, cenários, tema, vídeo YouTube.
 */

const AppState = {
  ipcaInfo: null, selicInfo: null,
  inflacaoModo: 'api', irModo: 'regressivo',
  produtoId: 'tesouro_selic', sexo: 'M',
  modoForm: 'simples', // 'simples' | 'avancado'
  regimeId: 'clt',
  ultimoResultado: null, ultimosParams: null, ultimaRetirada: null,
  chartAtivo: 'evolucao', qrGerado: false,
  cenarios: [],
};

/* ── Boot ────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', async () => {
  aplicarTemaInicial();
  carregarCenarios();
  inicializarNavegacao();
  inicializarUI();
  atualizarAnosBadge();
  atualizarHintTaxaMensal();
  atualizarRegimeInfo();
  preencherUrlParams();
  await carregarDadosBCB();
});

/* ── Navegação entre páginas ────────────────────────────────── */
function inicializarNavegacao() {
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.addEventListener('click', () => navegarPara(btn.dataset.page));
  });
  // Abre página pelo hash da URL
  const hash = window.location.hash.replace('#', '');
  if (hash && document.getElementById('page-' + hash)) navegarPara(hash);
}

function navegarPara(pagina) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(t => {
    t.classList.remove('active');
    t.setAttribute('aria-selected', 'false');
  });
  const pg = document.getElementById('page-' + pagina);
  const tb = document.querySelector(`.nav-tab[data-page="${pagina}"]`);
  if (pg) { pg.classList.add('active'); pg.setAttribute('tabindex', '0'); }
  if (tb) { tb.classList.add('active'); tb.setAttribute('aria-selected', 'true'); }
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (pagina === 'guia')  atualizarGuiaDados();
  if (pagina === 'video') inicializarQRApresentacao();
  // Anuncia mudança de página para leitores de tela
  const sr = document.getElementById('sr-live');
  const nomes = { simular:'Simulador de aposentadoria', guia:'Guia Aposentadoria no Brasil', inss:'Simulador INSS', video:'Como usar o simulador' };
  if (sr) sr.textContent = `Página: ${nomes[pagina] || pagina}`;
}

function atualizarGuiaDados() {
  if (AppState.selicInfo)
    document.getElementById('guia-selic').textContent =
      AppState.selicInfo.anualizado.toFixed(2).replace('.', ',') + '% a.a.';
  if (AppState.ipcaInfo)
    document.getElementById('guia-ipca').textContent =
      AppState.ipcaInfo.acumulado12m.toFixed(2).replace('.', ',') + '% a.a.';
  document.getElementById('guia-data').textContent = new Date().toLocaleDateString('pt-BR');
}

/* ── Tema ────────────────────────────────────────────────────── */
function aplicarTemaInicial() {
  if (localStorage.getItem('tema') === 'light') document.body.classList.add('light-mode');
  atualizarIconeTema();
}
function toggleTema() {
  document.body.classList.toggle('light-mode');
  localStorage.setItem('tema', document.body.classList.contains('light-mode') ? 'light' : 'dark');
  atualizarIconeTema();
  if (AppState.ultimoResultado) renderizarGrafico(AppState.chartAtivo, AppState.ultimoResultado);
  if (AppState.ultimaRetirada) renderizarGraficoRetirada(AppState.ultimaRetirada, AppState.ultimosParams.idadeAposentadoria);
}
function atualizarIconeTema() {
  const light = document.body.classList.contains('light-mode');
  document.getElementById('icon-moon').style.display = light ? 'none' : '';
  document.getElementById('icon-sun').style.display  = light ? '' : 'none';
}

/* ── UI Setup ────────────────────────────────────────────────── */
function inicializarUI() {
  document.getElementById('simulation-form').addEventListener('submit', aoSubmeter);

  // Modo simples/avançado
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-btn').forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-pressed', 'true');
      AppState.modoForm = btn.dataset.mode;
      document.getElementById('campos-avancados').style.display =
        AppState.modoForm === 'avancado' ? '' : 'none';
    });
  });

  // Regime
  document.getElementById('regime').addEventListener('change', e => {
    AppState.regimeId = e.target.value;
    atualizarRegimeInfo();
    aplicarIdadeMinima();
  });

  // Idades
  ['idade-atual', 'idade-apo'].forEach(id =>
    document.getElementById(id).addEventListener('input', atualizarAnosBadge));

  // Taxa
  document.getElementById('taxa-anual').addEventListener('input', () => {
    atualizarHintTaxaMensal();
    calcularMetaReversa();
  });
  document.getElementById('taxa-admin').addEventListener('input', atualizarHintTaxaMensal);

  // Meta reversa
  const metaInput = document.getElementById('meta-patrimonio');
  if (metaInput) metaInput.addEventListener('input', calcularMetaReversa);
  document.getElementById('aporte-mensal').addEventListener('input', calcularMetaReversa);

  // Toggles
  configurarToggle('inflacao-modo', val => {
    AppState.inflacaoModo = val;
    document.getElementById('inflacao-manual-field').style.display = val === 'manual' ? '' : 'none';
    document.getElementById('inflacao-api-info').style.display     = val === 'api'    ? '' : 'none';
  });
  configurarToggle('ir-modo', val => { AppState.irModo = val; });

  // Produto de investimento
  const produtoSel = document.getElementById('produto-invest');
  if (produtoSel) {
    produtoSel.addEventListener('change', e => {
      AppState.produtoId = e.target.value;
      atualizarProdutoInfo();
    });
  }

  // Sexo
  configurarToggle('sexo-toggle', val => { AppState.sexo = val; });

  // Referências rápidas
  document.getElementById('ref-selic').addEventListener('click', () => {
    if (AppState.selicInfo) {
      setTaxa(AppState.selicInfo.anualizado);
      // Para poupança, calcula rendimento real
      if (AppState.produtoId === 'poupanca') {
        const rendPoup = calcularRendimentoPoupanca(AppState.selicInfo.anualizado);
        setTaxa(rendPoup);
      }
    }
  });
  document.getElementById('ref-cdi').addEventListener('click', () => {
    if (AppState.selicInfo) setTaxa(Math.max(0, AppState.selicInfo.anualizado - 0.1));
  });
  document.getElementById('ref-conservador').addEventListener('click', () => setTaxa(8));

  // Chart tabs
  document.querySelectorAll('.chart-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.chart-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      AppState.chartAtivo = tab.dataset.chart;
      if (AppState.ultimoResultado) renderizarGrafico(AppState.chartAtivo, AppState.ultimoResultado);
    });
  });

  // Relatório
  document.getElementById('btn-copy-report').addEventListener('click', copiarRelatorio);
  document.getElementById('btn-exportar-pdf').addEventListener('click', () =>
    exportarPDF(AppState.ultimoResultado, AppState.ultimosParams));

  // Tema
  document.getElementById('btn-theme').addEventListener('click', toggleTema);

  // QR
  document.getElementById('btn-qr').addEventListener('click', abrirModalQR);
  document.getElementById('qr-close').addEventListener('click', fecharModalQR);
  document.getElementById('qr-modal').addEventListener('click', e => {
    if (e.target.id === 'qr-modal') fecharModalQR();
  });
  document.getElementById('btn-copy-url').addEventListener('click', copiarURL);

  // Cenários
  document.getElementById('btn-abrir-cenarios').addEventListener('click', () => {
    renderizarTabelaCenarios();
    document.getElementById('cenarios-modal').classList.add('open');
    document.body.style.overflow = 'hidden';
  });
  document.getElementById('cenarios-close').addEventListener('click', fecharModalCenarios);
  document.getElementById('cenarios-modal').addEventListener('click', e => {
    if (e.target.id === 'cenarios-modal') fecharModalCenarios();
  });
  document.getElementById('btn-salvar-cenario').addEventListener('click', adicionarCenario);
  document.getElementById('btn-limpar-cenarios').addEventListener('click', limparCenarios);

  // Carregar PDF
  inicializarCarregarPDF();
  document.getElementById('btn-carregar-pdf').addEventListener('click', () => {
    document.getElementById('input-carregar-pdf').click();
  });
  document.addEventListener('pdf-carregado', (e) => {
    preencherFormComParams(e.detail);
  });

  // Tooltips
  document.querySelectorAll('[data-tooltip]').forEach(el => {
    el.addEventListener('mouseenter', mostrarTooltip);
    el.addEventListener('mouseleave', esconderTooltip);
    el.addEventListener('mousemove',  moverTooltip);
  });
}

/* ── Helpers ─────────────────────────────────────────────────── */
function configurarToggle(id, cb) {
  document.querySelectorAll(`#${id} .toggle-btn`).forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll(`#${id} .toggle-btn`).forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-pressed', 'true');
      cb(btn.dataset.val);
    });
    // Suporte a teclado: Enter e Espaço ativam o botão
    btn.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); btn.click(); }
    });
  });
}
function setTaxa(v) {
  document.getElementById('taxa-anual').value = v.toFixed(2);
  atualizarHintTaxaMensal();
}
function atualizarAnosBadge() {
  const a = parseInt(document.getElementById('idade-atual').value) || 0;
  const b = parseInt(document.getElementById('idade-apo').value)   || 0;
  document.getElementById('anos-badge').textContent =
    b > a ? `${b - a} anos até a aposentadoria` : 'Defina as idades acima';
}
function atualizarHintTaxaMensal() {
  const bruta = parseFloat(document.getElementById('taxa-anual').value) || 0;
  const admin = AppState.modoForm === 'avancado'
    ? (parseFloat(document.getElementById('taxa-admin').value) || 0) : 0;
  const liq   = Math.max(0, bruta - admin);
  const m     = taxaAnualParaMensal(liq);
  const el    = document.getElementById('taxa-mensal-hint');
  if (el) el.textContent = `Líquida: ${formatarPercent(liq)} a.a. ≈ ${formatarPercent(m * 100, 4)} a.m.`;
}
function atualizarRegimeInfo() {
  const regime = getRegime(AppState.regimeId);
  const el = document.getElementById('regime-info');
  if (el) el.textContent = regime.descricao;
}
function aplicarIdadeMinima() {
  const regime = getRegime(AppState.regimeId);
  const el = document.getElementById('idade-apo');
  if (el && parseInt(el.value) < regime.idadeMinH) {
    el.value = regime.idadeMinH;
    atualizarAnosBadge();
  }
}

/* ── Meta reversa ────────────────────────────────────────────── */
function calcularMetaReversa() {
  const metaEl = document.getElementById('meta-patrimonio');
  const metaDisp = document.getElementById('meta-reversa');
  const metaVal  = document.getElementById('meta-valor-display');
  if (!metaEl || !metaDisp) return;

  const meta = parseFloat(metaEl.value) || 0;
  if (meta <= 0) { metaDisp.style.display = 'none'; return; }

  const idadeAtual = parseInt(document.getElementById('idade-atual').value) || 30;
  const idadeApo   = parseInt(document.getElementById('idade-apo').value)   || 65;
  const totalAnos  = Math.max(1, idadeApo - idadeAtual);
  const totalMeses = totalAnos * 12;
  const taxaAnual  = parseFloat(document.getElementById('taxa-anual').value) || 12;
  const taxaAdmin  = parseFloat(document.getElementById('taxa-admin').value) || 0;
  const taxaLiq    = Math.max(0, taxaAnual - taxaAdmin);
  const taxaM      = taxaAnualParaMensal(taxaLiq);
  const vi         = parseFloat(document.getElementById('aporte-inicial')?.value) || 0;

  const pmt = calcularAporteNecessario(meta, vi, taxaM, totalMeses);
  metaDisp.style.display = '';
  metaVal.textContent = formatarMoeda(pmt);
}

/* ── API BCB ─────────────────────────────────────────────────── */
async function carregarDadosBCB() {
  const { ipca, selic } = await getDadosBCB();

  const ipcaBadge = document.getElementById('ipca-badge');
  const ipcaBox   = document.getElementById('inflacao-api-status');
  const spinner   = document.getElementById('spinner-ipca');

  if (ipca) {
    AppState.ipcaInfo = ipca;
    const pct = ipca.acumulado12m.toFixed(2).replace('.', ',');
    ipcaBadge.className = 'badge badge--success';
    document.getElementById('ipca-label').textContent = `IPCA ${pct}%`;
    spinner.classList.add('hidden');
    ipcaBox.className = 'info-box success';
    document.getElementById('inflacao-api-text').textContent = `IPCA 12m: ${pct}% — BCB (${ipca.dataConsulta})`;
    document.getElementById('chip-ipca-val').textContent = `${pct}% a.a.`;
  } else {
    ipcaBadge.className = 'badge badge--error';
    document.getElementById('ipca-label').textContent = 'IPCA off';
    spinner.classList.add('hidden');
    ipcaBox.className = 'info-box error';
    document.getElementById('inflacao-api-text').textContent = 'API BCB indisponível. Use modo Manual.';
    document.getElementById('chip-ipca-val').textContent = '—';
  }

  if (selic) {
    AppState.selicInfo = selic;
    const pct = selic.anualizado.toFixed(2).replace('.', ',');
    document.getElementById('selic-badge').className = 'badge badge--success';
    document.getElementById('selic-label').textContent = `Selic ${pct}%`;
    document.getElementById('chip-selic-val').textContent = `${pct}% a.a.`;
    // Modo simples: preenche automaticamente com Selic
    if (AppState.modoForm === 'simples') setTaxa(selic.anualizado);
    if (ipca) {
      const jr = ((1 + selic.anualizado/100)/(1 + ipca.acumulado12m/100) - 1) * 100;
      document.getElementById('chip-juro-real-val').textContent = `${jr.toFixed(2).replace('.', ',')}% a.a.`;
    }
  } else {
    document.getElementById('selic-badge').className = 'badge badge--error';
    document.getElementById('selic-label').textContent = 'Selic off';
    document.getElementById('chip-selic-val').textContent = '—';
  }
}

/* ── URL do site (sempre limpa, sem parâmetros) ─────────────── */
function urlParaParams() {
  // QR Code aponta sempre para a URL raiz do site,
  // para que qualquer pessoa possa fazer sua própria simulação.
  return window.location.href.split('?')[0].split('#')[0];
}

function preencherUrlParams() {
  const q = new URLSearchParams(window.location.search);
  if (!q.has('ia')) return;
  const s = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
  s('idade-atual', q.get('ia')); s('idade-apo', q.get('io'));
  s('aporte-inicial', q.get('vi')); s('aporte-mensal', q.get('am'));
  s('reajuste-anual', q.get('ra')); s('taxa-anual', q.get('ta'));
  s('taxa-admin', q.get('td')); s('salario-medio', q.get('sm'));
  if (q.get('rg')) {
    AppState.regimeId = q.get('rg');
    const sel = document.getElementById('regime');
    if (sel) sel.value = AppState.regimeId;
    atualizarRegimeInfo();
  }
  const ir = q.get('ir');
  if (ir) {
    AppState.irModo = ir;
    document.querySelectorAll('#ir-modo .toggle-btn').forEach(b =>
      b.classList.toggle('active', b.dataset.val === ir));
  }
  // Se veio da URL, abre modo avançado para mostrar os campos
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
  document.querySelector('.mode-btn[data-mode="avancado"]').classList.add('active');
  AppState.modoForm = 'avancado';
  document.getElementById('campos-avancados').style.display = '';
  atualizarAnosBadge(); atualizarHintTaxaMensal();
}

/* ── Formulário ──────────────────────────────────────────────── */
async function aoSubmeter(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-simular');
  btn.disabled = true;
  btn.querySelector('.btn-text').textContent = 'Calculando...';
  // Remove erro anterior
  removerErroForm();
  try {
    const p = coletarParams();
    executarSimulacao(p);
  } catch(err) {
    mostrarErroForm(err.message);
  } finally {
    btn.disabled = false;
    btn.querySelector('.btn-text').textContent = 'Simular agora';
  }
}

/* Exibe erro diretamente no formulário — sem depender de alert() */
function mostrarErroForm(msg) {
  removerErroForm();
  const div = document.createElement('div');
  div.id        = 'form-erro';
  div.className = 'form-erro-box';
  div.setAttribute('role', 'alert');
  div.innerHTML = `<strong>⚠ Atenção:</strong> ${msg}`;
  const btn = document.getElementById('btn-simular');
  btn.parentNode.insertBefore(div, btn);
  div.scrollIntoView({ behavior: 'smooth', block: 'center' });
  // Anuncia para leitores de tela
  const sr = document.getElementById('sr-live');
  if (sr) sr.textContent = 'Erro no formulário: ' + msg;
}

function removerErroForm() {
  const el = document.getElementById('form-erro');
  if (el) el.remove();
}

function coletarParams() {
  const adv = AppState.modoForm === 'avancado';
  const n   = id => { const el = document.getElementById(id); return el ? (parseFloat(el.value) || 0) : 0; };
  const i   = id => { const el = document.getElementById(id); return el ? (parseInt(el.value, 10) || 0) : 0; };

  const idadeAtual         = i('idade-atual');
  const idadeAposentadoria = i('idade-apo');
  const aporteMensal       = n('aporte-mensal');
  const valorInicial       = adv ? n('aporte-inicial') : 0;
  const reajusteAnual      = adv ? n('reajuste-anual') : 0;
  const salarioMedio       = adv ? n('salario-medio')  : 0;
  const saqueMensal        = adv ? n('saque-mensal')   : Math.max(aporteMensal * 0.8, 1000);
  const taxaRetirada       = adv ? n('taxa-retirada')  : 8;

  // Taxa bruta: usa Selic se disponível, depois o campo, depois 12% como fallback seguro
  let taxaAnual = n('taxa-anual');
  if (!taxaAnual || taxaAnual <= 0) {
    taxaAnual = AppState.selicInfo ? AppState.selicInfo.anualizado : 12;
    // Atualiza o campo visualmente
    const el = document.getElementById('taxa-anual');
    if (el) el.value = taxaAnual.toFixed(2);
  }

  // Taxa admin: no modo simples é 0 (sem taxa — referência Tesouro Direto)
  // No modo avançado usa o campo. Garante que nunca seja >= taxaAnual
  const taxaAdminRaw = adv ? n('taxa-admin') : 0;
  const taxaAdmin    = Math.min(taxaAdminRaw, taxaAnual * 0.5); // nunca passa de 50% da bruta

  // Inflação
  let inflacaoAnual = AppState.inflacaoModo === 'api' && AppState.ipcaInfo
    ? AppState.ipcaInfo.acumulado12m
    : (n('inflacao-manual') || 5.0);
  if (!inflacaoAnual || inflacaoAnual <= 0) inflacaoAnual = 5.0;

  // Validações com mensagens claras
  if (!idadeAtual || idadeAtual < 10)      throw new Error('Informe sua idade atual.');
  if (!idadeAposentadoria)                  throw new Error('Informe a idade desejada de aposentadoria.');
  if (idadeAposentadoria <= idadeAtual)     throw new Error(`A aposentadoria (${idadeAposentadoria} anos) deve ser após sua idade atual (${idadeAtual} anos).`);
  if (idadeAposentadoria - idadeAtual < 2)  throw new Error('O prazo mínimo para simulação é de 2 anos.');
  if (aporteMensal <= 0 && valorInicial <= 0) throw new Error('Informe quanto você consegue poupar por mês (campo obrigatório).');

  return {
    idadeAtual, idadeAposentadoria,
    valorInicial, aporteMensal,
    reajusteAnual, taxaAnual, taxaAdmin, inflacaoAnual,
    irModo:    AppState.irModo,
    salarioMedio, saqueMensal, taxaRetirada,
    regimeId:  AppState.regimeId,
    produtoId: AppState.produtoId,
    sexo:      AppState.sexo,
  };
}

function executarSimulacao(params) {
  const resultado = simularAposentadoria(params);
  AppState.ultimoResultado = resultado;
  AppState.ultimosParams   = params;

  let retirada = null;
  if (params.saqueMensal > 0) {
    try {
      retirada = simularRetirada({
        patrimonioInicial: resultado.patrimonioLiquido,
        saqueMensal: params.saqueMensal,
        taxaAnual: params.taxaRetirada,
        inflacaoAnual: params.inflacaoAnual,
        idadeAposentadoria: params.idadeAposentadoria,
        idadeMaxima: 105,
        produtoId: params.produtoId,
        irModo: params.irModo,
      });
    } catch(e) { console.warn(e.message); }
  }
  AppState.ultimaRetirada = retirada;

  document.getElementById('empty-state').style.display  = 'none';
  document.getElementById('result-cards').style.display = '';
  // Anuncia resultado para leitores de tela
  const srLive = document.getElementById('sr-live');
  if (srLive) {
    const renda = resultado.rendaMensalBR || resultado.rendaMensalEstimada;
    srLive.textContent = `Simulação concluída. Patrimônio final: ${formatarMoeda(resultado.patrimonioFinalNominal)}. Renda mensal estimada: ${formatarMoeda(renda)}.`;
  }

  renderizarSaude(resultado.saude);
  renderizarKPIs(resultado, params);
  renderizarINSS(resultado, params);
  renderizarRetirada(retirada, params);
  renderizarRelatorio(resultado, params, AppState.ipcaInfo);
  renderizarTabelaAnual(resultado);
  renderizarGrafico(AppState.chartAtivo, resultado);
  if (retirada) renderizarGraficoRetirada(retirada, params.idadeAposentadoria);

  // QR Code não precisa resetar — aponta sempre para a URL do site

  if (window.innerWidth <= 960)
    setTimeout(() => document.getElementById('results-panel')
      .scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
}

/* ── Saúde financeira ────────────────────────────────────────── */
function renderizarSaude(saude) {
  const card = document.getElementById('saude-card');
  const badge = document.getElementById('saude-badge');
  const fill  = document.getElementById('saude-fill');
  const crit  = document.getElementById('saude-criterios');

  card.className = `saude-card ${saude.nivel.cls}`;
  badge.textContent = saude.nivel.label;
  badge.className   = `saude-badge ${saude.nivel.cls}`;
  fill.style.width  = `${saude.score}%`;
  fill.className    = `saude-fill ${saude.nivel.cls}`;

  crit.innerHTML = saude.criterios.map(c => `
    <div class="saude-criterio ${c.ok ? 'crit-ok' : 'crit-fail'}">
      <span class="crit-icon">${c.ok ? '✓' : '✗'}</span>
      <span>${c.texto}</span>
    </div>
  `).join('');
}

/* ── Cenários ────────────────────────────────────────────────── */
function carregarCenarios() {
  try { AppState.cenarios = JSON.parse(localStorage.getItem('cenarios') || '[]'); }
  catch { AppState.cenarios = []; }
}
function salvarCenarios() { localStorage.setItem('cenarios', JSON.stringify(AppState.cenarios)); }
function fecharModalCenarios() {
  document.getElementById('cenarios-modal').classList.remove('open');
  document.body.style.overflow = '';
}
function adicionarCenario() {
  if (!AppState.ultimoResultado) { alert('Faça uma simulação antes.'); return; }
  if (AppState.cenarios.length >= 3) { alert('Máximo 3 cenários. Limpe um primeiro.'); return; }
  const r = AppState.ultimoResultado;
  const p = AppState.ultimosParams;
  AppState.cenarios.push({
    nome: `Cenário ${AppState.cenarios.length + 1} — ${getRegime(p.regimeId).nome.split(' ')[0]} · ${formatarPercent(p.taxaAnual)} bruto`,
    resultado: r, params: p, data: new Date().toLocaleDateString('pt-BR'),
  });
  salvarCenarios(); renderizarTabelaCenarios();
  alert('✓ Cenário salvo!');
}
function limparCenarios() {
  if (!confirm('Limpar todos os cenários?')) return;
  AppState.cenarios = []; salvarCenarios(); renderizarTabelaCenarios();
}
function removerCenario(i) {
  AppState.cenarios.splice(i, 1); salvarCenarios(); renderizarTabelaCenarios();
}
function renderizarTabelaCenarios() {
  const el = document.getElementById('cenarios-content');
  if (!AppState.cenarios.length) {
    el.innerHTML = '<p class="cenario-vazio">Nenhum cenário salvo. Simule e clique em "Salvar simulação atual".</p>'; return;
  }
  const bestP = Math.max(...AppState.cenarios.map(c => c.resultado.patrimonioFinalNominal));
  const bestL = Math.max(...AppState.cenarios.map(c => c.resultado.patrimonioLiquido));
  const bestR = Math.max(...AppState.cenarios.map(c => c.resultado.rendaMensalEstimada));
  const rows  = AppState.cenarios.map((c, i) => {
    const r = c.resultado; const p = c.params;
    return `<tr>
      <td><div class="nome-cenario">${c.nome}</div>
          <div style="font-size:.66rem;color:var(--text-dim)">${p.idadeAtual}→${p.idadeAposentadoria}a · IR ${p.irModo === 'isento'?'isento':'regress.'}</div></td>
      <td class="${r.patrimonioFinalNominal===bestP?'best':''}">${formatarCompacto(r.patrimonioFinalNominal)}</td>
      <td class="${r.patrimonioLiquido===bestL?'best':''}">${formatarCompacto(r.patrimonioLiquido)}</td>
      <td class="${r.rendaMensalEstimada===bestR?'best':''}">${formatarMoeda(r.rendaMensalEstimada)}</td>
      <td>${r.multiplicador.toFixed(1)}×</td>
      <td><button onclick="removerCenario(${i})" style="background:none;border:none;color:var(--rose);cursor:pointer">✕</button></td>
    </tr>`;
  }).join('');
  el.innerHTML = `<div class="table-wrap"><table class="cenarios-table">
    <thead><tr><th>Cenário</th><th>Patrimônio</th><th>Líquido</th><th>Renda/mês</th><th>Mult.</th><th></th></tr></thead>
    <tbody>${rows}</tbody></table></div>
    <p style="font-size:.68rem;color:var(--text-dim);margin-top:6px">★ Verde = melhor valor na categoria</p>`;
}

/* ── Copiar relatório ────────────────────────────────────────── */
async function copiarRelatorio() {
  if (!AppState.ultimoResultado) return;
  const txt = gerarTextoRelatorio(AppState.ultimoResultado, AppState.ultimosParams);
  const btn = document.getElementById('btn-copy-report');
  try { await navigator.clipboard.writeText(txt); } catch {
    const el = Object.assign(document.createElement('textarea'),
      { value: txt, style: 'position:fixed;left:-9999px' });
    document.body.appendChild(el); el.select(); document.execCommand('copy'); document.body.removeChild(el);
  }
  btn.classList.add('copied'); btn.textContent = '✓ Copiado!';
  setTimeout(() => { btn.classList.remove('copied');
    btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> Copiar`;
  }, 2500);
}

/* ── QR Code ─────────────────────────────────────────────────── */
function abrirModalQR() {
  const modal = document.getElementById('qr-modal');
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
  // Foco no botão de fechar ao abrir o modal
  setTimeout(() => document.getElementById('qr-close')?.focus(), 100);
  // Aprisionar foco no modal
  modal.addEventListener('keydown', aprisionarFocoModal);
  if (!AppState.qrGerado) {
    const url  = urlParaParams();
    document.getElementById('qr-url-text').textContent = url;
    const wrap = document.getElementById('qr-wrap');
    wrap.innerHTML = '';
    try {
      new QRCode(wrap, { text: url, width: 200, height: 200,
        colorDark: '#000', colorLight: '#fff', correctLevel: QRCode.CorrectLevel.M });
    } catch {
      const img = document.createElement('img');
      img.src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(url)}`;
      img.alt = 'QR Code'; wrap.appendChild(img);
    }
    AppState.qrGerado = true;
  }
}
function fecharModalQR() {
  const modal = document.getElementById('qr-modal');
  modal.classList.remove('open');
  modal.removeEventListener('keydown', aprisionarFocoModal);
  document.body.style.overflow = '';
  document.getElementById('btn-qr')?.focus();
}
async function copiarURL() {
  const url = urlParaParams();
  const btn = document.getElementById('btn-copy-url');
  try { await navigator.clipboard.writeText(url); } catch {
    const el = Object.assign(document.createElement('textarea'),
      { value: url, style: 'position:fixed;left:-9999px' });
    document.body.appendChild(el); el.select(); document.execCommand('copy'); document.body.removeChild(el);
  }
  btn.classList.add('copied'); btn.textContent = '✓ Copiado!';
  setTimeout(() => { btn.classList.remove('copied');
    btn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> Copiar link`;
  }, 2500);
}

/* ── YouTube ─────────────────────────────────────────────────── */
function carregarVideo() {
  const id  = document.getElementById('youtube-id-input')?.value?.trim();
  const div = document.getElementById('video-container');
  if (!id) { alert('Digite o ID do vídeo do YouTube.'); return; }
  div.innerHTML = `<div class="video-responsive">
    <iframe src="https://www.youtube.com/embed/${id}?rel=0&modestbranding=1"
      title="SimulaAposentadoria — Apresentação"
      frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowfullscreen></iframe>
  </div>`;
  localStorage.setItem('youtube-id', id);
}
// Restaura vídeo salvo
document.addEventListener('DOMContentLoaded', () => {
  const saved = localStorage.getItem('youtube-id');
  if (saved) {
    const inp = document.getElementById('youtube-id-input');
    if (inp) { inp.value = saved; carregarVideo(); }
  }
});

/* ── Tooltips ────────────────────────────────────────────────── */
const tooltipEl = document.getElementById('tooltip-popup');
function mostrarTooltip(e) { tooltipEl.textContent = e.currentTarget.dataset.tooltip; tooltipEl.classList.add('visible'); posicionarTooltip(e); }
function esconderTooltip()  { tooltipEl.classList.remove('visible'); }
function moverTooltip(e)    { posicionarTooltip(e); }
function posicionarTooltip(e) {
  tooltipEl.style.left = `${Math.min(e.clientX + 14, window.innerWidth - 225)}px`;
  tooltipEl.style.top  = `${e.clientY - 8}px`;
}

/* ── Preencher formulário a partir de params (PDF carregado) ── */
function preencherFormComParams(p) {
  const s = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined) el.value = v; };

  // Abre modo avançado para mostrar todos os campos
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
  document.querySelector('.mode-btn[data-mode="avancado"]').classList.add('active');
  AppState.modoForm = 'avancado';
  document.getElementById('campos-avancados').style.display = '';

  // Preenche campos
  s('idade-atual',    p.idadeAtual);
  s('idade-apo',      p.idadeAposentadoria);
  s('aporte-inicial', p.valorInicial);
  s('aporte-mensal',  p.aporteMensal);
  s('reajuste-anual', p.reajusteAnual);
  s('taxa-anual',     p.taxaAnual);
  s('taxa-admin',     p.taxaAdmin);
  s('salario-medio',  p.salarioMedio);
  s('saque-mensal',   p.saqueMensal);
  s('taxa-retirada',  p.taxaRetirada);
  s('meta-patrimonio', p.metaPatrimonio || 0);

  // Inflação manual (se não usar BCB)
  if (p.inflacaoAnual) {
    s('inflacao-manual', p.inflacaoAnual.toFixed(2));
  }

  // Regime
  if (p.regimeId) {
    AppState.regimeId = p.regimeId;
    const sel = document.getElementById('regime');
    if (sel) sel.value = p.regimeId;
    atualizarRegimeInfo();
  }

  // IR modo
  if (p.irModo) {
    AppState.irModo = p.irModo;
    document.querySelectorAll('#ir-modo .toggle-btn').forEach(b =>
      b.classList.toggle('active', b.dataset.val === p.irModo));
  }

  atualizarAnosBadge();
  atualizarHintTaxaMensal();

  // Simula automaticamente
  setTimeout(() => {
    try {
      const params = coletarParams();
      executarSimulacao(params);
      // Scroll até os resultados
      document.getElementById('results-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch(e) {
      console.warn('Erro ao simular após carregar PDF:', e.message);
    }
  }, 200);

  // Feedback visual
  const btn = document.getElementById('btn-carregar-pdf');
  const orig = btn.innerHTML;
  btn.textContent = '✓ Simulação carregada!';
  btn.classList.add('copied');
  setTimeout(() => { btn.innerHTML = orig; btn.classList.remove('copied'); }, 3000);
}

/* ── Atualiza info do produto selecionado ────────────────────── */
function atualizarProdutoInfo() {
  const produto = getProduto(AppState.produtoId);
  const infoEl  = document.getElementById('produto-info');
  const irEl    = document.getElementById('ir-info-text');
  const irBox   = document.getElementById('ir-info-box');

  if (infoEl) infoEl.textContent = produto.descricao;

  if (irEl && irBox) {
    let irTexto = '';
    let irCls   = '';

    if (produto.isentoIR) {
      irTexto = `✓ ${produto.nome}: ISENTO de IR para pessoa física.`;
      if (produto.carenciaMinMeses) irTexto += ` Carência mínima: ${produto.carenciaMinMeses} meses.`;
      irCls = 'success';
    } else if (produto.irSobreTotalResgate) {
      irTexto = `PGBL: IR incide sobre TODO o valor resgatado (principal + juros). Alíquota regressiva: mín. 15% após 2 anos. Indicado para quem declara IR completo e quer deduzir até 12% da renda.`;
      irCls = '';
    } else if (produto.comeCotas) {
      irTexto = `Come-cotas: antecipação de IR (15%) em maio e novembro sobre rendimentos acumulados. IR residual no resgate. Impacto real: reduz ~0,1% a 0,3% a.a. no rendimento líquido.`;
      irCls = '';
    } else {
      irTexto = `IR tabela regressiva sobre os rendimentos no resgate: 22,5% (até 6 meses) → 20% → 17,5% → 15% (acima de 2 anos).`;
      irCls = '';
    }

    irEl.textContent = irTexto;
    irBox.className  = `info-box${irCls ? ' ' + irCls : ''}`;

    // Ajusta taxa admin padrão quando muda o produto
    const adminEl = document.getElementById('taxa-admin');
    if (adminEl && (parseFloat(adminEl.value) === 0 || parseFloat(adminEl.value) === 0.5)) {
      adminEl.value = produto.taxaAdminPadrao.toFixed(2);
      atualizarHintTaxaMensal();
    }
  }
}

// Inicializa produto ao carregar
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(atualizarProdutoInfo, 500);
});

/* ── Aprisionamento de foco em modais (acessibilidade) ────────── */
function aprisionarFocoModal(e) {
  if (e.key !== 'Tab') return;
  const modal = e.currentTarget;
  const focaveis = modal.querySelectorAll(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  );
  if (!focaveis.length) return;
  const primeiro = focaveis[0];
  const ultimo   = focaveis[focaveis.length - 1];
  if (e.shiftKey) {
    if (document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
  } else {
    if (document.activeElement === ultimo)  { e.preventDefault(); primeiro.focus(); }
  }
  // Fecha modal com Escape
  if (e.key === 'Escape') {
    fecharModalQR();
    fecharModalCenarios();
  }
}

/* ── QR Code na aba Como Usar (grande, para apresentações) ────── */
function inicializarQRApresentacao() {
  const container = document.getElementById('qr-apresentacao-container');
  const urlEl     = document.getElementById('qr-apresentacao-url');
  if (!container || container.children.length > 0) return; // já gerado

  const url = window.location.href.split('?')[0].split('#')[0];
  if (urlEl) urlEl.textContent = url;

  try {
    new QRCode(container, {
      text:         url,
      width:        220,
      height:       220,
      colorDark:    '#000000',
      colorLight:   '#ffffff',
      correctLevel: QRCode.CorrectLevel.H, // Alta correção para apresentações
    });
  } catch {
    const img = document.createElement('img');
    img.src   = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&ecc=H&data=${encodeURIComponent(url)}`;
    img.alt   = 'QR Code do SimulaAposentadoria';
    img.style.display = 'block';
    container.appendChild(img);
  }

  // Botão copiar link da apresentação
  const btnCopy = document.getElementById('btn-copy-url-apresentacao');
  if (btnCopy) {
    btnCopy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(url); } catch {
        const el = Object.assign(document.createElement('textarea'),
          { value: url, style: 'position:fixed;left:-9999px' });
        document.body.appendChild(el); el.select(); document.execCommand('copy'); document.body.removeChild(el);
      }
      const orig = btnCopy.innerHTML;
      btnCopy.textContent = '✓ Link copiado!';
      setTimeout(() => { btnCopy.innerHTML = orig; }, 2500);
    });
  }

  // Botão baixar QR
  const btnDl = document.getElementById('btn-download-qr');
  if (btnDl) {
    btnDl.addEventListener('click', () => {
      const canvas = container.querySelector('canvas');
      const img    = container.querySelector('img');
      if (canvas) {
        const a = document.createElement('a');
        a.href     = canvas.toDataURL('image/png');
        a.download = 'qrcode-simula-aposentadoria.png';
        a.click();
      } else if (img) {
        const a = document.createElement('a');
        a.href   = img.src;
        a.target = '_blank';
        a.click();
      }
    });
  }
}

/* ── Navegação por teclado nos tabs (setas) ─────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  const tabs = document.querySelectorAll('.nav-tab');
  tabs.forEach((tab, idx) => {
    tab.addEventListener('keydown', e => {
      let novoIdx = idx;
      if (e.key === 'ArrowRight') novoIdx = (idx + 1) % tabs.length;
      if (e.key === 'ArrowLeft')  novoIdx = (idx - 1 + tabs.length) % tabs.length;
      if (novoIdx !== idx) {
        e.preventDefault();
        tabs[novoIdx].focus();
        tabs[novoIdx].click();
      }
    });
  });
});
