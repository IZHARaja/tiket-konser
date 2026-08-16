'use strict';

const UserModel = require('../models/User');
const { successResponse, errorResponse } = require('../utils/responseHelper');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function makeToken(user) {
  const payload = { id: user.id, nama: user.nama, email: user.email, role: user.role };
  return Buffer.from(JSON.stringify(payload)).toString('base64');
}

const register = (req, res) => {
  const { nama, email, password } = req.body;
  if (!nama || !email || !password)
    return errorResponse(res, 400, 'Nama, email, dan password wajib diisi');
  if (!EMAIL_RE.test(email))
    return errorResponse(res, 400, 'Format email tidak valid');
  if (password.length < 6)
    return errorResponse(res, 400, 'Password minimal 6 karakter');
  if (UserModel.findByEmail(email))
    return errorResponse(res, 409, 'Email sudah terdaftar');

  const user  = UserModel.create({ nama: nama.trim(), email: email.toLowerCase().trim(), password });
  const token = makeToken(user);
  return successResponse(res, 201, 'Registrasi berhasil', { token, user });
};

const login = (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return errorResponse(res, 400, 'Email dan password wajib diisi');
  if (!EMAIL_RE.test(email))
    return errorResponse(res, 400, 'Format email tidak valid');

  const user = UserModel.findByEmail(email);
  if (!user || user.password !== password)
    return errorResponse(res, 401, 'Email atau password salah');

  const token = makeToken(user);
  return successResponse(res, 200, 'Login berhasil', {
    token,
    user: { id: user.id, nama: user.nama, email: user.email, role: user.role },
  });
};

const verifyToken = (req, res) => {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer '))
    return errorResponse(res, 401, 'Token tidak ditemukan atau format salah');
  try {
    const decoded = JSON.parse(Buffer.from(auth.slice(7), 'base64').toString('utf8'));
    const user    = UserModel.findById(decoded.id);
    if (!user) return errorResponse(res, 401, 'Token tidak valid: pengguna tidak ditemukan');
    return successResponse(res, 200, 'Token valid', { user: decoded });
  } catch {
    return errorResponse(res, 401, 'Token tidak valid atau rusak');
  }
};

module.exports = { register, login, verifyToken };
