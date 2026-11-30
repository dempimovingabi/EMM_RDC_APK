// js/core/router.js
// Gestionnaire de navigation SPA sans rechargement — EMM RD CONGO

import { ROUTES, DEFAULT_AUTHENTICATED_ROUTE, DEFAULT_GUEST_ROUTE } from '../config/routes.js';
import { canAccessRoute } from './permissions.js';
import { store } from './store.js';
import {
  openReportPrintPdf,
  downloadReportWord,
  renderPrintStyleControls,
  saveModuleReportSnapshot
} from '../utils/report-export.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildModuleReportSectionHtml(container, routeId, routeTitle, mode = 'global') {
  const clone = container.cloneNode(true);
  clone.querySelectorAll('.emm-module-report-suite, .no-print').forEach((el) => el.remove());

  const rows = Array.from(clone.querySelectorAll('table tr'));
  const tableSummary =
    rows.length > 0
      ? `<table>${rows.map((r) => `<tr>${r.innerHTML}</tr>`).join('')}</table>`
      : '';

  const textSummary = (clone.innerText || '').trim().slice(0, 6000);

  if (mode === 'detail') {
    return `
      <h3>Fiche / Relevé Détaillé — ${escapeHtml(routeTitle || routeId)}</h3>
      <p>Module : <strong>${escapeHtml(routeId)}</strong> • Mode : <strong>Relevé Détaillé</strong></p>
      ${tableSummary}
      <div style="white-space:pre-wrap;font-size:0.85em;">${escapeHtml(textSummary)}</div>
    `;
  }

  return `
    <h3>Fiche / Relevé Global — ${escapeHtml(routeTitle || routeId)}</h3>
    <p>Module : <strong>${escapeHtml(routeId)}</strong> • Mode : <strong>Relevé Global</strong></p>
    ${tableSummary}
    <div style="white-space:pre-wrap;font-size:0.85em;">${escapeHtml(textSummary)}</div>
  `;
}

function ensureModuleReportSuite(container, routeId, routeTitle) {
  if (!container || routeId === 'depouillement' || routeId === 'login') return;

  const existing = container.querySelector('.emm-module-report-suite');
  if (existing) existing.remove();

  let reportMode = 'global';
  let fontSize = 12;
  let fontFamily = '12';

  const suite = document.createElement('div');
  suite.className = 'emm-module-report-suite card no-print';
  suite.style.cssText =
    'margin-top:12px;padding:12px 14px;background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;';

  const paintSuite = () => {
    const globalHtml = buildModuleReportSectionHtml(container, routeId, routeTitle, 'global');
    const detailHtml = buildModuleReportSectionHtml(container, routeId, routeTitle, 'detail');

    saveModuleReportSnapshot(routeId, {
      title: routeTitle || routeId,
      globalHtml,
      detailHtml
    });

    const activeHtml = reportMode === 'detail' ? detailHtml : globalHtml;

    suite.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <strong style="font-size:0.88rem;color:#0a6e2c;">📄 Rapports & Relevés — ${escapeHtml(routeTitle || routeId)}</strong>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button
            type="button"
            class="tab-btn ${reportMode === 'global' ? 'active' : ''}"
            data-rmode="global"
            style="padding:5px 10px;font-size:0.76rem;"
          >
            🌐 Rapport Global (Relevé / Fiche)
          </button>
          <button
            type="button"
            class="tab-btn ${reportMode === 'detail' ? 'active' : ''}"
            data-rmode="detail"
            style="padding:5px 10px;font-size:0.76rem;"
          >
            📋 Rapport Détaillé (Relevé / Fiche)
          </button>
        </div>
      </div>

      <div style="padding:10px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;margin-bottom:10px;max-height:240px;overflow:auto;font-size:0.8rem;">
        ${activeHtml}
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        ${renderPrintStyleControls({
          sizeId: `mod-print-size-${routeId}`,
          fontId: `mod-print-font-${routeId}`,
          defaultSize: fontSize,
          defaultFont: fontFamily
        })}
        <button type="button" class="btn-primary emm-btn-pdf" style="padding:7px 11px;font-size:0.78rem;">
          🖨️ Imprimer PDF
        </button>
        <button type="button" class="btn-secondary emm-btn-word" style="padding:7px 11px;font-size:0.78rem;">
          📝 Télécharger Word (.doc)
        </button>
      </div>
    `;

    suite.querySelectorAll('[data-rmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        reportMode = btn.dataset.rmode;
        paintSuite();
      });
    });

    suite.querySelector(`#mod-print-size-${routeId}`)?.addEventListener('change', (e) => {
      fontSize = Math.min(24, Math.max(12, Number(e.target.value) || 12));
    });

    suite.querySelector(`#mod-print-font-${routeId}`)?.addEventListener('change', (e) => {
      fontFamily = e.target.value || '12';
    });

    suite.querySelector('.emm-btn-pdf')?.addEventListener('click', () => {
      const titleText = `${reportMode === 'detail' ? 'Rapport Détaillé' : 'Rapport Global'} — ${routeTitle || routeId}`;
      openReportPrintPdf(activeHtml, titleText, { fontSize, fontFamily });
    });

    suite.querySelector('.emm-btn-word')?.addEventListener('click', () => {
      const titleText = `${reportMode === 'detail' ? 'Rapport Détaillé' : 'Rapport Global'} — ${routeTitle || routeId}`;
      downloadReportWord(activeHtml, `${routeId}_${reportMode}_emm_rdc`, titleText, {
        fontSize,
        fontFamily
      });
    });
  };

  paintSuite();
  container.appendChild(suite);
}

