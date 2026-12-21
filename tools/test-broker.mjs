import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Broker } from '../lib/broker.js'
import { findRepoRoot } from '../lib/roots.js'
import { resolveOnPath, resolveSpeccodeMcp } from '../lib/skills.js'

// Root discovery is pure filesystem logic, so it needs no engine.
const scratch = await mkdtemp(join(tmpdir(), 'dsh-speccode-'))
try {
  const plain = join(scratch, 'plain-git-repo')
  await mkdir(join(plain, '.git'), { recursive: true })
  await mkdir(join(plain, 'src', 'main'), { recursive: true })
  assert.equal(findRepoRoot(plain), plain)
  assert.equal(findRepoRoot(join(plain, 'src', 'main')), plain)

  // A linked worktree's .git is a file.
  const worktree = join(scratch, 'linked-worktree')
  await mkdir(worktree, { recursive: true })
  await writeFile(join(worktree, '.git'), 'gitdir: /somewhere/else\n', 'utf8')
  assert.equal(findRepoRoot(worktree), worktree)

  // Outside any repository the plugin must fail loud, not guess.
  const bare = join(scratch, 'not-a-repo', 'deep')
  await mkdir(bare, { recursive: true })
  assert.throws(() => findRepoRoot(bare), /needs a git repository/)
  console.log('root discovery ok')

  // Binary resolution chain: explicit override wins; bare names pass through.
  // Save the caller's override and restore it afterwards — the E2E section
  // below re-resolves the binary and must see the real environment.
  const savedMcpBin = process.env.SPECCODE_MCP_BIN
  const fakeBin = join(scratch, 'speccode-mcp')
  await writeFile(fakeBin, '#!/bin/sh\n', 'utf8')
  process.env.SPECCODE_MCP_BIN = fakeBin
  const overridden = resolveSpeccodeMcp()
  assert.equal(overridden.command, fakeBin)
  assert.deepEqual(overridden.args, [])
  delete process.env.SPECCODE_MCP_BIN
  assert.throws(() => findRepoRoot(bare), /needs a git repository/)
  const fallback = resolveSpeccodeMcp()
  assert.ok(['npx', 'speccode-mcp'].includes(fallback.command) || resolveOnPath('speccode-mcp') !== null,
    'fallback must be PATH speccode-mcp or the npx chain')
  console.log('binary resolution ok:', fallback.command, fallback.args.join(' '))
  if (savedMcpBin === undefined) delete process.env.SPECCODE_MCP_BIN
  else process.env.SPECCODE_MCP_BIN = savedMcpBin
} finally {
  await rm(scratch, { recursive: true, force: true })
}

// Everything below needs a real repository and the engine.
const repo = process.env.SPECCODE_TEST_REPO
if (repo === undefined) {
  console.log('SKIP broker tests: set SPECCODE_TEST_REPO to a git repository (plus SPECCODE_MCP_BIN when speccode-mcp is not on PATH)')
  process.exit(0)
}

const { command, args } = resolveSpeccodeMcp()
const broker = new Broker({ command, args, idleMs: 60_000, initTimeoutMs: 30_000, callTimeoutMs: 120_000 })
try {
  const first = await broker.acquire(repo, AbortSignal.timeout(60_000))
  assert.equal(first.alive, true)
  const version = await first.callTool('contract-version', {})
  console.log('contract-version:', version.content?.[0]?.text?.slice(0, 200))

  // Same root => same reused client; concurrent calls must both settle.
  const again = await broker.acquire(repo, AbortSignal.timeout(60_000))
  assert.equal(again, first, 'same repository must reuse one client')
  const [a, b] = await Promise.all([
    first.callTool('read-config', {}),
    first.callTool('new-branch-id', {}),
  ])
  assert.ok(a.content?.[0]?.text?.length > 0)
  assert.match(b.content?.[0]?.text ?? '', /[0-9a-f]{8}/, 'new-branch-id must yield 8 hex chars')
  console.log('concurrent calls ok')

  // An explicit id is validated and returned as-is (speccode >= 0.9.7);
  // older engines ignored the argument and minted a random id instead.
  const reused = JSON.parse((await first.callTool('new-branch-id', { id: 'abcdef12' })).content[0].text.match(/\{[\s\S]*\}/)?.[0] ?? '{}')
  assert.equal(reused.ok, true)
  assert.equal(reused.id, 'abcdef12', 'an explicit id must be reused, not replaced')
  console.log('new-branch-id explicit id ok')

  // An invalid explicit id is rejected instead of silently ignored.
  await assert.rejects(
    first.callTool('new-branch-id', { id: 'ABC' }),
    error => error.name === 'SpeccodeToolError' && /invalid branch id/.test(error.message),
  )
  console.log('new-branch-id invalid id rejected')

  const branch = process.env.SPECCODE_TEST_BRANCH ?? 'feature/1a2b3c4d-test-branch'
  const parsed = await first.callTool('parse-branch', { branch })
  assert.ok(parsed.content?.[0]?.text?.length > 0)
  console.log('parse-branch:', parsed.content[0].text.slice(0, 160))

  // Cancellation must reject promptly with an AbortError.
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(
    first.callTool('default-branch', {}, controller.signal),
    error => error.name === 'AbortError',
  )
  console.log('abort ok')

  // An uninitialized repository passes the engine answer straight through.
  const cfg = JSON.parse((await first.callTool('read-config', {})).content[0].text.match(/\{[\s\S]*\}/)?.[0] ?? '{}')
  if (cfg.config === null) console.log('uninitialized repo: config:null passed through without error')
  else console.log('initialized repo: config keys:', Object.keys(cfg.config ?? {}).join(', '))
} finally {
  broker.dispose()
}
console.log('ALL BROKER TESTS PASSED')
