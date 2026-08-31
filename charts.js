/**
 * charts.js v3 — Gráficos de acumulação + retirada
 */

let chartInstance   = null;
let retiradaChart   = null;

const C = {
  gold:      '#c9a84c', goldA: 'rgba(201,168,76,0.18)',
  teal:      '#3dd6c8', tealA: 'rgba(61,214,200,0.15)',
  green:     '#56d97a', greenA:'rgba(86,217,122,0.15)',
  violet:    '#a78bfa', violetA:'rgba(167,139,250,0.15)',
  rose:      '#e8605a', roseA: 'rgba(232,96,90,0.15)',
  muted:     '#4a4f62', text: '#e8eaf0',
  grid:      'rgba(255,255,255,0.05)',
};

function isDark() { return !document.body.classList.contains('light-mode'); }

function gridColor()  { return isDark() ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'; }
function textColor()  { return isDark() ? '#7a7f91' : '#5a5f72'; }
function labelColor() { return isDark() ? '#e8eaf0' : '#1a1c24'; }

function destruirGrafico()  { if (chartInstance)  { chartInstance.destroy();  chartInstance  = null; } }
function destruirRetirada() { if (retiradaChart)  { retiradaChart.destroy();  retiradaChart  = null; } }

function monoFont() { return { family: "'DM Mono', monospace" }; }
function sansFont() { return { family: "'DM Sans', sans-serif" }; }

function tooltip() {
  return {
    backgroundColor: isDark() ? '#20242f' : '#ffffff',
    borderColor: isDark() ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
    borderWidth: 1,
    titleColor: labelColor(), bodyColor: textColor(),
    titleFont: { ...monoFont(), size: 11 },
    bodyFont:  { ...monoFont(), size: 11 },
    padding: 11, cornerRadius: 10,
  };
}

function escala() {
  return {
    x: {
      ticks: { color: textColor(), font: { ...monoFont(), size: 9 }, maxTicksLimit: 14, maxRotation: 35 },
      grid:  { color: gridColor() },
    },
    y: {
      ticks: { color: textColor(), font: { ...monoFont(), size: 10 }, callback: v => formatarCompacto(v).replace('R$ ','') },
      grid:  { color: gridColor() },
    },
  };
}

function legend() {
  return { labels: { color: labelColor(), font: sansFont(), size: 11, usePointStyle: true, pointStyleWidth: 8, padding: 14 } };
}

function reduzir(arr, max = 100) {
  if (arr.length <= max) return arr;
  const step = Math.ceil(arr.length / max);
  const out = [];
  for (let i = 0; i < arr.length; i += step) out.push(arr[i]);
  if (out[out.length-1] !== arr[arr.length-1]) out.push(arr[arr.length-1]);
  return out;
}

/* ── Gráfico 1: Evolução (barras empilhadas) ─────────────────── */
function renderizarGraficoEvolucao(r) {
  destruirGrafico();
  const ctx = document.getElementById('main-chart').getContext('2d');
  const d   = r.dadosAnuais;
  chartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: d.map(x => `${x.idadeAno}a`),
      datasets: [
        { label: 'Total Investido', data: d.map(x => x.totalInvestido),  backgroundColor: C.goldA,   borderColor: C.gold,   borderWidth: 1.5, borderRadius: 2, stack: 'p' },
        { label: 'Juros Acumulados',data: d.map(x => x.totalJuros),      backgroundColor: C.tealA,   borderColor: C.teal,   borderWidth: 1.5, borderRadius: 2, stack: 'p' },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: { duration: 500 },
      scales: { x: { ...escala().x, stacked: true }, y: { ...escala().y, stacked: true } },
      plugins: {
        legend: legend(),
        tooltip: { ...tooltip(), callbacks: {
          label: ctx => ` ${ctx.dataset.label}: ${formatarMoeda(ctx.parsed.y)}`,
          afterBody: items => {
            const i = items[0].dataIndex;
            return [`─────────`, ` Total: ${formatarMoeda(d[i].totalInvestido + d[i].totalJuros)}`];
          }
        }},
      },
    },
  });
}

