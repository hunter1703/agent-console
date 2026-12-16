'use client'

/**
 * Agent Schedule Hooks
 *
 * React Query wrappers around the agent schedule REST API, so a screen can list, create, replace
 * and cancel an agent's schedules (POST/PUT/DELETE /v1/agent/{agentId}/schedule...) and keep the
 * list in sync.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  listAgentSchedules,
  scheduleAgent,
  updateAgentSchedule,
  cancelAgentSchedule,
  type AgentSchedule,
} from '@/lib/api/services'
import { queryKeys } from '@/lib/query/client'

/** The agent's schedules, refreshed whenever one is created, replaced or cancelled. */
export function useAgentSchedules(agentId: string) {
  return useQuery({
    queryKey: queryKeys.schedules.list(agentId),
    queryFn: () => listAgentSchedules(agentId),
    enabled: Boolean(agentId),
  })
}

export function useCreateAgentSchedule(agentId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (schedule: AgentSchedule) => scheduleAgent(agentId, schedule),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.schedules.list(agentId) })
    },
  })
}

export function useUpdateAgentSchedule(agentId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (vars: { scheduleId: string; schedule: AgentSchedule }) =>
      updateAgentSchedule(agentId, vars.scheduleId, vars.schedule),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.schedules.list(agentId) })
    },
  })
}

export function useCancelAgentSchedule(agentId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (scheduleId: string) => cancelAgentSchedule(agentId, scheduleId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.schedules.list(agentId) })
    },
  })
}
