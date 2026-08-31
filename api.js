/**
 * api.js v5 — Banco Central do Brasil com CORS robusto
 *
 * Estratégia em 3 camadas:
 *   1. Requisição direta ao BCB (funciona na maioria dos casos)
 *   2. Proxy via allorigins.win (contorna CORS quando o BCB bloqueia)
 *   3. Fallback com valores recentes hardcoded (garante que o site nunca quebre)
 *
 * Séries SGS:
 *   433 — IPCA mensal
 *   432 — Selic mensal
 */

const BCB_BASE   = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs';
const PROXY_BASE = 'https://api.allorigins.win/get?url=';

/* ── Valores de fallback atualizados (referência: ago/2025) ── */
const FALLBACK = {
  ipca: { acumulado12m: 4.83, ultimoMes: 0.38, fonte: 'Fallback (BCB indisponível)', dataConsulta: '' },
  selic:{ acumulado12m: 13.25, ultimoMes: 1.04, anualizado: 13.25, fonte: 'Fallback (BCB indisponível)', dataConsulta: '' },
};

function formatarData(d) {
  return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
}

function buildUrl(codigo, meses) {
  const hoje   = new Date();
  const inicio = new Date(hoje);
  inicio.setMonth(inicio.getMonth() - meses);
  return `${BCB_BASE}.${codigo}/dados?formato=json&dataInicial=${formatarData(inicio)}&dataFinal=${formatarData(hoje)}`;
}

/* Tenta buscar direto; se falhar, tenta via proxy */
async function fetchComRetry(codigo, meses = 13) {
  const url = buildUrl(codigo, meses);

  // Tentativa 1 — direto
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      const dados = await res.json();
      if (Array.isArray(dados) && dados.length > 0) return dados;
    }
  } catch { /* segue para tentativa 2 */ }

  // Tentativa 2 — via proxy allorigins
  try {
    const proxyUrl = `${PROXY_BASE}${encodeURIComponent(url)}`;
    const res = await fetch(proxyUrl, { signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const wrapper = await res.json();
      const dados   = JSON.parse(wrapper.contents);
      if (Array.isArray(dados) && dados.length > 0) return dados;
    }
  } catch { /* segue para fallback */ }

  return null;
}

function acumularMeses(dados, n = 12) {
  const fatias = dados.slice(-n);
  let fator = 1;
  for (const item of fatias) {
    const v = parseFloat(String(item.valor).replace(',', '.'));
    if (!isNaN(v)) fator *= (1 + v / 100);
  }
  return (fator - 1) * 100;
}

function ultimoValor(dados) {
  for (let i = dados.length - 1; i >= 0; i--) {
    const v = parseFloat(String(dados[i].valor).replace(',', '.'));
    if (!isNaN(v)) return v;
  }
  return null;
}

async function getIPCAInfo() {
  const dados = await fetchComRetry(433, 13);
  if (!dados || dados.length < 3) {
    FALLBACK.ipca.dataConsulta = new Date().toLocaleDateString('pt-BR') + ' (estimativa)';
    return FALLBACK.ipca;
  }
  return {
    acumulado12m: acumularMeses(dados, 12),
    ultimoMes:    ultimoValor(dados),
    fonte:        'BCB/SGS 433',
    dataConsulta: new Date().toLocaleDateString('pt-BR'),
  };
}

async function getSelicInfo() {
  const dados = await fetchComRetry(432, 13);
  if (!dados || dados.length < 3) {
    FALLBACK.selic.dataConsulta = new Date().toLocaleDateString('pt-BR') + ' (estimativa)';
    return FALLBACK.selic;
  }
  const ult        = ultimoValor(dados);
  const anualizado = (Math.pow(1 + ult / 100, 12) - 1) * 100;
  return {
    acumulado12m: acumularMeses(dados, 12),
    ultimoMes:    ult,
    anualizado,
    fonte:        'BCB/SGS 432',
    dataConsulta: new Date().toLocaleDateString('pt-BR'),
  };
}

async function getDadosBCB() {
  const [ipca, selic] = await Promise.all([getIPCAInfo(), getSelicInfo()]);
  return { ipca, selic };
}
