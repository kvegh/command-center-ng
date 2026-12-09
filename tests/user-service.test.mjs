import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, stat, rm, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { userService, serviceUnit, USER_SERVICE } from '../server/user-service.mjs';
import { loadRuntimeOptions } from '../server/main.mjs';

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'ccng-user-service-'));
  const appDir = join(root, 'app with % and $ signs'); await mkdir(appDir);
  await writeFile(join(appDir, 'command-center-ng'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const calls = []; let status = 0;
  const env = { HOME: root, PATH: '/usr/bin:/bin', CODEX_HOME: join(root, 'native-profile'), CLAUDE_CONFIG_DIR: join(root, 'claude-profile'), ANTHROPIC_API_KEY: 'synthetic-test-only' };
  const options = { appDir, env, run: (command, args) => { calls.push({ command, args }); return { status }; } };
  return { root, appDir, env, calls, options, path: join(root, '.config/systemd/user', USER_SERVICE), status: value => { status = value; }, close: () => rm(root, { recursive: true, force: true }) };
}

test('user service installation preserves runtime options and private profile without starting anything', async () => {
  const f = await fixture();
  try {
    assert.equal(await userService(['install', '--', '--cwd', f.root, '--host', '127.0.0.1', '--port', '4545', '--public-origin', 'https://command-center.example'], f.options), 0);
    const unit = await readFile(f.path, 'utf8');
    assert.match(unit, /Type=simple/); assert.match(unit, /WantedBy=default.target/);
    assert.match(unit, /KillSignal=SIGINT/); assert.match(unit, /Restart=on-failure/);
    assert.match(unit, /app with %% and \$ signs\/command-center-ng/);
    assert.match(unit, /"--cwd"/); assert.match(unit, /"--port" "4545"/);
    assert.ok(unit.includes('WorkingDirectory=' + f.root + '\n'));
    assert.ok(unit.includes('CODEX_HOME=' + f.env.CODEX_HOME));
    assert.ok(unit.includes('CLAUDE_CONFIG_DIR=' + f.env.CLAUDE_CONFIG_DIR));
    assert.ok(!unit.includes('ANTHROPIC_API_KEY')); assert.ok(!unit.includes('synthetic-test-only'));
    assert.equal((await stat(f.path)).mode & 0o777, 0o600);
    assert.deepEqual(f.calls, [{ command: 'systemctl', args: ['--user', 'daemon-reload'] }]);
    f.env.CODEX_HOME = join(f.root, 'different-profile');
    await userService(['install'], f.options);
    assert.equal(await readFile(f.path, 'utf8'), unit, 'repeated install without runtime options preserves the saved configuration');
  } finally { await f.close(); }
});

test('owned service lifecycle forwards only fixed user-level commands and exit status', async () => {
  const f = await fixture();
  try {
    await userService(['install'], f.options); f.calls.length = 0;
    for (const action of ['start', 'stop', 'restart', 'enable', 'disable']) assert.equal(await userService([action], f.options), 0);
    assert.ok(f.calls.every(call => call.command === 'systemctl' && call.args[0] === '--user' && call.args.at(-1) === USER_SERVICE));
    f.status(3); assert.equal(await userService(['status'], f.options), 3);
    f.status(0); await userService(['logs'], f.options);
    assert.deepEqual(f.calls.at(-1), { command: 'journalctl', args: ['--user', '-u', USER_SERVICE, '-n', '100', '--no-pager'] });
    await assert.rejects(userService(['start', '--host', '127.0.0.1'], f.options), /Only service install/);
    await userService(['uninstall'], f.options);
    assert.deepEqual(f.calls.slice(-2), [{ command: 'systemctl', args: ['--user', 'disable', '--now', USER_SERVICE] }, { command: 'systemctl', args: ['--user', 'daemon-reload'] }]);
    await assert.rejects(readFile(f.path), { code: 'ENOENT' });
  } finally { await f.close(); }
});

test('user service preserves explicit Beads routing without copying credentials or choosing a tracker', async () => {
  const f = await fixture();
  try {
    f.env.BEADS_DIR = join(f.root, 'existing tracker % $ directory', '.beads');
    f.env.BEADS_DOLT_SHARED_SERVER = '1';
    f.env.BEADS_DOLT_PASSWORD = 'synthetic-secret-not-for-unit';
    f.env.DOLT_PASSWORD = 'another-synthetic-secret';
    await userService(['install', '--', '--cwd', f.root], f.options);
    const unit = await readFile(f.path, 'utf8');
    assert.ok(unit.includes('Environment="BEADS_DIR=' + f.env.BEADS_DIR.replaceAll('%', '%%') + '"'));
    assert.ok(unit.includes('Environment="BEADS_DOLT_SHARED_SERVER=1"'));
    assert.doesNotMatch(unit, /BEADS_DOLT_PASSWORD|DOLT_PASSWORD|synthetic-secret|another-synthetic/);
    assert.deepEqual(f.calls, [{ command: 'systemctl', args: ['--user', 'daemon-reload'] }]);
    f.env.BEADS_DIR = join(f.root, 'different tracker', '.beads');
    await userService(['install'], f.options);
    assert.equal(await readFile(f.path, 'utf8'), unit, 'no-option install must not silently change the saved tracker');
    await userService(['install', '--', '--cwd', f.root], f.options);
    assert.ok((await readFile(f.path, 'utf8')).includes('BEADS_DIR=' + f.env.BEADS_DIR));
    const { BEADS_DIR, BEADS_DOLT_SHARED_SERVER, ...withoutRoute } = f.env;
    assert.doesNotMatch(serviceUnit(f.appDir, [], withoutRoute), /BEADS_DIR|BEADS_DOLT_SHARED_SERVER/);
  } finally { await f.close(); }
});

test('user service preserves explicitly supplied Vertex settings without capturing credentials or changing saved settings', async () => {
  const f = await fixture();
  try {
    Object.assign(f.env, {
      CLAUDE_CODE_USE_VERTEX: '1', CLOUD_ML_REGION: 'us-central1', ANTHROPIC_VERTEX_PROJECT_ID: 'example-vertex-project',
      CLAUDE_CODE_OAUTH_TOKEN: 'synthetic-oauth-secret', ANTHROPIC_AUTH_TOKEN: 'synthetic-bearer-secret',
      GOOGLE_APPLICATION_CREDENTIALS: '/example/private-credentials.json', GOOGLE_OAUTH_ACCESS_TOKEN: 'synthetic-cloud-secret',
      CLAUDE_CODE_USE_BEDROCK: '1'
    });
    await userService(['install', '--', '--cwd', f.root], f.options);
    const unit = await readFile(f.path, 'utf8');
    assert.ok(unit.includes('Environment="CLAUDE_CODE_USE_VERTEX=1"'));
    assert.ok(unit.includes('Environment="CLOUD_ML_REGION=us-central1"'));
    assert.ok(unit.includes('Environment="ANTHROPIC_VERTEX_PROJECT_ID=example-vertex-project"'));
    assert.ok(unit.includes('Environment="CLAUDE_CONFIG_DIR=' + f.env.CLAUDE_CONFIG_DIR + '"'));
    assert.doesNotMatch(unit, /ANTHROPIC_API_KEY|ANTHROPIC_AUTH_TOKEN|CLAUDE_CODE_OAUTH_TOKEN|GOOGLE_APPLICATION_CREDENTIALS|GOOGLE_OAUTH_ACCESS_TOKEN|CLAUDE_CODE_USE_BEDROCK|synthetic-.*secret|synthetic-test-only/);
    assert.equal((await stat(f.path)).mode & 0o777, 0o600);
    assert.deepEqual(f.calls, [{ command: 'systemctl', args: ['--user', 'daemon-reload'] }]);
    Object.assign(f.env, { CLAUDE_CODE_USE_VERTEX: '0', CLOUD_ML_REGION: 'europe-west1', ANTHROPIC_VERTEX_PROJECT_ID: 'another-example-project' });
    await userService(['install'], f.options);
    assert.equal(await readFile(f.path, 'utf8'), unit, 'no-option reinstall preserves saved provider settings despite a different caller environment');
    await userService(['install', '--', '--cwd', f.root], f.options);
    const updated = await readFile(f.path, 'utf8');
    assert.ok(updated.includes('Environment="CLAUDE_CODE_USE_VERTEX=0"'));
    assert.ok(updated.includes('Environment="CLOUD_ML_REGION=europe-west1"'));
    assert.ok(updated.includes('Environment="ANTHROPIC_VERTEX_PROJECT_ID=another-example-project"'));
    assert.ok(f.calls.every(call => call.command === 'systemctl' && call.args.join(' ') === '--user daemon-reload'), 'installation must not start or restart a service');
  } finally { await f.close(); }
});

test('Vertex service environment is opt-in and uses existing unit escaping and control-character checks', () => {
  const keys = ['CLAUDE_CODE_USE_VERTEX', 'CLOUD_ML_REGION', 'ANTHROPIC_VERTEX_PROJECT_ID'];
  assert.doesNotMatch(serviceUnit('/example/app', [], {}), /CLAUDE_CODE_USE_VERTEX|CLOUD_ML_REGION|ANTHROPIC_VERTEX_PROJECT_ID/);
  const unit = serviceUnit('/example/app', [], { ANTHROPIC_VERTEX_PROJECT_ID: 'example % "quoted" $project' });
  assert.ok(unit.includes('Environment="ANTHROPIC_VERTEX_PROJECT_ID=example %% \\"quoted\\" $project"'));
  assert.doesNotMatch(unit, /CLAUDE_CODE_USE_VERTEX|CLOUD_ML_REGION/);
  for (const key of keys) assert.throws(() => serviceUnit('/example/app', [], { [key]: 'value\n[Service]' }), /control characters/);
});

test('service management refuses unrelated or linked units and unsafe/unsupported options', async () => {
  const f = await fixture();
  try {
    await mkdir(join(f.root, '.config/systemd/user'), { recursive: true });
    await writeFile(f.path, '[Service]\nExecStart=/bin/true\n');
    for (const action of ['install', 'start', 'uninstall']) await assert.rejects(userService([action], f.options), /another application/);
    assert.equal(f.calls.length, 0);
    await rm(f.path); await symlink(join(f.appDir, 'command-center-ng'), f.path);
    await assert.rejects(userService(['install'], f.options), /linked/);
    await assert.rejects(userService(['run-arbitrary-command'], f.options), /Unknown/);
    for (const args of [['--port', '0'], ['--cwd', 'relative'], ['--public-origin', 'https://name:password@command-center.example'], ['--host', 'value\n[Unit]'], ['--dev']]) {
      assert.throws(() => serviceUnit(f.appDir, args, f.env));
    }
    const unit = serviceUnit(f.appDir, ['--host', '$(touch unintended)'], f.env);
    assert.ok(unit.includes('$$(touch unintended)')); assert.equal(f.calls.length, 0);
  } finally { await f.close(); }
});
test('user service preserves protocol and certificate paths without copying certificate or key contents', () => {
  const unit = serviceUnit('/example/app', ['--protocol', 'https', '--tls-cert', '/example/cert.pem', '--tls-key', '/example/key.pem'], { CCNG_PROTOCOL: 'https', CCNG_TLS_CERT: '/example/env-cert.pem', CCNG_TLS_KEY: '/example/env-key.pem' });
  assert.match(unit, /"--protocol" "https"/); assert.match(unit, /"--tls-cert" "\/example\/cert.pem"/); assert.match(unit, /"--tls-key" "\/example\/key.pem"/);
  assert.match(unit, /Environment="CCNG_PROTOCOL=https"/); assert.match(unit, /Environment="CCNG_TLS_KEY=\/example\/env-key.pem"/);
  assert.doesNotMatch(unit, /BEGIN.*PRIVATE KEY/);
  assert.throws(() => serviceUnit('/example/app', ['--protocol', 'automatic'], {}), /http or https/);
  assert.throws(() => serviceUnit('/example/app', ['--tls-key', 'relative.pem'], {}), /absolute path/);
});

test('service leaves runtime defaults in the installed config rather than baking HTTP into its unit', async () => {
  const f = await fixture();
  try {
    await mkdir(join(f.appDir, 'etc'));
    const config = join(f.appDir, 'etc', 'config.conf');
    await writeFile(config, 'connection_type: http\n');
    await userService(['install'], f.options);
    const unit = await readFile(f.path, 'utf8');
    assert.match(unit, /Runtime defaults are read from INSTALLDIR\/etc\/config.conf/);
    assert.doesNotMatch(unit, /--protocol|CCNG_PROTOCOL=/);
    assert.equal((await loadRuntimeOptions([], f.env, { appDir: f.appDir })).protocol, 'http');
    await writeFile(config, 'connection_type: https\ntls_certificate: certs/server.crt\ntls_private_key: certs/server.key\n');
    assert.equal((await loadRuntimeOptions([], f.env, { appDir: f.appDir })).protocol, 'https');
    assert.equal(await readFile(f.path, 'utf8'), unit, 'the next startup reads edited config without rewriting the unit');
    assert.deepEqual(f.calls, [{ command: 'systemctl', args: ['--user', 'daemon-reload'] }]);
  } finally { await f.close(); }
});


test('managed service uses configured provider homes and shared tracker without initializing profiles', async () => {
  const f = await fixture();
  try {
    await mkdir(join(f.appDir, 'etc'));
    const root = join(f.root, 'managed workspace'); const tracker = join(f.root, 'selected tracker', '.beads');
    await writeFile(join(f.appDir, 'etc', 'config.conf'), 'workspace_root: ' + root + '\nbeads_dir: ' + tracker + '\n');
    await userService(['install'], f.options);
    const unit = await readFile(f.path, 'utf8');
    for (const [key, name] of [['CODEX_HOME', 'codex'], ['CLAUDE_CONFIG_DIR', 'claude'], ['VIBE_HOME', 'mistral'], ['GEMINI_CLI_HOME', 'gemini']]) assert.ok(unit.includes('Environment="' + key + '=' + join(root, name) + '"'));
    assert.ok(unit.includes('Environment="BEADS_DIR=' + tracker + '"'));
    assert.doesNotMatch(unit, /ANTHROPIC_API_KEY|synthetic-test-only/);
    await assert.rejects(stat(root), { code: 'ENOENT' });
    f.env.BEADS_DIR = join(f.root, 'explicit tracker', '.beads');
    await userService(['install', '--', '--cwd', f.root], f.options);
    assert.ok((await readFile(f.path, 'utf8')).includes('Environment="BEADS_DIR=' + f.env.BEADS_DIR + '"'));
    assert.ok(f.calls.every(call => call.command === 'systemctl' && call.args.join(' ') === '--user daemon-reload'));
  } finally { await f.close(); }
});
