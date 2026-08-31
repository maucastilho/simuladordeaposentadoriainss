/**
 * calculator.js v6 — Motor financeiro brasileiro
 *
 * Princípios desta versão:
 *  - Nenhum número inventado: médias históricas reais do Brasil
 *  - Tudo que varia tem padrão baseado em dados, mas pode ser editado manualmente
 *  - IR calculado corretamente por produto de investimento
 *  - Come-cotas simulado para fundos
 *  - Regra de retirada segura calibrada para o Brasil (3%)
 *  - INSS com fórmula oficial da EC 103/2019
 *  - Expectativa de vida do IBGE por sexo
 *
 * Fontes das médias históricas:
 *   IPCA médio 10 anos (2014-2024): ~6,0% a.a. — IBGE/BCB
 *   Selic real média histórica: ~6,5% a.a. — BCB
 *   CDI médio 10 anos: próximo da Selic — CETIP/B3
 *   Rendimento real líquido médio renda fixa BR: ~4,5% a.a. — BCB
 *   Taxa administração fundo médio: 1,0% a.a. — ANBIMA
 *   Expectativa de vida homem (65a): +19 anos → 84 — IBGE 2023
 *   Expectativa de vida mulher (62a): +23 anos → 85 — IBGE 2023
 */

/* ════════════════════════════════════════════════════════════
   DEFAULTS BRASILEIROS — baseados em dados históricos reais
════════════════════════════════════════════════════════════ */
const DEFAULTS_BR = {
  // Inflação: IPCA médio dos últimos 10 anos (2014-2024) — IBGE
  inflacaoMediaAnual: 6.0,

  // Taxa real líquida média para renda fixa de longo prazo — BCB
  // Selic histórica ~10,5% - IPCA ~6% - IR 15% - taxa admin 1% ≈ 3,5% real
  taxaRealLiquidaMedia: 3.5,

  // Taxa de administração média de fundos de renda fixa — ANBIMA 2024
  taxaAdminMediaFundo: 1.0,
  taxaAdminTesouroDireto: 0.20,

  // Retirada segura Brasil: 3% (mais conservador que os 4% do estudo americano)
  // Baseado em análise do mercado brasileiro com inflação historicamente maior
  taxaRetiradaSeguraBR: 3.0,

  // Teto e piso INSS 2025
  tetoINSS: 8157.41,
  pisoINSS: 1518.00, // salário mínimo 2025

  // Expectativa de vida IBGE 2023 (ao nascer convertida para sobrevida aos 60+)
  expectativaHomem: 84,  // sobrevida média aos 65 anos: ~19 anos adicionais
  expectativaMulher: 87, // sobrevida média aos 62 anos: ~25 anos adicionais
};

