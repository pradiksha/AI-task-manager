import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'

import { ApiError } from '../api/client'
import { teamMembersApi } from '../api/teamMembers'
import { ActiveBadge, Avatar } from '../components/Avatar'
import { EmptyState, ErrorState, Spinner } from '../components/Feedback'
import { useAsync } from '../hooks/useAsync'
import { formatDate } from '../lib/format'

export function TeamMemberDetailPage() {
  const { id } = useParams()
  const memberId = Number(id)
  const { data: m, error, loading, reload } = useAsync(() => teamMembersApi.get(memberId), [memberId])

  if (!Number.isInteger(memberId) || memberId < 1 || (error instanceof ApiError && error.status === 404)) {
    return (
      <EmptyState title="Team member not found">
        <Link to="/team" className="text-indigo-600 hover:underline">
          Back to team
        </Link>
      </EmptyState>
    )
  }
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (loading && !m) return <Spinner label="Loading team member…" />
  if (!m) return null

  const rows: [string, ReactNode][] = [
    ["Email", <a key="email" href={`mailto:${m.email}`} className="text-indigo-600 hover:underline">{m.email}</a>],
    ['Phone', m.phone ?? '—'],
    ['Role', m.role],
    ['Department', m.department],
    ['Joined', formatDate(m.joined_on)],
    ["Status", <ActiveBadge key="status" active={m.is_active} />],
  ]

  return (
    <>
      <nav className="mb-4 text-sm">
        <Link to="/team" className="text-slate-500 hover:text-slate-700">
          ← All team members
        </Link>
      </nav>
      <div className="card max-w-3xl overflow-hidden">
        <div className="flex flex-col items-start gap-4 bg-gradient-to-r from-indigo-50 to-white p-6 sm:flex-row sm:items-center">
          <Avatar name={m.full_name} size="lg" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">{m.full_name}</h1>
            <p className="text-slate-600">
              {m.role} · {m.department}
            </p>
          </div>
        </div>
        <dl className="divide-y divide-slate-100 border-t border-slate-100">
          {rows.map(([label, value]) => (
            <div key={label} className="grid grid-cols-1 gap-1 px-6 py-4 sm:grid-cols-3 sm:gap-4">
              <dt className="text-sm font-medium text-slate-500">{label}</dt>
              <dd className="break-words text-sm text-slate-900 sm:col-span-2">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  )
}
