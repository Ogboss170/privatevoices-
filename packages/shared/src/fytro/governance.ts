/**
 * Fytro Agent Ecosystem (8 Specialist Agents), Centralized Tool Registry,
 * 5 Memory Categories, and Balanced Autonomy Risk Levels (1, 2, 3).
 */

export type FytroRiskLevel = 1 | 2 | 3;

export type FytroToolId =
  | 'web_search'
  | 'web_extract'
  | 'file_read'
  | 'file_create'
  | 'code_execute'
  | 'image_generate'
  | 'task_create'
  | 'task_update'
  | 'calendar_create'
  | 'email_draft'
  | 'email_send'
  | 'notification_send';

export interface FytroToolDefinition {
  id: FytroToolId;
  capability: string;
  riskLevel: FytroRiskLevel;
  requiresApproval: boolean;
  isolatedExecution?: boolean;
  inputFields: string[];
}

export const FYTRO_TOOL_REGISTRY: Record<FytroToolId, FytroToolDefinition> = {
  web_search: {
    id: 'web_search',
    capability: 'Search online',
    riskLevel: 1,
    requiresApproval: false,
    inputFields: ['query'],
  },
  web_extract: {
    id: 'web_extract',
    capability: 'Extract website content',
    riskLevel: 1,
    requiresApproval: false,
    inputFields: ['url'],
  },
  file_read: {
    id: 'file_read',
    capability: 'Read uploaded files',
    riskLevel: 1,
    requiresApproval: false,
    inputFields: ['fileId'],
  },
  file_create: {
    id: 'file_create',
    capability: 'Generate documents',
    riskLevel: 1,
    requiresApproval: false,
    inputFields: ['title', 'content'],
  },
  code_execute: {
    id: 'code_execute',
    capability: 'Execute code in an isolated sandbox',
    riskLevel: 2,
    requiresApproval: true,
    isolatedExecution: true,
    inputFields: ['language', 'code'],
  },
  image_generate: {
    id: 'image_generate',
    capability: 'Generate images',
    riskLevel: 1,
    requiresApproval: false,
    inputFields: ['prompt'],
  },
  task_create: {
    id: 'task_create',
    capability: 'Create background tasks',
    riskLevel: 1,
    requiresApproval: false,
    inputFields: ['title', 'prompt', 'schedule'],
  },
  task_update: {
    id: 'task_update',
    capability: 'Update task progress',
    riskLevel: 1,
    requiresApproval: false,
    inputFields: ['taskId', 'status'],
  },
  calendar_create: {
    id: 'calendar_create',
    capability: 'Create external calendar events',
    riskLevel: 2,
    requiresApproval: true,
    inputFields: ['title', 'startTime', 'endTime'],
  },
  email_draft: {
    id: 'email_draft',
    capability: 'Prepare email drafts without sending',
    riskLevel: 1,
    requiresApproval: false,
    inputFields: ['to', 'subject', 'body'],
  },
  email_send: {
    id: 'email_send',
    capability: 'Send external emails',
    riskLevel: 2,
    requiresApproval: true,
    inputFields: ['to', 'subject', 'body'],
  },
  notification_send: {
    id: 'notification_send',
    capability: 'Notify the user',
    riskLevel: 1,
    requiresApproval: false,
    inputFields: ['title', 'body'],
  },
};

export type FytroAgentId =
  | 'researcher'
  | 'analyst'
  | 'developer'
  | 'writer'
  | 'creative'
  | 'planner'
  | 'tutor'
  | 'productivity';

export interface FytroAgentDefinition {
  id: FytroAgentId;
  name: string;
  role: string;
  instructions: string;
  permittedTools: FytroToolId[];
  maxSteps: number;
  maxTokens: number;
  riskLevel: FytroRiskLevel;
  evaluationCriteria: string[];
}

