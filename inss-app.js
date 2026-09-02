/**
 * inss-app.js — Controlador da página do simulador INSS
 * Gerencia o formulário, executa a simulação e renderiza os resultados.
 */

/* ── Estado do módulo INSS ──────────────────────────────────── */
const INSSState = {
  sexo:           'M',
  perfilId:       'clt',
  transicao:      false,
  regraTransicao: 'pontos',
  ultimoResultado: null,
  chartCenarios:  null,
  chartProjecao:  null,
};

const STORAGE_SIMULACAO = 'simulaaposentadoria_ultima_simulacao';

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
    atualizarContribHint();
    atualizarCamposContextuais();
  });

  // Sexo
  configurarToggleINSS('inss-sexo', val => { INSSState.sexo = val; });

  // Transição
  configurarToggleINSS('inss-transicao', val => {
    INSSState.transicao = val === 'sim';
    atualizarCamposContextuais();
  });

  // Salário → hint de contribuição + validação visual
  document.getElementById('inss-salario').addEventListener('input', () => {
    atualizarContribHint();
    marcarCamposObrigatorios();
  });
  // Outros campos obrigatórios: valida ao sair (blur)
  ['inss-idade-atual', 'inss-idade-apo', 'inss-anos-contrib'].forEach(id => {
    document.getElementById(id)?.addEventListener('blur', marcarCamposObrigatorios);
    document.getElementById(id)?.addEventListener('input', marcarCamposObrigatorios);
  });

  // Inicializa info do perfil
  atualizarPerfilInfo();
  atualizarContribHint();
  atualizarCamposContextuais();
  restaurarSimulacaoSalva();
  document.getElementById('btn-salvar-simulacao')?.addEventListener('click', salvarSimulacaoAtual);
  document.getElementById('btn-imprimir-relatorio')?.addEventListener('click', imprimirRelatorio);
}

function configurarToggleINSS(id, cb) {
  document.querySelectorAll(`#${id} .seg-btn`).forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll(`#${id} .seg-btn`).forEach(b => {
        b.classList.remove('seg-btn--active');
        b.setAttribute('aria-pressed', 'false');
      });
      btn.classList.add('seg-btn--active');
      btn.setAttribute('aria-pressed', 'true');
      cb(btn.dataset.val);
    });
  });
}

function atualizarPerfilInfo() {
  const perfil = PERFIS_INSS[INSSState.perfilId];
  const el = document.getElementById('inss-perfil-info');
  if (el) el.textContent = perfil?.descricao || '';
}

function marcarCamposObrigatorios() {
  // Adiciona/remove classes de validação visual nos campos obrigatórios
  const checks = [
    { id: 'inss-idade-atual',  min: 16, group: document.getElementById('inss-idade-atual')?.closest('.form-group') },
    { id: 'inss-idade-apo',    min: 40, group: document.getElementById('inss-idade-apo')?.closest('.form-group') },
    { id: 'inss-anos-contrib', min: 0,  group: document.getElementById('inss-anos-contrib')?.closest('.form-group') },
    { id: 'inss-salario',      min: 1,  group: document.getElementById('inss-salario')?.closest('.form-group') },
  ];
  checks.forEach(({ id, min, group }) => {
    if (!group) return;
    const val = parseFloat(document.getElementById(id)?.value);
    if (isNaN(val) || val < min) {
      group.classList.add('field--required-empty');
      group.classList.remove('field--ok');
    } else {
      group.classList.remove('field--required-empty');
      group.classList.add('field--ok');
    }
  });
}

