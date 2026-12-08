import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { tasksApi } from '../api/tasks'
import { teamMembersApi } from '../api/teamMembers'
import { AssigneeChip } from '../components/Avatar'
import { PriorityBadge, StatusBadge } from '../components/Badges'
import { EmptyState, ErrorState, Spinner } from '../components/Feedback'
import { PageHeader } from '../components/Layout'
import { ConfirmDialog, Modal } from '../components/Modal'
import { TaskForm } from '../components/TaskForm'
import { useAsync } from '../hooks/useAsync'
import { PRIORITY_LABELS, STATUS_LABELS, formatDate, isOverdue } from '../lib/format'
import { TASK_PRIORITIES, TASK_STATUSES, type Task, type TaskPriority, type TaskStatus } from '../types'

const PAGE_SIZE = 10
const SORT_OPTIONS = [
  { value: 'created_at:desc', label: 'Newest first' },
  { value: 'created_at:asc', label: 'Oldest first' },
  { value: 'due_date:asc', label: 'Due date (soonest)' },
  { value: 'priority:desc', label: 'Priority (highest)' },
  { value: 'title:asc', label: 'Title (A–Z)' },
]

export function TasksPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') ?? '') as TaskStatus | ''
  const priority = (params.get('priority') ?? '') as TaskPriority | ''
  const sort = params.get('sort') ?? 'created_at:desc'
  const page = Math.max(1, Number(params.get('page')) || 1)
  const search = params.get('q') ?? ''
  // '' = any assignee, 'unassigned', or a member ID
  const assignee = params.get('assignee') ?? ''
  const assigneeQuery =
    assignee === 'unassigned' ? { unassigned: true } : Number(assignee) > 0 ? { assignee_id: Number(assignee) } : {}
  const team = useAsync(() => teamMembersApi.list(), [])
  const [searchInput, setSearchInput] = useState(search)

  const [editing, setEditing] = useState<Task | null>(null)
  const [creating, setCreating] = useState(params.get('new') === '1')
  const [deleting, setDeleting] = useState<Task | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const updateParams = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if (!('page' in changes)) next.delete('page')
    setParams(next, { replace: true })
  }

  // Debounce search input into the URL.
  useEffect(() => {
    const id = setTimeout(() => {
      if (searchInput.trim() !== search) updateParams({ q: searchInput.trim() || null })
    }, 300)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput])

  const [sortBy, sortDir] = sort.split(':') as [string, 'asc' | 'desc']
  const { data, error, loading, reload } = useAsync(
    () =>
      tasksApi.list({ status, priority, search, sort_by: sortBy, sort_dir: sortDir, page, page_size: PAGE_SIZE, ...assigneeQuery }),
    [status, priority, search, sort, page, assignee],
  )

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1
  const hasFilters = Boolean(status || priority || search || assignee)

  const closeCreate = () => {
    setCreating(false)
    if (params.get('new')) updateParams({ new: null })
  }

  const confirmDelete = async () => {
    if (!deleting) return
    setDeleteBusy(true)
    setDeleteError(null)
    try {
      await tasksApi.remove(deleting.id)
      setDeleting(null)
      // Step back a page if we just removed the last item on this page.
      if (data && data.items.length === 1 && page > 1) updateParams({ page: String(page - 1) })
      else reload()
    } catch (err) {
      setDeleteError((err as Error).message)
    } finally {
      setDeleteBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Tasks"
        subtitle={data ? `${data.total} task${data.total === 1 ? '' : 's'}${hasFilters ? ' matching filters' : ''}` : undefined}
        actions={
          <button className="btn-primary" onClick={() => setCreating(true)}>
            + New task
          </button>
        }
      />

      {/* Filters */}
      <div className="card mb-4 grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[minmax(12rem,1fr)_auto_auto_auto_auto_auto]">
        <input type="search" className="input sm:col-span-2 lg:col-span-3 xl:col-span-1" placeholder="Search title or description…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} aria-label="Search tasks" />
        <select className="input" value={status} onChange={(e) => updateParams({ status: e.target.value || null })} aria-label="Filter by status">
          <option value="">All statuses</option>
          {TASK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <select className="input" value={priority} onChange={(e) => updateParams({ priority: e.target.value || null })} aria-label="Filter by priority">
          <option value="">All priorities</option>
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>
        <select className="input" value={assignee} onChange={(e) => updateParams({ assignee: e.target.value || null })} aria-label="Filter by assignee">
          <option value="">All assignees</option>
          <option value="unassigned">Unassigned</option>
          {team.data?.map((m) => (
            <option key={m.id} value={m.id}>
              {m.full_name}
              {m.is_active ? '' : ' (inactive)'}
            </option>
          ))}
        </select>
        <select className="input" value={sort} onChange={(e) => updateParams({ sort: e.target.value })} aria-label="Sort tasks">
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <button
          className="btn-secondary"
          disabled={!hasFilters}
          onClick={() => {
            setSearchInput('')
            setParams(new URLSearchParams(), { replace: true })
          }}
        >
          Clear
        </button>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <Spinner label="Loading tasks…" />
      ) : data && data.items.length === 0 ? (
        <EmptyState title={hasFilters ? 'No tasks match your filters' : 'No tasks yet'}>
          {hasFilters ? 'Try adjusting or clearing the filters.' : 'Click “New task” to create one.'}
        </EmptyState>
      ) : data ? (
        <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {/* Wide screens: table */}
          <div className="card relative hidden overflow-x-auto xl:block">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Task</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Priority</th>
                  <th className="px-3 py-3">Assignee</th>
                  <th className="px-3 py-3">Due</th>
                  <th className="px-5 py-3 text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((t) => (
                  <tr key={t.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/tasks/${t.id}`)}>
                    <td className="min-w-[14rem] max-w-sm px-5 py-3">
                      <Link to={`/tasks/${t.id}`} className="font-medium text-slate-900 hover:text-indigo-600" onClick={(e) => e.stopPropagation()}>
                        {t.title}
                      </Link>
                      {t.description && <p className="truncate text-xs text-slate-500">{t.description}</p>}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="px-3 py-3">
                      <PriorityBadge priority={t.priority} />
                    </td>
                    <td className="max-w-[12rem] px-3 py-3">
                      <AssigneeChip assignee={t.assignee} />
                    </td>
                    <td className={`whitespace-nowrap px-3 py-3 ${isOverdue(t.due_date, t.status) ? 'font-medium text-red-600' : 'text-slate-600'}`}>
                      {formatDate(t.due_date)}
                      {isOverdue(t.due_date, t.status) && <span className="ml-1 text-xs">(overdue)</span>}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <button className="rounded-md px-2 py-1 text-sm font-medium text-indigo-600 hover:bg-indigo-50" onClick={() => setEditing(t)}>
                        Edit
                      </button>
                      <button className="ml-1 rounded-md px-2 py-1 text-sm font-medium text-red-600 hover:bg-red-50" onClick={() => setDeleting(t)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Narrower screens: cards */}
          <ul className="grid gap-3 md:grid-cols-2 xl:hidden">
            {data.items.map((t) => (
              <li key={t.id} className="card p-4">
                <Link to={`/tasks/${t.id}`} className="block">
                  <p className="font-medium text-slate-900">{t.title}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <StatusBadge status={t.status} />
                    <PriorityBadge priority={t.priority} />
                  </div>
                  <p className={`mt-2 text-xs ${isOverdue(t.due_date, t.status) ? 'font-medium text-red-600' : 'text-slate-500'}`}>
                    Due {formatDate(t.due_date)}
                    {isOverdue(t.due_date, t.status) && ' · Overdue'}
                  </p>
                  <div className="mt-2">
                    <AssigneeChip assignee={t.assignee} />
                  </div>
                </Link>
                <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                  <button className="btn-secondary flex-1" onClick={() => setEditing(t)}>
                    Edit
                  </button>
                  <button className="btn-secondary flex-1 text-red-600" onClick={() => setDeleting(t)}>
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>

          {/* Pagination */}
          {totalPages > 1 && (
            <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
              <p className="text-slate-500">
                Page {page} of {totalPages}
              </p>
              <div className="flex gap-2">
                <button className="btn-secondary" disabled={page <= 1} onClick={() => updateParams({ page: String(page - 1) })}>
                  Previous
                </button>
                <button className="btn-secondary" disabled={page >= totalPages} onClick={() => updateParams({ page: String(page + 1) })}>
                  Next
                </button>
              </div>
            </nav>
          )}
        </div>
      ) : null}

      <Modal open={creating} title="New task" onClose={closeCreate}>
        <TaskForm
          submitLabel="Create task"
          onCancel={closeCreate}
          onSubmit={async (input) => {
            await tasksApi.create(input)
            closeCreate()
            reload()
          }}
        />
      </Modal>

      <Modal open={!!editing} title="Edit task" onClose={() => setEditing(null)}>
        {editing && (
          <TaskForm
            key={editing.id}
            initial={editing}
            submitLabel="Save changes"
            onCancel={() => setEditing(null)}
            onSubmit={async (input) => {
              await tasksApi.update(editing.id, input)
              setEditing(null)
              reload()
            }}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title="Delete task"
        busy={deleteBusy}
        onCancel={() => {
          setDeleting(null)
          setDeleteError(null)
        }}
        onConfirm={confirmDelete}
        message={
          <>
            <p>
              Are you sure you want to delete <strong className="text-slate-900">{deleting?.title}</strong>? This cannot be undone.
            </p>
            {deleteError && <p className="mt-3 text-red-600">{deleteError}</p>}
          </>
        }
      />
    </>
  )
}
