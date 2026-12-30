import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    const isAdmin = user?.role === 'ADMIN'
    logout()
    navigate(isAdmin ? '/admin/login' : '/login')
  }

  return (
    <nav className="navbar">
      <Link to={user?.role === 'ADMIN' ? '/admin' : '/dashboard'} className="navbar-brand">
        TaskBoard
      </Link>
      {user && (
        <div className="navbar-links">
          {user.role === 'ADMIN' ? (
            <Link to="/admin">Admin Dashboard</Link>
          ) : (
            <Link to="/dashboard">My Board</Link>
          )}
          <Link to="/team-activity">Team Activity</Link>
          <span style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            {user.name} ({user.role === 'ADMIN' ? 'Admin' : user.domain_name || 'User'})
          </span>
          <button className="btn btn-secondary btn-sm" onClick={handleLogout}>
            Logout
          </button>
        </div>
      )}
    </nav>
  )
}
