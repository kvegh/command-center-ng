// Explicit deployed-API acceptance; run only against an authorized disposable 2.x instance.
// Creates two greeting-only Codex chats. Keeps their projects and native history.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import limits from '../server/limits.json' with { type: 'json' };

const greeting = 'CCNG managed directory verification complete.';

export async function verifyManagedProjects(request, { pause = delay, output = value => console.log(JSON.stringify(value)), now = Date.now, nonce = randomUUID() } = {}) {
  const createdIds = [], closedIds = [];
  let project = null, pendingOperation = null;
  try {
    const initial = await request('/api/state');
    assert.match(initial.version, /^2\./, 'Use an authorized 2.x test deployment.');
    assert.ok(initial.codexConnected, 'The test instance must have its selected Codex daemon connected.');
    assert.ok(typeof initial.projectsRoot === 'string' && isAbsolute(initial.projectsRoot), 'The deployment must expose its managed projects root.');
    assert.equal(initial.defaultCwd, initial.projectsRoot, 'The fresh-install default must be the shared projects root.');
    assert.ok(initial.agents.filter(agent => agent.role !== 'coordinator').length <= limits.maxWorkers - 2, 'Leave two worker tabs free before starting this verification.');
    project = join(initial.projectsRoot, 'ccng-verification-' + nonce, 'shared project');
    const goal = `Managed directories verification ${nonce}\nReply with exactly: ${greeting}\nDo not use tools, read or write files, execute commands, inspect tasks, delegate work or change resources. Then wait.`;
    for (const cwd of [join(dirname(initial.projectsRoot), 'codex'), join(dirname(dirname(initial.projectsRoot)), 'ccng-outside-' + nonce), initial.projectsRoot + '/../codex']) {
      pendingOperation = 'reject invalid project directory';
      await request('/api/agents', { provider: 'codex', cwd, goal }, 400);
      pendingOperation = null;
    }
    const afterInvalid = await request('/api/state');
    const workerIds = state => state.agents.filter(agent => agent.role !== 'coordinator').map(agent => agent.id).sort();
    assert.deepEqual(workerIds(afterInvalid), workerIds(initial), 'Rejected directories must not allocate worker tabs.');
    for (let index = 0; index < 2; index++) {
      // Creation and input POSTs are never retried, including after a lost response.
      pendingOperation = 'create greeting-only test chat';
      const created = await request('/api/agents', { provider: 'codex', cwd: project, goal }, 201);
      pendingOperation = null;
      assert.ok(typeof created.id === 'string' && created.id && !createdIds.includes(created.id) && !initial.agents.some(agent => agent.id === created.id), 'Creation must return a distinct test chat.');
      createdIds.push(created.id); output({ createdChat: created.id, project });
      const deadline = now() + 120_000;
      let complete = false;
      while (now() < deadline) {
        const state = await request('/api/state');
        assert.equal(state.projectsRoot, initial.projectsRoot, 'The selected projects root changed during verification.');
        const agent = state.agents.find(agent => agent.id === created.id);
        assert.ok(agent, 'The created test chat disappeared.');
        assert.equal(agent.cwd, project, 'The native chat must use the selected shared project directory.');
        assert.ok(!(agent.questions || []).length, 'The test chat is waiting for a native request; inspect it manually.');
        assert.ok(!agent.messages.some(message => message.nativeTool || (message.type === 'activity' && !message.id?.startsWith('thinking:'))), 'The test chat performed tool activity instead of only greeting.');
        const replies = agent.messages.filter(message => message.type === 'assistant');
        if ((agent.ownStatus ?? agent.status) === 'idle' && !agent.turnId && replies.length) {
          assert.deepEqual(replies.map(message => message.text.trim()), [greeting], 'The native chat must return only the exact greeting.');
          complete = true; break;
        }
        await pause(2000);
      }
      assert.ok(complete, 'Timed out waiting for the exact greeting and native idle.');
    }
    // Recheck immediately before each close. Never close active or unrelated work.
    for (const id of createdIds) {
      const final = await request('/api/state');
      const agent = final.agents.find(agent => agent.id === id);
      assert.ok(agent && agent.cwd === project && (agent.ownStatus ?? agent.status) === 'idle' && !agent.turnId && !(agent.questions || []).length, 'A test chat changed before cleanup; leave remaining test resources for inspection.');
      pendingOperation = 'close idle test tab ' + id;
      await request(`/api/agents/${encodeURIComponent(id)}/close`, {});
      pendingOperation = null; closedIds.push(id);
    }
    const result = { result: 'PASS', version: initial.version, project, createdIds, closedIds, sharedProject: true, invalidDirectoriesRejected: true, nativeHistoryPreserved: true, projectPreserved: true };
    output(result); return result;
  } catch (error) {
    output({ result: 'FAIL', project, createdIds, closedIds, pendingOperation, error: error.message, next: 'Inspect the listed chats, project and native history before retrying. An unconfirmed POST may have succeeded. No action was automatically retried; no project or native history was removed.' });
    error.reported = true; throw error;
  }
}

async function main() {
  const [base, headersFile, ...extra] = process.argv.slice(2);
  assert.ok(base && headersFile && !extra.length, 'Usage: node tests/verify-deployed-managed-projects.mjs HTTPS_BASE AUTH_HEADERS_FILE');
  const origin = new URL(base);
  assert.equal(origin.protocol, 'https:', 'Use the protected HTTPS deployment.');
  assert.ok(!origin.username && !origin.password && !origin.search && !origin.hash && origin.pathname === '/', 'Supply only the HTTPS origin; keep credentials in the private authentication file.');
  const handle = await open(headersFile, constants.O_RDONLY | constants.O_NOFOLLOW);
  let auth;
  try {
    const info = await handle.stat();
    assert.ok(info.isFile() && info.size <= 8192 && !(info.mode & 0o077), 'Authentication file must be a small private regular file.');
    if (process.getuid) assert.equal(info.uid, process.getuid(), 'Authentication file must belong to this user.');
    try { auth = JSON.parse(await handle.readFile('utf8')); } catch { assert.fail('Cannot read the private authentication JSON.'); }
  } finally { await handle.close(); }
  assert.ok(auth && typeof auth.cookie === 'string' && auth.cookie && Object.keys(auth).every(key => ['cookie', 'authorization'].includes(key)), 'Supply an existing session cookie and optional proxy authorization in the private JSON file.');
  for (const value of Object.values(auth)) assert.ok(typeof value === 'string' && !/[\r\n]/.test(value), 'Authentication headers must be single-line strings.');
  const request = async (path, data, expectedStatus = 200) => {
    const response = await fetch(new URL(path, origin), {
      method: data === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { Cookie: auth.cookie, ...(auth.authorization ? { Authorization: auth.authorization } : {}), Origin: origin.origin, ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(data === undefined ? {} : { body: JSON.stringify(data) })
    });
    assert.equal(response.status, expectedStatus, `Deployed API returned unexpected HTTP ${response.status}; expected ${expectedStatus}.`);
    try { return await response.json(); }
    catch { throw new Error('Deployed API did not return valid JSON.'); }
  };
  await verifyManagedProjects(request);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await main(); }
  catch (error) {
    if (!error.reported) console.error(JSON.stringify({ result: 'FAIL', error: error.message, next: 'Check the protected HTTPS origin and private authentication file. No verification action was started.' }));
    process.exitCode = 1;
  }
}
