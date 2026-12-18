// js/modules/auth/login.view.js
// Vue de connexion (LoginView) — EMM RD CONGO

import { APP_CONFIG } from '../../config/constants.js';
import * as authCtrl from './auth.controller.js';
import { router } from '../../core/router.js';
import { DEFAULT_AUTHENTICATED_ROUTE } from '../../config/routes.js';
import { showToast } from '../../ui/toast.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function changeUserPassword({ currentPassword, newPassword }) {
  if (typeof authCtrl.changePassword === 'function') {
    return await authCtrl.changePassword(currentPassword, newPassword);
  }
  if (typeof authCtrl.updateUserPassword === 'function') {
    return await authCtrl.updateUserPassword(currentPassword, newPassword);
  }

  const fbAuthMod = await import('firebase/auth').catch(() => null);
  const fbAppMod = await import('../../services/firebase.service.js').catch(() => null);
  const auth = fbAppMod?.auth || fbAuthMod?.getAuth?.();
  const user = auth?.currentUser;

  if (!user || !fbAuthMod) {
    throw new Error('Fonction de changement de mot de passe indisponible dans auth.controller.js.');
  }

  if (
    currentPassword &&
    user.email &&
    fbAuthMod.EmailAuthProvider &&
    fbAuthMod.reauthenticateWithCredential
  ) {
    const cred = fbAuthMod.EmailAuthProvider.credential(user.email, currentPassword);
    await fbAuthMod.reauthenticateWithCredential(user, cred);
  }

  if (typeof fbAuthMod.updatePassword === 'function') {
    await fbAuthMod.updatePassword(user, newPassword);
    return true;
  }

  throw new Error('Impossible de mettre à jour le mot de passe.');
}

