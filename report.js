/**
 * report.js v8
 * - KPIs, INSS, retirada, relatório completo
 * - PDF com gráficos, explicações personalizadas e dados embutidos
 * - PDF do INSS quando disponível
 * - Carregamento de PDF salvo
 */

/* ── KPIs ───────────────────────────────────────────────────── */
function renderizarKPIs(r, params) {
  document.getElementById('kpi-patrimonio').textContent   = formatarMoeda(r.patrimonioFinalNominal);
  document.getElementById('kpi-real').textContent         = formatarMoeda(r.patrimonioFinalReal);
  document.getElementById('kpi-real-sub').textContent     = `Em valores de hoje (${params.idadeAtual} anos)`;
  document.getElementById('kpi-liquido').textContent      = formatarMoeda(r.patrimonioLiquido);
  document.getElementById('kpi-ir-sub').textContent       = params.irModo === 'regressivo'
    ? `IR ${formatarPercent(r.aliquotaIR * 100)} sobre rendimentos`
    : 'Isento de IR (LCI/LCA)';
  document.getElementById('kpi-investido').textContent    = formatarMoeda(r.totalInvestido);
  document.getElementById('kpi-juros').textContent        = formatarMoeda(r.totalJuros);
  document.getElementById('kpi-juros-percent').textContent= `${formatarPercent(r.percentualJuros)} do patrimônio bruto`;
  document.getElementById('kpi-renda').textContent        = formatarMoeda(r.rendaMensalBR || r.rendaMensalEstimada);
  const rendaSub = document.getElementById('kpi-renda-sub');
  if (rendaSub) {
    rendaSub.textContent = r.idadeEsperada
      ? `3%/ano (padrão BR) · Expectativa IBGE: ${Math.round(r.idadeEsperada)} anos`
      : 'Taxa de retirada segura brasileira: 3%/ano';
  }
}

/* ── INSS ───────────────────────────────────────────────────── */
function renderizarINSS(r, params) {
  const card = document.getElementById('inss-card');
  if (!r.inssInfo) { card.style.display = 'none'; return; }
  card.style.display = '';
  document.getElementById('inss-beneficio').textContent  = formatarMoeda(r.inssInfo.beneficio);
  document.getElementById('inss-percentual').textContent = `${formatarPercent(r.inssInfo.percentual)} do salário médio`;
  document.getElementById('inss-total').textContent      = formatarMoeda((r.rendaMensalBR || r.rendaMensalEstimada) + r.inssInfo.beneficio);
}

/* ── Retirada ───────────────────────────────────────────────── */
function renderizarRetirada(ret, params) {
  const card = document.getElementById('retirada-card');
  if (!ret) { card.style.display = 'none'; return; }
  card.style.display = '';
  const ok = !ret.esgotado;
  document.getElementById('retirada-kpis').innerHTML = [
    { label: 'Duração',      value: `${ret.anosDuracao.toFixed(1)} anos`,                              cls: ok ? 'ok' : 'warn' },
    { label: 'Até a idade',  value: ok ? `${ret.idadeFim.toFixed(0)} anos` : `Esgota aos ${ret.idadeFim.toFixed(0)}a`, cls: ok ? 'ok' : 'warn' },
    { label: 'Total sacado', value: formatarMoeda(ret.totalSacado),                                    cls: '' },
    { label: 'Saldo final',  value: ok ? formatarMoeda(ret.saldoFinal) : 'R$ 0,00',                   cls: ok ? 'ok' : 'warn' },
  ].map(k => `<div class="retirada-kpi"><span class="retirada-kpi-label">${k.label}</span><span class="retirada-kpi-value ${k.cls}">${k.value}</span></div>`).join('');
}

