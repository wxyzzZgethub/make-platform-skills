import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkInstalledSkillLinks } from './check-installed-skill-links.mjs';

const newSkill = new URL('../skills/make-app-code-sync/SKILL.md', import.meta.url);
const makecliSkill = new URL('../skills/makecli/SKILL.md', import.meta.url);
const readme = new URL('../README.md', import.meta.url);
const handoff = /\.\.\/make-app-code-sync\/SKILL\.md/;

test('拉取 Skill 可独立安装并通过元数据匹配新旧项目', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'make code sync skill '));
  t.after(() => rm(root, { recursive: true, force: true }));
  const installed = join(root, 'make-app-code-sync');
  await mkdir(installed);
  await copyFile(newSkill, join(installed, 'SKILL.md'));
  const content = await readFile(join(installed, 'SKILL.md'), 'utf8');
  const description = content.match(/^description:\s*(.+)$/m)?.[1] ?? '';
  assert.match(description, /首次拉取/);
  assert.match(description, /更新已有 Make 项目/);
  assert.ok(checkInstalledSkillLinks(root, ['make-app-code-sync']));
});

test('拉取命令复用同一 Make 凭证选择并关闭系统 Git 回退', async () => {
  const content = await readFile(newSkill, 'utf8');
  const commands = [...content.matchAll(/^```bash\s*\n([\s\S]*?)^```/gm)]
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
  assert.match(content, /`valid` 为 `true` 时继续拉取/);
  assert.match(content, /缺少命令.*说明.*版本.*不回退/);
  assert.match(content, /分叉.*`make\/main`.*当前分支/);
});

test('部署将分支落后交给拉取 Skill 且受限安装有入口', async () => {
  const cli = await readFile(makecliSkill, 'utf8');
  const deployment = cli.split('## Workflow: Deploy Code')[1]?.split('\n## ')[0] ?? '';
  assert.match(deployment, /`non-fast-forward`[^\n]+/);
  assert.match(deployment, handoff);
  assert.doesNotMatch(deployment, /^makecli app (?:clone|pull)\b/m);

  const instructions = await readFile(readme, 'utf8');
  assert.match(instructions, /\|[^\n]+\]\(skills\/make-app-code-sync\/SKILL\.md\)[^\n]+\|/);
  assert.match(instructions, /`role=user`[^\n]+`makecli skills install make-app-code-sync`/);
});