export async function renderLoginView(container) {
  container.innerHTML = `
    <section class="login-screen">
      <div class="login-card">
        <div class="login-header">
          <img
            src="./assets/icons/logo-emm.png"
            alt="Logo EMM-RDC"
            class="login-logo"
            onerror="this.style.display='none';"
          />
          <h2>${escapeHtml(APP_CONFIG.churchName)}</h2>
          <p class="login-subtitle">${escapeHtml(APP_CONFIG.shortName)} — Connexion</p>
        </div>

        <form id="login-form" class="form-stack">
          <div class="form-group">
            <label for="login-email">Adresse e-mail</label>
            <input
              id="login-email"
              name="email"
              type="email"
              required
              autocomplete="email"
              placeholder="exemple@emm-rdc.org"
            />
          </div>

          <div class="form-group">
            <label for="login-password">Mot de passe</label>
            <div style="position:relative;display:flex;align-items:center;">
              <input
                id="login-password"
                name="password"
                type="password"
                required
                autocomplete="current-password"
                placeholder="••••••••"
                style="width:100%;padding-right:44px;"
              />
              <button
                type="button"
                id="btn-toggle-password"
                aria-label="Afficher ou masquer le mot de passe"
                title="Afficher / masquer le mot de passe"
                style="position:absolute;right:6px;background:transparent;border:none;font-size:1.05rem;cursor:pointer;padding:4px 6px;"
              >
                👁️
              </button>
            </div>
          </div>

          <div
            id="login-feedback"
            role="status"
            aria-live="polite"
            style="display:none;padding:8px 10px;border-radius:8px;font-size:0.8rem;font-weight:700;"
          ></div>

          <button type="submit" id="btn-login-submit" class="btn-primary" style="cursor:pointer;">
            Se connecter
          </button>
        </form>

        <div class="login-actions" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <button type="button" id="btn-forgot-password" class="btn-link" style="cursor:pointer;">
            🔑 Mot de passe oublié ?
          </button>
          <button type="button" id="btn-open-change-password" class="btn-link" style="cursor:pointer;">
            🔒 Changer mot de passe
          </button>
        </div>

        <div
          id="change-password-panel"
          style="display:none;margin-top:12px;padding:12px;border-radius:10px;background:#f8fafc;border:1px solid #cbd5e1;"
        >
          <div style="font-size:0.84rem;font-weight:800;color:#0a6e2c;margin-bottom:8px;">
            🔒 Changer le mot de passe (compte connecté)
          </div>
          <form id="change-password-form" class="form-stack">
            <div class="form-group">
              <label for="cp-current">Mot de passe actuel</label>
              <input id="cp-current" type="password" required autocomplete="current-password" />
            </div>
            <div class="form-group">
              <label for="cp-new">Nouveau mot de passe (min. 6 caractères)</label>
              <input id="cp-new" type="password" required minlength="6" autocomplete="new-password" />
            </div>
            <div class="form-group">
              <label for="cp-confirm">Confirmer le nouveau mot de passe</label>
              <input id="cp-confirm" type="password" required minlength="6" autocomplete="new-password" />
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="submit" id="btn-cp-submit" class="btn-primary" style="flex:1;cursor:pointer;">
                Enregistrer
              </button>
              <button type="button" id="btn-cp-cancel" class="btn-secondary" style="cursor:pointer;">
                Annuler
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  `;

  const form = container.querySelector('#login-form');
  const passwordInput = container.querySelector('#login-password');
  const togglePwdBtn = container.querySelector('#btn-toggle-password');
  const forgotBtn = container.querySelector('#btn-forgot-password');
  const openCpBtn = container.querySelector('#btn-open-change-password');
  const cpPanel = container.querySelector('#change-password-panel');
  const cpForm = container.querySelector('#change-password-form');
  const cpCancelBtn = container.querySelector('#btn-cp-cancel');
  const submitBtn = container.querySelector('#btn-login-submit');
  const feedbackEl = container.querySelector('#login-feedback');

  const setFeedback = (message, mode = 'info') => {
    if (!feedbackEl) return;
    if (!message) {
      feedbackEl.style.display = 'none';
      feedbackEl.textContent = '';
      return;
    }
    feedbackEl.style.display = 'block';
    feedbackEl.textContent = message;
    if (mode === 'error') {
      feedbackEl.style.background = '#fef2f2';
      feedbackEl.style.color = '#b91c1c';
      feedbackEl.style.border = '1px solid #fecaca';
    } else if (mode === 'success') {
      feedbackEl.style.background = '#ecfdf5';
      feedbackEl.style.color = '#0a6e2c';
      feedbackEl.style.border = '1px solid #86efac';
    } else {
      feedbackEl.style.background = '#f8fafc';
      feedbackEl.style.color = '#0f172a';
      feedbackEl.style.border = '1px solid #cbd5e1';
    }
  };

  togglePwdBtn?.addEventListener('click', () => {
    if (!passwordInput) return;
    const isHidden = passwordInput.type === 'password';
    passwordInput.type = isHidden ? 'text' : 'password';
    togglePwdBtn.textContent = isHidden ? '🙈' : '👁️';
  });

  openCpBtn?.addEventListener('click', () => {
    if (!cpPanel) return;
    const show = cpPanel.style.display === 'none';
    cpPanel.style.display = show ? 'block' : 'none';
  });

  cpCancelBtn?.addEventListener('click', () => {
    if (cpPanel) cpPanel.style.display = 'none';
    cpForm?.reset();
  });

  cpForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const currentPassword = String(container.querySelector('#cp-current')?.value || '');
    const newPassword = String(container.querySelector('#cp-new')?.value || '');
    const confirmPassword = String(container.querySelector('#cp-confirm')?.value || '');

    if (newPassword.length < 6) {
      setFeedback('Le nouveau mot de passe doit contenir au moins 6 caractères.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback('La confirmation du mot de passe ne correspond pas.', 'error');
      return;
    }

    const cpSubmit = container.querySelector('#btn-cp-submit');
    try {
      if (cpSubmit) {
        cpSubmit.disabled = true;
        cpSubmit.textContent = 'Mise à jour...';
      }
      await changeUserPassword({ currentPassword, newPassword });
      setFeedback('Mot de passe mis à jour avec succès.', 'success');
      showToast('Mot de passe modifié avec succès.', 'success');
      cpForm.reset();
      if (cpPanel) cpPanel.style.display = 'none';
    } catch (err) {
      console.error('Erreur changement mot de passe :', err);
      const code = err?.code || 'erreur';
      const msg = `Impossible de changer le mot de passe [${code}] — connectez-vous d'abord si nécessaire.`;
      setFeedback(msg, 'error');
      showToast(msg, 'error');
    } finally {
      if (cpSubmit) {
        cpSubmit.disabled = false;
        cpSubmit.textContent = 'Enregistrer';
      }
    }
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = String(form.email?.value || '').trim();
    const password = String(form.password?.value || '');

    if (!email || !password) {
      setFeedback('Veuillez saisir votre adresse e-mail et votre mot de passe.', 'error');
      showToast('Veuillez saisir l’adresse e-mail et le mot de passe.', 'error');
      return;
    }

    try {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Connexion en cours...';
      }
      setFeedback('Vérification de vos identifiants en cours...', 'info');

      await authCtrl.loginUser(email, password);

      setFeedback('Connexion réussie, redirection...', 'success');
      showToast('Connexion réussie', 'success');
      await router.navigate(DEFAULT_AUTHENTICATED_ROUTE);
    } catch (err) {
      console.error('Erreur connexion :', err);
      const code = err?.code || 'inconnu';
      const detail = err?.message ? ` — ${err.message}` : '';
      const msg = `Échec de la connexion [${code}]${detail}`;
      setFeedback(msg, 'error');
      showToast(msg, 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Se connecter';
      }
    }
  });

  forgotBtn?.addEventListener('click', async () => {
    const email = String(form?.email?.value || '').trim();
    if (!email) {
      setFeedback('Saisissez d’abord votre adresse e-mail ci-dessus.', 'info');
      showToast('Saisissez d’abord votre adresse e-mail ci-dessus.', 'info');
      return;
    }
    try {
      if (forgotBtn) forgotBtn.disabled = true;
      setFeedback('Envoi du lien de réinitialisation...', 'info');
      await authCtrl.resetPassword(email);
      setFeedback('E-mail de réinitialisation envoyé. Vérifiez votre boîte mail.', 'success');
      showToast('E-mail de réinitialisation envoyé.', 'success');
    } catch (err) {
      console.error('Erreur réinitialisation mot de passe :', err);
      const msg = `Erreur réinitialisation [${err?.code || 'inconnu'}]`;
      setFeedback(msg, 'error');
      showToast(msg, 'error');
    } finally {
      if (forgotBtn) forgotBtn.disabled = false;
    }
  });
}
