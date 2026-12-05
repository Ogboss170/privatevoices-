/**
 * Fytro Personal Intelligence Ecosystem Types, Stages, Modes & Skills Library
 */

export type FytroIntelligenceMode = 'quick' | 'deep' | 'research' | 'agent' | 'background';

export const FYTRO_INTELLIGENCE_MODES: Array<{
  id: FytroIntelligenceMode;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'quick',
    label: 'Quick Response',
    shortLabel: 'Quick',
    description: 'Fast answers, explanations and everyday chats',
  },
  {
    id: 'deep',
    label: 'Deep Thinking',
    shortLabel: 'Deep',
    description: 'Complex reasoning, strategy and tough decisions',
  },
  {
    id: 'research',
    label: 'Research',
    shortLabel: 'Research',
    description: 'Structured investigation, comparisons and reports',
  },
  {
    id: 'agent',
    label: 'Agent',
    shortLabel: 'Agent',
    description: 'Multi-agent coordination & step-by-step execution',
  },
];

export const FYTRO_INTELLIGENCE_INSTRUCTIONS: Record<FytroIntelligenceMode, string> = {
  quick: `\n[Intelligence Mode: Quick Response]\nBe concise, clear, and direct. Lead with the answer.`,
  deep: `\n[Intelligence Mode: Deep Thinking]\nReason carefully through tradeoffs, edge cases, second-order effects, and deliver a thorough strategic response.`,
  research: `\n[Intelligence Mode: Research]\nAct as a rigorous research analyst. Structure findings clearly with executive summary, key comparisons, evidence/caveats, and concrete next steps. Never fabricate sources or facts.`,
  agent: `\n[Intelligence Mode: Multi-Agent Coordinator]\nBreak down the assignment, synthesize specialist perspectives (Research, Analysis, Strategy, Execution), verify feasibility, and deliver an actionable plan. Be transparent about what has been produced vs what requires user action.`,
  background: `\n[Intelligence Mode: Background Execution]\nExecute the assigned monitoring or research task autonomously and produce a concise, verifiable report.`,
};

/**
 * Recommends an intelligence mode from natural user phrasing without forcing
 * users to understand AI terminology.
 */
export function recommendFytroMode(text: string): FytroIntelligenceMode {
  const t = text.trim().toLowerCase();
  if (!t) return 'quick';
  if (
    /\b(develop a complete|build a plan|marketing strategy|launch plan|step-by-step|execute|coordinate|roadmap|full strategy)\b/.test(
      t
    )
  ) {
    return 'agent';
  }
  if (/\b(research|investigate|compare|competitors|market study|fact-check|report on|deep dive)\b/.test(t)) {
    return 'research';
  }
  if (/\b(why|analyze|tradeoffs|dilemma|architecture|strategy|evaluate|pros and cons|decide)\b/.test(t)) {
    return 'deep';
  }
  return 'quick';
}

export type FytroProjectStageId =
  | 'discovery'
  | 'research'
  | 'strategy'
  | 'preparation'
  | 'execution'
  | 'monitoring';

export interface FytroProjectStage {
  id: FytroProjectStageId;
  label: string;
  responsibility: string;
  status: 'pending' | 'in_progress' | 'completed';
  output?: string;
  updatedAt?: string;
}

export const FYTRO_DEFAULT_STAGES: Array<{
  id: FytroProjectStageId;
  label: string;
  responsibility: string;
}> = [
  { id: 'discovery', label: 'Discovery', responsibility: 'Understand the core idea, constraints and goals' },
  { id: 'research', label: 'Research', responsibility: 'Investigate landscape, competitors and evidence' },
  { id: 'strategy', label: 'Strategy', responsibility: 'Develop the plan, positioning and milestones' },
  { id: 'preparation', label: 'Preparation', responsibility: 'Create documents, drafts and key resources' },
  { id: 'execution', label: 'Execution', responsibility: 'Guide launch and concrete action steps' },
  { id: 'monitoring', label: 'Monitoring', responsibility: 'Track progress and identify risks or opportunities' },
];

export interface FytroProject {
  id: string;
  userId: string;
  title: string;
  goal: string;
  domain: string;
  currentStage: FytroProjectStageId;
  stages: FytroProjectStage[];
  status: 'active' | 'paused' | 'completed';
  createdAt: string;
  updatedAt: string;
}

