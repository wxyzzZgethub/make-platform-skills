---
name: make-app-delivery
description: 交付 Make 应用代码。适用于首次拉取或克隆应用、更新已有 Make 项目、部署前预检、部署到 Beta、查看构建进度或部署日志、发布到正式环境及发布后验收。覆盖 makecli app clone、app pull、app deploy、app promote 和 logs deploy；不负责 DSL 建模、修改应用打包结构或通用 Git 运维。
metadata:
  version: 0.1.0
---

# Make 应用代码交付

按用户当前请求进入对应流程。拉取、部署、查询进度和正式发布可独立执行；查状态或日志时使用只读命令。

## 凭证和环境

1. 先用目标子命令的 `--help` 核对命令和参数。检查拉取能力时直接执行 `makecli app clone --help` 或 `makecli app pull --help`，旧版 CLI 可能在 `makecli app --help` 中隐藏这两个命令。缺少命令时说明 CLI 版本限制和升级路径，不回退到系统 Git。
2. 根据用户指定的选项、环境和现有配置确定 Make 后端 `context` 和凭证 `profile`。同一交付任务的拉取、部署、查询和发布沿用这组选择。`--context` 选择后端，`app deploy` 在该后端部署到 Beta，`app promote` 把该 Beta 发布到配对的 Prod 应用。
3. 验证凭证，JSON 的 `valid` 为 `true` 时继续。默认凭证缺失或过期时，让用户在终端完成 `makecli login --context <context> --profile <profile>` 再验证。若无效的凭证来自环境变量或命令选项覆盖，先处理该覆盖值。网络或权限错误按具体错误判断。

```bash
makecli configure verify --context <context> --profile <profile> --output=json
```

## 同步应用代码

使用 Make 凭证访问应用 Beta 仓库的 `main`，其最新提交可能尚未成功部署。通过 HTTPS 对 Make 仓库运行系统 `git clone`、`git pull`、`git fetch` 或 `git push` 可能打开 Git Credential Manager 登录页。拉取和部署分别使用对应的 Make 命令，它们通过临时远端访问仓库。`git status`、`git log` 和 `git diff` 可检查本地状态。

### 首次拉取

在目标父目录运行。将 `<appKey>` 替换为确认的应用键。项目落到 `./<appKey>`；目标目录可以不存在、为空，或是同一应用的干净 Git 仓库。保留已有文件和修改，遇到目录冲突或脏工作区时先处理该阻塞。

```bash
makecli app clone <appKey> --context <context> --profile <profile>
```

### 更新已有项目

在包含 `apps/dsl/app.yaml` 的 Git 项目根目录运行。命令从清单读取应用键，要求工作区干净。开始前可用 `git status --short` 检查本地修改。

```bash
makecli app pull --context <context> --profile <profile>
```

- 可快进时更新当前分支。本地已包含远端提交时报告已是最新。
- 双方分叉时，远端提交已取回至 `make/main`，当前分支和工作区保留原状。用 `git log --left-right --oneline HEAD...make/main` 和 `git diff HEAD make/main` 查看差异，按项目分支规则处理。对于部署交接，完成冲突处理和验证后再返回部署流程。
- CLI 报工作区不干净而 `git status --short` 没有输出时，保留现有文件并报告两边的检查结果，核对当前 CLI 的 worktree 支持。
- Beta 仓库尚无 `main` 时，报告暂无可拉取提交。首次部署需有相应的用户授权。

## 部署到 Beta

部署把项目当前已提交的代码推到 Make 的 Beta 仓库，触发平台构建和环境更新。构建成功后还要核对 Beta 实际运行的版本。

1. 在项目根目录读取 `apps/dsl/app.yaml` 的应用键，确认应用已注册。按项目声明的工具链运行发布门禁。新建或明确迁移到 pnpm 的项目有 `verify:publish` 时，运行 `corepack pnpm run verify:publish`。既有应用沿用其声明的包管理器和等效门禁，打包和产物检查按 `make-app-runtime` 执行。把 `--context` 和 `--profile` 传给对应的 `makecli` 命令。
2. 运行 `makecli preflight` 检查平台构建规范。检查 `git status` 和待部署提交，只纳入本次部署范围内的变更。`app deploy` 读取已提交的 `HEAD`，要求工作区干净。
3. 推送到 Beta 并等待构建结果。遇到 `non-fast-forward`，回到「同步应用代码」，保留本地提交并处理分叉，验证后再部署。同步过程中避免强制推送。

