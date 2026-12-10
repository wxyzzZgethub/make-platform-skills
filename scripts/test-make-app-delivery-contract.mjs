import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkInstalledSkillLinks } from './check-installed-skill-links.mjs';

const deliverySkill = new URL('../skills/make-app-delivery/SKILL.md', import.meta.url);
const makecliSkill = new URL('../skills/makecli/SKILL.md', import.meta.url);
const readme = new URL('../README.md', import.meta.url);
const handoff = /\.\.\/make-app-delivery\/SKILL\.md/;
const section = (text, title) => text.split(`\n## ${title}\n`)[1]?.split('\n## ')[0] ?? '';

test('中文交付 Skill 可独立安装并匹配拉取、部署、进度和发布', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'make app delivery skill '));
  t.after(() => rm(root, { recursive: true, force: true }));
  const installed = join(root, 'make-app-delivery');
  await mkdir(installed);
  await copyFile(deliverySkill, join(installed, 'SKILL.md'));
  const content = await readFile(join(installed, 'SKILL.md'), 'utf8');
  const description = content.match(/^description:\s*(.+)$/m)?.[1] ?? '';
  for (const intent of ['首次拉取', '更新已有 Make 项目', '部署到 Beta', '构建进度', '部署日志', '发布到正式环境']) {
    assert.ok(description.includes(intent), `缺少主动匹配入口 ${intent}`);
  }
  assert.ok(checkInstalledSkillLinks(root, ['make-app-delivery']));
});

test('拉取命令复用同一 Make 凭证选择并关闭系统 Git 回退', async () => {
  const content = await readFile(deliverySkill, 'utf8');
  const sync = ['凭证和环境', '同步应用代码'].map((title) => section(content, title)).join('\n');
  const commands = [...sync.matchAll(/^```bash\s*\n([\s\S]*?)^```/gm)]
    .flatMap(([, block]) => block.trim().split('\n'))
    .map((line) => line.replaceAll('<context>', 'test').replaceAll('<profile>', 'qa').split(/\s+/));
  assert.deepEqual(commands, [
    ['makecli', 'configure', 'verify', '--context', 'test', '--profile', 'qa', '--output=json'],
    ['makecli', 'app', 'clone', '<appKey>', '--context', 'test', '--profile', 'qa'],
    ['makecli', 'app', 'pull', '--context', 'test', '--profile', 'qa'],
  ]);
  for (const subcommand of ['clone', 'pull', 'fetch', 'push']) {
    assert.match(content, new RegExp('`git ' + subcommand + '`'));
  }
  assert.match(content, /`valid` 为 `true` 时继续/);
  assert.match(content, /缺少命令.*说明.*版本.*不回退/);
  assert.match(content, /分叉.*`make\/main`.*当前分支/);
});

test('Beta 部署保留预检、分叉恢复、只读追踪及 Ready 验收', async () => {
  const content = await readFile(deliverySkill, 'utf8');
  const beta = section(content, '部署到 Beta');
  const preflight = beta.indexOf('makecli preflight');
  const deploy = beta.indexOf('makecli app deploy --context <context> --profile <profile> --wait');
  assert.ok(preflight >= 0 && deploy > preflight);
  assert.match(beta, /non-fast-forward[^\n]+同步应用代码/);
  assert.match(beta, /makecli app info <appKey> --context <context> --profile <profile>/);
  assert.match(beta, /Beta[^\n]+`Ready`[^\n]+提交/);
  assert.match(beta, /配置[^\n]+提交|提交[^\n]+配置/);
  assert.match(beta, /:codex-followup\[发布到 prod 环境上\]/);
  assert.match(content, /^makecli app deploy --status --context <context> --profile <profile> --wait$/m);
});

test('正式发布在明确授权后启动，超时按原发布 ID 续等', async () => {
  const content = await readFile(deliverySkill, 'utf8');
  const prod = section(content, '发布到正式环境');
  const authorization = prod.indexOf('用户明确授权');
  const promote = prod.indexOf('makecli app promote --context <context> --profile <profile> --yes --wait');
  assert.ok(authorization >= 0 && promote > authorization);
  assert.match(prod, /Beta[^\n]+配置[^\n]+最后一次成功部署/);
  assert.match(prod, /makecli app promote --status --id <promoteId> --context <context> --profile <profile> --wait/);
  assert.match(prod, /Prod[^\n]+`Ready`[^\n]+提交/);
  assert.match(prod, /健康[^\n]+统一登录/);
  assert.match(content, /^makecli logs deploy [^\n]+--appRole <appRole>[^\n]+--stage all[^\n]+--timeout 3m$/m);
  assert.doesNotMatch(content, /^makecli app deploy .*--env\b/m);
});

test('通用 makecli 入口转交交付流程且受限安装可按名添加', async () => {
  const cli = await readFile(makecliSkill, 'utf8');
  assert.match(cli, handoff);
  assert.doesNotMatch(cli, /^makecli app (?:clone|pull|deploy|promote)\b/m);

  const instructions = await readFile(readme, 'utf8');
  assert.match(instructions, /\|[^\n]+\]\(skills\/make-app-delivery\/SKILL\.md\)[^\n]+\|/);
  assert.match(instructions, /`role=user`[^\n]+`makecli skills install make-app-delivery`/);
});