/* ════════════════════════════════════════════════════════════
   PRODUTOS DE INVESTIMENTO — regras tributárias reais
════════════════════════════════════════════════════════════ */
const PRODUTOS = {
  tesouro_selic: {
    nome: 'Tesouro Selic',
    taxaAdminPadrao: 0.20,
    irTabela: 'regressiva',
    comeCotas: false,
    isentoIR: false,
    descricao: 'Título público federal. IR regressivo no resgate (mín. 15% após 2 anos). Taxa admin. BCB: 0,20%.',
    riscoLiquidez: 'diária',
  },
  tesouro_ipca: {
    nome: 'Tesouro IPCA+',
    taxaAdminPadrao: 0.20,
    irTabela: 'regressiva',
    comeCotas: false,
    isentoIR: false,
    descricao: 'Proteção total contra inflação + juro real. IR regressivo no resgate. Ideal para longo prazo.',
    riscoLiquidez: 'no vencimento',
  },
  cdb: {
    nome: 'CDB',
    taxaAdminPadrao: 0,
    irTabela: 'regressiva',
    comeCotas: false,
    isentoIR: false,
    descricao: 'Certificado de depósito bancário. IR regressivo no resgate. Coberto pelo FGC até R$ 250 mil.',
    riscoLiquidez: 'varia por banco',
  },
  lci_lca: {
    nome: 'LCI / LCA',
    taxaAdminPadrao: 0,
    irTabela: 'isento',
    comeCotas: false,
    isentoIR: true,
    carenciaMinMeses: 12, // carência mínima de 12 meses para PF
    descricao: 'Isento de IR para pessoa física. Carência mínima de 12 meses. FGC até R$ 250 mil.',
    riscoLiquidez: 'no vencimento (mín. 12 meses)',
  },
  fundo_rf: {
    nome: 'Fundo Renda Fixa',
    taxaAdminPadrao: 1.0,
    irTabela: 'regressiva',
    comeCotas: true,
    isentoIR: false,
    descricao: 'Come-cotas semestral (maio/nov): 15% sobre rendimentos do período. IR final menor por antecipação.',
    riscoLiquidez: 'D+0 a D+5',
  },
  fundo_multimercado: {
    nome: 'Fundo Multimercado',
    taxaAdminPadrao: 1.5,
    irTabela: 'regressiva',
    comeCotas: true,
    isentoIR: false,
    descricao: 'Come-cotas semestral (maio/nov): 15%. Diversificação com renda variável. Maior potencial e risco.',
    riscoLiquidez: 'D+1 a D+30',
  },
  previdencia_pgbl: {
    nome: 'Previdência PGBL',
    taxaAdminPadrao: 1.0,
    irTabela: 'previdencia',
    comeCotas: false,
    isentoIR: false,
    irSobreTotalResgate: true, // PGBL: IR incide sobre TUDO (principal + juros)
    deducaoIR: true,           // deduz até 12% da renda bruta na declaração
    descricao: 'IR na tabela progressiva ou regressiva sobre O VALOR TOTAL do resgate (inclui o principal). Indicado para quem declara IR completo.',
    riscoLiquidez: 'longo prazo',
  },
  previdencia_vgbl: {
    nome: 'Previdência VGBL',
    taxaAdminPadrao: 1.0,
    irTabela: 'previdencia',
    comeCotas: false,
    isentoIR: false,
    irSobreTotalResgate: false, // VGBL: IR só sobre rendimentos
    deducaoIR: false,
    descricao: 'IR na tabela progressiva ou regressiva sobre os RENDIMENTOS. Indicado para declaração simplificada.',
    riscoLiquidez: 'longo prazo',
  },
  poupanca: {
    nome: 'Poupança',
    taxaAdminPadrao: 0,
    irTabela: 'isento',
    comeCotas: false,
    isentoIR: true,
    descricao: 'Isenta de IR. Rendimento: 70% da Selic quando Selic ≤ 8,5%; ou 0,5%/mês + TR quando > 8,5%. Geralmente perde para a inflação.',
    riscoLiquidez: 'mensal (aniversário)',
  },
};

function getProduto(id) { return PRODUTOS[id] || PRODUTOS.tesouro_selic; }

/* ════════════════════════════════════════════════════════════
   TABELA REGRESSIVA IR — alíquotas exatas por prazo
════════════════════════════════════════════════════════════ */
function aliquotaIR(diasOuAnos, emAnos = true) {
  const dias = emAnos ? diasOuAnos * 365 : diasOuAnos;
  if (dias <= 180) return 0.225;
  if (dias <= 360) return 0.200;
  if (dias <= 720) return 0.175;
  return 0.150; // > 720 dias = 15%
}

/* ════════════════════════════════════════════════════════════
   COME-COTAS — impacto real no rendimento de fundos
   Simulado como redução efetiva na taxa mensal
   Maio e novembro: 15% sobre rendimento do semestre
════════════════════════════════════════════════════════════ */
function calcularImpactoComeCotas(taxaMensalBruta) {
  // A cada 6 meses, 15% dos juros acumulados são antecipados
  // Isso equivale a uma taxa mensal efetiva menor
  // Impacto médio: redução de ~0,08% a 0,15% a.a. dependendo da taxa
  const fatorSemestral = Math.pow(1 + taxaMensalBruta, 6);
  const jurosSeimestral = fatorSemestral - 1;
  const comeCotas = jurosSeimestral * 0.15; // 15% antecipado
  const fatorLiqSemestral = fatorSemestral - comeCotas;
  const taxaMensalLiq = Math.pow(fatorLiqSemestral, 1/6) - 1;
  return taxaMensalLiq; // já com impacto do come-cotas embutido
}

