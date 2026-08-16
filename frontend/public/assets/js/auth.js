/* auth.js — Manajemen sesi login menggunakan localStorage */

const Auth = (() => {
  const TOKEN_KEY = 'fsct_token';
  const USER_KEY  = 'fsct_user';

  return {
    setSession(token, user) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    },

    getToken() { return localStorage.getItem(TOKEN_KEY); },

    getUser() {
      try { return JSON.parse(localStorage.getItem(USER_KEY)); }
      catch { return null; }
    },

    isLoggedIn() { return !!this.getToken(); },

    logout() {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      window.location.href = 'login.html';
    },

    requireAuth() {
      if (!this.isLoggedIn()) window.location.href = 'login.html';
    },

    getRole() {
      const user = this.getUser();
      if (user && user.role) return user.role;
      // Fallback: decode dari token
      try {
        const token = this.getToken();
        if (!token) return null;
        return JSON.parse(atob(token)).role || null;
      } catch { return null; }
    },

    isAdmin() { return this.getRole() === 'admin'; },

    requireAdmin() {
      if (!this.isLoggedIn()) { window.location.href = 'login.html'; return; }
      if (!this.isAdmin())    { window.location.href = 'products.html'; }
    },

    renderUserInfo() {
      const el   = document.getElementById('nav-user-info');
      const user = this.getUser();
      if (el && user) el.textContent = `👤 ${user.nama}`;
    },
  };
})();