/* ── Relatório detalhado ────────────────────────────────────── */
function renderizarRelatorio(r, params, ipcaInfo) {
  const { idadeAtual, idadeAposentadoria, valorInicial, aporteMensal,
          reajusteAnual, taxaAnual, taxaAdmin, inflacaoAnual, irModo, produtoId } = params;

  const itens = [
    { label: 'Período',                          value: `${r.totalAnos} anos (${r.totalMeses} meses)`,                              cls: '' },
    { label: 'Idades',                           value: `${idadeAtual} → ${idadeAposentadoria} anos`,                               cls: '' },
    { label: 'Patrimônio nominal',               value: formatarMoeda(r.patrimonioFinalNominal),                                    cls: 'highlight-gold' },
    { label: 'Patrimônio real (hoje)',            value: formatarMoeda(r.patrimonioFinalReal),                                       cls: 'highlight-teal' },
    { label: 'Patrimônio líquido (pós-IR)',      value: formatarMoeda(r.patrimonioLiquido),                                         cls: 'highlight-violet' },
    { label: 'Renda mensal (3%/ano BR)',         value: formatarMoeda(r.rendaMensalBR || r.rendaMensalEstimada),                    cls: 'highlight-green' },
    { label: 'Capital inicial',                  value: formatarMoeda(valorInicial),                                                cls: '' },
    { label: 'Aporte mensal inicial',            value: formatarMoeda(aporteMensal),                                               cls: '' },
    { label: 'Reajuste anual do aporte',         value: reajusteAnual > 0 ? `${formatarPercent(reajusteAnual)} a.a.` : 'Sem reajuste', cls: '' },
    { label: 'Total aportado',                   value: formatarMoeda(r.totalInvestido),                                           cls: '' },
    { label: 'Total de juros brutos',            value: formatarMoeda(r.totalJuros),                                               cls: 'highlight-green' },
    { label: 'IR sobre rendimentos',             value: r.obsIR || (irModo === 'isento' ? 'Isento' : `${formatarMoeda(r.irDevido)} (${formatarPercent(r.aliquotaIR * 100)})`), cls: '' },
    { label: 'Produto de investimento',          value: (typeof getProduto === 'function' ? getProduto(produtoId || 'tesouro_selic').nome : produtoId || 'Tesouro Selic'), cls: '' },
    { label: 'Come-cotas',                       value: r.temComeCotas ? 'Sim — antecipação semestral IR (mai/nov)' : 'Não',       cls: '' },
    { label: 'Taxa bruta / líquida',             value: `${formatarPercent(taxaAnual)} / ${formatarPercent(r.taxaLiquidaAnual)} a.a.`, cls: '' },
    { label: 'Taxa de administração',            value: `${formatarPercent(taxaAdmin)} a.a.`,                                      cls: '' },
    { label: 'Juro real líquido',                value: `${formatarPercent(r.juroRealAnual)} a.a.`,                                cls: '' },
    { label: 'Inflação utilizada',               value: `${formatarPercent(inflacaoAnual)} a.a. ${ipcaInfo?.fonte?.includes('BCB') ? '— IPCA real BCB' : '— manual'}`, cls: '' },
    { label: 'Inflação acumulada',               value: formatarPercent((r.inflacaoAcumuladaTotal - 1) * 100),                     cls: '' },
    { label: 'Multiplicador',                    value: `${r.multiplicador.toFixed(2)}×`,                                          cls: '' },
    { label: 'Expectativa de vida IBGE 2023',    value: r.idadeEsperada ? `até ~${Math.round(r.idadeEsperada)} anos (sobrevida: ${r.sobrevida} anos)` : '—', cls: '' },
  ];

  document.getElementById('report-content').innerHTML =
    itens.map(i => `<div class="report-item"><div class="report-item-label">${i.label}</div><div class="report-item-value ${i.cls}">${i.value}</div></div>`).join('') +
    `<div class="report-item report-item--aviso" style="grid-column:1/-1">
      <div class="report-item-label">⚠ Limitações desta simulação</div>
      <div class="report-item-value" style="font-size:.72rem;color:var(--text-muted);font-family:var(--font-sans)">
        Taxa de juros constante ao longo de todos os anos · IR por produto (regressivo/come-cotas/isento) ·
        INSS estimado pela fórmula EC 103/2019 sem CNIS individual · Taxa de retirada de 3%/ano
        calibrada para o Brasil · Expectativa de vida IBGE 2023 · Fins educacionais —
        não constitui recomendação de investimento.
      </div>
    </div>`;
}

