import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Workflow } from 'lucide-react'
import api from '../api/client'
import BannerIllustration from '../components/BannerIllustration'

export default function RequestAccessPage() {
  const [domains, setDomains] = useState([])
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    preferred_domain: '',
    skills: '',
    note: '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    api.get('/domains/')
      .then((res) => setDomains(res.data))
      .catch(() => {})
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)
    try {
      const payload = {
        ...form,
        preferred_domain: form.preferred_domain ? Number(form.preferred_domain) : null,
      }
      const res = await api.post('/access-requests/', payload)
      setSuccess(res.data.message || 'Access request submitted! Please wait for admin approval.')
      setForm({ name: '', email: '', password: '', preferred_domain: '', skills: '', note: '' })
    } catch (err) {
      const data = err.response?.data
      setError(data?.detail || JSON.stringify(data) || 'Could not submit request.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-split-outer">
      <div className="auth-split-card" style={{ maxWidth: 1020 }}>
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
              Join your team workspace.
            </h1>
            <p style={{ color: 'rgba(255,255,255,0.86)', fontSize: '0.92rem', maxWidth: 340 }}>
              Tell us about your preferred domain and skills. Once approved by an admin, all existing domain tasks will be ready in your queue.
            </p>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.5rem' }}>
            <BannerIllustration />
          </div>
        </div>

        <div className="auth-split-form" style={{ padding: '2rem 2.25rem' }}>
          <h2 style={{ margin: '0 0 0.25rem', fontSize: '1.4rem' }}>Request Access</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.85rem', margin: '0 0 1.1rem' }}>
            Submit your details for admin approval.
          </p>

          {error && <div className="alert alert-error">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}

          <form onSubmit={handleSubmit}>
            <div className="grid-2" style={{ gap: '0.7rem' }}>
              <div className="form-group" style={{ marginBottom: '0.6rem' }}>
                <label>Full Name</label>
                <input className="form-control" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className="form-group" style={{ marginBottom: '0.6rem' }}>
                <label>Email</label>
                <input type="email" className="form-control" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              </div>
            </div>
            <div className="grid-2" style={{ gap: '0.7rem' }}>
              <div className="form-group" style={{ marginBottom: '0.6rem' }}>
                <label>Password (min 6 chars)</label>
                <input type="password" className="form-control" minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
              </div>
              <div className="form-group" style={{ marginBottom: '0.6rem' }}>
                <label>Preferred Domain</label>
                <select className="form-control" value={form.preferred_domain} onChange={(e) => setForm({ ...form, preferred_domain: e.target.value })}>
                  <option value="">Select a domain</option>
                  {domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
            </div>
            <div className="form-group" style={{ marginBottom: '0.6rem' }}>
              <label>Skills</label>
              <input className="form-control" placeholder="e.g. React, Python, PostgreSQL" value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} />
            </div>
            <div className="form-group" style={{ marginBottom: '0.9rem' }}>
              <label>Short Note</label>
              <textarea className="form-control" rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            </div>
            <button className="btn" style={{ width: '100%', padding: '0.65rem' }} disabled={loading}>
              {loading ? 'Submitting...' : 'Submit Request'}
            </button>
          </form>

          <div style={{ marginTop: '1rem', fontSize: '0.84rem', textAlign: 'center' }}>
            Already approved? <Link to="/login">Sign In</Link>
          </div>
        </div>
      </div>
    </div>
  )
}
