// js/core/router.js
// Gestionnaire de navigation SPA avec barre Retour persistante, recherche rapide, popstate & mise à jour SW — EMM RD CONGO

import { ROUTES, DEFAULT_AUTHENTICATED_ROUTE, DEFAULT_GUEST_ROUTE } from '../config/routes.js';
import { canAccessRoute } from './permissions.js';
import { store } from './store.js';
import {
  openReportPrintPdf,
  downloadReportWord,
  renderPrintStyleControls,
  saveModuleReportSnapshot
} from '../utils/report-export.js';
import { searchModuleRecords } from '../utils/module-search.js';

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
    const raw =
      sessionStorage.getItem(NAVIGATION_STACK_KEY) ||
      localStorage.getItem(NAVIGATION_STACK_KEY);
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
    this._lastViewFingerprint = '';
    this._observer = null;
    this._swRegistration = null;
    this._swUpdateAvailable = false;
    this._initPersistentUi();
  }

  _initPersistentUi() {
    if (typeof document === 'undefined') return;

    const attach = () => {
      this._renderPersistentBackBar();
      this._watchMainContainer();
      this._bindGlobalBackInterception();
      this._bindPopstate();
      this._bindServiceWorkerUpdates();

      if (typeof store.subscribe === 'function' && !this._storeSubscribed) {
        this._storeSubscribed = true;
        store.subscribe(() => this._renderPersistentBackBar());
      }
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', attach);
    } else {
      attach();
    }
  }

  _bindPopstate() {
    if (typeof window === 'undefined' || window.__emmPopstateBound) return;
    window.__emmPopstateBound = true;

    window.addEventListener('popstate', (e) => {
      const state = store.getState() || {};
      if (!state.user || state.currentRoute === 'login') return;
      if (state.currentRoute !== 'dashboard') {
        e.preventDefault?.();
        this.goBack();
      }
    });
  }

  _bindServiceWorkerUpdates() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    if (window.__emmSwUpdateBound) return;
    window.__emmSwUpdateBound = true;

    navigator.serviceWorker
      .getRegistration?.()
      .then((reg) => {
        if (!reg) return;
        this._swRegistration = reg;
        reg.update?.().catch(() => {});
        reg.addEventListener?.('updatefound', () => {
          const worker = reg.installing;
          worker?.addEventListener?.('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              this._swUpdateAvailable = true;
              this._renderPersistentBackBar();
              window.dispatchEvent(new CustomEvent('emm:sw-update-ready', { detail: { reg } }));
            }
          });
        });
      })
      .catch(() => {});
  }

  _watchMainContainer() {
    const mainEl = this.getContainer();
    if (!mainEl || this._observer) return;

    this._observer = new MutationObserver(() => {
      const currentRoute = store.getState()?.currentRoute;
      if (!currentRoute || currentRoute === 'login') return;

      const activeTabEl = mainEl.querySelector(
        '.tabs-bar .tab-btn.active, .tabs-bar [aria-selected="true"]'
      );
      const subHeading = mainEl.querySelector('h3, h4')?.textContent?.trim() || '';
      const activeTabText = activeTabEl?.textContent?.trim() || '';
      const fp = `${currentRoute}::${activeTabText}::${subHeading}`;

      if (fp !== this._lastViewFingerprint) {
        this._lastViewFingerprint = fp;
        this._recordCurrentSubstate();
      }
      this._renderPersistentBackBar();
    });

    this._observer.observe(mainEl, { childList: true, subtree: true });
  }

  _bindGlobalBackInterception() {
    if (typeof document === 'undefined' || document.__emmBackBound) return;
    document.__emmBackBound = true;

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

        e.preventDefault();
        e.stopPropagation();
        this.goBack();
      },
      true
    );
  }

  stepBackInsideView() {
    const container = this.getContainer();
    if (!container) return false;

    const openModalClose = container.querySelector(
      '.modal-close, .close-modal, [data-dismiss="modal"], .btn-close-folder, .btn-back-subfolder'
    );
    if (openModalClose && openModalClose.offsetParent !== null) {
      openModalClose.click();
      this._recordCurrentSubstate();
      return true;
    }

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
    const activeTabBtn = container.querySelector(
      '.tabs-bar .tab-btn.active, .tabs-bar [aria-selected="true"]'
    );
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

  _getOrCreatePersistentBarHost() {
    if (typeof document === 'undefined') return null;
    let host = document.getElementById('emm-persistent-back-bar');
    if (host) return host;

    const mainEl = this.getContainer();
    if (!mainEl || !mainEl.parentNode) return null;

    host = document.createElement('div');
    host.id = 'emm-persistent-back-bar';
    host.className = 'no-print';
    mainEl.parentNode.insertBefore(host, mainEl);
    return host;
  }

  _renderPersistentBackBar() {
    const host = this._getOrCreatePersistentBarHost();
    if (!host) return;

    const state = store.getState() || {};
    const user = state.user || null;
    const routeId = state.currentRoute || 'login';

    if (!user || routeId === 'login') {
      host.style.display = 'none';
      host.innerHTML = '';
      return;
    }

    host.style.display = 'block';
    const routeTitle = ROUTES?.[routeId]?.title || routeId;
    const isDashboard = routeId === 'dashboard';
    const activeSearchMode = host.dataset.searchMode || 'all';

    const mainEl = this.getContainer();
    const activeTabBtn = mainEl?.querySelector(
      '.tabs-bar .tab-btn.active, .tabs-bar [aria-selected="true"]'
    );
    const subLabel = activeTabBtn?.textContent?.trim() || '';

    const modeBtnStyle = (mode) => {
      const isAct = activeSearchMode === mode;
      return `padding:4px 9px;border-radius:999px;border:1px solid ${
        isAct ? '#0a6e2c' : '#cbd5e1'
      };background:${isAct ? '#0a6e2c' : '#f1f5f9'};color:${
        isAct ? '#ffffff' : '#0f172a'
      };font-size:0.72rem;font-weight:700;cursor:pointer;`;
    };

    host.innerHTML = `
      ${
        this._swUpdateAvailable
          ? `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:6px 0;padding:8px 12px;border-radius:10px;background:#fef3c7;color:#92400e;border:1px solid #f59e0b;font-size:0.78rem;font-weight:700;">
            <span>🔄 Nouvelle version disponible pour EMM RD CONGO.</span>
            <button
              type="button"
              id="emm-sw-reload-btn"
              style="padding:4px 10px;border-radius:6px;border:none;background:#0a6e2c;color:#ffffff;font-weight:700;cursor:pointer;"
            >
              Mettre à jour
            </button>
          </div>
        `
          : ''
      }
      <div style="margin:6px 0 8px;padding:7px 10px;border-radius:10px;background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;box-shadow:0 1px 3px rgba(0,0,0,0.06);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button
              type="button"
              id="emm-global-back-btn"
              data-emm-back-handled="1"
              class="btn-secondary"
              style="padding:6px 12px;font-size:0.8rem;font-weight:800;border-radius:8px;border:1px solid #0a6e2c;background:#ecfdf5;color:#0a6e2c;cursor:pointer;display:inline-flex;align-items:center;gap:5px;"
            >
              ⬅️ Retour
            </button>
            ${
              !isDashboard
                ? `<button
                    type="button"
                    id="emm-global-home-btn"
                    data-emm-back-handled="1"
                    style="padding:6px 10px;font-size:0.76rem;font-weight:700;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;cursor:pointer;"
                  >
                    🏠 Tableau de bord
                  </button>`
                : ''
            }
          </div>
          <div style="text-align:right;min-width:0;">
            <div style="font-size:0.78rem;font-weight:800;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${escapeHtml(routeTitle)}
            </div>
            ${
              subLabel
                ? `<div style="font-size:0.7rem;color:#475569;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(subLabel)}</div>`
                : ''
            }
          </div>
        </div>

        <div style="margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1;">
          <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:6px;">
            <button type="button" data-smode="all" style="${modeBtnStyle('all')}">
              🔍 Tout
            </button>
            <button type="button" data-smode="province" style="${modeBtnStyle('province')}">
              🗺️ Par province
            </button>
            <button type="button" data-smode="entity" style="${modeBtnStyle('entity')}">
              🏛️ Par entité
            </button>
            <button type="button" data-smode="candidate" style="${modeBtnStyle('candidate')}">
              🙋 Par candidat
            </button>
          </div>
          <input
            id="emm-quick-search-input"
            type="search"
            placeholder="Raccourci : taper une province, une entité ou un candidat..."
            style="width:100%;padding:7px 10px;border-radius:8px;border:1px solid #94a3b8;background:#f8fafc;color:#0f172a;font-size:0.8rem;"
          />
          <div
            id="emm-quick-search-results"
            style="display:none;margin-top:6px;border:1px solid #cbd5e1;border-radius:8px;background:#ffffff;max-height:210px;overflow-y:auto;"
          ></div>
        </div>
      </div>
    `;

    host.querySelector('#emm-sw-reload-btn')?.addEventListener('click', () => {
      const waiting = this._swRegistration?.waiting;
      if (waiting) {
        waiting.postMessage?.({ type: 'SKIP_WAITING' });
      }
      window.location.reload();
    });

    host.querySelector('#emm-global-back-btn')?.addEventListener('click', () => {
      this.goBack();
    });

    host.querySelector('#emm-global-home-btn')?.addEventListener('click', () => {
      writeNavStack([{ routeId: 'dashboard', params: {}, substate: {} }]);
      this.navigate('dashboard', {}, { fromBack: true });
    });

    const searchInput = host.querySelector('#emm-quick-search-input');
    const searchResultsBox = host.querySelector('#emm-quick-search-results');

    const runQuickSearch = () => {
      if (!searchInput || !searchResultsBox) return;
      const q = searchInput.value.trim();
      const mode = host.dataset.searchMode || 'all';
      const prov = state.activeProvince || '';

      if (!q) {
        searchResultsBox.style.display = 'none';
        searchResultsBox.innerHTML = '';
        return;
      }

      const matches = searchModuleRecords({
        query: q,
        mode,
        province: mode === 'province' ? '' : ''
      });

      searchResultsBox.style.display = 'block';
      if (matches.length === 0) {
        searchResultsBox.innerHTML = `
          <div style="padding:8px 10px;font-size:0.78rem;color:#475569;">
            Aucun résultat pour « ${escapeHtml(q)} » (${escapeHtml(prov)}).
          </div>
        `;
        return;
      }

      searchResultsBox.innerHTML = matches
        .map(
          (m, idx) => `
          <button
            type="button"
            class="emm-search-hit"
            data-route="${escapeHtml(m.routeId || routeId)}"
            style="display:block;width:100%;text-align:left;padding:8px 10px;border:0;border-bottom:${
              idx < matches.length - 1 ? '1px solid #e2e8f0' : '0'
            };background:#ffffff;color:#0f172a;cursor:pointer;"
          >
            <div style="font-size:0.8rem;font-weight:800;color:#0a6e2c;">
              ${escapeHtml(m.candidate || m.entity || m.province)}
            </div>
            <div style="font-size:0.73rem;color:#334155;">
              Province : <strong>${escapeHtml(m.province)}</strong> • Entité : <strong>${escapeHtml(m.entity || '—')}</strong>
            </div>
            <div style="font-size:0.71rem;color:#64748b;">${escapeHtml(m.detail || '')}</div>
          </button>
        `
        )
        .join('');

      searchResultsBox.querySelectorAll('.emm-search-hit').forEach((hitBtn) => {
        hitBtn.addEventListener('click', () => {
          const targetRoute = hitBtn.dataset.route;
          searchResultsBox.style.display = 'none';
          if (targetRoute && targetRoute !== routeId) {
            this.navigate(targetRoute);
          }
        });
      });
    };

    host.querySelectorAll('[data-smode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        host.dataset.searchMode = btn.dataset.smode;
        host.querySelectorAll('[data-smode]').forEach((b) => {
          const active = b.dataset.smode === host.dataset.searchMode;
          b.style.background = active ? '#0a6e2c' : '#f1f5f9';
          b.style.color = active ? '#ffffff' : '#0f172a';
          b.style.borderColor = active ? '#0a6e2c' : '#cbd5e1';
        });
        runQuickSearch();
      });
    });

    searchInput?.addEventListener('input', runQuickSearch);
  }

  async goBack() {
    const handledInside = this.stepBackInsideView();
    if (handledInside) {
      this._renderPersistentBackBar();
      return;
    }

    const currentRoute = store.getState()?.currentRoute || DEFAULT_AUTHENTICATED_ROUTE;
    if (currentRoute === 'dashboard') {
      this._renderPersistentBackBar();
      return;
    }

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

    this._renderPersistentBackBar();
    this._watchMainContainer();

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
      this._renderPersistentBackBar();
      return;
    }

    try {
      await handler(container, params, {
        route: routeConfig,
        user,
        fromBack: Boolean(navOptions.fromBack),
        restoreSubstate: navOptions.restoreSubstate || null
      });
      ensureModuleReportSuite(container, targetId, routeConfig?.title);
      this._renderPersistentBackBar();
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
      ensureModuleReportSuite(container, targetId, routeConfig?.title);
      this._renderPersistentBackBar();
    }
  }
}

export const router = new Router();
