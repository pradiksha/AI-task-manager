import { describe, expect, it } from 'vitest'

import { mockFetch, task } from '../test/fixtures'
import { ApiError } from './client'
import { tasksApi } from './tasks'

describe('tasksApi assignment calls', () => {
  it('assign() PUTs member_id to /assignee', async () => {
    const calls = mockFetch({ 'PUT /api/tasks/10/assignee': () => ({ json: task({ assignee_id: 2 }) }) })
    const result = await tasksApi.assign(10, 2)
    expect(calls).toEqual([{ method: 'PUT', path: '/api/tasks/10/assignee', body: { member_id: 2 } }])
    expect(result.assignee_id).toBe(2)
  })

  it('unassign() DELETEs /assignee', async () => {
    const calls = mockFetch({ 'DELETE /api/tasks/10/assignee': () => ({ json: task() }) })
    const result = await tasksApi.unassign(10)
    expect(calls[0]).toMatchObject({ method: 'DELETE', path: '/api/tasks/10/assignee' })
    expect(result.assignee).toBeNull()
  })

  it('maps assignee validation errors to fieldErrors', async () => {
    mockFetch({
      'PUT /api/tasks/10/assignee': () => ({
        status: 422,
        json: { detail: [{ type: 'invalid_reference', loc: ['body', 'member_id'], msg: 'Grace Hopper is inactive and cannot be assigned' }] },
      }),
    })
    const err = await tasksApi.assign(10, 3).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).fieldErrors).toEqual({ member_id: 'Grace Hopper is inactive and cannot be assigned' })
  })

  it('list() sends assignee filters and omits unassigned=false', async () => {
    const calls = mockFetch({ 'GET /api/tasks': () => ({ json: { items: [], total: 0, page: 1, page_size: 10 } }) })
    await tasksApi.list({ assignee_id: 2 })
    await tasksApi.list({ unassigned: true })
    await tasksApi.list({ unassigned: false })
    expect(calls.map((c) => c.path)).toEqual(['/api/tasks?assignee_id=2', '/api/tasks?unassigned=true', '/api/tasks'])
  })
})
