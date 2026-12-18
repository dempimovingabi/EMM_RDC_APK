// js/ui/header.js
// En-tête applicatif, Gestes Hamburger, Luminosité, Sécurité, Rapports & Sauvegarde JSON — EMM RD CONGO

import { store } from '../core/store.js';
import { router } from '../core/router.js';
import { PROVINCES_RDC } from '../config/constants.js';
import { ROUTES } from '../config/routes.js';
import { changeUserPassword } from '../modules/auth/login.view.js';
import {
  PRINTABLE_MODULES_LIST,
  renderPrintStyleControls,
  printModuleReportPdf,
  downloadModuleReportWord,
  printAllAppReportsPdf,
  downloadAllAppReportsWord
} from '../utils/report-export.js';
import {
  exportFullAppBackupJson,
  importFullAppBackupJson
} from '../utils/receipt-backup.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function applyBrightness(isDark) {
  const dark = Boolean(isDark);
  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.toggle('dark-mode', dark);
    document.body.style.filter = dark ? 'brightness(0.92)' : 'brightness(1)';
  }
  try {
    localStorage.setItem('emm_dark_mode', String(dark));
  } catch (_) {}
  store.setState({ darkMode: dark });
}

function getDrawerRoutes(user) {
  const role = String(user?.role || '').toLowerCase();
  const list = [
    { id: 'dashboard', label: '📊 Tableau de bord' },
    { id: 'frequences', label: '📈 Fréquences' },
    { id: 'finance', label: '💰 Suivi de versement' },
    { id: 'depouillement', label: '🧾 Dépouillement' },
    { id: 'patrimoine', label: '🏛️ Patrimoine' },
    { id: 'archives', label: '🗂️ Archives' },
    { id: 'administration', label: '🛡️ Administration' },
    { id: 'tutoriels', label: '📚 Tutoriels & Guides' }
  ];
  if (role === 'admin' || role === 'super_admin' || role === 'administrateur') {
    list.push({ id: 'parametres', label: '⚙️ Paramètres' });
  }
  return list.filter((item) => Boolean(ROUTES?.[item.id]));
}