function atualizarContribHint() {
  INSSState.perfilId = document.getElementById('inss-perfil')?.value || INSSState.perfilId;
  const sal   = parseFloat(document.getElementById('inss-salario').value) || 0;
  const hint  = document.getElementById('inss-contrib-hint');
  if (!hint) return;
  if (sal === 0) {
    hint.textContent = 'Informe o salário para estimar a contribuição.';
    return;
  }
  const c = calcularContribMensal(sal, INSSState.perfilId);
  if (c.contrib <= 0) {
    hint.textContent = `Contribuição mensal: ${c.tipo}.`;
    return;
  }
  hint.textContent = `Contribuição mensal: ${formatarMoeda(c.contrib)} (${formatarPercent(c.aliquotaEfetiva * 100)} ef. - ${c.tipo})`;
}

function atualizarCamposContextuais() {
  const perfilId = document.getElementById('inss-perfil')?.value || INSSState.perfilId;
  const grupo2019 = document.getElementById('grupo-contrib-2019');
  const grupoRpps = document.getElementById('grupo-rpps');
  if (grupo2019) grupo2019.hidden = !INSSState.transicao;
  if (grupoRpps) grupoRpps.hidden = perfilId !== 'servidor_publico';
}

/* ── Submit ─────────────────────────────────────────────────── */
async function aoSubmeterINSS(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-simular-inss');
  btn.disabled = true;
  btn.querySelector('.btn-text').textContent = 'Calculando...';

  // Remove erro anterior
  const errBox = document.getElementById('inss-form-erro');
  if (errBox) errBox.remove();

  try {
    const params = coletarParamsINSS();
    const resultado = simularINSS(params);
    INSSState.ultimoResultado = resultado;
    renderizarResultadosINSS(resultado, params);
  } catch(err) {
    // Exibe erro inline — nunca usa alert()
    const div = document.createElement('div');
    div.id = 'inss-form-erro';
    div.className = 'form-error-msg';
    div.setAttribute('role', 'alert');
    div.innerHTML = '<strong>⚠ Atenção:</strong> ' + err.message;
    const btnEl = document.getElementById('btn-simular-inss');
    btnEl.parentNode.insertBefore(div, btnEl);
    div.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const sr = document.getElementById('sr-live');
    if (sr) sr.textContent = 'Erro: ' + err.message;
  } finally {
    btn.disabled = false;
    btn.querySelector('.btn-text').textContent = 'Calcular minha aposentadoria';
  }
}

function coletarParamsINSS() {
  const n = id => parseFloat(document.getElementById(id)?.value) || 0;
  const nOpt = id => {
    const raw = document.getElementById(id)?.value;
    if (raw === undefined || raw === null || raw === '') return null;
    const value = parseFloat(raw);
    return isNaN(value) ? null : value;
  };
  const i = id => parseInt(document.getElementById(id)?.value, 10);
  const idadeAtual = i('inss-idade-atual');
  const idadeAposentadoria = i('inss-idade-apo');
  const salarioAtual = n('inss-salario');
  const anosJaContrib = n('inss-anos-contrib');
  const perfilId = document.getElementById('inss-perfil')?.value || INSSState.perfilId;
  INSSState.perfilId = perfilId;

  if (!PERFIS_INSS[perfilId]) {
    throw new Error('Selecione um tipo de trabalhador válido.');
  }
  if (!idadeAtual || idadeAtual < 16) {
    throw new Error('Informe sua idade atual (mínimo 16 anos).');
  }
  if (idadeAtual > 80) {
    throw new Error('Informe uma idade atual de até 80 anos.');
  }
  if (!idadeAposentadoria || idadeAposentadoria < 40) {
    throw new Error('Informe a idade de aposentadoria (mínimo 40 anos).');
  }
  if (idadeAposentadoria > 80) {
    throw new Error('Informe uma idade de aposentadoria de até 80 anos.');
  }
  if (idadeAposentadoria <= idadeAtual) {
    throw new Error(`A aposentadoria (${idadeAposentadoria} anos) deve ser após sua idade atual (${idadeAtual} anos).`);
  }
  if (idadeAposentadoria - idadeAtual < 1) {
    throw new Error('O prazo mínimo para simulação é de 1 ano.');
  }
  if (salarioAtual <= 0) {
    throw new Error('Preencha o salário bruto mensal para calcular a contribuição.');
  }
  if (anosJaContrib < 0 || anosJaContrib > 60) {
    throw new Error('Informe anos de contribuição entre 0 e 60.');
  }

  return {
    idadeAtual,
    idadeAposentadoria,
    sexo:             INSSState.sexo,
    perfilId,
    salarioAtual,
    mediaContrib:     n('inss-media-contrib'),
    rendaDesejada:    n('inss-renda-desejada'),
    anosJaContrib,
    anosContrib2019:  nOpt('inss-contrib-2019'),
    tempoServicoPublico: n('inss-servico-publico'),
    tempoCargo:       n('inss-tempo-cargo'),
    estaEmTransicao:  INSSState.transicao,
    regraTransicao:   'pontos',
    anoAtual:         new Date().getFullYear(),
  };
}

