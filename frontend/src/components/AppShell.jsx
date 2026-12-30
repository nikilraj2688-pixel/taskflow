import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogOut, Menu, Search, Workflow, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import Avatar from './Avatar'

export default function AppShell({
  menuItems = [],
  activeKey,
  onSelectMenu,
  searchValue = '',
  onSearchChange,
  onSearchSubmit,
  searchPlaceholder = 'Search something...',
  topAction,
  rightPanel,
  notifCount = 0,
  children,
}) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const searchInputRef = useRef(null)

  const handleLogout = () => {
    const isAdmin = user?.role === 'ADMIN'
    logout()
    navigate(isAdmin ? '/admin/login' : '/login')
  }

  return (
    <div className="tf-outer">
      <div className={`tf-shell ${rightPanel ? '' : 'tf-shell-no-right'}`}>
        <div
          className={`tf-drawer-backdrop ${drawerOpen ? 'open' : ''}`}
          onClick={() => setDrawerOpen(false)}
        />

        {/* 1. Left Sidebar */}
        <aside className={`tf-sidebar ${drawerOpen ? 'open' : ''}`}>
          <div className="tf-brand">
            <span className="tf-logo-mark">
              <Workflow size={18} strokeWidth={2.5} />
            </span>
            <span>TaskFlow</span>
            <button
              className="tf-icon-btn tf-mobile-menu-btn"
              style={{ marginLeft: 'auto', boxShadow: 'none' }}
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          </div>

          <nav className="tf-nav">
            {menuItems.map((item) => {
              const Icon = item.icon
              const isActive = activeKey === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`tf-nav-item ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    onSelectMenu?.(item.key)
                    setDrawerOpen(false)
                  }}
                >
                  {Icon && <Icon size={18} strokeWidth={1.85} />}
                  <span>{item.label}</span>
                  {item.badge > 0 && <span className="tf-nav-badge">{item.badge}</span>}
                </button>
              )
            })}
          </nav>

          <div className="tf-sidebar-footer">
            <button type="button" className="tf-nav-item" onClick={handleLogout}>
              <LogOut size={18} strokeWidth={1.85} />
              <span>Logout</span>
            </button>
          </div>
        </aside>

        {/* 2. Center Content */}
        <main className="tf-center">
          <div className="tf-topbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flex: 1 }}>
              <button
                type="button"
                className="tf-mobile-menu-btn"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open menu"
              >
                <Menu size={20} />
              </button>
              {onSearchChange && (
                <form
                  className="tf-search-box"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (onSearchSubmit) onSearchSubmit(searchValue)
                    else searchInputRef.current?.focus()
                  }}
                >
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchValue}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder={searchPlaceholder}
                  />
                  <button
                    type="submit"
                    className="tf-search-icon"
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 4, display: 'inline-flex' }}
                    aria-label="Search"
                  >
                    <Search size={17} />
                  </button>
                </form>
              )}
            </div>
            {topAction}
          </div>

          {children}
        </main>

        {/* 3. Right Panel */}
        {rightPanel && (
          <aside className="tf-right">
            <div className="tf-right-header" style={{ justifyContent: 'flex-end' }}>
              <div className="tf-profile">
                <div>
                  <div className="tf-profile-name">{user?.name || 'User'}</div>
                  <div className="tf-profile-role">
                    {user?.role === 'ADMIN' ? 'Administrator' : user?.domain_name || 'Member'}
                  </div>
                </div>
                <Avatar name={user?.name || 'U'} size={36} />
              </div>
            </div>

            {rightPanel}
          </aside>
        )}
      </div>
    </div>
  )
}
