/**
 * Resolve and read the 23 speccode command playbooks (skills/<command>/SKILL.md).
 *
 * The npm `speccode` package ships every SKILL.md inside its `skills/`
 * directory (`files` whitelist: bin, lib, skills, hooks, references), so once
 * the engine is installed the playbooks are on disk too. DeepSeek Harness has
 * no host-level skills mechanism for third-party plugins, which is why this
 * plugin serves them through the `speccode_skill` meta tool instead: the agent
 * calls it to fetch a command's prose, then follows those instructions.
 *
 * Resolution chain for the skills directory:
 *   1. `SPECCODE_SKILLS_DIR` — explicit override.
 *   2. Sibling of the resolved `speccode-mcp` binary (`../skills` next to the
 *      package's `bin/` directory).
 *   3. `<npm root -g>/speccode/skills` — the global npm install.
 */

import { execFile } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

let globalRootCache

/** Resolve a bare command name to an absolute path via PATH, or null. */
export function resolveOnPath(name) {
  const path = process.env.PATH ?? ''
  for (const dir of path.split(delimiter)) {
    if (dir === '') continue
    const candidate = join(dir, name)
    if (existsSync(candidate)) return candidate
  }
  return null
}

/** Locate the speccode MCP server binary: explicit override, PATH, npx. */
export function resolveSpeccodeMcp() {
  const override = process.env.SPECCODE_MCP_BIN
  if (override !== undefined && override.trim() !== '') {
    return { command: resolve(override.trim()), args: [] }
  }
  const onPath = resolveOnPath('speccode-mcp')
  if (onPath !== null) return { command: onPath, args: [] }
  // Last resort: npx fetches/runs the published package on demand.
  return { command: 'npx', args: ['-y', '-p', 'speccode', 'speccode-mcp'] }
}

async function npmGlobalRoot() {
  if (globalRootCache !== undefined) return globalRootCache
  try {
    const { stdout } = await execFileAsync('npm', ['root', '-g'], { timeout: 15_000 })
    globalRootCache = stdout.trim()
  } catch {
    globalRootCache = ''
  }
  return globalRootCache
}

/** Walk the resolution chain and return an existing skills directory, or null. */
export async function resolveSkillsDir() {
  const override = process.env.SPECCODE_SKILLS_DIR
  if (override !== undefined && override.trim() !== '') {
    const dir = resolve(override.trim())
    return existsSync(dir) ? dir : null
  }
  // Sibling of the binary actually used to serve MCP (covers SPECCODE_MCP_BIN
  // pointing into a checkout or a global install).
  const { command } = resolveSpeccodeMcp()
  if (isAbsolute(command)) {
    const sibling = resolve(dirname(command), '..', 'skills')
    if (existsSync(sibling)) return sibling
  }
  const onPath = resolveOnPath('speccode-mcp')
  if (onPath !== null) {
    const sibling = resolve(dirname(onPath), '..', 'skills')
    if (existsSync(sibling)) return sibling
  }
  const globalRoot = await npmGlobalRoot()
  if (globalRoot !== '') {
    const candidate = join(globalRoot, 'speccode', 'skills')
    if (existsSync(candidate)) return candidate
  }
  // A plain user-level install keeps a predictable layout too.
  const homeCandidate = join(homedir(), '.npm-global', 'lib', 'node_modules', 'speccode', 'skills')
  if (existsSync(homeCandidate)) return homeCandidate
  return null
}

/** The 23 command names, as of the generated tools.json's speccode version. */
export const SPECCODE_COMMANDS = JSON.parse(
  readFileSync(new URL('../tools.json', import.meta.url), 'utf8'),
).speccodeCommands

/**
 * Read one command playbook.
 * @returns the full SKILL.md text.
 * @throws with the available command list when the directory or command is unknown.
 */
export async function readSkill(command) {
  const dir = await resolveSkillsDir()
  if (dir === null) {
    throw new Error(
      'speccode_skill could not locate the speccode skills directory. ' +
      'Install the engine globally (npm i -g speccode), or point SPECCODE_SKILLS_DIR at its skills/ directory. ' +
      'Known commands: ' + SPECCODE_COMMANDS.join(', '),
    )
  }
  const file = join(dir, command, 'SKILL.md')
  if (!existsSync(file)) {
    throw new Error(
      `speccode_skill: unknown command "${command}". Known commands: ${SPECCODE_COMMANDS.join(', ')}`,
    )
  }
  return readFileSync(file, 'utf8')
}