/* ── Tabela anual ───────────────────────────────────────────── */
function renderizarTabelaAnual(r) {
  document.getElementById('projection-tbody').innerHTML = r.dadosAnuais.map(d => `
    <tr>
      <td>${d.ano}</td><td>${d.idadeAno}</td>
      <td>${formatarMoeda(d.aporteCorrente)}</td>
      <td>${formatarMoeda(d.totalInvestido)}</td>
      <td>${formatarMoeda(d.patrimonioNominal)}</td>
      <td>${formatarMoeda(d.valorReal)}</td>
      <td>${formatarMoeda(d.totalJuros)}</td>
    </tr>`).join('');
}

/* ── Texto copiável ─────────────────────────────────────────── */
function gerarTextoRelatorio(r, params) {
  const { idadeAtual, idadeAposentadoria, valorInicial, aporteMensal,
          taxaAnual, taxaAdmin, inflacaoAnual, irModo } = params;
  return [
    '═══════════════════════════════════════════════',
    '  SIMULAÇÃO DE APOSENTADORIA — SimulaAposentadoria v8',
    '═══════════════════════════════════════════════',
    `Data          : ${new Date().toLocaleDateString('pt-BR')}`,
    '', '— PARÂMETROS —',
    `Idades        : ${idadeAtual} → ${idadeAposentadoria} anos (${r.totalAnos} anos)`,
    `Capital ini.  : ${formatarMoeda(valorInicial)}`,
    `Aporte mensal : ${formatarMoeda(aporteMensal)}`,
    `Taxa bruta    : ${formatarPercent(taxaAnual)} a.a.`,
    `Taxa admin    : ${formatarPercent(taxaAdmin)} a.a.`,
    `Taxa líquida  : ${formatarPercent(r.taxaLiquidaAnual)} a.a.`,
    `Juro real     : ${formatarPercent(r.juroRealAnual)} a.a.`,
    `Inflação      : ${formatarPercent(inflacaoAnual)} a.a.`,
    `IR            : ${irModo === 'isento' ? 'Isento' : `${formatarPercent(r.aliquotaIR * 100)} (tabela regressiva)`}`,
    '', '— RESULTADO —',
    `Patrimônio nominal    : ${formatarMoeda(r.patrimonioFinalNominal)}`,
    `Patrimônio real       : ${formatarMoeda(r.patrimonioFinalReal)}`,
    `IR devido             : ${formatarMoeda(r.irDevido)}`,
    `Patrimônio líquido    : ${formatarMoeda(r.patrimonioLiquido)}`,
    `Total investido       : ${formatarMoeda(r.totalInvestido)}`,
    `Total juros           : ${formatarMoeda(r.totalJuros)}`,
    `Renda mensal (3%/BR)  : ${formatarMoeda(r.rendaMensalBR || r.rendaMensalEstimada)}`,
    `Multiplicador         : ${r.multiplicador.toFixed(2)}×`,
    '', '⚠ Estimativa educacional. Não constitui recomendação de investimento.',
    '═══════════════════════════════════════════════',
  ].join('\n');
}