```bash
makecli preflight
makecli app deploy --context <context> --profile <profile> --wait
```

退出码 `0` 表示构建成功，`2` 表示失败或取消，`124` 表示本地等待超时，远端任务可能仍在运行。超时后按当前提交继续查询或等待，命令见「查询进度和日志」。

### 部署后验收

用 `makecli app info <appKey> --context <context> --profile <profile>` 确认 Beta 显示 `Ready`，且提交等于本次部署的版本。报告 Beta URL、构建和提交，以及已完成的验收。浏览器登录或业务操作仅在实际完成时记为已验证。

构建已通过验收、需要用户决定是否继续时，给出「发布到 prod 环境上」入口。已经收到发布授权就进入正式发布流程。待完成或失败的构建，以及代码提交和 Console 配置都已确认发布的版本，无需展示入口。提交相同仍需检查 Console 配置是否有待发布改动。

支持 Codex 后续操作的客户端可使用下方操作入口。先用核实过的非敏感值替换占位符，再以普通 Markdown 列表项输出。其他客户端可提示用户输入「发布到 prod 环境上」。展示入口后，等用户提交或明确授权再发布。

```markdown
- :codex-followup[发布到 prod 环境上]{prompt="将应用 <appKey> 在 Make 后端 <context>、凭证配置 <profile> 下刚完成的 Beta 构建 <buildId>（提交 <commitSha>）发布到同一后端的正式环境。先核对 Beta 仍是该构建，若已变化则说明差异并等待确认。发布后验证 Prod Ready、健康接口和统一登录响应。"}
```

## 查询进度和日志

Beta 的 `--status` 按当前 `HEAD` 查询。先确认它仍是目标提交。需要机器可读的快照时使用 `--output json`，需要等终态时使用 `--wait`。这两个查询示例都不会再次推送代码。

```bash
makecli app deploy --status --context <context> --profile <profile> --output json
makecli app deploy --status --context <context> --profile <profile> --wait
```

排查失败时，用 `logs deploy` 查看构建输出和部署事件。`--stage build` 查依赖、编译和镜像，`--stage deploy` 查实例、启动和健康检查，`--stage all` 查两个阶段。应用键和提交默认来自项目清单及 Git `HEAD`。指定目标任务时使用完整提交 SHA，并把 `<appRole>` 替换为 `beta` 或 `prod`。续读时保留同一提交、角色和阶段。运行期业务日志按 `make-app-observability` 的链路定位。

```bash
makecli logs deploy --context <context> --profile <profile> --app <appKey> --commit-sha <fullSHA> --appRole <appRole> --stage all --tail 100 -f --timeout 3m
```

日志命令退出码 `0` 只代表读取成功。Beta 结果用 `app deploy --status` 确认，Prod 结果用 `app promote --status --id <promoteId>` 确认。

## 发布到正式环境

发布来源是配对 Beta 的 Console 配置和最后一次成功部署的提交。正式发布沿用目标应用的后端和凭证选择，从项目根目录执行。

1. 检查 `makecli app promote --help`，重新查询应用状态并核对 Beta 已 `Ready`，提交和构建与用户要发布的版本一致。指定的 Beta 构建如已变化，先说明差异，由用户确认新的来源。
2. 在用户明确授权正式发布后启动。用户已经提交对应的发布操作或明确要求发布该版本时，使用已有授权。

```bash
makecli app promote --context <context> --profile <profile> --yes --wait
```

3. 保存返回的发布 ID。退出码 `124` 时按原 ID 查询或续等。

```bash
makecli app promote --status --id <promoteId> --context <context> --profile <profile> --wait
```

4. 用 `makecli app info <appKey> --context <context> --profile <profile>` 确认 Prod 为 `Ready`，提交与预期一致。核验正式 URL 及适用的健康检查和统一登录响应。报告 URL、构建和提交、后端环境及实际验证结果；若失败，指出失败阶段和错误。
