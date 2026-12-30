import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Award, CheckCircle2, Kanban, LayoutDashboard, ShieldCheck, Users } from 'lucide-react'
import api from '../api/client'
import AppShell from '../components/AppShell'
import Avatar from '../components/Avatar'
import { useAuth } from '../context/AuthContext'

function diffBadge(difficulty) {
  const cls = difficulty === 'Easy' ? 'badge-easy' : difficulty === 'Hard' ? 'badge-hard' : 'badge-medium'
  return <span className={`badge ${cls}`}>{difficulty}</span>
}

export default function TeamActivityPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [activity, setActivity] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/team-activity/')
      .then((res) => setActivity(res.data))
      .catch((err) => setError(err.response?.data?.detail || 'Failed to load team activity.'))
      .finally(() => setLoading(false))
  }, [])

  const menuItems =
    user?.role === 'ADMIN'
      ? [
          { key: 'admin', label: 'Admin Dashboard', icon: ShieldCheck },
          { key: 'team', label: 'Team Activity', icon: Users },
        ]
      : [
          { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { key: 'board', label: 'My Board', icon: Kanban },
          { key: 'team', label: 'Team Activity', icon: Users },
          { key: 'points', label: 'My Points', icon: Award },
        ]

  const filtered = activity.filter((m) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      m.name.toLowerCase().includes(q) ||
      (m.domain || '').toLowerCase().includes(q) ||
      (m.current_task?.title || '').toLowerCase().includes(q)
    )
  })

  return (
    <AppShell
      menuItems={menuItems}
      activeKey="team"
      onSelectMenu={(key) => {
        if (key === 'admin') navigate('/admin')
        if (key === 'dashboard' || key === 'board' || key === 'points') navigate('/dashboard')
      }}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search member, domain, or task..."
    >
      <div className="tf-section-header">
        <div>
          <h2 style={{ margin: 0, fontSize: '1.35rem' }}>Team Activity</h2>
          <p style={{ color: 'var(--muted)', margin: '0.2rem 0 0', fontSize: '0.86rem' }}>
            Cross-domain overview. Only task title, difficulty, and allowed duration are visible for privacy.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {loading ? (
        <div className="tf-card empty-state">Loading team activity...</div>
      ) : filtered.length === 0 ? (
        <div className="tf-card empty-state">No matching team members found.</div>
      ) : (
        <div className="grid-2">
          {filtered.map((member) => (
            <div className="tf-card" key={member.user_id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <Avatar name={member.name} size={38} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{member.name}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>{member.domain || 'Unassigned'}</div>
                  </div>
                </div>
                <span className="badge badge-info">{member.completed_tasks.length} completed</span>
              </div>

              <div style={{ marginBottom: '0.9rem' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                  Currently Working On
                </div>
                {member.current_task ? (
                  <div style={{ padding: '0.65rem 0.75rem', background: 'var(--surface)', borderRadius: 10 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{member.current_task.title}</div>
                    <div className="meta-row" style={{ marginTop: '0.3rem', marginBottom: 0 }}>
                      {diffBadge(member.current_task.difficulty)}
                      <span>{member.current_task.allowed_duration_hours}h allowed</span>
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>Idle</div>
                )}
              </div>

              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                  Completed Tasks
                </div>
                {member.completed_tasks.length === 0 ? (
                  <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>None yet</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {member.completed_tasks.map((t, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem' }}>
                        <CheckCircle2 size={15} color="#22C55E" />
                        <span style={{ fontWeight: 500 }}>{t.title}</span>
                        {diffBadge(t.difficulty)}
                        <span style={{ color: 'var(--muted)', fontSize: '0.75rem', marginLeft: 'auto' }}>
                          {t.allowed_duration_hours}h
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  )
}