/* ── Renderização ───────────────────────────────────────────── */
function renderizarResultadosINSS(r, params) {
  document.getElementById('inss-empty-state').style.display  = 'none';
  document.getElementById('inss-result-cards').style.display = '';

  // KPI hero com contador animado
  const _heroCard = document.getElementById('kpi-hero-card');
  const _heroVal  = document.getElementById('kpi-hero-value');
  const _heroPct  = document.getElementById('kpi-hero-pct');
  const _heroBadge = document.getElementById('kpi-hero-badge');
  if (_heroCard) _heroCard.style.display = '';
  if (_heroVal && r.beneficio.beneficioBruto > 0) {
    animarContador(_heroVal, r.beneficio.beneficioBruto, 1300);
  }
  if (_heroPct) _heroPct.textContent = formatarPercent(r.beneficio.percentualMedia);
  if (_heroBadge) _heroBadge.textContent = r.elegibilidade.algumElegivel
    ? '✓ Elegível — ' + (r.elegibilidade.melhorRegra?.regra?.split('(')[0].trim() || 'Regra encontrada')
    : '✗ Requisitos não atendidos para a data informada';

  // Reveal sequencial nos cards
  setTimeout(() => {
    document.querySelectorAll('#inss-result-cards .reveal:not(.revealed)').forEach((el, i) =>
      setTimeout(() => el.classList.add('revealed'), i * 80));
  }, 120);

  renderizarKPIsINSS(r, params);
  renderizarComplementoINSS(r, params);
  renderizarExplicacaoINSS(r, params);
  renderizarElegibilidade(r);
  renderizarRetornoINSS(r, params);
  renderizarTabelaCenarios(r);
  renderizarGraficoCenarios(r);
  renderizarGraficoProjecao(r);
  renderizarLimitacoesINSS(r, params);

  if (window.innerWidth <= 960) {
    setTimeout(() => document.getElementById('inss-results-panel')
      .scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  }
}

function renderizarExplicacaoINSS(r, params) {
  const el = document.getElementById('inss-explicacao-content');
  if (!el) return;

  const regra = r.elegibilidade.melhorRegra?.regra || 'Nenhuma regra atendida na data informada';
  const regime = params.perfilId === 'servidor_publico' ? 'RPPS' : 'RGPS/INSS';
  const faltas = r.elegibilidade.resultados
    .flatMap(item => item.detalhes.filter(d => !d.ok).map(d => d.texto))
    .slice(0, 4);

  el.innerHTML = `
    <div class="explain-list">
      <div>
        <strong>Regime considerado</strong>
        <span>${regime} — ${r.perfil.nome}</span>
      </div>
      <div>
        <strong>Regra mais próxima</strong>
        <span>${regra}</span>
      </div>
      <div>
        <strong>Como o valor foi estimado</strong>
        <span>Foi usada a média salarial informada, limitada ao teto aplicável, com percentual de ${formatarPercent(r.beneficio.percentualMedia)} pela fórmula geral da EC 103/2019.</span>
      </div>
      <div>
        <strong>O que observar</strong>
        <span>${faltas.length ? faltas.join(' · ') : 'Os principais requisitos informados foram atendidos nesta estimativa.'}</span>
      </div>
    </div>`;
}

function renderizarLimitacoesINSS(r, params) {
  const el = document.getElementById('inss-limitacoes-content');
  if (!el) return;

  const itens = [
    'Não consulta automaticamente CNIS, contracheques ou bases oficiais.',
    'Não substitui análise do INSS, RPPS, advogado previdenciário ou órgão de recursos humanos.',
    'IR é mensal e simplificado: não considera dependentes, outras rendas, declaração anual ou deduções pessoais.',
    'Projeção total usa sobrevida aproximada e não atualiza valores por inflação ou reajustes futuros.',
  ];
  if (params.estaEmTransicao && !params.anosContrib2019) {
    itens.push('Pedágios dependem do tempo exato em 13/11/2019; informe esse dado para melhorar a simulação.');
  }
  if (params.perfilId === 'servidor_publico') {
    itens.push('RPPS varia por União, estado ou município; esta versão usa regra geral e alíquota estimada.');
  }
  if (params.perfilId === 'professor') {
    itens.push('Professor exige comprovação de efetivo exercício em magistério da educação básica.');
  }

  el.innerHTML = `<ul class="limit-list">${itens.map(item => `<li>${item}</li>`).join('')}</ul>`;
}

function salvarSimulacaoAtual() {
  if (!INSSState.ultimoResultado) return;
  const payload = {
    salvoEm: new Date().toISOString(),
    params: coletarParamsINSS(),
  };
  localStorage.setItem(STORAGE_SIMULACAO, JSON.stringify(payload));
  const sr = document.getElementById('sr-live');
  if (sr) sr.textContent = 'Simulação salva neste navegador.';
}

function restaurarSimulacaoSalva() {
  try {
    const payload = JSON.parse(localStorage.getItem(STORAGE_SIMULACAO) || 'null');
    if (!payload?.params) return;
    const p = payload.params;
    const set = (id, value) => {
      const el = document.getElementById(id);
      if (el && value !== null && value !== undefined) el.value = value;
    };
    set('inss-perfil', p.perfilId);
    set('inss-idade-atual', p.idadeAtual);
    set('inss-idade-apo', p.idadeAposentadoria);
    set('inss-anos-contrib', p.anosJaContrib);
    set('inss-contrib-2019', p.anosContrib2019);
    set('inss-servico-publico', p.tempoServicoPublico);
    set('inss-tempo-cargo', p.tempoCargo);
    set('inss-salario', p.salarioAtual);
    set('inss-media-contrib', p.mediaContrib);
    set('inss-renda-desejada', p.rendaDesejada);
    INSSState.perfilId = p.perfilId || INSSState.perfilId;
    INSSState.sexo = p.sexo || INSSState.sexo;
    INSSState.transicao = !!p.estaEmTransicao;
    aplicarToggleVisual('inss-sexo', INSSState.sexo);
    aplicarToggleVisual('inss-transicao', INSSState.transicao ? 'sim' : 'nao');
    atualizarPerfilInfo();
    atualizarContribHint();
    atualizarCamposContextuais();
  } catch {
    localStorage.removeItem(STORAGE_SIMULACAO);
  }
}

function aplicarToggleVisual(id, valor) {
  document.querySelectorAll(`#${id} .seg-btn`).forEach(btn => {
    const ativo = btn.dataset.val === valor;
    btn.classList.toggle('seg-btn--active', ativo);
    btn.setAttribute('aria-pressed', ativo ? 'true' : 'false');
  });
}

function imprimirRelatorio() {
  if (!INSSState.ultimoResultado) return;
  window.print();
}

/* ── KPIs ───────────────────────────────────────────────────── */
function renderizarComplementoINSS(r, params) {
  const card = document.getElementById('inss-complemento-card');
  const el = document.getElementById('inss-complemento-content');
  if (!card || !el) return;

  const meta = params.rendaDesejada || 0;
  if (meta <= 0) {
    card.style.display = 'none';
    return;
  }

  const beneficio = r.beneficio.beneficioLiquido || r.beneficio.beneficioBruto || 0;
  const diferenca = Math.max(0, meta - beneficio);
  const sobra = Math.max(0, beneficio - meta);
  const pct = meta > 0 ? Math.min(100, (beneficio / meta) * 100) : 0;

  card.style.display = '';
  el.innerHTML = `
    <div class="meta-renda">
      <div class="meta-renda-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct.toFixed(0)}">
        <span style="width:${pct.toFixed(1)}%"></span>
      </div>
      <div class="meta-renda-grid">
        <div class="report-item">
          <div class="report-item-label">Sua meta mensal</div>
          <div class="report-item-value">${formatarMoeda(meta)}</div>
        </div>
        <div class="report-item">
          <div class="report-item-label">Benefício líquido estimado</div>
          <div class="report-item-value">${formatarMoeda(beneficio)}</div>
        </div>
        <div class="report-item ${diferenca > 0 ? 'report-item--aviso' : 'report-item--destaque'}">
          <div class="report-item-label">${diferenca > 0 ? 'Diferença mensal' : 'Sobra estimada'}</div>
          <div class="report-item-value ${diferenca > 0 ? 'highlight-amber' : 'highlight-green'}">${formatarMoeda(diferenca > 0 ? diferenca : sobra)}</div>
        </div>
      </div>
      <p class="meta-renda-text">
        ${diferenca > 0
          ? 'O benefício estimado não cobre sua meta. Essa diferença é o valor que precisaria vir de outra fonte de renda.'
          : 'O benefício estimado cobre sua meta informada nesta simulação.'}
      </p>
    </div>`;
}

function renderizarKPIsINSS(r, params) {
  const retorno = calcularRetornoTotal(
    r.beneficio.beneficioBruto,
    params.idadeAposentadoria,
    params.sexo,
    r.totalContribPago
  );

  const contribMin = r.contribMin;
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
      sub:   'IR 2026 simplificado, sem deduções pessoais',
      cls:   'kpi-card--real',
    },
    {
      label: 'Contribuição Mensal Atual',
      value: r.contrib.contrib > 0 ? formatarMoeda(r.contrib.contrib) : 'Não estimada',
      sub:   r.contrib.contrib > 0
        ? `${formatarPercent(r.contrib.aliquotaEfetiva * 100)} efetivos - ${r.contrib.tipo}`
        : r.contrib.tipo,
      cls:   '',
    },
    {
      label: 'Total Contribuído (estimado)',
      value: r.contrib.contrib > 0 ? formatarMoeda(r.totalContribPago) : 'Não estimado',
      sub:   r.contrib.contrib > 0
        ? `${r.totalAnosContrib} anos x ${formatarMoeda(r.contrib.contrib)}/mês`
        : 'Depende do enquadramento e histórico rural',
      cls:   '',
    },
    {
      label: 'Projeção Total Simples',
      value: formatarMoeda(retorno.totalReceber),
      sub:   `Sobrevida aproximada: ${retorno.sobrevida} anos após aposentar`,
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
    r.beneficio.beneficioLiquido, params.idadeAposentadoria,
    params.sexo, r.totalContribPago
  );

  const itens = [
    { label: 'Sobrevida aproximada', value: `${retorno.sobrevida} anos após a aposentadoria` },
    { label: 'Total de meses recebendo',        value: `${retorno.sobrevida * 12} meses` },
    { label: 'Total nominal projetado',          value: formatarMoeda(retorno.totalReceber), destaque: true },
    { label: 'Total contribuído (estimado)',     value: r.contrib.contrib > 0 ? formatarMoeda(r.totalContribPago) : 'Não estimado' },
    { label: 'Diferença projetada',              value: r.contrib.contrib > 0 ? formatarMoeda(retorno.retornoTotal) : 'Não estimada', destaque: retorno.retornoTotal > 0 && r.contrib.contrib > 0 },
    { label: 'Multiplicador',                    value: r.contrib.contrib > 0 ? `${retorno.multiplicador.toFixed(2)}x o que você contribuiu` : 'Não estimado' },
    { label: 'Observação',                      value: r.beneficio.obs },
  ];

  document.getElementById('inss-retorno-content').innerHTML = `
    <div id="report-content" style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
      ${itens.map(i => `
        <div class="report-item ${i.destaque ? 'report-item--destaque' : ''}">
          <div class="report-item-label">${i.label}</div>
          <div class="report-item-value ${i.destaque ? 'highlight-green' : ''}">${i.value}</div>
        </div>`).join('')}
    </div>
    <p style="font-size:.7rem;color:var(--dim);margin-top:10px">
      Esta projeção usa uma sobrevida aproximada e o benefício líquido atual sem reajustes futuros.
      Na prática, o benefício pode ser reajustado anualmente e o valor oficial depende do CNIS.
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
  if (!window.Chart) {
    const wrap = document.getElementById('inss-chart')?.parentElement;
    if (wrap) wrap.innerHTML = '<div class="chart-fallback">Gráfico indisponível no momento. Os resultados e a tabela continuam válidos.</div>';
    return;
  }
  if (INSSState.chartCenarios) { INSSState.chartCenarios.destroy(); }
  const ctx   = document.getElementById('inss-chart').getContext('2d');
  const dados = r.cenarios;
  const isDark = !document.body.classList.contains('light');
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
          backgroundColor: 'rgba(74,222,128,0.2)',
          borderColor: '#4ade80', borderWidth: 1.5, borderRadius: 3,
        },
        {
          label: 'Não elegível',
          data: dados.map(d => !d.elegivel ? d.beneficioBruto : null),
          backgroundColor: 'rgba(248,113,113,0.18)',
          borderColor: '#f87171', borderWidth: 1.5, borderRadius: 3,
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
  if (!window.Chart) {
    const wrap = document.getElementById('inss-projecao-chart')?.parentElement;
    if (wrap) wrap.innerHTML = '<div class="chart-fallback">Gráfico indisponível no momento. Os resultados e a tabela continuam válidos.</div>';
    return;
  }
  if (INSSState.chartProjecao) { INSSState.chartProjecao.destroy(); }
  const ctx   = document.getElementById('inss-projecao-chart').getContext('2d');
  const dados = r.projecaoAnual;
  const isDark = !document.body.classList.contains('light');
  const grid  = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
  const muted = isDark ? '#7a7f91' : '#5a5f72';

  const gradB = ctx.createLinearGradient(0, 0, 0, 250);
  gradB.addColorStop(0, 'rgba(249,115,22,0.22)'); gradB.addColorStop(1, 'rgba(249,115,22,0)');

  const gradP = ctx.createLinearGradient(0, 0, 0, 250);
  gradP.addColorStop(0, 'rgba(45,212,191,0.18)'); gradP.addColorStop(1, 'rgba(45,212,191,0)');

  INSSState.chartProjecao = new Chart(ctx, {
    type: 'line',
    data: {
      labels: dados.map(d => `${d.idadeAno}a`),
      datasets: [
        {
          label: 'Benefício estimado',
          data: dados.map(d => d.beneficioEstimado),
          borderColor: '#f97316', backgroundColor: gradB,
          borderWidth: 2, pointRadius: 0, tension: 0.4, fill: true,
        },
        {
          label: '% da média (eixo dir.)',
          data: dados.map(d => d.percentualMedia),
          borderColor: '#2dd4bf', backgroundColor: gradP,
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
          ticks: { color: '#2dd4bf', callback: v => v + '%' },
          grid: { drawOnChartArea: false },
          min: 0, max: 105,
        },
      },
    },
  });
}
