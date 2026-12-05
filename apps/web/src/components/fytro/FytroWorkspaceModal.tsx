'use client'

import React, { useEffect, useState } from 'react'
import {
  X,
  FolderKanban,
  Bell,
  Clock,
  Blocks,
  Plus,
  Play,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  Activity,
  Sparkles,
  Share2,
  Copy,
} from 'lucide-react'
import {
  FYTRO_SKILLS_CATALOG,
  FYTRO_SPECIALIST_AGENTS,
  FYTRO_TOOL_REGISTRY,
  type FytroSkillDefinition,
  type FytroCustomAgent,
  type FytroCustomSkill,
  type FytroSharedWorkflow,
  type FytroTaskPriority,
} from '@private-voices/shared'

interface FytroWorkspaceModalProps {
  isOpen: boolean
  activeProjectId: string | null
  onSelectProject: (project: any | null) => void
  onClose: () => void
  onActivityCountChange?: (unread: number) => void
}

type TabId = 'activity' | 'projects' | 'tasks' | 'skills' | 'permissions' | 'ecosystem'

export default function FytroWorkspaceModal({
  isOpen,
  activeProjectId,
  onSelectProject,
  onClose,
  onActivityCountChange,
}: FytroWorkspaceModalProps): React.JSX.Element | null {
  const [tab, setTab] = useState<TabId>('projects')
  const [projects, setProjects] = useState<any[]>([])
  const [tasks, setTasks] = useState<any[]>([])
  const [activity, setActivity] = useState<any[]>([])
  const [installedSkills, setInstalledSkills] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(false)

  // New project form
  const [newProjTitle, setNewProjTitle] = useState('')
  const [newProjGoal, setNewProjGoal] = useState('')
  const [newProjDomain, setNewProjDomain] = useState('business')
  const [creatingProj, setCreatingProj] = useState(false)
  const [runningStageId, setRunningStageId] = useState<string | null>(null)

  // New task form
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [newTaskPrompt, setNewTaskPrompt] = useState('')
  const [newTaskSchedule, setNewTaskSchedule] = useState<'once' | 'daily' | 'weekly'>('once')
  const [newTaskPriority, setNewTaskPriority] = useState<FytroTaskPriority>('medium')
  const [newTaskAgent, setNewTaskAgent] = useState('planner')
  const [creatingTask, setCreatingTask] = useState(false)
  const [runningTaskId, setRunningTaskId] = useState<string | null>(null)
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null)
  const [ecosystem, setEcosystem] = useState<{
    profile: any
    customAgents: FytroCustomAgent[]
    customSkills: FytroCustomSkill[]
    myWorkflows: FytroSharedWorkflow[]
    sharedWorkflows: FytroSharedWorkflow[]
    taskEvents: Array<{ id: string; task_id: string; event_type: string; detail: string; created_at: string }>
  }>({
    profile: { response_style: 'balanced', tone_preference: 'warm', proactive_cadence: 'daily', auto_briefing_enabled: true },
    customAgents: [],
    customSkills: [],
    myWorkflows: [],
    sharedWorkflows: [],
    taskEvents: [],
  })
  const [savingProfile, setSavingProfile] = useState(false)
  const [agentName, setAgentName] = useState('')
  const [agentRole, setAgentRole] = useState('')
  const [agentInstructions, setAgentInstructions] = useState('')
  const [skillName, setSkillName] = useState('')
  const [skillDesc, setSkillDesc] = useState('')
  const [wfTitle, setWfTitle] = useState('')
  const [wfPrompt, setWfPrompt] = useState('')
  const [wfAgent, setWfAgent] = useState('researcher')
  const [wfShared, setWfShared] = useState(false)
  const [governance, setGovernance] = useState<{
    permissions: Array<{ target_type: string; target_id: string; allowed: boolean }>
    approvals: Array<{ id: string; agent_id: string; tool_name: string; risk_level: number; action_summary: string; status: string; created_at: string }>
    toolCalls: Array<{ id: string; agent_id: string; tool_name: string; risk_level: number; status: string; created_at: string }>
    usage: { totalTokens: number; totalRequests: number }
  }>({ permissions: [], approvals: [], toolCalls: [], usage: { totalTokens: 0, totalRequests: 0 } })
  const [resolvingApprovalId, setResolvingApprovalId] = useState<string | null>(null)

  const loadAll = async () => {
    setLoading(true)
    try {
      const [pRes, tRes, aRes, sRes, gRes, eRes] = await Promise.all([
        fetch('/api/fytro/projects'),
        fetch('/api/fytro/tasks'),
        fetch('/api/fytro/activity'),
        fetch('/api/fytro/skills'),
        fetch('/api/fytro/governance'),
        fetch('/api/fytro/ecosystem'),
      ])
      const [pData, tData, aData, sData, gData, eData] = await Promise.all([
        pRes.ok ? pRes.json() : { projects: [] },
        tRes.ok ? tRes.json() : { tasks: [] },
        aRes.ok ? aRes.json() : { activity: [] },
        sRes.ok ? sRes.json() : { installed: [] },
        gRes.ok ? gRes.json() : { permissions: [], approvals: [], toolCalls: [], usage: { totalTokens: 0, totalRequests: 0 } },
        eRes.ok ? eRes.json() : { profile: {}, customAgents: [], customSkills: [], myWorkflows: [], sharedWorkflows: [], taskEvents: [] },
      ])
      setProjects(pData.projects || [])
      setTasks(tData.tasks || [])
      const actList = aData.activity || []
      setActivity(actList)
      onActivityCountChange?.(actList.filter((a: any) => !a.is_read).length)

      const map: Record<string, boolean> = {}
      for (const row of sData.installed || []) {
        map[row.skill_id] = !!row.enabled
      }
      setInstalledSkills(map)
      setGovernance({
        permissions: gData.permissions || [],
        approvals: gData.approvals || [],
        toolCalls: gData.toolCalls || [],
        usage: gData.usage || { totalTokens: 0, totalRequests: 0 },
      })
      setEcosystem({
        profile: eData.profile || { response_style: 'balanced', tone_preference: 'warm', proactive_cadence: 'daily', auto_briefing_enabled: true },
        customAgents: eData.customAgents || [],
        customSkills: eData.customSkills || [],
        myWorkflows: eData.myWorkflows || [],
        sharedWorkflows: eData.sharedWorkflows || [],
        taskEvents: eData.taskEvents || [],
      })
    } catch (e) {
      console.warn('Workspace load failed:', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isOpen) loadAll()
  }, [isOpen])

  if (!isOpen) return null

  const pendingApprovals = governance.approvals.filter((a) => a.status === 'pending')

  const isTargetAllowed = (targetType: 'agent' | 'tool', targetId: string) => {
    const found = governance.permissions.find((p) => p.target_type === targetType && p.target_id === targetId)
    return found ? found.allowed : true
  }

  const handleTogglePermission = async (targetType: 'agent' | 'tool', targetId: string) => {
    const next = !isTargetAllowed(targetType, targetId)
    setGovernance((prev) => {
      const filtered = prev.permissions.filter((p) => !(p.target_type === targetType && p.target_id === targetId))
      return { ...prev, permissions: [...filtered, { target_type: targetType, target_id: targetId, allowed: next }] }
    })
    await fetch('/api/fytro/governance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetType, targetId, allowed: next }),
    }).catch(() => {})
  }

  const handleResolveApproval = async (approvalId: string, decision: 'approved' | 'rejected') => {
    setResolvingApprovalId(approvalId)
    try {
      const res = await fetch('/api/fytro/governance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId, decision }),
      })
      if (res.ok) {
        setGovernance((prev) => ({
          ...prev,
          approvals: prev.approvals.map((a) => (a.id === approvalId ? { ...a, status: decision } : a)),
        }))
      }
    } finally {
      setResolvingApprovalId(null)
    }
  }

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newProjTitle.trim() || creatingProj) return
    setCreatingProj(true)
    try {
      const res = await fetch('/api/fytro/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newProjTitle.trim(),
          goal: newProjGoal.trim() || newProjTitle.trim(),
          domain: newProjDomain,
        }),
      })
      const data = await res.json()
      if (data.project) {
        setProjects((prev) => [data.project, ...prev])
        setNewProjTitle('')
        setNewProjGoal('')
      }
    } finally {
      setCreatingProj(false)
    }
  }

  const handleRunStage = async (project: any) => {
    if (runningStageId) return
    setRunningStageId(project.id)
    try {
      const res = await fetch('/api/fytro/projects', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: project.id, action: 'run_stage' }),
      })
      const data = await res.json()
      if (data.project) {
        setProjects((prev) => prev.map((p) => (p.id === project.id ? data.project : p)))
        loadAll()
      }
    } finally {
      setRunningStageId(null)
    }
  }

  const handleDeleteProject = async (id: string) => {
    await fetch(`/api/fytro/projects?id=${id}`, { method: 'DELETE' })
    setProjects((prev) => prev.filter((p) => p.id !== id))
    if (activeProjectId === id) onSelectProject(null)
  }

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTaskTitle.trim() || creatingTask) return
    setCreatingTask(true)
    try {
      const res = await fetch('/api/fytro/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newTaskTitle.trim(),
          prompt: newTaskPrompt.trim() || newTaskTitle.trim(),
          schedule: newTaskSchedule,
          priority: newTaskPriority,
          assignedAgentId: newTaskAgent,
          projectId: activeProjectId,
          runImmediately: true,
        }),
      })
      const data = await res.json()
      if (data.task) {
        setTasks((prev) => [data.task, ...prev])
        setNewTaskTitle('')
        setNewTaskPrompt('')
        loadAll()
      }
    } finally {
      setCreatingTask(false)
    }
  }

  const handleRunTaskNow = async (id: string) => {
    setRunningTaskId(id)
    try {
      const res = await fetch('/api/fytro/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: 'run_now' }),
      })
      const data = await res.json()
      if (data.task) {
        setTasks((prev) => prev.map((t) => (t.id === id ? data.task : t)))
        loadAll()
      }
    } finally {
      setRunningTaskId(null)
    }
  }

  const handleToggleSkill = async (skill: FytroSkillDefinition) => {
    const next = !installedSkills[skill.id]
    setInstalledSkills((prev) => ({ ...prev, [skill.id]: next }))
    await fetch('/api/fytro/skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skillId: skill.id, enabled: next }),
    })
  }

  const handleMarkAllRead = async () => {
    await fetch('/api/fytro/activity', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAllRead: true }),
    })
    setActivity((prev) => prev.map((a) => ({ ...a, is_read: true })))
    onActivityCountChange?.(0)
  }

  const unreadCount = activity.filter((a) => !a.is_read).length

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="w-full max-w-2xl max-h-[88vh] bg-[#0b081a] border border-white/15 rounded-3xl text-white flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">Fytro Intelligence Workspace</h2>
            <p className="text-xs text-white/55">Projects, background tasks, proactive updates &amp; specialist skills</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-white/10 text-white/70">
            <X size={19} />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 pt-3 pb-2 flex items-center gap-2 border-b border-white/10 overflow-x-auto">
          {[
            { id: 'projects' as TabId, label: 'Projects', Icon: FolderKanban },
            { id: 'activity' as TabId, label: `Activity${unreadCount ? ` (${unreadCount})` : ''}`, Icon: Bell },
            { id: 'tasks' as TabId, label: 'Background Tasks', Icon: Clock },
            { id: 'skills' as TabId, label: 'Skills Library', Icon: Blocks },
            { id: 'ecosystem' as TabId, label: 'Ecosystem', Icon: Sparkles },
            { id: 'permissions' as TabId, label: `Permissions${pendingApprovals.length ? ` (${pendingApprovals.length})` : ''}`, Icon: ShieldCheck },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors ${
                tab === id ? 'bg-violet-600 text-white' : 'bg-white/5 text-white/70 hover:bg-white/10'
              }`}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading && projects.length === 0 && tasks.length === 0 ? (
            <div className="py-12 text-center text-white/50 text-sm">
              <Loader2 size={22} className="animate-spin mx-auto mb-2 text-violet-400" />
              Loading workspace...
            </div>
          ) : tab === 'projects' ? (
            <>
              <form onSubmit={handleCreateProject} className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2.5">
                <div className="flex items-center gap-2">
                  <input
                    value={newProjTitle}
                    onChange={(e) => setNewProjTitle(e.target.value)}
                    placeholder="New Project (e.g. Launch my online business)..."
                    className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm placeholder-white/40 focus:outline-none focus:border-violet-500"
                  />
                  <select
                    value={newProjDomain}
                    onChange={(e) => setNewProjDomain(e.target.value)}
                    className="bg-[#141028] border border-white/10 rounded-xl px-2.5 py-2 text-xs"
                  >
                    <option value="business">Business</option>
                    <option value="software">Software</option>
                    <option value="research">Research</option>
                    <option value="education">Education</option>
                    <option value="personal">Personal</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={newProjGoal}
                    onChange={(e) => setNewProjGoal(e.target.value)}
                    placeholder="Goal or key context (optional)..."
                    className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs placeholder-white/40 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!newProjTitle.trim() || creatingProj}
                    className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-xs font-bold flex items-center gap-1"
                  >
                    <Plus size={14} /> Create
                  </button>
                </div>
              </form>

              {projects.length === 0 ? (
                <p className="text-center text-xs text-white/50 py-8">
                  No projects yet. Create one above so Fytro can track stages and continue right where you left off.
                </p>
              ) : (
                <div className="space-y-3">
                  {projects.map((p) => {
                    const isSelected = activeProjectId === p.id
                    const stages = Array.isArray(p.stages) ? p.stages : []
                    return (
                      <div
                        key={p.id}
                        className={`p-4 rounded-2xl border space-y-3 ${
                          isSelected ? 'bg-violet-950/30 border-violet-500/60' : 'bg-white/5 border-white/10'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-bold text-sm">{p.title}</h3>
                              <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-white/10 text-violet-300 font-semibold">
                                {p.domain}
                              </span>
                            </div>
                            <p className="text-xs text-white/60 mt-0.5">{p.goal}</p>
                          </div>
                          <button onClick={() => handleDeleteProject(p.id)} className="text-white/40 hover:text-rose-400">
                            <Trash2 size={14} />
                          </button>
                        </div>

                        {/* 6 Stages */}
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                          {stages.map((st: any) => (
                            <div
                              key={st.id}
                              className={`px-2 py-1.5 rounded-lg text-[10px] font-semibold text-center border ${
                                st.status === 'completed'
                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                  : st.id === p.current_stage
                                  ? 'bg-violet-600/30 border-violet-400/60 text-white'
                                  : 'bg-white/5 border-white/10 text-white/45'
                              }`}
                            >
                              {st.label}
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <button
                            onClick={() => handleRunStage(p)}
                            disabled={runningStageId === p.id}
                            className="px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs font-bold flex items-center gap-1.5"
                          >
                            {runningStageId === p.id ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Play size={13} />
                            )}
                            <span>Run {p.current_stage} stage</span>
                          </button>

                          <button
                            onClick={() => {
                              onSelectProject(isSelected ? null : p)
                              onClose()
                            }}
                            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold flex items-center gap-1.5"
                          >
                            <MessageSquare size={13} />
                            <span>{isSelected ? 'Active in Chat' : 'Chat with Project'}</span>
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          ) : tab === 'activity' ? (
            <>
              {unreadCount > 0 && (
                <div className="flex justify-end">
                  <button onClick={handleMarkAllRead} className="text-xs text-violet-400 hover:underline">
                    Mark all read
                  </button>
                </div>
              )}
              {activity.length === 0 ? (
                <p className="text-center text-xs text-white/50 py-10">
                  No background activity yet. Run a project stage or background task to see proactive updates here.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {activity.map((a) => (
                    <div
                      key={a.id}
                      className={`p-3.5 rounded-2xl border ${
                        a.is_read ? 'bg-white/5 border-white/10' : 'bg-violet-950/35 border-violet-500/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-violet-300">{a.title}</span>
                        <span className="text-[11px] text-white/45">
                          {new Date(a.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-xs text-white/80 mt-1 leading-relaxed">{a.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : tab === 'tasks' ? (
            <>
              <form onSubmit={handleCreateTask} className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2.5">
                <div className="flex items-center gap-2">
                  <input
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Assign background task (e.g. Research 5 competitors)..."
                    className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm placeholder-white/40 focus:outline-none"
                  />
                  <select
                    value={newTaskSchedule}
                    onChange={(e) => setNewTaskSchedule(e.target.value as any)}
                    className="bg-[#141028] border border-white/10 rounded-xl px-2.5 py-2 text-xs"
                  >
                    <option value="once">Run Once</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={newTaskPriority}
                    onChange={(e) => setNewTaskPriority(e.target.value as FytroTaskPriority)}
                    className="bg-[#141028] border border-white/10 rounded-xl px-2.5 py-2 text-xs"
                  >
                    <option value="low">Low Priority</option>
                    <option value="medium">Medium Priority</option>
                    <option value="high">High Priority</option>
                    <option value="urgent">Urgent</option>
                  </select>
                  <select
                    value={newTaskAgent}
                    onChange={(e) => setNewTaskAgent(e.target.value)}
                    className="bg-[#141028] border border-white/10 rounded-xl px-2.5 py-2 text-xs flex-1"
                  >
                    {FYTRO_SPECIALIST_AGENTS.map((ag) => (
                      <option key={ag.id} value={ag.id}>
                        Agent: {ag.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={newTaskPrompt}
                    onChange={(e) => setNewTaskPrompt(e.target.value)}
                    placeholder="Detailed instructions for Fytro..."
                    className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs placeholder-white/40 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!newTaskTitle.trim() || creatingTask}
                    className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-xs font-bold flex items-center gap-1"
                  >
                    {creatingTask ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
                    <span>Assign &amp; Run</span>
                  </button>
                </div>
              </form>

              {tasks.length === 0 ? (
                <p className="text-center text-xs text-white/50 py-8">No background tasks assigned yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {tasks.map((t) => (
                    <div key={t.id} className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h4 className="font-bold text-sm">{t.title}</h4>
                          <span className="text-[11px] text-white/50 capitalize">
                            {t.schedule} · {t.priority || 'medium'} · {t.assigned_agent_id || 'planner'} · {t.status}
                          </span>
                        </div>
                        <button
                          onClick={() => handleRunTaskNow(t.id)}
                          disabled={runningTaskId === t.id}
                          className="px-3 py-1 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold flex items-center gap-1"
                        >
                          {runningTaskId === t.id ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
                          Run Now
                        </button>
                      </div>
                      {t.result_summary && (
                        <p className="text-xs text-white/80 leading-relaxed">{t.result_summary}</p>
                      )}
                      {t.result_report && (
                        <button
                          onClick={() => setExpandedTaskId(expandedTaskId === t.id ? null : t.id)}
                          className="text-[11px] text-violet-400 hover:underline"
                        >
                          {expandedTaskId === t.id ? 'Hide full report' : 'Read full report'}
                        </button>
                      )}
                      {expandedTaskId === t.id && t.result_report && (
                        <div className="p-3 rounded-xl bg-black/40 text-xs text-white/85 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                          {t.result_report}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : tab === 'skills' ? (
            <div className="space-y-2.5">
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-200">
                <ShieldCheck size={16} className="shrink-0" />
                <span>Skills are permission-controlled. Only enabled skills shape Fytro&apos;s behavior.</span>
              </div>
              {FYTRO_SKILLS_CATALOG.map((skill) => {
                const enabled = !!installedSkills[skill.id]
                return (
                  <div
                    key={skill.id}
                    className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-sm">{skill.name}</h4>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-violet-300">
                          {skill.category}
                        </span>
                      </div>
                      <p className="text-xs text-white/65">{skill.description}</p>
                      <p className="text-[11px] text-white/45">Permissions: {skill.permissions.join(' · ')}</p>
                    </div>
                    <button
                      onClick={() => handleToggleSkill(skill)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 flex items-center gap-1 ${
                        enabled ? 'bg-violet-600 text-white' : 'bg-white/10 text-white/80 hover:bg-white/15'
                      }`}
                    >
                      {enabled && <CheckCircle2 size={13} />}
                      {enabled ? 'Enabled' : 'Enable'}
                    </button>
                  </div>
                )
              })}
            </div>
          ) : tab === 'ecosystem' ? (
            <div className="space-y-5">
              {/* 1. Personalized AI Experience */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-violet-300">Personalized AI Profile</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={ecosystem.profile?.response_style || 'balanced'}
                    onChange={(e) => setEcosystem((p) => ({ ...p, profile: { ...p.profile, response_style: e.target.value } }))}
                    className="bg-[#141028] border border-white/10 rounded-xl px-2.5 py-2 text-xs"
                  >
                    <option value="concise">Style: Concise</option>
                    <option value="balanced">Style: Balanced</option>
                    <option value="detailed">Style: Detailed</option>
                  </select>
                  <select
                    value={ecosystem.profile?.tone_preference || 'warm'}
                    onChange={(e) => setEcosystem((p) => ({ ...p, profile: { ...p.profile, tone_preference: e.target.value } }))}
                    className="bg-[#141028] border border-white/10 rounded-xl px-2.5 py-2 text-xs"
                  >
                    <option value="warm">Tone: Warm</option>
                    <option value="direct">Tone: Direct</option>
                    <option value="analytical">Tone: Analytical</option>
                    <option value="creative">Tone: Creative</option>
                  </select>
                  <select
                    value={ecosystem.profile?.proactive_cadence || 'daily'}
                    onChange={(e) => setEcosystem((p) => ({ ...p, profile: { ...p.profile, proactive_cadence: e.target.value } }))}
                    className="bg-[#141028] border border-white/10 rounded-xl px-2.5 py-2 text-xs"
                  >
                    <option value="off">Proactive: Off</option>
                    <option value="daily">Proactive: Daily</option>
                    <option value="weekly">Proactive: Weekly</option>
                    <option value="realtime">Proactive: Realtime</option>
                  </select>
                </div>
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs text-white/75">
                    <input
                      type="checkbox"
                      checked={ecosystem.profile?.auto_briefing_enabled !== false}
                      onChange={(e) =>
                        setEcosystem((p) => ({ ...p, profile: { ...p.profile, auto_briefing_enabled: e.target.checked } }))
                      }
                    />
                    Auto-prepare proactive project briefings
                  </label>
                  <button
                    onClick={async () => {
                      setSavingProfile(true)
                      await fetch('/api/fytro/ecosystem', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'save_profile', ...ecosystem.profile }),
                      }).catch(() => {})
                      setSavingProfile(false)
                    }}
                    disabled={savingProfile}
                    className="px-3.5 py-1.5 rounded-full bg-violet-600 hover:bg-violet-500 text-xs font-bold"
                  >
                    {savingProfile ? 'Saving...' : 'Save Preferences'}
                  </button>
                </div>
              </div>

              {/* 2. Custom Agents */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-violet-300">Custom Agents</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                    placeholder="Agent name (e.g. Growth Strategist)"
                    className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs placeholder-white/40"
                  />
                  <input
                    value={agentRole}
                    onChange={(e) => setAgentRole(e.target.value)}
                    placeholder="Role (e.g. SaaS launch & pricing)"
                    className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs placeholder-white/40"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={agentInstructions}
                    onChange={(e) => setAgentInstructions(e.target.value)}
                    placeholder="Custom instructions & evaluation criteria..."
                    className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs placeholder-white/40"
                  />
                  <button
                    onClick={async () => {
                      if (!agentName.trim() || !agentRole.trim() || !agentInstructions.trim()) return
                      const res = await fetch('/api/fytro/ecosystem', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          action: 'create_agent',
                          name: agentName.trim(),
                          role: agentRole.trim(),
                          instructions: agentInstructions.trim(),
                        }),
                      })
                      const data = await res.json()
                      if (data.agent) {
                        setEcosystem((p) => ({ ...p, customAgents: [data.agent, ...p.customAgents] }))
                        setAgentName('')
                        setAgentRole('')
                        setAgentInstructions('')
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-bold"
                  >
                    Create Agent
                  </button>
                </div>
                {ecosystem.customAgents.map((ag) => (
                  <div key={ag.id} className="p-3 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold">{ag.name}</div>
                      <div className="text-[11px] text-white/60">{ag.role}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={async () => {
                          const next = !ag.enabled
                          setEcosystem((p) => ({
                            ...p,
                            customAgents: p.customAgents.map((x) => (x.id === ag.id ? { ...x, enabled: next } : x)),
                          }))
                          await fetch('/api/fytro/ecosystem', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ action: 'toggle_agent', id: ag.id, enabled: next }),
                          })
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${ag.enabled ? 'bg-violet-600' : 'bg-white/10 text-white/60'}`}
                      >
                        {ag.enabled ? 'Enabled' : 'Paused'}
                      </button>
                      <button
                        onClick={async () => {
                          await fetch('/api/fytro/ecosystem', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ action: 'delete_agent', id: ag.id }),
                          })
                          setEcosystem((p) => ({ ...p, customAgents: p.customAgents.filter((x) => x.id !== ag.id) }))
                        }}
                        className="p-1.5 rounded-full text-white/50 hover:text-rose-400"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* 3. User-Created Skills */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-violet-300">User-Created Skills</h3>
                <div className="flex items-center gap-2">
                  <input
                    value={skillName}
                    onChange={(e) => setSkillName(e.target.value)}
                    placeholder="Skill name (e.g. Investor Memo)"
                    className="w-1/3 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs placeholder-white/40"
                  />
                  <input
                    value={skillDesc}
                    onChange={(e) => setSkillDesc(e.target.value)}
                    placeholder="What this skill does & instructions..."
                    className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs placeholder-white/40"
                  />
                  <button
                    onClick={async () => {
                      if (!skillName.trim() || !skillDesc.trim()) return
                      const res = await fetch('/api/fytro/ecosystem', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'create_skill', name: skillName.trim(), description: skillDesc.trim() }),
                      })
                      const data = await res.json()
                      if (data.skill) {
                        setEcosystem((p) => ({ ...p, customSkills: [data.skill, ...p.customSkills] }))
                        setSkillName('')
                        setSkillDesc('')
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-bold"
                  >
                    Add Skill
                  </button>
                </div>
                {ecosystem.customSkills.map((sk) => (
                  <div key={sk.id} className="p-3 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold">{sk.name}</div>
                      <div className="text-[11px] text-white/60">{sk.description}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={async () => {
                          const next = !sk.enabled
                          setEcosystem((p) => ({
                            ...p,
                            customSkills: p.customSkills.map((x) => (x.id === sk.id ? { ...x, enabled: next } : x)),
                          }))
                          await fetch('/api/fytro/ecosystem', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ action: 'toggle_skill', id: sk.id, enabled: next }),
                          })
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${sk.enabled ? 'bg-violet-600' : 'bg-white/10 text-white/60'}`}
                      >
                        {sk.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                      <button
                        onClick={async () => {
                          await fetch('/api/fytro/ecosystem', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ action: 'delete_skill', id: sk.id }),
                          })
                          setEcosystem((p) => ({ ...p, customSkills: p.customSkills.filter((x) => x.id !== sk.id) }))
                        }}
                        className="p-1.5 rounded-full text-white/50 hover:text-rose-400"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* 4. Shared Workflows */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-violet-300">Shared Workflows</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    value={wfTitle}
                    onChange={(e) => setWfTitle(e.target.value)}
                    placeholder="Workflow title (e.g. Weekly Competitor Pulse)"
                    className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs placeholder-white/40"
                  />
                  <select
                    value={wfAgent}
                    onChange={(e) => setWfAgent(e.target.value)}
                    className="bg-[#141028] border border-white/10 rounded-xl px-2.5 py-2 text-xs"
                  >
                    {FYTRO_SPECIALIST_AGENTS.map((ag) => (
                      <option key={ag.id} value={ag.id}>
                        Lead Agent: {ag.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={wfPrompt}
                    onChange={(e) => setWfPrompt(e.target.value)}
                    placeholder="Workflow step prompt..."
                    className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs placeholder-white/40"
                  />
                  <label className="flex items-center gap-1.5 text-[11px] text-white/75">
                    <input type="checkbox" checked={wfShared} onChange={(e) => setWfShared(e.target.checked)} />
                    Public
                  </label>
                  <button
                    onClick={async () => {
                      if (!wfTitle.trim() || !wfPrompt.trim()) return
                      const res = await fetch('/api/fytro/ecosystem', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          action: 'create_workflow',
                          title: wfTitle.trim(),
                          description: wfPrompt.trim(),
                          visibility: wfShared ? 'shared' : 'private',
                          steps: [{ id: 'step-1', title: wfTitle.trim(), agentId: wfAgent, prompt: wfPrompt.trim() }],
                        }),
                      })
                      const data = await res.json()
                      if (data.workflow) {
                        setEcosystem((p) => ({ ...p, myWorkflows: [data.workflow, ...p.myWorkflows] }))
                        setWfTitle('')
                        setWfPrompt('')
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-bold"
                  >
                    Save Workflow
                  </button>
                </div>

                {ecosystem.myWorkflows.map((wf) => (
                  <div key={wf.id} className="p-3 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold">{wf.title}</div>
                      <div className="text-[11px] text-white/55">
                        {wf.visibility === 'shared' ? 'Shared publicly' : 'Private'} · {wf.clone_count} clones
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={async () => {
                          await fetch('/api/fytro/ecosystem', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ action: 'run_workflow', id: wf.id }),
                          })
                          loadAll()
                        }}
                        className="px-2.5 py-1 rounded-full bg-violet-600 text-[11px] font-bold flex items-center gap-1"
                      >
                        <Play size={11} /> Run
                      </button>
                      <button
                        onClick={async () => {
                          const next = wf.visibility === 'shared' ? 'private' : 'shared'
                          setEcosystem((p) => ({
                            ...p,
                            myWorkflows: p.myWorkflows.map((x) => (x.id === wf.id ? { ...x, visibility: next } : x)),
                          }))
                          await fetch('/api/fytro/ecosystem', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ action: 'toggle_workflow_share', id: wf.id, visibility: next }),
                          })
                        }}
                        className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-bold flex items-center gap-1"
                      >
                        <Share2 size={11} /> {wf.visibility === 'shared' ? 'Unshare' : 'Share'}
                      </button>
                    </div>
                  </div>
                ))}

                {ecosystem.sharedWorkflows.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    <div className="text-[11px] font-bold text-white/60">Community Shared Workflows</div>
                    {ecosystem.sharedWorkflows.map((wf) => (
                      <div key={wf.id} className="p-2.5 rounded-xl bg-black/25 border border-white/10 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold">{wf.title}</div>
                          <div className="text-[11px] text-white/55">{wf.description}</div>
                        </div>
                        <button
                          onClick={async () => {
                            const res = await fetch('/api/fytro/ecosystem', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ action: 'clone_workflow', id: wf.id }),
                            })
                            const data = await res.json()
                            if (data.workflow) {
                              setEcosystem((p) => ({ ...p, myWorkflows: [data.workflow, ...p.myWorkflows] }))
                            }
                          }}
                          className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15 text-[11px] font-bold flex items-center gap-1"
                        >
                          <Copy size={11} /> Clone
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Usage & Security Summary */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <div className="text-[11px] text-white/50 flex items-center gap-1.5">
                    <Activity size={12} /> Total API Requests
                  </div>
                  <div className="text-lg font-bold mt-0.5">{governance.usage.totalRequests}</div>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <div className="text-[11px] text-white/50 flex items-center gap-1.5">
                    <ShieldCheck size={12} /> Total Tokens Used
                  </div>
                  <div className="text-lg font-bold mt-0.5">{governance.usage.totalTokens.toLocaleString()}</div>
                </div>
              </div>

              {/* Pending Approvals */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white/60 flex items-center gap-1.5">
                  <AlertTriangle size={13} className="text-amber-400" />
                  Pending Action Approvals ({pendingApprovals.length})
                </h3>
                {pendingApprovals.length === 0 ? (
                  <p className="text-xs text-white/45 p-3 rounded-xl bg-white/5 border border-white/10">
                    No Level 2 or Level 3 actions awaiting approval.
                  </p>
                ) : (
                  pendingApprovals.map((app) => (
                    <div key={app.id} className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold text-amber-200">
                            {app.agent_id} → {app.tool_name}
                          </span>
                          <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                            Risk Level {app.risk_level}
                          </span>
                        </div>
                        <span className="text-[11px] text-white/50">
                          {new Date(app.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-xs text-white/85">{app.action_summary}</p>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleResolveApproval(app.id, 'approved')}
                          disabled={resolvingApprovalId === app.id}
                          className="px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-500 text-xs font-bold"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleResolveApproval(app.id, 'rejected')}
                          disabled={resolvingApprovalId === app.id}
                          className="px-3 py-1 rounded-full bg-rose-600/80 hover:bg-rose-500 text-xs font-bold"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Specialist Agents */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white/60">Specialist Agents (8)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {FYTRO_SPECIALIST_AGENTS.map((agent) => {
                    const allowed = isTargetAllowed('agent', agent.id)
                    return (
                      <div key={agent.id} className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="font-bold text-xs">{agent.name}</div>
                          <div className="text-[11px] text-white/60">{agent.role}</div>
                          <div className="text-[10px] text-white/40">
                            Max {agent.maxSteps} steps · {agent.permittedTools.length} tools
                          </div>
                        </div>
                        <button
                          onClick={() => handleTogglePermission('agent', agent.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                            allowed ? 'bg-violet-600 text-white' : 'bg-white/10 text-white/60'
                          }`}
                        >
                          {allowed ? 'Allowed' : 'Revoked'}
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Tool Registry */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white/60">Tool Registry &amp; Risk Gates</h3>
                <div className="space-y-1.5">
                  {Object.values(FYTRO_TOOL_REGISTRY).map((tool) => {
                    const allowed = isTargetAllowed('tool', tool.id)
                    return (
                      <div key={tool.id} className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold">{tool.id}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                                tool.riskLevel === 3
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : tool.riskLevel === 2
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              Level {tool.riskLevel}
                            </span>
                          </div>
                          <p className="text-[11px] text-white/55">{tool.capability}</p>
                        </div>
                        <button
                          onClick={() => handleTogglePermission('tool', tool.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                            allowed ? 'bg-violet-600 text-white' : 'bg-white/10 text-white/60'
                          }`}
                        >
                          {allowed ? 'Enabled' : 'Blocked'}
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Recent Tool Audit Log */}
              {governance.toolCalls.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white/60">Recent Tool Audit Log</h3>
                  <div className="space-y-1.5">
                    {governance.toolCalls.slice(0, 10).map((tc) => (
                      <div key={tc.id} className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between text-[11px]">
                        <span>
                          <strong className="text-violet-300">{tc.agent_id}</strong> → {tc.tool_name}
                        </span>
                        <span className="text-white/50 capitalize">
                          L{tc.risk_level} · {tc.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
