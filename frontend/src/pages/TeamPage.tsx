import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { teamMembersApi } from '../api/teamMembers'
import { ActiveBadge, Avatar } from '../components/Avatar'
import { EmptyState, ErrorState, Spinner } from '../components/Feedback'
import { PageHeader } from '../components/Layout'
import { useAsync } from '../hooks/useAsync'

export function TeamPage() {
  const [input, setInput] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    const id = setTimeout(() => setSearch(input.trim()), 300)
    return () => clearTimeout(id)
  }, [input])

  const { data, error, loading, reload } = useAsync(() => teamMembersApi.list(search || undefined), [search])

  return (
    <>
      <PageHeader title="Team" subtitle={data ? `${data.length} member${data.length === 1 ? '' : 's'}` : undefined} />

      <div className="mb-4 max-w-md">
        <input type="search" className="input" placeholder="Search by name, role, department or email…" value={input} onChange={(e) => setInput(e.target.value)} aria-label="Search team members" />
      </div>

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <Spinner label="Loading team…" />
      ) : data && data.length === 0 ? (
        <EmptyState title="No team members found" />
      ) : (
        <ul className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>
          {data?.map((m) => (
            <li key={m.id}>
              <Link to={`/team/${m.id}`} className="card flex h-full items-start gap-4 p-5 transition hover:border-indigo-300 hover:shadow-md">
                <Avatar name={m.full_name} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate font-semibold text-slate-900">{m.full_name}</p>
                    <ActiveBadge active={m.is_active} />
                  </div>
                  <p className="text-sm text-slate-600">{m.role}</p>
                  <p className="mt-2 text-xs text-slate-500">{m.department}</p>
                  <p className="truncate text-xs text-slate-500">{m.email}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
