import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/client'
import { MEMBERS, mockFetch, task } from '../test/fixtures'
import type { TaskInput } from '../types'
import { TaskForm } from './TaskForm'

function setup(props: Partial<Parameters<typeof TaskForm>[0]> = {}) {
  mockFetch({ 'GET /api/team-members': () => ({ json: MEMBERS }) })
  const onSubmit = vi.fn<(input: TaskInput) => Promise<void>>().mockResolvedValue()
  render(<TaskForm submitLabel="Save" onSubmit={onSubmit} onCancel={() => {}} {...props} />)
  return { onSubmit }
}

const assigneeSelect = () => screen.getByLabelText('Assignee')

describe('TaskForm assignee field', () => {
  it('creates an unassigned task by default (assignee_id: null)', async () => {
    const { onSubmit } = setup()
    await waitFor(() => expect(assigneeSelect()).toBeEnabled())
    await userEvent.type(screen.getByLabelText(/Title/), 'New task')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ title: 'New task', assignee_id: null }))
  })

  it('submits the chosen assignee', async () => {
    const { onSubmit } = setup()
    await waitFor(() => expect(assigneeSelect()).toBeEnabled())
    await userEvent.type(screen.getByLabelText(/Title/), 'New task')
    await userEvent.selectOptions(assigneeSelect(), '2')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ assignee_id: 2 }))
  })

  it('pre-selects the current assignee when editing and can unassign', async () => {
    const { onSubmit } = setup({ initial: task({ assignee_id: 1, assignee: { id: 1, full_name: 'Ada Lovelace', role: 'Engineer', is_active: true } }) })
    await waitFor(() => expect(assigneeSelect()).toHaveValue('1'))
    await userEvent.selectOptions(assigneeSelect(), '')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ assignee_id: null }))
  })

  it('shows a server-side assignee error next to the field', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new ApiError(422, 'Please fix the highlighted fields.', { assignee_id: 'Team member with id 9 does not exist' }))
    setup({ onSubmit })
    await waitFor(() => expect(assigneeSelect()).toBeEnabled())
    await userEvent.type(screen.getByLabelText(/Title/), 'New task')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Team member with id 9 does not exist')).toBeInTheDocument()
    expect(assigneeSelect()).toHaveAttribute('aria-invalid', 'true')
  })
})
