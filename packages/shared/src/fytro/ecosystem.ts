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

export type FytroRequestType =
  | 'simple_conversation'
  | 'complex_reasoning'
  | 'research'
  | 'creative'
  | 'software_dev'
  | 'multi_step_execution'
  | 'background_assignment';

export interface FytroRequestClassification {
  requestType: FytroRequestType;
  recommendedMode: FytroIntelligenceMode;
  shouldSpawnAgents: boolean;
  reason: string;
}

/**
 * Classifies a user request into one of 7 categories and decides whether
 * multi-agent orchestration is actually warranted, avoiding wasted latency
 * and compute on simple, creative, or single-pass requests.
 */
export function classifyFytroRequest(
  text: string,
  explicitMode?: FytroIntelligenceMode
): FytroRequestClassification {
  const t = text.trim();
  const lower = t.toLowerCase();

  // 1. Explicit research / web search intent (even if short, e.g. "deep search Fytro")
  const hasSearchIntent =
    explicitMode === 'research' ||
    /\b(research|search|deep\s+search|web\s+search|look\s+up|find\s+online|investigate|compare|competitors|market\s+study|fact[- ]check|report\s+on|deep\s+dive|pros\s+and\s+cons\s+of)\b/i.test(
      lower
    );

  // 2. Simple conversational greetings / short factual lookups never spawn agents
  if (
    !hasSearchIntent &&
    (!t ||
      t.length < 24 ||
      /^(hi|hello|hey|yo|sup|good\s+(morning|afternoon|evening)|thanks|thank you|ok|okay)\b[!.\s]*$/i.test(t))
  ) {
    return {
      requestType: 'simple_conversation',
      recommendedMode: explicitMode === 'deep' ? 'deep' : 'quick',
      shouldSpawnAgents: false,
      reason: 'Short or conversational turn handled directly by a single fast model.',
    };
  }

  // 2. Background assignment intent
  if (
    explicitMode === 'background' ||
    /\b(every\s+(day|week|morning|monday)|daily|weekly|monitor\s+changes|keep\s+tracking|track\s+this\s+ongoing|in\s+the\s+background|notify\s+me\s+when)\b/i.test(
      lower
    )
  ) {
    return {
      requestType: 'background_assignment',
      recommendedMode: 'background',
      shouldSpawnAgents: false,
      reason: 'Detected recurring/background monitoring intent.',
    };
  }

  // 3. Multi-step execution (only genuine multi-discipline assignments spawn agents)
  const isMultiStep =
    /\b(develop\s+a\s+complete|full\s+(marketing|business|launch|product)\s+(strategy|plan|roadmap)|step[- ]by[- ]step\s+(execution|plan)|coordinate|end[- ]to[- ]end\s+plan|competitor\s+analysis\s+and\s+strategy)\b/i.test(
      lower
    ) ||
    (explicitMode === 'agent' && t.length >= 60 && /\b(and|with|including|strategy|plan|build|audit|launch)\b/i.test(lower));

  if (isMultiStep) {
    return {
      requestType: 'multi_step_execution',
      recommendedMode: 'agent',
      shouldSpawnAgents: true,
      reason: 'Complex multi-step assignment benefits from coordinated specialist agents.',
    };
  }

  // 4. Software development requests (single deep engineering pass unless multi-step)
  if (
    /\b(typescript|javascript|python|react|next\.?js|supabase|sql|api\s+endpoint|bug|stack\s+trace|refactor|database\s+schema|function|component|deploy|docker)\b/i.test(
      lower
    )
  ) {
    return {
      requestType: 'software_dev',
      recommendedMode: explicitMode === 'quick' ? 'quick' : 'deep',
      shouldSpawnAgents: false,
      reason: 'Software engineering request routed to single technical reasoning pass.',
    };
  }

  // 5. Research requests
  if (hasSearchIntent) {
    return {
      requestType: 'research',
      recommendedMode: 'research',
      shouldSpawnAgents: false,
      reason: 'Research query handled by single structured research pass.',
    };
  }

  // 6. Creative requests
  if (
    /\b(write\s+a\s+(story|poem|script|essay|caption|post|song)|brainstorm|creative|metaphor|tagline|naming\s+ideas)\b/i.test(
      lower
    )
  ) {
    return {
      requestType: 'creative',
      recommendedMode: 'quick',
      shouldSpawnAgents: false,
      reason: 'Creative request handled directly without agent overhead.',
    };
  }

  // 7. Complex reasoning vs simple conversation
  if (
    explicitMode === 'deep' ||
    t.length > 160 ||
    /\b(why|analyze|tradeoffs|dilemma|architecture|strategy|evaluate|decide|implications)\b/i.test(lower)
  ) {
    return {
      requestType: 'complex_reasoning',
      recommendedMode: 'deep',
      shouldSpawnAgents: false,
      reason: 'Complex reasoning handled by single deep model.',
    };
  }

  return {
    requestType: 'simple_conversation',
    recommendedMode: 'quick',
    shouldSpawnAgents: false,
    reason: 'Standard conversational request handled by fast model.',
  };
}

/**
 * Recommends an intelligence mode from natural user phrasing without forcing
 * users to understand AI terminology.
 */
export function recommendFytroMode(text: string): FytroIntelligenceMode {
  return classifyFytroRequest(text).recommendedMode;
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
  {
    id: 'translator',
    name: 'Translator',
    category: 'Communication',
    description: 'Instant multilingual translation for posts, messages, and voice notes while preserving tone and nuance.',
    permissions: ['Translate text & conversations into user preferred language'],
    systemInstructions:
      'Act as an expert multilingual Translator: accurately translate text, posts, and messages into the requested target language while preserving tone, idioms, and formatting.',
  },
];
