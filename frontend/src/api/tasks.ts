import type { Paginated, Task, TaskInput, TaskQuery, TaskStats } from '../types'
import { request } from './client'

function toQueryString(query: TaskQuery): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && value !== null && value !== false) params.set(key, String(value))
  }
  const qs = params.toString()
  return qs ? `?${qs}` : ''
}

export const tasksApi = {
  list: (query: TaskQuery = {}) => request<Paginated<Task>>(`/api/tasks${toQueryString(query)}`),
  get: (id: number) => request<Task>(`/api/tasks/${id}`),
  stats: () => request<TaskStats>('/api/tasks/stats'),
  create: (input: TaskInput) => request<Task>('/api/tasks', { method: 'POST', body: JSON.stringify(input) }),
  update: (id: number, input: Partial<TaskInput>) =>
    request<Task>(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
  remove: (id: number) => request<void>(`/api/tasks/${id}`, { method: 'DELETE' }),
  /** Assign or reassign a task to a team member. */
  assign: (id: number, memberId: number) =>
    request<Task>(`/api/tasks/${id}/assignee`, { method: 'PUT', body: JSON.stringify({ member_id: memberId }) }),
  /** Remove the task's assignee (idempotent). */
  unassign: (id: number) => request<Task>(`/api/tasks/${id}/assignee`, { method: 'DELETE' }),
}
