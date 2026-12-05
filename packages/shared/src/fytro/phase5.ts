/**
 * Phase 5 — Fytro Ecosystem shared types:
 * Personalized AI profiles, custom agents, user-created skills,
 * shared workflows, and advanced autonomous task management.
 */

export type FytroResponseStyle = 'concise' | 'balanced' | 'detailed'
export type FytroTonePreference = 'warm' | 'direct' | 'analytical' | 'creative'
export type FytroProactiveCadence = 'off' | 'daily' | 'weekly' | 'realtime'
export type FytroTaskPriority = 'low' | 'medium' | 'high' | 'urgent'

export interface FytroProfilePreferences {
  default_intelligence_mode: string
  default_voice: string
  autonomy_level: number
  allow_memory_extraction: boolean
  response_style: FytroResponseStyle
  tone_preference: FytroTonePreference
  proactive_cadence: FytroProactiveCadence
  working_methods: string[]
  auto_briefing_enabled: boolean
}

export interface FytroCustomAgent {
  id: string
  user_id: string
  name: string
  role: string
  instructions: string
  permitted_tools: string[]
  max_steps: number
  risk_level: number
  enabled: boolean
  created_at: string
  updated_at: string
}

export interface FytroCustomSkill {
  id: string
  user_id: string
  name: string
  category: string
  description: string
  instructions: string
  permissions: string[]
  enabled: boolean
  created_at: string
  updated_at: string
}

export interface FytroWorkflowStep {
  id: string
  title: string
  agentId: string
  prompt: string
}

export interface FytroSharedWorkflow {
  id: string
  user_id: string
  title: string
  description: string
  steps: FytroWorkflowStep[]
  visibility: 'private' | 'shared'
  clone_count: number
  source_workflow_id?: string | null
  created_at: string
  updated_at: string
}
