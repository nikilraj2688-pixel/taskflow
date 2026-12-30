import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DndContext, useDraggable, useDroppable, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import {
  Award,
  CheckCircle2,
  Clock,
  Kanban,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Timer,
  Trophy,
  Users,
} from 'lucide-react'
import api from '../api/client'
import AppShell from '../components/AppShell'
import Avatar from '../components/Avatar'
import BannerIllustration from '../components/BannerIllustration'
import CalendarStrip from '../components/CalendarStrip'
import { useAuth } from '../context/AuthContext'

const STATUSES = ['Queued', 'In Progress', 'Submitted', 'Changes Requested', 'Completed']

const STATUS_DOT_COLOR = {
  Queued: '#9A9DB5',
  'In Progress': '#3B82F6',
  Submitted: '#F59E0B',
  'Changes Requested': '#EF4444',
  Completed: '#10B981',
}

function formatDuration(seconds) {
  if (seconds === null || seconds === undefined) return ''
  const abs = Math.abs(Math.floor(seconds))
  const h = Math.floor(abs / 3600)
  const m = Math.floor((abs % 3600) / 60)
  const s = abs % 60
  const sign = seconds < 0 ? '-' : ''
  return `${sign}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function diffBadge(d) {
  const cls = d === 'Easy' ? 'badge-easy' : d === 'Hard' ? 'badge-hard' : 'badge-medium'
  return <span className={`badge ${cls}`}>{d}</span>
}

function KanbanCard({ task, hasRunning, serverOffsetMs, onStart, onSubmit, onStartRevision, onOpenComments }) {
  const canDrag =
    task.status === 'Queued' ||
    task.status === 'In Progress' ||
    task.status === 'Changes Requested'

  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `task-${task.id}`,
    data: { task },
    disabled: !canDrag,
  })

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.65 : 1,
    cursor: canDrag ? 'grab' : 'default',
  }

  let remainingSec = null
  if (task.status === 'In Progress' && task.active_deadline) {
    const deadlineMs = new Date(task.active_deadline).getTime()
    const nowServerMs = Date.now() + serverOffsetMs
    remainingSec = (deadlineMs - nowServerMs) / 1000
  }

  return (
    <div ref={setNodeRef} style={style} className="kanban-card" {...(canDrag ? { ...listeners, ...attributes } : {})}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.4rem' }}>
        <h4>{task.title}</h4>
        {task.status === 'Queued' && (
          <Lock size={14} color="#9A9DB5" title="Details unlock when started" style={{ flexShrink: 0, marginTop: 2 }} />
        )}
      </div>

      <div className="meta-row">
        {diffBadge(task.difficulty)}
        <span>{task.allowed_duration_hours}h</span>
        {task.status !== 'Queued' && task.priority && (
          <span className="badge badge-muted">{task.priority}</span>
        )}
      </div>

      {task.status !== 'Queued' && (
        <>
          <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginBottom: '0.35rem' }}>
            {task.project_name} &middot; <strong style={{ color: 'var(--text)' }}>{task.points} pts</strong>
          </div>
          {task.description && (
            <p style={{ fontSize: '0.8rem', margin: '0.2rem 0 0.5rem', color: 'var(--text-secondary)' }}>
              {task.description}
            </p>
          )}
          {task.status === 'In Progress' && remainingSec !== null && (
            <div style={{ marginBottom: '0.5rem' }}>
              <span className={`countdown ${remainingSec < 0 ? 'overdue' : ''}`}>
                <Timer size={13} />
                {remainingSec < 0 ? 'Overdue ' : ''}{formatDuration(remainingSec)}
              </span>
            </div>
          )}
          {task.status === 'Changes Requested' && task.revision_difficulty && (
            <div className="alert alert-warning" style={{ padding: '0.4rem 0.6rem', fontSize: '0.76rem', marginBottom: '0.5rem' }}>
              Revision: {task.revision_difficulty} ({task.revision_duration_hours}h)
            </div>
          )}
        </>
      )}

      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
        {task.status === 'Queued' && (
          <button
            className="btn btn-sm"
            disabled={hasRunning}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onStart(task.id)}
          >
            Start
          </button>
        )}
        {task.status === 'In Progress' && (
          <button
            className="btn btn-success btn-sm"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onSubmit(task.id)}
          >
            Submit
          </button>
        )}
        {task.status === 'Changes Requested' && (
          <button
            className="btn btn-warning btn-sm"
            disabled={hasRunning}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onStartRevision(task.id)}
          >
            Start Revision
          </button>
        )}
        {task.status !== 'Queued' && (
          <button
            className="btn btn-secondary btn-sm"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onOpenComments(task)}
          >
            <MessageSquare size={12} /> {task.comments?.length || 0}
          </button>
        )}
      </div>
    </div>
  )
}

function KanbanColumn({ status, children, count }) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <div
      ref={setNodeRef}
      className="kanban-col"
      style={isOver ? { outline: '2px dashed var(--primary)' } : undefined}
    >
      <div className="kanban-col-header">
        <span>{status}</span>
        <span className="badge badge-info">{count}</span>
      </div>
      {children}
    </div>
  )
}

export default function UserDashboardPage() {
  const { user, refreshMe } = useAuth()
  const navigate = useNavigate()
  const [tab, setTab] = useState('dashboard')
  const [search, setSearch] = useState('')
  const [tasks, setTasks] = useState([])
  const [serverOffsetMs, setServerOffsetMs] = useState(0)
  const [myRank, setMyRank] = useState(null)
  const [teamActivity, setTeamActivity] = useState([])
  const [pointsLog, setPointsLog] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeCommentsTask, setActiveCommentsTask] = useState(null)
  const [commentText, setCommentText] = useState('')
  const [, setTick] = useState(0)

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const loadData = useCallback(async () => {
    try {
      setError('')
      const [tasksRes, sbRes, actRes, logRes] = await Promise.all([
        api.get('/tasks/my/'),
        api.get('/scoreboard/'),
        api.get('/team-activity/'),
        api.get('/points-log/'),
      ])
      setTasks(tasksRes.data.tasks || [])
      if (tasksRes.data.server_now) {
        setServerOffsetMs(new Date(tasksRes.data.server_now).getTime() - Date.now())
      }
      const meRow = sbRes.data.find((r) => r.user_id === user?.id)
      if (meRow) setMyRank(meRow)
      setTeamActivity(actRes.data || [])
      setPointsLog(logRes.data || [])
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load tasks.')
    } finally {
      setLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [])

  const activeTask = tasks.find((t) => t.status === 'In Progress')
  const hasRunning = Boolean(activeTask)

  let activeRemainingSec = null
  if (activeTask?.active_deadline) {
    activeRemainingSec = (new Date(activeTask.active_deadline).getTime() - (Date.now() + serverOffsetMs)) / 1000
  }

  const doAction = async (fn) => {
    try {
      setError('')
      await fn()
      await loadData()
      await refreshMe()
    } catch (err) {
      setError(err.response?.data?.detail || 'Action failed.')
    }
  }

  const handleStart = (id) => doAction(() => api.post(`/tasks/${id}/start/`))
  const handleSubmit = (id) => doAction(() => api.post(`/tasks/${id}/submit/`))
  const handleStartRevision = (id) => doAction(() => api.post(`/tasks/${id}/start-revision/`))

  const handleDragEnd = ({ active, over }) => {
    if (!over) return
    const task = active.data.current?.task
    if (!task) return
    const target = over.id
    if (task.status === target) return

    if (task.status === 'Queued' && target === 'In Progress') {
      handleStart(task.id)
    } else if (task.status === 'In Progress' && target === 'Submitted') {
      handleSubmit(task.id)
    } else if (task.status === 'Changes Requested' && target === 'In Progress') {
      handleStartRevision(task.id)
    } else {
      setError(`Invalid move: cannot drag from "${task.status}" to "${target}".`)
    }
  }

  const handleAddComment = async (e) => {
    e.preventDefault()
    if (!commentText.trim() || !activeCommentsTask) return
    try {
      const res = await api.post(`/tasks/${activeCommentsTask.id}/comments/`, { content: commentText })
      setCommentText('')
      const updatedComments = [...(activeCommentsTask.comments || []), res.data]
      setActiveCommentsTask({ ...activeCommentsTask, comments: updatedComments })
      loadData()
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not post comment.')
    }
  }

  const menuItems = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'board', label: 'My Board', icon: Kanban },
    { key: 'team', label: 'Team Activity', icon: Users },
    { key: 'points', label: 'My Points', icon: Award },
  ]

  const firstName = (user?.name || 'there').split(' ')[0]
  const q = search.trim().toLowerCase()
  const filteredTasks = tasks.filter(
    (t) =>
      !q ||
      (t.title || '').toLowerCase().includes(q) ||
      (t.status || '').toLowerCase().includes(q)
  )

  const recentAdminComments = tasks
    .flatMap((t) =>
      (t.comments || [])
        .filter((c) => c.author_role === 'ADMIN')
        .map((c) => ({ ...c, taskTitle: t.title }))
    )
    .slice(0, 4)

  const activePeers = teamActivity.filter((m) => m.user_id !== user?.id && m.current_task).slice(0, 4)

  const rightPanel = (
    <>
      <CalendarStrip
        deadlines={tasks.filter((t) => t.status !== 'Completed').map((t) => t.active_deadline)}
      />

      <div>
        <div className="tf-widget-header">
          <h4 className="tf-widget-title">Recent Admin Comments</h4>
        </div>
        {recentAdminComments.length === 0 ? (
          <div className="empty-state" style={{ padding: '0.75rem' }}>No admin comments yet</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {recentAdminComments.map((c) => (
              <div key={c.id} style={{ padding: '0.6rem 0.7rem', background: 'var(--surface)', borderRadius: 10 }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--primary)' }}>{c.taskTitle}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text)', marginTop: '0.15rem' }}>{c.content}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="tf-widget-header">
          <h4 className="tf-widget-title">Team Right Now</h4>
          <button type="button" className="tf-link-pill" onClick={() => navigate('/team-activity')}>
            View All
          </button>
        </div>
        {activePeers.length === 0 ? (
          <div className="empty-state" style={{ padding: '0.75rem' }}>No teammates currently active</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {activePeers.map((m) => (
              <div className="tf-applicant-item" key={m.user_id}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                  <Avatar name={m.name} size={32} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>{m.name}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {m.current_task.title}
                    </div>
                  </div>
                </div>
                {diffBadge(m.current_task.difficulty)}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )

  return (
    <AppShell
      menuItems={menuItems}
      activeKey={tab}
      onSelectMenu={(key) => {
        if (key === 'team') navigate('/team-activity')
        else setTab(key)
      }}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search your tasks..."
      notifCount={recentAdminComments.length}
      topAction={
        <button type="button" className="btn" onClick={() => setTab('board')}>
          <Kanban size={16} /> Open Board
        </button>
      }
      rightPanel={rightPanel}
    >
      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="tf-card empty-state">Loading your workspace...</div>
      ) : (
        <>
          {/* ---------- DASHBOARD ---------- */}
          {tab === 'dashboard' && (
            <>
              <div className="tf-banner">
                <div className="tf-banner-content">
                  <h1>Good Morning, {firstName}</h1>
                  {activeTask ? (
                    <p>
                      Active task: <strong>{activeTask.title}</strong>
                      {activeRemainingSec !== null && (
                        <>
                          {' '}—{' '}
                          <strong style={{ fontFamily: 'ui-monospace, monospace' }}>
                            {activeRemainingSec < 0 ? 'Overdue ' : ''}{formatDuration(activeRemainingSec)}
                          </strong>{' '}
                          remaining
                        </>
                      )}
                    </p>
                  ) : (
                    <p>No task is running right now. Pick any queued task when you are ready to start.</p>
                  )}
                  <button
                    type="button"
                    className="tf-banner-btn"
                    onClick={() => setTab('board')}
                  >
                    {activeTask ? 'Go to Active Task' : 'Open Kanban Board'}
                  </button>
                </div>
                <BannerIllustration />
              </div>

              <div className="tf-kpi-grid">
                <div className="tf-kpi-card">
                  <div className="tf-kpi-icon" style={{ background: '#EEF0FD', color: '#5066E8' }}>
                    <Award size={20} />
                  </div>
                  <div>
                    <div className="tf-kpi-value">{user?.total_points ?? 0}</div>
                    <div className="tf-kpi-label">Total Points</div>
                  </div>
                </div>
                <div className="tf-kpi-card">
                  <div className="tf-kpi-icon" style={{ background: '#FEF3C7', color: '#D97706' }}>
                    <Trophy size={20} />
                  </div>
                  <div>
                    <div className="tf-kpi-value">{myRank ? `#${myRank.rank}` : '—'}</div>
                    <div className="tf-kpi-label">Rank</div>
                  </div>
                </div>
                <div className="tf-kpi-card">
                  <div className="tf-kpi-icon" style={{ background: '#DCFCE7', color: '#16A34A' }}>
                    <CheckCircle2 size={20} />
                  </div>
                  <div>
                    <div className="tf-kpi-value">{myRank?.tasks_completed ?? 0}</div>
                    <div className="tf-kpi-label">Completed</div>
                  </div>
                </div>
                <div className="tf-kpi-card">
                  <div className="tf-kpi-icon" style={{ background: '#E0F2FE', color: '#0284C7' }}>
                    <Clock size={20} />
                  </div>
                  <div>
                    <div className="tf-kpi-value">{myRank ? `${myRank.on_time_pct}%` : '0%'}</div>
                    <div className="tf-kpi-label">On-Time %</div>
                  </div>
                </div>
              </div>

              <div className="tf-section-header">
                <h3 className="tf-section-title">My Tasks</h3>
                <button type="button" className="btn btn-sm" onClick={() => setTab('board')}>
                  View Board
                </button>
              </div>
              <div className="tf-table-wrap">
                {filteredTasks.length === 0 ? (
                  <div className="empty-state">No tasks in your queue yet.</div>
                ) : (
                  <table className="tf-table">
                    <thead>
                      <tr>
                        <th>Task</th>
                        <th>Difficulty</th>
                        <th>Duration</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTasks.map((t) => (
                        <tr key={t.id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                              {t.status === 'Queued' && <Lock size={14} color="#9A9DB5" />}
                              <strong>{t.title}</strong>
                            </div>
                          </td>
                          <td>{diffBadge(t.difficulty)}</td>
                          <td>{t.allowed_duration_hours}h</td>
                          <td>
                            <span className="tf-status-pill">
                              <span
                                className="tf-status-dot"
                                style={{ background: STATUS_DOT_COLOR[t.status] || '#9A9DB5' }}
                              />
                              {t.status}
                            </span>
                          </td>
                          <td>
                            {t.status === 'Queued' && (
                              <button className="btn btn-sm" disabled={hasRunning} onClick={() => handleStart(t.id)}>
                                Start
                              </button>
                            )}
                            {t.status === 'In Progress' && (
                              <button className="btn btn-success btn-sm" onClick={() => handleSubmit(t.id)}>
                                Submit
                              </button>
                            )}
                            {t.status === 'Changes Requested' && (
                              <button className="btn btn-warning btn-sm" disabled={hasRunning} onClick={() => handleStartRevision(t.id)}>
                                Start Revision
                              </button>
                            )}
                            {(t.status === 'Submitted' || t.status === 'Completed') && (
                              <button className="btn btn-secondary btn-sm" onClick={() => setActiveCommentsTask(t)}>
                                Comments
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}

          {/* ---------- KANBAN BOARD ---------- */}
          {tab === 'board' && (
            <>
              <div className="tf-section-header">
                <div>
                  <h3 className="tf-section-title">My Kanban Board</h3>
                  <p style={{ color: 'var(--muted)', margin: '0.15rem 0 0', fontSize: '0.82rem' }}>
                    Drag Queued → In Progress to start, In Progress → Submitted to submit, or Changes Requested → In Progress to revise.
                  </p>
                </div>
              </div>
              <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
                <div className="kanban-grid">
                  {STATUSES.map((status) => {
                    const colTasks = filteredTasks.filter((t) => t.status === status)
                    return (
                      <KanbanColumn key={status} status={status} count={colTasks.length}>
                        {colTasks.length === 0 ? (
                          <div className="empty-state">No tasks</div>
                        ) : (
                          colTasks.map((t) => (
                            <KanbanCard
                              key={t.id}
                              task={t}
                              hasRunning={hasRunning}
                              serverOffsetMs={serverOffsetMs}
                              onStart={handleStart}
                              onSubmit={handleSubmit}
                              onStartRevision={handleStartRevision}
                              onOpenComments={setActiveCommentsTask}
                            />
                          ))
                        )}
                      </KanbanColumn>
                    )
                  })}
                </div>
              </DndContext>
            </>
          )}

          {/* ---------- MY POINTS ---------- */}
          {tab === 'points' && (
            <div className="tf-table-wrap">
              <div style={{ padding: '1rem' }}>
                <h3 className="tf-section-title">Points History</h3>
              </div>
              {pointsLog.length === 0 ? (
                <div className="empty-state">No points history yet.</div>
              ) : (
                <table className="tf-table">
                  <thead>
                    <tr>
                      <th>Source</th>
                      <th>Task / Reason</th>
                      <th>Change</th>
                      <th>New Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pointsLog.map((log) => (
                      <tr key={log.id}>
                        <td><span className="badge badge-info">{log.source}</span></td>
                        <td>{log.reason}</td>
                        <td style={{ fontWeight: 700, color: log.delta >= 0 ? '#16A34A' : '#DC2626' }}>
                          {log.delta >= 0 ? `+${log.delta}` : log.delta}
                        </td>
                        <td><strong>{log.new_total} pts</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </>
      )}

      {activeCommentsTask && (
        <div className="modal-backdrop" onClick={() => setActiveCommentsTask(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Comments — {activeCommentsTask.title}</h3>
            <div style={{ maxHeight: 280, overflowY: 'auto', marginBottom: '1rem' }}>
              {(activeCommentsTask.comments || []).length === 0 ? (
                <div className="empty-state">No comments yet.</div>
              ) : (
                activeCommentsTask.comments.map((c) => (
                  <div key={c.id} style={{ padding: '0.6rem', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      {c.author_name} <span className="badge badge-muted">{c.author_role}</span>
                    </div>
                    <div style={{ fontSize: '0.88rem', marginTop: '0.2rem' }}>{c.content}</div>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleAddComment}>
              <div className="form-group">
                <textarea
                  className="form-control"
                  rows={2}
                  placeholder="Write a comment..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setActiveCommentsTask(null)}>
                  Close
                </button>
                <button type="submit" className="btn">Post Comment</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  )
}
