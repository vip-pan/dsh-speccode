---
tier: 1
---

# Proposal: 5f2bb283-sync-speccode-0-9-7

## Why

speccode 0.9.7 (contract still v4) adds an optional `id` argument to `new-branch-id` so several repositories can share one feature id; engines older than 0.9.7 silently ignore that argument and mint a random id instead. dsh-speccode 0.1.0 still records `speccodeVersion: 0.9.3` in `tools.json` and its README asks for speccode `>= 0.9.3`, so the declared tool surface and the stated requirement trail the engine users actually run.

## What Changes

- Regenerate `tools.json` from a clean checkout of speccode tag `v0.9.7`: `speccodeVersion` 0.9.3 → 0.9.7; `new-branch-id` gains the optional `id` property (`[0-9a-f]{8}`) and its description mentions validating an explicit id. Contract version stays 4; the 11-tool list and the 23-command enum are unchanged.
- README: Requirements ask for speccode `>= 0.9.7`; the Tools table documents that `new-branch-id` accepts an explicit `id` to validate or reuse across repositories; a note states that the engine process needs Node >= 24 on `PATH` (the plugin's own `engines.node` stays `>= 20`).
- `tools/test-broker.mjs` E2E: assert that `new-branch-id` with `{id: "abcdef12"}` returns the same id and that an invalid id is rejected, so a regression to an engine that ignores the argument is caught.
- `package.json` version 0.1.0 → 0.1.1; pushing tag `v0.1.1` runs the OIDC publish workflow.

No BREAKING change: the `id` argument is optional and older engines keep working (they ignore it).

## Capabilities

None added or modified. The plugin's own capabilities are unchanged; only the generated engine schema and its documentation move. This is a light change (version sync chore), so there is no design.md and `specs/` is empty.

## Impact

- `tools.json` (generated) - loaded by `index.js` at registration; the new optional property is additive.
- `README.md` - Tools table, Requirements, Development.
- `tools/test-broker.mjs` - E2E assertions.
- `package.json` - version only.
- Release: tag `v0.1.1` → `.github/workflows/publish.yml`.
