/* ==========================================================================
   Tarik (ታሪክ) — API Client & Token Storage
   ========================================================================== */

(() => {
  const TOKEN_KEY = 'tarik_auth_token';

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || '';
    } catch {
      return '';
    }
  }

  function setToken(token) {
    try {
      if (token) {
        localStorage.setItem(TOKEN_KEY, token);
      } else {
        localStorage.removeItem(TOKEN_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }

  class ApiError extends Error {
    constructor(message, status, payload) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.payload = payload || {};
    }
  }

  async function request(path, options = {}) {
    const token = getToken();
    const headers = { ...(options.headers || {}) };
    const isFormData = options.body instanceof FormData;

    if (!isFormData && options.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const fetchOptions = {
      method: options.method || 'GET',
      headers,
    };
    if (options.body !== undefined) {
      fetchOptions.body = isFormData ? options.body : JSON.stringify(options.body);
    }

    const response = await fetch(path, fetchOptions);
    let data = {};
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await response.json().catch(() => ({}));
    } else {
      const text = await response.text().catch(() => '');
      data = text ? { error: text } : {};
    }

    if (!response.ok) {
      throw new ApiError(
        data.error || `Request failed (${response.status})`,
        response.status,
        data
      );
    }
    return data;
  }

  window.TarikAPI = {
    getToken,
    setToken,
    ApiError,
    // Auth
    register: (payload) => request('/api/auth/register', { method: 'POST', body: payload }),
    login: (payload) => request('/api/auth/login', { method: 'POST', body: payload }),
    me: () => request('/api/auth/me'),
    verifyEmail: (token) => request(`/api/auth/verify-email?token=${encodeURIComponent(token)}`),
    resendVerification: () => request('/api/auth/resend-verification', { method: 'POST' }),
    forgotPassword: (email) => request('/api/auth/forgot-password', { method: 'POST', body: { email } }),
    resetPassword: (payload) => request('/api/auth/reset-password', { method: 'POST', body: payload }),
    // Posts
    getPosts: (params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
      });
      return request(`/api/posts?${qs.toString()}`);
    },
    getPost: (id) => request(`/api/posts/${encodeURIComponent(id)}`),
    createPost: (body) => request('/api/posts', { method: 'POST', body }),
    updatePost: (id, body) => request(`/api/posts/${encodeURIComponent(id)}`, { method: 'PUT', body }),
    deletePost: (id) => request(`/api/posts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    likePost: (id) => request(`/api/posts/${encodeURIComponent(id)}/like`, { method: 'POST' }),
    unlikePost: (id) => request(`/api/posts/${encodeURIComponent(id)}/like`, { method: 'DELETE' }),
    // Comments
    getComments: (postId) => request(`/api/posts/${encodeURIComponent(postId)}/comments`),
    addComment: (postId, content) =>
      request(`/api/posts/${encodeURIComponent(postId)}/comments`, {
        method: 'POST',
        body: { content },
      }),
    deleteComment: (commentId) =>
      request(`/api/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' }),
    // Users & Follows
    getSuggestedUsers: (limit = 5) => request(`/api/users/suggested?limit=${limit}`),
    getUserProfile: (identifier) => request(`/api/users/${encodeURIComponent(identifier)}`),
    getFollowers: (identifier) => request(`/api/users/${encodeURIComponent(identifier)}/followers`),
    getFollowing: (identifier) => request(`/api/users/${encodeURIComponent(identifier)}/following`),
    updateProfile: (body) => request('/api/users/me', { method: 'PUT', body }),
    followUser: (userId) => request(`/api/users/${encodeURIComponent(userId)}/follow`, { method: 'POST' }),
    unfollowUser: (userId) => request(`/api/users/${encodeURIComponent(userId)}/follow`, { method: 'DELETE' }),
    // Search
    search: (query) => request(`/api/search?q=${encodeURIComponent(query)}`),
  };
})();
