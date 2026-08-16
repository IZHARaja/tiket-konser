function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

export function HistoryDashboard({ data = {}, loading, selectedEventId, onSelectEvent, onRefresh }) {
  const summaries = Array.isArray(data?.summaries) ? data.summaries : []
  const scans = Array.isArray(data?.scans) ? data.scans : []

  return (
    <div className="history-dashboard">
      <div className="history-toolbar">
        <label>
          <span>Filter Event</span>
          <select value={selectedEventId} onChange={(event) => onSelectEvent(event.target.value)}>
            <option value="">Semua Event</option>
            {summaries.map((summary) => (
              <option key={summary.event_key} value={summary.event_id || summary.event_key}>
                {summary.event_name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="action-btn secondary" onClick={onRefresh} disabled={loading}>
          {loading ? 'MEMUAT...' : 'REFRESH RIWAYAT'}
        </button>
      </div>

      <div className="summary-grid">
        {summaries.length ? summaries.map((summary) => (
          <article key={summary.event_key} className="summary-card">
            <strong>{summary.event_name}</strong>
            <span>{summary.unique_tickets} tiket unik sudah check-in</span>
            <span>Total scan: {summary.total_checkins}</span>
            <time>Terakhir: {formatDateTime(summary.last_scanned_at)}</time>
          </article>
        )) : (
          <div className="empty-state">Belum ada tiket yang di-check-in.</div>
        )}
      </div>

      <div className="history-table-wrap">
        <table className="history-table">
          <thead>
            <tr>
              <th>Event</th>
              <th>ID Tiket</th>
              <th>Pembeli</th>
              <th>Kategori</th>
              <th>Scan Pertama</th>
              <th>Petugas</th>
            </tr>
          </thead>
          <tbody>
            {scans.length ? scans.map((scan) => (
              <tr key={scan.id}>
                <td>{scan.event_name}</td>
                <td>{scan.ticket_id}</td>
                <td>{scan.buyer_name}</td>
                <td>{scan.category_label}</td>
                <td>{formatDateTime(scan.first_scanned_at)}</td>
                <td>{scan.first_scanned_by || '—'}</td>
              </tr>
            )) : (
              <tr>
                <td colSpan="6" className="empty-row">Belum ada riwayat scan untuk filter ini.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}