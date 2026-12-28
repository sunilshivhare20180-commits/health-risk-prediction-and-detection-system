/**
 * Client-side validation, show/hide password toggles, theme sync,
 * and API submission for HealthPulse AI Login and Registration pages.
 */

(function () {
  const THEME_KEY = 'healthpulse_theme';
  const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
  const PASSWORD_MIN = 8;
  const PASSWORD_MAX = 128;

  function isPasswordStrong(password) {
    if (typeof password !== 'string') return false;
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) return false;
    if (!/[a-z]/.test(password)) return false;
    if (!/[A-Z]/.test(password)) return false;
    if (!/\d/.test(password)) return false;
    return true;
  }

  function describePasswordRules() {
    return 'Use 8-128 characters with uppercase, lowercase, and a number.';
  }

  function applySavedTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    const icon = document.getElementById('theme-toggle-icon');
    if (icon) icon.textContent = saved === 'dark' ? '☀️' : '🌙';
  }

  function setupThemeToggle() {
    applySavedTheme();
    const btn = document.getElementById('theme-toggle-btn');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      localStorage.setItem(THEME_KEY, next);
      applySavedTheme();
    });
  }

  function setupPasswordToggles() {
    document.querySelectorAll('.auth-toggle-pw').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-target');
        const input = targetId ? document.getElementById(targetId) : null;
        if (!input) return;
        const showing = input.type === 'text';
        input.type = showing ? 'password' : 'text';
        btn.textContent = showing ? 'Show' : 'Hide';
        btn.setAttribute('aria-pressed', String(!showing));
        btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      });
    });
  }

  function showAlert(message, type = 'error') {
    const box = document.getElementById('auth-alert');
    if (!box) return;
    box.textContent = message;
    box.className = `auth-alert ${type}`;
    box.hidden = false;
  }

  function clearAlert() {
    const box = document.getElementById('auth-alert');
    if (!box) return;
    box.hidden = true;
    box.textContent = '';
  }

  function redirectToLocal(target) {
    const fallback = '/';
    if (
      typeof target !== 'string'
      || !target.startsWith('/')
      || target.startsWith('//')
      || target.includes('\\')
    ) {
      window.location.assign(fallback);
      return;
    }

    try {
      const destination = new URL(target, window.location.origin);
      if (destination.origin !== window.location.origin) {
        window.location.assign(fallback);
        return;
      }
      window.location.assign(destination.href);
    } catch (_error) {
      window.location.assign(fallback);
    }
  }

  function setupLoginForm() {
    const form = document.getElementById('login-form');
    if (!form) return;

    const emailEl = document.getElementById('login-email');
    const passwordEl = document.getElementById('login-password');
    const rememberEl = document.getElementById('login-remember');
    const submitBtn = document.getElementById('login-submit-btn');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearAlert();

      const email = (emailEl?.value || '').trim();
      const password = passwordEl?.value || '';
      const rememberMe = Boolean(rememberEl?.checked);

      if (!EMAIL_RE.test(email)) {
        showAlert('Enter a valid email address.');
        emailEl?.focus();
        return;
      }
      if (!password) {
        showAlert('Enter your password.');
        passwordEl?.focus();
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const next = params.get('next') || '/';

      submitBtn.disabled = true;
      submitBtn.textContent = 'Signing in…';
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, rememberMe, next }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showAlert(data.error || 'Could not sign in. Check your email and password.');
          return;
        }
        redirectToLocal(data.redirectTo || '/');
      } catch (_err) {
        showAlert('Cannot reach the HealthPulse server. Please try again.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Log In';
      }
    });
  }

  function setupRegisterForm() {
    const form = document.getElementById('register-form');
    if (!form) return;

    const nameEl = document.getElementById('register-name');
    const emailEl = document.getElementById('register-email');
    const passwordEl = document.getElementById('register-password');
    const confirmEl = document.getElementById('register-confirm-password');
    const submitBtn = document.getElementById('register-submit-btn');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearAlert();

      const fullName = (nameEl?.value || '').trim();
      const email = (emailEl?.value || '').trim();
      const password = passwordEl?.value || '';
      const confirmPassword = confirmEl?.value || '';

      if (fullName.length < 2 || fullName.length > 100) {
        showAlert('Full name must be between 2 and 100 characters.');
        nameEl?.focus();
        return;
      }
      if (!EMAIL_RE.test(email)) {
        showAlert('Enter a valid email address.');
        emailEl?.focus();
        return;
      }
      if (!isPasswordStrong(password)) {
        showAlert(describePasswordRules());
        passwordEl?.focus();
        return;
      }
      if (password !== confirmPassword) {
        showAlert('Passwords do not match.');
        confirmEl?.focus();
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Creating account…';
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fullName, email, password, confirmPassword }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showAlert(data.error || 'Could not create account. Please check your details.');
          return;
        }
        redirectToLocal(data.redirectTo || '/');
      } catch (_err) {
        showAlert('Cannot reach the HealthPulse server. Please try again.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Create Account';
      }
    });
  }

  function setupResetPanel() {
    const forgotBtn = document.getElementById('forgot-password-btn');
    const resetPanel = document.getElementById('reset-panel');
    if (!forgotBtn || !resetPanel) return;

    const requestResetBtn = document.getElementById('request-reset-btn');
    const resetCodeBox = document.getElementById('reset-code-box');
    const resetCodeEl = document.getElementById('reset-code');
    const resetForm = document.getElementById('reset-form');
    const resetPasswordEl = document.getElementById('reset-password');
    const resetSubmitBtn = document.getElementById('reset-submit-btn');

    const currentEmail = () => (document.getElementById('login-email')?.value || '').trim();

    forgotBtn.addEventListener('click', () => {
      resetPanel.hidden = false;
      forgotBtn.hidden = true;
      if (resetPasswordEl) resetPasswordEl.focus();
    });

    if (requestResetBtn) {
      requestResetBtn.addEventListener('click', async () => {
        const email = currentEmail();
        if (!EMAIL_RE.test(email)) {
          showAlert('Enter your account email above first, then request the reset code.');
          return;
        }
        requestResetBtn.disabled = true;
        requestResetBtn.textContent = 'Sending…';
        try {
          const res = await fetch('/api/auth/forgot-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            showAlert(data.error || 'Could not request a reset code.');
            return;
          }
          if (data.resetToken) {
            resetCodeEl.value = data.resetToken;
            resetCodeBox.hidden = false;
          }
          showAlert('Reset code ready. Use it within one hour.');
        } catch (_err) {
          showAlert('Cannot reach the HealthPulse server. Please try again.');
        } finally {
          requestResetBtn.disabled = false;
          requestResetBtn.textContent = 'Send reset code';
        }
      });
    }

    if (resetForm) {
      resetForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        clearAlert();

        const token = (resetCodeEl?.value || '').trim();
        const password = resetPasswordEl?.value || '';

        if (!token) {
          showAlert('Request a reset code first.');
          return;
        }
        if (!isPasswordStrong(password)) {
          showAlert(describePasswordRules());
          resetPasswordEl?.focus();
          return;
        }

        resetSubmitBtn.disabled = true;
        resetSubmitBtn.textContent = 'Updating…';
        try {
          const res = await fetch('/api/auth/reset-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, password }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            showAlert(data.error || 'Could not reset password. The code may be expired or invalid.');
            return;
          }
          showAlert('Password updated. You can now log in with your new password.');
          resetPanel.hidden = true;
          forgotBtn.hidden = false;
          resetForm.reset();
          resetCodeBox.hidden = true;
          resetCodeEl.value = '';
        } catch (_err) {
          showAlert('Cannot reach the HealthPulse server. Please try again.');
        } finally {
          resetSubmitBtn.disabled = false;
          resetSubmitBtn.textContent = 'Update password';
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    setupThemeToggle();
    setupPasswordToggles();
    setupLoginForm();
    setupRegisterForm();
    setupResetPanel();
  });
})();
