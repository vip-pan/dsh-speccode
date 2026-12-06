#!/usr/bin/env node
/**
 * Regenerate tools.json from a live speccode-mcp server.
 *
 * Never hand-edit tools.json: the ten engine tool schemas are copied verbatim
 * from the server's tools/list response, so the plugin's registered surface
 * tracks the engine contract (currently version 4) instead of drifting from it.
 * The speccode_skill meta entry is appended here, with the command enum taken
 * from the skills/ directory listing of the same source.
 *
 * Usage:
 *   node tools/gen-tools-json.mjs <speccode-checkout-or-mcp-bin> [skills-dir]
 *
 * Examples:
 *   node tools/gen-tools-json.mjs /path/to/speccode-development
 *   node tools/gen-tools-json.mjs /path/to/speccode-development/bin/speccode-mcp.mjs
 *   node tools/gen-tools-json.mjs speccode-mcp
 *
 * The generation command is recorded inside tools.json (JSON has no comments),
 * together with the speccode version the server reported.
 */

import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { McpClient } from '../lib/mcp-client.js'

const source = process.argv[2] ?? resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'speccode-development')
let command
let args = []
let skillsDir = process.argv[3]

if (isAbsolute(source) && existsSync(source) && source.endsWith('.mjs')) {
  command = process.execPath
  args = [resolve(source)]
} else if (isAbsolute(source) && existsSync(join(source, 'bin', 'speccode-mcp.mjs'))) {
  command = process.execPath
  args = [join(source, 'bin', 'speccode-mcp.mjs')]
  if (skillsDir === undefined && existsSync(join(source, 'skills'))) skillsDir = join(source, 'skills')
} else {
  command = source // bare name resolved from PATH (e.g. a global install)
}

if (skillsDir === undefined && command === 'speccode-mcp') {
  skillsDir = resolve(dirname(command), '..', 'skills')
}
if (skillsDir === undefined || !existsSync(skillsDir)) {
  console.error('gen-tools-json: cannot locate a skills directory; pass one as the second argument')
  process.exit(1)
}

const commands = readdirSync(skillsDir, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync(join(skillsDir, entry.name, 'SKILL.md')))
  .map(entry => entry.name)
  .sort()
if (commands.length === 0) {
  console.error('gen-tools-json: no SKILL.md found under ' + skillsDir)
  process.exit(1)
}

const client = new McpClient({ command, args, cwd: process.cwd(), initTimeoutMs: 30_000, callTimeoutMs: 30_000 })
try {
  const init = await client.start()
  const engineVersion = init?.serverInfo?.version ?? 'unknown'
  const contractVersion = typeof init?.instructions === 'string'
    ? (init.instructions.match(/contract version (\d+)/)?.[1] ?? 'unknown')
    : 'unknown'
  const tools = await client.listTools()
  if (tools.length === 0) {
    console.error('gen-tools-json: the server returned an empty tool list')
    process.exit(1)
  }

  const doc = {
    generatedBy: 'node tools/gen-tools-json.mjs ' + [source, skillsDir].filter(Boolean).join(' '),
    speccodeVersion: engineVersion,
    contractVersion,
    speccodeCommands: commands,
    tools: [
      ...tools.map(tool => ({ name: tool.name, description: tool.description, inputSchema: tool.inputSchema })),
      {
        name: 'speccode_skill',
        description:
          'Fetch the full instruction playbook (SKILL.md prose) for one speccode workflow command. ' +
          'Call this before running a speccode flow: the returned text tells you which questions to ask, ' +
          'which engine tools or CLI verbs to invoke, and how to validate the result.',
        inputSchema: {
          type: 'object',
          properties: {
            command: {
              description: 'One speccode workflow command name.',
              enum: commands,
              type: 'string',
            },
          },
          required: ['command'],
        },
      },
    ],
  }
  const out = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'tools.json')
  writeFileSync(out, JSON.stringify(doc, null, 2) + '\n')
  console.log('wrote', out, '| speccode', engineVersion, '| contract v' + contractVersion, '|', doc.tools.length, 'tools |', commands.length, 'commands')
} finally {
  client.dispose()
}