/* ════════════════════════════════════════════════════════════
   GERADOR DE EXPLICAÇÕES PERSONALIZADAS
   Analisa os números e cria texto específico para cada usuário
════════════════════════════════════════════════════════════ */
function gerarExplicacoesPersonalizadas(r, params) {
  const { idadeAtual, idadeAposentadoria, valorInicial, aporteMensal,
          taxaAnual, inflacaoAnual, produtoId } = params;
  const renda    = r.rendaMensalBR || r.rendaMensalEstimada;
  const produto  = typeof getProduto === 'function' ? getProduto(produtoId || 'tesouro_selic') : { nome: 'Tesouro Selic' };
  const exps     = [];

  // ── 1. Visão geral personalizada ──
  let visaoGeral = `Você tem ${idadeAtual} anos e planeja se aposentar aos ${idadeAposentadoria} — `;
  visaoGeral += `${r.totalAnos} anos de acumulação. `;
  if (r.totalAnos >= 30) {
    visaoGeral += `Este é um prazo excelente. Os juros compostos têm tempo suficiente para trabalhar intensamente a seu favor.`;
  } else if (r.totalAnos >= 20) {
    visaoGeral += `É um prazo bom. Considere aumentar o aporte conforme sua renda crescer para potencializar o resultado.`;
  } else {
    visaoGeral += `O prazo é curto. Compensar com aportes maiores é fundamental — cada real extra agora tem impacto significativo.`;
  }
  exps.push({ titulo: 'Visão geral do seu plano', texto: visaoGeral });

  // ── 2. Poder dos juros compostos (personalizado) ──
  const pctJuros = r.percentualJuros;
  let jurosTexto = `Do seu patrimônio final de ${formatarCompacto(r.patrimonioFinalNominal)}, `;
  jurosTexto += `você investiu ${formatarCompacto(r.totalInvestido)} (${formatarPercent(r.percentualInvestido)}) `;
  jurosTexto += `e os juros geraram ${formatarCompacto(r.totalJuros)} (${formatarPercent(pctJuros)}). `;
  if (pctJuros > 60) {
    jurosTexto += `Isso significa que os juros trabalharam mais do que você — cada real que você guardou virou ${r.multiplicador.toFixed(1)} reais. `;
    jurosTexto += `Este é o efeito dos juros compostos no longo prazo.`;
  } else if (pctJuros > 40) {
    jurosTexto += `Os juros já superam o dobro da sua contribuição — o investimento está claramente funcionando.`;
  } else {
    jurosTexto += `Com mais tempo ou uma taxa maior, esse percentual cresceria significativamente.`;
  }
  exps.push({ titulo: 'O poder dos juros compostos no seu caso', texto: jurosTexto });

  // ── 3. Inflação e poder de compra ──
  const perdaInflacao = r.patrimonioFinalNominal - r.patrimonioFinalReal;
  let inflacaoTexto = `Seu patrimônio nominal será ${formatarCompacto(r.patrimonioFinalNominal)}, `;
  inflacaoTexto += `mas em valores de hoje isso equivale a ${formatarCompacto(r.patrimonioFinalReal)}. `;
  inflacaoTexto += `A inflação acumulada de ${formatarPercent((r.inflacaoAcumuladaTotal - 1) * 100)} nos ${r.totalAnos} anos `;
  inflacaoTexto += `consome ${formatarCompacto(perdaInflacao)} do poder de compra. `;
  inflacaoTexto += `Por isso é fundamental investir em produtos que rendam acima do IPCA — `;
  inflacaoTexto += `seu juro real de ${formatarPercent(r.juroRealAnual)} a.a. ${r.juroRealAnual > 0 ? 'está positivo, o que é correto' : 'está negativo, o que significa perda real de poder de compra'}.`;
  exps.push({ titulo: 'Inflação e poder de compra real', texto: inflacaoTexto });

  // ── 4. Renda na aposentadoria ──
  let rendaTexto = `Com a taxa de retirada segura de 3% ao ano (referência para o Brasil), `;
  rendaTexto += `seu patrimônio líquido de ${formatarCompacto(r.patrimonioLiquido)} gerará `;
  rendaTexto += `${formatarMoeda(renda)} por mês na aposentadoria. `;
  if (r.idadeEsperada) {
    rendaTexto += `Considerando a expectativa de vida do IBGE 2023 (${Math.round(r.idadeEsperada)} anos), `;
    rendaTexto += `você precisará que o patrimônio dure aproximadamente ${r.sobrevida} anos. `;
  }
  if (params.salarioMedio > 0) {
    const pctSalario = (renda / params.salarioMedio) * 100;
    rendaTexto += `Isso representa ${formatarPercent(pctSalario)} do seu salário atual. `;
    rendaTexto += pctSalario >= 70
      ? `A meta de 70% de reposição salarial está atingida — excelente planejamento.`
      : `A meta recomendada é 70% do salário atual — considere aumentar o aporte para chegar lá.`;
  }
  exps.push({ titulo: 'Sua renda mensal na aposentadoria', texto: rendaTexto });

  // ── 5. Produto e tributação ──
  let prodTexto = `Você escolheu ${produto.nome}. `;
  if (r.temComeCotas) {
    prodTexto += `Este produto tem come-cotas: o governo antecipa 15% do IR em maio e novembro sobre os rendimentos do período. `;
    prodTexto += `Isso reduz o capital disponível para render, com impacto médio de 0,1% a 0,3% a.a. no rendimento efetivo. `;
    prodTexto += `Já foi considerado no cálculo desta simulação.`;
  } else if (r.aliquotaIR === 0) {
    prodTexto += `Este produto é isento de Imposto de Renda para pessoa física — uma vantagem real no longo prazo. `;
    prodTexto += `Lembre-se da carência mínima de 12 meses para LCI/LCA.`;
  } else {
    prodTexto += `O IR de ${formatarPercent(r.aliquotaIR * 100)} incide sobre os rendimentos no momento do resgate. `;
    prodTexto += `Por isso o patrimônio líquido de ${formatarCompacto(r.patrimonioLiquido)} é menor que o nominal. `;
    prodTexto += `Quanto mais tempo o dinheiro ficar aplicado, menor a alíquota (mínimo 15% após 2 anos).`;
  }
  exps.push({ titulo: 'Produto e tributação no seu caso', texto: prodTexto });

  // ── 6. O que fazer agora ──
  let agoraTxt = '';
  const saude = r.saude;
  if (saude && saude.nivel.label === 'Insuficiente') {
    agoraTxt = `Seu plano atual está abaixo do recomendado. `;
    agoraTxt += `A ação mais eficiente agora é aumentar o aporte mensal — mesmo R$ 200 a mais por mês, `;
    agoraTxt += `com ${r.totalAnos} anos de prazo e ${formatarPercent(taxaAnual)} a.a., `;
    agoraTxt += `gera aproximadamente ${formatarCompacto(200 * ((Math.pow(1 + taxaAnualParaMensal(taxaAnual - (params.taxaAdmin || 0)), r.totalMeses) - 1) / taxaAnualParaMensal(taxaAnual - (params.taxaAdmin || 0))))} a mais no final.`;
  } else if (saude && saude.nivel.label === 'Regular') {
    agoraTxt = `Seu plano é regular. Algumas melhorias simples fariam grande diferença: `;
    agoraTxt += `reajustar o aporte pelo IPCA todo ano, reduzir a taxa de administração escolhendo `;
    agoraTxt += `produtos com menor custo (Tesouro Direto tem 0,20% a.a.), e manter a regularidade dos aportes sem interrupções.`;
  } else {
    agoraTxt = `Seu plano está bem estruturado. Para manter e melhorar: `;
    agoraTxt += `revise a simulação anualmente atualizando a Selic e o IPCA, `;
    agoraTxt += `reajuste o aporte conforme seu salário crescer, `;
    agoraTxt += `e diversifique entre produtos conforme o prazo se aproxima (reduzindo risco).`;
  }
  exps.push({ titulo: 'O que fazer a partir de agora', texto: agoraTxt });

  return exps;
}

