/**
 * dsh-speccode — speccode workflow-orchestration tools for DeepSeek Harness.
 *
 * speccode (the Claude Code workflow-orchestration plugin) is two layers: a
 * zero-dependency engine (the speccode CLI and its speccode-mcp stdio server)
 * and 23 command playbooks that are host-neutral prose. This plugin bridges
 * both into the Harness:
 *
 * - Ten engine tools are registered once per profile and proxied over stdio to
 *   a pooled speccode-mcp child per repository root (cwd = repo root, because
 *   the engine resolves the main repository itself via git).
 * - One `speccode_skill` meta tool serves the 23 SKILL.md playbooks, so an
 *   agent can fetch a command's instructions before running the flow.
 *
 * Registered once, they resolve the repository from the calling session's
 * working directory at call time, so one plugin serves every workspace.
 */

import { Broker } from './lib/broker.js'
import { findRepoRoot } from './lib/roots.js'
import { readSkill, resolveSpeccodeMcp } from './lib/skills.js'
import { readFileSync } from 'node:fs'

export const name = 'speccode'
export const inject = ['tools', 'workingDirectory']

const TOOLS_DOC = JSON.parse(readFileSync(new URL('./tools.json', import.meta.url), 'utf8'))
const TOOLS = TOOLS_DOC.tools

const DEFAULT_IDLE_MS = 10 * 60 * 1000
const DEFAULT_INIT_TIMEOUT_MS = 30 * 1000
const DEFAULT_CALL_TIMEOUT_MS = 180 * 1000

function numberFromEnv(key, fallback) {
  const raw = process.env[key]
  if (raw === undefined || raw.trim() === '') return fallback
  const value = Number(raw)
  return Number.isFinite(value) && value > 0 ? value : fallback
}

/** Render one speccode CallToolResult as model-facing text blocks. */
function renderResult(_args, value) {
  const blocks = Array.isArray(value?.content) ? value.content : []
  const text = blocks
    .filter(block => block?.type === 'text' && typeof block.text === 'string')
    .map(block => block.text)
    .join('\n\n')
  if (text !== '') return [{ type: 'text', text }]
  return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
}

/** Rewrite a spawn failure into the three remedies the user actually has. */
function wrapSpawnError(error, toolName) {
  if (error === null || typeof error !== 'object' || !/ENOSUCH|ENOENT|spawn .* ENOENT/.test(String(error.message))) {
    return error
  }
  const wrapped = new Error(
    `speccode tool "${toolName}" could not start speccode-mcp (${error.message}). ` +
    'Remedies: (1) npm i -g speccode — the npm package ships the MCP server; ' +
    '(2) point SPECCODE_MCP_BIN at a speccode checkout\u2019s bin/speccode-mcp.mjs; ' +
    '(3) keep npx on PATH so the plugin can run it via npx -y -p speccode.',
  )
  wrapped.cause = error
  return wrapped
}

/**
 * Register the speccode tools and the per-repository process pool.
 * @param ctx - Host plugin context with `tools` and `workingDirectory`.
 */
export function apply(ctx) {
  const callTimeoutMs = numberFromEnv('SPECCODE_CALL_TIMEOUT_MS', DEFAULT_CALL_TIMEOUT_MS)
  const { command, args } = resolveSpeccodeMcp()
  const broker = new Broker({
    command,
    args,
    idleMs: numberFromEnv('SPECCODE_IDLE_MS', DEFAULT_IDLE_MS),
    initTimeoutMs: numberFromEnv('SPECCODE_INIT_TIMEOUT_MS', DEFAULT_INIT_TIMEOUT_MS),
    callTimeoutMs,
  })
  ctx.effect(() => () => broker.dispose())

  for (const tool of TOOLS) {
    const isSkill = tool.name === 'speccode_skill'
    ctx.tools.register({
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema,
      output: {
        schema: {
          description: isSkill
            ? 'The full SKILL.md playbook text for the requested speccode command; follow it step by step.'
            : 'Raw MCP CallToolResult from speccode: text content blocks answering the engine query.',
        },
        render: renderResult,
      },
      timeoutMs: callTimeoutMs + 30 * 1000,
      isConcurrencySafe: () => true,
      async execute(argsIn, exec) {
        if (isSkill) {
          const text = await readSkill(argsIn.command)
          return { content: [{ type: 'text', text }] }
        }
        if (exec.agent === undefined) {
          throw new Error(`speccode tool "${tool.name}" needs an agent session; this call arrived without one`)
        }
        const cwd = await ctx.workingDirectory.ensure(exec.agent, exec.signal)
        const root = findRepoRoot(cwd)
        let client
        try {
          client = await broker.acquire(root, exec.signal)
        } catch (error) {
          throw wrapSpawnError(error, tool.name)
        }
        try {
          return await client.callTool(tool.name, argsIn, exec.signal)
        } catch (error) {
          throw wrapSpawnError(error, tool.name)
        }
      },
    })
  }
}
