import React from 'react'

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('Scanner ErrorBoundary caught:', error, errorInfo)
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="boot-screen">
          <div className="login-card" style={{ textAlign: 'center' }}>
            <p className="eyebrow">Gatekeeper Scanner</p>
            <h2 style={{ color: '#8f1f1f', margin: '8px 0' }}>Terjadi Gangguan pada Scanner</h2>
            <p style={{ color: '#574a33', margin: '12px 0 20px', lineHeight: 1.6 }}>
              {this.state.error?.message || 'Tampilan scanner mengalami kendala tak terduga.'}
            </p>
            <button type="button" className="action-btn primary" onClick={this.handleReset}>
              MUAT ULANG SCANNER
            </button>
          </div>
        </main>
      )
    }

    return this.props.children
  }
}