/* ════════════════════════════════════════════════════════════
   PDF COMPLETO v8 — gráficos + explicações personalizadas
════════════════════════════════════════════════════════════ */
async function exportarPDF(r, params) {
  if (!r || !params) { alert('Faça uma simulação antes de exportar.'); return; }

  const btn = document.getElementById('btn-exportar-pdf');
  const textoOriginal = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = 'Gerando PDF...';

  // Anuncia para leitores de tela
  const srLive = document.getElementById('sr-live');
  if (srLive) srLive.textContent = 'Gerando relatório PDF, aguarde...';

  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const W = 210, M = 14, TW = W - M * 2;
    let y = 0;
    const produto = typeof getProduto === 'function' ? getProduto(params.produtoId || 'tesouro_selic') : { nome: 'Tesouro Selic' };
    const renda = r.rendaMensalBR || r.rendaMensalEstimada;

    /* ── Helper: nova página ── */
    const novaPagina = () => { doc.addPage(); y = 14; };
    const checkY = (needed = 12) => { if (y + needed > 280) novaPagina(); };

    /* ── Capa ── */
    doc.setFillColor(12, 13, 16);
    doc.rect(0, 0, W, 60, 'F');

    // Logo/título
    doc.setTextColor(201, 168, 76);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.text('SimulaAposentadoria', M, 18);
    doc.setFontSize(10);
    doc.setTextColor(122, 127, 145);
    doc.text('Relatório Personalizado de Aposentadoria', M, 27);
    doc.setFontSize(8);
    doc.text(`Gerado em ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR', {hour:'2-digit',minute:'2-digit'})}`, M, 34);
    doc.text(`${params.idadeAtual} → ${params.idadeAposentadoria} anos · ${produto.nome} · ${formatarPercent(params.taxaAnual)} bruto a.a.`, M, 40);
    doc.setTextColor(74, 79, 98);
    doc.text('Fins educacionais — não constitui recomendação de investimento', M, 48);

    // Linha dourada decorativa
    doc.setDrawColor(201, 168, 76);
    doc.setLineWidth(0.5);
    doc.line(M, 55, W - M, 55);
    y = 65;

    /* ── Helpers de layout ── */
    const secao = (titulo, cor = [201, 168, 76]) => {
      checkY(14);
      doc.setFillColor(...cor, 0.15);
      doc.setFillColor(20, 24, 32);
      doc.roundedRect(M, y, TW, 8, 2, 2, 'F');
      doc.setDrawColor(...cor);
      doc.setLineWidth(0.3);
      doc.line(M, y, M + 3, y + 8);
      doc.setTextColor(...cor);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(titulo, M + 6, y + 5.5);
      y += 12;
    };

    const linha = (label, valor, destaque = false, corValor = null) => {
      checkY(9);
      doc.setFillColor(18, 21, 28);
      doc.roundedRect(M, y, TW, 7.5, 1, 1, 'F');
      doc.setTextColor(90, 98, 118);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(String(label), M + 3, y + 5);
      if (corValor) doc.setTextColor(...corValor);
      else if (destaque) doc.setTextColor(232, 201, 122);
      else doc.setTextColor(210, 214, 224);
      doc.setFont('helvetica', 'bold');
      const valorStr = String(valor);
      doc.text(valorStr, M + TW - 3, y + 5, { align: 'right' });
      y += 8.5;
    };

    const paragrafo = (texto, maxW = TW) => {
      const linhas = doc.splitTextToSize(texto, maxW);
      const altura = linhas.length * 4.5 + 6;
      checkY(altura);
      doc.setFillColor(16, 19, 26);
      doc.roundedRect(M, y, TW, altura, 2, 2, 'F');
      doc.setTextColor(180, 186, 200);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.text(linhas, M + 4, y + 5);
      y += altura + 2;
    };

    /* ── Capturar gráfico principal ── */
    const mainCanvas = document.getElementById('main-chart');
    if (mainCanvas) {
      try {
        const imgData = mainCanvas.toDataURL('image/png');
        const ratio   = mainCanvas.height / mainCanvas.width;
        const imgH    = Math.min(ratio * TW, 70);
        checkY(imgH + 4);
        doc.addImage(imgData, 'PNG', M, y, TW, imgH);
        y += imgH + 6;
      } catch(e) { console.warn('Gráfico principal não capturado:', e); }
    }

    /* ── Capturar gráfico de retirada (se existir) ── */
    const retCanvas = document.getElementById('retirada-chart');
    if (retCanvas && retCanvas.width > 0) {
      try {
        const imgData = retCanvas.toDataURL('image/png');
        const ratio   = retCanvas.height / retCanvas.width;
        const imgH    = Math.min(ratio * TW, 50);
        checkY(imgH + 4);
        secao('FASE DE RETIRADA — Evolução do Saldo', [167, 139, 250]);
        doc.addImage(imgData, 'PNG', M, y, TW, imgH);
        y += imgH + 6;
      } catch(e) { /* sem gráfico */ }
    }

    /* ── Resumo executivo ── */
    secao('RESUMO EXECUTIVO', [201, 168, 76]);
    linha('Patrimônio final nominal',          formatarMoeda(r.patrimonioFinalNominal),      true, [232, 201, 122]);
    linha('Patrimônio real (poder de compra)', formatarMoeda(r.patrimonioFinalReal),          false,[61, 214, 200]);
    linha('Patrimônio líquido (pós-IR)',       formatarMoeda(r.patrimonioLiquido),            true, [167, 139, 250]);
    linha('Renda mensal segura (3%/ano BR)',   formatarMoeda(renda),                          true, [86, 217, 122]);
    if (r.idadeEsperada) linha('Expectativa de vida IBGE', `até ~${Math.round(r.idadeEsperada)} anos`);
    y += 3;

    /* ── Parâmetros ── */
    secao('PARÂMETROS DA SIMULAÇÃO', [100, 120, 180]);
    linha('Regime / perfil',        typeof getRegime === 'function' ? getRegime(params.regimeId || 'clt').nome : 'CLT/RGPS');
    linha('Período de acumulação',  `${params.idadeAtual} → ${params.idadeAposentadoria} anos (${r.totalAnos} anos)`);
    linha('Capital inicial',        formatarMoeda(params.valorInicial));
    linha('Aporte mensal inicial',  formatarMoeda(params.aporteMensal));
    if (params.reajusteAnual > 0) linha('Reajuste anual do aporte', `${formatarPercent(params.reajusteAnual)} a.a.`);
    linha('Produto de investimento', produto.nome);
    linha('Taxa bruta / líquida',   `${formatarPercent(params.taxaAnual)} / ${formatarPercent(r.taxaLiquidaAnual)} a.a.`);
    linha('Taxa de administração',  `${formatarPercent(params.taxaAdmin)} a.a.`);
    linha('Juro real líquido',      `${formatarPercent(r.juroRealAnual)} a.a.`);
    linha('Inflação (IPCA)',        `${formatarPercent(params.inflacaoAnual)} a.a.`);
    linha('IR / tributação',        r.obsIR || (params.irModo === 'isento' ? 'Isento de IR' : `${formatarPercent(r.aliquotaIR * 100)} regressivo`));
    linha('Come-cotas',             r.temComeCotas ? 'Sim (impacto calculado)' : 'Não');
    y += 3;

    /* ── Resultado detalhado ── */
    secao('RESULTADO DETALHADO', [86, 217, 122]);
    linha('Total aportado (vida toda)',   formatarMoeda(r.totalInvestido));
    linha('Total de juros brutos',        formatarMoeda(r.totalJuros),             true, [86, 217, 122]);
    linha('Juros como % do patrimônio',   formatarPercent(r.percentualJuros));
    linha('Multiplicador',                `${r.multiplicador.toFixed(2)}× o que você investiu`);
    linha('IR sobre rendimentos',         formatarMoeda(r.irDevido));
    linha('Inflação acumulada',           formatarPercent((r.inflacaoAcumuladaTotal - 1) * 100));
    y += 3;

    /* ── INSS (se disponível) ── */
    if (r.inssInfo) {
      secao('ESTIMATIVA DE BENEFÍCIO INSS', [245, 158, 11]);
      linha('Benefício INSS estimado',       formatarMoeda(r.inssInfo.beneficio),                   false,[245, 158, 11]);
      linha('% do salário médio',            `${formatarPercent(r.inssInfo.percentual)}`);
      linha('Renda total (privada + INSS)',   formatarMoeda(renda + r.inssInfo.beneficio),           true, [245, 158, 11]);
      if (r.inssInfo.observacao) {
        y += 2; paragrafo(`ℹ ${r.inssInfo.observacao}`);
      }
      y += 3;
    }

    /* ── SAÚDE DO PLANO ── */
    if (r.saude) {
      const corSaude = r.saude.nivel.label === 'Excelente' ? [86,217,122] :
                       r.saude.nivel.label === 'Bom'        ? [61,214,200] :
                       r.saude.nivel.label === 'Regular'    ? [245,158,11] : [232,96,90];
      secao(`SAÚDE DO PLANO: ${r.saude.nivel.label.toUpperCase()} (${r.saude.score}/100)`, corSaude);
      r.saude.criterios.forEach(c => {
        const cor = c.ok ? [86,217,122] : [232,96,90];
        linha(`${c.ok ? '✓' : '✗'} ${c.texto}`, '', false, cor);
      });
      y += 3;
    }

    /* ── Projeção anual (seleção) ── */
    secao('PROJEÇÃO ANUAL — SELEÇÃO DE MARCOS', [100, 120, 180]);
    const step = Math.max(1, Math.floor(r.dadosAnuais.length / 15));
    r.dadosAnuais
      .filter((_, i) => i % step === 0 || i === r.dadosAnuais.length - 1)
      .slice(0, 15)
      .forEach(d => linha(`Ano ${d.ano} (${d.idadeAno} anos)`, formatarMoeda(d.patrimonioNominal)));
    y += 3;

    /* ── Explicações personalizadas ── */
    novaPagina();
    secao('ANÁLISE PERSONALIZADA DO SEU PLANO', [61, 214, 200]);
    y += 2;

    const explicacoes = gerarExplicacoesPersonalizadas(r, params);
    explicacoes.forEach(exp => {
      checkY(30);
      // Título da seção de explicação
      doc.setTextColor(61, 214, 200);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text(exp.titulo, M, y);
      y += 5;
      // Texto personalizado
      paragrafo(exp.texto);
      y += 3;
    });

    /* ── Rodapé em todas as páginas ── */
    const totalPaginas = doc.getNumberOfPages();
    for (let pg = 1; pg <= totalPaginas; pg++) {
      doc.setPage(pg);
      doc.setDrawColor(40, 50, 70);
      doc.setLineWidth(0.3);
      doc.line(M, 287, W - M, 287);
      doc.setTextColor(60, 68, 88);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.text('SimulaAposentadoria v8 · Dados: Banco Central do Brasil (SGS) · Fins educacionais · Não constitui recomendação de investimento', W/2, 291, { align: 'center' });
      doc.text(`Página ${pg} de ${totalPaginas}`, W - M, 291, { align: 'right' });
    }

    /* ── Metadados para recarregar ── */
    const meta = JSON.stringify({ v: 8, params, ts: Date.now() });
    doc.setProperties({
      title: 'SimulaAposentadoria — Relatório Personalizado',
      subject: `Aposentadoria ${params.idadeAtual}→${params.idadeAposentadoria} anos`,
      author: `SIMULA_DATA:${meta}`,
      creator: 'SimulaAposentadoria v8',
    });

    const nomeArq = `simula-aposentadoria-${params.idadeAtual}a-${params.idadeAposentadoria}a-${new Date().toISOString().slice(0,10)}.pdf`;
    doc.save(nomeArq);

    if (srLive) srLive.textContent = 'Relatório PDF gerado e baixado com sucesso.';

  } catch(e) {
    alert('Erro ao gerar PDF: ' + e.message);
    console.error(e);
    if (srLive) srLive.textContent = 'Erro ao gerar o PDF.';
  } finally {
    btn.disabled = false;
    btn.innerHTML = textoOriginal;
  }
}

