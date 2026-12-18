// Explicit deployed-API acceptance. Creates one greeting-only native branch.
// Authentication input stays in a private file; never print or commit it.
import assert from 'node:assert/strict';
import { lstat, readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const [base, sourceId, turnId, headersFile, modeCheck] = process.argv.slice(2);
assert.ok(base && sourceId && turnId && headersFile, 'Usage: node tests/verify-deployed-branch-topic.mjs HTTPS_BASE SOURCE_ID COMPLETED_TURN_ID AUTH_HEADERS_FILE [--expect-auto]');
assert.ok(modeCheck === undefined || modeCheck === '--expect-auto', 'Use --expect-auto to check Claude Auto.');
const origin = new URL(base);
assert.equal(origin.protocol, 'https:', 'Use the protected HTTPS deployment.');
assert.ok(!origin.username && !origin.password && !origin.search && !origin.hash, 'Do not put credentials in the URL.');
const info = await lstat(headersFile);
assert.ok(info.isFile() && !info.isSymbolicLink() && info.size <= 8192 && !(info.mode & 0o077), 'Authentication file must be a small private regular file.');
if (process.getuid) assert.equal(info.uid, process.getuid(), 'Authentication file must belong to this user.');
let auth;
try { auth = JSON.parse(await readFile(headersFile, 'utf8')); }
catch { assert.fail('Cannot read the private authentication JSON.'); }
assert.ok(auth && typeof auth.cookie === 'string' && auth.cookie && Object.keys(auth).every(key => ['cookie', 'authorization'].includes(key)), 'Supply an existing session cookie and optional proxy authorization in the private JSON file.');
for (const value of Object.values(auth)) assert.ok(typeof value === 'string' && !/[\r\n]/.test(value), 'Authentication headers must be single-line strings.');
async function request(path, data) {
  const response = await fetch(new URL(path, origin), {
    method: data === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(30_000),
    headers: { Cookie: auth.cookie, ...(auth.authorization ? { Authorization: auth.authorization } : {}), Origin: origin.origin, ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(data === undefined ? {} : { body: JSON.stringify(data) })
  });
  assert.ok(response.ok, `Deployed API returned HTTP ${response.status}.`);
  return response.json();
}
const state = await request('/api/state');
const source = state.agents.find(agent => agent.id === sourceId);
assert.ok(source && ['codex', 'claude'].includes(source.provider || 'codex'), 'Choose an existing disposable Codex or Claude source chat.');
assert.ok(source.messages.some(message => message.type === 'assistant' && message.turnId === turnId && message.branchable && message.state === 'completed'), 'Choose a completed reply currently visible in that source.');
if (modeCheck) {
  assert.equal(source.provider, 'claude', 'The deployed state exposes the current native mode for Claude only.');
  assert.equal(source.autoReviewConfigured, true, 'Choose a Claude source with Auto requested.');
}
const topic = 'Branch verification';
let childId;
try {
  // POST is never retried: a lost response leaves creation unconfirmed.
  const result = await request(`/api/agents/${encodeURIComponent(sourceId)}/fork`, { lastTurnId: turnId, topic });
  childId = result.id;
  assert.ok(childId && childId !== sourceId, 'The deployment did not return a distinct child.');
  console.log(JSON.stringify({ createdChild: childId, source: sourceId }));
  assert.ok(!result.warning, result.warning || 'Branch initialization was not confirmed.');
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    const child = (await request('/api/state')).agents.find(agent => agent.id === childId);
    assert.ok(child, 'The created child disappeared from the workspace.');
    assert.equal(child.name, `Branch ${topic}`);
    assert.equal(child.parentId, sourceId);
    assert.equal(child.cwd, source.cwd);
    const setup = child.messages.findLastIndex(message => message.type === 'user' && message.text.startsWith('[Command Center branch topic initialization]\n'));
    const replies = child.messages.slice(setup + 1).filter(message => message.type === 'assistant');
    if (setup >= 0 && replies.length && (child.ownStatus ?? child.status) === 'idle') {
      assert.deepEqual(replies.map(message => message.text.trim()), [`This is a branch chat for ${topic}`]);
      assert.ok(!child.messages.slice(setup + 1).some(message => message.nativeTool || (message.type === 'activity' && !message.id.startsWith('thinking:'))), 'The initialization performed an action instead of only greeting.');
      assert.equal(child.questions.length, 0);
      if (modeCheck) {
        assert.equal(child.autoReviewConfigured, true, 'The branch must request Auto.');
        assert.equal(child.permissionMode, 'auto', 'Claude did not report Auto on the branch.');
      }
      // Remove only this test tab; native history remains available for inspection.
      await request(`/api/agents/${encodeURIComponent(childId)}/close`, {});
      console.log(JSON.stringify({ result: 'PASS', version: state.version, topicBranchGreeting: true, testTabClosed: true, nativeHistoryPreserved: true }));
      process.exit(0);
    }
    await delay(2000);
  }
  throw new Error('Timed out waiting for the exact greeting and native idle.');
} catch (error) {
  console.error(JSON.stringify({ result: 'FAIL', childId: childId || null, error: error.message, next: 'Inspect the existing child/native history before retrying. Creation or input may already have succeeded; no automatic retry was made.' }));
  process.exitCode = 1;
}
