import { useCallback, useEffect, useState } from 'react'
import { DndContext, useDraggable, useDroppable, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import {
  BrainCircuit,
  Check,
  ClipboardCheck,
  Code2,
  Cpu,
  FolderKanban,
  Layers,
  LayoutDashboard,
  ListTodo,
  MoreVertical,
  Palette,
  Plus,
  Shield,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import api from '../api/client'
import AppShell from '../components/AppShell'
import Avatar from '../components/Avatar'
import BannerIllustration from '../components/BannerIllustration'
import CalendarStrip from '../components/CalendarStrip'
import { useAuth } from '../context/AuthContext'

const DOMAIN_COLORS = [
  'linear-gradient(135deg, #5066E8, #7A8DF5)',
  'linear-gradient(135deg, #F97316, #FB923C)',
  'linear-gradient(135deg, #EC4899, #F472B6)',
  'linear-gradient(135deg, #06B6D4, #22D3EE)',
  'linear-gradient(135deg, #8B5CF6, #A78BFA)',
  'linear-gradient(135deg, #10B981, #34D399)',
]
const DOMAIN_ICONS = [Code2, Palette, Cpu, Layers, FolderKanban, Shield]

const STATUS_DOT_COLOR = {
  'In Progress': '#3B82F6',
  Submitted: '#F59E0B',
  'Changes Requested': '#EF4444',
  Completed: '#10B981',
  Queued: '#9A9DB5',
}

function diffBadge(d) {
  const cls = d === 'Easy' ? 'badge-easy' : d === 'Hard' ? 'badge-hard' : 'badge-medium'
  return <span className={`badge ${cls}`}>{d}</span>
}

function AdminSubCard({ ut, onApprove, onOpenChanges }) {
  const canDrag = ut.status === 'Submitted'
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `ut-${ut.id}`,
    data: { ut },
    disabled: !canDrag,
  })
  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.65 : 1,
    cursor: canDrag ? 'grab' : 'default',
  }

  return (
    <div ref={setNodeRef} style={style} className="kanban-card" {...(canDrag ? { ...listeners, ...attributes } : {})}>
      <h4>{ut.title}</h4>
      <div className="meta-row">
        <span className="badge badge-info">{ut.user_name}</span>
        {diffBadge(ut.difficulty)}
        <span>{ut.points} pts</span>
      </div>
      {ut.status === 'Submitted' && (
        <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.5rem' }}>
          <button
            className="btn btn-success btn-sm"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onApprove(ut.id)}
          >
            Approve
          </button>
          <button
            className="btn btn-warning btn-sm"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onOpenChanges(ut)}
          >
            Request Changes
          </button>
        </div>
      )}
    </div>
  )
}

function DropCol({ id, title, count, children }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div ref={setNodeRef} className="kanban-col" style={isOver ? { outline: '2px dashed var(--primary)' } : undefined}>
      <div className="kanban-col-header">
        <span>{title}</span>
        <span className="badge badge-info">{count}</span>
      </div>
      {children}
    </div>
  )
}

