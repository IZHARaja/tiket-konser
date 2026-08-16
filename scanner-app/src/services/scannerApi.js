import { getScannerToken } from './scannerAuth'
import { resolveApiBase } from '../utils/apiBase'

const API_BASE = resolveApiBase()
const SCANNER_ID = import.meta.env.VITE_SCANNER_ID || 'gatekeeper-web'

async function postScanAction(payload) {
  const token = getScannerToken()
  const response = await fetch(`${API_BASE}/scan-ticket`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  })

  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(body.message || 'Backend scanner mengembalikan error.')
  }

  return body.data
}

export function validateTicket(qrPayload) {
  return postScanAction({ qrPayload, action: 'validate', scannerId: SCANNER_ID })
}

export function checkInTicket(qrPayload) {
  return postScanAction({ qrPayload, action: 'checkin', scannerId: SCANNER_ID })
}

export async function getScanHistory({ eventId = '', limit = 30 } = {}) {
  const token = getScannerToken()
  const params = new URLSearchParams()
  if (eventId) params.set('eventId', eventId)
  params.set('limit', String(limit))

  const response = await fetch(`${API_BASE}/scan-ticket/history?${params.toString()}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })

  const body = await response.json().catch(() => ({}))
  if (!response.ok || !body.success) {
    throw new Error(body.message || 'Gagal memuat riwayat check-in.')
  }

  return body.data
}