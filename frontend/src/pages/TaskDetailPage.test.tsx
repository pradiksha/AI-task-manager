import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { MEMBERS, mockFetch, task } from '../test/fixtures'
import type { Task } from '../types'
import { TaskDetailPage } from './TaskDetailPage'

const ada = { id: 1, full_name: 'Ada Lovelace', role: 'Engineer', is_active: true }
const alan = { id: 2, full_name: 'Alan Turing', role: 'Engineer', is_active: true }

/** In-memory backend: assignment endpoints mutate `current`, GET returns it. */
function backend(initial: Task, rejectMemberId?: number) {
  let current = initial
  const summaries = { 1: ada, 2: alan } as Record<number, typeof ada>
  return mockFetch({
    'GET /api/team-members': () => ({ json: MEMBERS }),
    'GET /api/tasks/10': () => ({ json: current }),
    'PUT /api/tasks/10/assignee': (body) => {
      const id = (body as { member_id: number }).member_id
      if (id === rejectMemberId) {
        return { status: 422, json: { detail: [{ loc: ['body', 'member_id'], msg: 'Alan Turing is inactive and cannot be assigned' }] } }
      }
      current = { ...current, assignee_id: id, assignee: summaries[id] }
      return { json: current }
    },
    'DELETE /api/tasks/10/assignee': () => {
      current = { ...current, assignee_id: null, assignee: null }
      return { json: current }
    },
  })
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/tasks/10']}>
      <Routes>
        <Route path="/tasks/:id" element={<TaskDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

const details = () => screen.getByRole('heading', { name: 'Details' }).parentElement!
const assigneeSelect = () => screen.getByRole('combobox', { name: 'Assignee' })

describe('TaskDetailPage assignment', () => {
  it('assigns, changes, and unassigns a task', async () => {
    const calls = backend(task())
    renderPage()

    await waitFor(() => expect(assigneeSelect()).toBeEnabled())
    expect(within(details()).getByText('Unassigned')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Unassign' })).not.toBeInTheDocument()

    await userEvent.selectOptions(assigneeSelect(), '1')
    expect(await within(details()).findByText('Ada Lovelace')).toBeInTheDocument()

    await userEvent.selectOptions(assigneeSelect(), '2')
    expect(await within(details()).findByText('Alan Turing')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Unassign' }))
    expect(await within(details()).findByText('Unassigned')).toBeInTheDocument()

    expect(calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.body ? JSON.stringify(c.body) : ''}`.trim())).toEqual([
      'PUT {"member_id":1}',
      'PUT {"member_id":2}',
      'DELETE',
    ])
  })

  it('shows the API validation message and keeps the task unchanged when assignment is rejected', async () => {
    // e.g. Alan was deactivated after the member list loaded
    backend(task(), 2)
    renderPage()
    await waitFor(() => expect(assigneeSelect()).toBeEnabled())

    await userEvent.selectOptions(assigneeSelect(), '2')
    expect(await screen.findByRole('alert')).toHaveTextContent('Alan Turing is inactive and cannot be assigned')
    expect(assigneeSelect()).toHaveValue('')
    expect(within(details()).getByText('Unassigned')).toBeInTheDocument()
  })

  it('keeps an inactive current assignee selectable only until reassigned', async () => {
    backend(task({ assignee_id: 3, assignee: { id: 3, full_name: 'Grace Hopper', role: 'QA', is_active: false } }))
    renderPage()
    await waitFor(() => expect(assigneeSelect()).toHaveValue('3'))
    expect(within(details()).getByText('(inactive)')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Grace Hopper/ })).toBeEnabled()

    await userEvent.selectOptions(assigneeSelect(), '1')
    await waitFor(() => expect(assigneeSelect()).toHaveValue('1'))
    expect(screen.getByRole('option', { name: /Grace Hopper/ })).toBeDisabled()
  })
})
