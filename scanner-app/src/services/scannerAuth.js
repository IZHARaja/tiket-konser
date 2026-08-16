const STORAGE_KEY = 'scanner_session_v1'
import { resolveApiBase } from '../utils/apiBase'

const API_BASE = resolveApiBase()

function persistSession(session) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
}

export function restoreScannerSession() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null
  } catch {
    return null
  }
}

export function getScannerToken() {
  return restoreScannerSession()?.token || ''
}

export function logoutScanner() {
  localStorage.removeItem(STORAGE_KEY)
}

export async function loginScanner({ email, password }) {
  try {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const body = await response.json().catch(() => ({}))
    if (!response.ok || !body.success) {
      return { success: false, message: body.message || 'Login gagal.' }
    }

    const user = body.data?.user
    const token = body.data?.token
    if (!user || !token) {
      return { success: false, message: 'Respons login tidak lengkap.' }
    }
    if (!['scanner', 'admin'].includes(user.role)) {
      return { success: false, message: 'Akun ini tidak memiliki akses ke scanner.' }
    }

    const session = { token, user }
    persistSession(session)
    return { success: true, session }
  } catch {
    return { success: false, message: 'Gagal menghubungi backend scanner. Periksa backend dan pengaturan CORS.' }
  }
}

export async function verifyScannerSession() {
  const token = getScannerToken()
  if (!token) return { success: false, message: 'Sesi scanner tidak ditemukan.' }

  const response = await fetch(`${API_BASE}/auth/verify`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok || !body.success) {
    return { success: false, message: body.message || 'Sesi scanner tidak valid.' }
  }

  const user = body.data?.user
  if (!user || !['scanner', 'admin'].includes(user.role)) {
    return { success: false, message: 'Sesi scanner tidak memiliki role yang diizinkan.' }
  }

  const session = { token, user }
  persistSession(session)
  return { success: true, user }
}