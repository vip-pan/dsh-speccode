# feature/5f2bb283-sync-speccode-0-9-7 — 清单文档

> 本文件是需求的单一事实来源:探索结论、子变更状态与变更记录都在这里,随 feature 分支入库。feature 分支只维护本文件,不做任何实现;实现全部在子变更分支。

## 概要

- **目标**:把 dsh-speccode 与 speccode 0.9.7 对齐并发布 0.1.1:用 v0.9.7 tag 重生成 `tools.json`(speccodeVersion 0.9.7、`new-branch-id` 新增可选 `id` 参数),README 补充 `new-branch-id` 的 id 校验说明与引擎进程需 Node >= 24 的要求,E2E 增加 `{id:'abcdef12'}` 原样返回断言,`package.json` 0.1.0 → 0.1.1,推送 tag `v0.1.1` 触发 OIDC 发布。
- **动机**:speccode 已发布 0.9.7(contract 仍为 v4),`new-branch-id` 新增 `--id <8-hex>` 用于多仓复用 feature-id;0.9.3 会静默忽略该参数(返回随机 id),只有 >= 0.9.7 才会校验并原样返回。插件当前 `tools.json` 标注 speccodeVersion 0.9.3,与用户实际安装的引擎漂移,README 也未声明该差异。
- **范围**:(1) 从 speccode v0.9.7 tag 的干净检出运行 `tools/gen-tools-json.mjs` 重生成 `tools.json`;(2) README:Requirements 改为 speccode >= 0.9.7、补充 `new-branch-id` 校验给定 id 的说明、注明引擎进程需要 PATH 上 Node >= 24,`engines.node` 保持 >= 20;(3) `tools/test-broker.mjs` E2E 段增加 `new-branch-id {id:'abcdef12'}` 原样返回断言;(4) `package.json` 版本 0.1.1;(5) 提交、打 tag `v0.1.1` 并推送,由 `.github/workflows/publish.yml` 发布。
- **不做**:不改 `engines.dsh` 范围;不提升 `engines.node`;不改生产代码(`index.js`、`lib/`);不修改 speccode 引擎;不修改 `.gitignore`;不处理 npm 的人工发布步骤(OIDC trusted publishing 自动完成)。
- **关联仓库**:无

## 约定

- **写入方式**:本文件只经 feature worktree 修改,提交落在 feature 分支;不在子变更 worktree 里改手里的副本。
- **已落地的子变更**不能改删,只能新增一个子变更去修正;清单归档后(PR 合并前)的小修正按 `finishing-feature`「PR 阶段的修正」处理。
- **子变更状态表**由 creating-feature 在创建时预填(`planned` 行,来自探索结论里列出的子变更),再由 creating-worktree 在创建子变更时翻成 `in_progress` 并填上分支名;testing 把合入测试分支的行翻成 `testing`,finishing-worktree 把落地的行翻成 `done`;`cancelled` 只经 feature 分支上的显式编辑(先经 finishing-worktree 的丢弃路径清理其 worktree 与分支,再改行并写一条带该子变更 slug 标签的变更记录条目,同一提交,路径限定),已落地的行不能取消。
- **测试来源**:(待填写——首次 `/speccode:testing` 时询问:本地运行 / 推送后 CI / 人工测试)
- **测试命令**:(待填写——首次 `/speccode:testing` 时按标记文件探测并确认)
- **跨仓协同**:多仓同一需求在「子变更状态表」的「依赖」列区分仓内依赖(`<子变更>`)与跨仓依赖(`<repo>:<sub-slug>`,开 worktree 前提醒确认对方就绪);影响兄弟仓库契约或实现的变更记录在正文注明受影响仓库(如 `影响: <repo>`),并在对应兄弟仓清单同步补一条无标签的 feature 级待确认条目(如 `- [ ] <YYYY-MM-DD> 来自 <repo>: <内容>`),以复用各仓既有 `finishing-feature` 门禁。
- **变更记录**:条目形如 `- [ ] (<子 slug>) <YYYY-MM-DD> <改了什么、为什么、影响谁>`——括号里的 slug 把条目归属到该子变更(`<子 slug>` = 清单「子变更」列的值),无标签 = feature 级;确认改 `- [x]`,驳回改 `- [x]` 并以「已驳回:」开头(条目保留);确认与驳回都只在 feature 分支上改(路径限定提交;驳回要写明后续处理),不在子变更 worktree 里改;状态表的增/改/删与其记录条目在同一个提交里写全;子变更执行中产生的裁决由做出裁决的会话以带标签的条目直接写到 feature 分支(路径限定提交)。子变更落地前,它的待确认条目必须清零(`finishing-worktree`);发 PR 前,全表必须清零(`finishing-feature`)。清单归档后(PR 合并前)的修正条目直接写 `- [x]`、以「PR 阶段的修正:」开头(`finishing-feature`):它表示修正由用户发起,不是逐条确认。

## 子变更状态表

| 子变更 | 分支 | 依赖 | 状态 | 说明 |
|---|---|---|---|---|
| 5f2bb283-sync-speccode-0-9-7 | worktree/5f2bb283-sync-speccode-0-9-7 | — | in_progress | 从 v0.9.7 重生成 tools.json,README 补 id 校验与 Node >= 24 说明,E2E 加 id 断言,版本 0.1.1 |

状态取值:`planned` 计划未开工、`in_progress` 开发中、`testing` 测试分支循环中、`done` 已落地、`cancelled` 已取消。依赖列:仓内写 `<子变更>`,跨仓写 `<repo>:<sub-slug>`,无依赖写 `—`。

## 留给 proposing 的细节

## 变更记录

- 2026-12-21 建立需求。
