import {
  FYTRO_SPECIALIST_AGENTS,
  FYTRO_TOOL_REGISTRY,
  type FytroAgentId,
  type FytroToolId,
} from '@private-voices/shared'
import { searchWithTavily } from './research'

export interface ToolExecutionResult {
  status: 'executed' | 'approval_required' | 'denied' | 'failed'
  output?: unknown
  approvalId?: string
  message: string
}

/**
 * Wraps external web pages or uploaded documents as untrusted data
 * to defend against prompt injection.
 */
export function wrapUntrustedContent(sourceLabel: string, raw: string): string {
  return `<untrusted_content source="${sourceLabel.replace(/"/g, '')}">\n${raw}\n</untrusted_content>`
}

/**
 * Server-side Tool Registry gate:
 * 1. Verifies the calling agent is allowed to use the tool (agents cannot elevate privileges).
 * 2. Checks user-level revocations in `fytro_permissions`.
 * 3. Enforces Level 2 / Level 3 approval gates via `fytro_approvals`.
 * 4. Logs every attempt in `fytro_tool_calls`.
 */
export async function authorizeAndExecuteTool({
  supabase,
  userId,
  agentId,
  toolName,
  args,
  approvalId,
}: {
  supabase: any
  userId: string
  agentId: FytroAgentId
  toolName: FytroToolId
  args: Record<string, any>
  approvalId?: string | null
}): Promise<ToolExecutionResult> {
  const agent = FYTRO_SPECIALIST_AGENTS.find((a) => a.id === agentId)
  const tool = FYTRO_TOOL_REGISTRY[toolName]
  if (!agent || !tool) {
    return { status: 'denied', message: `Unknown agent (${agentId}) or tool (${toolName}).` }
  }

  // 1. Agent capability boundary check
  if (!agent.permittedTools.includes(toolName)) {
    await logToolCall(supabase, userId, agentId, toolName, tool.riskLevel, 'denied', false, args)
    return {
      status: 'denied',
      message: `${agent.name} is not permitted to use ${toolName}.`,
    }
  }

  // 2. User permission revocation check
  const { data: perms } = await supabase
    .from('fytro_permissions')
    .select('target_type, target_id, allowed')
    .eq('user_id', userId)
    .in('target_id', [agentId, toolName])

  const revoked = (perms || []).some((p: any) => p.allowed === false)
  if (revoked) {
    await logToolCall(supabase, userId, agentId, toolName, tool.riskLevel, 'denied', false, args)
    return {
      status: 'denied',
      message: `Access to ${toolName} or ${agent.name} is paused in your Permission Center.`,
    }
  }

  // 3. Enforce Level 2 & Level 3 approval backend-side
  let approvedByUser = false
  if (tool.requiresApproval || tool.riskLevel >= 2) {
    if (approvalId) {
      const { data: approval } = await supabase
        .from('fytro_approvals')
        .select('id, status')
        .eq('id', approvalId)
        .eq('user_id', userId)
        .eq('tool_name', toolName)
        .maybeSingle()
      if (approval?.status === 'approved') {
        approvedByUser = true
      }
    }

    if (!approvedByUser) {
      const { data: createdApproval } = await supabase
        .from('fytro_approvals')
        .insert({
          user_id: userId,
          agent_id: agentId,
          tool_name: toolName,
          risk_level: tool.riskLevel,
          action_summary: `${agent.name} requested ${toolName}: ${JSON.stringify(args).slice(0, 140)}`,
          payload: args,
          status: 'pending',
        })
        .select('id')
        .single()

      await logToolCall(supabase, userId, agentId, toolName, tool.riskLevel, 'blocked_approval', false, args)

      return {
        status: 'approval_required',
        approvalId: createdApproval?.id,
        message: `Approval required (Level ${tool.riskLevel}) in Permission Center before executing ${toolName}.`,
      }
    }
  }

  // 4. Execute sanctioned Level 1 / approved Level 2 tools safely
  try {
    let output: unknown = null
    if (toolName === 'web_search') {
      output = await searchWithTavily(String(args.query || ''))
    } else if (toolName === 'code_execute') {
      // Never execute model-generated code inside the application server
      output = {
        sandboxed: false,
        note: 'Code execution requires an isolated sandbox runner and will never run directly on the application server.',
      }
    } else if (toolName === 'email_draft') {
      output = {
        draft: true,
        to: args.to || '',
        subject: args.subject || '',
        body: args.body || '',
      }
    } else {
      output = { acknowledged: true, toolName, args }
    }

    await logToolCall(supabase, userId, agentId, toolName, tool.riskLevel, 'executed', approvedByUser, args)
    return { status: 'executed', output, message: `${toolName} executed.` }
  } catch (err: any) {
    await logToolCall(supabase, userId, agentId, toolName, tool.riskLevel, 'failed', approvedByUser, args)
    return { status: 'failed', message: err?.message || 'Tool execution failed.' }
  }
}

async function logToolCall(
  supabase: any,
  userId: string,
  agentId: string,
  toolName: string,
  riskLevel: number,
  status: string,
  approvedByUser: boolean,
  args: Record<string, any>
) {
  await supabase
    .from('fytro_tool_calls')
    .insert({
      user_id: userId,
      agent_id: agentId,
      tool_name: toolName,
      risk_level: riskLevel,
      status,
      approved_by_user: approvedByUser,
      arguments_summary: JSON.stringify(args).slice(0, 200),
    })
    .catch(() => {})
}