export function initHeader(logoutUserFn = null) {
  const headerEl = document.getElementById('app-header');
  if (!headerEl) return;

  let drawerOpen = false;
  let changePwdOpen = false;
  let selectedReportModule = 'depouillement';
  let drawerPrintSize = 12;
  let drawerPrintFont = '12';

  const savedDark = localStorage.getItem('emm_dark_mode');
  if (savedDark === 'true' || savedDark === 'false') {
    const isDark = savedDark === 'true';
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('dark-mode', isDark);
      document.body.style.filter = isDark ? 'brightness(0.92)' : 'brightness(1)';
    }
    if (Boolean(store.getState()?.darkMode) !== isDark) {
      store.setState({ darkMode: isDark });
    }
  }

  const paint = () => {
    const state = store.getState() || {};
    const user = state.user || null;
    const currentRoute = state.currentRoute || 'dashboard';
    const isDark = Boolean(state.darkMode);
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    if (!user || currentRoute === 'login') {
      headerEl.classList.add('hidden');
      headerEl.style.display = 'none';
      headerEl.innerHTML = '';
      drawerOpen = false;
      changePwdOpen = false;
      return;
    }

    const activeProvince =
      state.activeProvince ||
      user.province ||
      localStorage.getItem('emm_active_province') ||
      'KASAÏ-CENTRAL';

    headerEl.classList.remove('hidden');
    headerEl.style.display = 'block';

    const routeTitle = ROUTES?.[currentRoute]?.title || 'EMM RD CONGO';
    const provinceList =
      Array.isArray(PROVINCES_RDC) && PROVINCES_RDC.length > 0
        ? PROVINCES_RDC
        : [activeProvince];

    const provinceOptions = provinceList
      .map(
        (p) =>
          `<option value="${escapeHtml(p)}" ${
            p === activeProvince ? 'selected' : ''
          }>${escapeHtml(p)}</option>`
      )
      .join('');

    const navLinksHtml = getDrawerRoutes(user)
      .map(
        (item) => `
        <button
          type="button"
          class="emm-drawer-link ${currentRoute === item.id ? 'active' : ''}"
          data-route="${escapeHtml(item.id)}"
          style="display:flex;align-items:center;justify-content:space-between;width:100%;text-align:left;padding:9px 12px;margin-bottom:5px;border-radius:8px;border:1px solid #e2e8f0;background:${
            currentRoute === item.id ? '#ecfdf5' : '#ffffff'
          };color:${currentRoute === item.id ? '#0a6e2c' : '#0f172a'};font-weight:${
            currentRoute === item.id ? '700' : '600'
          };font-size:0.84rem;cursor:pointer;"
        >
          <span>${escapeHtml(item.label)}</span>
          <span>›</span>
        </button>
      `
      )
      .join('');

    const moduleSelectOptions = PRINTABLE_MODULES_LIST.map(
      (m) =>
        `<option value="${escapeHtml(m.id)}" ${
          m.id === selectedReportModule ? 'selected' : ''
        }>${escapeHtml(m.label)}</option>`
    ).join('');

    headerEl.innerHTML = `
      <div class="header-bar" style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 2px;color:#ffffff;">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
          <button
            type="button"
            id="emm-hamburger-btn"
            class="hamburger-btn"
            aria-label="Ouvrir le menu hamburger"
            aria-expanded="${drawerOpen ? 'true' : 'false'}"
            style="display:inline-flex !important;align-items:center;justify-content:center;width:38px;height:38px;border-radius:8px;border:1px solid #ffffff;background:#ffffff;color:#0a6e2c;font-size:1.25rem;font-weight:900;cursor:pointer;flex-shrink:0;"
          >
            ☰
          </button>
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:6px;">
              <span style="font-size:0.88rem;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                ${escapeHtml(routeTitle)}
              </span>
              <span style="font-size:0.65rem;padding:1px 6px;border-radius:999px;background:${
                isOnline ? 'rgba(255,255,255,0.22)' : 'rgba(220,38,38,0.85)'
              };font-weight:700;">
                ${isOnline ? 'En ligne' : 'Hors ligne'}
              </span>
            </div>
            <div style="font-size:0.72rem;opacity:0.92;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${escapeHtml(user.email || 'Membre')} • ${escapeHtml(user.role || 'Utilisateur')}
            </div>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
          <button
            type="button"
            id="emm-brightness-btn"
            aria-label="Basculer la luminosité / thème"
            title="${isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}"
            style="display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:8px;border:1px solid rgba(255,255,255,0.55);background:rgba(255,255,255,0.16);color:#ffffff;font-size:1rem;cursor:pointer;flex-shrink:0;"
          >
            ${isDark ? '☀️' : '🌙'}
          </button>
          <select
            id="emm-province-select"
            aria-label="Choisir la province"
            style="padding:5px 8px;border-radius:6px;border:1px solid rgba(255,255,255,0.4);background:#ffffff;color:#0f172a;font-size:0.75rem;font-weight:700;max-width:130px;"
          >
            ${provinceOptions}
          </select>
        </div>
      </div>

      ${
        drawerOpen
          ? `
          <div
            id="emm-drawer-backdrop"
            style="position:fixed;inset:0;z-index:9990;background:rgba(15,23,42,0.48);display:flex;"
          >
            <aside
              id="emm-drawer-panel"
              style="width:295px;max-width:88vw;height:100%;background:#ffffff;color:#0f172a;padding:16px 14px;overflow-y:auto;box-shadow:4px 0 20px rgba(0,0,0,0.25);display:flex;flex-direction:column;justify-content:space-between;transition:transform 0.18s ease;"
            >
              <div>
                <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:12px;margin-bottom:12px;border-bottom:1px solid #e2e8f0;">
                  <div>
                    <div style="font-size:0.92rem;font-weight:800;color:#0a6e2c;">EMM RD CONGO</div>
                    <div style="font-size:0.72rem;color:#475569;">${escapeHtml(activeProvince)} • Glisser ← pour fermer</div>
                  </div>
                  <div style="display:flex;align-items:center;gap:6px;">
                    <button
                      type="button"
                      id="emm-drawer-brightness"
                      aria-label="Basculer la luminosité"
                      style="padding:5px 8px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-size:0.75rem;font-weight:700;cursor:pointer;"
                    >
                      ${isDark ? '☀️ Clair' : '🌙 Sombre'}
                    </button>
                    <button
                      type="button"
                      id="emm-drawer-close"
                      aria-label="Fermer le menu"
                      style="width:32px;height:32px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-weight:700;cursor:pointer;"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <div style="margin-bottom:14px;">
                  ${navLinksHtml}
                </div>

                <div style="padding:10px;border-radius:10px;background:#f8fafc;border:1px solid #cbd5e1;margin-bottom:12px;">
                  <div style="font-size:0.8rem;font-weight:800;color:#0a6e2c;margin-bottom:6px;">
                    🖨️ Raccourci Impression par Module
                  </div>
                  <label for="drawer-report-module-select" style="display:block;font-size:0.74rem;font-weight:700;color:#334155;margin-bottom:4px;">
                    Choisir le module à imprimer :
                  </label>
                  <select
                    id="drawer-report-module-select"
                    style="width:100%;padding:7px 8px;border-radius:8px;border:1px solid #94a3b8;background:#ffffff;color:#0f172a;font-size:0.8rem;font-weight:700;margin-bottom:8px;"
                  >
                    ${moduleSelectOptions}
                  </select>

                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
                    ${renderPrintStyleControls({
                      sizeId: 'drawer-print-size',
                      fontId: 'drawer-print-font',
                      defaultSize: drawerPrintSize,
                      defaultFont: drawerPrintFont
                    })}
                  </div>

                  <button
                    type="button"
                    id="drawer-print-module-pdf"
                    class="btn-primary"
                    style="width:100%;padding:8px 10px;font-size:0.8rem;margin-bottom:6px;cursor:pointer;"
                  >
                    🖨️ Imprimer PDF du module choisi
                  </button>
                  <button
                    type="button"
                    id="drawer-download-module-word"
                    class="btn-secondary"
                    style="width:100%;padding:8px 10px;font-size:0.8rem;margin-bottom:8px;cursor:pointer;"
                  >
                    📝 Télécharger Word du module choisi
                  </button>

                  <div style="border-top:1px dashed #cbd5e1;padding-top:8px;margin-top:4px;">
                    <button
                      type="button"
                      id="drawer-print-all-pdf"
                      class="btn-secondary"
                      style="width:100%;padding:7px 10px;font-size:0.76rem;margin-bottom:5px;cursor:pointer;"
                    >
                      🖨️ Imprimer PDF (Tous les modules)
                    </button>
                    <button
                      type="button"
                      id="drawer-download-all-word"
                      class="btn-secondary"
                      style="width:100%;padding:7px 10px;font-size:0.76rem;cursor:pointer;"
                    >
                      📝 Télécharger Word (Tous les modules)
                    </button>
                  </div>
                </div>

                <div style="padding:10px;border-radius:10px;background:#f8fafc;border:1px solid #cbd5e1;margin-bottom:12px;">
                  <div style="font-size:0.8rem;font-weight:800;color:#0f172a;margin-bottom:6px;">
                    💾 Sauvegarde Locale (JSON)
                  </div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button
                      type="button"
                      id="drawer-export-json"
                      class="btn-secondary"
                      style="flex:1;padding:7px 8px;font-size:0.76rem;cursor:pointer;"
                    >
                      📤 Exporter
                    </button>
                    <label
                      for="drawer-import-json-input"
                      class="btn-secondary"
                      style="flex:1;padding:7px 8px;font-size:0.76rem;cursor:pointer;text-align:center;margin:0;"
                    >
                      📥 Importer
                    </label>
                    <input
                      id="drawer-import-json-input"
                      type="file"
                      accept="application/json,.json"
                      style="display:none;"
                    />
                  </div>
                </div>
              </div>

              <div style="padding-top:12px;margin-top:8px;border-top:1px solid #e2e8f0;">
                <button
                  type="button"
                  id="emm-drawer-change-pwd"
                  style="width:100%;padding:8px 12px;margin-bottom:6px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-weight:700;font-size:0.8rem;cursor:pointer;"
                >
                  🔒 Changer mot de passe
                </button>
                ${
                  changePwdOpen
                    ? `
                    <form id="emm-drawer-cp-form" style="padding:8px;margin-bottom:8px;border-radius:8px;background:#f8fafc;border:1px solid #cbd5e1;">
                      <input id="dcp-current" type="password" required placeholder="Mot de passe actuel" style="width:100%;padding:6px 8px;margin-bottom:6px;border-radius:6px;border:1px solid #94a3b8;font-size:0.78rem;" />
                      <input id="dcp-new" type="password" required minlength="6" placeholder="Nouveau mot de passe (6+)" style="width:100%;padding:6px 8px;margin-bottom:6px;border-radius:6px;border:1px solid #94a3b8;font-size:0.78rem;" />
                      <input id="dcp-confirm" type="password" required minlength="6" placeholder="Confirmer" style="width:100%;padding:6px 8px;margin-bottom:6px;border-radius:6px;border:1px solid #94a3b8;font-size:0.78rem;" />
                      <div id="dcp-msg" style="font-size:0.74rem;font-weight:700;margin-bottom:6px;color:#0a6e2c;"></div>
                      <button type="submit" class="btn-primary" style="width:100%;padding:7px;font-size:0.78rem;cursor:pointer;">
                        Valider le changement
                      </button>
                    </form>
                  `
                    : ''
                }
                <button
                  type="button"
                  id="emm-drawer-logout"
                  style="width:100%;padding:9px 12px;border-radius:8px;border:1px solid #fecaca;background:#fef2f2;color:#b91c1c;font-weight:700;font-size:0.82rem;cursor:pointer;"
                >
                  🚪 Déconnexion
                </button>
              </div>
            </aside>
          </div>
        `
          : ''
      }
    `;

    const drawerPanel = headerEl.querySelector('#emm-drawer-panel');
    if (drawerPanel) {
      let touchStartX = 0;
      let touchStartY = 0;
      let currentDeltaX = 0;

      drawerPanel.addEventListener(
        'touchstart',
        (e) => {
          const t = e.touches?.[0];
          if (!t) return;
          touchStartX = t.clientX;
          touchStartY = t.clientY;
          currentDeltaX = 0;
          drawerPanel.style.transition = 'none';
        },
        { passive: true }
      );

      drawerPanel.addEventListener(
        'touchmove',
        (e) => {
          const t = e.touches?.[0];
          if (!t) return;
          const dx = t.clientX - touchStartX;
          const dy = t.clientY - touchStartY;
          if (dx < 0 && Math.abs(dx) > Math.abs(dy)) {
            currentDeltaX = dx;
            drawerPanel.style.transform = `translateX(${dx}px)`;
          }
        },
        { passive: true }
      );

      drawerPanel.addEventListener('touchend', () => {
        drawerPanel.style.transition = 'transform 0.18s ease';
        if (currentDeltaX < -70) {
          drawerOpen = false;
          changePwdOpen = false;
          paint();
        } else {
          drawerPanel.style.transform = 'translateX(0)';
        }
      });
    }

    const toggleBrightness = () => {
      const currentDark = Boolean(store.getState()?.darkMode);
      applyBrightness(!currentDark);
    };

    headerEl.querySelector('#emm-brightness-btn')?.addEventListener('click', toggleBrightness);
    headerEl.querySelector('#emm-drawer-brightness')?.addEventListener('click', toggleBrightness);

    headerEl.querySelector('#emm-hamburger-btn')?.addEventListener('click', () => {
      drawerOpen = !drawerOpen;
      if (!drawerOpen) changePwdOpen = false;
      paint();
    });

    headerEl.querySelector('#emm-drawer-close')?.addEventListener('click', () => {
      drawerOpen = false;
      changePwdOpen = false;
      paint();
    });

    headerEl.querySelector('#emm-drawer-backdrop')?.addEventListener('click', (e) => {
      if (e.target && e.target.id === 'emm-drawer-backdrop') {
        drawerOpen = false;
        changePwdOpen = false;
        paint();
      }
    });

    headerEl.querySelector('#emm-province-select')?.addEventListener('change', (e) => {
      const nextProv = e.target.value;
      try {
        localStorage.setItem('emm_active_province', nextProv);
      } catch (_) {}
      store.setState({ activeProvince: nextProv });
      router.navigate(store.getState().currentRoute || 'dashboard');
    });

    headerEl.querySelectorAll('.emm-drawer-link').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetRoute = btn.dataset.route;
        drawerOpen = false;
        changePwdOpen = false;
        paint();
        if (targetRoute) {
          router.navigate(targetRoute);
        }
      });
    });

    headerEl.querySelector('#drawer-report-module-select')?.addEventListener('change', (e) => {
      selectedReportModule = e.target.value || 'depouillement';
    });

    headerEl.querySelector('#drawer-print-size')?.addEventListener('change', (e) => {
      drawerPrintSize = Math.min(24, Math.max(12, Number(e.target.value) || 12));
    });

    headerEl.querySelector('#drawer-print-font')?.addEventListener('change', (e) => {
      drawerPrintFont = e.target.value || '12';
    });

    headerEl.querySelector('#drawer-print-module-pdf')?.addEventListener('click', () => {
      const modId =
        headerEl.querySelector('#drawer-report-module-select')?.value || selectedReportModule;
      drawerOpen = false;
      paint();
      printModuleReportPdf(modId, { fontSize: drawerPrintSize, fontFamily: drawerPrintFont });
    });

    headerEl.querySelector('#drawer-download-module-word')?.addEventListener('click', () => {
      const modId =
        headerEl.querySelector('#drawer-report-module-select')?.value || selectedReportModule;
      drawerOpen = false;
      paint();
      downloadModuleReportWord(modId, { fontSize: drawerPrintSize, fontFamily: drawerPrintFont });
    });

    headerEl.querySelector('#drawer-print-all-pdf')?.addEventListener('click', () => {
      drawerOpen = false;
      paint();
      printAllAppReportsPdf({ fontSize: drawerPrintSize, fontFamily: drawerPrintFont });
    });

    headerEl.querySelector('#drawer-download-all-word')?.addEventListener('click', () => {
      drawerOpen = false;
      paint();
      downloadAllAppReportsWord({ fontSize: drawerPrintSize, fontFamily: drawerPrintFont });
    });

    headerEl.querySelector('#drawer-export-json')?.addEventListener('click', () => {
      exportFullAppBackupJson();
    });

    headerEl.querySelector('#drawer-import-json-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        await importFullAppBackupJson(file);
        drawerOpen = false;
        paint();
        await router.navigate(store.getState().currentRoute || 'dashboard');
      } catch (err) {
        console.error('Erreur import sauvegarde JSON :', err);
      }
    });

    headerEl.querySelector('#emm-drawer-change-pwd')?.addEventListener('click', () => {
      changePwdOpen = !changePwdOpen;
      paint();
    });

    headerEl.querySelector('#emm-drawer-cp-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const currentPassword = headerEl.querySelector('#dcp-current')?.value || '';
      const newPassword = headerEl.querySelector('#dcp-new')?.value || '';
      const confirmPassword = headerEl.querySelector('#dcp-confirm')?.value || '';
      const msgEl = headerEl.querySelector('#dcp-msg');

      if (newPassword.length < 6) {
        if (msgEl) {
          msgEl.style.color = '#b91c1c';
          msgEl.textContent = 'Minimum 6 caractères.';
        }
        return;
      }
      if (newPassword !== confirmPassword) {
        if (msgEl) {
          msgEl.style.color = '#b91c1c';
          msgEl.textContent = 'Les mots de passe ne correspondent pas.';
        }
        return;
      }

      try {
        await changeUserPassword({ currentPassword, newPassword });
        if (msgEl) {
          msgEl.style.color = '#0a6e2c';
          msgEl.textContent = 'Mot de passe mis à jour !';
        }
        setTimeout(() => {
          changePwdOpen = false;
          paint();
        }, 1200);
      } catch (err) {
        if (msgEl) {
          msgEl.style.color = '#b91c1c';
          msgEl.textContent = `Erreur : ${err?.code || err?.message || 'échec'}`;
        }
      }
    });

    headerEl.querySelector('#emm-drawer-logout')?.addEventListener('click', async () => {
      drawerOpen = false;
      changePwdOpen = false;
      paint();
      if (typeof logoutUserFn === 'function') {
        await logoutUserFn();
      } else {
        store.setUser(null);
        router.navigate('login');
      }
    });
  };

  if (!document.__emmSwipeOpenBound) {
    document.__emmSwipeOpenBound = true;
    let edgeStartX = 0;
    let edgeStartY = 0;
    let trackingEdge = false;

    document.addEventListener(
      'touchstart',
      (e) => {
        const state = store.getState() || {};
        if (!state.user || state.currentRoute === 'login' || drawerOpen) return;
        const t = e.touches?.[0];
        if (!t) return;
        if (t.clientX <= 28) {
          edgeStartX = t.clientX;
          edgeStartY = t.clientY;
          trackingEdge = true;
        }
      },
      { passive: true }
    );

    document.addEventListener(
      'touchend',
      (e) => {
        if (!trackingEdge) return;
        trackingEdge = false;
        const t = e.changedTouches?.[0];
        if (!t) return;
        const dx = t.clientX - edgeStartX;
        const dy = Math.abs(t.clientY - edgeStartY);
        if (dx > 70 && dy < 60) {
          drawerOpen = true;
          paint();
        }
      },
      { passive: true }
    );
  }

  paint();
  if (typeof store.subscribe === 'function') {
    store.subscribe(paint);
  }
  window.addEventListener('emm:route-changed', paint);
  window.addEventListener('online', paint);
  window.addEventListener('offline', paint);
}

export const renderHeader = initHeader;