export interface FytroTask {
  id: string;
  userId: string;
  projectId?: string | null;
  title: string;
  prompt: string;
  schedule: 'once' | 'daily' | 'weekly';
  status: 'pending' | 'running' | 'completed' | 'failed' | 'paused';
  lastRunAt?: string | null;
  nextRunAt?: string | null;
  resultSummary?: string | null;
  resultReport?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FytroActivityItem {
  id: string;
  userId: string;
  projectId?: string | null;
  taskId?: string | null;
  kind: 'research_completed' | 'opportunity_identified' | 'document_prepared' | 'stage_advanced' | 'task_failed';
  title: string;
  summary: string;
  isRead: boolean;
  createdAt: string;
}

export interface FytroSkillDefinition {
  id: string;
  name: string;
  category: string;
  description: string;
  permissions: string[];
  systemInstructions: string;
}

export const FYTRO_SKILLS_CATALOG: FytroSkillDefinition[] = [
  {
    id: 'business-intelligence',
    name: 'Business Intelligence',
    category: 'Business',
    description: 'Market sizing, competitor positioning, unit economics and GTM planning.',
    permissions: ['Read active project goals', 'Generate strategy briefs'],
    systemInstructions:
      'Apply Business Intelligence rigor: evaluate market demand, moat, pricing, distribution channels, and key risks.',
  },
  {
    id: 'financial-analysis',
    name: 'Financial Analysis',
    category: 'Finance',
    description: 'Cashflow modeling, burn-rate checks, ROI tradeoffs and budget breakdowns.',
    permissions: ['Read project budgets & goals'],
    systemInstructions:
      'Apply Financial Analysis: quantify assumptions explicitly, highlight sensitivity risks, and separate estimates from facts.',
  },
  {
    id: 'software-engineering',
    name: 'Software Engineering',
    category: 'Engineering',
    description: 'System architecture, API design, debugging, security review and roadmaps.',
    permissions: ['Inspect shared code snippets & project specs'],
    systemInstructions:
      'Apply Software Engineering discipline: favor modular architectures, clear failure handling, security-by-default, and concrete implementation steps.',
  },
  {
    id: 'academic-research',
    name: 'Academic Research',
    category: 'Research',
    description: 'Literature synthesis, hypothesis framing, methodology checks and citations.',
    permissions: ['Read uploaded research documents'],
    systemInstructions:
      'Apply Academic Research standards: distinguish verified evidence from hypotheses, note limitations, and never fabricate citations.',
  },
  {
    id: 'legal-doc-analysis',
    name: 'Legal Document Analysis',
    category: 'Legal',
    description: 'Plain-English clause review, risk spotting and obligation summaries (not legal advice).',
    permissions: ['Read uploaded contracts/documents'],
    systemInstructions:
      'Apply Legal Document Analysis: summarize obligations, termination terms, IP/liability clauses clearly, and remind the user to consult qualified counsel for binding advice.',
  },
  {
    id: 'marketing-strategy',
    name: 'Marketing Strategy',
    category: 'Growth',
    description: 'Audience messaging, launch campaigns, content pillars and conversion funnels.',
    permissions: ['Read active project positioning'],
    systemInstructions:
      'Apply Marketing Strategy: define ICP, core value proposition, channel prioritization, campaign hooks, and measurable KPIs.',
  },
  {
    id: 'data-analysis',
    name: 'Data Analysis',
    category: 'Analytics',
    description: 'CSV/metric interpretation, anomaly detection and clear executive takeaways.',
    permissions: ['Read uploaded CSV/data files'],
    systemInstructions:
      'Apply Data Analysis: identify trends, outliers, sample-size caveats, and actionable takeaways from provided data.',
  },
  {
    id: 'productivity-management',
    name: 'Productivity Management',
    category: 'Productivity',
    description: 'Milestone breakdown, weekly reviews, prioritization and habit tracking.',
    permissions: ['Read project tasks & schedules'],
    systemInstructions:
      'Apply Productivity Management: break ambiguous goals into prioritized next actions with realistic timeboxes.',
  },
];
