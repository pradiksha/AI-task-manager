import { useState, type FormEvent } from 'react'

import { ApiError } from '../api/client'
import { teamMembersApi } from '../api/teamMembers'
import { useAsync } from '../hooks/useAsync'
import { PRIORITY_LABELS, STATUS_LABELS } from '../lib/format'
import { AssigneeSelect } from './AssigneeSelect'
import { TASK_PRIORITIES, TASK_STATUSES, type Task, type TaskInput } from '../types'

interface TaskFormProps {
  initial?: Task | null
  submitLabel: string
  onSubmit: (input: TaskInput) => Promise<void>
  onCancel: () => void
}

type Errors = Partial<Record<keyof TaskInput | 'form', string>>

function validate(input: TaskInput): Errors {
  const errors: Errors = {}
  const title = input.title.trim()
  if (!title) errors.title = 'Title is required.'
  else if (title.length < 3) errors.title = 'Title must be at least 3 characters.'
  else if (title.length > 200) errors.title = 'Title must be at most 200 characters.'
  if ((input.description ?? '').length > 5000) errors.description = 'Description must be at most 5000 characters.'
  return errors
}

export function TaskForm({ initial, submitLabel, onSubmit, onCancel }: TaskFormProps) {
  const [values, setValues] = useState<TaskInput>({
    title: initial?.title ?? '',
    description: initial?.description ?? '',
    status: initial?.status ?? 'TODO',
    priority: initial?.priority ?? 'MEDIUM',
    due_date: initial?.due_date ?? '',
    assignee_id: initial?.assignee_id ?? null,
  })
  const team = useAsync(() => teamMembersApi.list(), [])
  const [errors, setErrors] = useState<Errors>({})
  const [submitting, setSubmitting] = useState(false)

  const set = <K extends keyof TaskInput>(key: K, value: TaskInput[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const clientErrors = validate(values)
    if (Object.keys(clientErrors).length) {
      setErrors(clientErrors)
      return
    }
    setSubmitting(true)
    try {
      await onSubmit({
        ...values,
        title: values.title.trim(),
        description: values.description?.trim() || null,
        due_date: values.due_date || null,
      })
    } catch (err) {
      if (err instanceof ApiError) setErrors({ ...err.fieldErrors, form: err.message })
      else setErrors({ form: 'Unexpected error. Please try again.' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {errors.form && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {errors.form}
        </p>
      )}

      <div>
        <label htmlFor="title" className="label">
          Title <span className="text-red-500">*</span>
        </label>
        <input
          id="title"
          className={`input ${errors.title ? 'input-error' : ''}`}
          value={values.title}
          maxLength={200}
          autoFocus
          placeholder="e.g. Prepare sprint demo"
          onChange={(e) => set('title', e.target.value)}
          aria-invalid={!!errors.title}
        />
        {errors.title && <p className="mt-1 text-xs text-red-600">{errors.title}</p>}
      </div>

      <div>
        <label htmlFor="description" className="label">
          Description
        </label>
        <textarea
          id="description"
          rows={4}
          className={`input resize-y ${errors.description ? 'input-error' : ''}`}
          value={values.description ?? ''}
          maxLength={5000}
          placeholder="Add more detail about this task…"
          onChange={(e) => set('description', e.target.value)}
        />
        {errors.description && <p className="mt-1 text-xs text-red-600">{errors.description}</p>}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="status" className="label">
            Status
          </label>
          <select id="status" className="input" value={values.status} onChange={(e) => set('status', e.target.value as TaskInput['status'])}>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="priority" className="label">
            Priority
          </label>
          <select id="priority" className="input" value={values.priority} onChange={(e) => set('priority', e.target.value as TaskInput['priority'])}>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="due_date" className="label">
            Due date
          </label>
          <input id="due_date" type="date" className={`input ${errors.due_date ? 'input-error' : ''}`} value={values.due_date ?? ''} onChange={(e) => set('due_date', e.target.value)} />
          {errors.due_date && <p className="mt-1 text-xs text-red-600">{errors.due_date}</p>}
        </div>
      </div>

      <div>
        <label htmlFor="assignee_id" className="label">
          Assignee
        </label>
        <AssigneeSelect
          id="assignee_id"
          members={team.error ? [] : team.data}
          value={values.assignee_id}
          currentAssigneeId={initial?.assignee_id ?? null}
          onChange={(id) => set('assignee_id', id)}
          invalid={!!errors.assignee_id}
        />
        {errors.assignee_id && <p className="mt-1 text-xs text-red-600">{errors.assignee_id}</p>}
        {team.error && <p className="mt-1 text-xs text-amber-700">Couldn’t load team members ({team.error.message}).</p>}
      </div>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  )
}
