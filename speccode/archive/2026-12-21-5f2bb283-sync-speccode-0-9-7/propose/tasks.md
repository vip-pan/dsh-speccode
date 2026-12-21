# Tasks: 5f2bb283-sync-speccode-0-9-7

## 1. Regenerate tools.json from speccode v0.9.7

- [x] 1.1 Create a temporary detached worktree of the speccode repository at tag `v0.9.7` (outside this repository) and confirm its `package.json` version is 0.9.7.
- [x] 1.2 Run `node tools/gen-tools-json.mjs <that worktree>`; confirm the output reports speccode 0.9.7, contract v4, 11 tools and 23 commands.
- [x] 1.3 Review `git diff tools.json`: only `generatedBy`, `speccodeVersion` and the `new-branch-id` schema/description may change; `speccodeCommands` and the other nine engine tool schemas must be byte-identical.
- [x] 1.4 Remove the temporary worktree.

## 2. README

- [x] 2.1 Tools table: the `new-branch-id` row mentions the optional explicit `id` (validate or reuse across repositories).
- [x] 2.2 Requirements: speccode `>= 0.9.7`, why (older engines ignore the explicit `id`), and that the engine process needs Node >= 24 on `PATH`.
- [x] 2.3 Development: the regeneration example points at a tagged checkout.

## 3. Tests

- [x] 3.1 `tools/test-broker.mjs` E2E: `new-branch-id` with `{id: "abcdef12"}` returns `{ok: true, id: "abcdef12"}`.
- [x] 3.2 `tools/test-broker.mjs` E2E: an invalid explicit id is rejected with the engine's `invalid branch id` error instead of being ignored.

## 4. Version

- [x] 4.1 Bump `package.json` to 0.1.1.

## 5. Verification

- [x] 5.1 `node tools/test-plugin.mjs` and `node tools/test-broker.mjs` pass offline.
- [x] 5.2 With `SPECCODE_TEST_REPO` set to this worktree, both E2E suites pass against the installed 0.9.7 engine.
- [x] 5.3 `npm pack --dry-run` lists the expected files with version 0.1.1.
