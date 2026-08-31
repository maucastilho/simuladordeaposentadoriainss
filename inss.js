/**
 * inss.js — Simulador específico de Aposentadoria pelo INSS
 *
 * Regras implementadas (EC 103/2019 + regras de transição):
 *
 * REGRAS PERMANENTES (quem entrou após nov/2019 ou optou):
 *   1. Aposentadoria por Idade
 *   2. Aposentadoria Especial (atividade de risco)
 *   3. Professor
 *   4. Rural
 *   5. MEI
 *
 * REGRAS DE TRANSIÇÃO (quem já contribuía antes de nov/2019):
 *   T1. Pedágio de 50%
 *   T2. Pedágio de 100%
 *   T3. Por Pontos (progressivo até 2028)
 *   T4. Por Idade Progressiva
 *
 * Fontes:
 *   EC 103/2019 — Emenda Constitucional da Reforma da Previdência
 *   IN PRES/INSS nº 128/2022 — Instrução Normativa do INSS
 *   Portal Meu INSS — gov.br/inss
 *   Teto INSS 2025: R$ 8.157,41
 *   Salário mínimo 2025: R$ 1.518,00
 */

/* ════════════════════════════════════════════════════════════
   CONSTANTES LEGAIS 2025
════════════════════════════════════════════════════════════ */
const INSS_2025 = {
  tetoINSS:      8157.41,
  salarioMinimo: 1518.00,
  anoReforma:    2019,
  mesReforma:    11, // novembro de 2019

  // Pontos de transição por ano (T3)
  pontosTransicao: {
    2024: { H: 99,  M: 89  },
    2025: { H: 100, M: 90  },
    2026: { H: 101, M: 91  },
    2027: { H: 102, M: 92  },
    2028: { H: 105, M: 100 }, // teto final
  },

  // Idade progressiva de transição (T4) por ano
  idadeTransicao: {
    2024: { H: 64, M: 60 },
    2025: { H: 64, M: 61 },
    2026: { H: 65, M: 61 },
    2027: { H: 65, M: 62 },
    2028: { H: 65, M: 62 }, // teto = regra permanente
  },

  // Alíquotas INSS 2025 (progressiva por faixa)
  aliquotas: [
    { ate: 1518.00,  aliq: 0.075 },
    { ate: 2793.88,  aliq: 0.090 },
    { ate: 4190.83,  aliq: 0.120 },
    { ate: 8157.41,  aliq: 0.140 },
  ],
};

/* ════════════════════════════════════════════════════════════
   PERFIS DE TRABALHADOR
════════════════════════════════════════════════════════════ */
const PERFIS_INSS = {
  clt_autonomo: {
    nome: 'CLT / Autônomo',
    descricao: 'Empregado com carteira assinada, trabalhador autônomo ou contribuinte individual.',
    regra: 'permanente_idade',
    idadeMinH: 65, idadeMinM: 62,
    contribMinH: 20, contribMinM: 15,
  },
  servidor_federal: {
    nome: 'Servidor Público Federal',
    descricao: 'Estatutário federal com RPPS. Alíquota de 14%. Compulsório aos 75 anos.',
    regra: 'rpps',
    idadeMinH: 65, idadeMinM: 62,
    contribMinH: 25, contribMinM: 25,
    tempoServPublico: 10,
    tempoCargo: 5,
    aliquota: 0.14,
    compulsorio: 75,
  },
  professor: {
    nome: 'Professor (magistério básico)',
    descricao: 'Docência exclusiva na educação básica (infantil, fundamental, médio). Diretores não têm direito.',
    regra: 'professor',
    idadeMinH: 60, idadeMinM: 57,
    contribMinH: 25, contribMinM: 20,
  },
  rural: {
    nome: 'Trabalhador Rural / Segurado Especial',
    descricao: 'Produtor rural familiar, pescador artesanal, garimpeiro. Benefício máximo = 1 salário mínimo.',
    regra: 'rural',
    idadeMinH: 60, idadeMinM: 55,
    contribMinH: 15, contribMinM: 15,
    beneficioMax: INSS_2025.salarioMinimo,
  },
  mei: {
    nome: 'MEI — Microempreendedor Individual',
    descricao: 'Contribui 5% do salário mínimo (≈ R$ 75,90/mês). Benefício máximo = 1 salário mínimo.',
    regra: 'mei',
    idadeMinH: 65, idadeMinM: 62,
    contribMinH: 15, contribMinM: 15,
    aliquota: 0.05,
    beneficioMax: INSS_2025.salarioMinimo,
    obs: 'Para aposentadoria por tempo, MEI precisa complementar para 11% do salário mínimo.',
  },
  especial: {
    nome: 'Aposentadoria Especial (atividade de risco)',
    descricao: 'Exposição a agentes nocivos (ruído, químicos, etc.) comprovada por laudo pericial (LTCAT/PPP).',
    regra: 'especial',
    idadeMinH: null, idadeMinM: null, // sem idade mínima
    contribMinH: 25, contribMinM: 25, // 15, 20 ou 25 anos conforme grau de risco
    obs: 'Tempo varia conforme o grau de risco: 15, 20 ou 25 anos. Requer LTCAT e PPP da empresa.',
  },
};

