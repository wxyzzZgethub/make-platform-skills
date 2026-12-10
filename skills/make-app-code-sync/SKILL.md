---
name: make-app-code-sync
description: 使用 Make 凭证同步 Make 应用 Beta 仓库的代码。适用于首次拉取或克隆 Make App、更新已有 Make 项目、拉取队友的提交，以及 Make 部署遇到 non-fast-forward 后的代码同步。负责 makecli app clone、makecli app pull 和拉取分叉诊断，不负责部署、生产发布或通用 Git 运维。
metadata:
  version: 0.1.0
---

# Make 应用代码拉取

通过 `makecli` 使用 Make 凭证访问应用的 Beta 仓库 `main`。仓库分支可能包含尚未成功部署的提交。命令使用临时远端，Git 仓库配置中无需添加仓库地址或凭证。

## 确认命令和凭证

1. 先执行目标子命令的 `makecli app clone --help` 或 `makecli app pull --help`，确认输出展示对应子命令的用法。旧版 CLI 的 `makecli app --help` 列表可能隐藏这两个命令。缺少命令时，说明 CLI 版本限制和升级路径，且不回退到系统 Git。
2. 沿用任务选定的 Make 后端 `context` 和凭证 `profile`。从用户明确指定的选项、环境或现有配置确定两者。当前任务由部署交接时，沿用该次部署的选择。
3. 用同一组参数验证凭证。仅在 JSON 的 `valid` 为 `true` 时继续拉取。默认凭证缺失或过期时，让用户在终端完成 `makecli login --context <context> --profile <profile>`，再验证一次。若无效的凭证来自环境变量或命令选项覆盖，先处理该覆盖值。网络或权限错误按具体错误判断。

```bash
makecli configure verify --context <context> --profile <profile> --output=json
```

通过 HTTPS 对 Make 仓库运行系统 `git clone`、`git pull`、`git fetch` 或 `git push` 会使用系统 Git 凭证，可能触发 Git Credential Manager 登录。使用下方 Make 命令完成拉取。`git status`、`git log` 和 `git diff` 可以用来检查本地状态。

## 首次拉取

在目标父目录运行。将 `<appKey>` 替换为确认的应用键。项目落到 `./<appKey>`；目标目录可以不存在、为空，或是同一应用的干净 Git 仓库。保留已有文件和修改，遇到目录冲突或脏工作区时先处理该阻塞。

```bash
makecli app clone <appKey> --context <context> --profile <profile>
```

## 更新已有项目

在包含 `apps/dsl/app.yaml` 的 Git 项目根目录运行。命令从清单读取应用键，要求工作区干净。开始前可用 `git status --short` 检查本地修改。

```bash
makecli app pull --context <context> --profile <profile>
```

- 可快进时更新当前分支。本地已包含远端提交时报告已是最新。
- 双方分叉时，远端提交已取回至 `make/main`，当前分支和工作区保留原状。用 `git log --left-right --oneline HEAD...make/main` 和 `git diff HEAD make/main` 查看差异，按项目分支规则处理。对于部署交接，完成冲突处理和验证后再返回部署流程。
- CLI 报工作区不干净而 `git status --short` 没有输出时，保留现有文件并报告两边的检查结果，核对当前 CLI 的 worktree 支持。
- Beta 仓库尚无 `main` 时，报告暂无可拉取提交。首次部署需有相应的用户授权。
