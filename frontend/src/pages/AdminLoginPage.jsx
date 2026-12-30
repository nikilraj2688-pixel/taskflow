import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ShieldCheck, Workflow } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import BannerIllustration from '../components/BannerIllustration'

export default function AdminLoginPage() {
  const { loginAdmin } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await loginAdmin(email, password)
      navigate('/admin')
    } catch (err) {
      const data = err.response?.data
      const msg = data?.detail || 'Admin login failed. Please check your credentials.'
      setError(typeof msg === 'string' ? msg : JSON.stringify(msg))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-split-outer">
      <div className="auth-split-card">
        <div className="auth-split-art">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontWeight: 800, fontSize: '1.3rem' }}>
              <span
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.22)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Workflow size={20} />
              </span>
              TaskFlow
            </div>
            <h1 style={{ fontSize: '1.85rem', marginTop: '2.5rem', marginBottom: '0.65rem', lineHeight: 1.2 }}>
              Admin Control Center
            </h1>
            <p style={{ color: 'rgba(255,255,255,0.86)', fontSize: '0.92rem', maxWidth: 340 }}>
              Approve access requests, assign domains, review submissions, and monitor team performance.
            </p>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.5rem' }}>
            <BannerIllustration />
          </div>
        </div>

        <div className="auth-split-form">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--primary)', fontWeight: 700, fontSize: '0.8rem', marginBottom: '0.4rem' }}>
            <ShieldCheck size={16} /> AUTHORIZED ADMINISTRATORS
          </div>
          <h2 style={{ margin: '0 0 0.35rem', fontSize: '1.45rem' }}>Admin Sign In</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.88rem', margin: '0 0 1.4rem' }}>
            No public admin signup. Use your seeded or promoted admin account.
          </p>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Admin Email</label>
              <input
                type="email"
                className="form-control"
                placeholder="admin@taskboard.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>Password</label>
              <input
                type="password"
                className="form-control"
                placeholder="Enter admin password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <button className="btn" style={{ width: '100%', padding: '0.7rem', marginTop: '0.35rem' }} disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In as Admin'}
            </button>
          </form>

          <div style={{ marginTop: '1.25rem', fontSize: '0.84rem', textAlign: 'center' }}>
            <Link to="/login" style={{ color: 'var(--muted)' }}>Back to User Login</Link>
          </div>
        </div>
      </div>
    </div>
  )
}