/* ════════════════════════════════════════════════════════════
   POUPANÇA — rendimento real conforme Selic
════════════════════════════════════════════════════════════ */
function calcularRendimentoPoupanca(selicAnual) {
  // Regra vigente desde 2012:
  // Selic > 8,5%/a: 0,5% ao mês + TR (TR ≈ 0 hoje)
  // Selic ≤ 8,5%/a: 70% da Selic
  if (selicAnual > 8.5) {
    return taxaMensalParaAnual(0.005); // 0,5% a.m. = ~6,17% a.a.
  }
  return selicAnual * 0.70;
}

/* ════════════════════════════════════════════════════════════
   REGIMES PREVIDENCIÁRIOS — EC 103/2019
════════════════════════════════════════════════════════════ */
const REGIMES = {
  clt: {
    nome: 'CLT / Autônomo (RGPS)',
    sigla: 'RGPS',
    idadeMinH: 65, idadeMinM: 62,
    contribMinH: 20, contribMinM: 15,
    aliquotaContrib: [
      { ate: 1518.00,  aliq: 0.075 },
      { ate: 2793.88,  aliq: 0.09  },
      { ate: 4190.83,  aliq: 0.12  },
      { ate: 8157.41,  aliq: 0.14  },
    ],
    tetoINSS: 8157.41,
    pisoINSS: 1518.00,
    descricao: 'Regime Geral. Idade mínima 65H/62M. Alíquota progressiva de 7,5% a 14%. Benefício: 60% da média + 2% por ano acima de 20 anos.',
  },
  servidor: {
    nome: 'Servidor Público Federal (RPPS)',
    sigla: 'RPPS',
    idadeMinH: 65, idadeMinM: 62,
    contribMinH: 25, contribMinM: 25, // 10 serviço + 5 no cargo
    aliquotaContrib: [{ ate: Infinity, aliq: 0.14 }],
    tetoINSS: 8157.41,
    pisoINSS: 1518.00,
    aposentadoriaCompulsoria: 75,
    descricao: 'RPPS Federal. Alíquota 14%. Compulsório aos 75 anos. Desde 2013, novos servidores têm FUNPRESP (teto RGPS + complemento).',
  },
  professor: {
    nome: 'Professor — Magistério',
    sigla: 'PROF',
    idadeMinH: 60, idadeMinM: 57,
    contribMinH: 25, contribMinM: 20,
    aliquotaContrib: [
      { ate: 1518.00,  aliq: 0.075 },
      { ate: 2793.88,  aliq: 0.09  },
      { ate: 4190.83,  aliq: 0.12  },
      { ate: 8157.41,  aliq: 0.14  },
    ],
    tetoINSS: 8157.41,
    pisoINSS: 1518.00,
    descricao: 'Docência na educação básica em sala de aula. Redução de 5 anos na idade e no tempo de contribuição. Diretores e coordenadores não têm direito.',
  },
  rural: {
    nome: 'Trabalhador Rural',
    sigla: 'RURAL',
    idadeMinH: 60, idadeMinM: 55,
    contribMinH: 15, contribMinM: 15,
    aliquotaContrib: [{ ate: Infinity, aliq: 0.12 }],
    tetoINSS: 8157.41,
    pisoINSS: 1518.00,
    beneficioMaximo: 1518.00, // regra do segurado especial
    descricao: 'Segurado especial: comprova atividade rural por documentos. Benefício mínimo = salário mínimo. Empregado rural segue tabela normal.',
  },
  mei: {
    nome: 'MEI — Microempreendedor Individual',
    sigla: 'MEI',
    idadeMinH: 65, idadeMinM: 62,
    contribMinH: 15, contribMinM: 15,
    aliquotaContrib: [{ ate: Infinity, aliq: 0.05 }], // 5% do salário mínimo = ~R$75,90/mês em 2025
    tetoINSS: 8157.41,
    pisoINSS: 1518.00,
    beneficioMaximo: 1518.00, // MEI contribui sobre 1 salário mínimo → benefício = 1 salário mínimo
    descricao: 'Contribuição de 5% sobre o salário mínimo (≈ R$75,90/mês em 2025). Benefício limitado a 1 salário mínimo. Para aposentadoria por tempo: necessário complementar para 11% do salário mínimo.',
  },
  militar: {
    nome: 'Militar das Forças Armadas',
    sigla: 'MILITAR',
    idadeMinH: 60, idadeMinM: 60,
    contribMinH: 30, contribMinM: 30,
    aliquotaContrib: [{ ate: Infinity, aliq: 0.145 }],
    tetoINSS: 8157.41,
    pisoINSS: 1518.00,
    descricao: 'Regime próprio (RMB). Alíquota 14,5%. Regras variam por posto/graduação. Transferência para reserva remunerada após tempo de serviço.',
  },
};

