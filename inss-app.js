/**
 * inss-app.js — Controlador da página do simulador INSS
 * Gerencia o formulário, executa a simulação e renderiza os resultados.
 */

/* ── Estado do módulo INSS ──────────────────────────────────── */
const INSSState = {
  sexo:           'M',
  perfilId:       'clt_autonomo',
  transicao:      false,
  regraTransicao: 'pontos',
  ultimoResultado: null,
  chartCenarios:  null,
  chartProjecao:  null,
};

/* ── Inicialização ──────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  inicializarFormINSS();
});

function inicializarFormINSS() {
  const form = document.getElementById('inss-form');
  if (!form) return;

  form.addEventListener('submit', aoSubmeterINSS);

  // Perfil
  document.getElementById('inss-perfil').addEventListener('change', e => {
    INSSState.perfilId = e.target.value;
    atualizarPerfilInfo();
  });

  // Sexo
  configurarToggleINSS('inss-sexo', val => { INSSState.sexo = val; });

  // Transição
  configurarToggleINSS('inss-transicao', val => {
    INSSState.transicao = val === 'sim';
    document.getElementById('inss-regra-transicao-field').style.display =
      INSSState.transicao ? '' : 'none';
  });

  // Regra de transição
  const regraEl = document.getElementById('inss-regra-trans');
  if (regraEl) regraEl.addEventListener('change', e => { INSSState.regraTransicao = e.target.value; });

  // Salário → hint de contribuição
  document.getElementById('inss-salario').addEventListener('input', atualizarContribHint);

  // Inicializa info do perfil
  atualizarPerfilInfo();
  atualizarContribHint();
}

function configurarToggleINSS(id, cb) {
  document.querySelectorAll(`#${id} .toggle-btn`).forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll(`#${id} .toggle-btn`).forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      cb(btn.dataset.val);
    });
  });
}

function atualizarPerfilInfo() {
  const perfil = PERFIS_INSS[INSSState.perfilId];
  const el = document.getElementById('inss-perfil-info');
  if (el) el.textContent = perfil.descricao;
}

function atualizarContribHint() {
  const sal   = parseFloat(document.getElementById('inss-salario').value) || 0;
  const hint  = document.getElementById('inss-contrib-hint');
  if (!hint || sal === 0) return;
  const c = calcularContribMensal(sal, INSSState.perfilId);
  hint.textContent = `Contribuição mensal: ${formatarMoeda(c.contrib)} (${formatarPercent(c.aliquotaEfetiva * 100)} ef. — ${c.tipo})`;
}

/* ── Submit ─────────────────────────────────────────────────── */
async function aoSubmeterINSS(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-simular-inss');
  btn.disabled = true;
  btn.querySelector('.btn-text').textContent = 'Calculando...';

  try {
    const params = coletarParamsINSS();
    const resultado = simularINSS(params);
    INSSState.ultimoResultado = resultado;
    renderizarResultadosINSS(resultado, params);
  } catch(err) {
    alert('Erro: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.querySelector('.btn-text').textContent = 'Calcular aposentadoria';
  }
}

function coletarParamsINSS() {
  const n = id => parseFloat(document.getElementById(id)?.value) || 0;
  const i = id => parseInt(document.getElementById(id)?.value, 10);
  const regraEl = document.getElementById('inss-regra-trans');

  return {
    idadeAtual:       i('inss-idade-atual'),
    idadeAposentadoria: i('inss-idade-apo'),
    sexo:             INSSState.sexo,
    perfilId:         INSSState.perfilId,
    salarioAtual:     n('inss-salario'),
    mediaContrib:     n('inss-media-contrib'),
    anosJaContrib:    n('inss-anos-contrib'),
    estaEmTransicao:  INSSState.transicao,
    regraTransicao:   regraEl ? regraEl.value : 'pontos',
    anoAtual:         new Date().getFullYear(),
  };
}

/* ── Renderização ───────────────────────────────────────────── */
function renderizarResultadosINSS(r, params) {
  document.getElementById('inss-empty-state').style.display  = 'none';
  document.getElementById('inss-result-cards').style.display = '';

  renderizarKPIsINSS(r, params);
  renderizarElegibilidade(r);
  renderizarRetornoINSS(r, params);
  renderizarTabelaCenarios(r);
  renderizarGraficoCenarios(r);
  renderizarGraficoProjecao(r);

  if (window.innerWidth <= 960) {
    setTimeout(() => document.getElementById('inss-results-panel')
      .scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  }
}

/* ── KPIs ───────────────────────────────────────────────────── */
function renderizarKPIsINSS(r, params) {
  const retorno = calcularRetornoTotal(
    r.beneficio.beneficioBruto,
    params.idadeAposentadoria,
    params.sexo,
    r.totalContribPago
  );

  const contribMin = params.sexo === 'F' ? r.perfil.contribMinM : r.perfil.contribMinH;
  const idadeMin   = params.sexo === 'F' ? r.perfil.idadeMinM : r.perfil.idadeMinH;
  const elegivel   = r.elegibilidade.algumElegivel;

  const kpis = [
    {
      label: 'Benefício Bruto Estimado',
      value: formatarMoeda(r.beneficio.beneficioBruto),
      sub:   `${formatarPercent(r.beneficio.percentualMedia)} da média de contribuição`,
      cls:   'kpi-card--primary',
    },
    {
      label: 'Benefício Líquido (pós-IR)',
      value: formatarMoeda(r.beneficio.beneficioLiquido),
      sub:   'Após tabela progressiva de IR',
      cls:   'kpi-card--real',
    },
    {
      label: 'Contribuição Mensal Atual',
      value: formatarMoeda(r.contrib.contrib),
      sub:   `${formatarPercent(r.contrib.aliquotaEfetiva * 100)} efetivos — ${r.contrib.tipo}`,
      cls:   '',
    },
    {
      label: 'Total Contribuído (estimado)',
      value: formatarMoeda(r.totalContribPago),
      sub:   `${r.totalAnosContrib} anos × ${formatarMoeda(r.contrib.contrib)}/mês`,
      cls:   '',
    },
    {
      label: 'Total a Receber (IBGE)',
      value: formatarMoeda(retorno.totalReceber),
      sub:   `Expectativa de vida: ${retorno.idadeEsperada.toFixed(0)} anos (sobrevida: ${retorno.sobrevida}a)`,
      cls:   'kpi-card--juros',
    },
    {
      label: elegivel ? '✓ Elegibilidade' : '✗ Elegibilidade',
      value: elegivel ? r.elegibilidade.melhorRegra?.regra?.split('(')[0].trim() || 'Elegível' : 'Não elegível',
      sub:   elegivel
        ? `Regra mais vantajosa identificada`
        : `Faltam requisitos — veja detalhes abaixo`,
      cls:   elegivel ? 'kpi-card--juros' : 'kpi-card--liquido',
    },
  ];

  document.getElementById('inss-kpis').innerHTML = kpis.map(k => `
    <div class="kpi-card ${k.cls}">
      <span class="kpi-label">${k.label}</span>
      <span class="kpi-value">${k.value}</span>
      <span class="kpi-sub">${k.sub}</span>
    </div>`).join('');
}

/* ── Elegibilidade ──────────────────────────────────────────── */
function renderizarElegibilidade(r) {
  const el = document.getElementById('inss-elegibilidade-content');
  el.innerHTML = r.elegibilidade.resultados.map(regra => `
    <div class="elegib-item ${regra.elegivel ? 'elegib-ok' : 'elegib-nok'}">
      <div class="elegib-header">
        <span class="elegib-icon">${regra.elegivel ? '✓' : '✗'}</span>
        <span class="elegib-nome">${regra.regra}</span>
        <span class="elegib-badge ${regra.elegivel ? 'badge--success' : 'badge--error'}">
          ${regra.elegivel ? 'Elegível' : 'Não elegível'}
        </span>
      </div>
      <div class="elegib-detalhes">
        ${regra.detalhes.map(d => `
          <span class="elegib-detalhe ${d.ok ? 'det-ok' : 'det-nok'}">
            ${d.ok ? '✓' : '✗'} ${d.texto}
          </span>`).join('')}
      </div>
      <div class="elegib-obs">${regra.obs}</div>
    </div>`).join('');
}

/* ── Retorno total ──────────────────────────────────────────── */
function renderizarRetornoINSS(r, params) {
  const retorno = calcularRetornoTotal(
    r.beneficio.beneficioBruto, params.idadeAposentadoria,
    params.sexo, r.totalContribPago
  );

  const itens = [
    { label: 'Expectativa de vida (IBGE 2023)', value: `${retorno.idadeEsperada.toFixed(0)} anos (sobrevida: ${retorno.sobrevida} anos após aposentadoria)` },
    { label: 'Total de meses recebendo',        value: `${retorno.sobrevida * 12} meses` },
    { label: 'Total a receber (nominal)',        value: formatarMoeda(retorno.totalReceber), destaque: true },
    { label: 'Total contribuído (estimado)',     value: formatarMoeda(r.totalContribPago) },
    { label: 'Retorno sobre o contribuído',     value: formatarMoeda(retorno.retornoTotal), destaque: retorno.retornoTotal > 0 },
    { label: 'Multiplicador',                   value: `${retorno.multiplicador.toFixed(2)}× o que você contribuiu` },
    { label: 'Observação INSS',                 value: r.beneficio.obs },
  ];

  document.getElementById('inss-retorno-content').innerHTML = `
    <div id="report-content" style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
      ${itens.map(i => `
        <div class="report-item ${i.destaque ? 'report-item--destaque' : ''}">
          <div class="report-item-label">${i.label}</div>
          <div class="report-item-value ${i.destaque ? 'highlight-green' : ''}">${i.value}</div>
        </div>`).join('')}
    </div>
    <p style="font-size:.7rem;color:var(--text-dim);margin-top:10px">
      ⚠ O retorno total é uma estimativa baseada na expectativa de vida do IBGE 2023 e no benefício atual sem reajustes futuros.
      Na prática o benefício é reajustado anualmente pelo INPC.
    </p>`;
}

/* ── Tabela de cenários ─────────────────────────────────────── */
function renderizarTabelaCenarios(r) {
  document.getElementById('inss-cenarios-tbody').innerHTML = r.cenarios.map(c => `
    <tr class="${!c.elegivel ? 'tr-nok' : ''}">
      <td>${c.idadeAposentadoria}</td>
      <td>${c.totalAnosContrib}</td>
      <td>${c.pontos}</td>
      <td>${formatarPercent(c.percentualMedia)}</td>
      <td>${formatarMoeda(c.beneficioBruto)}</td>
      <td>${formatarMoeda(c.beneficioLiquido)}</td>
      <td style="color:${c.elegivel ? 'var(--green)' : 'var(--rose)'}">
        ${c.elegivel ? '✓ Sim' : '✗ Não'}
      </td>
    </tr>`).join('');
}

/* ── Gráficos INSS ──────────────────────────────────────────── */
function renderizarGraficoCenarios(r) {
  if (INSSState.chartCenarios) { INSSState.chartCenarios.destroy(); }
  const ctx   = document.getElementById('inss-chart').getContext('2d');
  const dados = r.cenarios;
  const isDark = !document.body.classList.contains('light-mode');
  const grid  = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
  const muted = isDark ? '#7a7f91' : '#5a5f72';

  INSSState.chartCenarios = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: dados.map(d => `${d.idadeAposentadoria}a`),
      datasets: [
        {
          label: 'Benefício Bruto',
          data: dados.map(d => d.elegivel ? d.beneficioBruto : null),
          backgroundColor: 'rgba(86,217,122,0.25)',
          borderColor: '#56d97a', borderWidth: 1.5, borderRadius: 3,
        },
        {
          label: 'Não elegível',
          data: dados.map(d => !d.elegivel ? d.beneficioBruto : null),
          backgroundColor: 'rgba(232,96,90,0.2)',
          borderColor: '#e8605a', borderWidth: 1.5, borderRadius: 3,
        },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: muted, font: { family: "'DM Sans',sans-serif", size: 11 }, usePointStyle: true } },
        tooltip: {
          backgroundColor: isDark ? '#20242f' : '#fff',
          borderColor: isDark ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.1)',
          borderWidth: 1,
          callbacks: {
            label: ctx => ` ${ctx.dataset.label}: ${formatarMoeda(ctx.parsed.y || 0)}`,
            afterBody: items => {
              const i = items[0].dataIndex;
              const d = dados[i];
              return [`% da média: ${formatarPercent(d.percentualMedia)}`, `Pontos: ${d.pontos}`];
            }
          }
        }
      },
      scales: {
        x: { ticks: { color: muted, font: { family: "'DM Mono',monospace", size: 9 } }, grid: { color: grid } },
        y: { ticks: { color: muted, callback: v => formatarCompacto(v).replace('R$ ','') }, grid: { color: grid } },
      },
    },
  });
}

