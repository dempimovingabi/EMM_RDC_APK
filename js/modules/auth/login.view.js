// js/modules/auth/login.view.js
// Vue de connexion (LoginView) — EMM RD CONGO

import { APP_CONFIG } from '../../config/constants.js';
import { loginUser, resetPassword } from './auth.controller.js';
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
            <input
              id="login-password"
              name="password"
              type="password"
              required
              autocomplete="current-password"
              placeholder="••••••••"
            />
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

        <div class="login-actions">
          <button type="button" id="btn-forgot-password" class="btn-link" style="cursor:pointer;">
            Mot de passe oublié ?
          </button>
        </div>
      </div>
    </section>
  `;

  const form = container.querySelector('#login-form');
  const forgotBtn = container.querySelector('#btn-forgot-password');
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

      await loginUser(email, password);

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
      await resetPassword(email);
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