/* ════════════════════════════════════════════════════════════
   CÁLCULO DA CONTRIBUIÇÃO MENSAL (progressiva por faixas)
════════════════════════════════════════════════════════════ */
function calcularContribMensal(salarioBruto, perfilId) {
  const perfil = PERFIS_INSS[perfilId];

  // MEI: alíquota fixa sobre o salário mínimo
  if (perfilId === 'mei') {
    const contrib = INSS_2025.salarioMinimo * 0.05;
    return { contrib, aliquotaEfetiva: contrib / salarioBruto, tipo: 'fixa MEI (5% do SM)' };
  }

  // Servidor: 14% flat
  if (perfilId === 'servidor_federal') {
    const base   = Math.min(salarioBruto, INSS_2025.tetoINSS);
    const contrib = base * 0.14;
    return { contrib, aliquotaEfetiva: 0.14, tipo: 'RPPS 14%' };
  }

  // Demais: tabela progressiva
  const base = Math.min(salarioBruto, INSS_2025.tetoINSS);
  let contrib = 0, anterior = 0;
  for (const f of INSS_2025.aliquotas) {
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
  const anos = Object.keys(INSS_2025.pontosTransicao).map(Number).sort((a,b)=>a-b);
  // Se ano >= 2028, usa o teto final
  if (anoAposentadoria >= 2028) {
    return sexo === 'F' ? 100 : 105;
  }
  const chave = anos.find(a => a >= anoAposentadoria) || 2028;
  return sexo === 'F'
    ? INSS_2025.pontosTransicao[chave].M
    : INSS_2025.pontosTransicao[chave].H;
}

function getIdadeTransicao(anoAposentadoria, sexo) {
  const anos = Object.keys(INSS_2025.idadeTransicao).map(Number).sort((a,b)=>a-b);
  if (anoAposentadoria >= 2028) return sexo === 'F' ? 62 : 65;
  const chave = anos.find(a => a >= anoAposentadoria) || 2028;
  return sexo === 'F'
    ? INSS_2025.idadeTransicao[chave].M
    : INSS_2025.idadeTransicao[chave].H;
}

/* ════════════════════════════════════════════════════════════
   CÁLCULO DO BENEFÍCIO — fórmula oficial EC 103/2019
════════════════════════════════════════════════════════════ */
function calcularBeneficio(mediaContrib, anosContrib, perfilId, sexo) {
  const perfil = PERFIS_INSS[perfilId];
  const TETO   = INSS_2025.tetoINSS;
  const PISO   = INSS_2025.salarioMinimo;

  // MEI e rural: benefício máximo = 1 salário mínimo
  if (perfil.beneficioMax) {
    return {
      beneficioBruto:    perfil.beneficioMax,
      beneficioLiquido:  perfil.beneficioMax, // piso é isento de IR
      percentualMedia:   Math.min(100, (perfil.beneficioMax / Math.min(mediaContrib, TETO)) * 100),
      mediaLimitada:     Math.min(mediaContrib, TETO),
      anosParaCem:       0,
      obs:               perfil.obs || `Benefício limitado a 1 salário mínimo (R$ ${formatarMoeda(perfil.beneficioMax)}).`,
    };
  }

  const media    = Math.min(mediaContrib, TETO);
  const contribMin = sexo === 'F' ? perfil.contribMinM : perfil.contribMinH;
  const anosAcima  = Math.max(0, anosContrib - contribMin);
  const pct        = Math.min(60 + anosAcima * 2, 100);
  const bruto      = media * (pct / 100);
  const beneficioBruto  = Math.max(PISO, Math.min(bruto, TETO));

  // IR sobre o benefício INSS (tabela progressiva 2025 — isenção até R$ 2.259,20)
  const beneficioLiquido = calcularIRBeneficioINSS(beneficioBruto);

  // Quantos anos ainda para atingir 100%
  const anosParaCem = Math.max(0, Math.ceil((100 - pct) / 2));

  let obs = '';
  if (pct < 100) {
    obs = `Com ${anosContrib} anos de contribuição você recebe ${pct}% da média. ` +
          `Para 100% precisa de mais ${anosParaCem} anos (total: ${contribMin + 20} anos).`;
  } else {
    obs = `Você atingiu 100% da média de contribuição.`;
  }

  return { beneficioBruto, beneficioLiquido, percentualMedia: pct, mediaLimitada: media, anosParaCem, obs };
}

/* ── IR sobre benefício INSS 2025 ── */
function calcularIRBeneficioINSS(beneficio) {
  // Isenção total para maiores de 65 anos com benefício até R$ 2.259,20
  // Para fins da simulação, considera isenção parcial
  // Tabela progressiva IR 2025 (mensal):
  const FAIXAS_IR = [
    { ate: 2259.20,  aliq: 0,    deducao: 0       },
    { ate: 2826.65,  aliq: 0.075, deducao: 169.44  },
    { ate: 3751.05,  aliq: 0.15,  deducao: 381.44  },
    { ate: 4664.68,  aliq: 0.225, deducao: 662.77  },
    { ate: Infinity, aliq: 0.275, deducao: 896.00  },
  ];
  for (const f of FAIXAS_IR) {
    if (beneficio <= f.ate) {
      const ir = Math.max(0, beneficio * f.aliq - f.deducao);
      return beneficio - ir;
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
    perfilId         = 'clt_autonomo',
    salarioAtual     = 0,
    mediaContrib     = 0,  // média salarial de contribuição (pode ser diferente do salário atual)
    anosJaContrib    = 0,  // anos já contribuídos até hoje
    estaEmTransicao  = false, // contribuía antes de nov/2019
    regraTransicao   = 'pontos', // 'pedagio50'|'pedagio100'|'pontos'|'idadeProgressiva'
    anoAtual         = new Date().getFullYear(),
  } = params;

  if (!idadeAtual || !idadeAposentadoria) throw new Error('Informe as idades.');
  if (idadeAposentadoria <= idadeAtual)   throw new Error('Aposentadoria deve ser após a idade atual.');

  const perfil         = PERFIS_INSS[perfilId];
  const anosAteAposentar = idadeAposentadoria - idadeAtual;
  const anoAposentadoria = anoAtual + anosAteAposentar;
  const totalAnosContrib = anosJaContrib + anosAteAposentar;
  const contribMinH      = perfil.contribMinH;
  const contribMinM      = perfil.contribMinM;
  const contribMin       = sexo === 'F' ? contribMinM : contribMinH;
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
    estaEmTransicao, regraTransicao, anoAposentadoria,
  });

  // ── Cálculo do benefício ──
  const beneficio = calcularBeneficio(mediaBase, totalAnosContrib, perfilId, sexo);

  // ── Projeção mês a mês (acúmulo de contribuições) ──
  const projecaoAnual = [];
  for (let ano = 1; ano <= anosAteAposentar; ano++) {
    const anosContribAno = anosJaContrib + ano;
    const contribMinAno  = sexo === 'F' ? contribMinM : contribMinH;
    const anosAcima      = Math.max(0, anosContribAno - contribMinAno);
    const pct            = Math.min(60 + anosAcima * 2, 100);
    const benEst         = Math.max(
      INSS_2025.salarioMinimo,
      Math.min(Math.min(mediaBase, INSS_2025.tetoINSS) * (pct / 100), INSS_2025.tetoINSS)
    );

    projecaoAnual.push({
      ano,
      idadeAno:          idadeAtual + ano,
      anosContrib:       anosContribAno,
      percentualMedia:   pct,
      beneficioEstimado: benEst,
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
  } = params;

  const perfil     = PERFIS_INSS[perfilId];
  const idadeMin   = sexo === 'F' ? perfil.idadeMinM : perfil.idadeMinH;
  const contribMin = sexo === 'F' ? perfil.contribMinM : perfil.contribMinH;
  const resultados = [];

  // ── REGRA PERMANENTE (pós-reforma) ──
  const temIdade   = idadeAposentadoria >= idadeMin;
  const temContrib = totalAnosContrib >= contribMin;

  resultados.push({
    regra:   'Aposentadoria por Idade (regra permanente)',
    elegivel: temIdade && temContrib,
    detalhes: [
      { ok: temIdade,   texto: `Idade: ${idadeAposentadoria} anos (mín: ${idadeMin})` },
      { ok: temContrib, texto: `Contribuição: ${totalAnosContrib} anos (mín: ${contribMin})` },
    ],
    obs: temIdade && temContrib
      ? `✓ Elegível pela regra permanente.`
      : !temIdade
        ? `Precisa de mais ${idadeMin - idadeAposentadoria} anos de idade.`
        : `Precisa de mais ${contribMin - totalAnosContrib} anos de contribuição.`,
  });

  // ── REGRAS DE TRANSIÇÃO (só para quem contribuía antes de nov/2019) ──
  if (estaEmTransicao) {

    // T1 — Pedágio 50%
    const contribMinT1 = sexo === 'F' ? 30 : 35;
    const faltavaT1    = Math.max(0, contribMinT1 - (totalAnosContrib - (anoAposentadoria - anoAtualINSS())));
    const pedagioT1    = Math.ceil(faltavaT1 * 0.5);
    const elegT1       = totalAnosContrib >= contribMinT1 + pedagioT1;
    resultados.push({
      regra:    'T1 — Pedágio de 50%',
      elegivel:  elegT1,
      detalhes: [
        { ok: elegT1, texto: `Precisa de ${contribMinT1} anos + 50% do tempo restante em nov/2019.` },
      ],
      obs: `Pedágio de 50% sobre o tempo que faltava em nov/2019. ${elegT1 ? '✓ Elegível.' : 'Verifique sua situação em nov/2019 no Meu INSS.'}`,
    });

    // T2 — Pedágio 100%
    const contribMinT2 = sexo === 'F' ? 30 : 35;
    const elegT2       = totalAnosContrib >= contribMinT2;
    const idadeMinT2   = sexo === 'F' ? 57 : 60;
    resultados.push({
      regra:    'T2 — Pedágio de 100%',
      elegivel:  elegT2 && idadeAposentadoria >= idadeMinT2,
      detalhes: [
        { ok: elegT2,                               texto: `Contribuição: ${totalAnosContrib} anos (mín: ${contribMinT2})` },
        { ok: idadeAposentadoria >= idadeMinT2,     texto: `Idade: ${idadeAposentadoria} (mín: ${idadeMinT2})` },
      ],
      obs: `${contribMinT2} anos de contribuição + ${idadeMinT2} anos de idade. Benefício integral.`,
    });

    // T3 — Por Pontos
    const pontosNecessarios = getPontosTransicao(anoAposentadoria, sexo);
    const pontosAtuais      = idadeAposentadoria + totalAnosContrib;
    const eligT3            = pontosAtuais >= pontosNecessarios && totalAnosContrib >= (sexo === 'F' ? 30 : 35);
    resultados.push({
      regra:    `T3 — Por Pontos (${anoAposentadoria >= 2028 ? 'teto final' : anoAposentadoria})`,
      elegivel:  eligT3,
      detalhes: [
        { ok: pontosAtuais >= pontosNecessarios, texto: `Pontos: ${pontosAtuais} (idade + contribuição) → necessário: ${pontosNecessarios}` },
        { ok: totalAnosContrib >= (sexo==='F'?30:35), texto: `Contribuição mínima: ${sexo==='F'?30:35} anos` },
      ],
      obs: `Pontos = idade + anos de contribuição. Limite final em 2028: ${sexo === 'F' ? 100 : 105} pontos.`,
    });

    // T4 — Idade Progressiva
    const idadeMinT4 = getIdadeTransicao(anoAposentadoria, sexo);
    const eligT4     = idadeAposentadoria >= idadeMinT4 && totalAnosContrib >= (sexo === 'F' ? 15 : 20);
    resultados.push({
      regra:    `T4 — Idade Progressiva (${anoAposentadoria})`,
      elegivel:  eligT4,
      detalhes: [
        { ok: idadeAposentadoria >= idadeMinT4,         texto: `Idade: ${idadeAposentadoria} (mín ${anoAposentadoria}: ${idadeMinT4})` },
        { ok: totalAnosContrib >= (sexo==='F'?15:20),   texto: `Contribuição: ${totalAnosContrib} anos` },
      ],
      obs: `Idade mínima aumenta progressivamente até 2028 (65H/62M). Atingindo o teto iguala à regra permanente.`,
    });
  }

  const elegiveisCount = resultados.filter(r => r.elegivel).length;
  return {
    resultados,
    algumElegivel: elegiveisCount > 0,
    melhorRegra:   resultados.find(r => r.elegivel) || null,
  };
}

function anoAtualINSS() { return new Date().getFullYear(); }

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
    const contribMin = sexo === 'F' ? perfil.contribMinM : perfil.contribMinH;
    const anosAcima  = Math.max(0, totalContr - contribMin);
    const pct        = Math.min(60 + anosAcima * 2, 100);
    const media      = Math.min(mediaBase, INSS_2025.tetoINSS);
    const ben        = Math.max(INSS_2025.salarioMinimo, Math.min(media * (pct / 100), INSS_2025.tetoINSS));
    const benLiq     = calcularIRBeneficioINSS(ben);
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
  // Expectativa de vida IBGE 2023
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
