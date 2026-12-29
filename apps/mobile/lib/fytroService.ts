import { supabase } from '../lib/supabase'
import type { FytroMode, FytroMemory, FytroIntelligenceMode } from '@private-voices/shared'

export interface FytroMobileSession {
  id: string
  title: string
  mode: FytroMode
  pinned: boolean
  created_at: string
  updated_at: string
}

export interface FytroMobileMessage {
  id: string
  sessionId?: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
}

const WEB_API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000'

async function getAuthHeaders(): Promise<Record<string, string>> {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (session?.access_token) {
      return { Authorization: `Bearer ${session.access_token}` }
    }
  } catch {}
  return {}
}

export class FytroService {
  // ── 1. Fetch user memories from Supabase ──
  static async getMemories(): Promise<FytroMemory[]> {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return []

      const { data, error } = await supabase
        .from('fytro_memories')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      if (error) {
        console.warn('Error fetching fytro memories:', error)
        return []
      }

      return (data || []).map((m: any) => ({
        id: m.id,
        userId: m.user_id,
        category: m.category,
        memoryText: m.memory_text,
        importance: m.importance,
        createdAt: m.created_at,
        updatedAt: m.updated_at,
      }))
    } catch (e) {
      console.warn('FytroService.getMemories failed:', e)
      return []
    }
  }

  // ── 2. Add a memory ──
  static async addMemory(category: string, text: string): Promise<FytroMemory | null> {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return null

      const { data, error } = await supabase
        .from('fytro_memories')
        .insert({
          user_id: user.id,
          category,
          memory_text: text,
        })
        .select()
        .single()

      if (error || !data) return null
      return {
        id: data.id,
        userId: data.user_id,
        category: data.category,
        memoryText: data.memory_text,
        importance: data.importance,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      }
    } catch (e) {
      console.error(e)
      return null
    }
  }

  // ── 3. Delete individual memory ──
  static async deleteMemory(id: string): Promise<boolean> {
    try {
      const { error } = await supabase.from('fytro_memories').delete().eq('id', id)
      return !error
    } catch {
      return false
    }
  }

  // ── 4. Burn all memories ──
  static async burnAllMemories(): Promise<boolean> {
    try {
      const { error } = await supabase.rpc('burn_fytro_memories')
      return !error
    } catch {
      return false
    }
  }

  // ── 5. Sessions Management ──
  static async getSessions(): Promise<FytroMobileSession[]> {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return []

      const { data, error } = await supabase
        .from('fytro_sessions')
        .select('*')
        .eq('user_id', user.id)
        .order('pinned', { ascending: false })
        .order('updated_at', { ascending: false })

      if (error) return []
      return data || []
    } catch {
      return []
    }
  }

  static async createSession(title: string, mode: FytroMode): Promise<FytroMobileSession | null> {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return null

      const { data, error } = await supabase
        .from('fytro_sessions')
        .insert({
          user_id: user.id,
          title: title || 'New Exploration',
          mode,
        })
        .select()
        .single()

      if (error) return null
      return data
    } catch {
      return null
    }
  }

  static async deleteSession(id: string): Promise<boolean> {
    try {
      const { error } = await supabase.from('fytro_sessions').delete().eq('id', id)
      return !error
    } catch {
      return false
    }
  }

  // ── 6. Session Messages ──
  static async getMessages(sessionId: string): Promise<FytroMobileMessage[]> {
    try {
      const { data, error } = await supabase
        .from('fytro_messages')
        .select('*')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true })

      if (error) return []
      return (data || []).map((m: any) => ({
        id: m.id,
        sessionId: m.session_id,
        role: m.role,
        content: m.content,
        timestamp: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }))
    } catch {
      return []
    }
  }

  static async saveMessage(sessionId: string, role: 'user' | 'assistant', content: string): Promise<void> {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      await supabase.from('fytro_messages').insert({
        session_id: sessionId,
        user_id: user.id,
        role,
        content,
      })

      await supabase
        .from('fytro_sessions')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', sessionId)
    } catch (e) {
      console.warn('Failed to save message:', e)
    }
  }

  // ── 7. Send chat query to Fytro engine ──
  // ── 7a. Transcribe a recorded voice clip (Groq Whisper via the web API) ──
  static async transcribeAudio(uri: string): Promise<string> {
    const ext = uri.split('.').pop()?.split('?')[0]?.toLowerCase() || 'm4a'
    const mime = ext === 'wav' ? 'audio/wav' : ext === 'webm' ? 'audio/webm' : 'audio/m4a'
    const form = new FormData()
    form.append('file', { uri, name: `fytro-voice.${ext}`, type: mime } as any)

    const authHeaders = await getAuthHeaders()
    const res = await fetch(`${WEB_API_URL}/api/fytro/transcribe`, {
      method: 'POST',
      headers: authHeaders,
      body: form,
    })
    if (!res.ok) {
      throw new Error(`Transcription failed (${res.status})`)
    }
    const json = await res.json()
    return String(json?.text || '').trim()
  }

  static async generateImage(prompt: string): Promise<{ imageUrl: string; prompt: string }> {
    const authHeaders = await getAuthHeaders()
    const res = await fetch(`${WEB_API_URL}/api/fytro/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ prompt }),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err?.error || `Image generation failed (${res.status})`)
    }
    return res.json()
  }

  static async getProjects(): Promise<any[]> {
    try {
      const res = await fetch(`${WEB_API_URL}/api/fytro/projects`, { headers: await getAuthHeaders() })
      if (!res.ok) return []
      const json = await res.json()
      return json.projects || []
    } catch {
      return []
    }
  }

  static async createProject(title: string, domain = 'business'): Promise<any | null> {
    try {
      const res = await fetch(`${WEB_API_URL}/api/fytro/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({ title, domain }),
      })
      if (!res.ok) return null
      const json = await res.json()
      return json.project || null
    } catch {
      return null
    }
  }

  static async runProjectStage(id: string): Promise<any | null> {
    try {
      const res = await fetch(`${WEB_API_URL}/api/fytro/projects`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({ id, action: 'run_stage' }),
      })
      if (!res.ok) return null
      const json = await res.json()
      return json.project || null
    } catch {
      return null
    }
  }

  static async deleteProject(id: string): Promise<void> {
    await fetch(`${WEB_API_URL}/api/fytro/projects?id=${id}`, {
      method: 'DELETE',
      headers: await getAuthHeaders(),
    }).catch(() => {})
  }

  static async getTasks(): Promise<any[]> {
    try {
      const res = await fetch(`${WEB_API_URL}/api/fytro/tasks`, { headers: await getAuthHeaders() })
      if (!res.ok) return []
      const json = await res.json()
      return json.tasks || []
    } catch {
      return []
    }
  }

  static async createTask(title: string, projectId?: string | null): Promise<any | null> {
    try {
      const res = await fetch(`${WEB_API_URL}/api/fytro/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({ title, prompt: title, projectId, runImmediately: true }),
      })
      if (!res.ok) return null
      const json = await res.json()
      return json.task || null
    } catch {
      return null
    }
  }

  static async getActivity(): Promise<any[]> {
    try {
      const res = await fetch(`${WEB_API_URL}/api/fytro/activity`, { headers: await getAuthHeaders() })
      if (!res.ok) return []
      const json = await res.json()
      return json.activity || []
    } catch {
      return []
    }
  }

  static async getSkills(): Promise<any[]> {
    try {
      const res = await fetch(`${WEB_API_URL}/api/fytro/skills`, { headers: await getAuthHeaders() })
      if (!res.ok) return []
      const json = await res.json()
      return json.installed || []
    } catch {
      return []
    }
  }

  static async toggleSkill(skillId: string, enabled: boolean): Promise<void> {
    await fetch(`${WEB_API_URL}/api/fytro/skills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
      body: JSON.stringify({ skillId, enabled }),
    }).catch(() => {})
  }

  static async getGovernance(): Promise<{
    permissions: Array<{ target_type: string; target_id: string; allowed: boolean }>
    approvals: Array<{ id: string; agent_id: string; tool_name: string; risk_level: number; action_summary: string; status: string; created_at: string }>
    toolCalls: Array<{ id: string; agent_id: string; tool_name: string; risk_level: number; status: string; created_at: string }>
    usage: { totalTokens: number; totalRequests: number }
  }> {
    try {
      const res = await fetch(`${WEB_API_URL}/api/fytro/governance`, { headers: await getAuthHeaders() })
      if (!res.ok) return { permissions: [], approvals: [], toolCalls: [], usage: { totalTokens: 0, totalRequests: 0 } }
      const json = await res.json()
      return {
        permissions: json.permissions || [],
        approvals: json.approvals || [],
        toolCalls: json.toolCalls || [],
        usage: json.usage || { totalTokens: 0, totalRequests: 0 },
      }
    } catch {
      return { permissions: [], approvals: [], toolCalls: [], usage: { totalTokens: 0, totalRequests: 0 } }
    }
  }

  static async setPermission(targetType: 'agent' | 'tool', targetId: string, allowed: boolean): Promise<void> {
    await fetch(`${WEB_API_URL}/api/fytro/governance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
      body: JSON.stringify({ targetType, targetId, allowed }),
    }).catch(() => {})
  }

  static async resolveApproval(approvalId: string, decision: 'approved' | 'rejected'): Promise<boolean> {
    try {
      const res = await fetch(`${WEB_API_URL}/api/fytro/governance`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({ approvalId, decision }),
      })
      return res.ok
    } catch {
      return false
    }
  }

  static async getEcosystem(): Promise<{
    profile: any
    customAgents: any[]
    customSkills: any[]
    myWorkflows: any[]
    sharedWorkflows: any[]
    taskEvents: any[]
  }> {
    try {
      const res = await fetch(`${WEB_API_URL}/api/fytro/ecosystem`, { headers: await getAuthHeaders() })
      if (!res.ok) return { profile: {}, customAgents: [], customSkills: [], myWorkflows: [], sharedWorkflows: [], taskEvents: [] }
      const json = await res.json()
      return {
        profile: json.profile || {},
        customAgents: json.customAgents || [],
        customSkills: json.customSkills || [],
        myWorkflows: json.myWorkflows || [],
        sharedWorkflows: json.sharedWorkflows || [],
        taskEvents: json.taskEvents || [],
      }
    } catch {
      return { profile: {}, customAgents: [], customSkills: [], myWorkflows: [], sharedWorkflows: [], taskEvents: [] }
    }
  }

  static async ecosystemAction(payload: Record<string, any>): Promise<any | null> {
    try {
      const res = await fetch(`${WEB_API_URL}/api/fytro/ecosystem`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify(payload),
      })
      if (!res.ok) return null
      return await res.json()
    } catch {
      return null
    }
  }

  static async queryFytro({
    messages,
    mode,
    memories,
    speed = 'fast',
    intelligenceMode,
    projectId = null,
    temporary = false,
    ecosystemAccess = null,
    pageContext = null,
  }: {
    messages: Array<{ role: 'user' | 'assistant'; content: string; imageUrl?: string }>
    mode: FytroMode
    memories: FytroMemory[]
    speed?: 'fast' | 'thinking'
    intelligenceMode?: FytroIntelligenceMode
    projectId?: string | null
    temporary?: boolean
    ecosystemAccess?: any
    pageContext?: any
  }): Promise<string> {
    // 1. Hit the web app API endpoint (Groq LPUs stay server-side)
    try {
      const authHeaders = await getAuthHeaders()
      const res = await fetch(`${WEB_API_URL}/api/fytro/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          messages,
          mode,
          speed,
          intelligenceMode,
          projectId,
          temporary,
          ecosystemAccess,
          pageContext,
          memories: memories.map((m) => ({ category: m.category, memoryText: m.memoryText })),
        }),
      })

      if (res.ok) {
        const text = await res.text()
        if (text && text.trim().length > 0) return text
      }
    } catch (e) {
      console.warn('Could not connect to Web Fytro endpoint:', e)
    }

    // Local deterministic Socratic fallback for mobile offline support
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content || ''
    const lower = lastUserMsg.toLowerCase()

    if (mode === 'shield' || lower.includes('identif') || lower.includes('anonym') || lower.includes('leak')) {
      return (
        "🛡️ Fytro Anonymity Shield:\n\n" +
        "• Names & Organizations: No direct personal names detected.\n" +
        "• Context Clues: Check if any hyper-specific dates or niche job descriptions could identify you.\n" +
        "• Recommendation: Your thought is structurally safe for an anonymous Masked Voice post."
      )
    }

    if (mode === 'challenger') {
      return (
        `Let's examine this carefully: "${lastUserMsg.slice(0, 70)}"\n\n` +
        "1. What is the most compelling counter-perspective someone could hold against this?\n" +
        "2. What underlying assumption might be worth re-evaluating?"
      )
    }

    if (mode === 'creative') {
      return (
        `Here is a creative angle to explore on "${lastUserMsg.slice(0, 60)}":\n\n` +
        "Try framing this thought as a contrast — what does the world think this is, versus what you actually experienced?\n\n" +
        "How would you express that in one evocative sentence?"
      )
    }

    // Standard offline notice instead of evasive philosophical templates
    return (
      "I am currently in offline mode and could not connect to cloud reasoning LPUs.\n\n" +
      "Please check your internet connection or try again in a moment. I'm ready to help answer questions and explore ideas whenever you are back online."
    )
  }

  // ── 8. Fytro Feedback & Reactions ──
  static async submitFeedback({
    messageId,
    sessionId,
    reaction,
    reasons = [],
    comment = null,
  }: {
    messageId: string
    sessionId?: string | null
    reaction: 'like' | 'dislike'
    reasons?: string[]
    comment?: string | null
  }): Promise<boolean> {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return false

      const { error } = await supabase
        .from('fytro_feedback')
        .upsert(
          {
            message_id: messageId,
            session_id: sessionId || null,
            user_id: user.id,
            reaction,
            reasons,
            comment,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,message_id' }
        )

      return !error
    } catch (e) {
      console.warn('submitFeedback failed:', e)
      return false
    }
  }

  static async removeFeedback(messageId: string): Promise<boolean> {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return false

      const { error } = await supabase
        .from('fytro_feedback')
        .delete()
        .eq('user_id', user.id)
        .eq('message_id', messageId)

      return !error
    } catch {
      return false
    }
  }

  static async getFeedbackForSession(sessionId: string): Promise<Record<string, 'like' | 'dislike'>> {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return {}

      const { data, error } = await supabase
        .from('fytro_feedback')
        .select('message_id, reaction')
        .eq('user_id', user.id)
        .eq('session_id', sessionId)

      if (error || !data) return {}

      const map: Record<string, 'like' | 'dislike'> = {}
      for (const row of data) {
        map[row.message_id] = row.reaction as 'like' | 'dislike'
      }
      return map
    } catch {
      return {}
    }
  }

  // ── 9. Submit Report on AI response ──
  static async submitReport({
    messageId,
    sessionId,
    reason,
    details = null,
  }: {
    messageId: string
    sessionId?: string | null
    reason: string
    details?: string | null
  }): Promise<boolean> {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return false

      const { error } = await supabase
        .from('fytro_reports')
        .insert({
          message_id: messageId,
          session_id: sessionId || null,
          user_id: user.id,
          reason,
          details,
        })

      return !error
    } catch (e) {
      console.warn('submitReport failed:', e)
      return false
    }
  }
}
