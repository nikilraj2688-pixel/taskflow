const COLORS = [
  '#5066E8',
  '#F97316',
  '#10B981',
  '#EC4899',
  '#8B5CF6',
  '#06B6D4',
  '#EAB308',
  '#EF4444',
]

export default function Avatar({ name = '?', size = 36 }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || '?'
  const hash = name.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
  const bg = COLORS[hash % COLORS.length]

  return (
    <span
      className="tf-avatar"
      style={{ width: size, height: size, background: bg, fontSize: Math.round(size * 0.36) }}
      title={name}
    >
      {initials}
    </span>
  )
}
