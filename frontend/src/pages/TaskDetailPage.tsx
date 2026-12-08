import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { ApiError } from '../api/client'
import { tasksApi } from '../api/tasks'
import { teamMembersApi } from '../api/teamMembers'
import { AssigneeSelect } from '../components/AssigneeSelect'
import { AssigneeChip } from '../components/Avatar'
import { PriorityBadge, StatusBadge } from '../components/Badges'
import { EmptyState, ErrorState, Spinner } from '../components/Feedback'
import { ConfirmDialog, Modal } from '../components/Modal'
import { TaskForm } from '../components/TaskForm'
import { useAsync } from '../hooks/useAsync'
import { STATUS_LABELS, formatDate, formatDateTime, isOverdue } from '../lib/format'
import { TASK_STATUSES, type TaskStatus } from '../types'

export function TaskDetailPage() {
  const { id } = useParams()
  const taskId = Number(id)
  const navigate = useNavigate()
  const { data: task, error, loading, reload } = useAsync(() => tasksApi.get(taskId), [taskId])
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const team = useAsync(() => teamMembersApi.list(), [])
  const [assigning, setAssigning] = useState(false)
  const [assignError, setAssignError] = useState<string | null>(null)

  if (!Number.isInteger(taskId) || taskId < 1 || (error instanceof ApiError && error.status === 404)) {
    return (
      <EmptyState title="Task not found">
        <Link to="/tasks" className="text-indigo-600 hover:underline">
          Back to tasks
        </Link>
      </EmptyState>
    )
  }
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (loading && !task) return <Spinner label="Loading task…" />
  if (!task) return null

  const changeStatus = async (status: TaskStatus) => {
    setBusy(true)
    setActionError(null)
    try {
      await tasksApi.update(task.id, { status })
      reload()
    } catch (err) {
      setActionError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  /** Assign, reassign, or (memberId = null) unassign the task. */
  const changeAssignee = async (memberId: number | null) => {
    if (memberId === task.assignee_id) return
    setAssigning(true)
    setAssignError(null)
    try {
      if (memberId === null) await tasksApi.unassign(task.id)
      else await tasksApi.assign(task.id, memberId)
      reload()
    } catch (err) {
      // Prefer the specific validation message (e.g. "X is inactive and cannot be assigned").
      const fieldMessage = err instanceof ApiError ? Object.values(err.fieldErrors)[0] : undefined
      setAssignError(fieldMessage ?? (err as Error).message)
    } finally {
      setAssigning(false)
    }
  }

  const doDelete = async () => {
    setBusy(true)
    try {
      await tasksApi.remove(task.id)
      navigate('/tasks', { replace: true })
    } catch (err) {
      setActionError((err as Error).message)
      setConfirmDelete(false)
      setBusy(false)
    }
  }

  const overdue = isOverdue(task.due_date, task.status)

  return (
    <>
      <nav className="mb-4 text-sm">
        <Link to="/tasks" className="text-slate-500 hover:text-slate-700">
          ← All tasks
        </Link>
      </nav>

      <div className="grid gap-6 lg:grid-cols-3">
        <article className="card p-6 lg:col-span-2">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Task #{task.id}</p>
              <h1 className="mt-1 break-words text-2xl font-semibold text-slate-900">{task.title}</h1>
              <div className="mt-3 flex flex-wrap gap-2">
                <StatusBadge status={task.status} />
                <PriorityBadge priority={task.priority} />
                {overdue && <span className="inline-flex items-center rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-medium text-white">Overdue</span>}
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <button className="btn-secondary" onClick={() => setEditing(true)}>
                Edit
              </button>
              <button className="btn-danger" onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
            </div>
          </div>

          <section className="mt-6 border-t border-slate-100 pt-6">
            <h2 className="text-sm font-semibold text-slate-900">Description</h2>
            {task.description ? (
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{task.description}</p>
            ) : (
              <p className="mt-2 text-sm italic text-slate-400">No description provided.</p>
            )}
          </section>
        </article>

        <aside className="space-y-6">
          <div className="card p-6">
            <h2 className="text-sm font-semibold text-slate-900">Details</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">Assignee</dt>
                <dd className="min-w-0">
                  {task.assignee ? (
                    <Link to={`/team/${task.assignee.id}`} className="hover:underline">
                      <AssigneeChip assignee={task.assignee} />
                    </Link>
                  ) : (
                    <AssigneeChip assignee={null} />
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Due date</dt>
                <dd className={overdue ? 'font-medium text-red-600' : 'text-slate-900'}>{formatDate(task.due_date)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Created</dt>
                <dd className="text-right text-slate-900">{formatDateTime(task.created_at)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Last updated</dt>
                <dd className="text-right text-slate-900">{formatDateTime(task.updated_at)}</dd>
              </div>
            </dl>
          </div>

          <div className="card p-6">
            <h2 className="text-sm font-semibold text-slate-900">Quick status</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {TASK_STATUSES.map((s) => (
                <button
                  key={s}
                  disabled={busy || s === task.status}
                  onClick={() => changeStatus(s)}
                  className={`rounded-lg px-3 py-2 text-sm font-medium ring-1 ring-inset transition disabled:cursor-default ${
                    s === task.status ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {STATUS_LABELS[s]}
                </button>
              ))}
            </div>
            {actionError && <p className="mt-3 text-sm text-red-600">{actionError}</p>}
          </div>
          <div className="card p-6">
            <h2 className="text-sm font-semibold text-slate-900">Assignment</h2>
            <p className="mt-1 text-xs text-slate-500">Assign this task to one team member.</p>
            <div className="mt-3 flex flex-col gap-2">
              <AssigneeSelect
                aria-label="Assignee"
                members={team.error ? [] : team.data}
                value={task.assignee_id}
                currentAssigneeId={task.assignee_id}
                disabled={assigning}
                onChange={changeAssignee}
              />
              {task.assignee_id !== null && (
                <button className="btn-secondary" disabled={assigning} onClick={() => changeAssignee(null)}>
                  {assigning ? 'Saving…' : 'Unassign'}
                </button>
              )}
            </div>
            {assignError && (
              <p role="alert" className="mt-3 text-sm text-red-600">
                {assignError}
              </p>
            )}
            {team.error && <p className="mt-3 text-xs text-amber-700">Couldn’t load team members ({team.error.message}).</p>}
          </div>
        </aside>
      </div>

      <Modal open={editing} title="Edit task" onClose={() => setEditing(false)}>
        <TaskForm
          initial={task}
          submitLabel="Save changes"
          onCancel={() => setEditing(false)}
          onSubmit={async (input) => {
            await tasksApi.update(task.id, input)
            setEditing(false)
            reload()
          }}
        />
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete task"
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={doDelete}
        message={
          <p>
            Are you sure you want to delete <strong className="text-slate-900">{task.title}</strong>? This cannot be undone.
          </p>
        }
      />
    </>
  )
}
