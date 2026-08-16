/* api.js — Wrapper fetch menuju RESTful API backend */

const Api = (() => {
  function buildUrl(endpoint, query = null) {
    if (!query) return `${CONFIG.API_BASE}${endpoint}`;
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') return;
      params.set(key, String(value));
    });
    const queryString = params.toString();
    return queryString ? `${CONFIG.API_BASE}${endpoint}?${queryString}` : `${CONFIG.API_BASE}${endpoint}`;
  }

  async function _fetch(method, endpoint, body = null) {
    const headers = { 'Content-Type': 'application/json' };
    const token   = Auth.getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const opts = { method, headers };
    if (body !== null) opts.body = JSON.stringify(body);

    const res  = await fetch(buildUrl(endpoint), opts);
    return res.json();
  }

  async function _fetchGet(endpoint, query = null) {
    const headers = {};
    const token   = Auth.getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(buildUrl(endpoint, query), { method: 'GET', headers });
    return res.json();
  }

  return {
    // Auth
    login:       (email, password) => _fetch('POST', '/auth/login', { email, password }),
    register:    (nama, email, password) => _fetch('POST', '/auth/register', { nama, email, password }),
    verifyToken: ()                 => _fetchGet('/auth/verify'),

    // Events
    getEvents:     ()       => _fetchGet('/events'),
    getArchivedEvents: ()   => _fetchGet('/events/archive'),
    getEvent:      (id)     => _fetchGet(`/events/${id}`),
    createEvent:   (data)   => _fetch('POST',   '/events', data),
    updateEvent:   (id, d)  => _fetch('PUT',    `/events/${id}`, d),
    restoreEvent:  (id)     => _fetch('PUT',    `/events/${id}/restore`),
    restoreEventsBulk: (eventIds) => _fetch('PUT', '/events/archive/restore-bulk', { eventIds }),
    deleteEvent:   (id)     => _fetch('DELETE', `/events/${id}`),

    // Products
    getProducts:   ()       => _fetchGet('/products'),
    getProduct:    (id)     => _fetchGet(`/products/${id}`),
    createProduct: (data)   => _fetch('POST',   '/products', data),
    updateProduct: (id, d)  => _fetch('PUT',    `/products/${id}`, d),
    deleteProduct: (id)     => _fetch('DELETE', `/products/${id}`),

    // Orders
    getOrders:    (query)  => _fetchGet('/orders', query),
    getOrderAnalytics: (query)  => _fetchGet('/orders/analytics', query),
    getArchivedOrders: (query) => _fetchGet('/orders/archive', query),
    getMyOrders:  ()       => _fetchGet('/orders'),
    createOrder:  (data)   => _fetch('POST', '/orders', data),
    getOrder:     (id)     => _fetchGet(`/orders/${id}`),
    deleteDraftOrder: (id) => _fetch('DELETE', `/orders/${id}`),
    deleteDraftOrders: (orderIds) => _fetch('DELETE', '/orders/drafts', { orderIds }),
    updateStatus: (id, s)  => _fetch('PUT',  `/orders/${id}/status`, { status: s }),
    deleteArchivedOrder: (id) => _fetch('DELETE', `/orders/archive/${id}`),
    deleteArchivedOrdersByEvent: (eventId) => _fetch('DELETE', `/orders/archive/event/${eventId}`),
    deleteArchivedOrdersByEvents: (eventIds) => _fetch('DELETE', '/orders/archive/event', { eventIds }),

    // Scan / check-in dashboard
    getScanHistory: (query) => _fetchGet('/scan-ticket/history', query),
    getArchivedScanHistory: () => _fetchGet('/scan-ticket/history/archive'),
    archiveScanEvent: (eventKey) => _fetch('PUT', '/scan-ticket/history/archive', { eventKey }),
    restoreScanEvent: (eventKey) => _fetch('PUT', '/scan-ticket/history/archive/restore', { eventKey }),
  };
})();
