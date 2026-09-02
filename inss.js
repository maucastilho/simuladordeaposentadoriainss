/**
 * inss.js — Simulador de aposentadoria pública (RGPS/INSS e estimativa RPPS)
 *
 * Regras implementadas (EC 103/2019 + regras de transição):
 *
 * REGRAS PERMANENTES (quem entrou após nov/2019 ou optou):
 *   1. Aposentadoria programada urbana (RGPS)
 *   2. Servidor público civil (RPPS, estimativa geral)
 *   3. Professor da educação básica
 *   4. Trabalhador rural / segurado especial
 *   5. MEI
 *
 * REGRAS DE TRANSIÇÃO (quem já contribuía antes de nov/2019):
 *   1. Por pontos (progressivo até 105H/100M)
 *   2. Idade progressiva
 *
 * Fontes:
 *   EC 103/2019 — Emenda Constitucional da Reforma da Previdência
 *   IN PRES/INSS nº 128/2022 — Instrução Normativa do INSS
 *   Portal Meu INSS — gov.br/inss
 *   Teto INSS 2026: R$ 8.475,55
 *   Salário mínimo 2026: R$ 1.621,00
 */

function formatarMoeda(v) {
  if (isNaN(v) || v === null) return 'R$ 0,00';
  return v.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
  });
}

function formatarPercent(v, c = 2) {
  if (isNaN(v) || v === null) return '0,00%';
  return `${Number(v).toFixed(c).replace('.', ',')}%`;
}