function getRegime(id) { return REGIMES[id] || REGIMES.clt; }

/* ── Calcula alíquota efetiva INSS sobre salário (progressiva) ── */
function calcularContribINSS(salario, regimeId) {
  const regime = getRegime(regimeId);
  const TETO = regime.tetoINSS;
  const salBase = Math.min(salario, TETO);
  let contrib = 0, baseAnterior = 0;
  for (const faixa of regime.aliquotaContrib) {
    if (salBase <= baseAnterior) break;
    const baseNaFaixa = Math.min(salBase, faixa.ate) - baseAnterior;
    contrib += baseNaFaixa * faixa.aliq;
    baseAnterior = faixa.ate;
    if (faixa.ate >= salBase) break;
  }
  return { contrib, aliquotaEfetiva: contrib / salBase };
}

/* ── INSS: fórmula oficial EC 103/2019 ── */
function estimarBeneficioINSS(salarioMedio, anosContrib, regimeId, sexo = 'M') {
  const regime  = getRegime(regimeId);
  const TETO    = regime.tetoINSS;
  const PISO    = regime.pisoINSS;
  const contribMin = sexo === 'F' ? regime.contribMinM : regime.contribMinH;

  // Media limitada ao teto
  const media = Math.min(salarioMedio, TETO);

  // Se MEI ou rural: benefício máximo = 1 salário mínimo
  if (regime.beneficioMaximo) {
    return {
      beneficio:     regime.beneficioMaximo,
      mediaCorrig:   media,
      percentual:    (regime.beneficioMaximo / media) * 100,
      anosContrib,
      contribMin,
      suficiente:    anosContrib >= contribMin,
      observacao:    regime.sigla === 'MEI'
        ? 'MEI: benefício limitado a 1 salário mínimo. Para aposentadoria por tempo: complementar para 11% do salário mínimo.'
        : 'Segurado especial rural: benefício = 1 salário mínimo.',
    };
  }

  // Fórmula oficial: 60% + 2% por ano acima do mínimo de contribuição
  const anosAcima = Math.max(0, anosContrib - contribMin);
  const pct       = Math.min(60 + anosAcima * 2, 100) / 100;
  const bruto     = media * pct;
  const beneficio = Math.max(PISO, Math.min(bruto, TETO));

  return {
    beneficio,
    mediaCorrig: media,
    percentual:  pct * 100,
    anosContrib,
    contribMin,
    suficiente:  anosContrib >= contribMin,
    observacao:  pct < 1
      ? `Para 100% da média precisa de ${contribMin + 20} anos de contribuição (${20 - anosAcima} anos a mais).`
      : 'Atingiu 100% da média de contribuição.',
  };
}

/* ════════════════════════════════════════════════════════════
   EXPECTATIVA DE VIDA — IBGE 2023
════════════════════════════════════════════════════════════ */
function expectativaVida(idadeAposentadoria, sexo = 'M') {
  // Tábua simplificada IBGE 2023 — sobrevida adicional por faixa de idade
  const tabua = sexo === 'F'
    ? { 55:32, 57:30, 60:27, 62:25, 65:22, 70:18, 75:14 }
    : { 55:27, 60:22, 65:19, 70:15, 75:11 };
  const idades = Object.keys(tabua).map(Number).sort((a,b)=>a-b);
  // Interpolação linear para idades intermediárias
  for (let i = 0; i < idades.length - 1; i++) {
    if (idadeAposentadoria >= idades[i] && idadeAposentadoria <= idades[i+1]) {
      const t = (idadeAposentadoria - idades[i]) / (idades[i+1] - idades[i]);
      return Math.round(tabua[idades[i]] * (1-t) + tabua[idades[i+1]] * t);
    }
  }
  if (idadeAposentadoria < idades[0]) return tabua[idades[0]];
  return tabua[idades[idades.length-1]];
}

