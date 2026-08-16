const STATUS_LABELS = {
  VALID: 'HIJAU · TIKET VALID',
  ALREADY_USED: 'MERAH · SUDAH DIGUNAKAN',
  INVALID: 'HITAM · TIDAK VALID',
}

function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

export function ValidationCard({ result, isSubmitting, onCheckIn, onNextScan }) {
  if (!result) {
    return (
      <div className="validation-card validation-neutral">
        <div className="validation-banner">
          <span className="banner-kicker">Menunggu Pemindaian</span>
          <h3>Arahkan kamera ke QR tiket untuk mulai validasi.</h3>
        </div>
        <div className="validation-body empty-card-body">
          <p>
            Setelah QR terbaca, kartu ini akan menampilkan warna keputusan besar, identitas tiket, status pembayaran,
            dan tombol aksi bagi petugas gerbang.
          </p>
        </div>
      </div>
    )
  }

  const toneClass = `validation-${result.screen_tone || 'dark'}`
  const canCheckIn = Boolean(result.check_in?.eligible && !result.check_in?.checked_in && result.validation_status === 'VALID')

  return (
    <div className={`validation-card ${toneClass}`}>
      <div className="validation-banner">
        <span className="banner-kicker">{STATUS_LABELS[result.validation_status] || 'STATUS SCAN'}</span>
        <h3>{result.headline || 'HASIL SCAN'}</h3>
        <p>{result.message || '—'}</p>
      </div>

      <div className="validation-body">
        <section className="detail-block">
          <h4>Identitas Tiket</h4>
          <div className="detail-grid">
            <div>
              <span>Nama Pembeli</span>
              <strong>{result.ticket?.buyer_name || '—'}</strong>
            </div>
            <div>
              <span>Kategori Tiket</span>
              <strong>{result.ticket?.category_label || '—'}</strong>
            </div>
            <div>
              <span>ID Tiket</span>
              <strong>{result.ticket?.ticket_id || '—'}</strong>
            </div>
            <div>
              <span>Event</span>
              <strong>{result.ticket?.event_name || '—'}</strong>
            </div>
          </div>
        </section>

        <section className="detail-block">
          <h4>Detail Pesanan</h4>
          <div className="detail-grid">
            <div>
              <span>Status Pembayaran</span>
              <strong>{result.ticket?.payment_status || '—'}</strong>
            </div>
            <div>
              <span>Status Pesanan</span>
              <strong>{result.ticket?.order_status || '—'}</strong>
            </div>
            <div>
              <span>ID Pesanan Induk</span>
              <strong>{result.ticket?.order_id || '—'}</strong>
            </div>
            <div>
              <span>Tiket ke</span>
              <strong>
                {result.ticket?.ticket_index || '—'} / {result.ticket?.ticket_total || '—'}
              </strong>
            </div>
          </div>
        </section>

        <section className="detail-block scan-footnote">
          <h4>Catatan Check-In</h4>
          <div className="detail-grid">
            <div>
              <span>Scan Pertama</span>
              <strong>{formatDateTime(result.check_in?.first_scanned_at)}</strong>
            </div>
            <div>
              <span>Jumlah Scan</span>
              <strong>{result.check_in?.scan_count ?? 0}</strong>
            </div>
            <div>
              <span>Gate / Check-in</span>
              <strong>{result.ticket?.gate_info || '—'}</strong>
            </div>
            <div>
              <span>Venue</span>
              <strong>{result.ticket?.venue || '—'}</strong>
            </div>
          </div>
        </section>

        <div className="action-row">
          <button type="button" className="action-btn primary" onClick={onCheckIn} disabled={!canCheckIn || isSubmitting}>
            {isSubmitting ? 'MEMPROSES...' : 'CHECK-IN MANUAL'}
          </button>
          <button type="button" className="action-btn secondary" onClick={onNextScan}>
            SCAN BERIKUTNYA
          </button>
        </div>
      </div>
    </div>
  )
}