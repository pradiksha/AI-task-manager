import type { TeamMember } from '../types'

interface AssigneeSelectProps {
  id?: string
  members: TeamMember[] | null
  /** Selected member ID; null = unassigned. */
  value: number | null
  /** The task's currently saved assignee. They stay selectable even if now inactive. */
  currentAssigneeId?: number | null
  onChange: (memberId: number | null) => void
  disabled?: boolean
  invalid?: boolean
  className?: string
  'aria-label'?: string
}

/**
 * Picker for a task's assignee. Inactive members can't be newly assigned (the API rejects
 * it), so they're shown disabled unless they're already this task's assignee.
 */
export function AssigneeSelect({
  id,
  members,
  value,
  currentAssigneeId = null,
  onChange,
  disabled,
  invalid,
  className = '',
  'aria-label': ariaLabel,
}: AssigneeSelectProps) {
  const loading = members === null
  return (
    <select
      id={id}
      aria-label={ariaLabel}
      className={`input ${invalid ? 'input-error' : ''} ${className}`}
      value={value ?? ''}
      disabled={disabled || loading}
      aria-invalid={invalid || undefined}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
    >
      <option value="">{loading ? 'Loading team…' : 'Unassigned'}</option>
      {members?.map((m) => {
        const blocked = !m.is_active && m.id !== currentAssigneeId
        return (
          <option key={m.id} value={m.id} disabled={blocked}>
            {m.full_name} — {m.role}
            {m.is_active ? '' : ' (inactive)'}
          </option>
        )
      })}
    </select>
  )
}
