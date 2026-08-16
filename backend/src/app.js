'use strict';

require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');

const authRoutes    = require('./routes/authRoutes');
const eventRoutes   = require('./routes/eventRoutes');
const productRoutes = require('./routes/productRoutes');
const orderRoutes   = require('./routes/orderRoutes');
const scanRoutes    = require('./routes/scanRoutes');

const app  = express();
const PORT = process.env.PORT || 3001;

function buildAllowedOrigins() {
  const explicit = String(process.env.CORS_ORIGINS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  return new Set([
    'http://localhost:3001',
    'http://127.0.0.1:3001',
    'http://localhost:4000',
    'http://127.0.0.1:4000',
    ...explicit,
  ]);
}

const allowedOrigins = buildAllowedOrigins();

function isAllowedLanOrigin(origin) {
  try {
    const url = new URL(origin);
    const isIpv4 = /^(\d{1,3}\.){3}\d{1,3}$/.test(url.hostname);
    const isKnownLocalhost = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
    const isFrontendDevPort = port >= 3000 && port <= 4999;
    return (isIpv4 || isKnownLocalhost) && isFrontendDevPort;
  } catch {
    return false;
  }
}

// ── Middleware ───────────────────────────────────────────────────────────────
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin) || isAllowedLanOrigin(origin)) return callback(null, true);
    return callback(new Error(`Origin tidak diizinkan oleh CORS: ${origin}`));
  },
}));
app.use(express.json());

// Serve frontend static files from the same origin (no CORS issues)
app.use(express.static(path.join(__dirname, '../../frontend/public')));

// ── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth',     authRoutes);
app.use('/api/events',   eventRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders',   orderRoutes);
app.use('/api/scan-ticket', scanRoutes);

app.get('/api/health', (_req, res) => {
  res.json({
    success:   true,
    message:   'Festival Tiket Konser API berjalan normal',
    timestamp: new Date().toISOString(),
  });
});

// ── Fallback: serve login.html for any non-API GET route ─────────────────────
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(__dirname, '../../frontend/public/login.html'));
});

// 404 for unknown API endpoints
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Endpoint tidak ditemukan' });
});

// Global error handler — includes multer errors
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ success: false, message: 'Ukuran file maksimal 5 MB' });
  }
  if (err.message && err.message.includes('Hanya file')) {
    return res.status(400).json({ success: false, message: err.message });
  }
  console.error('[SERVER ERROR]', err.stack);
  res.status(500).json({ success: false, message: 'Terjadi kesalahan internal server' });
});

// ── Boot ─────────────────────────────────────────────────────────────────────
if (require.main === module) {
  app.listen(PORT, () => {
    console.log('\n  ╔══════════════════════════════════════════════╗');
    console.log('  ║  FESTIVAL STAND UP COMEDY TOUR               ║');
    console.log('  ║  Sistem Pemesanan Tiket Konser  v1.0.0        ║');
    console.log('  ╚══════════════════════════════════════════════╝');
    console.log(`\n  API  →  http://localhost:${PORT}/api`);
    console.log(`  Web  →  http://localhost:${PORT}\n`);
  });
}

module.exports = app;