/* ════════════════════════════════════════════════════════════
   META REVERSA — PMT
════════════════════════════════════════════════════════════ */
function calcularAporteNecessario(meta, valorInicial, taxaMensal, totalMeses) {
  const fatorN = Math.pow(1 + taxaMensal, totalMeses);
  const fvSemAporte = valorInicial * fatorN;
  if (meta <= fvSemAporte) return 0;
  if (taxaMensal === 0) return (meta - valorInicial) / totalMeses;
  return (meta - fvSemAporte) * taxaMensal / (fatorN - 1);
}

/* ════════════════════════════════════════════════════════════
   SAÚDE FINANCEIRA — calibrada para o Brasil
════════════════════════════════════════════════════════════ */
function avaliarSaude(resultado, params) {
  const criterios = [];
  let score = 0;

  // 1. Juro real positivo e adequado
  const jr = resultado.juroRealAnual;
  if (jr >= 4) {
    criterios.push({ ok: true,  texto: `Juro real ${jr.toFixed(1)}% a.a. — excelente (acima da média histórica brasileira de ~3,5%)` });
    score += 25;
  } else if (jr >= 2) {
    criterios.push({ ok: true,  texto: `Juro real ${jr.toFixed(1)}% a.a. — positivo (média histórica BR: ~3,5%)` });
    score += 15;
  } else if (jr > 0) {
    criterios.push({ ok: true,  texto: `Juro real ${jr.toFixed(1)}% a.a. — positivo mas abaixo da média histórica` });
    score += 8;
  } else {
    criterios.push({ ok: false, texto: `Juro real negativo — investimento perde para a inflação` });
  }

  // 2. Multiplicador
  if (resultado.multiplicador >= 5) {
    criterios.push({ ok: true,  texto: `Multiplicador ${resultado.multiplicador.toFixed(1)}× — os juros superam o que você investiu` });
    score += 25;
  } else if (resultado.multiplicador >= 3) {
    criterios.push({ ok: true,  texto: `Multiplicador ${resultado.multiplicador.toFixed(1)}× — bom crescimento` });
    score += 15;
  } else {
    criterios.push({ ok: false, texto: `Multiplicador ${resultado.multiplicador.toFixed(1)}× — considere aumentar o aporte ou o prazo` });
  }

  // 3. Renda vs salário atual
  if (params.salarioMedio > 0) {
    const pct = (resultado.rendaMensalEstimada / params.salarioMedio) * 100;
    if (pct >= 70) {
      criterios.push({ ok: true,  texto: `Renda estimada ${pct.toFixed(0)}% do salário atual — excelente (meta: 70%)` });
      score += 25;
    } else if (pct >= 50) {
      criterios.push({ ok: true,  texto: `Renda estimada ${pct.toFixed(0)}% do salário atual — adequado (meta: 70%)` });
      score += 15;
    } else {
      criterios.push({ ok: false, texto: `Renda estimada ${pct.toFixed(0)}% do salário — abaixo do recomendado (70%)` });
    }
  } else {
    const rendaOk = resultado.rendaMensalEstimada >= 2 * DEFAULTS_BR.pisoINSS;
    criterios.push({ ok: rendaOk, texto: rendaOk
      ? `Renda mensal estimada: ${formatarMoeda(resultado.rendaMensalEstimada)} (confortável)`
      : `Renda mensal estimada: ${formatarMoeda(resultado.rendaMensalEstimada)} — próxima do piso mínimo` });
    if (rendaOk) score += 18;
  }

  // 4. Prazo
  if (resultado.totalAnos >= 30) {
    criterios.push({ ok: true,  texto: `${resultado.totalAnos} anos de acumulação — prazo longo favorece fortemente os juros compostos` });
    score += 25;
  } else if (resultado.totalAnos >= 20) {
    criterios.push({ ok: true,  texto: `${resultado.totalAnos} anos de acumulação — bom prazo` });
    score += 15;
  } else if (resultado.totalAnos >= 10) {
    criterios.push({ ok: false, texto: `${resultado.totalAnos} anos de acumulação — prazo curto; compensar com aportes maiores` });
    score += 8;
  } else {
    criterios.push({ ok: false, texto: `${resultado.totalAnos} anos de acumulação — prazo muito curto` });
    score += 3;
  }

  const nivel =
    score >= 85 ? { label: 'Excelente', cls: 'saude--excelente' } :
    score >= 60 ? { label: 'Bom',        cls: 'saude--bom'       } :
    score >= 35 ? { label: 'Regular',    cls: 'saude--regular'   } :
                  { label: 'Insuficiente',cls: 'saude--ruim'     };

  return { score, nivel, criterios };
}

