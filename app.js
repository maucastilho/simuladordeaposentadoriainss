/**
 * Controlador geral: navegacao, tema, QR Code e menu lateral.
 */

const AppState = {
  qrGerado: false,
};

document.addEventListener('DOMContentLoaded', () => {
  aplicarTemaInicial();
  inicializarNavegacao();
  inicializarTema();
  inicializarQR();
  inicializarDrawer();
  inicializarTooltips();
  inicializarQRInicio();
});

function inicializarNavegacao() {
  const hash = window.location.hash.replace('#', '');
  navegarPara(hash === 'inss' ? 'inss' : 'inicio', false);
}

function navegarPara(pagina, atualizarHash = true) {
  const page = document.getElementById('page-' + pagina) || document.getElementById('page-inicio');
  const paginaAtual = page.id.replace('page-', '');
  document.querySelectorAll('.page').forEach(p => {
    const ativa = p === page;
    p.classList.toggle('page--active', ativa);
    p.toggleAttribute('hidden', !ativa);
  });

  if (atualizarHash) {
    const hash = paginaAtual === 'inicio' ? window.location.pathname + window.location.search : '#' + paginaAtual;
    window.history.replaceState(null, '', hash);
  }

  const sr = document.getElementById('sr-live');
  const nomes = { inicio: 'Inicio', inss: 'Simulador de aposentadoria' };
  if (sr) sr.textContent = `Area: ${nomes[paginaAtual] || paginaAtual}`;

  const homeBtn = document.getElementById('btn-header-home');
  if (homeBtn) homeBtn.hidden = paginaAtual === 'inicio';

  fecharDrawer();
  window.scrollTo({ top: 0, behavior: atualizarHash ? 'smooth' : 'auto' });
}

window.navegarPara = navegarPara;

function inicializarTema() {
  document.getElementById('btn-theme')?.addEventListener('click', toggleTema);
}

function aplicarTemaInicial() {
  if (localStorage.getItem('tema') === 'light') document.body.classList.add('light');
  atualizarIconeTema();
}

function toggleTema() {
  document.body.classList.toggle('light');
  localStorage.setItem('tema', document.body.classList.contains('light') ? 'light' : 'dark');
  atualizarIconeTema();
}

function atualizarIconeTema() {
  const light = document.body.classList.contains('light');
  const moon = document.getElementById('icon-moon');
  const sun = document.getElementById('icon-sun');
  if (moon) moon.style.display = light ? 'none' : '';
  if (sun) sun.style.display = light ? '' : 'none';
}

function urlBase() {
  return window.location.href.split('?')[0].split('#')[0];
}

