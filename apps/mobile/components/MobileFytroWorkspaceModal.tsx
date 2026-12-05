import React, { useEffect, useState } from 'react'
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { X, FolderKanban, Bell, Clock, Blocks, Play, Plus, CheckCircle2, Trash2, ShieldCheck } from 'lucide-react-native'
import { FYTRO_SKILLS_CATALOG, FYTRO_SPECIALIST_AGENTS, FYTRO_TOOL_REGISTRY } from '@private-voices/shared'
import { FytroService } from '../lib/fytroService'

interface MobileFytroWorkspaceModalProps {
  visible: boolean
  activeProjectId: string | null
  onSelectProject: (project: any | null) => void
  onClose: () => void
  onActivityCountChange?: (unread: number) => void
}

type TabId = 'projects' | 'activity' | 'tasks' | 'skills' | 'permissions'

export function MobileFytroWorkspaceModal({
  visible,
  activeProjectId,
  onSelectProject,
  onClose,
  onActivityCountChange,
}: MobileFytroWorkspaceModalProps) {
  const [tab, setTab] = useState<TabId>('projects')
  const [projects, setProjects] = useState<any[]>([])
  const [tasks, setTasks] = useState<any[]>([])
  const [activity, setActivity] = useState<any[]>([])
  const [installedSkills, setInstalledSkills] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(false)

  const [newProjTitle, setNewProjTitle] = useState('')
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [runningId, setRunningId] = useState<string | null>(null)
  const [governance, setGovernance] = useState<{
    permissions: Array<{ target_type: string; target_id: string; allowed: boolean }>
    approvals: Array<{ id: string; agent_id: string; tool_name: string; risk_level: number; action_summary: string; status: string; created_at: string }>
    toolCalls: Array<{ id: string; agent_id: string; tool_name: string; risk_level: number; status: string; created_at: string }>
    usage: { totalTokens: number; totalRequests: number }
  }>({ permissions: [], approvals: [], toolCalls: [], usage: { totalTokens: 0, totalRequests: 0 } })

  const loadAll = async () => {
    setLoading(true)
    try {
      const [p, t, a, s, g] = await Promise.all([
        FytroService.getProjects(),
        FytroService.getTasks(),
        FytroService.getActivity(),
        FytroService.getSkills(),
        FytroService.getGovernance(),
      ])
      setProjects(p)
      setTasks(t)
      setActivity(a)
      onActivityCountChange?.(a.filter((x: any) => !x.is_read).length)
      const map: Record<string, boolean> = {}
      for (const row of s) map[row.skill_id] = !!row.enabled
      setInstalledSkills(map)
      setGovernance(g)
    } finally {
      setLoading(false)
    }
  }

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
    await FytroService.setPermission(targetType, targetId, next)
  }

  const handleResolveApproval = async (approvalId: string, decision: 'approved' | 'rejected') => {
    setRunningId(approvalId)
    try {
      const ok = await FytroService.resolveApproval(approvalId, decision)
      if (ok) {
        setGovernance((prev) => ({
          ...prev,
          approvals: prev.approvals.map((a) => (a.id === approvalId ? { ...a, status: decision } : a)),
        }))
      }
    } finally {
      setRunningId(null)
    }
  }

  useEffect(() => {
    if (visible) loadAll()
  }, [visible])

  const handleCreateProject = async () => {
    if (!newProjTitle.trim()) return
    const created = await FytroService.createProject(newProjTitle.trim(), 'business')
    if (created) {
      setProjects((p) => [created, ...p])
      setNewProjTitle('')
    }
  }

  const handleRunStage = async (projectId: string) => {
    setRunningId(projectId)
    try {
      const updated = await FytroService.runProjectStage(projectId)
      if (updated) {
        setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)))
        loadAll()
      }
    } finally {
      setRunningId(null)
    }
  }

  const handleCreateTask = async () => {
    if (!newTaskTitle.trim()) return
    setRunningId('new-task')
    try {
      const created = await FytroService.createTask(newTaskTitle.trim(), activeProjectId)
      if (created) {
        setTasks((p) => [created, ...p])
        setNewTaskTitle('')
        loadAll()
      }
    } finally {
      setRunningId(null)
    }
  }

  const handleToggleSkill = async (skillId: string) => {
    const next = !installedSkills[skillId]
    setInstalledSkills((p) => ({ ...p, [skillId]: next }))
    await FytroService.toggleSkill(skillId, next)
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={styles.title}>Fytro Workspace</Text>
          <TouchableOpacity onPress={onClose} hitSlop={10}>
            <X size={22} color="#a1a1aa" />
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabsRow}>
          {[
            { id: 'projects' as TabId, label: 'Projects', Icon: FolderKanban },
            { id: 'activity' as TabId, label: 'Activity', Icon: Bell },
            { id: 'tasks' as TabId, label: 'Tasks', Icon: Clock },
            { id: 'skills' as TabId, label: 'Skills', Icon: Blocks },
            { id: 'permissions' as TabId, label: pendingApprovals.length ? `Permissions (${pendingApprovals.length})` : 'Permissions', Icon: ShieldCheck },
          ].map(({ id, label, Icon }) => (
            <TouchableOpacity
              key={id}
              onPress={() => setTab(id)}
              style={[styles.tabPill, tab === id && styles.tabPillActive]}
            >
              <Icon size={14} color="#fff" />
              <Text style={styles.tabText}>{label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 32, gap: 12 }}>
          {loading && projects.length === 0 ? (
            <ActivityIndicator color="#a78bfa" style={{ marginTop: 40 }} />
          ) : tab === 'projects' ? (
            <>
              <View style={styles.addRow}>
                <TextInput
                  style={styles.input}
                  value={newProjTitle}
                  onChangeText={setNewProjTitle}
                  placeholder="New project (e.g. Launch online store)..."
                  placeholderTextColor="#71717a"
                />
                <TouchableOpacity style={styles.addBtn} onPress={handleCreateProject}>
                  <Plus size={18} color="#fff" />
                </TouchableOpacity>
              </View>
              {projects.map((p) => {
                const selected = activeProjectId === p.id
                return (
                  <View key={p.id} style={[styles.card, selected && styles.cardActive]}>
                    <View style={styles.cardHeader}>
                      <Text style={styles.cardTitle}>{p.title}</Text>
                      <TouchableOpacity
                        onPress={async () => {
                          await FytroService.deleteProject(p.id)
                          setProjects((prev) => prev.filter((x) => x.id !== p.id))
                        }}
                      >
                        <Trash2 size={15} color="#71717a" />
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.cardMeta}>Stage: {p.current_stage} · {p.domain}</Text>
                    <View style={styles.cardActions}>
                      <TouchableOpacity
                        style={styles.primaryBtn}
                        onPress={() => handleRunStage(p.id)}
                        disabled={runningId === p.id}
                      >
                        {runningId === p.id ? (
                          <ActivityIndicator size="small" color="#fff" />
                        ) : (
                          <>
                            <Play size={13} color="#fff" />
                            <Text style={styles.btnText}>Run {p.current_stage}</Text>
                          </>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.secondaryBtn}
                        onPress={() => {
                          onSelectProject(selected ? null : p)
                          onClose()
                        }}
                      >
                        <Text style={styles.btnText}>{selected ? 'Active' : 'Chat in Project'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )
              })}
            </>
          ) : tab === 'activity' ? (
            activity.length === 0 ? (
              <Text style={styles.empty}>No background activity yet.</Text>
            ) : (
              activity.map((a) => (
                <View key={a.id} style={styles.card}>
                  <Text style={styles.activityTitle}>{a.title}</Text>
                  <Text style={styles.cardBody}>{a.summary}</Text>
                </View>
              ))
            )
          ) : tab === 'tasks' ? (
            <>
              <View style={styles.addRow}>
                <TextInput
                  style={styles.input}
                  value={newTaskTitle}
                  onChangeText={setNewTaskTitle}
                  placeholder="Assign background task..."
                  placeholderTextColor="#71717a"
                />
                <TouchableOpacity style={styles.addBtn} onPress={handleCreateTask} disabled={runningId === 'new-task'}>
                  {runningId === 'new-task' ? <ActivityIndicator size="small" color="#fff" /> : <Play size={16} color="#fff" />}
                </TouchableOpacity>
              </View>
              {tasks.map((t) => (
                <View key={t.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{t.title}</Text>
                  <Text style={styles.cardMeta}>{t.schedule} · {t.status}</Text>
                  {!!t.result_summary && <Text style={styles.cardBody}>{t.result_summary}</Text>}
                </View>
              ))}
            </>
          ) : tab === 'skills' ? (
            FYTRO_SKILLS_CATALOG.map((sk) => {
              const enabled = !!installedSkills[sk.id]
              return (
                <View key={sk.id} style={styles.skillRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{sk.name}</Text>
                    <Text style={styles.cardBody}>{sk.description}</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.skillBtn, enabled && styles.skillBtnActive]}
                    onPress={() => handleToggleSkill(sk.id)}
                  >
                    {enabled && <CheckCircle2 size={13} color="#fff" />}
                    <Text style={styles.btnText}>{enabled ? 'Enabled' : 'Enable'}</Text>
                  </TouchableOpacity>
                </View>
              )
            })
          ) : (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Usage & Security</Text>
                <Text style={styles.cardBody}>
                  {governance.usage.totalRequests} requests · {governance.usage.totalTokens.toLocaleString()} tokens
                </Text>
              </View>

              <Text style={styles.sectionHeader}>Pending Approvals ({pendingApprovals.length})</Text>
              {pendingApprovals.length === 0 ? (
                <Text style={styles.cardBody}>No Level 2 or Level 3 actions awaiting approval.</Text>
              ) : (
                pendingApprovals.map((app) => (
                  <View key={app.id} style={[styles.card, { borderColor: '#f59e0b' }]}>
                    <Text style={styles.cardTitle}>{app.agent_id} → {app.tool_name}</Text>
                    <Text style={styles.cardMeta}>Risk Level {app.risk_level}</Text>
                    <Text style={styles.cardBody}>{app.action_summary}</Text>
                    <View style={styles.cardActions}>
                      <TouchableOpacity
                        style={[styles.primaryBtn, { backgroundColor: '#059669' }]}
                        onPress={() => handleResolveApproval(app.id, 'approved')}
                        disabled={runningId === app.id}
                      >
                        <Text style={styles.btnText}>Approve</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.secondaryBtn, { backgroundColor: '#e11d48' }]}
                        onPress={() => handleResolveApproval(app.id, 'rejected')}
                        disabled={runningId === app.id}
                      >
                        <Text style={styles.btnText}>Reject</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}

              <Text style={styles.sectionHeader}>Specialist Agents (8)</Text>
              {FYTRO_SPECIALIST_AGENTS.map((agent) => {
                const allowed = isTargetAllowed('agent', agent.id)
                return (
                  <View key={agent.id} style={styles.skillRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{agent.name}</Text>
                      <Text style={styles.cardBody}>{agent.role}</Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.skillBtn, allowed && styles.skillBtnActive]}
                      onPress={() => handleTogglePermission('agent', agent.id)}
                    >
                      <Text style={styles.btnText}>{allowed ? 'Allowed' : 'Revoked'}</Text>
                    </TouchableOpacity>
                  </View>
                )
              })}

              <Text style={styles.sectionHeader}>Tool Registry</Text>
              {Object.values(FYTRO_TOOL_REGISTRY).map((tool) => {
                const allowed = isTargetAllowed('tool', tool.id)
                return (
                  <View key={tool.id} style={styles.skillRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{tool.id} (L{tool.riskLevel})</Text>
                      <Text style={styles.cardBody}>{tool.capability}</Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.skillBtn, allowed && styles.skillBtnActive]}
                      onPress={() => handleTogglePermission('tool', tool.id)}
                    >
                      <Text style={styles.btnText}>{allowed ? 'Enabled' : 'Blocked'}</Text>
                    </TouchableOpacity>
                  </View>
                )
              })}

              {governance.toolCalls.length > 0 && (
                <>
                  <Text style={styles.sectionHeader}>Recent Tool Audit Log</Text>
                  {governance.toolCalls.slice(0, 8).map((tc) => (
                    <View key={tc.id} style={styles.card}>
                      <Text style={styles.cardBody}>
                        {tc.agent_id} → {tc.tool_name} (L{tc.risk_level} · {tc.status})
                      </Text>
                    </View>
                  ))}
                </>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#05030f' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  title: { color: '#fff', fontSize: 20, fontWeight: '800' },
  tabsScroll: { maxHeight: 46, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)' },
  tabsRow: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  tabPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.06)' },
  tabPillActive: { backgroundColor: '#7c3aed' },
  tabText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  body: { flex: 1, padding: 16 },
  addRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, color: '#fff', fontSize: 14 },
  addBtn: { width: 44, borderRadius: 14, backgroundColor: '#7c3aed', alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 18, padding: 14, gap: 6 },
  cardActive: { borderColor: '#8b5cf6', backgroundColor: 'rgba(124,58,237,0.15)' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { color: '#fff', fontSize: 15, fontWeight: '700' },
  cardMeta: { color: '#a78bfa', fontSize: 12, textTransform: 'capitalize' },
  cardBody: { color: 'rgba(255,255,255,0.75)', fontSize: 13, lineHeight: 18 },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  primaryBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#7c3aed', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  secondaryBtn: { backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  activityTitle: { color: '#c4b5fd', fontSize: 13, fontWeight: '700' },
  empty: { color: '#71717a', textAlign: 'center', marginTop: 40, fontSize: 13 },
  skillRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 16, padding: 14 },
  skillBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14 },
  skillBtnActive: { backgroundColor: '#7c3aed' },
  sectionHeader: { color: '#a1a1aa', fontSize: 12, fontWeight: '800', textTransform: 'uppercase', marginTop: 8 },
})
