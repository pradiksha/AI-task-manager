import { Link } from 'react-router-dom'

import { tasksApi } from '../api/tasks'
import { teamMembersApi } from '../api/teamMembers'
import { PriorityBadge, StatusBadge } from '../components/Badges'
import { EmptyState, ErrorState, Spinner } from '../components/Feedback'
import { PageHeader } from '../components/Layout'
import { useAsync } from '../hooks/useAsync'
import { PRIORITY_LABELS, STATUS_LABELS, formatDate, isOverdue } from '../lib/format'
import { TASK_PRIORITIES, TASK_STATUSES, type Task } from '../types'

function StatTile({ label, value, hint, tone = 'default' }: { label: string; value: string | number; hint?: string; tone?: 'default' | 'warning' }) {
  return (
    <div className="card p-5">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className={`mt-2 text-3xl font-semibold tracking-tight ${tone === 'warning' && value ? 'text-red-600' : 'text-slate-900'}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  )
}

/** Single-series horizontal bars: every row is text-labelled, so colour never carries identity. */
function BarList({ title, rows, total }: { title: string; rows: { label: string; value: number }[]; total: number }) {
  return (
    <div className="card p-5">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      <ul className="mt-4 space-y-3">
        {rows.map((row) => {
          const pct = total ? Math.round((row.value / total) * 100) : 0
          return (
            <li key={row.label} className="group" title={`${row.label}: ${row.value} task${row.value === 1 ? '' : 's'} (${pct}%)`}>
              <div className="mb-1 flex justify-between text-sm">
                <span className="text-slate-600">{row.label}</span>
                <span className="font-medium tabular-nums text-slate-900">
                  {row.value} <span className="font-normal text-slate-400">· {pct}%</span>
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100">
                <div className="h-2 rounded-full bg-indigo-500 transition-all group-hover:bg-indigo-600" style={{ width: `${pct}%` }} />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function TaskMiniList({ title, tasks, empty }: { title: string; tasks: Task[]; empty: string }) {
  return (
    <div className="card">
      <h2 className="border-b border-slate-100 px-5 py-4 text-sm font-semibold text-slate-900">{title}</h2>
      {tasks.length === 0 ? (
        <p className="px-5 py-6 text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {tasks.map((t) => (
            <li key={t.id}>
              <Link to={`/tasks/${t.id}`} className="flex flex-col gap-2 px-5 py-3 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{t.title}</p>
                  <p className={`text-xs ${isOverdue(t.due_date, t.status) ? 'font-medium text-red-600' : 'text-slate-500'}`}>
                    Due {formatDate(t.due_date)}
                    {isOverdue(t.due_date, t.status) && ' · Overdue'}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <StatusBadge status={t.status} />
                  <PriorityBadge priority={t.priority} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function DashboardPage() {
  const stats = useAsync(() => tasksApi.stats(), [])
  const upcoming = useAsync(() => tasksApi.list({ sort_by: 'due_date', sort_dir: 'asc', page_size: 100 }), [])
  const recent = useAsync(() => tasksApi.list({ sort_by: 'updated_at', sort_dir: 'desc', page_size: 5 }), [])
  const team = useAsync(() => teamMembersApi.list(), [])

  if (stats.loading && !stats.data) return <Spinner label="Loading dashboard…" />
  if (stats.error) return <ErrorState error={stats.error} onRetry={stats.reload} />
  const s = stats.data!

  const openDue = (upcoming.data?.items ?? []).filter((t) => t.status !== 'DONE' && t.due_date).slice(0, 5)
  const activeMembers = team.data?.filter((m) => m.is_active).length ?? 0

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Overview of task progress across the workspace."
        actions={
          <Link to="/tasks?new=1" className="btn-primary">
            + New task
          </Link>
        }
      />

      {s.total === 0 ? (
        <EmptyState title="No tasks yet">Create your first task to see statistics here.</EmptyState>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
            <StatTile label="Total tasks" value={s.total} hint={`${s.total - s.by_status.DONE} open`} />
            <StatTile label="Completion rate" value={`${s.completion_rate}%`} hint={`${s.by_status.DONE} completed`} />
            <StatTile label="Overdue" value={s.overdue} hint="Past due and not done" tone="warning" />
            <StatTile label="Due in 7 days" value={s.due_this_week} hint="Open tasks due soon" />
            <StatTile label="Unassigned" value={s.unassigned_open} hint="Open tasks with no assignee" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <BarList title="Tasks by status" total={s.total} rows={TASK_STATUSES.map((k) => ({ label: STATUS_LABELS[k], value: s.by_status[k] }))} />
            <BarList title="Tasks by priority" total={s.total} rows={[...TASK_PRIORITIES].reverse().map((k) => ({ label: PRIORITY_LABELS[k], value: s.by_priority[k] }))} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <TaskMiniList title="Upcoming & overdue" tasks={openDue} empty="No open tasks with due dates." />
            <TaskMiniList title="Recently updated" tasks={recent.data?.items ?? []} empty="No recent activity." />
          </div>

          <div className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Team</h2>
              <p className="text-sm text-slate-500">
                {team.data ? `${team.data.length} members · ${activeMembers} active` : 'Loading team…'}
              </p>
            </div>
            <Link to="/team" className="btn-secondary">
              View team
            </Link>
          </div>
        </div>
      )}
    </>
  )
}
