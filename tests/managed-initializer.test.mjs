import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile), source = fileURLToPath(new URL('../', import.meta.url));

async function installation(t) {
  const directory = await mkdtemp(join(tmpdir(), 'ccng-installed-initializer-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const app = join(directory, 'app'), home = join(directory, 'home'), root = join(home, 'ccng-wd');
  await mkdir(join(app, 'etc'), { recursive: true }); await mkdir(home);
  await cp(join(source, 'server'), join(app, 'server'), { recursive: true });
  await cp(join(source, 'package.json'), join(app, 'package.json'));
  await symlink(join(source, 'node_modules'), join(app, 'node_modules'));
  const config = join(app, 'etc', 'config.conf'); await writeFile(config, `workspace_root: ${root}\n`);
  const env = { ...process.env, HOME: home, CCNG_CONFIG_DIR: join(home, 'private-config'), CODEX_HOME: join(home, 'unused-codex'), PATH: '' };
  return { root, home, config, execute: args => run(process.execPath, [join(app, 'server', 'main.mjs'), ...args], { env, timeout: 5000 }) };
}

test('installed initializer reads managed config and exits without auth, native runtime or listeners', async t => {
  const f = await installation(t);
  const first = await f.execute(['--initialize-workspace']);
  assert.equal(first.stderr, '');
  assert.deepEqual(JSON.parse(first.stdout), { root: f.root, projects: join(f.root, 'projects'), codex: join(f.root, 'codex'), claude: join(f.root, 'claude'), mistral: join(f.root, 'mistral'), gemini: join(f.root, 'gemini'), changed: true });
  assert.equal(JSON.parse((await f.execute(['--initialize-workspace'])).stdout).changed, false);
  assert.deepEqual(await readdir(f.home), ['ccng-wd'], 'no authentication/profile discovery creates unrelated state');
  await writeFile(f.config, 'connection_type: http\n');
  await assert.rejects(f.execute(['--initialize-workspace']), /Configure workspace_root/);
});

test('help and clear-logins do not initialize a configured managed workspace', async t => {
  const f = await installation(t);
  assert.match((await f.execute(['--help'])).stdout, /--initialize-workspace/);
  await assert.rejects(stat(f.root), { code: 'ENOENT' });
  assert.match((await f.execute(['--clear-logins'])).stdout, /logins were cleared/);
  await assert.rejects(stat(f.root), { code: 'ENOENT' });
  assert.deepEqual(await readdir(f.home), ['private-config']);
});
