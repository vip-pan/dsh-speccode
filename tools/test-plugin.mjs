import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { apply } from '../index.js'

const toolsDoc = JSON.parse(readFileSync(new URL('../tools.json', import.meta.url), 'utf8'))

const registered = []
const disposers = []
let ensureCalls = 0

const ctx = {
  tools: { register(definition) { registered.push(definition); return () => {} } },
  effect(setup) { disposers.push(setup()) },
  workingDirectory: {
    async ensure(agent) {
      ensureCalls += 1
      assert.ok(agent, 'agent must be forwarded')
      return agent.cwd
    },
  },
}

apply(ctx)
assert.equal(registered.length, 11, 'ten engine tools plus speccode_skill must register')
const names = registered.map(tool => tool.name)
assert.deepEqual(names, toolsDoc.tools.map(tool => tool.name), 'registration order must match tools.json')
for (const tool of registered) {
  assert.equal(typeof tool.description, 'string')
  assert.equal(tool.parameters?.type, 'object', `${tool.name} parameters must be an object schema`)
  assert.equal(typeof tool.output?.render, 'function')
  assert.equal(typeof tool.execute, 'function')
  assert.ok(tool.timeoutMs > 0)
}
const engineNames = names.filter(name => name !== 'speccode_skill')
assert.deepEqual(engineNames.sort(), [
  'backup-config', 'contract-version', 'default-branch', 'new-branch-id', 'parse-branch',
  'query-pr', 'read-config', 'repo-merge-config', 'run-hook', 'write-config',
])
const skillTool = registered.find(tool => tool.name === 'speccode_skill')
assert.deepEqual(skillTool.parameters.required, ['command'])
assert.deepEqual(skillTool.parameters.properties.command.enum, toolsDoc.speccodeCommands)
console.log('registered:', names.join(', '))

// The meta tool renders SKILL.md text as model-facing blocks.
const rendered = skillTool.output.render({}, { content: [{ type: 'text', text: '# playbook' }] })
assert.deepEqual(rendered, [{ type: 'text', text: '# playbook' }])
assert.equal(rendered.length, 1)

// A bridged call without an agent must fail clearly instead of guessing a repository.
const readConfig = registered.find(tool => tool.name === 'read-config')
await assert.rejects(
  readConfig.execute({}, { signal: new AbortController().signal }),
  /needs an agent session/,
)
console.log('agent requirement ok')

// speccode_skill resolves the skills directory and serves a playbook.
const scratch = await mkdtemp(join(tmpdir(), 'dsh-speccode-'))
try {
  const fakeSkills = join(scratch, 'skills')
  await mkdir(join(fakeSkills, 'creating-feature'), { recursive: true })
  await writeFile(join(fakeSkills, 'creating-feature', 'SKILL.md'), '# creating-feature playbook\n\nStep one.', 'utf8')
  process.env.SPECCODE_SKILLS_DIR = fakeSkills
  const result = await skillTool.execute(
    { command: 'creating-feature' },
    { signal: new AbortController().signal },
  )
  assert.match(result.content[0].text, /^# creating-feature playbook/)
  const blocks = skillTool.output.render({}, result)
  assert.equal(blocks[0].type, 'text')
  console.log('speccode_skill read ok')

  await assert.rejects(
    skillTool.execute({ command: 'no-such-command' }, { signal: new AbortController().signal }),
    error => /unknown command/.test(error.message) && error.message.includes('creating-feature'),
  )
  console.log('unknown command rejected with the command list')
} finally {
  delete process.env.SPECCODE_SKILLS_DIR
  await rm(scratch, { recursive: true, force: true })
}

// End-to-end through the plugin entry point needs a real repository with the engine.
const repo = process.env.SPECCODE_TEST_REPO
if (repo === undefined) {
  await Promise.all(disposers.map(dispose => dispose?.()))
  console.log('SKIP execute tests: set SPECCODE_TEST_REPO (and SPECCODE_MCP_BIN when the engine is not on PATH)')
  process.exit(0)
}

const result = await readConfig.execute(
  {},
  { agent: { cwd: repo }, signal: new AbortController().signal, arguments: {} },
)
assert.equal(typeof result.content?.[0]?.text, 'string')
assert.equal(ensureCalls, 1, 'the working directory must be resolved once')
const blocks = readConfig.output.render({}, result)
assert.equal(blocks[0].type, 'text')
console.log('read-config render:', blocks[0].text.split('\n')[0], '| ensure calls:', ensureCalls)
console.log('execute test passed against', repo)
await Promise.all(disposers.map(dispose => dispose?.()))

console.log('ALL PLUGIN TESTS PASSED')
