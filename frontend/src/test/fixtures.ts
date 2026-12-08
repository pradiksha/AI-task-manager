import type { Task, TeamMember } from '../types'

export function member(overrides: Partial<TeamMember> = {}): TeamMember {
  return {
    id: 1,
    full_name: 'Ada Lovelace',
    email: 'ada@example.com',
    role: 'Engineer',
    department: 'Engineering',
    phone: null,
    joined_on: null,
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

export const MEMBERS: TeamMember[] = [
  member(),
  member({ id: 2, full_name: 'Alan Turing', email: 'alan@example.com' }),
  member({ id: 3, full_name: 'Grace Hopper', email: 'grace@example.com', role: 'QA', is_active: false }),
]

export function task(overrides: Partial<Task> = {}): Task {
  return {
    id: 10,
    title: 'Write tests',
    description: null,
    status: 'TODO',
    priority: 'MEDIUM',
    due_date: null,
    assignee_id: null,
    assignee: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

/** Replace global fetch with a mock that routes by "METHOD path". */
export function mockFetch(routes: Record<string, (body: unknown) => { status?: number; json?: unknown }>) {
  const calls: { method: string; path: string; body: unknown }[] = []
  const fn = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const method = (init.method ?? 'GET').toUpperCase()
    const path = String(input)
    const body = init.body ? JSON.parse(String(init.body)) : undefined
    calls.push({ method, path, body })
    const handler = routes[`${method} ${path.split('?')[0]}`]
    if (!handler) return new Response(JSON.stringify({ detail: `No mock for ${method} ${path}` }), { status: 500 })
    const { status = 200, json } = handler(body)
    return new Response(status === 204 ? null : JSON.stringify(json), { status, headers: { 'Content-Type': 'application/json' } })
  }
  globalThis.fetch = fn as typeof fetch
  return calls
}
