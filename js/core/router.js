// js/core/router.js
// Gestionnaire de navigation SPA sans rechargement — EMM RD CONGO

import { ROUTES, DEFAULT_AUTHENTICATED_ROUTE, DEFAULT_GUEST_ROUTE } from '../config/routes.js';
import { canAccessRoute } from './permissions.js';
import { store } from './store.js';

let lastImportedPdfName = '';

function ensurePdfImportBar(container, routeId) {
  if (!container) return;

  const existing = container.querySelector('.emm-global-pdf-import-bar');
  if (existing) existing.remove();

  const bar = document.createElement('div');
  bar.className = 'emm-global-pdf-import-bar card';
  bar.style.cssText =
    'margin-top:12px;padding:10px 14px;background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;';

  const inputId = `emm-pdf-input-${routeId || 'module'}`;

  bar.innerHTML = `
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
      <label for="${inputId}" class="btn-secondary" style="cursor:pointer;margin:0;display:inline-flex;align-items:center;gap:6px;">
        📄 Import fichier PDF
      </label>
      <input id="${inputId}" type="file" accept="application/pdf,.pdf" style="display:none;" />
      <span class="emm-pdf-status" style="font-size:0.78rem;color:#0a6e2c;font-weight:700;">
        ${lastImportedPdfName ? `✅ Fichier sélectionné : ${lastImportedPdfName}` : 'Aucun PDF importé'}
      </span>
    </div>
  `;

  const input = bar.querySelector(`#${inputId}`);
  const statusEl = bar.querySelector('.emm-pdf-status');

  input?.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    lastImportedPdfName = file.name;
    if (statusEl) {
      statusEl.textContent = `✅ Fichier sélectionné : ${file.name}`;
    }
    window.dispatchEvent(
      new CustomEvent('emm:pdf-imported', {
        detail: { file, fileName: file.name, routeId }
      })
    );
  });

  container.appendChild(bar);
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
      ensurePdfImportBar(container, targetId);
      return;
    }

    try {
      await handler(container, params, { route: routeConfig, user });
      ensurePdfImportBar(container, targetId);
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
      ensurePdfImportBar(container, targetId);
    }
  }
}

export const router = new Router();
