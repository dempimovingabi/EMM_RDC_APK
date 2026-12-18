// js/core/router.js
// Gestionnaire de navigation SPA autonome — EMM RD CONGO

import { ROUTES, DEFAULT_AUTHENTICATED_ROUTE, DEFAULT_GUEST_ROUTE } from '../config/routes.js';
import { canAccessRoute } from './permissions.js';
import { store } from './store.js';

const NAVIGATION_STACK_KEY = 'emm_nav_history_stack_v1';
const STORAGE_MODULE_REPORTS_KEY = 'emm_modules_reports_v1';

const REPORT_FONT_SIZES = [12, 14, 16, 18, 20, 22, 24];
const REPORT_FONT_FAMILIES = [
  { id: '12', label: '1. Police 12 (Arial)', css: 'Arial, Helvetica, sans-serif' },
  { id: 'arial', label: '2. Arial', css: 'Arial, Helvetica, sans-serif' },
  { id: 'calibri', label: '3. Calibri', css: "Calibri, 'Segoe UI', Arial, sans-serif" },
  { id: 'times', label: '4. Times New Roman', css: "'Times New Roman', Times, serif" },
  { id: 'georgia', label: '5. Georgia', css: 'Georgia, serif' },
  { id: 'verdana', label: '6. Verdana', css: 'Verdana, Geneva, sans-serif' },
  { id: 'tahoma', label: '7. Tahoma', css: 'Tahoma, Geneva, sans-serif' },
  { id: 'trebuchet', label: '8. Trebuchet MS', css: "'Trebuchet MS', sans-serif" },
  { id: 'segoe', label: '9. Segoe UI', css: "'Segoe UI', Roboto, Arial, sans-serif" },
  { id: 'roboto', label: '10. Roboto', css: "Roboto, Arial, sans-serif" },
  { id: 'courier', label: '11. Courier New', css: "'Courier New', Courier, monospace" },
  { id: 'garamond', label: '12. Garamond', css: "Garamond, 'Times New Roman', serif" },
  { id: 'palatino', label: '13. Palatino', css: "'Palatino Linotype', Palatino, serif" },
  { id: 'lucida', label: '14. Lucida Sans', css: "'Lucida Sans Unicode', sans-serif" }
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function searchRecordsLocal(query, mode = 'all') {
  const q = normalizeText(query);
  if (!q) return [];
  const results = [];

  try {
    const seances = JSON.parse(localStorage.getItem('emm_depouillement_seances_v3') || '[]');
    if (Array.isArray(seances)) {
      seances
        .filter((s) => s && !s.archived)
        .forEach((s) => {
          const prov = s.province || 'KASAÏ-CENTRAL';
          const seanceLabel = `${s.mois || ''} ${s.annee || ''} (${s.phase || ''})`.trim();
          const entites = Array.isArray(s.entites) ? s.entites : [];

          if (entites.length === 0) {
            results.push({
              routeId: 'depouillement',
              province: prov,
              entity: seanceLabel || 'Séance',
              candidate: s.responsable || '',
              detail: `Reçu : ${s.receiptNumber || '—'}`
            });
          }

          entites.forEach((ent) => {
            const entLabel = `${ent.typeEntite || ''} — ${ent.nomEntite || ''}`.trim();
            results.push({
              routeId: 'depouillement',
              province: prov,
              entity: entLabel,
              candidate: s.responsable || '',
              detail: `Séance : ${seanceLabel}`
            });

            const rubMap = ent.nominatifsParRubrique || {};
            Object.keys(rubMap).forEach((rub) => {
              const items = Array.isArray(rubMap[rub]) ? rubMap[rub] : [];
              items.forEach((it) => {
                results.push({
                  routeId: 'depouillement',
                  province: prov,
                  entity: entLabel,
                  candidate: it.donateur || '',
                  detail: `${rub} • ${it.montant || 0} ${it.devise || 'FC'}`
                });
              });
            });
          });
        });
    }
  } catch (_) {}

  return results
    .filter((entry) => {
      const hp = normalizeText(entry.province);
      const he = normalizeText(entry.entity);
      const hc = normalizeText(entry.candidate);
      const hd = normalizeText(entry.detail);
      if (mode === 'province') return hp.includes(q);
      if (mode === 'entity') return he.includes(q);
      if (mode === 'candidate') return hc.includes(q);
      return hp.includes(q) || he.includes(q) || hc.includes(q) || hd.includes(q);
    })
    .slice(0, 30);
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

function saveModuleSnapshot(routeId, title, globalHtml, detailHtml) {
  try {
    const map = JSON.parse(localStorage.getItem(STORAGE_MODULE_REPORTS_KEY) || '{}');
    map[String(routeId)] = {
      routeId: String(routeId),
      title: title || routeId,
      globalHtml: globalHtml || '',
      detailHtml: detailHtml || '',
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(STORAGE_MODULE_REPORTS_KEY, JSON.stringify(map));
  } catch (_) {}
}

function getFontCss(fontId) {
  const found = REPORT_FONT_FAMILIES.find((f) => String(f.id) === String(fontId));
  return found ? found.css : 'Arial, Helvetica, sans-serif';
}

function openPrintPdf(html, title, fontSize = 12, fontFamily = '12') {
  const size = Math.min(24, Math.max(12, Number(fontSize) || 12));
  const cssFont = getFontCss(fontFamily);
  const win = window.open('', '_blank', 'width=960,height=720');
  const doc = `
    <!DOCTYPE html>
    <html lang="fr">
    <head>
      <meta charset="UTF-8" />
      <title>${escapeHtml(title)}</title>
      <style>
        body { font-family: ${cssFont}; font-size: ${size}px; color: #0f172a; padding: 20px; }
        table { width: 100%; border-collapse: collapse; margin: 10px 0; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
      </style>
    </head>
    <body>
      ${html}
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 180); };<\/script>
    </body>
    </html>
  `;
  if (win) {
    win.document.open();
    win.document.write(doc);
    win.document.close();
  } else {
    window.print();
  }
}

function downloadWordDoc(html, fileBase, title, fontSize = 12, fontFamily = '12') {
  const size = Math.min(24, Math.max(12, Number(fontSize) || 12));
  const cssFont = getFontCss(fontFamily);
  const doc = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:w="urn:schemas-microsoft-com:office:word"
          xmlns="http://www.w3.org/TR/REC-html40">
    <head><meta charset="utf-8" /><title>${escapeHtml(title)}</title></head>
    <body style="font-family:${cssFont};font-size:${size}pt;color:#0f172a;">${html}</body>
    </html>
  `;
  const blob = new Blob(['\ufeff', doc], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileBase || 'rapport_emm_rdc'}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function ensureModuleReportSuite(container, routeId, routeTitle) {
  if (!container || routeId === 'depouillement' || routeId === 'login') return;
  const old = container.querySelector('.emm-module-report-suite');
  if (old) old.remove();

  let mode = 'global';
  let fontSize = 12;
  let fontFamily = '12';

  const suite = document.createElement('div');
  suite.className = 'emm-module-report-suite card no-print';
  suite.style.cssText =
    'margin-top:12px;padding:12px 14px;background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;';

  const paint = () => {
    const clone = container.cloneNode(true);
    clone.querySelectorAll('.emm-module-report-suite, .no-print').forEach((el) => el.remove());
    const text = (clone.innerText || '').trim().slice(0, 6000);
    const labelMode = mode === 'detail' ? 'Relevé / Fiche Détaillée' : 'Relevé / Fiche Globale';
    const html = `<h3>${escapeHtml(labelMode)} — ${escapeHtml(routeTitle || routeId)}</h3><pre style="white-space:pre-wrap;font-family:inherit;">${escapeHtml(text)}</pre>`;

    if (mode === 'detail') saveModuleSnapshot(routeId, routeTitle, '', html);
    else saveModuleSnapshot(routeId, routeTitle, html, '');

    const sizeOpts = REPORT_FONT_SIZES.map(
      (s) => `<option value="${s}" ${s === fontSize ? 'selected' : ''}>Taille ${s}</option>`
    ).join('');
    const fontOpts = REPORT_FONT_FAMILIES.map(
      (f) => `<option value="${escapeHtml(f.id)}" ${f.id === fontFamily ? 'selected' : ''}>${escapeHtml(f.label)}</option>`
    ).join('');

    suite.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
        <strong style="font-size:0.86rem;color:#0a6e2c;">📄 Rapports — ${escapeHtml(routeTitle || routeId)}</strong>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="tab-btn ${mode === 'global' ? 'active' : ''}" data-rm="global" style="padding:5px 10px;font-size:0.75rem;">Rapport Global</button>
          <button type="button" class="tab-btn ${mode === 'detail' ? 'active' : ''}" data-rm="detail" style="padding:5px 10px;font-size:0.75rem;">Rapport Détaillé</button>
        </div>
      </div>
      <div style="padding:8px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;margin-bottom:8px;max-height:200px;overflow:auto;font-size:0.78rem;">${html}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
        <select class="emm-r-size" style="padding:6px;border-radius:8px;border:1px solid #94a3b8;font-size:0.76rem;">${sizeOpts}</select>
        <select class="emm-r-font" style="padding:6px;border-radius:8px;border:1px solid #94a3b8;font-size:0.76rem;max-width:180px;">${fontOpts}</select>
        <button type="button" class="btn-primary emm-r-pdf" style="padding:6px 10px;font-size:0.76rem;">🖨️ Imprimer PDF</button>
        <button type="button" class="btn-secondary emm-r-word" style="padding:6px 10px;font-size:0.76rem;">📝 Word (.doc)</button>
      </div>
    `;

    suite.querySelectorAll('[data-rm]').forEach((b) => {
      b.addEventListener('click', () => {
        mode = b.dataset.rm;
        paint();
      });
    });
    suite.querySelector('.emm-r-size')?.addEventListener('change', (e) => {
      fontSize = Number(e.target.value) || 12;
    });
    suite.querySelector('.emm-r-font')?.addEventListener('change', (e) => {
      fontFamily = e.target.value || '12';
    });
    suite.querySelector('.emm-r-pdf')?.addEventListener('click', () => {
      openPrintPdf(html, `${labelMode} — ${routeTitle || routeId}`, fontSize, fontFamily);
    });
    suite.querySelector('.emm-r-word')?.addEventListener('click', () => {
      downloadWordDoc(html, `${routeId}_${mode}_emm_rdc`, `${labelMode} — ${routeTitle || routeId}`, fontSize, fontFamily);
    });
  };

  paint();
  container.appendChild(suite);
}

class Router {
  constructor() {
    this.handlers = new Map();
    this.containerSelector = '#app-main';
    this.fallbackHandler = null;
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
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach);
    else attach();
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
          const w = reg.installing;
          w?.addEventListener?.('statechange', () => {
            if (w.state === 'installed' && navigator.serviceWorker.controller) {
              this._swUpdateAvailable = true;
              this._renderPersistentBackBar();
            }
          });
        });
      })
      .catch(() => {});
  }

  _watchMainContainer() {
    const mainEl = this.getContainer();
    if (!mainEl || this._observer) return;
    this._observer = new MutationObserver(() => this._renderPersistentBackBar());
    this._observer.observe(mainEl, { childList: true, subtree: true });
  }

  _bindGlobalBackInterception() {
    if (typeof document === 'undefined' || document.__emmBackBound) return;
    document.__emmBackBound = true;
    document.addEventListener(
      'click',
      (e) => {
        const target = e.target?.closest?.('button, a, [role="button"]');
        if (!target || target.dataset.emmBackHandled === '1') return;
        const text = String(target.textContent || '').trim().toLowerCase();
        const aria = String(target.getAttribute('aria-label') || '').toLowerCase();
        const action = String(target.dataset.action || target.dataset.nav || '').toLowerCase();
        const isBack =
          action === 'back' ||
          target.id === 'btn-retour' ||
          target.id === 'emm-global-back-btn' ||
          aria.includes('retour') ||
          text === 'retour' ||
          text.startsWith('retour ') ||
          text.includes('← retour') ||
          text.includes('⬅️ retour');
        if (!isBack) return;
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
    const modalClose = container.querySelector('.modal-close, .close-modal, [data-dismiss="modal"]');
    if (modalClose && modalClose.offsetParent !== null) {
      modalClose.click();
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
        return true;
      }
    }
    return false;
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

    const modeStyle = (m) => {
      const act = activeSearchMode === m;
      return `padding:4px 9px;border-radius:999px;border:1px solid ${act ? '#0a6e2c' : '#cbd5e1'};background:${act ? '#0a6e2c' : '#f1f5f9'};color:${act ? '#ffffff' : '#0f172a'};font-size:0.72rem;font-weight:700;cursor:pointer;`;
    };

    host.innerHTML = `
      ${
        this._swUpdateAvailable
          ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:6px 0;padding:8px 12px;border-radius:10px;background:#fef3c7;color:#92400e;border:1px solid #f59e0b;font-size:0.78rem;font-weight:700;">
               <span>🔄 Nouvelle version disponible.</span>
               <button type="button" id="emm-sw-reload-btn" style="padding:4px 10px;border-radius:6px;border:none;background:#0a6e2c;color:#fff;font-weight:700;cursor:pointer;">Mettre à jour</button>
             </div>`
          : ''
      }
      <div style="margin:6px 0 8px;padding:7px 10px;border-radius:10px;background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button type="button" id="emm-global-back-btn" data-emm-back-handled="1" class="btn-secondary" style="padding:6px 12px;font-size:0.8rem;font-weight:800;border-radius:8px;border:1px solid #0a6e2c;background:#ecfdf5;color:#0a6e2c;cursor:pointer;">⬅️ Retour</button>
            ${
              !isDashboard
                ? `<button type="button" id="emm-global-home-btn" data-emm-back-handled="1" style="padding:6px 10px;font-size:0.76rem;font-weight:700;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;cursor:pointer;">🏠 Tableau de bord</button>`
                : ''
            }
          </div>
          <div style="font-size:0.78rem;font-weight:800;color:#0f172a;">${escapeHtml(routeTitle)}</div>
        </div>
        <div style="margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1;">
          <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:6px;">
            <button type="button" data-smode="all" style="${modeStyle('all')}">🔍 Tout</button>
            <button type="button" data-smode="province" style="${modeStyle('province')}">🗺️ Par province</button>
            <button type="button" data-smode="entity" style="${modeStyle('entity')}">🏛️ Par entité</button>
            <button type="button" data-smode="candidate" style="${modeStyle('candidate')}">🙋 Par candidat</button>
          </div>
          <input id="emm-quick-search-input" type="search" placeholder="Raccourci : province, entité ou candidat..." style="width:100%;padding:7px 10px;border-radius:8px;border:1px solid #94a3b8;background:#f8fafc;color:#0f172a;font-size:0.8rem;" />
          <div id="emm-quick-search-results" style="display:none;margin-top:6px;border:1px solid #cbd5e1;border-radius:8px;background:#ffffff;max-height:200px;overflow-y:auto;"></div>
        </div>
      </div>
    `;

    host.querySelector('#emm-sw-reload-btn')?.addEventListener('click', () => {
      this._swRegistration?.waiting?.postMessage?.({ type: 'SKIP_WAITING' });
      window.location.reload();
    });
    host.querySelector('#emm-global-back-btn')?.addEventListener('click', () => this.goBack());
    host.querySelector('#emm-global-home-btn')?.addEventListener('click', () => {
      writeNavStack([{ routeId: 'dashboard', params: {}, substate: {} }]);
      this.navigate('dashboard', {}, { fromBack: true });
    });

    const input = host.querySelector('#emm-quick-search-input');
    const box = host.querySelector('#emm-quick-search-results');

    const runSearch = () => {
      if (!input || !box) return;
      const q = input.value.trim();
      if (!q) {
        box.style.display = 'none';
        box.innerHTML = '';
        return;
      }
      const mode = host.dataset.searchMode || 'all';
      const matches = searchRecordsLocal(q, mode);
      box.style.display = 'block';
      if (matches.length === 0) {
        box.innerHTML = `<div style="padding:8px 10px;font-size:0.78rem;color:#475569;">Aucun résultat pour « ${escapeHtml(q)} ».</div>`;
        return;
      }
      box.innerHTML = matches
        .map(
          (m) => `
          <button type="button" class="emm-search-hit" data-route="${escapeHtml(m.routeId)}" style="display:block;width:100%;text-align:left;padding:8px 10px;border:0;border-bottom:1px solid #e2e8f0;background:#fff;color:#0f172a;cursor:pointer;">
            <div style="font-size:0.8rem;font-weight:800;color:#0a6e2c;">${escapeHtml(m.candidate || m.entity || m.province)}</div>
            <div style="font-size:0.72rem;color:#334155;">${escapeHtml(m.province)} • ${escapeHtml(m.entity || '—')}</div>
            <div style="font-size:0.7rem;color:#64748b;">${escapeHtml(m.detail || '')}</div>
          </button>
        `
        )
        .join('');
      box.querySelectorAll('.emm-search-hit').forEach((btn) => {
        btn.addEventListener('click', () => {
          box.style.display = 'none';
          if (btn.dataset.route && btn.dataset.route !== routeId) {
            this.navigate(btn.dataset.route);
          }
        });
      });
    };

    host.querySelectorAll('[data-smode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        host.dataset.searchMode = btn.dataset.smode;
        this._renderPersistentBackBar();
        const nextInput = host.querySelector('#emm-quick-search-input');
        if (nextInput && input?.value) {
          nextInput.value = input.value;
          runSearch();
        }
      });
    });

    input?.addEventListener('input', runSearch);
  }

  async goBack() {
    if (this.stepBackInsideView()) {
      this._renderPersistentBackBar();
      return;
    }
    const currentRoute = store.getState()?.currentRoute || DEFAULT_AUTHENTICATED_ROUTE;
    if (currentRoute === 'dashboard') return;

    const stack = readNavStack();
    while (stack.length > 0 && stack[stack.length - 1].routeId === currentRoute) {
      stack.pop();
    }
    writeNavStack(stack);

    const prev = stack[stack.length - 1];
    if (prev?.routeId) {
      await this.navigate(prev.routeId, prev.params || {}, { fromBack: true });
    } else {
      await this.navigate(store.getState()?.user ? 'dashboard' : DEFAULT_GUEST_ROUTE, {}, { fromBack: true });
    }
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

    store.setState({ currentRoute: targetId });

    if (targetId === 'login') {
      writeNavStack([]);
    } else if (!navOptions.fromBack) {
      const stack = readNavStack();
      if (targetId === 'dashboard') {
        writeNavStack([{ routeId: 'dashboard', params: {} }]);
      } else {
        if (stack.length === 0 && user) stack.push({ routeId: 'dashboard', params: {} });
        const top = stack[stack.length - 1];
        if (!top || top.routeId !== targetId) {
          stack.push({ routeId: targetId, params: params || {} });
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
      container.innerHTML = `<div class="card"><h2>${escapeHtml(routeConfig.title)}</h2></div>`;
      ensureModuleReportSuite(container, targetId, routeConfig?.title);
      this._renderPersistentBackBar();
      return;
    }

    try {
      await handler(container, params, { route: routeConfig, user });
      ensureModuleReportSuite(container, targetId, routeConfig?.title);
      this._renderPersistentBackBar();
      window.dispatchEvent(new CustomEvent('emm:route-changed', { detail: { routeId: targetId } }));
    } catch (err) {
      console.error(`Erreur route "${targetId}" :`, err);
      container.innerHTML = `<div class="card"><h3>Erreur d'affichage</h3><p>Impossible de charger la vue.</p></div>`;
      ensureModuleReportSuite(container, targetId, routeConfig?.title);
      this._renderPersistentBackBar();
    }
  }
}

export const router = new Router();