function formatarCompacto(v) {
  if (isNaN(v) || v === null) return 'R$ 0';
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toFixed(1).replace('.', ',')} mi`;
  if (v >= 1_000) return `R$ ${(v / 1_000).toFixed(0)} mil`;
  return formatarMoeda(v);
}

/* ════════════════════════════════════════════════════════════
   CONSTANTES LEGAIS ATUAIS
════════════════════════════════════════════════════════════ */
const INSS_ATUAL = {
  ano:           2026,
  tetoINSS:      8475.55,
  salarioMinimo: 1621.00,
  anoReforma:    2019,
  mesReforma:    11, // novembro de 2019

  pontosTransicaoBase: { ano: 2024, H: 101, M: 91, limiteH: 105, limiteM: 100 },
  idadeTransicaoBase: { ano: 2024, H: 63.5, M: 58.5, limiteH: 65, limiteM: 62 },

  // Alíquotas INSS 2026 (progressiva por faixa)
  aliquotas: [
    { ate: 1621.00,  aliq: 0.075 },
    { ate: 2902.84,  aliq: 0.090 },
    { ate: 4354.27,  aliq: 0.120 },
    { ate: 8475.55,  aliq: 0.140 },
  ],
};

function getTetoPerfil(perfil) {
  return perfil.tetoRPPS
    ? Math.min(perfil.tetoRPPS, 46366.19)
    : INSS_ATUAL.tetoINSS;
}

function getRequisitosTransicao(perfilId, sexo) {
  if (perfilId === 'professor') {
    return {
      aceita: true,
      contribMin: sexo === 'F' ? 25 : 30,
      pontosBase: sexo === 'F' ? 86 : 96,
      pontosLimite: sexo === 'F' ? 100 : 105,
      idadeProgressivaBase: sexo === 'F' ? 53.5 : 58.5,
      idadeProgressivaLimite: sexo === 'F' ? 57 : 60,
      idadePedagio100: sexo === 'F' ? 52 : 55,
      permitePedagio50: false,
    };
  }

  if (['clt', 'contribuinte_individual'].includes(perfilId)) {
    return {
      aceita: true,
      contribMin: sexo === 'F' ? 30 : 35,
      pontosBase: sexo === 'F' ? 91 : 101,
      pontosLimite: sexo === 'F' ? 100 : 105,
      idadeProgressivaBase: sexo === 'F' ? 58.5 : 63.5,
      idadeProgressivaLimite: sexo === 'F' ? 62 : 65,
      idadePedagio100: sexo === 'F' ? 57 : 60,
      permitePedagio50: true,
    };
  }

  return { aceita: false };
}

/* ════════════════════════════════════════════════════════════
   PERFIS DE TRABALHADOR
════════════════════════════════════════════════════════════ */
const PERFIS_INSS = {
  clt: {
    nome: 'Empregado CLT (RGPS)',
    descricao: 'Empregado com carteira assinada. A contribuição mensal segue a tabela progressiva do INSS.',
    regra: 'permanente_idade',
    idadeMinH: 65, idadeMinM: 62,
    contribMinH: 20, contribMinM: 15,
  },
  contribuinte_individual: {
    nome: 'Autônomo / contribuinte individual',
    descricao: 'Contribuinte individual no plano normal de 20%, com base entre o salário mínimo e o teto do INSS.',
    regra: 'permanente_idade',
    idadeMinH: 65, idadeMinM: 62,
    contribMinH: 20, contribMinM: 15,
  },
  servidor_publico: {
    nome: 'Servidor público (RPPS)',
    descricao: 'Estimativa para servidor público civil em regime próprio. Regras de estados e municípios podem variar; esta versão usa referência geral pós-reforma.',
    regra: 'rpps',
    idadeMinH: 65, idadeMinM: 62,
    contribMinH: 25, contribMinM: 25,
    baseFormulaH: 20, baseFormulaM: 20,
    aliquota: 0.14,
    semTetoINSS: false, // limitado ao teto RPPS federal (simulação geral)
    tetoRPPS: 46366.19, // teto remuneratório STF 2026 (referência)
    obs: 'RPPS também pode exigir tempo mínimo no serviço público e no cargo, não informado nesta simulação.',
  },
  professor: {
    nome: 'Professor (magistério básico)',
    descricao: 'Professor da educação infantil, ensino fundamental ou médio, com tempo em atividade de magistério na educação básica.',
    regra: 'professor',
    idadeMinH: 60, idadeMinM: 57,
    contribMinH: 25, contribMinM: 25,
  },
  rural: {
    nome: 'Trabalhador Rural / Segurado Especial',
    descricao: 'Trabalhador rural e segurado especial. A regra básica usa 180 meses de atividade rural e benefício de 1 salário mínimo.',
    regra: 'rural',
    idadeMinH: 60, idadeMinM: 55,
    contribMinH: 15, contribMinM: 15,
    beneficioMax: INSS_ATUAL.salarioMinimo,
  },
  mei: {
    nome: 'MEI — Microempreendedor Individual',
    descricao: 'Contribui 5% do salário mínimo (R$ 81,05/mês em 2026). Benefício máximo = 1 salário mínimo.',
    regra: 'mei',
    idadeMinH: 65, idadeMinM: 62,
    contribMinH: 15, contribMinM: 15,
    aliquota: 0.05,
    beneficioMax: INSS_ATUAL.salarioMinimo,
    obs: 'Para aposentadoria por tempo, MEI precisa complementar para 11% do salário mínimo.',
  },
};

/* ════════════════════════════════════════════════════════════
   CÁLCULO DA CONTRIBUIÇÃO MENSAL (progressiva por faixas)
════════════════════════════════════════════════════════════ */
function calcularContribMensal(salarioBruto, perfilId) {
  const perfil = PERFIS_INSS[perfilId];
  if (!perfil) throw new Error('Perfil de trabalhador inválido.');

  // MEI: alíquota fixa sobre o salário mínimo
  if (perfilId === 'mei') {
    const contrib = INSS_ATUAL.salarioMinimo * 0.05;
    return { contrib, aliquotaEfetiva: salarioBruto > 0 ? contrib / salarioBruto : 0, tipo: 'fixa MEI (5% do SM)' };
  }

  if (perfilId === 'contribuinte_individual') {
    const base = Math.min(Math.max(salarioBruto, INSS_ATUAL.salarioMinimo), INSS_ATUAL.tetoINSS);
    const contrib = base * 0.20;
    return { contrib, aliquotaEfetiva: salarioBruto > 0 ? contrib / salarioBruto : 0.20, tipo: '20% contribuinte individual' };
  }

  if (perfilId === 'servidor_publico') {
    const base = Math.max(salarioBruto, 0);
    const contrib = base * 0.14;
    return { contrib, aliquotaEfetiva: 0.14, tipo: 'estimativa RPPS (14%)' };
  }

  if (perfilId === 'rural') {
    return { contrib: 0, aliquotaEfetiva: 0, tipo: 'não estimada para segurado especial' };
  }

  // Demais: tabela progressiva
  const base = Math.min(salarioBruto, INSS_ATUAL.tetoINSS);
  if (base <= 0) return { contrib: 0, aliquotaEfetiva: 0, tipo: 'progressiva RGPS' };
  let contrib = 0, anterior = 0;
  for (const f of INSS_ATUAL.aliquotas) {
    if (base <= anterior) break;
    const naFaixa = Math.min(base, f.ate) - anterior;
    contrib += naFaixa * f.aliq;
    anterior = f.ate;
    if (f.ate >= base) break;
  }
  return { contrib, aliquotaEfetiva: contrib / base, tipo: 'progressiva RGPS' };
}

/* ════════════════════════════════════════════════════════════
   PONTOS DE TRANSIÇÃO (T3) — ano específico
════════════════════════════════════════════════════════════ */
function getPontosTransicao(anoAposentadoria, sexo) {
  const base = INSS_ATUAL.pontosTransicaoBase;
  const anos = Math.max(0, anoAposentadoria - base.ano);
  return sexo === 'F'
    ? Math.min(base.limiteM, base.M + anos)
    : Math.min(base.limiteH, base.H + anos);
}

function getPontosTransicaoPerfil(anoAposentadoria, perfilId, sexo) {
  const req = getRequisitosTransicao(perfilId, sexo);
  if (!req.aceita) return null;
  const anos = Math.max(0, anoAposentadoria - 2024);
  return Math.min(req.pontosLimite, req.pontosBase + anos);
}

function getIdadeTransicao(anoAposentadoria, sexo) {
  const base = INSS_ATUAL.idadeTransicaoBase;
  const anos = Math.max(0, anoAposentadoria - base.ano);
  const acrescimo = anos * 0.5;
  return sexo === 'F'
    ? Math.min(base.limiteM, base.M + acrescimo)
    : Math.min(base.limiteH, base.H + acrescimo);
}

function getIdadeTransicaoPerfil(anoAposentadoria, perfilId, sexo) {
  const req = getRequisitosTransicao(perfilId, sexo);
  if (!req.aceita) return null;
  const anos = Math.max(0, anoAposentadoria - 2024);
  return Math.min(req.idadeProgressivaLimite, req.idadeProgressivaBase + anos * 0.5);
}

function formatarAnos(v) {
  return Number.isInteger(v) ? `${v}` : `${v.toFixed(1).replace('.', ',')}`;
}

/* ════════════════════════════════════════════════════════════
   CÁLCULO DO BENEFÍCIO — fórmula oficial EC 103/2019
════════════════════════════════════════════════════════════ */
function calcularBeneficio(mediaContrib, anosContrib, perfilId, sexo, idadeAposentadoria = null) {
  const perfil = PERFIS_INSS[perfilId];
  if (!perfil) throw new Error('Perfil de trabalhador inválido.');
  const TETO   = getTetoPerfil(perfil);
  const PISO   = INSS_ATUAL.salarioMinimo;
  const mediaLimitada = Math.min(mediaContrib, TETO);

  if (mediaLimitada <= 0) {
    return {
      beneficioBruto: 0,
      beneficioLiquido: 0,
      percentualMedia: 0,
      mediaLimitada: 0,
      anosParaCem: 0,
      obs: 'Informe o salário atual ou a média de contribuições para estimar o benefício.',
    };
  }

  // MEI e rural: benefício máximo = 1 salário mínimo
  if (perfil.beneficioMax) {
    return {
      beneficioBruto:    perfil.beneficioMax,
      beneficioLiquido:  perfil.beneficioMax, // piso é isento de IR
      percentualMedia:   Math.min(100, (perfil.beneficioMax / mediaLimitada) * 100),
      mediaLimitada,
      anosParaCem:       0,
      obs:               perfil.obs || `Benefício limitado a 1 salário mínimo (R$ ${formatarMoeda(perfil.beneficioMax)}).`,
    };
  }

  const media    = mediaLimitada;
  const baseFormula = sexo === 'F'
    ? (perfil.baseFormulaM || 15)
    : (perfil.baseFormulaH || 20);
  const anosAcima  = Math.max(0, anosContrib - baseFormula);
  const pct        = Math.min(60 + anosAcima * 2, 100);
  const bruto      = media * (pct / 100);
  const beneficioBruto  = Math.max(PISO, Math.min(bruto, TETO));

  // IR sobre o benefício INSS (tabela progressiva 2026).
  const beneficioLiquido = calcularIRBeneficioINSS(beneficioBruto, idadeAposentadoria);

  // Quantos anos ainda para atingir 100%
  const anosParaCem = Math.max(0, Math.ceil((100 - pct) / 2));

  let obs = '';
  if (pct < 100) {
    obs = `Com ${anosContrib} anos de contribuição você recebe ${pct}% da média. ` +
          `Para 100% da média, precisa de mais ${anosParaCem} anos pela fórmula geral.`;
  } else {
    obs = `Você atingiu 100% da média de contribuição.`;
  }
  if (perfil.obs) obs += ` ${perfil.obs}`;

  return { beneficioBruto, beneficioLiquido, percentualMedia: pct, mediaLimitada: media, anosParaCem, obs };
}

/* ── IR sobre benefício INSS 2026 ── */
function calcularIRBeneficioINSS(beneficio, idadeAposentadoria = null) {
  // Tabela progressiva IR 2026 (mensal), sem deduções pessoais.
  const isencao65 = idadeAposentadoria !== null && idadeAposentadoria >= 65 ? 1903.98 : 0;
  const baseTributavel = Math.max(0, beneficio - isencao65);
  const FAIXAS_IR = [
    { ate: 2428.80,  aliq: 0,     deducao: 0       },
    { ate: 2826.65,  aliq: 0.075, deducao: 182.16  },
    { ate: 3751.05,  aliq: 0.150, deducao: 394.16  },
    { ate: 4664.68,  aliq: 0.225, deducao: 675.49  },
    { ate: Infinity, aliq: 0.275, deducao: 908.73  },
  ];
  for (const f of FAIXAS_IR) {
    if (baseTributavel <= f.ate) {
      const ir = Math.max(0, baseTributavel * f.aliq - f.deducao);
      const reducao = baseTributavel <= 5000
        ? ir
        : baseTributavel <= 7350
          ? Math.max(0, 978.62 - 0.133145 * baseTributavel)
          : 0;
      return beneficio - Math.max(0, ir - reducao);
    }
  }
  return beneficio;
}

/* ════════════════════════════════════════════════════════════
   SIMULAÇÃO PRINCIPAL INSS
════════════════════════════════════════════════════════════ */
function simularINSS(params) {
  const {
    idadeAtual,
    idadeAposentadoria,
    sexo             = 'M',
    perfilId         = 'clt',
    salarioAtual     = 0,
    mediaContrib     = 0,  // média salarial de contribuição (pode ser diferente do salário atual)
    anosJaContrib    = 0,  // anos já contribuídos até hoje
    anosContrib2019  = null,
    tempoServicoPublico = null,
    tempoCargo       = null,
    estaEmTransicao  = false, // contribuía antes de nov/2019
    regraTransicao   = 'pontos', // 'pontos'|'idadeProgressiva'
    anoAtual         = new Date().getFullYear(),
  } = params;

  if (!idadeAtual || !idadeAposentadoria) throw new Error('Informe as idades.');
  if (idadeAposentadoria <= idadeAtual)   throw new Error('Aposentadoria deve ser após a idade atual.');

  const perfil         = PERFIS_INSS[perfilId];
  if (!perfil) throw new Error('Perfil de trabalhador inválido.');
  const anosAteAposentar = idadeAposentadoria - idadeAtual;
  const anoAposentadoria = anoAtual + anosAteAposentar;
  const totalAnosContrib = anosJaContrib + anosAteAposentar;
  const contribMinH      = perfil.contribMinH;
  const contribMinM      = perfil.contribMinM;
  const contribMin       = sexo === 'F'
    ? contribMinM
    : (estaEmTransicao && ['clt', 'contribuinte_individual'].includes(perfilId) ? 15 : contribMinH);
  const idadeMinPerfil   = sexo === 'F' ? perfil.idadeMinM : perfil.idadeMinH;

  // Média de contribuição: usa mediaContrib se informado, senão salário atual
  const mediaBase = mediaContrib > 0 ? mediaContrib : salarioAtual;

  // ── Contribuição mensal atual ──
  const contrib = calcularContribMensal(salarioAtual || mediaBase, perfilId);

  // ── Total contribuído ao longo da vida ──
  const totalMesesContrib = totalAnosContrib * 12;
  const totalContribPago  = contrib.contrib * totalMesesContrib;

  // ── Verificação de elegibilidade ──
  const elegibilidade = verificarElegibilidade({
    idadeAposentadoria, sexo, perfilId, totalAnosContrib,
    estaEmTransicao, regraTransicao, anoAposentadoria, anoAtual,
    anosContrib2019, tempoServicoPublico, tempoCargo,
  });

  // ── Cálculo do benefício ──
  const beneficio = calcularBeneficio(mediaBase, totalAnosContrib, perfilId, sexo, idadeAposentadoria);

  // ── Projeção mês a mês (acúmulo de contribuições) ──
  const projecaoAnual = [];
  for (let ano = 1; ano <= anosAteAposentar; ano++) {
    const anosContribAno = anosJaContrib + ano;
    const baseFormulaAno = sexo === 'F'
      ? (perfil.baseFormulaM || 15)
      : (perfil.baseFormulaH || 20);
    const anosAcima      = Math.max(0, anosContribAno - baseFormulaAno);
    const pct            = Math.min(60 + anosAcima * 2, 100);
    const benEst         = Math.max(
      INSS_ATUAL.salarioMinimo,
      Math.min(Math.min(mediaBase, getTetoPerfil(perfil)) * (pct / 100), getTetoPerfil(perfil))
    );

    projecaoAnual.push({
      ano,
      idadeAno:          idadeAtual + ano,
      anosContrib:       anosContribAno,
      percentualMedia:   pct,
      beneficioEstimado: benEst,
      beneficioLiquido:  calcularIRBeneficioINSS(benEst, idadeAtual + ano),
      pontos:            (idadeAtual + ano) + anosContribAno,
    });
  }

  // ── Cenários comparados ──
  const cenarios = gerarCenariosINSS({
    idadeAtual, sexo, perfilId, anosJaContrib,
    mediaBase, estaEmTransicao, anoAtual,
  });

  return {
    perfil,
    sexo,
    anosAteAposentar,
    totalAnosContrib,
    contribMin,
    idadeMinPerfil,
    anoAposentadoria,
    contrib,
    totalContribPago,
    elegibilidade,
    beneficio,
    projecaoAnual,
    cenarios,
  };
}

/* ════════════════════════════════════════════════════════════
   VERIFICAÇÃO DE ELEGIBILIDADE
════════════════════════════════════════════════════════════ */
function verificarElegibilidade(params) {
  const {
    idadeAposentadoria, sexo, perfilId, totalAnosContrib,
    estaEmTransicao, regraTransicao, anoAposentadoria,
    anosContrib2019 = null, tempoServicoPublico = null, tempoCargo = null,
  } = params;

  const perfil     = PERFIS_INSS[perfilId];
  if (!perfil) throw new Error('Perfil de trabalhador inválido.');
  const idadeMin   = sexo === 'F' ? perfil.idadeMinM : perfil.idadeMinH;
  const contribMin = sexo === 'F'
    ? perfil.contribMinM
    : (estaEmTransicao && ['clt', 'contribuinte_individual'].includes(perfilId) ? 15 : perfil.contribMinH);
  const resultados = [];

  const temIdade   = idadeAposentadoria >= idadeMin;
  const temContrib = totalAnosContrib >= contribMin;
  const detalhesBase = [
    { ok: temIdade,   texto: `Idade: ${idadeAposentadoria} anos (mín: ${idadeMin})` },
    { ok: temContrib, texto: `Contribuição: ${totalAnosContrib} anos (mín: ${contribMin})` },
  ];

  if (perfilId === 'servidor_publico') {
    const temServico = Number(tempoServicoPublico) >= 10;
    const temCargo = Number(tempoCargo) >= 5;
    detalhesBase.push(
      { ok: temServico, texto: `Serviço público: ${Number(tempoServicoPublico) || 0} anos (mín: 10)` },
      { ok: temCargo, texto: `Cargo atual: ${Number(tempoCargo) || 0} anos (mín: 5)` },
    );
  }

  resultados.push({
    regra: perfilId === 'servidor_publico'
      ? 'Aposentadoria voluntária (RPPS - regra geral)'
      : estaEmTransicao && ['clt', 'contribuinte_individual'].includes(perfilId)
        ? 'Aposentadoria por idade (regra de transição)'
        : 'Aposentadoria por Idade (regra permanente)',
    elegivel: detalhesBase.every(d => d.ok),
    detalhes: detalhesBase,
    obs: detalhesBase.every(d => d.ok)
      ? '✓ Elegível pela regra indicada.'
      : 'Ainda falta cumprir ao menos um requisito indicado acima.',
  });

  const transicaoReq = getRequisitosTransicao(perfilId, sexo);
  if (estaEmTransicao && transicaoReq.aceita) {
    const pontosNecessarios = getPontosTransicaoPerfil(anoAposentadoria, perfilId, sexo);
    const pontosAtuais = idadeAposentadoria + totalAnosContrib;
    resultados.push({
      regra: `T3 — Por Pontos (${pontosNecessarios >= transicaoReq.pontosLimite ? 'teto final' : anoAposentadoria})`,
      elegivel: pontosAtuais >= pontosNecessarios && totalAnosContrib >= transicaoReq.contribMin,
      detalhes: [
        { ok: pontosAtuais >= pontosNecessarios, texto: `Pontos: ${pontosAtuais} (idade + contribuição) → necessário: ${pontosNecessarios}` },
        { ok: totalAnosContrib >= transicaoReq.contribMin, texto: `Contribuição mínima: ${transicaoReq.contribMin} anos` },
      ],
      obs: `Regra de transição por pontos. Limite final: ${transicaoReq.pontosLimite} pontos.`,
    });

    const idadeMinT4 = getIdadeTransicaoPerfil(anoAposentadoria, perfilId, sexo);
    resultados.push({
      regra: `T4 — Idade Progressiva (${anoAposentadoria})`,
      elegivel: idadeAposentadoria >= idadeMinT4 && totalAnosContrib >= transicaoReq.contribMin,
      detalhes: [
        { ok: idadeAposentadoria >= idadeMinT4, texto: `Idade: ${idadeAposentadoria} (mín ${anoAposentadoria}: ${formatarAnos(idadeMinT4)})` },
        { ok: totalAnosContrib >= transicaoReq.contribMin, texto: `Contribuição: ${totalAnosContrib} anos (mín: ${transicaoReq.contribMin})` },
      ],
      obs: `Idade mínima progressiva até ${formatarAnos(transicaoReq.idadeProgressivaLimite)} anos para este perfil.`,
    });

    const temDado2019 = typeof anosContrib2019 === 'number' && !isNaN(anosContrib2019) && anosContrib2019 > 0;
    const faltava2019 = temDado2019 ? Math.max(0, transicaoReq.contribMin - anosContrib2019) : null;

    if (transicaoReq.permitePedagio50) {
      const podePedagio50 = temDado2019 && faltava2019 > 0 && faltava2019 <= 2;
      const totalPedagio50 = temDado2019 ? transicaoReq.contribMin + faltava2019 * 0.5 : null;
      resultados.push({
        regra: 'T5 — Pedágio de 50%',
        elegivel: podePedagio50 && totalAnosContrib >= totalPedagio50,
        detalhes: [
          { ok: temDado2019, texto: temDado2019 ? `Contribuição em 13/11/2019: ${formatarAnos(anosContrib2019)} anos` : 'Informe a contribuição em 13/11/2019' },
          { ok: podePedagio50, texto: temDado2019 ? `Faltava: ${formatarAnos(faltava2019)} anos (máx: 2)` : 'Depende do tempo que faltava em 13/11/2019' },
          { ok: temDado2019 && totalAnosContrib >= totalPedagio50, texto: temDado2019 ? `Contribuição exigida: ${formatarAnos(totalPedagio50)} anos` : 'Contribuição exigida depende do dado de 2019' },
        ],
        obs: 'Regra sem idade mínima para quem estava a até 2 anos do tempo mínimo em 13/11/2019.',
      });
    }

    const totalPedagio100 = temDado2019 ? transicaoReq.contribMin + faltava2019 : null;
    resultados.push({
      regra: 'T6 — Pedágio de 100%',
      elegivel: temDado2019 && idadeAposentadoria >= transicaoReq.idadePedagio100 && totalAnosContrib >= totalPedagio100,
      detalhes: [
        { ok: idadeAposentadoria >= transicaoReq.idadePedagio100, texto: `Idade: ${idadeAposentadoria} anos (mín: ${transicaoReq.idadePedagio100})` },
        { ok: temDado2019, texto: temDado2019 ? `Contribuição em 13/11/2019: ${formatarAnos(anosContrib2019)} anos` : 'Informe a contribuição em 13/11/2019' },
        { ok: temDado2019 && totalAnosContrib >= totalPedagio100, texto: temDado2019 ? `Contribuição exigida: ${formatarAnos(totalPedagio100)} anos` : 'Contribuição exigida depende do dado de 2019' },
      ],
      obs: 'Exige cumprir o dobro do tempo que faltava em 13/11/2019 para atingir o tempo mínimo.',
    });
  } else if (estaEmTransicao) {
    resultados.push({
      regra: 'Regras de transição',
      elegivel: false,
      detalhes: [
        { ok: false, texto: 'As regras de transição variam para este perfil e dependem do histórico em 13/11/2019.' },
      ],
      obs: 'Use o resultado permanente como estimativa inicial e confira o caso no Meu INSS ou no órgão responsável.',
    });
  }

  const elegiveisCount = resultados.filter(r => r.elegivel).length;
  return {
    resultados,
    algumElegivel: elegiveisCount > 0,
    melhorRegra: resultados.find(r => r.elegivel) || null,
  };
}


/* ════════════════════════════════════════════════════════════
   CENÁRIOS — quando se aposentar mais cedo ou mais tarde
════════════════════════════════════════════════════════════ */
function gerarCenariosINSS(params) {
  const { idadeAtual, sexo, perfilId, anosJaContrib, mediaBase, estaEmTransicao, anoAtual } = params;
  const perfil   = PERFIS_INSS[perfilId];
  const idadeMin = sexo === 'F' ? perfil.idadeMinM : perfil.idadeMinH;

  const idades = [];
  const inicio = Math.max(idadeMin, idadeAtual + 1);
  for (let id = inicio; id <= Math.min(75, inicio + 15); id++) idades.push(id);

  return idades.map(idadeApo => {
    const anosAte    = idadeApo - idadeAtual;
    const totalContr = anosJaContrib + anosAte;
    const contribMin = sexo === 'F'
      ? perfil.contribMinM
      : (estaEmTransicao && ['clt', 'contribuinte_individual'].includes(perfilId) ? 15 : perfil.contribMinH);
    const baseFormula = sexo === 'F'
      ? (perfil.baseFormulaM || 15)
      : (perfil.baseFormulaH || 20);
    const anosAcima  = Math.max(0, totalContr - baseFormula);
    const pct        = Math.min(60 + anosAcima * 2, 100);
    const tetoPerfil = getTetoPerfil(perfil);
    const media      = Math.min(mediaBase, tetoPerfil);
    const ben        = Math.max(INSS_ATUAL.salarioMinimo, Math.min(media * (pct / 100), tetoPerfil));
    const benLiq     = calcularIRBeneficioINSS(ben, idadeApo);
    const pontos     = idadeApo + totalContr;
    const elegivel   = idadeApo >= idadeMin && totalContr >= contribMin;

    return {
      idadeAposentadoria: idadeApo,
      anosAte,
      totalAnosContrib: totalContr,
      percentualMedia:  pct,
      beneficioBruto:   ben,
      beneficioLiquido: benLiq,
      pontos,
      elegivel,
    };
  });
}

/* ════════════════════════════════════════════════════════════
   EXPECTATIVA DE VIDA E RETORNO TOTAL
════════════════════════════════════════════════════════════ */
function calcularRetornoTotal(beneficioMensal, idadeAposentadoria, sexo, totalContribPago) {
  // Sobrevida aproximada para transformar o benefício mensal em uma projeção simples.
  const tabua = sexo === 'F'
    ? { 55:32, 57:30, 60:27, 62:25, 65:22, 70:18, 75:14 }
    : { 55:27, 60:22, 65:19, 70:15, 75:11 };
  const idades = Object.keys(tabua).map(Number).sort((a,b)=>a-b);
  let sobrevida = tabua[idades[idades.length-1]];
  for (let i = 0; i < idades.length - 1; i++) {
    if (idadeAposentadoria >= idades[i] && idadeAposentadoria <= idades[i+1]) {
      const t = (idadeAposentadoria - idades[i]) / (idades[i+1] - idades[i]);
      sobrevida = Math.round(tabua[idades[i]] * (1-t) + tabua[idades[i+1]] * t);
      break;
    }
  }
  if (idadeAposentadoria < idades[0]) sobrevida = tabua[idades[0]];

  const totalReceber  = beneficioMensal * 12 * sobrevida;
  const retornoTotal  = totalReceber - totalContribPago;
  const multiplicador = totalContribPago > 0 ? totalReceber / totalContribPago : 0;

  return { sobrevida, idadeEsperada: idadeAposentadoria + sobrevida, totalReceber, retornoTotal, multiplicador };
}