/* ── Gráfico 2: Composição (donut) ───────────────────────────── */
function renderizarGraficoComposicao(r) {
  destruirGrafico();
  const ctx = document.getElementById('main-chart').getContext('2d');
  chartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Total Investido', 'Juros (líquido IR)', 'IR sobre juros'],
      datasets: [{
        data: [ r.totalInvestido, r.totalJuros - r.irDevido, r.irDevido ],
        backgroundColor: [C.goldA, C.tealA, C.roseA],
        borderColor:     [C.gold,  C.teal,  C.rose ],
        borderWidth: 2, hoverOffset: 8,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: { duration: 500 },
      cutout: '66%',
      plugins: {
        legend: { ...legend(), position: 'bottom' },
        tooltip: { ...tooltip(), callbacks: {
          label: ctx => {
            const pct = ((ctx.parsed / r.patrimonioFinalNominal) * 100).toFixed(1);
            return ` ${ctx.label}: ${formatarMoeda(ctx.parsed)} (${pct}%)`;
          },
        }},
      },
    },
    plugins: [{
      id: 'centerText',
      afterDraw(chart) {
        const { ctx: c, chartArea: { top, bottom, left, right } } = chart;
        const cx = (left + right) / 2, cy = (top + bottom) / 2;
        c.save();
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = textColor(); c.font = `11px 'DM Mono', monospace`;
        c.fillText('Patrimônio Líquido', cx, cy - 12);
        c.fillStyle = isDark() ? '#e8c97a' : '#a8892e';
        c.font = `bold 13px 'DM Mono', monospace`;
        c.fillText(formatarCompacto(r.patrimonioLiquido), cx, cy + 8);
        c.restore();
      },
    }],
  });
}

/* ── Gráfico 3: Nominal vs Real ──────────────────────────────── */
function renderizarGraficoNominalVsReal(r) {
  destruirGrafico();
  const ctx  = document.getElementById('main-chart').getContext('2d');
  const pts  = reduzir(r.dadosMensais, 120);

  const gradN = ctx.createLinearGradient(0,0,0,280);
  gradN.addColorStop(0,'rgba(201,168,76,0.25)'); gradN.addColorStop(1,'rgba(201,168,76,0)');
  const gradR = ctx.createLinearGradient(0,0,0,280);
  gradR.addColorStop(0,'rgba(61,214,200,0.18)'); gradR.addColorStop(1,'rgba(61,214,200,0)');

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: pts.map(d => `${d.idadeDecimal.toFixed(1)}a`),
      datasets: [
        { label: 'Nominal',         data: pts.map(d => d.patrimonioNominal), borderColor: C.gold,  backgroundColor: gradN, borderWidth: 2, pointRadius: 0, tension: 0.4, fill: true },
        { label: 'Real',            data: pts.map(d => d.valorReal),         borderColor: C.teal,  backgroundColor: gradR, borderWidth: 2, pointRadius: 0, tension: 0.4, fill: true },
        { label: 'Total Investido', data: pts.map(d => d.totalInvestido),    borderColor: C.muted, backgroundColor: 'transparent', borderWidth: 1.5, borderDash:[5,4], pointRadius: 0, tension: 0.3, fill: false },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: { duration: 500 },
      interaction: { mode: 'index', intersect: false },
      scales: escala(),
      plugins: { legend: legend(), tooltip: { ...tooltip(), callbacks: { label: ctx => ` ${ctx.dataset.label}: ${formatarMoeda(ctx.parsed.y)}` } } },
    },
  });
}

/* ── Gráfico de Retirada ─────────────────────────────────────── */
function renderizarGraficoRetirada(resultadoRetirada, idadeApo) {
  destruirRetirada();
  const canvas = document.getElementById('retirada-chart');
  if (!canvas) return;
  const ctx  = canvas.getContext('2d');
  const d    = resultadoRetirada.dadosAnuais.filter(Boolean);
  const gradS = ctx.createLinearGradient(0,0,0,180);
  gradS.addColorStop(0,'rgba(167,139,250,0.25)'); gradS.addColorStop(1,'rgba(167,139,250,0)');

  retiradaChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: d.map(x => `${(idadeApo + x.mes/12).toFixed(0)}a`),
      datasets: [
        { label: 'Saldo', data: d.map(x => x.saldo), borderColor: C.violet, backgroundColor: gradS, borderWidth: 2, pointRadius: 0, tension: 0.4, fill: true },
        { label: 'Saldo Real', data: d.map(x => x.saldoReal), borderColor: C.teal, backgroundColor: 'transparent', borderWidth: 1.5, borderDash:[4,3], pointRadius: 0, tension: 0.4 },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: { duration: 400 },
      interaction: { mode: 'index', intersect: false },
      scales: escala(),
      plugins: { legend: legend(), tooltip: { ...tooltip(), callbacks: { label: ctx => ` ${ctx.dataset.label}: ${formatarMoeda(ctx.parsed.y)}` } } },
    },
  });
}

function renderizarGrafico(tipo, r) {
  switch(tipo) {
    case 'composicao':    return renderizarGraficoComposicao(r);
    case 'nominalVsReal': return renderizarGraficoNominalVsReal(r);
    default:              return renderizarGraficoEvolucao(r);
  }
}
