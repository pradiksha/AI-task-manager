import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { MEMBERS } from '../test/fixtures'
import { AssigneeSelect } from './AssigneeSelect'
import { AssigneeChip } from './Avatar'

describe('AssigneeSelect', () => {
  it('lists "Unassigned" plus every member, and emits numeric IDs or null', async () => {
    const onChange = vi.fn()
    render(<AssigneeSelect aria-label="Assignee" members={MEMBERS} value={null} onChange={onChange} />)
    const select = screen.getByRole('combobox', { name: 'Assignee' })

    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Unassigned',
      'Ada Lovelace — Engineer',
      'Alan Turing — Engineer',
      'Grace Hopper — QA (inactive)',
    ])
    expect(select).toHaveValue('')

    await userEvent.selectOptions(select, '2')
    expect(onChange).toHaveBeenLastCalledWith(2)
  })

  it('disables inactive members unless they are the current assignee', () => {
    const { rerender } = render(<AssigneeSelect aria-label="Assignee" members={MEMBERS} value={null} onChange={() => {}} />)
    expect(screen.getByRole('option', { name: /Grace Hopper/ })).toBeDisabled()
    expect(screen.getByRole('option', { name: /Ada Lovelace/ })).toBeEnabled()

    rerender(<AssigneeSelect aria-label="Assignee" members={MEMBERS} value={3} currentAssigneeId={3} onChange={() => {}} />)
    expect(screen.getByRole('option', { name: /Grace Hopper/ })).toBeEnabled()
    expect(screen.getByRole('combobox')).toHaveValue('3')
  })

  it('selecting "Unassigned" emits null', async () => {
    const onChange = vi.fn()
    render(<AssigneeSelect aria-label="Assignee" members={MEMBERS} value={1} onChange={onChange} />)
    await userEvent.selectOptions(screen.getByRole('combobox'), '')
    expect(onChange).toHaveBeenLastCalledWith(null)
  })

  it('is disabled with a loading label while members load', () => {
    render(<AssigneeSelect aria-label="Assignee" members={null} value={null} onChange={() => {}} />)
    expect(screen.getByRole('combobox')).toBeDisabled()
    expect(screen.getByRole('option')).toHaveTextContent('Loading team…')
  })
})

describe('AssigneeChip', () => {
  it('shows "Unassigned" when there is no assignee', () => {
    render(<AssigneeChip assignee={null} />)
    expect(screen.getByText('Unassigned')).toBeInTheDocument()
  })

  it('shows the name and flags inactive members', () => {
    render(<AssigneeChip assignee={{ id: 3, full_name: 'Grace Hopper', role: 'QA', is_active: false }} />)
    expect(screen.getByText('Grace Hopper')).toBeInTheDocument()
    expect(screen.getByText('(inactive)')).toBeInTheDocument()
  })
})