export default function AdminDashboardPage() {
  const { user } = useAuth()
  const [tab, setTab] = useState('dashboard')
  const [globalSearch, setGlobalSearch] = useState('')
  const [selectedRowId, setSelectedRowId] = useState(null)

  const [requests, setRequests] = useState([])
  const [domains, setDomains] = useState([])
  const [projects, setProjects] = useState([])
  const [tasks, setTasks] = useState([])
  const [users, setUsers] = useState([])
  const [submissions, setSubmissions] = useState([])
  const [scoreboard, setScoreboard] = useState([])
  const [domainFilter, setDomainFilter] = useState('')
  const [reviewSearch, setReviewSearch] = useState('')
  const [assignDomainMap, setAssignDomainMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Forms
  const [newDomain, setNewDomain] = useState({ name: '', description: '' })
  const [newProject, setNewProject] = useState({ name: '', description: '' })
  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    project: '',
    domain: '',
    priority: 'Medium',
    difficulty: 'Medium',
    allowed_duration_hours: 4,
  })

  // Revision modal
  const [revModalTask, setRevModalTask] = useState(null)
  const [revForm, setRevForm] = useState({ comment: '', revision_difficulty: 'Easy', revision_duration_hours: 2 })

  // Manual points adjustment
  const [adjustUser, setAdjustUser] = useState(null)
  const [adjustForm, setAdjustForm] = useState({ delta: '', reason: '' })

  // ML prediction
  const [mlUser, setMlUser] = useState('')
  const [mlTask, setMlTask] = useState('')
  const [mlResult, setMlResult] = useState(null)

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const loadAll = useCallback(async () => {
    try {
      const [reqR, domR, projR, taskR, usrR, subR, sbR] = await Promise.all([
        api.get('/admin/access-requests/'),
        api.get('/admin/domains/'),
        api.get('/admin/projects/'),
        api.get('/admin/tasks/'),
        api.get('/admin/users/'),
        api.get('/admin/submissions/'),
        api.get(`/scoreboard/${domainFilter ? `?domain=${domainFilter}` : ''}`),
      ])
      setRequests(reqR.data)
      setDomains(domR.data)
      setProjects(projR.data)
      setTasks(taskR.data)
      setUsers(usrR.data)
      setSubmissions(subR.data)
      setScoreboard(sbR.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load admin data.')
    } finally {
      setLoading(false)
    }
  }, [domainFilter])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const flash = (msg) => {
    setSuccess(msg)
    setError('')
    setTimeout(() => setSuccess(''), 3500)
  }

  const pendingRequests = requests.filter((r) => r.status === 'PENDING')
  const awaitingReviews = submissions.filter((s) => s.status === 'Submitted')

  const acceptRequest = async (id, preferredDomain) => {
    const domainId = assignDomainMap[id] || preferredDomain || domains[0]?.id
    if (!domainId) return setError('Please select a domain first.')
    try {
      await api.post(`/admin/access-requests/${id}/accept/`, { domain_id: Number(domainId) })
      flash('User accepted and existing domain tasks provisioned.')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Accept failed.')
    }
  }

  const rejectRequest = async (id) => {
    try {
      await api.post(`/admin/access-requests/${id}/reject/`)
      flash('Access request rejected.')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Reject failed.')
    }
  }

  const removeUser = async (id, name) => {
    if (!window.confirm(`Remove ${name} and all their task data?`)) return
    try {
      await api.delete(`/admin/users/${id}/`)
      flash(`Removed ${name}.`)
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to remove user.')
    }
  }

  const promoteUser = async (id, name) => {
    if (!window.confirm(`Promote ${name} to Admin?`)) return
    try {
      await api.post(`/admin/users/${id}/promote/`)
      flash(`${name} has been promoted to Admin.`)
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to promote user.')
    }
  }

  const changeUserDomain = async (id, domainId) => {
    try {
      const res = await api.patch(`/admin/users/${id}/domain/`, { domain_id: Number(domainId) })
      flash(res.data.message || 'User domain updated.')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to change domain.')
    }
  }

  const approveTask = async (id) => {
    try {
      await api.post(`/admin/user-tasks/${id}/approve/`)
      flash('Task approved and points awarded.')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Approve failed.')
    }
  }

  const submitRequestChanges = async (e) => {
    e.preventDefault()
    try {
      await api.post(`/admin/user-tasks/${revModalTask.id}/request-changes/`, {
        comment: revForm.comment,
        revision_difficulty: revForm.revision_difficulty,
        revision_duration_hours: Number(revForm.revision_duration_hours),
      })
      setRevModalTask(null)
      setRevForm({ comment: '', revision_difficulty: 'Easy', revision_duration_hours: 2 })
      flash('Changes requested.')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to request changes.')
    }
  }

  const handleAdminDragEnd = ({ active, over }) => {
    if (!over) return
    const ut = active.data.current?.ut
    if (!ut || ut.status !== 'Submitted') return
    if (over.id === 'Completed') {
      approveTask(ut.id)
    } else if (over.id === 'Changes Requested') {
      setRevModalTask(ut)
    } else if (over.id !== 'Submitted') {
      setError(`Invalid admin move to "${over.id}".`)
    }
  }

  const createDomain = async (e) => {
    e.preventDefault()
    try {
      await api.post('/admin/domains/', newDomain)
      setNewDomain({ name: '', description: '' })
      flash('Domain created.')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to create domain.')
    }
  }

  const createProject = async (e) => {
    e.preventDefault()
    try {
      await api.post('/admin/projects/', newProject)
      setNewProject({ name: '', description: '' })
      flash('Project created.')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to create project.')
    }
  }

  const deleteProject = async (id, name) => {
    if (!window.confirm(`Remove project "${name}" and all its tasks?`)) return
    try {
      await api.delete(`/admin/projects/${id}/`)
      flash(`Project "${name}" removed.`)
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to remove project.')
    }
  }

  const createTask = async (e) => {
    e.preventDefault()
    try {
      await api.post('/admin/tasks/', {
        ...newTask,
        project: Number(newTask.project),
        domain: Number(newTask.domain),
        allowed_duration_hours: Number(newTask.allowed_duration_hours),
      })
      setNewTask({
        title: '',
        description: '',
        project: '',
        domain: '',
        priority: 'Medium',
        difficulty: 'Medium',
        allowed_duration_hours: 4,
      })
      flash('Task created and assigned to all accepted users in the domain.')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to create task.')
    }
  }

  const handleAdjustPoints = async (e) => {
    e.preventDefault()
    try {
      await api.post(`/admin/users/${adjustUser.user_id}/adjust-points/`, {
        delta: Number(adjustForm.delta),
        reason: adjustForm.reason,
      })
      setAdjustUser(null)
      setAdjustForm({ delta: '', reason: '' })
      flash('Points adjusted and logged.')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to adjust points.')
    }
  }

  const runPrediction = async () => {
    if (!mlUser || !mlTask) return setError('Select both a user and a task.')
    try {
      setError('')
      const res = await api.get(`/admin/ml/predict/?user_id=${mlUser}&task_id=${mlTask}`)
      setMlResult(res.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'ML prediction failed.')
    }
  }

  const menuItems = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'requests', label: 'Access Requests', icon: UserPlus, badge: pendingRequests.length },
    { key: 'users', label: 'Users', icon: Users },
    { key: 'domains', label: 'Domains', icon: Layers },
    { key: 'projects', label: 'Projects', icon: FolderKanban },
    { key: 'tasks', label: 'Tasks', icon: ListTodo },
    { key: 'reviews', label: 'Reviews', icon: ClipboardCheck, badge: awaitingReviews.length },
    { key: 'scoreboard', label: 'Scoreboard', icon: Trophy },
    { key: 'ml', label: 'ML Prediction', icon: BrainCircuit },
  ]

  const firstName = (user?.name || 'Admin').split(' ')[0]
  const top3 = scoreboard.slice(0, 3)
  const q = globalSearch.trim().toLowerCase()

  const progressRows = submissions.filter(
    (s) =>
      !q ||
      (s.user_name || '').toLowerCase().includes(q) ||
      (s.domain_name || '').toLowerCase().includes(q) ||
      (s.title || '').toLowerCase().includes(q)
  )

  const rightPanel = (
    <>
      <CalendarStrip
        deadlines={submissions.filter((s) => s.status !== 'Completed').map((s) => s.active_deadline)}
      />

      <div>
        <div className="tf-widget-header">
          <h4 className="tf-widget-title">New Access Requests</h4>
          <button type="button" className="tf-link-pill" onClick={() => setTab('requests')}>
            View All
          </button>
        </div>
        {pendingRequests.length === 0 ? (
          <div className="empty-state" style={{ padding: '0.75rem' }}>No pending requests</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            {pendingRequests.slice(0, 5).map((r) => (
              <div className="tf-applicant-item" key={r.id}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                  <Avatar name={r.name} size={34} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {r.name}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                      {r.preferred_domain_name || 'No domain preference'}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.3rem', flexShrink: 0 }}>
                  <button
                    type="button"
                    className="tf-mini-round-btn"
                    style={{ background: 'var(--primary)' }}
                    title="Accept"
                    onClick={() => acceptRequest(r.id, r.preferred_domain)}
                  >
                    <Check size={14} />
                  </button>
                  <button
                    type="button"
                    className="tf-mini-round-btn"
                    style={{ background: '#EF4444' }}
                    title="Reject"
                    onClick={() => rejectRequest(r.id)}
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="tf-widget-header">
          <h4 className="tf-widget-title">Top Performers</h4>
          <button type="button" className="tf-link-pill" onClick={() => setTab('scoreboard')}>
            View All
          </button>
        </div>
        {top3.length === 0 ? (
          <div className="empty-state" style={{ padding: '0.75rem' }}>No ranked users yet</div>
        ) : (
          <div className="tf-top3-grid">
            {top3.map((row) => (
              <div className="tf-top3-card" key={row.user_id}>
                <Avatar name={row.name} size={38} />
                <div style={{ fontSize: '0.74rem', fontWeight: 700, marginTop: '0.4rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {row.name.split(' ')[0]}
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--muted)', marginBottom: '0.35rem' }}>
                  {row.domain_name || 'Member'}
                </div>
                <span className="badge badge-info" style={{ fontSize: '0.66rem' }}>
                  {row.total_points} pts
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )

  const handleGlobalSearchSubmit = (val) => {
    const query = (val || '').trim().toLowerCase()
    if (!query) return
    const hasUser = users.some(
      (u) =>
        (u.name || '').toLowerCase().includes(query) ||
        (u.email || '').toLowerCase().includes(query) ||
        (u.domain_name || '').toLowerCase().includes(query) ||
        (u.skills || '').toLowerCase().includes(query)
    )
    if (hasUser) return setTab('users')
    const hasTask = tasks.some(
      (t) =>
        (t.title || '').toLowerCase().includes(query) ||
        (t.domain_name || '').toLowerCase().includes(query) ||
        (t.project_name || '').toLowerCase().includes(query)
    )
    if (hasTask) return setTab('tasks')
    const hasDomain = domains.some((d) => (d.name || '').toLowerCase().includes(query))
    if (hasDomain) return setTab('domains')
    const hasProject = projects.some((p) => (p.name || '').toLowerCase().includes(query))
    if (hasProject) return setTab('projects')
    setTab('users')
  }

  return (
    <AppShell
      menuItems={menuItems}
      activeKey={tab}
      onSelectMenu={setTab}
      searchValue={globalSearch}
      onSearchChange={setGlobalSearch}
      onSearchSubmit={handleGlobalSearchSubmit}
      searchPlaceholder="Search users, domains, or tasks..."
      notifCount={pendingRequests.length + awaitingReviews.length}
      topAction={
        <button type="button" className="btn" onClick={() => setTab('tasks')}>
          <Plus size={16} /> Add New
        </button>
      }
      rightPanel={rightPanel}
    >
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {loading ? (
        <div className="tf-card empty-state">Loading dashboard...</div>
      ) : (
        <>
          {/* ---------- DASHBOARD OVERVIEW ---------- */}
          {tab === 'dashboard' && (
            <>
              <div className="tf-banner">
                <div className="tf-banner-content">
                  <h1>Good Morning, {firstName}</h1>
                  <p>
                    You have <strong>{pendingRequests.length}</strong> pending access request{pendingRequests.length === 1 ? '' : 's'} and{' '}
                    <strong>{awaitingReviews.length}</strong> submission{awaitingReviews.length === 1 ? '' : 's'} awaiting review.
                  </p>
                  <button type="button" className="tf-banner-btn" onClick={() => setTab('reviews')}>
                    Review
                  </button>
                </div>
                <BannerIllustration />
              </div>

              <div className="tf-section-header">
                <h3 className="tf-section-title">Active Domains</h3>
                <button type="button" className="btn btn-sm" onClick={() => setTab('domains')}>
                  View All
                </button>
              </div>
              {domains.length === 0 ? (
                <div className="tf-card empty-state" style={{ marginBottom: '1.5rem' }}>No domains created yet.</div>
              ) : (
                <div className="tf-domain-grid">
                  {domains.map((d, idx) => {
                    const Icon = DOMAIN_ICONS[idx % DOMAIN_ICONS.length]
                    const count = users.filter((u) => u.domain === d.id).length
                    return (
                      <div key={d.id} className="tf-domain-card" onClick={() => setTab('users')}>
                        <div className="tf-domain-tile" style={{ background: DOMAIN_COLORS[idx % DOMAIN_COLORS.length] }}>
                          <Icon size={21} />
                        </div>
                        <div className="tf-domain-name">{d.name}</div>
                        <div className="tf-domain-count">({count} {count === 1 ? 'User' : 'Users'})</div>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="tf-section-header">
                <h3 className="tf-section-title">Task Progress</h3>
                <button type="button" className="btn btn-sm" onClick={() => setTab('reviews')}>
                  View All
                </button>
              </div>
              <div className="tf-table-wrap">
                {progressRows.length === 0 ? (
                  <div className="empty-state">No active or completed tasks yet.</div>
                ) : (
                  <table className="tf-table">
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Domain</th>
                        <th>Task</th>
                        <th>Status</th>
                        <th style={{ width: 44 }} />
                      </tr>
                    </thead>
                    <tbody>
                      {progressRows.slice(0, 8).map((row) => {
                        const isSelected = selectedRowId === row.id
                        return (
                          <tr
                            key={row.id}
                            className={isSelected ? 'tf-row-selected' : ''}
                            style={{ cursor: 'pointer' }}
                            onClick={() => setSelectedRowId(isSelected ? null : row.id)}
                          >
                            <td><strong>{row.user_name}</strong></td>
                            <td>{row.domain_name}</td>
                            <td>{row.title}</td>
                            <td>
                              <span className="tf-status-pill">
                                <span
                                  className="tf-status-dot"
                                  style={{ background: STATUS_DOT_COLOR[row.status] || '#9A9DB5' }}
                                />
                                {row.status}
                              </span>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="tf-icon-btn"
                                style={isSelected ? { color: '#fff' } : undefined}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setTab('reviews')
                                }}
                                title="Open in Reviews"
                              >
                                <MoreVertical size={16} />
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}

          {/* ---------- ACCESS REQUESTS & USERS ---------- */}
          {(tab === 'requests' || tab === 'users') && (
            <>
              <div className="tf-section-header">
                <h3 className="tf-section-title">{tab === 'requests' ? 'Access Requests' : 'Team Users'}</h3>
              </div>
              <div className="tf-table-wrap">
                <table className="tf-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Preferred</th>
                      <th>Skills</th>
                      <th>Status</th>
                      <th>Domain / Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests
                      .filter((r) => (tab === 'users' ? r.status === 'ACCEPTED' : r.status !== 'ACCEPTED'))
                      .filter(
                        (r) =>
                          !q ||
                          (r.name || '').toLowerCase().includes(q) ||
                          (r.email || '').toLowerCase().includes(q) ||
                          (r.domain_name || '').toLowerCase().includes(q) ||
                          (r.preferred_domain_name || '').toLowerCase().includes(q) ||
                          (r.skills || '').toLowerCase().includes(q)
                      )
                      .map((r) => (
                        <tr key={r.id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                              <Avatar name={r.name} size={30} />
                              <strong>{r.name}</strong>
                            </div>
                          </td>
                          <td>{r.email}</td>
                          <td>{r.preferred_domain_name || '—'}</td>
                          <td>{r.skills || '—'}</td>
                          <td><span className="badge badge-muted">{r.status}</span></td>
                          <td>
                            {r.status === 'PENDING' ? (
                              <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                <select
                                  className="form-control"
                                  style={{ width: 130, padding: '0.3rem 0.5rem' }}
                                  value={assignDomainMap[r.id] || r.preferred_domain || domains[0]?.id || ''}
                                  onChange={(e) => setAssignDomainMap({ ...assignDomainMap, [r.id]: e.target.value })}
                                >
                                  {domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                                </select>
                                <button className="btn btn-success btn-sm" onClick={() => acceptRequest(r.id, r.preferred_domain)}>
                                  Accept
                                </button>
                                <button className="btn btn-danger btn-sm" onClick={() => rejectRequest(r.id)}>
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                {r.status === 'ACCEPTED' ? (
                                  <select
                                    className="form-control"
                                    style={{ width: 130, padding: '0.3rem 0.5rem' }}
                                    value={r.domain || ''}
                                    onChange={(e) => changeUserDomain(r.id, e.target.value)}
                                  >
                                    {domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                                  </select>
                                ) : (
                                  <span className="badge badge-info">{r.domain_name || '—'}</span>
                                )}
                                {r.status === 'ACCEPTED' && (
                                  <button className="btn btn-sm" onClick={() => promoteUser(r.id, r.name)}>
                                    Make Admin
                                  </button>
                                )}
                                <button className="btn btn-danger btn-sm" onClick={() => removeUser(r.id, r.name)}>
                                  Remove
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ---------- DOMAINS ---------- */}
          {tab === 'domains' && (
            <div className="grid-2">
              <div className="tf-card">
                <h3 style={{ marginTop: 0 }}>Create Domain</h3>
                <form onSubmit={createDomain}>
                  <div className="form-group">
                    <label>Domain Name</label>
                    <input className="form-control" placeholder="e.g. AI/ML" value={newDomain.name} onChange={(e) => setNewDomain({ ...newDomain, name: e.target.value })} required />
                  </div>
                  <div className="form-group">
                    <label>Description</label>
                    <input className="form-control" placeholder="Short description" value={newDomain.description} onChange={(e) => setNewDomain({ ...newDomain, description: e.target.value })} />
                  </div>
                  <button className="btn">Add Domain</button>
                </form>
              </div>
              <div className="tf-card">
                <h3 style={{ marginTop: 0 }}>All Domains ({domains.length})</h3>
                {domains.length === 0 ? (
                  <div className="empty-state">No domains yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    {domains
                      .filter(
                        (d) =>
                          !q ||
                          (d.name || '').toLowerCase().includes(q) ||
                          (d.description || '').toLowerCase().includes(q)
                      )
                      .map((d) => (
                      <div key={d.id} style={{ padding: '0.65rem 0.85rem', background: 'var(--surface)', borderRadius: 10 }}>
                        <div style={{ fontWeight: 700 }}>{d.name}</div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>{d.description || 'No description'}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ---------- PROJECTS ---------- */}
          {tab === 'projects' && (
            <div className="grid-2">
              <div className="tf-card">
                <h3 style={{ marginTop: 0 }}>Create Project</h3>
                <form onSubmit={createProject}>
                  <div className="form-group">
                    <label>Project Name</label>
                    <input className="form-control" placeholder="e.g. Internship Portal v2" value={newProject.name} onChange={(e) => setNewProject({ ...newProject, name: e.target.value })} required />
                  </div>
                  <div className="form-group">
                    <label>Description</label>
                    <input className="form-control" placeholder="Short description" value={newProject.description} onChange={(e) => setNewProject({ ...newProject, description: e.target.value })} />
                  </div>
                  <button className="btn">Add Project</button>
                </form>
              </div>
              <div className="tf-card">
                <h3 style={{ marginTop: 0 }}>All Projects ({projects.length})</h3>
                {projects.length === 0 ? (
                  <div className="empty-state">No projects yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    {projects
                      .filter(
                        (p) =>
                          !q ||
                          (p.name || '').toLowerCase().includes(q) ||
                          (p.description || '').toLowerCase().includes(q)
                      )
                      .map((p) => (
                      <div key={p.id} style={{ padding: '0.65rem 0.85rem', background: 'var(--surface)', borderRadius: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontWeight: 700 }}>{p.name}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>{p.description || 'No description'}</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
                          <span className="badge badge-info">{p.task_count} tasks</span>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => deleteProject(p.id, p.name)}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ---------- TASKS ---------- */}
          {tab === 'tasks' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="tf-card">
                <h3 style={{ marginTop: 0 }}>Create Task</h3>
                <form onSubmit={createTask}>
                  <div className="grid-2">
                    <div className="form-group">
                      <label>Task Title</label>
                      <input className="form-control" placeholder="e.g. Build Login Page" value={newTask.title} onChange={(e) => setNewTask({ ...newTask, title: e.target.value })} required />
                    </div>
                    <div className="form-group">
                      <label>Allowed Duration (hours)</label>
                      <input type="number" step="0.5" min="0.5" className="form-control" value={newTask.allowed_duration_hours} onChange={(e) => setNewTask({ ...newTask, allowed_duration_hours: e.target.value })} required />
                    </div>
                  </div>
                  <div className="form-group">
                    <label>Description</label>
                    <textarea className="form-control" rows={2} placeholder="Describe what the user needs to build" value={newTask.description} onChange={(e) => setNewTask({ ...newTask, description: e.target.value })} required />
                  </div>
                  <div className="grid-2" style={{ gap: '0.7rem' }}>
                    <div className="form-group">
                      <label>Project</label>
                      <select className="form-control" value={newTask.project} onChange={(e) => setNewTask({ ...newTask, project: e.target.value })} required>
                        <option value="">Select Project</option>
                        {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Domain</label>
                      <select className="form-control" value={newTask.domain} onChange={(e) => setNewTask({ ...newTask, domain: e.target.value })} required>
                        <option value="">Select Domain</option>
                        {domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Priority</label>
                      <select className="form-control" value={newTask.priority} onChange={(e) => setNewTask({ ...newTask, priority: e.target.value })}>
                        <option>Low</option><option>Medium</option><option>High</option><option>Urgent</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Difficulty (Base Points)</label>
                      <select className="form-control" value={newTask.difficulty} onChange={(e) => setNewTask({ ...newTask, difficulty: e.target.value })}>
                        <option value="Easy">Easy (50 pts)</option>
                        <option value="Medium">Medium (100 pts)</option>
                        <option value="Hard">Hard (200 pts)</option>
                      </select>
                    </div>
                  </div>
                  <button className="btn">Create Task</button>
                </form>
              </div>

              <div className="tf-table-wrap">
                <div style={{ padding: '1rem 1rem 0' }}>
                  <h3 className="tf-section-title">Created Tasks ({tasks.length})</h3>
                </div>
                {tasks.length === 0 ? (
                  <div className="empty-state">No tasks created yet.</div>
                ) : (
                  <table className="tf-table">
                    <thead>
                      <tr>
                        <th>Title</th>
                        <th>Project</th>
                        <th>Domain</th>
                        <th>Priority</th>
                        <th>Difficulty</th>
                        <th>Base Points</th>
                        <th>Allowed Duration</th>
                        <th>Assigned By</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tasks
                        .filter(
                          (t) =>
                            !q ||
                            (t.title || '').toLowerCase().includes(q) ||
                            (t.project_name || '').toLowerCase().includes(q) ||
                            (t.domain_name || '').toLowerCase().includes(q) ||
                            (t.created_by_name || '').toLowerCase().includes(q)
                        )
                        .map((t) => (
                        <tr key={t.id}>
                          <td><strong>{t.title}</strong></td>
                          <td>{t.project_name}</td>
                          <td><span className="badge badge-info">{t.domain_name}</span></td>
                          <td><span className="badge badge-muted">{t.priority}</span></td>
                          <td>{diffBadge(t.difficulty)}</td>
                          <td>{t.base_points} pts</td>
                          <td>{t.allowed_duration_hours}h</td>
                          <td>{t.created_by_name || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* ---------- REVIEWS (KANBAN) ---------- */}
          {tab === 'reviews' && (
            <>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '1rem', maxWidth: 420 }}>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search by user name or email..."
                  value={reviewSearch}
                  onChange={(e) => setReviewSearch(e.target.value)}
                />
                {reviewSearch && (
                  <button className="btn btn-secondary btn-sm" onClick={() => setReviewSearch('')}>
                    Clear
                  </button>
                )}
              </div>
              <DndContext sensors={sensors} onDragEnd={handleAdminDragEnd}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(240px, 1fr))', gap: '1rem', overflowX: 'auto' }}>
                  {['Submitted', 'Changes Requested', 'Completed'].map((col) => {
                    const rq = reviewSearch.trim().toLowerCase()
                    const items = submissions.filter(
                      (s) =>
                        s.status === col &&
                        (!rq ||
                          (s.user_name || '').toLowerCase().includes(rq) ||
                          (s.user_email || '').toLowerCase().includes(rq))
                    )
                    return (
                      <DropCol key={col} id={col} title={col} count={items.length}>
                        {items.length === 0 ? (
                          <div className="empty-state">No tasks</div>
                        ) : (
                          items.map((ut) => (
                            <AdminSubCard
                              key={ut.id}
                              ut={ut}
                              onApprove={approveTask}
                              onOpenChanges={setRevModalTask}
                            />
                          ))
                        )}
                      </DropCol>
                    )
                  })}
                </div>
              </DndContext>
            </>
          )}

          {/* ---------- SCOREBOARD ---------- */}
          {tab === 'scoreboard' && (
            <div className="tf-table-wrap">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem' }}>
                <h3 className="tf-section-title">Scoreboard</h3>
                <select
                  className="form-control"
                  style={{ width: 200 }}
                  value={domainFilter}
                  onChange={(e) => setDomainFilter(e.target.value)}
                >
                  <option value="">All Domains</option>
                  {domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <table className="tf-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Name</th>
                    <th>Domain</th>
                    <th>Total Points</th>
                    <th>Completed</th>
                    <th>On-Time %</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {scoreboard.map((row) => (
                    <tr key={row.user_id}>
                      <td><strong>#{row.rank}</strong></td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <Avatar name={row.name} size={28} />
                          {row.name}
                        </div>
                      </td>
                      <td><span className="badge badge-info">{row.domain_name}</span></td>
                      <td><strong>{row.total_points}</strong></td>
                      <td>{row.tasks_completed}</td>
                      <td>{row.on_time_pct}%</td>
                      <td>
                        <button className="btn btn-secondary btn-sm" onClick={() => setAdjustUser(row)}>
                          Adjust Points
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* ---------- ML PREDICTION ---------- */}
          {tab === 'ml' && (
            <div className="tf-card" style={{ maxWidth: 640 }}>
              <h3 style={{ marginTop: 0 }}>AI/ML Completion Time Predictor</h3>
              <p style={{ color: 'var(--muted)', fontSize: '0.86rem' }}>
                Admin-only estimate using domain, difficulty, priority, allowed duration, description length, and user history.
              </p>
              <div className="grid-2" style={{ marginBottom: '0.85rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>User</label>
                  <select className="form-control" value={mlUser} onChange={(e) => setMlUser(e.target.value)}>
                    <option value="">Select User</option>
                    {users.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.domain_name})</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Task</label>
                  <select className="form-control" value={mlTask} onChange={(e) => setMlTask(e.target.value)}>
                    <option value="">Select Task</option>
                    {tasks.map((t) => <option key={t.id} value={t.id}>{t.title} ({t.difficulty})</option>)}
                  </select>
                </div>
              </div>
              <button className="btn" onClick={runPrediction}>Predict Completion Time</button>

              {mlResult && (
                <div className={`alert ${mlResult.exceeds_allowed_duration ? 'alert-warning' : 'alert-success'}`} style={{ marginTop: '1rem' }}>
                  <div><strong>Predicted Time:</strong> {mlResult.predicted_hours} hours (Allowed: {mlResult.allowed_duration_hours} hours)</div>
                  <div><strong>Model Source:</strong> {mlResult.model_source}</div>
                  {mlResult.exceeds_allowed_duration && (
                    <div style={{ marginTop: '0.3rem', fontWeight: 700 }}>
                      Warning: Predicted completion time exceeds the allowed duration!
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {revModalTask && (
        <div className="modal-backdrop" onClick={() => setRevModalTask(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Request Changes — {revModalTask.title}</h3>
            <form onSubmit={submitRequestChanges}>
              <div className="form-group">
                <label>Comment (required)</label>
                <textarea className="form-control" rows={3} value={revForm.comment} onChange={(e) => setRevForm({ ...revForm, comment: e.target.value })} required />
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label>Revision Difficulty</label>
                  <select className="form-control" value={revForm.revision_difficulty} onChange={(e) => setRevForm({ ...revForm, revision_difficulty: e.target.value })}>
                    <option>Easy</option><option>Medium</option><option>Hard</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Revision Duration (hours)</label>
                  <input type="number" step="0.5" min="0.5" className="form-control" value={revForm.revision_duration_hours} onChange={(e) => setRevForm({ ...revForm, revision_duration_hours: e.target.value })} required />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setRevModalTask(null)}>Cancel</button>
                <button type="submit" className="btn btn-warning">Send Revision Request</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {adjustUser && (
        <div className="modal-backdrop" onClick={() => setAdjustUser(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Adjust Points — {adjustUser.name}</h3>
            <form onSubmit={handleAdjustPoints}>
              <div className="form-group">
                <label>Points Delta (e.g. +10 or -5.5)</label>
                <input type="number" step="0.01" className="form-control" value={adjustForm.delta} onChange={(e) => setAdjustForm({ ...adjustForm, delta: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Reason (required)</label>
                <textarea className="form-control" rows={2} value={adjustForm.reason} onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })} required />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setAdjustUser(null)}>Cancel</button>
                <button type="submit" className="btn">Save Adjustment</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  )
}