/* ════════════════════════════════════════════════════════════
   CARREGAR PDF — extrai parâmetros e reconstrói simulação
════════════════════════════════════════════════════════════ */
function inicializarCarregarPDF() {
  const input = document.getElementById('input-carregar-pdf');
  if (!input) return;
  input.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    input.value = '';
    const btn = document.getElementById('btn-carregar-pdf');
    const orig = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = 'Lendo PDF...';
    try {
      const params = await extrairParamsDoPDF(file);
      if (!params) {
        alert('Não foi possível ler os dados desta simulação.\nCertifique-se de que o PDF foi gerado por este simulador.');
        return;
      }
      document.dispatchEvent(new CustomEvent('pdf-carregado', { detail: params }));
    } catch(e) {
      alert('Erro ao ler o PDF: ' + e.message);
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  });
}

async function extrairParamsDoPDF(file) {
  const buffer = await file.arrayBuffer();
  const texto  = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  const marcador = 'SIMULA_DATA:';
  const idx = texto.indexOf(marcador);
  if (idx === -1) return null;
  let jsonStr = texto.slice(idx + marcador.length);
  const fim = jsonStr.indexOf(')');
  if (fim > 0) jsonStr = jsonStr.slice(0, fim);
  jsonStr = jsonStr.replace(/\\n/g, '').replace(/\\\\/g, '\\').replace(/\\r/g, '');
  try {
    const dados = JSON.parse(jsonStr);
    if (!dados.params || !dados.params.idadeAtual) return null;
    return dados.params;
  } catch { return null; }
}