export const FYTRO_SPECIALIST_AGENTS: FytroAgentDefinition[] = [
  {
    id: 'researcher',
    name: 'Researcher',
    role: 'Internet research and source verification',
    instructions: 'Gather verifiable facts, cross-check sources, and distinguish verified evidence from assumptions.',
    permittedTools: ['web_search', 'web_extract', 'file_read', 'file_create'],
    maxSteps: 4,
    maxTokens: 1200,
    riskLevel: 1,
    evaluationCriteria: ['Sources cited accurately', 'No fabricated URLs or facts'],
  },
  {
    id: 'analyst',
    name: 'Analyst',
    role: 'Data analysis and comparisons',
    instructions: 'Compare options objectively, quantify tradeoffs, and surface anomalies or sample-size caveats.',
    permittedTools: ['file_read', 'file_create', 'web_search'],
    maxSteps: 4,
    maxTokens: 1200,
    riskLevel: 1,
    evaluationCriteria: ['Clear comparison criteria', 'Assumptions stated explicitly'],
  },
  {
    id: 'developer',
    name: 'Developer',
    role: 'Code generation and debugging',
    instructions: 'Write clean, typed, modular code, validate edge cases, and never execute untrusted code on the app server.',
    permittedTools: ['file_read', 'file_create', 'code_execute'],
    maxSteps: 5,
    maxTokens: 1600,
    riskLevel: 1,
    evaluationCriteria: ['Type-safe & handles edge cases', 'No hardcoded secrets'],
  },
  {
    id: 'writer',
    name: 'Writer',
    role: 'Documents and written content',
    instructions: 'Produce clear, well-structured prose, briefs, and email drafts without raw # markdown clutter.',
    permittedTools: ['file_read', 'file_create', 'email_draft'],
    maxSteps: 3,
    maxTokens: 1400,
    riskLevel: 1,
    evaluationCriteria: ['Matches requested tone', 'Actionable and readable'],
  },
  {
    id: 'creative',
    name: 'Creative',
    role: 'Ideas and visual creation',
    instructions: 'Explore original concepts, campaign hooks, and visual prompts.',
    permittedTools: ['image_generate', 'file_create'],
    maxSteps: 3,
    maxTokens: 1000,
    riskLevel: 1,
    evaluationCriteria: ['Original angles', 'Aligned with user goal'],
  },
  {
    id: 'planner',
    name: 'Planner',
    role: 'Strategy and project management',
    instructions: 'Break goals into concrete stages, dependencies, and realistic next milestones.',
    permittedTools: ['task_create', 'task_update', 'file_create'],
    maxSteps: 4,
    maxTokens: 1300,
    riskLevel: 1,
    evaluationCriteria: ['Clear sequence of milestones', 'Explicit user decision points'],
  },
  {
    id: 'tutor',
    name: 'Tutor',
    role: 'Teaching and learning',
    instructions: 'Explain concepts step-by-step, adapt to the learner level, and verify understanding.',
    permittedTools: ['web_search', 'file_read'],
    maxSteps: 3,
    maxTokens: 1200,
    riskLevel: 1,
    evaluationCriteria: ['Clear mental models', 'Accurate explanations'],
  },
  {
    id: 'productivity',
    name: 'Productivity',
    role: 'Tasks and scheduling',
    instructions: 'Organize tasks, reminders, and schedules while requesting approval before external calendar changes.',
    permittedTools: ['task_create', 'task_update', 'calendar_create', 'notification_send'],
    maxSteps: 4,
    maxTokens: 1000,
    riskLevel: 2,
    evaluationCriteria: ['Respects Level 2 approval gate', 'Clear deadlines'],
  },
];

export type FytroStructuredMemoryCategory =
  | 'profile'
  | 'conversational'
  | 'project'
  | 'knowledge'
  | 'procedural';

export const FYTRO_MEMORY_CATEGORIES_V2: Array<{
  id: FytroStructuredMemoryCategory;
  label: string;
  description: string;
}> = [
  { id: 'profile', label: 'Profile', description: 'User-approved preferences' },
  { id: 'conversational', label: 'Conversational', description: 'Relevant conversation context' },
  { id: 'project', label: 'Project', description: 'Decisions, tasks and milestones' },
  { id: 'knowledge', label: 'Knowledge', description: 'Retrieved and saved information' },
  { id: 'procedural', label: 'Procedural', description: 'User-approved workflows and routines' },
];