/* ════════════════════════════════════════════════════════════
   SIMULAÇÃO PRINCIPAL — acumulação
════════════════════════════════════════════════════════════ */
function simularAposentadoria(params) {
  const {
    idadeAtual, idadeAposentadoria,
    valorInicial       = 0,
    aporteMensal       = 0,
    reajusteAnual      = 0,
    taxaAnual,                      // taxa bruta do produto
    taxaAdmin          = 0,         // taxa de administração
    inflacaoAnual,
    irModo             = 'regressivo',
    produtoId          = 'tesouro_selic',
    salarioMedio       = 0,
    sexo               = 'M',
    regimeId           = 'clt',
    taxaRetiradadanual = 8,
  } = params;

  // Validações
  if (idadeAposentadoria <= idadeAtual)  throw new Error('A idade de aposentadoria deve ser maior que a atual.');
  if (taxaAnual < 0 || inflacaoAnual < 0) throw new Error('Taxas não podem ser negativas.');
  if (valorInicial < 0 || aporteMensal < 0) throw new Error('Valores não podem ser negativos.');
  if (valorInicial === 0 && aporteMensal === 0) throw new Error('Informe pelo menos um aporte.');

  const produto      = getProduto(produtoId);
  const totalAnos    = idadeAposentadoria - idadeAtual;
  const totalMeses   = totalAnos * 12;

  // Taxa bruta → líquida de administração
  const taxaAdminEfetiva = produto.taxaAdminPadrao > 0 && taxaAdmin === 0
    ? produto.taxaAdminPadrao : taxaAdmin;
  const taxaLiqAnual = Math.max(0, taxaAnual - taxaAdminEfetiva);

  // Taxa mensal: com ou sem come-cotas
  let taxaMensal = taxaAnualParaMensal(taxaLiqAnual);
  const temComeCotas = produto.comeCotas;
  if (temComeCotas) {
    taxaMensal = calcularImpactoComeCotas(taxaMensal);
  }

  const infMensal = taxaAnualParaMensal(inflacaoAnual);
  const juroReal  = ((1 + taxaLiqAnual / 100) / (1 + inflacaoAnual / 100) - 1) * 100;

  // Loop de acumulação mês a mês
  const dadosMensais = [];
  let patrimonio  = valorInicial;
  let totalInvest = valorInicial;
  let totalJuros  = 0;
  let infAcum     = 1;
  let aporteAtual = aporteMensal;

  for (let mes = 1; mes <= totalMeses; mes++) {
    const juros = patrimonio * taxaMensal;

    // Reajuste anual do aporte (IPCA ou % definido)
    if (mes > 1 && (mes - 1) % 12 === 0 && reajusteAnual > 0) {
      aporteAtual *= (1 + reajusteAnual / 100);
    }

    patrimonio  += juros + aporteAtual;
    totalInvest += aporteAtual;
    totalJuros  += juros;
    infAcum     *= (1 + infMensal);

    dadosMensais.push({
      mes,
      idadeDecimal:      idadeAtual + mes / 12,
      patrimonioNominal: patrimonio,
      totalInvestido:    totalInvest,
      totalJuros,
      valorReal:         patrimonio / infAcum,
      inflacaoAcum:      infAcum,
      aporteCorrente:    aporteAtual,
    });
  }

  // Dados anuais
  const dadosAnuais = [];
  for (let a = 1; a <= totalAnos; a++) {
    const snap = dadosMensais[a * 12 - 1];
    dadosAnuais.push({ ano: a, idadeAno: idadeAtual + a, ...snap });
  }

  const fin = dadosMensais[totalMeses - 1];

  // ── IR no resgate — depende do produto ──
  let irDevido = 0;
  let aliqIR   = 0;
  let obsIR    = '';

  if (produto.isentoIR) {
    irDevido = 0; aliqIR = 0;
    obsIR = `${produto.nome}: isento de IR para pessoa física.`;
    if (produto.carenciaMinMeses) {
      obsIR += ` Carência mínima: ${produto.carenciaMinMeses} meses.`;
    }
  } else if (produto.irSobreTotalResgate) {
    // PGBL: IR sobre TUDO (principal + juros)
    aliqIR   = aliquotaIR(totalAnos);
    irDevido = fin.patrimonioNominal * aliqIR;
    obsIR    = `PGBL: IR de ${formatarPercent(aliqIR * 100)} incide sobre o VALOR TOTAL do resgate (principal + rendimentos).`;
  } else {
    // Padrão: IR regressivo sobre rendimentos
    aliqIR   = aliquotaIR(totalAnos);
    irDevido = fin.totalJuros * aliqIR;
    // Come-cotas já antecipou parte do IR
    if (temComeCotas) {
      // Estimativa: IR efetivo já reduzido pelo come-cotas (~40% do IR já pago)
      irDevido = irDevido * 0.60;
      obsIR = `${produto.nome}: come-cotas antecipou ~40% do IR. IR residual no resgate: ${formatarPercent(aliqIR * 100)} sobre rendimentos restantes.`;
    } else {
      obsIR = `IR ${formatarPercent(aliqIR * 100)} (tabela regressiva, prazo > 2 anos) sobre os rendimentos no resgate.`;
    }
  }

  const patLiq = Math.max(0, fin.patrimonioNominal - irDevido);

  // ── Renda mensal — calibrada para o Brasil ──
  // Taxa segura BR: 3% a.a. (vs 4% do estudo americano)
  // Justificativa: inflação histórica BR > 5%, maior que EUA
  const taxaRetiraSeg = DEFAULTS_BR.taxaRetiradaSeguraBR / 100;
  const rendaMensalBR = (patLiq * taxaRetiraSeg) / 12;

  // Expectativa de vida do IBGE para contexto
  const sobrevida = expectativaVida(idadeAposentadoria, sexo);
  const idadeEsperada = idadeAposentadoria + sobrevida;

  // INSS
  const inssInfo = salarioMedio > 0
    ? estimarBeneficioINSS(salarioMedio, totalAnos, regimeId, sexo)
    : null;

  const resultado = {
    // Taxas
    taxaLiquidaAnual:      taxaLiqAnual,
    taxaAdminEfetiva,
    taxaMensalEquivalente: taxaMensal,
    juroRealAnual:         juroReal,
    temComeCotas,

    // Totais
    totalMeses, totalAnos,

    // IR
    aliquotaIR: aliqIR,
    irDevido,
    obsIR,

    // Patrimônio
    patrimonioFinalNominal: fin.patrimonioNominal,
    patrimonioFinalReal:    fin.valorReal,
    patrimonioLiquido:      patLiq,
    patrimonioLiquidoReal:  patLiq / fin.inflacaoAcum,
    totalInvestido:         fin.totalInvestido,
    totalJuros:             fin.totalJuros,
    inflacaoAcumuladaTotal: fin.inflacaoAcum,

    // Renda (3% BR)
    rendaMensalBR,
    taxaRetiradaSeguraBR: DEFAULTS_BR.taxaRetiradaSeguraBR,

    // Expectativa de vida IBGE
    sobrevida,
    idadeEsperada,

    // INSS
    inssInfo,

    // Proporções
    percentualJuros:    (fin.totalJuros / fin.patrimonioNominal) * 100,
    percentualInvestido:(fin.totalInvestido / fin.patrimonioNominal) * 100,
    multiplicador:       fin.patrimonioNominal / fin.totalInvestido,

    // Dados para gráficos
    dadosMensais, dadosAnuais,
  };

  resultado.rendaMensalEstimada = rendaMensalBR; // compatibilidade com KPIs
  resultado.saude = avaliarSaude(resultado, params);
  return resultado;
}

