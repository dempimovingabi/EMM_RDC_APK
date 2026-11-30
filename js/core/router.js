// js/core/router.js
// Gestionnaire de navigation SPA avec retour pas à pas jusqu'au tableau de bord — EMM RD CONGO

import { ROUTES, DEFAULT_AUTHENTICATED_ROUTE, DEFAULT_GUEST_ROUTE } from '../config/routes.js';
import { canAccessRoute } from './permissions.js';
import { store } from './store.js';
import {
  openReportPrintPdf,
  downloadReportWord,
  renderPrintStyleControls,
  saveModuleReportSnapshot
} from '../utils/report-export.js';

const NAVIGATION_STACK_KEY = 'emm_nav_history_stack_v1';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readNavStack() {
  try {
    const raw = sessionStorage.getItem(NAVIGATION_STACK_KEY) || localStorage.getItem(NAVIGATION_STACK_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (_) {
    return [];
  }
}

function writeNavStack(stack) {
  try {
    const serialized = JSON.stringify(stack.slice(-40));
    sessionStorage.setItem(NAVIGATION_STACK_KEY, serialized);
    localStorage.setItem(NAVIGATION_STACK_KEY, serialized);
  } catch (_) {}
}

function buildModuleReportSectionHtml(container, routeId, routeTitle, mode = 'global') {
  const clone = container.cloneNode(true);
  clone.querySelectorAll('.emm-module-report-suite, .emm-global-back-bar, .no-print').forEach((el) => {
    el.remove();
  });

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
    this._isGoingBack = false;
    this._currentEntry = null;
    this._bindGlobalBackInterception();
  }

  _bindGlobalBackInterception() {
    if (typeof document === 'undefined' || document.__emmBackBound) return;
    document.__emmBackBound = true;

    // Intercepte tout bouton existant portant "retour" ou data-action="back" dans les modules / dossiers / sous-dossiers
    document.addEventListener(
      'click',
      (e) => {
        const target = e.target?.closest?.('button, a, [role="button"]');
        if (!target) return;
        if (target.dataset.emmBackHandled === '1') return;

        const actionAttr = String(target.dataset.action || target.dataset.nav || '').toLowerCase();
        const ariaLabel = String(target.getAttribute('aria-label') || '').toLowerCase();
        const textContent = String(target.textContent || '').trim().toLowerCase();

        const isExplicitBack =
          actionAttr === 'back' ||
          actionAttr === 'go-back' ||
          target.id === 'btn-retour' ||
          target.id === 'emm-global-back-btn' ||
          ariaLabel.includes('retour') ||
          textContent === 'retour' ||
          textContent.startsWith('retour ') ||
          textContent.includes('← retour') ||
          textContent.includes('⬅️ retour') ||
          textContent.includes('↩️ retour');

        if (!isExplicitBack) return;

        const handledLocally = this.stepBackInsideView();
        if (handledLocally) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }

        const currentRoute = store.getState()?.currentRoute;
        if (currentRoute && currentRoute !== 'dashboard' && currentRoute !== 'login') {
          e.preventDefault();
          e.stopPropagation();
          this.goBack();
        }
      },
      true
    );
  }

  // Remonte d'un sous-dossier / dossier / onglet interne avant de quitter le module
  stepBackInsideView() {
    const container = this.getContainer();
    if (!container) return false;

    // 1. Fermer une modale ou un tiroir de dossier/sous-dossier ouvert
    const openModalClose = container.querySelector(
      '.modal-close, .close-modal, [data-dismiss="modal"], .btn-close-folder, .btn-back-subfolder'
    );
    if (openModalClose && openModalClose.offsetParent !== null) {
      openModalClose.click();
      this._recordCurrentSubstate();
      return true;
    }

    // 2. Si un onglet secondaire / sous-dossier est actif (pas le premier onglet principal), revenir au précédent
    const tabsBar = container.querySelector('.tabs-bar');
    if (tabsBar) {
      const tabs = Array.from(tabsBar.querySelectorAll('.tab-btn, [role="tab"]'));
      const activeIdx = tabs.findIndex(
        (t) => t.classList.contains('active') || t.getAttribute('aria-selected') === 'true'
      );
      if (activeIdx > 0) {
        tabs[activeIdx - 1].click();
        this._recordCurrentSubstate();
        return true;
      }
    }

    return false;
  }

  _getSubstateSnapshot() {
    const container = this.getContainer();
    if (!container) return {};
    const activeTabBtn = container.querySelector('.tabs-bar .tab-btn.active, .tabs-bar [aria-selected="true"]');
    const activeTab =
      activeTabBtn?.dataset?.dtab ||
      activeTabBtn?.dataset?.tab ||
      activeTabBtn?.textContent?.trim() ||
      '';
    return { activeTab };
  }

  _recordCurrentSubstate() {
    const state = store.getState() || {};
    const routeId = state.currentRoute;
    if (!routeId || routeId === 'login') return;
    const substate = this._getSubstateSnapshot();
    const stack = readNavStack();
    const last = stack[stack.length - 1];
    if (last && last.routeId === routeId) {
      last.substate = substate;
      writeNavStack(stack);
    }
  }

  _ensureGlobalBackBar(container, routeId, routeTitle) {
    if (!container || routeId === 'login') return;
    const existing = container.querySelector('.emm-global-back-bar');
    if (existing) existing.remove();

    const stack = readNavStack();
    const isDashboard = routeId === 'dashboard';
    const hasHistory = stack.length > 1;

    const bar = document.createElement('div');
    bar.className = 'emm-global-back-bar no-print';
    bar.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;padding:6px 10px;border-radius:8px;background:#f8fafc;border:1px solid #cbd5e1;';

    bar.innerHTML = `
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        <button
          type="button"
          id="emm-global-back-btn"
          data-emm-back-handled="1"
          class="btn-secondary"
          style="padding:5px 10px;font-size:0.78rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;"
        >
          ⬅️ ${isDashboard ? 'Tableau de bord' : hasHistory ? 'Retour' : 'Retour au Tableau de bord'}
        </button>
        ${
          !isDashboard
            ? `<button
                type="button"
                id="emm-global-home-btn"
                data-emm-back-handled="1"
                style="padding:5px 9px;font-size:0.75rem;font-weight:700;border-radius:8px;border:1px solid #86efac;background:#ecfdf5;color:#0a6e2c;cursor:pointer;"
              >
                🏠 Tableau de bord
              </button>`
            : ''
        }
      </div>
      <span style="font-size:0.75rem;font-weight:700;color:#475569;">
        ${escapeHtml(routeTitle || routeId)}
      </span>
    `;

    bar.querySelector('#emm-global-back-btn')?.addEventListener('click', () => {
      if (isDashboard) {
        this.navigate('dashboard', {}, { fromBack: true });
        return;
      }
      this.goBack();
    });

    bar.querySelector('#emm-global-home-btn')?.addEventListener('click', () => {
      writeNavStack([{ routeId: 'dashboard', params: {}, substate: {} }]);
      this.navigate('dashboard', {}, { fromBack: true });
    });

    container.prepend(bar);
  }

  async goBack() {
    const handledInside = this.stepBackInsideView();
    if (handledInside) return;

    const currentRoute = store.getState()?.currentRoute || DEFAULT_AUTHENTICATED_ROUTE;
    if (currentRoute === 'dashboard') return;

    const stack = readNavStack();
    if (stack.length > 0 && stack[stack.length - 1].routeId === currentRoute) {
      stack.pop();
    }

    while (stack.length > 0 && stack[stack.length - 1].routeId === currentRoute) {
      stack.pop();
    }

    writeNavStack(stack);

    const prevEntry = stack[stack.length - 1];
    if (prevEntry && prevEntry.routeId) {
      await this.navigate(prevEntry.routeId, prevEntry.params || {}, {
        fromBack: true,
        restoreSubstate: prevEntry.substate || null
      });
      return;
    }

    const fallbackRoute = store.getState()?.user ? 'dashboard' : DEFAULT_GUEST_ROUTE;
    await this.navigate(fallbackRoute, {}, { fromBack: true });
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

  async navigate(routeId, params = {}, navOptions = {}) {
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

    const prevRoute = store.getState()?.currentRoute;
    store.setState({ currentRoute: targetId });

    // Mise à jour de la pile d'historique jusqu'au tableau de bord
    if (targetId === 'login') {
      writeNavStack([]);
    } else if (!navOptions.fromBack) {
      const stack = readNavStack();
      if (targetId === 'dashboard') {
        writeNavStack([{ routeId: 'dashboard', params: {}, substate: {} }]);
      } else {
        if (stack.length === 0 && user) {
          stack.push({ routeId: 'dashboard', params: {}, substate: {} });
        }
        const top = stack[stack.length - 1];
        if (!top || top.routeId !== targetId) {
          stack.push({ routeId: targetId, params: params || {}, substate: {} });
          writeNavStack(stack);
        }
      }
    }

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
      this._ensureGlobalBackBar(container, targetId, routeConfig?.title);
      ensureModuleReportSuite(container, targetId, routeConfig?.title);
      return;
    }

    try {
      await handler(container, params, {
        route: routeConfig,
        user,
        fromBack: Boolean(navOptions.fromBack),
        restoreSubstate: navOptions.restoreSubstate || null
      });
      this._ensureGlobalBackBar(container, targetId, routeConfig?.title);
      ensureModuleReportSuite(container, targetId, routeConfig?.title);
      window.dispatchEvent(
        new CustomEvent('emm:route-changed', {
          detail: {
            routeId: targetId,
            prevRoute,
            route: routeConfig,
            params,
            fromBack: Boolean(navOptions.fromBack)
          }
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
      this._ensureGlobalBackBar(container, targetId, routeConfig?.title);
      ensureModuleReportSuite(container, targetId, routeConfig?.title);
    }
  }
}

export const router = new Router();
