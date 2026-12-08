import type { TeamMember } from '../types'
import { request } from './client'

export const teamMembersApi = {
  list: (search?: string) =>
    request<TeamMember[]>(`/api/team-members${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  get: (id: number) => request<TeamMember>(`/api/team-members/${id}`),
}