class Router {
  constructor() {
    this.handlers = new Map();
    this.containerSelector = '#app-main';
    this.fallbackHandler = null;
  }

  register(routeId, handler) {
    this.handlers.set(routeId, handler);
  }

  setFallback(handler) {
    this.fallbackHandler = handler;
  }

  getContainer() {
    return document.querySelector(this.containerSelector);
  }

  async navigate(routeId, params = {}) {
    const { user } = store.getState();
    let targetId = ROUTES[routeId]
      ? routeId
      : user
        ? DEFAULT_AUTHENTICATED_ROUTE
        : DEFAULT_GUEST_ROUTE;

    let routeConfig = ROUTES[targetId];

    if (routeConfig.requiresAuth && !user) {
      targetId = DEFAULT_GUEST_ROUTE;
      routeConfig = ROUTES[targetId];
    } else if (!canAccessRoute(user, routeConfig)) {
      targetId = DEFAULT_AUTHENTICATED_ROUTE;
      routeConfig = ROUTES[targetId];
    }

    store.setState({ currentRoute: targetId });

    const container = this.getContainer();
    if (!container) return;

    const handler = this.handlers.get(targetId) || this.fallbackHandler;
    if (!handler) {
      container.innerHTML = `
        <div class="card">
          <h2>${routeConfig.title}</h2>
          <p>Module en cours de préparation (${targetId}).</p>
        </div>
      `;
      ensureModuleReportSuite(container, targetId, routeConfig?.title);
      return;
    }

    try {
      await handler(container, params, { route: routeConfig, user });
      ensureModuleReportSuite(container, targetId, routeConfig?.title);
      window.dispatchEvent(
        new CustomEvent('emm:route-changed', {
          detail: { routeId: targetId, route: routeConfig, params }
        })
      );
    } catch (err) {
      console.error(`Erreur lors du rendu de la route "${targetId}" :`, err);
      container.innerHTML = `
        <div class="card">
          <h3>Erreur d'affichage</h3>
          <p>Impossible de charger la vue demandée pour le moment.</p>
        </div>
      `;
      ensureModuleReportSuite(container, targetId, routeConfig?.title);
    }
  }
}

export const router = new Router();
