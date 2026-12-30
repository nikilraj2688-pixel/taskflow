import { useMemo, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function toLocalKey(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export default function CalendarStrip({ deadlines = [] }) {
  const today = useMemo(() => new Date(), [])
  const todayKey = useMemo(() => toLocalKey(today), [today])
  const [offset, setOffset] = useState(0)
  const [selectedKey, setSelectedKey] = useState(todayKey)
  const [expanded, setExpanded] = useState(false)
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())

  const deadlineCounts = useMemo(() => {
    const map = {}
    deadlines.forEach((dl) => {
      if (!dl) return
      const key = toLocalKey(new Date(dl))
      map[key] = (map[key] || 0) + 1
    })
    return map
  }, [deadlines])

  const dates = useMemo(() => {
    const base = new Date()
    base.setHours(0, 0, 0, 0)
    base.setDate(base.getDate() + offset - 2)
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(base)
      d.setDate(base.getDate() + i)
      const key = toLocalKey(d)
      return {
        key,
        dow: DAYS[d.getDay()],
        num: d.getDate(),
        month: MONTHS[d.getMonth()],
        count: deadlineCounts[key] || 0,
        isToday: key === todayKey,
      }
    })
  }, [offset, deadlineCounts, todayKey])

  const monthCells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1)
    const startDow = first.getDay()
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const cells = []
    for (let i = 0; i < startDow; i++) cells.push(null)
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(viewYear, viewMonth, d)
      const key = toLocalKey(dt)
      cells.push({ key, num: d, count: deadlineCounts[key] || 0, isToday: key === todayKey })
    }
    return cells
  }, [viewYear, viewMonth, deadlineCounts, todayKey])

  const shiftMonth = (delta) => {
    const next = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(next.getFullYear())
    setViewMonth(next.getMonth())
  }

  const selectedDateObj = useMemo(() => {
    const [y, m, d] = selectedKey.split('-').map(Number)
    return new Date(y, m - 1, d)
  }, [selectedKey])

  const selectedCount = deadlineCounts[selectedKey] || 0

  return (
    <div>
      <div className="tf-widget-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <h4 className="tf-widget-title">Schedule Calendar</h4>
          <button
            type="button"
            className="tf-icon-btn"
            style={{ width: 24, height: 24 }}
            title={expanded ? 'Previous month' : 'Previous days'}
            onClick={() => (expanded ? shiftMonth(-1) : setOffset((o) => o - 1))}
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            className="tf-icon-btn"
            style={{ width: 24, height: 24 }}
            title={expanded ? 'Next month' : 'Next days'}
            onClick={() => (expanded ? shiftMonth(1) : setOffset((o) => o + 1))}
          >
            <ChevronRight size={14} />
          </button>
        </div>
        <button
          type="button"
          className="tf-link-pill"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
          title={expanded ? 'Collapse calendar' : 'Expand full month'}
          onClick={() => setExpanded((e) => !e)}
        >
          <Calendar size={11} />
          {expanded ? `${MONTHS[viewMonth]} ${viewYear}` : dates[2]?.month}
        </button>
      </div>

      {!expanded ? (
        <div className="tf-calendar-strip">
          {dates.map((d) => {
            const isSelected = d.key === selectedKey
            return (
              <button
                key={d.key}
                type="button"
                className={`tf-cal-day ${isSelected ? 'active' : ''}`}
                style={{ border: d.isToday && !isSelected ? '1px solid var(--primary)' : 'none', fontFamily: 'inherit' }}
                onClick={() => setSelectedKey(d.key)}
              >
                <div className="tf-cal-dow">{d.dow}</div>
                <div className="tf-cal-num">{d.num}</div>
                <div className="tf-cal-dots">
                  {d.count > 0 ? (
                    <>
                      <span style={{ background: isSelected ? '#fff' : '#F59E0B' }} />
                      <span style={{ background: isSelected ? 'rgba(255,255,255,0.75)' : '#5066E8' }} />
                    </>
                  ) : (
                    <span style={{ background: 'transparent' }} />
                  )}
                </div>
              </button>
            )
          })}
        </div>
      ) : (
        <div style={{ background: 'var(--surface)', borderRadius: 12, padding: '0.65rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.2rem', marginBottom: '0.35rem', textAlign: 'center', fontSize: '0.66rem', color: 'var(--muted)', fontWeight: 700 }}>
            {DAYS.map((d) => <div key={d}>{d[0]}</div>)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.2rem' }}>
            {monthCells.map((cell, idx) =>
              cell ? (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => setSelectedKey(cell.key)}
                  style={{
                    border: cell.isToday && cell.key !== selectedKey ? '1px solid var(--primary)' : 'none',
                    borderRadius: 7,
                    padding: '0.32rem 0',
                    background: cell.key === selectedKey ? 'var(--primary)' : 'transparent',
                    color: cell.key === selectedKey ? '#fff' : 'var(--text)',
                    fontSize: '0.76rem',
                    fontWeight: cell.key === selectedKey || cell.isToday ? 700 : 500,
                    cursor: 'pointer',
                    position: 'relative',
                  }}
                >
                  {cell.num}
                  {cell.count > 0 && (
                    <span
                      style={{
                        display: 'block',
                        width: 4,
                        height: 4,
                        borderRadius: '999px',
                        margin: '1px auto 0',
                        background: cell.key === selectedKey ? '#fff' : '#F59E0B',
                      }}
                    />
                  )}
                </button>
              ) : (
                <div key={`e-${idx}`} />
              )
            )}
          </div>
        </div>
      )}

      <div style={{ marginTop: '0.6rem', fontSize: '0.76rem', color: 'var(--muted)', textAlign: 'center' }}>
        {selectedCount > 0
          ? `${selectedCount} deadline${selectedCount === 1 ? '' : 's'} on ${DAYS[selectedDateObj.getDay()]} ${selectedDateObj.getDate()} ${MONTHS[selectedDateObj.getMonth()]}`
          : `No deadlines on ${DAYS[selectedDateObj.getDay()]} ${selectedDateObj.getDate()} ${MONTHS[selectedDateObj.getMonth()]}`}
      </div>
    </div>
  )
}