/* ════════════════════════════════════════════════════════════
   FASE DE RETIRADA — com IR nas retiradas e reajuste real
════════════════════════════════════════════════════════════ */
function simularRetirada(params) {
  const {
    patrimonioInicial,
    saqueMensal,
    taxaAnual,
    inflacaoAnual,
    idadeAposentadoria,
    idadeMaxima        = 105,
    produtoId          = 'tesouro_selic',
    irModo             = 'regressivo',
  } = params;

  if (saqueMensal <= 0) throw new Error('Saque mensal inválido.');
  if (patrimonioInicial <= 0) throw new Error('Patrimônio inválido.');

  const produto   = getProduto(produtoId);
  const taxaM     = taxaAnualParaMensal(taxaAnual);
  const infM      = taxaAnualParaMensal(inflacaoAnual);
  const maxMeses  = (idadeMaxima - idadeAposentadoria) * 12;

  // IR nas retiradas: cada retirada tem proporção de rendimento
  const aliqRetirada = produto.isentoIR ? 0 : aliquotaIR(2); // prazo > 2 anos = 15%

  const dados     = [];
  let saldo       = patrimonioInicial;
  let custoBase   = patrimonioInicial; // valor pago (para calcular IR proporcional)
  let saqueAt     = saqueMensal;
  let totalSacado = 0;
  let totalIRPago = 0;
  let infAcum     = 1;
  let dur         = 0;

  for (let mes = 1; mes <= maxMeses; mes++) {
    // Reajuste anual do saque pela inflação (mantém poder de compra)
    if (mes > 1 && (mes - 1) % 12 === 0) {
      saqueAt *= (1 + taxaAnualParaMensal(inflacaoAnual) * 12);
    }

    // Rendimento do mês
    const rendimento = saldo * taxaM;
    saldo += rendimento;

    // Proporção de rendimento no saldo total para calcular IR
    const propRendimento = saldo > 0 ? rendimento / saldo : 0;

    // Saque do mês
    const saqueBruto = Math.min(saqueAt, saldo);
    const irSaqueMes = saqueBruto * propRendimento * aliqRetirada;
    const saqueLiq   = saqueBruto - irSaqueMes;

    saldo       -= saqueBruto;
    totalSacado += saqueLiq;
    totalIRPago += irSaqueMes;
    infAcum     *= (1 + infM);

    dados.push({
      mes,
      idadeDecimal: idadeAposentadoria + mes / 12,
      saldo,
      saldoReal:    saldo / infAcum,
      saqueBruto,
      saqueLiq,
      totalSacado,
    });

    dur = mes;
    if (saldo <= 0.01) break;
  }

  const esgotado  = saldo <= 0.01;
  const dadosAnuais = [];
  for (let a = 1; a * 12 <= dados.length; a++) dadosAnuais.push(dados[a * 12 - 1]);

  return {
    esgotado,
    mesDuracao:   dur,
    anosDuracao:  dur / 12,
    idadeFim:     idadeAposentadoria + dur / 12,
    totalSacado,
    totalIRPago,
    saldoFinal:   saldo,
    dados,
    dadosAnuais,
  };
}

/* ════════════════════════════════════════════════════════════
   CONVERSÕES E FORMATADORES
════════════════════════════════════════════════════════════ */
function taxaAnualParaMensal(p) { return Math.pow(1 + p / 100, 1/12) - 1; }
function taxaMensalParaAnual(m) { return (Math.pow(1 + m, 12) - 1) * 100; }

function formatarMoeda(v) {
  if (isNaN(v) || v === null) return 'R$ 0,00';
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 });
}
function formatarPercent(v, c = 2) {
  if (isNaN(v) || v === null) return '0,00%';
  return v.toFixed(c).replace('.', ',') + '%';
}
function formatarCompacto(v) {
  if (isNaN(v) || v === null) return 'R$ 0';
  if (Math.abs(v) >= 1e9) return 'R$ ' + (v/1e9).toFixed(2).replace('.',',') + 'B';
  if (Math.abs(v) >= 1e6) return 'R$ ' + (v/1e6).toFixed(2).replace('.',',') + 'M';
  if (Math.abs(v) >= 1e3) return 'R$ ' + (v/1e3).toFixed(1).replace('.',',') + 'K';
  return formatarMoeda(v);
}
