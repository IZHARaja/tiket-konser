import { startTransition, useDeferredValue, useEffect, useState } from 'react'
import './App.css'
import { HistoryDashboard } from './components/HistoryDashboard'
import { ScannerLogin } from './components/ScannerLogin'
import { ScannerViewport } from './components/ScannerViewport'
import { ValidationCard } from './components/ValidationCard'
import { loginScanner, logoutScanner, restoreScannerSession, verifyScannerSession } from './services/scannerAuth'
import { getScanHistory, checkInTicket, validateTicket } from './services/scannerApi'
import { playScanCue } from './utils/scanSound'

function App() {
  const [session, setSession] = useState(() => restoreScannerSession())
  const [isBooting, setIsBooting] = useState(true)
  const [authError, setAuthError] = useState('')
  const [scanResult, setScanResult] = useState(null)
  const [lastPayload, setLastPayload] = useState('')
  const [scannerKey, setScannerKey] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [activityFeed, setActivityFeed] = useState([])
  const [historyData, setHistoryData] = useState({ summaries: [], scans: [], viewer: null })
  const [historyEventId, setHistoryEventId] = useState('')
  const [isHistoryLoading, setIsHistoryLoading] = useState(false)
  const [manualPayload, setManualPayload] = useState('')
  const [autoCheckInEnabled, setAutoCheckInEnabled] = useState(true)

  const deferredResult = useDeferredValue(scanResult)

  useEffect(() => {
    async function restore() {
      if (!session?.token) {
        setIsBooting(false)
        return
      }

      const verified = await verifyScannerSession()
      if (!verified.success) {
        logoutScanner()
        setSession(null)
        setAuthError(verified.message)
      } else {
        setSession({ token: session.token, user: verified.user })
      }
      setIsBooting(false)
    }

    restore()
  }, [])

  useEffect(() => {
    if (!session?.token) return

    async function loadHistory() {
      setIsHistoryLoading(true)
      try {
        const data = await getScanHistory({ eventId: historyEventId, limit: 30 })
        setHistoryData(data)
      } catch {
        setHistoryData({ summaries: [], scans: [], viewer: session.user || null })
      } finally {
        setIsHistoryLoading(false)
      }
    }

    loadHistory()
  }, [session, historyEventId])

  useEffect(() => {
    if (!scanResult) return

    const resultEl = document.getElementById('scanner-result-panel')
    if (resultEl) {
      resultEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [scanResult])

  function pushFeedEntry(entry) {
    startTransition(() => {
      setActivityFeed((current) => [entry, ...current].slice(0, 6))
    })
  }

  async function handleDetected(qrPayload) {
    if (isSubmitting || scanResult) return

    setIsSubmitting(true)
    try {
      let response = await validateTicket(qrPayload)

      if (autoCheckInEnabled && response?.validation_status === 'VALID' && response?.check_in?.eligible) {
        try {
          const checkedInRes = await checkInTicket(qrPayload)
          if (checkedInRes) response = checkedInRes
        } catch (checkinErr) {
          console.warn('Auto checkin error:', checkinErr)
        }
      }

      playScanCue(response?.validation_status || 'INVALID')
      setLastPayload(qrPayload)
      startTransition(() => {
        setScanResult(response)
      })
      pushFeedEntry({
        id: `${Date.now()}-${response?.validation_status || 'SCAN'}-${response?.check_in?.checked_in ? 'checked' : 'preview'}`,
        headline: response?.check_in?.checked_in ? 'CHECK-IN BERHASIL' : (response?.headline || 'HASIL SCAN'),
        tone: response?.screen_tone || 'dark',
        ticketId: response?.ticket?.ticket_id || 'QR tidak dikenal',
        timestamp: new Date().toLocaleTimeString('id-ID'),
      })
    } catch (error) {
      playScanCue('INVALID')
      const fallback = {
        validation_status: 'INVALID',
        screen_tone: 'dark',
        headline: 'GAGAL MENGHUBUNGI SERVER',
        message: error.message || 'Backend scanner tidak merespons.',
        ticket: null,
        check_in: { eligible: false, checked_in: false, first_scanned_at: null, scan_count: 0 },
      }
      startTransition(() => {
        setScanResult(fallback)
      })
      pushFeedEntry({
        id: `${Date.now()}-error`,
        headline: fallback.headline,
        tone: fallback.screen_tone,
        ticketId: 'Scanner API',
        timestamp: new Date().toLocaleTimeString('id-ID'),
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleCheckIn() {
    if (!lastPayload || isSubmitting) return

    setIsSubmitting(true)
    try {
      const response = await checkInTicket(lastPayload)
      playScanCue('VALID')
      startTransition(() => {
        setScanResult(response)
      })
      pushFeedEntry({
        id: `${Date.now()}-checkin`,
        headline: 'CHECK-IN BERHASIL',
        tone: response.screen_tone,
        ticketId: response.ticket?.ticket_id || '—',
        timestamp: new Date().toLocaleTimeString('id-ID'),
      })
      const refreshed = await getScanHistory({ eventId: historyEventId, limit: 30 })
      setHistoryData(refreshed)
    } catch (error) {
      playScanCue('INVALID')
      startTransition(() => {
        setScanResult({
          validation_status: 'INVALID',
          screen_tone: 'dark',
          headline: 'CHECK-IN GAGAL',
          message: error.message || 'Tidak dapat mencatat check-in.',
          ticket: scanResult?.ticket || null,
          check_in: { eligible: false, checked_in: false, first_scanned_at: null, scan_count: 0 },
        })
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  function handleNextScan() {
    setLastPayload('')
    setManualPayload('')
    startTransition(() => {
      setScanResult(null)
      setScannerKey((value) => value + 1)
    })
  }

  async function handleManualValidate(event) {
    event.preventDefault()
    const payload = manualPayload.trim()
    if (!payload) return
    await handleDetected(payload)
  }

  async function handleLogin(credentials) {
    setAuthError('')
    const result = await loginScanner(credentials)
    if (!result.success) {
      setAuthError(result.message)
      return false
    }

    setSession(result.session)
    const initialHistory = await getScanHistory({ eventId: '', limit: 30 }).catch(() => ({ summaries: [], scans: [], viewer: result.session.user }))
    setHistoryData(initialHistory)
    return true
  }

  function handleLogout() {
    logoutScanner()
    setSession(null)
    setAuthError('')
    setScanResult(null)
    setLastPayload('')
    setHistoryData({ summaries: [], scans: [], viewer: null })
  }

  if (isBooting) {
    return <main className="boot-screen">Memeriksa sesi petugas scanner...</main>
  }

  if (!session?.token) {
    return <ScannerLogin onLogin={handleLogin} errorMessage={authError} />
  }

  return (
    <main className="scanner-shell">
      <section className="scanner-hero">
        <div>
          <p className="eyebrow">Gatekeeper Scanner App</p>
          <h1>Pemindai Tiket Masuk Venue</h1>
          <p className="hero-copy">
            Aplikasi pemindai QR Code terpisah untuk petugas gerbang. Kamera memvalidasi tiket secara real-time ke backend utama,
            lalu petugas bisa melakukan check-in manual sebelum melanjutkan antrean berikutnya.
          </p>
          <div className="session-chip-row">
            <span className="session-chip">Login: {session.user.nama}</span>
            <span className="session-chip">Role: {session.user.role}</span>
            <button type="button" className="logout-btn" onClick={handleLogout}>Keluar</button>
          </div>
        </div>
        <div className="hero-meta">
          <div>
            <span className="meta-label">Server Scanner</span>
            <strong>Port 4000</strong>
          </div>
          <div>
            <span className="meta-label">Backend API</span>
            <strong>{import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:3001/api'}</strong>
          </div>
        </div>
      </section>

      <section className="scanner-layout">
        <div className="panel camera-panel">
          <div className="panel-head">
            <h2>Kamera Scanner</h2>
            <p>Arahkan kamera ke QR tiket. Scanner berhenti sementara setelah satu QR terbaca.</p>
            <div className="scanner-mode-row">
              <label className="toggle-chip">
                <input
                  type="checkbox"
                  checked={autoCheckInEnabled}
                  onChange={(event) => setAutoCheckInEnabled(event.target.checked)}
                />
                <span>Auto Check-In Saat Tiket Valid</span>
              </label>
            </div>
          </div>

          <ScannerViewport
            key={scannerKey}
            active
            paused={Boolean(scanResult)}
            onDetected={handleDetected}
            busy={isSubmitting}
          />

          {scanResult ? (
            <div className="scanner-paused-bar">
              <div className={`scan-inline-summary summary-${scanResult.screen_tone || 'dark'}`}>
                <strong>{scanResult.headline}</strong>
                <span>{scanResult.ticket?.ticket_id || 'QR tidak dikenal'}</span>
                <small>{scanResult.message}</small>
              </div>
            </div>
          ) : null}

          <form className="manual-scan-form" onSubmit={handleManualValidate}>
            <label>
              <span>Input QR Manual</span>
              <textarea
                value={manualPayload}
                onChange={(event) => setManualPayload(event.target.value)}
                placeholder="Tempel payload QR, contoh: TIX-FEST-001-ABCD|ORDER-ID"
                rows="3"
              />
            </label>
            <button type="submit" className="action-btn secondary" disabled={isSubmitting || !manualPayload.trim() || Boolean(scanResult)}>
              VALIDASI MANUAL
            </button>
          </form>
        </div>

        <div className="panel result-panel" id="scanner-result-panel">
          <div className="panel-head">
            <h2>Hasil Validasi</h2>
            <p>Warna kartu berubah otomatis untuk mempercepat keputusan di gerbang masuk.</p>
          </div>

          <ValidationCard
            result={deferredResult}
            isSubmitting={isSubmitting}
            onCheckIn={handleCheckIn}
            onNextScan={handleNextScan}
          />
        </div>
      </section>

      {scanResult ? (
        <div className="scan-overlay" role="dialog" aria-modal="true" aria-label="Hasil scan tiket">
          <div className="scan-overlay-backdrop" onClick={handleNextScan} />
          <div className="scan-overlay-card">
            <div className="scan-overlay-head">
              <span>Mode Demo Gatekeeper</span>
              <button type="button" className="scan-overlay-close" onClick={handleNextScan}>Tutup</button>
            </div>
            <ValidationCard
              result={deferredResult}
              isSubmitting={isSubmitting}
              onCheckIn={handleCheckIn}
              onNextScan={handleNextScan}
            />
          </div>
        </div>
      ) : null}

      <section className="scanner-layout bottom-layout">
        <div className="panel feed-panel">
          <div className="panel-head">
            <h2>Riwayat Cepat</h2>
            <p>Entri terbaru membantu petugas meninjau scan terakhir tanpa kembali ke antrean sebelumnya.</p>
          </div>
          <div className="feed-list">
            {activityFeed.length ? activityFeed.map((entry) => (
              <article key={entry.id} className={`feed-item feed-${entry.tone}`}>
                <strong>{entry.headline}</strong>
                <span>{entry.ticketId}</span>
                <time>{entry.timestamp}</time>
              </article>
            )) : (
              <div className="empty-state">Belum ada scan di sesi ini.</div>
            )}
          </div>
        </div>

        <div className="panel guide-panel">
          <div className="panel-head">
            <h2>Alur Petugas</h2>
            <p>Ringkas agar tim gate cepat beradaptasi saat dibuka di HP, tablet, maupun laptop.</p>
          </div>
          <ol className="guide-list">
            <li>Arahkan kamera ke QR tiket pengunjung.</li>
            <li>Lihat kartu status: hijau valid, merah sudah dipakai, hitam invalid.</li>
            <li>Jika valid, tekan tombol Check-In untuk mencatat masuk.</li>
            <li>Tekan Scan Berikutnya untuk kembali ke mode kamera.</li>
          </ol>
        </div>
      </section>

      <section className="panel dashboard-panel">
        <div className="panel-head">
          <h2>Dashboard Riwayat Check-In Panitia</h2>
          <p>Ringkasan per event dan daftar scan terbaru untuk kebutuhan monitoring pintu masuk.</p>
        </div>
        <HistoryDashboard
          data={historyData}
          loading={isHistoryLoading}
          selectedEventId={historyEventId}
          onSelectEvent={setHistoryEventId}
          onRefresh={async () => {
            setIsHistoryLoading(true)
            try {
              const refreshed = await getScanHistory({ eventId: historyEventId, limit: 30 })
              setHistoryData(refreshed)
            } finally {
              setIsHistoryLoading(false)
            }
          }}
        />
      </section>
    </main>
  )
}

export default App
