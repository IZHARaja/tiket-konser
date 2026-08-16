/**
 * api.js (src/services) — Sumber deskriptif untuk service layer.
 * File yang digunakan browser ada di: public/assets/js/api.js
 * Lihat file tersebut untuk implementasi lengkap.
 */

// Ekspor untuk referensi arsitektur — tidak dijalankan langsung
const ApiService = {
  login:         (email, password) => fetch('/api/auth/login',   { method:'POST', body: JSON.stringify({email,password}), headers:{'Content-Type':'application/json'} }).then(r=>r.json()),
  getProducts:   ()                => fetch('/api/products').then(r=>r.json()),
  getProduct:    (id)              => fetch(`/api/products/${id}`).then(r=>r.json()),
  createOrder:   (data)            => fetch('/api/orders',        { method:'POST', body: JSON.stringify(data),            headers:{'Content-Type':'application/json'} }).then(r=>r.json()),
  updateStatus:  (id, status)      => fetch(`/api/orders/${id}/status`, { method:'PUT', body: JSON.stringify({status}),   headers:{'Content-Type':'application/json'} }).then(r=>r.json()),
};