function renderizarGraficoProjecao(r) {
  if (INSSState.chartProjecao) { INSSState.chartProjecao.destroy(); }
  const ctx   = document.getElementById('inss-projecao-chart').getContext('2d');
  const dados = r.projecaoAnual;
  const isDark = !document.body.classList.contains('light-mode');
  const grid  = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
  const muted = isDark ? '#7a7f91' : '#5a5f72';

  const gradB = ctx.createLinearGradient(0, 0, 0, 250);
  gradB.addColorStop(0, 'rgba(201,168,76,0.25)'); gradB.addColorStop(1, 'rgba(201,168,76,0)');

  const gradP = ctx.createLinearGradient(0, 0, 0, 250);
  gradP.addColorStop(0, 'rgba(61,214,200,0.2)'); gradP.addColorStop(1, 'rgba(61,214,200,0)');

  INSSState.chartProjecao = new Chart(ctx, {
    type: 'line',
    data: {
      labels: dados.map(d => `${d.idadeAno}a`),
      datasets: [
        {
          label: 'Benefício estimado',
          data: dados.map(d => d.beneficioEstimado),
          borderColor: '#c9a84c', backgroundColor: gradB,
          borderWidth: 2, pointRadius: 0, tension: 0.4, fill: true,
        },
        {
          label: '% da média (eixo dir.)',
          data: dados.map(d => d.percentualMedia),
          borderColor: '#3dd6c8', backgroundColor: gradP,
          borderWidth: 1.5, pointRadius: 0, tension: 0.3, fill: false,
          yAxisID: 'yPct',
        },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { labels: { color: muted, font: { family: "'DM Sans',sans-serif", size: 11 }, usePointStyle: true } },
        tooltip: {
          callbacks: {
            label: ctx => ctx.datasetIndex === 0
              ? ` Benefício: ${formatarMoeda(ctx.parsed.y)}`
              : ` % da média: ${ctx.parsed.y.toFixed(0)}%`
          }
        }
      },
      scales: {
        x: { ticks: { color: muted, font: { family: "'DM Mono',monospace", size: 9 }, maxTicksLimit: 14 }, grid: { color: grid } },
        y: { ticks: { color: muted, callback: v => formatarCompacto(v).replace('R$ ','') }, grid: { color: grid } },
        yPct: {
          position: 'right',
          ticks: { color: '#3dd6c8', callback: v => v + '%' },
          grid: { drawOnChartArea: false },
          min: 0, max: 105,
        },
      },
    },
  });
}
