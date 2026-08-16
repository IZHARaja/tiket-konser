import { useState } from 'react'

export function ScannerLogin({ onLogin, errorMessage }) {
  const [email, setEmail] = useState('izhardulgom@gmail.com')
  const [password, setPassword] = useState('scanner123')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setIsSubmitting(true)
    try {
      await onLogin({ email, password })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-shell">
      <section className="login-card">
        <p className="eyebrow">Gatekeeper Scanner App</p>
        <h1>Login Petugas Scanner</h1>
        <p className="login-copy">
          Hanya akun petugas scanner atau admin yang bisa membuka aplikasi pemindai tiket dan dashboard riwayat check-in.
        </p>

        <form className="login-form" onSubmit={handleSubmit}>
          <label>
            <span>Email</span>
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label>
            <span>Password</span>
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>
          {errorMessage ? <div className="login-error">{errorMessage}</div> : null}
          <button type="submit" className="action-btn primary" disabled={isSubmitting}>
            {isSubmitting ? 'MEMPROSES...' : 'MASUK KE SCANNER'}
          </button>
        </form>
      </section>
    </main>
  )
}