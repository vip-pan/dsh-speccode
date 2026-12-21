# dsh-speccode

[![npm](https://img.shields.io/npm/v/dsh-speccode.svg)](https://www.npmjs.com/package/dsh-speccode)

Speccode workflow-orchestration tools for DeepSeek Harness, backed by the
[speccode](https://www.npmjs.com/package/speccode) engine. It registers eleven
Host tools once and decides the repository per call, so a new workspace needs
no configuration: open a session inside a git repository and the tools work.

## Install

```sh
# from npm (recommended)
dsh plugin --profile <profile> add dsh-speccode

# or straight from this repository
dsh plugin --profile <profile> add github:vip-pan/dsh-speccode
```

The desktop app's plugin manager or plugin market can also install the bundle;
the profile gains one row (`speccode`) and no client UI.

## Tools

| Tool | Purpose |
| --- | --- |
| `read-config` | Read `.speccode/config.json` (returns `config: null` when missing). |
| `write-config` | Atomically write `.speccode/config.json` (JSON as the `payload` argument). |
| `backup-config` | Copy config.json to a timestamped .bak file. |
| `default-branch` | Resolve the repository's default (trunk) branch at runtime. |
| `parse-branch` | Parse a branch name into its kind and number (`<type>/<8-hex> ...`). |
| `new-branch-id` | Mint a fresh 8-hex branch id unused locally or remotely, or validate a caller-supplied `id` so several repositories can share one feature id. |
| `query-pr` | Query pull/merge request state through the configured PR tool. |
| `run-hook` | Run the lifecycle hook configured for an event (warn-only). |
| `repo-merge-config` | Read merge settings and report whether the repo is merge-ready. |
| `contract-version` | Report prose-engine contract version, engine version, MCP versions. |
| `speccode_skill` | Serve one of the 23 command playbooks (SKILL.md) as instructions. |

The ten engine tools mirror the speccode CLI verbs 1:1; their schemas in
`tools.json` are **generated** from a live `tools/list` response (see
Development), so they cannot drift from the engine contract (currently v4).

## How it works

Each tool call resolves the calling session's working directory upwards to the
nearest repository root (`.git` directory - or file, for linked worktrees).
The plugin then starts `speccode-mcp` with its **cwd set to that root** on
first use, proxies the MCP request over stdio, and shares the process with
every other session in the same repository. Processes idle for ten minutes are
stopped. The engine resolves the *main* repository itself via git, so calls
from a linked worktree still land on the right `.speccode/`.

Binary resolution chain for the engine: `SPECCODE_MCP_BIN` - `speccode-mcp` on
`PATH` - `npx -y -p speccode speccode-mcp`.

## Using the workflows

speccode's 23 commands (init, proposing, creating-feature, executing-plans,
subagent-driven-development, ...) are prose playbooks, not code: they instruct an
agent to ask questions, call engine verbs, and validate results. Harness has no
host-level skills mechanism for plugins, so `speccode_skill` is the delivery
channel: call it with a command name to fetch the playbook, then follow the
returned instructions - calling the other tools (or the bare `speccode` CLI)
as the playbook directs. For example, project onboarding is:

1. `speccode_skill` with `command: "init"`
2. follow its questions and write the config through `write-config`

## Requirements

This plugin does not ship the speccode engine; it is an MCP client plus a
playbook reader. Install the engine once, globally:

```sh
npm i -g speccode
```

- The `speccode` npm package (>= 0.9.7) - it provides both `speccode-mcp`
  and the `skills/` playbooks this plugin serves. Older engines still answer
  the tools, but they ignore the explicit `id` argument of `new-branch-id`
  and mint a random id instead.
- Node >= 24 on `PATH` for the engine process: speccode declares
  `engines.node >= 24`. The plugin itself only needs Node >= 20.
- A git repository: speccode is a git workflow orchestrator, and calls outside
  one fail with an explicit error instead of guessing a root.

## Configuration (environment variables)

- `SPECCODE_MCP_BIN` - path to the speccode-mcp server entry (a checkout's
  `bin/speccode-mcp.mjs` works).
- `SPECCODE_SKILLS_DIR` - path to a `skills/` directory for
  `speccode_skill`; default chain is next to the resolved binary, then the
  global npm install.
- `SPECCODE_IDLE_MS` - idle milliseconds before a repository process is
  recycled (default `600000`).
- `SPECCODE_INIT_TIMEOUT_MS` - MCP initialize timeout (default `30000`).
- `SPECCODE_CALL_TIMEOUT_MS` - per-tool-call timeout (default `180000`).

## Limitations

- **Claude Code settings hooks are not followed.** speccode's
  `hooks/hooks.json` is Claude Code-shaped. The engine's own lifecycle hooks
  (16 events, configured through `.speccode/config.json`) are host-neutral
  and work as usual via `run-hook` and the flows.
- **Subagent dispatch is not implemented.** Playbooks that spawn subagents
  (SDD) rely on the host's own agent-session abilities; this plugin only
  delivers the prose.
- **Lite vs full.** The tools channel is the full engine (it is running);
  playbooks that shell out to `speccode <verb>` still need the CLI on
  `PATH`. Both channels coexist; install the engine globally to get both.
- A call without an agent session (for example directly in a CLI harness
  without an agent) fails instead of guessing a repository.

## Development

`tools.json` is a generated artifact. Regenerate it against a speccode
checkout (or any reachable speccode-mcp) whenever the engine contract moves:

```sh
# against a checkout of the engine release you target (for example tag v0.9.7)
node tools/gen-tools-json.mjs /path/to/speccode
```

The generation command, the speccode version and the contract version are
recorded inside the file. The 23 command names are stable and pinned in the
same file's `speccodeCommands` enum.

```sh
node tools/test-plugin.mjs      # offline: registration, render, agent requirement, skills
node tools/test-broker.mjs      # offline: repository-root discovery, binary chain

# end-to-end, needs a repository and the engine:
SPECCODE_TEST_REPO=/path/to/repo \
SPECCODE_MCP_BIN=/path/to/speccode/bin/speccode-mcp.mjs \
  node tools/test-plugin.mjs
```

## Releasing

Releases are published by GitHub Actions through npm trusted publishing
(OIDC), so no tokens are stored in the repository:

```sh
npm version patch --no-git-tag-version   # or edit package.json
git commit -am "chore: release vX.Y.Z"
git tag vX.Y.Z
git push origin main --tags
```

The `Publish Package` workflow verifies the tool contract, then runs
`npm publish --provenance` against the npm registry. One-time setup: trust
this repository for the npm package with `npx npm@latest trust github
dsh-speccode --file .github/workflows/publish.yml --repo vip-pan/dsh-speccode
--allow-publish --allow-stage-publish -y` (needs the package to exist on npm
first; publish v0.1.0 manually from a checkout).

## License

MIT
