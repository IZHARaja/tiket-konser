import { useEffect, useRef, useState } from 'react'

const SCAN_REGION_ID = 'gatekeeper-scanner-region'

export function ScannerViewport({ active, busy, onDetected, paused }) {
  const scannerRef = useRef(null)
  const isRunningRef = useRef(false)
  const handlingRef = useRef(false)
  const [statusText, setStatusText] = useState('Menyiapkan kamera belakang...')

  useEffect(() => {
    if (!active) return undefined

    let cancelled = false

    async function startScanner() {
      try {
        const host = window.location.hostname
        const isLocalhost = host === 'localhost' || host === '127.0.0.1'
        if (!window.isSecureContext && !isLocalhost) {
          setStatusText('Kamera diblok browser karena halaman dibuka lewat HTTP pada alamat jaringan. Gunakan https atau buka http://localhost:4000 di laptop.')
          return
        }

        setStatusText('Meminta izin kamera perangkat...')
        const { Html5Qrcode } = await import('html5-qrcode')
        if (cancelled) return

        const baseSide = Math.min(window.innerWidth * 0.85, window.innerHeight * 0.65)
        const qrBoxSize = Math.max(260, Math.min(420, Math.round(baseSide)))

        const element = document.getElementById(SCAN_REGION_ID)
        if (!element) return

        if (!scannerRef.current) {
          scannerRef.current = new Html5Qrcode(SCAN_REGION_ID, { verbose: false })
        }

        const scanner = scannerRef.current
        if (isRunningRef.current) return

        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 15,
            qrbox: { width: qrBoxSize, height: qrBoxSize },
            rememberLastUsedCamera: true,
            aspectRatio: 1,
          },
          async (decodedText) => {
            if (handlingRef.current || busy || paused) return
            handlingRef.current = true
            setStatusText('QR terbaca, memvalidasi...')
            try {
              await onDetected(decodedText)
            } catch (err) {
              console.error('Scan callback error:', err)
            } finally {
              if (!cancelled) handlingRef.current = false
            }
          },
          () => {}
        )
        isRunningRef.current = true
        if (!cancelled) setStatusText('Kamera aktif. Arahkan QR tiket ke kotak scanner.')
      } catch (error) {
        if (!cancelled) {
          setStatusText(error?.message || 'Gagal mengakses kamera. Pastikan izin kamera diaktifkan.')
        }
      }
    }

    startScanner()

    return () => {
      cancelled = true
      const current = scannerRef.current
      if (current && isRunningRef.current) {
        isRunningRef.current = false
        current.stop().catch(() => {}).finally(() => {
          try {
            current.clear()
          } catch {}
        })
      }
    }
  }, [active, busy, onDetected, paused])

  return (
    <div className="scanner-viewport-wrap">
      <div className="scanner-frame">
        <div id={SCAN_REGION_ID} className="scanner-region" />
        <div className="scanner-overlay">
          <div className="scanner-target" />
        </div>
      </div>
      <div className="scanner-status-bar">{statusText}</div>
    </div>
  )
}