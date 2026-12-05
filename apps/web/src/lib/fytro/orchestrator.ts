import {
  FYTRO_SYSTEM_PROMPT,
  FYTRO_DEFAULT_STAGES,
  FYTRO_SKILLS_CATALOG,
  type FytroProjectStage,
  type FytroProjectStageId,
} from '@private-voices/shared'
import { runGatewayCompletion } from './modelGateway'
import { searchWithTavily, formatTavilyContext } from './research'

/**
 * Multi-Agent Coordinator for complex "Agent" mode assignments.
 * Runs parallel specialist perspectives (Research, Analysis, Strategy/Execution)
 * and synthesizes one cohesive, verified deliverable.
 */
export async function runMultiAgentAssignment({
  goal,
  contextPrompt,
  enabledSkillIds = [],
}: {
  goal: string
  contextPrompt?: string
  enabledSkillIds?: string[]
}): Promise<string> {
  const skillGuidance = FYTRO_SKILLS_CATALOG.filter((s) => enabledSkillIds.includes(s.id))
    .map((s) => `- ${s.name}: ${s.systemInstructions}`)
    .join('\n')

  const sharedContext = [
    FYTRO_SYSTEM_PROMPT,
    skillGuidance ? `\n[Enabled Specialist Skills]\n${skillGuidance}` : '',
    contextPrompt || '',
  ]
    .filter(Boolean)
    .join('\n')

  const webResearch = await searchWithTavily(goal)
  const webContext = formatTavilyContext(webResearch)

  const [researchOut, analysisOut, strategyOut] = await Promise.all([
    runGatewayCompletion(
      [
        {
          role: 'system',
          content: `${sharedContext}\nYou are the Research Agent. Identify key facts, domain context, audience needs, and open unknowns for the assignment. Be concise and grounded.`,
        },
        { role: 'user', content: `${goal}${webContext}` },
      ],
      { mode: 'research', maxTokens: 700, temperature: 0.25 }
    ),
    runGatewayCompletion(
      [
        {
          role: 'system',
          content: `${sharedContext}\nYou are the Analysis Agent. Evaluate risks, tradeoffs, competitor/alternative approaches, and bottlenecks.`,
        },
        { role: 'user', content: goal },
      ],
      { mode: 'deep', maxTokens: 700, temperature: 0.25 }
    ),
    runGatewayCompletion(
      [
        {
          role: 'system',
          content: `${sharedContext}\nYou are the Strategy & Execution Agent. Propose concrete milestones, positioning, and immediate next actions.`,
        },
        { role: 'user', content: goal },
      ],
      { mode: 'agent', maxTokens: 700, temperature: 0.35 }
    ),
  ])

  const synthesis = await runGatewayCompletion(
    [
      {
        role: 'system',
        content: `${FYTRO_SYSTEM_PROMPT}\nYou are Fytro, Project Coordinator. Combine the Research, Analysis, and Strategy outputs below into ONE clear, well-structured, honest response. Do NOT use raw # markdown headers. Distinguish clearly between prepared recommendations and actions that require the user's decision.`,
      },
      {
        role: 'user',
        content: `Assignment:\n${goal}\n\n[Research Agent]\n${researchOut}\n\n[Analysis Agent]\n${analysisOut}\n\n[Strategy Agent]\n${strategyOut}`,
      },
    ],
    { mode: 'deep', maxTokens: 1600, temperature: 0.25 }
  )

  return synthesis
}

/**
 * Executes a specific Fytro Project stage (Discovery -> Research -> Strategy -> Preparation -> Execution -> Monitoring)
 * and produces a verified stage deliverable.
 */
export async function executeProjectStage({
  projectTitle,
  projectGoal,
  domain,
  stageId,
  previousStages = [],
  enabledSkillIds = [],
}: {
  projectTitle: string
  projectGoal: string
  domain: string
  stageId: FytroProjectStageId
  previousStages: FytroProjectStage[]
  enabledSkillIds?: string[]
}): Promise<{ output: string; nextStageId: FytroProjectStageId }> {
  const stageMeta =
    FYTRO_DEFAULT_STAGES.find((s) => s.id === stageId) || FYTRO_DEFAULT_STAGES[0]

  const priorContext = previousStages
    .filter((s) => s.status === 'completed' && s.output)
    .map((s) => `[${s.label} Completed]\n${s.output}`)
    .join('\n\n')

  const skillGuidance = FYTRO_SKILLS_CATALOG.filter((s) => enabledSkillIds.includes(s.id))
    .map((s) => `- ${s.name}: ${s.systemInstructions}`)
    .join('\n')

  const output = await runGatewayCompletion(
    [
      {
        role: 'system',
        content: `${FYTRO_SYSTEM_PROMPT}
You are executing the "${stageMeta.label}" stage of a user's Fytro Project.
Stage Responsibility: ${stageMeta.responsibility}
${skillGuidance ? `\n[Enabled Skills]\n${skillGuidance}` : ''}
Produce a concrete, structured deliverable for this stage without raw # headers, and end with 2-3 clear next steps for the user to review or approve.`,
      },
      {
        role: 'user',
        content: `Project: ${projectTitle} (${domain})\nGoal: ${projectGoal}\n\n${priorContext || 'Starting fresh at this stage.'}`,
      },
    ],
    { mode: 'research', maxTokens: 1400, temperature: 0.3 }
  )

  const idx = FYTRO_DEFAULT_STAGES.findIndex((s) => s.id === stageId)
  const nextStageId =
    idx >= 0 && idx < FYTRO_DEFAULT_STAGES.length - 1
      ? FYTRO_DEFAULT_STAGES[idx + 1].id
      : stageId

  return { output, nextStageId }
}

/**
 * Executes a Background Task assignment and returns a concise summary + full report.
 */
export async function executeBackgroundTask({
  title,
  prompt,
  projectContext,
  enabledSkillIds = [],
}: {
  title: string
  prompt: string
  projectContext?: string
  enabledSkillIds?: string[]
}): Promise<{ summary: string; report: string }> {
  const report = await runMultiAgentAssignment({
    goal: `Background Task: ${title}\n\nInstructions:\n${prompt}`,
    contextPrompt: projectContext,
    enabledSkillIds,
  })

  const firstPara =
    report
      .split('\n\n')
      .map((p) => p.trim())
      .find((p) => p.length > 0) || report.slice(0, 180)

  const summary = firstPara.length > 180 ? `${firstPara.slice(0, 177)}...` : firstPara
  return { summary, report }
}
