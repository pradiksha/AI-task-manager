export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'] as const
export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const

export type TaskStatus = (typeof TASK_STATUSES)[number]
export type TaskPriority = (typeof TASK_PRIORITIES)[number]

/** Compact team-member view embedded in task responses. */
export interface AssigneeSummary {
  id: number
  full_name: string
  role: string
  is_active: boolean
}

export interface Task {
  id: number
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  due_date: string | null
  assignee_id: number | null
  assignee: AssigneeSummary | null
  created_at: string
  updated_at: string
}

export interface TaskInput {
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  due_date: string | null
  /** null = unassigned */
  assignee_id: number | null
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface TaskStats {
  total: number
  by_status: Record<TaskStatus, number>
  by_priority: Record<TaskPriority, number>
  overdue: number
  due_this_week: number
  completion_rate: number
  unassigned_open: number
}

export interface TeamMember {
  id: number
  full_name: string
  email: string
  role: string
  department: string
  phone: string | null
  joined_on: string | null
  is_active: boolean
  created_at: string
}

export interface TaskQuery {
  status?: TaskStatus | ''
  priority?: TaskPriority | ''
  search?: string
  sort_by?: string
  sort_dir?: 'asc' | 'desc'
  page?: number
  page_size?: number
  assignee_id?: number
  unassigned?: boolean
}
