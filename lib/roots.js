/**
 * Resolve which repository a speccode call belongs to, starting from the
 * session's current working directory.
 *
 * speccode is a git workflow orchestrator: every engine verb resolves the
 * *main* repository root itself (via git rev-parse), so this plugin only needs
 * the nearest enclosing repository to use as the MCP child's cwd. A linked
 * worktree's `.git` is a file, not a directory — both count.
 */

import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

/**
 * Walk up from `start` and return the nearest ancestor containing `.git`.
 * @throws when `start` is not inside a git repository — speccode has no
 * meaning outside one, so failing loud beats guessing a root.
 */
export function findRepoRoot(start) {
  const cwd = resolve(start)
  let directory = cwd
  for (;;) {
    if (existsSync(join(directory, '.git'))) return directory
    const parent = dirname(directory)
    if (parent === directory) {
      throw new Error(`speccode needs a git repository: no `.git` found between ${cwd} and its ancestors`)
    }
    directory = parent
  }
}
