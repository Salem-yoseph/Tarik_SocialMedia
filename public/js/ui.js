/* ==========================================================================
   Tarik (ታሪክ) — Shared UI Utilities, Modals, Toasts, Posts & Comments
   ========================================================================== */

(() => {
  const state = {
    currentUser: null,
    authReady: false,
    pendingToasts: [],
    onAuthChange: null,
    onPostChange: null,
    onFollowChange: null,
    confirmCallback: null,
    editingPostId: null,
    editingRemoveImage: false,
    resetToken: '',
    bannerDismissed: false,
    statusBannerOverride: null,
  };

  /* -------------------- Escaping & Formatting -------------------- */

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    if (!url || typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (/^\/uploads\/[a-zA-Z0-9._-]+$/.test(trimmed)) return trimmed;
    try {
      const parsed = new URL(trimmed, window.location.origin);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return trimmed;
      }
    } catch {
      return '';
    }
    return '';
  }

  function getInitials(name) {
    const parts = String(name || 'U')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!parts.length) return 'U';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function renderAvatar(user, sizeClass = '') {
    const cls = ['avatar', sizeClass].filter(Boolean).join(' ');
    const src = safeUrl(user?.avatarUrl);
    const initials = escapeHtml(getInitials(user?.fullName || user?.username));
    const alt = escapeHtml(`${user?.fullName || user?.username || 'User'}'s avatar`);
    if (src) {
      return `<span class="${cls}" data-initials="${initials}"><img src="${escapeHtml(src)}" alt="${alt}" loading="lazy"></span>`;
    }
    return `<span class="${cls}">${initials}</span>`;
  }

  // Graceful fallback if a remote avatar fails to load
  document.addEventListener(
    'error',
    (e) => {
      const img = e.target;
      if (img && img.tagName === 'IMG' && img.parentElement?.classList.contains('avatar')) {
        const initials = img.parentElement.dataset.initials || 'U';
        img.parentElement.textContent = initials;
      }
    },
    true
  );

  function formatRelativeTime(isoString) {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
    if (diffSec < 45) return 'just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return `${diffDay}d ago`;
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
    });
  }

  function formatFullDate(isoString) {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  }

  function formatJoinDate(isoString) {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }

  function profileHref(username) {
    return `/profile.html?u=${encodeURIComponent(username || '')}`;
  }

  /* -------------------- SVG Icons -------------------- */

  const icons = {
    heart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
    heartFilled: `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
    comment: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
    edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" width="16" height="16"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`,
    logout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" width="18" height="18"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
    calendar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" width="15" height="15"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
  };

  /* -------------------- Accessible Toast Notifications -------------------- */

  let toastRegion = null;
  let ariaLive = null;

  function ensureToastRegion() {
    if (!toastRegion) {
      toastRegion = document.createElement('div');
      toastRegion.className = 'toast-region';
      toastRegion.setAttribute('role', 'region');
      toastRegion.setAttribute('aria-label', 'Notifications');
      document.body.appendChild(toastRegion);
    }
    if (!ariaLive) {
      ariaLive = document.createElement('div');
      ariaLive.className = 'sr-only';
      ariaLive.setAttribute('aria-live', 'polite');
      document.body.appendChild(ariaLive);
    }
  }

  function hasOpenModal() {
    return Boolean(document.querySelector('dialog[open]'));
  }

  function flushPendingToasts() {
    if (hasOpenModal() || !state.pendingToasts.length) return;
    const queue = state.pendingToasts.splice(0);
    queue.forEach((item) => showToast(item.message, item.type, item.duration));
  }

  function showToast(message, type = 'info', duration = 3800) {
    ensureToastRegion();
    if (hasOpenModal()) {
      state.pendingToasts.push({ message, type, duration });
      return;
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <span>${escapeHtml(message)}</span>
      <button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button>
    `;

    let timerId = null;
    let remaining = duration;
    let startedAt = Date.now();

    const removeToast = () => {
      if (timerId) clearTimeout(timerId);
      toast.classList.remove('visible');
      setTimeout(() => toast.remove(), 220);
    };

    const startTimer = () => {
      if (duration <= 0) return;
      startedAt = Date.now();
      timerId = setTimeout(removeToast, remaining);
    };

    const pauseTimer = () => {
      if (timerId) {
        clearTimeout(timerId);
        timerId = null;
        remaining = Math.max(800, remaining - (Date.now() - startedAt));
      }
    };

    toast.querySelector('.toast-close').addEventListener('click', removeToast);
    toast.addEventListener('mouseenter', pauseTimer);
    toast.addEventListener('mouseleave', startTimer);
    toast.addEventListener('focusin', pauseTimer);
    toast.addEventListener('focusout', startTimer);

    toastRegion.appendChild(toast);
    ariaLive.textContent = '';
    setTimeout(() => {
      ariaLive.textContent = message;
    }, 20);

    requestAnimationFrame(() => toast.classList.add('visible'));
    startTimer();
  }

  /* -------------------- Native <dialog> Light-Dismiss Fallback -------------------- */

  function enableLightDismiss(dialog) {
    if (!dialog) return;
    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
      setTimeout(flushPendingToasts, 80);
    });
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e)) dialog.close();
      });
    }
  }

  /* -------------------- Shared Modals Injection -------------------- */

  function ensureSharedDialogs() {
    if (document.getElementById('auth-dialog')) return;

    const container = document.createElement('div');
    container.innerHTML = `
      <!-- Auth Modal -->
      <dialog id="auth-dialog" closedby="any" aria-labelledby="auth-dialog-title">
        <div class="dialog-inner">
          <div class="dialog-header">
            <h1 id="auth-dialog-title" class="dialog-title">Welcome to Tarik <span style="font-size:0.95rem; font-weight:600; color:var(--gold);">ታሪክ</span></h1>
            <button type="button" class="icon-btn" data-close-dialog="auth-dialog" aria-label="Close dialog">&times;</button>
          </div>
          <p style="margin:-10px 0 14px; font-size:0.88rem; color:var(--text-muted);">Share Ethiopia's History &amp; Stories</p>
          <div class="tabs auth-tabs" role="tablist" aria-label="Authentication mode">
            <button type="button" class="tab-btn" role="tab" id="tab-login" aria-selected="true" data-auth-mode="login">Sign In</button>
            <button type="button" class="tab-btn" role="tab" id="tab-register" aria-selected="false" data-auth-mode="register">Create Account</button>
          </div>

          <form id="login-form" novalidate>
            <div class="field">
              <label for="login-identifier">Email or username</label>
              <input class="input" id="login-identifier" name="identifier" type="text" required autocomplete="username" placeholder="selam@tarik.et or selam.bekele">
              <span class="error-msg">Please enter your email address or username.</span>
            </div>
            <div class="field">
              <label for="login-password">Password</label>
              <input class="input" id="login-password" name="password" type="password" required autocomplete="current-password" placeholder="Enter your password">
              <span class="error-msg">Please enter your password.</span>
            </div>
            <div class="auth-link-row">
              <button type="button" class="text-link-btn" id="open-forgot-btn">Forgot password?</button>
            </div>
            <div id="login-error" class="inline-error hidden" role="alert"></div>
            <button type="submit" class="btn btn-primary" style="width:100%; margin-top:12px;">Sign In</button>

            <div class="demo-accounts-box">
              <p>Try a seeded demo account (password: <strong>Password123!</strong>):</p>
              <div class="demo-chips">
                <button type="button" class="btn btn-secondary btn-sm" data-demo-login="selam.bekele">Selam Bekele</button>
                <button type="button" class="btn btn-secondary btn-sm" data-demo-login="dawit.tadesse">Dawit Tadesse</button>
                <button type="button" class="btn btn-secondary btn-sm" data-demo-login="meron.alemu">Meron Alemu</button>
              </div>
            </div>
          </form>

          <form id="register-form" class="hidden" novalidate>
            <div class="field">
              <label for="reg-fullname">Full name</label>
              <input class="input" id="reg-fullname" name="fullName" type="text" required minlength="2" maxlength="60" autocomplete="name" placeholder="Alex Morgan">
              <span class="error-msg">Enter a full name (2–60 characters).</span>
            </div>
            <div class="field">
              <label for="reg-username">Username</label>
              <span class="hint">3–30 chars: letters, numbers, dots, or underscores.</span>
              <input class="input" id="reg-username" name="username" type="text" required pattern="[a-zA-Z0-9._]{3,30}" autocomplete="username" placeholder="alex.morgan">
              <span class="error-msg">Use 3–30 letters, numbers, dots, or underscores.</span>
            </div>
            <div class="field">
              <label for="reg-email">Email address</label>
              <input class="input" id="reg-email" name="email" type="email" required autocomplete="email" placeholder="alex@example.com">
              <span class="error-msg">Enter a valid email address.</span>
            </div>
            <div class="field">
              <label for="reg-password">Password</label>
              <span class="hint">At least 6 characters.</span>
              <input class="input" id="reg-password" name="password" type="password" required minlength="6" autocomplete="new-password" placeholder="Create a password">
              <span class="error-msg">Password must be at least 6 characters long.</span>
            </div>
            <div id="register-error" class="inline-error hidden" role="alert"></div>
            <button type="submit" class="btn btn-primary" style="width:100%; margin-top:12px;">Create Account</button>
          </form>

          <form id="forgot-form" class="hidden" novalidate>
            <p style="margin:0 0 12px; font-size:0.9rem; color:var(--text-secondary);">
              Enter your account email address and we will send you a link to reset your password.
            </p>
            <div class="field">
              <label for="forgot-email">Email address</label>
              <input class="input" id="forgot-email" name="email" type="email" required autocomplete="email" placeholder="you@example.com">
              <span class="error-msg">Enter a valid email address.</span>
            </div>
            <div id="forgot-error" class="inline-error hidden" role="alert"></div>
            <div id="forgot-success" class="inline-success hidden" role="status"></div>
            <button type="submit" class="btn btn-primary" style="width:100%; margin-top:12px;">Send Reset Link</button>
            <div class="auth-link-row" style="justify-content:center; margin-top:12px; margin-bottom:0;">
              <button type="button" class="text-link-btn" data-auth-mode="login">&larr; Back to Sign In</button>
            </div>
          </form>

          <form id="reset-form" class="hidden" novalidate>
            <p style="margin:0 0 12px; font-size:0.9rem; color:var(--text-secondary);">
              Choose a new password for your Tarik account.
            </p>
            <div class="field">
              <label for="reset-password">New password</label>
              <span class="hint">At least 6 characters.</span>
              <input class="input" id="reset-password" name="password" type="password" required minlength="6" autocomplete="new-password" placeholder="Create a new password">
              <span class="error-msg">Password must be at least 6 characters long.</span>
            </div>
            <div class="field">
              <label for="reset-password-confirm">Confirm new password</label>
              <input class="input" id="reset-password-confirm" name="confirmPassword" type="password" required minlength="6" autocomplete="new-password" placeholder="Re-enter your new password">
              <span class="error-msg">Please confirm your new password.</span>
            </div>
            <div id="reset-error" class="inline-error hidden" role="alert"></div>
            <button type="submit" class="btn btn-primary" style="width:100%; margin-top:12px;">Update Password</button>
            <div class="auth-link-row" style="justify-content:center; margin-top:12px; margin-bottom:0;">
              <button type="button" class="text-link-btn" data-auth-mode="login">&larr; Back to Sign In</button>
            </div>
          </form>
        </div>
      </dialog>

      <!-- Edit Post Modal -->
      <dialog id="edit-post-dialog" closedby="any" aria-labelledby="edit-post-title">
        <div class="dialog-inner">
          <div class="dialog-header">
            <h1 id="edit-post-title" class="dialog-title">Edit Post</h1>
            <button type="button" class="icon-btn" data-close-dialog="edit-post-dialog" aria-label="Close dialog">&times;</button>
          </div>
          <form id="edit-post-form" novalidate>
            <div class="field">
              <label for="edit-post-content">Post text</label>
              <textarea class="textarea" id="edit-post-content" maxlength="1500" rows="4" placeholder="Update your post..."></textarea>
            </div>
            <div class="field">
              <label for="edit-post-image-file">Replace image (optional)</label>
              <input class="input" id="edit-post-image-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif">
            </div>
            <div id="edit-post-preview" class="composer-preview hidden">
              <img id="edit-post-preview-img" src="" alt="Post image preview">
              <button type="button" class="preview-remove-btn" id="edit-post-remove-img" aria-label="Remove image">&times;</button>
            </div>
            <div id="edit-post-error" class="inline-error hidden" role="alert"></div>
            <div class="dialog-actions">
              <button type="button" class="btn btn-secondary" data-close-dialog="edit-post-dialog">Cancel</button>
              <button type="submit" class="btn btn-primary" id="edit-post-submit">Save Changes</button>
            </div>
          </form>
        </div>
      </dialog>

      <!-- Confirm Dialog -->
      <dialog id="confirm-dialog" closedby="any" aria-labelledby="confirm-dialog-title">
        <div class="dialog-inner">
          <div class="dialog-header">
            <h1 id="confirm-dialog-title" class="dialog-title">Confirm Action</h1>
            <button type="button" class="icon-btn" data-close-dialog="confirm-dialog" aria-label="Close dialog">&times;</button>
          </div>
          <p id="confirm-dialog-message" style="margin:0; color:var(--text-secondary);"></p>
          <div class="dialog-actions">
            <button type="button" class="btn btn-secondary" id="confirm-cancel-btn" autofocus>Cancel</button>
            <button type="button" class="btn btn-danger" id="confirm-ok-btn">Delete</button>
          </div>
        </div>
      </dialog>

      <!-- Connections Dialog (Followers / Following) -->
      <dialog id="connections-dialog" closedby="any" aria-labelledby="connections-dialog-title">
        <div class="dialog-inner">
          <div class="dialog-header">
            <h1 id="connections-dialog-title" class="dialog-title">Connections</h1>
            <button type="button" class="icon-btn" data-close-dialog="connections-dialog" aria-label="Close dialog">&times;</button>
          </div>
          <div id="connections-list" class="user-row-list"></div>
        </div>
      </dialog>

      <!-- Image Lightbox -->
      <dialog id="lightbox-dialog" class="lightbox-dialog" closedby="any" aria-label="Image preview">
        <img id="lightbox-img" src="" alt="Full-size post image">
      </dialog>
    `;
    document.body.appendChild(container);

    ['auth-dialog', 'edit-post-dialog', 'confirm-dialog', 'connections-dialog', 'lightbox-dialog'].forEach((id) => {
      enableLightDismiss(document.getElementById(id));
    });

    document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.dataset.closeDialog)?.close();
      });
    });

    // Click image in lightbox to dismiss
    document.getElementById('lightbox-dialog').addEventListener('click', (e) => {
      if (e.target.id === 'lightbox-dialog' || e.target.id === 'lightbox-img') {
        document.getElementById('lightbox-dialog').close();
      }
    });

    // Auth modal tabs
    document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
      btn.addEventListener('click', () => switchAuthMode(btn.dataset.authMode));
    });

    document.getElementById('open-forgot-btn').addEventListener('click', () => {
      switchAuthMode('forgot');
      setTimeout(() => document.getElementById('forgot-email')?.focus(), 20);
    });

    // Demo login buttons
    document.querySelectorAll('[data-demo-login]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const username = btn.dataset.demoLogin;
        document.getElementById('login-identifier').value = username;
        document.getElementById('login-password').value = 'Password123!';
        await submitLogin(username, 'Password123!');
      });
    });

    // Login form submit
    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const errBox = document.getElementById('login-error');
      errBox.classList.add('hidden');
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      const identifier = document.getElementById('login-identifier').value.trim();
      const password = document.getElementById('login-password').value;
      await submitLogin(identifier, password);
    });

    // Register form submit
    document.getElementById('register-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const errBox = document.getElementById('register-error');
      errBox.classList.add('hidden');
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.textContent = 'Creating account...';
      try {
        const data = await TarikAPI.register({
          fullName: document.getElementById('reg-fullname').value.trim(),
          username: document.getElementById('reg-username').value.trim(),
          email: document.getElementById('reg-email').value.trim(),
          password: document.getElementById('reg-password').value,
        });
        TarikAPI.setToken(data.token);
        state.currentUser = data.user;
        state.bannerDismissed = false;
        state.statusBannerOverride = null;
        updateShellAuthUI();
        document.getElementById('auth-dialog').close();
        form.reset();
        showToast(data.message || `Welcome to Tarik, ${data.user.fullName}!`, 'success', 4800);
        if (typeof state.onAuthChange === 'function') state.onAuthChange(data.user);
      } catch (err) {
        errBox.textContent = err.message || 'Registration failed.';
        errBox.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Create Account';
      }
    });

    // Forgot password form submit
    document.getElementById('forgot-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const errBox = document.getElementById('forgot-error');
      const okBox = document.getElementById('forgot-success');
      errBox.classList.add('hidden');
      okBox.classList.add('hidden');
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.textContent = 'Sending...';
      try {
        const data = await TarikAPI.forgotPassword(document.getElementById('forgot-email').value.trim());
        okBox.textContent = data.message || 'If an account with that email exists, a reset link has been sent.';
        okBox.classList.remove('hidden');
        form.reset();
      } catch (err) {
        errBox.textContent = err.message || 'Could not process password reset request.';
        errBox.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Send Reset Link';
      }
    });

    // Reset password form submit
    document.getElementById('reset-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const errBox = document.getElementById('reset-error');
      errBox.classList.add('hidden');
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      const password = document.getElementById('reset-password').value;
      const confirmPassword = document.getElementById('reset-password-confirm').value;
      if (password !== confirmPassword) {
        errBox.textContent = 'Passwords do not match.';
        errBox.classList.remove('hidden');
        return;
      }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.textContent = 'Updating...';
      try {
        const data = await TarikAPI.resetPassword({ token: state.resetToken, password });
        state.resetToken = '';
        form.reset();
        switchAuthMode('login');
        setStatusBanner({
          type: 'success',
          title: 'Password updated',
          message: data.message || 'Your password has been reset. You can now sign in.',
        });
        showToast('Password updated! You can now sign in.', 'success');
      } catch (err) {
        errBox.textContent = err.message || 'Could not reset password.';
        errBox.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Update Password';
      }
    });

    // Edit post form
    const editFileInput = document.getElementById('edit-post-image-file');
    editFileInput.addEventListener('change', () => {
      const file = editFileInput.files?.[0];
      if (!file) return;
      state.editingRemoveImage = false;
      const preview = document.getElementById('edit-post-preview');
      const img = document.getElementById('edit-post-preview-img');
      img.src = URL.createObjectURL(file);
      preview.classList.remove('hidden');
    });

    document.getElementById('edit-post-remove-img').addEventListener('click', () => {
      state.editingRemoveImage = true;
      editFileInput.value = '';
      document.getElementById('edit-post-preview').classList.add('hidden');
      document.getElementById('edit-post-preview-img').src = '';
    });

    document.getElementById('edit-post-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!state.editingPostId) return;
      const errBox = document.getElementById('edit-post-error');
      errBox.classList.add('hidden');
      const content = document.getElementById('edit-post-content').value.trim();
      const file = editFileInput.files?.[0];
      const submitBtn = document.getElementById('edit-post-submit');

      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
      try {
        const fd = new FormData();
        fd.append('content', content);
        if (file) {
          fd.append('image', file);
        } else if (state.editingRemoveImage) {
          fd.append('removeImage', 'true');
        }
        const data = await TarikAPI.updatePost(state.editingPostId, fd);
        document.getElementById('edit-post-dialog').close();
        showToast('Post updated.', 'success');
        if (typeof state.onPostChange === 'function') {
          state.onPostChange('update', data.post);
        }
      } catch (err) {
        errBox.textContent = err.message || 'Could not update post.';
        errBox.classList.remove('hidden');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Save Changes';
      }
    });

    // Confirm modal actions
    document.getElementById('confirm-cancel-btn').addEventListener('click', () => {
      state.confirmCallback = null;
      document.getElementById('confirm-dialog').close();
    });

    document.getElementById('confirm-ok-btn').addEventListener('click', async () => {
      const cb = state.confirmCallback;
      state.confirmCallback = null;
      document.getElementById('confirm-dialog').close();
      if (typeof cb === 'function') await cb();
    });
  }

  function switchAuthMode(mode) {
    const validModes = new Set(['login', 'register', 'forgot', 'reset']);
    const targetMode = validModes.has(mode) ? mode : 'login';
    const isLogin = targetMode === 'login';
    const isRegister = targetMode === 'register';
    const authTabs = document.querySelector('#auth-dialog .auth-tabs');
    if (authTabs) {
      authTabs.classList.toggle('hidden', !isLogin && !isRegister);
    }
    document.getElementById('tab-login').setAttribute('aria-selected', String(isLogin));
    document.getElementById('tab-register').setAttribute('aria-selected', String(isRegister));
    document.getElementById('login-form').classList.toggle('hidden', targetMode !== 'login');
    document.getElementById('register-form').classList.toggle('hidden', targetMode !== 'register');
    document.getElementById('forgot-form').classList.toggle('hidden', targetMode !== 'forgot');
    document.getElementById('reset-form').classList.toggle('hidden', targetMode !== 'reset');
    ['login-error', 'register-error', 'forgot-error', 'forgot-success', 'reset-error'].forEach((id) => {
      document.getElementById(id)?.classList.add('hidden');
    });
  }

  function openAuthDialog(mode = 'login') {
    ensureSharedDialogs();
    switchAuthMode(mode);
    const dialog = document.getElementById('auth-dialog');
    if (!dialog.open) dialog.showModal();
    setTimeout(() => {
      const focusMap = {
        login: 'login-identifier',
        register: 'reg-fullname',
        forgot: 'forgot-email',
        reset: 'reset-password',
      };
      document.getElementById(focusMap[mode] || 'login-identifier')?.focus();
    }, 30);
  }

  async function submitLogin(identifier, password) {
    const form = document.getElementById('login-form');
    const errBox = document.getElementById('login-error');
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Signing in...';
    errBox.classList.add('hidden');
    try {
      const data = await TarikAPI.login({ identifier, password });
      TarikAPI.setToken(data.token);
      state.currentUser = data.user;
      state.statusBannerOverride = null;
      state.bannerDismissed = false;
      updateShellAuthUI();
      document.getElementById('auth-dialog').close();
      form.reset();
      showToast(`Signed in as ${data.user.fullName}.`, 'success');
      if (typeof state.onAuthChange === 'function') state.onAuthChange(data.user);
    } catch (err) {
      errBox.textContent = err.message || 'Sign in failed.';
      errBox.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Sign In';
    }
  }

  function signOut() {
    TarikAPI.setToken('');
    state.currentUser = null;
    state.statusBannerOverride = null;
    state.bannerDismissed = false;
    updateShellAuthUI();
    showToast('Signed out.', 'info');
    if (typeof state.onAuthChange === 'function') state.onAuthChange(null);
  }

  function openEditPostDialog(post) {
    ensureSharedDialogs();
    state.editingPostId = post.id;
    state.editingRemoveImage = false;
    document.getElementById('edit-post-content').value = post.content || '';
    document.getElementById('edit-post-image-file').value = '';
    document.getElementById('edit-post-error').classList.add('hidden');
    const preview = document.getElementById('edit-post-preview');
    const img = document.getElementById('edit-post-preview-img');
    const safeImg = safeUrl(post.imageUrl);
    if (safeImg) {
      img.src = safeImg;
      preview.classList.remove('hidden');
    } else {
      img.src = '';
      preview.classList.add('hidden');
    }
    document.getElementById('edit-post-dialog').showModal();
  }

  function openConfirmDialog({ title, message, confirmLabel = 'Delete', onConfirm }) {
    ensureSharedDialogs();
    document.getElementById('confirm-dialog-title').textContent = title;
    document.getElementById('confirm-dialog-message').textContent = message;
    document.getElementById('confirm-ok-btn').textContent = confirmLabel;
    state.confirmCallback = onConfirm;
    document.getElementById('confirm-dialog').showModal();
    document.getElementById('confirm-cancel-btn').focus();
  }

  async function openConnectionsDialog(identifier, kind) {
    ensureSharedDialogs();
    const titleEl = document.getElementById('connections-dialog-title');
    const listEl = document.getElementById('connections-list');
    titleEl.textContent = kind === 'followers' ? 'Followers' : 'Following';
    listEl.innerHTML = `<p class="comments-empty">Loading...</p>`;
    document.getElementById('connections-dialog').showModal();
    try {
      const data =
        kind === 'followers'
          ? await TarikAPI.getFollowers(identifier)
          : await TarikAPI.getFollowing(identifier);
      if (!data.users.length) {
        listEl.innerHTML = `<p class="comments-empty">No ${kind === 'followers' ? 'followers' : 'followed accounts'} yet.</p>`;
        return;
      }
      listEl.innerHTML = data.users.map((u) => renderUserRow(u)).join('');
      bindFollowButtons(listEl);
    } catch (err) {
      listEl.innerHTML = `<p class="inline-error">${escapeHtml(err.message)}</p>`;
    }
  }

  function openLightbox(src) {
    ensureSharedDialogs();
    const valid = safeUrl(src);
    if (!valid) return;
    document.getElementById('lightbox-img').src = valid;
    document.getElementById('lightbox-dialog').showModal();
  }

  function ensureStatusBannerEl() {
    let banner = document.getElementById('status-banner');
    if (!banner) {
      const mainCol = document.querySelector('.main-col');
      const header = mainCol?.querySelector('.sticky-header');
      if (!mainCol || !header) return null;
      banner = document.createElement('section');
      banner.id = 'status-banner';
      banner.className = 'status-banner hidden';
      banner.setAttribute('aria-live', 'polite');
      header.insertAdjacentElement('afterend', banner);
    }
    return banner;
  }

  function setStatusBanner(bannerConfig) {
    state.statusBannerOverride = bannerConfig;
    renderStatusBanner();
  }

  function renderStatusBanner() {
    const banner = ensureStatusBannerEl();
    if (!banner) return;

    let config = state.statusBannerOverride;
    if (!config && state.currentUser && state.currentUser.emailVerified === false && !state.bannerDismissed) {
      config = {
        type: 'warning',
        title: 'Verify your email address',
        message: `Please verify ${state.currentUser.email} via the link sent to your email (or logged in the server console in dev mode).`,
        actionLabel: 'Resend link',
        onAction: async (btn) => {
          btn.disabled = true;
          btn.textContent = 'Sending...';
          try {
            const res = await TarikAPI.resendVerification();
            showToast(res.message || 'Verification link sent.', 'success', 4500);
          } catch (err) {
            showToast(err.message || 'Could not resend verification link.', 'error');
          } finally {
            btn.disabled = false;
            btn.textContent = 'Resend link';
          }
        },
        onDismiss: () => {
          state.bannerDismissed = true;
          renderStatusBanner();
        },
      };
    }

    if (!config) {
      banner.className = 'status-banner hidden';
      banner.innerHTML = '';
      return;
    }

    banner.className = `status-banner ${config.type || 'info'}`;
    banner.innerHTML = `
      <div class="status-banner-content">
        <p class="status-banner-title">${escapeHtml(config.title || '')}</p>
        <p class="status-banner-desc">${escapeHtml(config.message || '')}</p>
      </div>
      <div class="status-banner-actions">
        ${config.actionLabel ? `<button type="button" class="btn btn-secondary btn-sm" id="status-banner-action">${escapeHtml(config.actionLabel)}</button>` : ''}
        <button type="button" class="icon-btn" id="status-banner-dismiss" aria-label="Dismiss message">&times;</button>
      </div>
    `;

    if (config.actionLabel && typeof config.onAction === 'function') {
      const actionBtn = document.getElementById('status-banner-action');
      actionBtn?.addEventListener('click', () => config.onAction(actionBtn));
    }
    document.getElementById('status-banner-dismiss')?.addEventListener('click', () => {
      if (typeof config.onDismiss === 'function') {
        config.onDismiss();
      } else {
        setStatusBanner(null);
      }
    });
  }

  async function handleAuthUrlParams() {
    const url = new URL(window.location.href);
    const verifyToken = url.searchParams.get('verifyToken');
    const resetToken = url.searchParams.get('resetToken');

    if (!verifyToken && !resetToken) return;

    url.searchParams.delete('verifyToken');
    url.searchParams.delete('resetToken');
    window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);

    if (verifyToken) {
      try {
        const data = await TarikAPI.verifyEmail(verifyToken);
        if (state.currentUser && data.user && state.currentUser.id === data.user.id) {
          state.currentUser.emailVerified = true;
        }
        setStatusBanner({
          type: 'success',
          title: 'Email verified',
          message: data.message || 'Your email address has been verified.',
        });
        showToast('Email verified successfully!', 'success');
      } catch (err) {
        setStatusBanner({
          type: 'error',
          title: 'Verification failed',
          message: err.message || 'This verification link is invalid or has expired.',
        });
        showToast(err.message || 'Email verification failed.', 'error');
      }
    }

    if (resetToken) {
      state.resetToken = resetToken;
      openAuthDialog('reset');
    }
  }

  /* -------------------- Auth Initialization & Shell UI -------------------- */

  async function initAuth() {
    ensureSharedDialogs();
    const token = TarikAPI.getToken();
    if (!token) {
      state.currentUser = null;
      state.authReady = true;
      updateShellAuthUI();
      await handleAuthUrlParams();
      return null;
    }
    try {
      const data = await TarikAPI.me();
      state.currentUser = data.user;
    } catch {
      TarikAPI.setToken('');
      state.currentUser = null;
    }
    state.authReady = true;
    updateShellAuthUI();
    await handleAuthUrlParams();
    return state.currentUser;
  }

  function updateShellAuthUI() {
    const user = state.currentUser;
    const footer = document.getElementById('sidebar-account');
    const profileLinks = document.querySelectorAll('[data-nav-profile]');

    profileLinks.forEach((el) => {
      if (user) {
        el.href = profileHref(user.username);
        el.onclick = null;
      } else {
        el.href = '#';
        el.onclick = (e) => {
          e.preventDefault();
          openAuthDialog('login');
        };
      }
    });

    if (footer) {
      if (user) {
        footer.innerHTML = `
          <div class="account-card">
            <a href="${profileHref(user.username)}" aria-label="View your profile">
              ${renderAvatar(user, 'avatar-sm')}
            </a>
            <div class="account-card-meta">
              <div class="account-card-name">${escapeHtml(user.fullName)}</div>
              <div class="account-card-handle">@${escapeHtml(user.username)}</div>
            </div>
            <button type="button" class="icon-btn" id="sidebar-logout-btn" title="Sign out" aria-label="Sign out">
              ${icons.logout}
            </button>
          </div>
        `;
        document.getElementById('sidebar-logout-btn')?.addEventListener('click', signOut);
      } else {
        footer.innerHTML = `
          <button type="button" class="btn btn-secondary" id="sidebar-signin-btn" style="width:100%;">
            <span class="sidebar-cta-label">Sign In / Join</span>
            <span class="sr-only">Sign in</span>
          </button>
        `;
        document.getElementById('sidebar-signin-btn')?.addEventListener('click', () => openAuthDialog('login'));
      }
    }

    const demoBox = document.getElementById('rail-demo-card');
    if (demoBox) {
      demoBox.classList.toggle('hidden', Boolean(user));
    }

    renderStatusBanner();
  }

  /* -------------------- Reusable Component Renderers -------------------- */

  function renderUserRow(user) {
    const isSelf = state.currentUser && state.currentUser.id === user.id;
    const followBtn = isSelf
      ? ''
      : `<button type="button" class="btn btn-sm ${user.isFollowing ? 'btn-secondary follow-btn is-following' : 'btn-primary follow-btn'}" data-follow-user="${user.id}" data-following="${user.isFollowing ? 'true' : 'false'}">
          ${user.isFollowing ? 'Following' : 'Follow'}
        </button>`;
    return `
      <div class="user-row">
        <a href="${profileHref(user.username)}" class="user-row-link">
          ${renderAvatar(user, 'avatar-sm')}
          <div class="user-row-info">
            <div class="user-row-name">${escapeHtml(user.fullName)}</div>
            <div class="user-row-handle">@${escapeHtml(user.username)}</div>
          </div>
        </a>
        ${followBtn}
      </div>
    `;
  }

  function renderSkeletonPosts(count = 3) {
    return Array.from({ length: count })
      .map(
        () => `
      <div class="card skeleton-card" aria-hidden="true">
        <div class="skeleton-row">
          <div class="skeleton skeleton-circle"></div>
          <div style="flex:1; display:flex; flex-direction:column; gap:6px;">
            <div class="skeleton skeleton-line" style="width:36%;"></div>
            <div class="skeleton skeleton-line" style="width:24%;"></div>
          </div>
        </div>
        <div class="skeleton skeleton-line" style="width:94%;"></div>
        <div class="skeleton skeleton-line" style="width:72%;"></div>
        <div class="skeleton skeleton-media"></div>
      </div>`
      )
      .join('');
  }

  function renderCommentItem(comment) {
    const isOwner = state.currentUser && state.currentUser.id === comment.userId;
    return `
      <div class="comment-item" data-comment-id="${comment.id}">
        <a href="${profileHref(comment.author.username)}" aria-label="${escapeHtml(comment.author.fullName)}">
          ${renderAvatar(comment.author, 'avatar-sm')}
        </a>
        <div class="comment-bubble">
          <div class="comment-head">
            <div>
              <a href="${profileHref(comment.author.username)}" class="comment-author">${escapeHtml(comment.author.fullName)}</a>
              <span class="comment-time" title="${escapeHtml(formatFullDate(comment.createdAt))}"> &middot; ${escapeHtml(formatRelativeTime(comment.createdAt))}</span>
            </div>
            ${
              isOwner
                ? `<button type="button" class="icon-btn danger" style="width:26px;height:26px;" data-delete-comment="${comment.id}" data-post-id="${comment.postId}" aria-label="Delete comment" title="Delete comment">${icons.trash}</button>`
                : ''
            }
          </div>
          <p class="comment-text">${escapeHtml(comment.content)}</p>
        </div>
      </div>
    `;
  }

  function renderPostCard(post) {
    const isOwner = state.currentUser && state.currentUser.id === post.userId;
    const isEdited = post.updatedAt && post.createdAt && post.updatedAt !== post.createdAt;
    const imgSrc = safeUrl(post.imageUrl);

    const headerActions = isOwner
      ? `
        <button type="button" class="icon-btn" data-edit-post="${post.id}" aria-label="Edit post" title="Edit post">${icons.edit}</button>
        <button type="button" class="icon-btn danger" data-delete-post="${post.id}" aria-label="Delete post" title="Delete post">${icons.trash}</button>
      `
      : `
        <button type="button" class="btn btn-sm ${post.author.isFollowing ? 'btn-secondary follow-btn is-following' : 'btn-soft follow-btn'}" data-follow-user="${post.userId}" data-following="${post.author.isFollowing ? 'true' : 'false'}">
          ${post.author.isFollowing ? 'Following' : 'Follow'}
        </button>
      `;

    return `
      <article class="card post-card" data-post-id="${post.id}" id="post-${post.id}">
        <div class="post-header">
          <a href="${profileHref(post.author.username)}" class="post-author-link">
            ${renderAvatar(post.author)}
            <div class="post-author-meta">
              <div class="post-author-name">${escapeHtml(post.author.fullName)}</div>
              <div class="post-submeta">
                <span>@${escapeHtml(post.author.username)}</span>
                <span>&middot;</span>
                <time datetime="${escapeHtml(post.createdAt)}" title="${escapeHtml(formatFullDate(post.createdAt))}">${escapeHtml(formatRelativeTime(post.createdAt))}</time>
                ${isEdited ? '<span title="Edited">(edited)</span>' : ''}
              </div>
            </div>
          </a>
          <div class="post-header-actions">
            ${headerActions}
          </div>
        </div>

        ${post.content ? `<p class="post-content">${escapeHtml(post.content)}</p>` : ''}

        ${
          imgSrc
            ? `<div class="post-media">
                <img src="${escapeHtml(imgSrc)}" alt="Post image by ${escapeHtml(post.author.fullName)}" loading="lazy" data-lightbox="${escapeHtml(imgSrc)}">
              </div>`
            : ''
        }

        <div class="post-actions">
          <button type="button" class="action-btn ${post.isLiked ? 'liked' : ''}" data-like-post="${post.id}" data-liked="${post.isLiked ? 'true' : 'false'}" aria-pressed="${post.isLiked ? 'true' : 'false'}" aria-label="${post.isLiked ? 'Unlike post' : 'Like post'}">
            ${post.isLiked ? icons.heartFilled : icons.heart}
            <span class="like-count">${post.likesCount}</span>
          </button>
          <button type="button" class="action-btn" data-toggle-comments="${post.id}" aria-expanded="false" aria-controls="comments-drawer-${post.id}">
            ${icons.comment}
            <span class="comment-count">${post.commentsCount}</span>
          </button>
        </div>

        <div class="comments-drawer hidden" id="comments-drawer-${post.id}" data-loaded="false">
          <div class="comments-list" id="comments-list-${post.id}"></div>
          <form class="comment-form" data-comment-form="${post.id}">
            <label for="comment-input-${post.id}" class="sr-only">Write a comment</label>
            <input type="text" class="input" id="comment-input-${post.id}" maxlength="500" placeholder="${state.currentUser ? 'Write a comment...' : 'Sign in to comment...'}" required>
            <button type="submit" class="btn btn-primary btn-sm">Reply</button>
          </form>
        </div>
      </article>
    `;
  }

  /* -------------------- Interactive Binding Helpers -------------------- */

  function syncFollowButtons(userId, isFollowing) {
    document.querySelectorAll(`[data-follow-user="${userId}"]`).forEach((btn) => {
      btn.dataset.following = isFollowing ? 'true' : 'false';
      btn.textContent = isFollowing ? 'Following' : 'Follow';
      btn.classList.toggle('is-following', isFollowing);
      btn.classList.toggle('btn-secondary', isFollowing);
      const isPostHeader = Boolean(btn.closest('.post-header-actions'));
      btn.classList.toggle(isPostHeader ? 'btn-soft' : 'btn-primary', !isFollowing);
    });
  }

  function bindFollowButtons(root = document) {
    root.querySelectorAll('[data-follow-user]').forEach((btn) => {
      if (btn.dataset.followBound === 'true') return;
      btn.dataset.followBound = 'true';
      btn.addEventListener('click', async () => {
        if (!state.currentUser) {
          openAuthDialog('login');
          showToast('Sign in to follow users.', 'info');
          return;
        }
        const userId = Number(btn.dataset.followUser);
        const currentlyFollowing = btn.dataset.following === 'true';
        btn.disabled = true;
        try {
          const data = currentlyFollowing
            ? await TarikAPI.unfollowUser(userId)
            : await TarikAPI.followUser(userId);
          syncFollowButtons(userId, data.isFollowing);
          if (typeof state.onFollowChange === 'function') {
            state.onFollowChange(userId, data);
          }
          showToast(data.isFollowing ? 'Now following.' : 'Unfollowed user.', 'info', 2200);
        } catch (err) {
          showToast(err.message || 'Could not update follow status.', 'error');
        } finally {
          btn.disabled = false;
        }
      });
    });
  }

  function bindPostCardEvents(container, postsMap) {
    bindFollowButtons(container);

    // Lightbox
    container.querySelectorAll('[data-lightbox]').forEach((img) => {
      if (img.dataset.bound === 'true') return;
      img.dataset.bound = 'true';
      img.addEventListener('click', () => openLightbox(img.dataset.lightbox));
    });

    // Likes
    container.querySelectorAll('[data-like-post]').forEach((btn) => {
      if (btn.dataset.bound === 'true') return;
      btn.dataset.bound = 'true';
      btn.addEventListener('click', async () => {
        if (!state.currentUser) {
          openAuthDialog('login');
          showToast('Sign in to like posts.', 'info');
          return;
        }
        const postId = Number(btn.dataset.likePost);
        const isLiked = btn.dataset.liked === 'true';
        btn.disabled = true;
        try {
          const data = isLiked
            ? await TarikAPI.unlikePost(postId)
            : await TarikAPI.likePost(postId);
          btn.dataset.liked = String(data.isLiked);
          btn.setAttribute('aria-pressed', String(data.isLiked));
          btn.setAttribute('aria-label', data.isLiked ? 'Unlike post' : 'Like post');
          btn.classList.toggle('liked', data.isLiked);
          btn.innerHTML = `${data.isLiked ? icons.heartFilled : icons.heart}<span class="like-count">${data.likesCount}</span>`;
          if (postsMap && postsMap.has(postId)) {
            const p = postsMap.get(postId);
            p.isLiked = data.isLiked;
            p.likesCount = data.likesCount;
          }
        } catch (err) {
          showToast(err.message || 'Could not update like.', 'error');
        } finally {
          btn.disabled = false;
        }
      });
    });

    // Edit post
    container.querySelectorAll('[data-edit-post]').forEach((btn) => {
      if (btn.dataset.bound === 'true') return;
      btn.dataset.bound = 'true';
      btn.addEventListener('click', () => {
        const postId = Number(btn.dataset.editPost);
        const post = postsMap?.get(postId);
        if (post) openEditPostDialog(post);
      });
    });

    // Delete post
    container.querySelectorAll('[data-delete-post]').forEach((btn) => {
      if (btn.dataset.bound === 'true') return;
      btn.dataset.bound = 'true';
      btn.addEventListener('click', () => {
        const postId = Number(btn.dataset.deletePost);
        openConfirmDialog({
          title: 'Delete post?',
          message: 'This will permanently delete your post, along with its likes and comments.',
          confirmLabel: 'Delete Post',
          onConfirm: async () => {
            try {
              await TarikAPI.deletePost(postId);
              showToast('Post deleted.', 'success');
              if (typeof state.onPostChange === 'function') {
                state.onPostChange('delete', { id: postId });
              }
            } catch (err) {
              showToast(err.message || 'Could not delete post.', 'error');
            }
          },
        });
      });
    });

    // Toggle comments drawer
    container.querySelectorAll('[data-toggle-comments]').forEach((btn) => {
      if (btn.dataset.bound === 'true') return;
      btn.dataset.bound = 'true';
      btn.addEventListener('click', async () => {
        const postId = Number(btn.dataset.toggleComments);
        const drawer = document.getElementById(`comments-drawer-${postId}`);
        const willOpen = drawer.classList.contains('hidden');
        drawer.classList.toggle('hidden', !willOpen);
        btn.setAttribute('aria-expanded', String(willOpen));
        if (willOpen && drawer.dataset.loaded !== 'true') {
          await loadComments(postId);
        }
      });
    });

    // Add comment form
    container.querySelectorAll('[data-comment-form]').forEach((form) => {
      if (form.dataset.bound === 'true') return;
      form.dataset.bound = 'true';
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!state.currentUser) {
          openAuthDialog('login');
          showToast('Sign in to post a comment.', 'info');
          return;
        }
        const postId = Number(form.dataset.commentForm);
        const input = document.getElementById(`comment-input-${postId}`);
        const content = input.value.trim();
        if (!content) return;
        const submitBtn = form.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        try {
          const data = await TarikAPI.addComment(postId, content);
          input.value = '';
          const listEl = document.getElementById(`comments-list-${postId}`);
          const emptyEl = listEl.querySelector('.comments-empty');
          if (emptyEl) emptyEl.remove();
          listEl.insertAdjacentHTML('beforeend', renderCommentItem(data.comment));
          bindCommentDeleteButtons(listEl);
          updateCommentCount(postId, data.commentsCount);
          showToast('Comment added.', 'success', 2200);
        } catch (err) {
          showToast(err.message || 'Could not post comment.', 'error');
        } finally {
          submitBtn.disabled = false;
        }
      });
    });
  }

  function updateCommentCount(postId, count) {
    const card = document.querySelector(`[data-post-id="${postId}"]`);
    const span = card?.querySelector('.comment-count');
    if (span) span.textContent = String(count);
  }

  function bindCommentDeleteButtons(root) {
    root.querySelectorAll('[data-delete-comment]').forEach((btn) => {
      if (btn.dataset.bound === 'true') return;
      btn.dataset.bound = 'true';
      btn.addEventListener('click', async () => {
        const commentId = Number(btn.dataset.deleteComment);
        const postId = Number(btn.dataset.postId);
        btn.disabled = true;
        try {
          const data = await TarikAPI.deleteComment(commentId);
          const item = root.querySelector(`[data-comment-id="${commentId}"]`);
          item?.remove();
          updateCommentCount(postId, data.commentsCount);
          if (!root.querySelector('.comment-item')) {
            root.innerHTML = `<p class="comments-empty">No comments yet. Start the conversation!</p>`;
          }
          showToast('Comment deleted.', 'info', 2200);
        } catch (err) {
          btn.disabled = false;
          showToast(err.message || 'Could not delete comment.', 'error');
        }
      });
    });
  }

  async function loadComments(postId) {
    const drawer = document.getElementById(`comments-drawer-${postId}`);
    const listEl = document.getElementById(`comments-list-${postId}`);
    listEl.innerHTML = `<p class="comments-empty">Loading comments...</p>`;
    try {
      const data = await TarikAPI.getComments(postId);
      drawer.dataset.loaded = 'true';
      if (!data.comments.length) {
        listEl.innerHTML = `<p class="comments-empty">No comments yet. Start the conversation!</p>`;
      } else {
        listEl.innerHTML = data.comments.map(renderCommentItem).join('');
        bindCommentDeleteButtons(listEl);
      }
      updateCommentCount(postId, data.total);
    } catch (err) {
      listEl.innerHTML = `<p class="inline-error">${escapeHtml(err.message)}</p>`;
    }
  }

  /* -------------------- Live Search Setup -------------------- */

  function setupSearch(inputId, resultsId, clearBtnId) {
    const input = document.getElementById(inputId);
    const results = document.getElementById(resultsId);
    const clearBtn = document.getElementById(clearBtnId);
    if (!input || !results) return;

    let timer = null;
    let activeQuery = '';

    const reset = () => {
      activeQuery = '';
      results.innerHTML = '';
      results.classList.add('hidden');
      clearBtn?.classList.add('hidden');
    };

    clearBtn?.addEventListener('click', () => {
      input.value = '';
      reset();
      input.focus();
    });

    input.addEventListener('input', () => {
      const q = input.value.trim();
      clearBtn?.classList.toggle('hidden', !q);
      if (timer) clearTimeout(timer);
      if (!q) {
        reset();
        return;
      }
      activeQuery = q;
      timer = setTimeout(async () => {
        results.classList.remove('hidden');
        results.innerHTML = `<p class="comments-empty">Searching...</p>`;
        try {
          const data = await TarikAPI.search(q);
          if (activeQuery !== q) return;
          if (!data.users.length && !data.posts.length) {
            results.innerHTML = `<p class="comments-empty">No users or posts matched "${escapeHtml(q)}".</p>`;
            return;
          }
          let html = '';
          if (data.users.length) {
            html += `<div class="search-section-label">People</div>`;
            html += `<div class="user-row-list">${data.users.map(renderUserRow).join('')}</div>`;
          }
          if (data.posts.length) {
            html += `<div class="search-section-label" style="margin-top:8px;">Posts</div>`;
            html += data.posts
              .map(
                (p) => `
              <a href="/profile.html?u=${encodeURIComponent(p.author.username)}#post-${p.id}" class="search-post-item">
                <div class="search-post-author">${escapeHtml(p.author.fullName)} <span style="color:var(--text-muted); font-weight:400;">@${escapeHtml(p.author.username)}</span></div>
                <div class="search-post-snippet">${escapeHtml(p.content || '(Image post)')}</div>
              </a>`
              )
              .join('');
          }
          results.innerHTML = html;
          bindFollowButtons(results);
        } catch (err) {
          results.innerHTML = `<p class="inline-error">${escapeHtml(err.message)}</p>`;
        }
      }, 240);
    });
  }

  /* -------------------- Suggested Users Loader -------------------- */

  async function loadSuggestedUsers(containerId = 'suggested-users-list') {
    const el = document.getElementById(containerId);
    if (!el) return;
    try {
      const data = await TarikAPI.getSuggestedUsers(5);
      if (!data.users.length) {
        el.innerHTML = `<p class="comments-empty">No suggestions right now.</p>`;
        return;
      }
      el.innerHTML = data.users.map(renderUserRow).join('');
      bindFollowButtons(el);
    } catch {
      el.innerHTML = `<p class="comments-empty">Could not load suggestions.</p>`;
    }
  }

  window.TarikUI = {
    state,
    icons,
    escapeHtml,
    safeUrl,
    getInitials,
    renderAvatar,
    formatRelativeTime,
    formatFullDate,
    formatJoinDate,
    profileHref,
    showToast,
    openAuthDialog,
    openEditPostDialog,
    openConfirmDialog,
    openConnectionsDialog,
    signOut,
    initAuth,
    updateShellAuthUI,
    renderUserRow,
    renderSkeletonPosts,
    renderPostCard,
    bindFollowButtons,
    bindPostCardEvents,
    syncFollowButtons,
    setupSearch,
    loadSuggestedUsers,
    enableLightDismiss,
  };
})();