function gerarQRCode(container, url, size = 200, correctLevel = null) {
  if (!container) return;
  container.innerHTML = '';
  try {
    if (!window.QRCode) throw new Error('QRCode.js indisponivel');
    new window.QRCode(container, {
      text: url,
      width: size,
      height: size,
      colorDark: '#000000',
      colorLight: '#ffffff',
      correctLevel: correctLevel || window.QRCode.CorrectLevel.M,
    });
  } catch {
    const img = document.createElement('img');
    img.src = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(url)}`;
    img.alt = 'QR Code do SimulaAposentadoria';
    container.appendChild(img);
  }
}

function inicializarQRInicio() {
  const container = document.getElementById('qr-home-code');
  if (!container || container.children.length > 0) return;
  const url = urlBase();
  const urlEl = document.getElementById('qr-home-url');
  if (urlEl) urlEl.textContent = url;
  gerarQRCode(container, url, 160, window.QRCode?.CorrectLevel?.H);
}

function inicializarQR() {
  document.getElementById('btn-qr')?.addEventListener('click', abrirModalQR);
  document.getElementById('qr-close')?.addEventListener('click', fecharModalQR);
  document.getElementById('qr-modal')?.addEventListener('click', e => {
    if (e.target.id === 'qr-modal') fecharModalQR();
  });
  document.getElementById('btn-copy-url')?.addEventListener('click', copiarURL);
  document.getElementById('btn-download-qr')?.addEventListener('click', baixarQRCode);
}

function abrirModalQR() {
  const modal = document.getElementById('qr-modal');
  if (!modal) return;
  modal.hidden = false;
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';

  const url = urlBase();
  gerarQRCode(document.getElementById('qr-wrap'), url, 200, window.QRCode?.CorrectLevel?.M);
  AppState.qrGerado = true;
}

function fecharModalQR() {
  const modal = document.getElementById('qr-modal');
  if (!modal) return;
  modal.classList.remove('open');
  modal.hidden = true;
  document.body.style.overflow = '';
}

async function copiarURL() {
  const url = urlBase();
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    const el = Object.assign(document.createElement('textarea'), {
      value: url,
      style: 'position:fixed;left:-9999px',
    });
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  }

  const sr = document.getElementById('sr-live');
  if (sr) sr.textContent = 'Link copiado.';
}

function baixarQRCode() {
  const wrap = document.getElementById('qr-wrap');
  const canvas = wrap?.querySelector('canvas');
  const img = wrap?.querySelector('img');
  const href = canvas ? canvas.toDataURL('image/png') : img?.src;
  if (!href) return;

  const a = document.createElement('a');
  a.href = href;
  a.download = 'simula-aposentadoria-qrcode.png';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  const sr = document.getElementById('sr-live');
  if (sr) sr.textContent = 'QR Code baixado.';
}

function inicializarDrawer() {
  document.getElementById('btn-menu')?.addEventListener('click', abrirDrawer);
  document.getElementById('drawer-close')?.addEventListener('click', fecharDrawer);
  document.getElementById('drawer-backdrop')?.addEventListener('click', fecharDrawer);
  document.querySelectorAll('[data-drawer-page]').forEach(btn => {
    btn.addEventListener('click', () => navegarPara(btn.dataset.drawerPage));
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      fecharDrawer();
      fecharModalQR();
    }
  });
}

function abrirDrawer() {
  const drawer = document.getElementById('info-drawer');
  const backdrop = document.getElementById('drawer-backdrop');
  const btn = document.getElementById('btn-menu');
  if (!drawer || !backdrop) return;

  drawer.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');
  backdrop.hidden = false;
  btn?.setAttribute('aria-expanded', 'true');
  document.body.style.overflow = 'hidden';
}

function fecharDrawer() {
  const drawer = document.getElementById('info-drawer');
  const backdrop = document.getElementById('drawer-backdrop');
  const btn = document.getElementById('btn-menu');
  if (!drawer || !backdrop) return;

  drawer.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
  backdrop.hidden = true;
  btn?.setAttribute('aria-expanded', 'false');
  document.body.style.overflow = '';
}

function inicializarTooltips() {
  const tip = document.createElement('div');
  tip.className = 'tooltip-box';
  document.body.appendChild(tip);

  document.querySelectorAll('[data-tooltip]').forEach(el => {
    el.addEventListener('mouseenter', () => {
      tip.textContent = el.dataset.tooltip;
      tip.classList.add('visible');
    });
    el.addEventListener('mousemove', e => {
      tip.style.left = Math.min(e.clientX + 14, window.innerWidth - 240) + 'px';
      tip.style.top = e.clientY + 14 + 'px';
    });
    el.addEventListener('mouseleave', () => tip.classList.remove('visible'));
  });
}

/* ════════════════════════════════════════════════════════════
   SCROLL REVEAL — Intersection Observer
════════════════════════════════════════════════════════════ */
function inicializarScrollReveal() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll('.reveal').forEach(el => el.classList.add('revealed'));
    return;
  }
  const obs = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('revealed'); obs.unobserve(e.target); }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -28px 0px' });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
}

function revelarPaginaAtiva() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  setTimeout(() => {
    document.querySelectorAll('.page.page--active .reveal:not(.revealed)').forEach(el => {
      if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('revealed');
    });
  }, 60);
}

/* ════════════════════════════════════════════════════════════
   CONTADOR ANIMADO
════════════════════════════════════════════════════════════ */
function animarContador(el, valorFinal, duracao) {
  if (!el) return;
  duracao = duracao || 1300;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = formatarMoeda(valorFinal); return;
  }
  const t0 = performance.now();
  (function step(t) {
    const p = Math.min((t - t0) / duracao, 1);
    el.textContent = formatarMoeda(valorFinal * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(step);
    else el.textContent = formatarMoeda(valorFinal);
  })(t0);
}

// Adiciona scroll reveal ao boot
const _origBoot = document.addEventListener;
document.addEventListener('DOMContentLoaded', () => {
  inicializarScrollReveal();
});

// Chama revelarPaginaAtiva ao navegar
const _origNavegar = window.navegarPara;
window.navegarPara = function(pagina, atualizarHash) {
  const r = _origNavegar.apply(this, arguments);
  revelarPaginaAtiva();
  return r;
};
