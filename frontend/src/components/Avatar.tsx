import { initials } from '../lib/format'
import type { AssigneeSummary } from '../types'

const SIZES = { sm: 'h-6 w-6 text-[10px]', md: 'h-11 w-11 text-sm', lg: 'h-16 w-16 text-xl' }

export function Avatar({ name, size = 'md' }: { name: string; size?: keyof typeof SIZES }) {
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700 ${SIZES[size]}`}>
      {initials(name)}
    </span>
  )
}

export function ActiveBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
        active ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-600 ring-slate-200'
      }`}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      {active ? 'Active' : 'Inactive'}
    </span>
  )
}

/** Small avatar + name for a task's assignee, or a muted "Unassigned" label. */
export function AssigneeChip({ assignee }: { assignee: AssigneeSummary | null }) {
  if (!assignee) {
    return <span className="text-sm italic text-slate-400">Unassigned</span>
  }
  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-sm text-slate-700">
      <Avatar name={assignee.full_name} size="sm" />
      <span className="truncate">{assignee.full_name}</span>
      {!assignee.is_active && <span className="shrink-0 text-xs text-slate-400">(inactive)</span>}
    </span>
  )
}
