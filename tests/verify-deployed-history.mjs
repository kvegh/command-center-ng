// Explicit deployed-API acceptance using an existing app login and open chat.
// This loads one older page into the view; it never sends input or answers requests.
import assert from 'node:assert/strict';
import { lstat, readFile } from 'node:fs/promises';

const [base, chatId, headersFile] = process.argv.slice(2);
assert.ok(base && chatId && headersFile, 'Usage: node tests/verify-deployed-history.mjs HTTPS_BASE CHAT_ID AUTH_HEADERS_FILE');
const origin = new URL(base);
assert.equal(origin.protocol, 'https:', 'Use the protected HTTPS deployment.');
assert.ok(!origin.username && !origin.password && !origin.search && !origin.hash, 'Do not put credentials in the URL.');
const info = await lstat(headersFile);
assert.ok(info.isFile() && !info.isSymbolicLink() && info.size <= 8192 && !(info.mode & 0o077), 'Authentication JSON must be a small private regular file.');
if (process.getuid) assert.equal(info.uid, process.getuid(), 'Authentication JSON must belong to this user.');
let auth;
try { auth = JSON.parse(await readFile(headersFile, 'utf8')); }
catch { assert.fail('Cannot read the private authentication JSON.'); }
assert.ok(auth && typeof auth.cookie === 'string' && auth.cookie && Object.keys(auth).every(key => ['cookie', 'authorization'].includes(key)), 'Supply an existing app session cookie and optional proxy authorization in the private JSON.');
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
try {
  const state = await request('/api/state');
  const before = state.agents.find(agent => agent.id === chatId);
  assert.ok(before && ['codex', 'claude'].includes(before.provider || 'codex'), 'Choose an existing open Codex or Claude chat.');
  assert.ok(before.olderCursor && before.messages.length, 'Choose a chat with older native history still available to load.');
  const identity = message => JSON.stringify([message.turnId, message.id]);
  const ids = before.messages.map(identity);
  const navigation = await request(`/api/agents/${encodeURIComponent(chatId)}/history`, { cursor: before.olderCursor, showSubagentMessages: true });
  assert.ok(navigation.history && Number.isInteger(navigation.history.pagesRead) && navigation.history.pagesRead >= 1 && navigation.history.pagesRead <= 10, 'The deployment did not confirm bounded history navigation.');
  assert.ok(navigation.history.addedConversationMessages > 0, navigation.history.limitReached
    ? 'The bounded scan reached only background activity; inspect the current boundary before another explicit load.'
    : 'No older user or assistant exchange was revealed; choose a chat known to contain earlier dialogue.');
  const after = (await request('/api/state')).agents.find(agent => agent.id === chatId);
  assert.ok(after, 'The selected chat is no longer open.');
  const positions = new Map(after.messages.map((message, index) => [identity(message), index]));
  assert.ok(ids.every(id => positions.has(id)), 'Loading older history dropped previously loaded messages.');
  assert.ok(ids.every((id, index) => index === 0 || positions.get(ids[index - 1]) < positions.get(id)), 'Previously loaded history changed order.');
  assert.ok(positions.get(ids[0]) > 0, 'No earlier history was prepended.');
  assert.equal(positions.size, after.messages.length, 'The history contains duplicate native message identities.');
  assert.notEqual(after.olderCursor, before.olderCursor, 'The earlier-history cursor did not advance.');
  console.log(JSON.stringify({ result: 'PASS', version: state.version, provider: before.provider || 'codex', retainedMessages: ids.length, prependedMessages: positions.get(ids[0]), pagesRead: navigation.history.pagesRead, addedConversationMessages: navigation.history.addedConversationMessages, nativeInputSent: false, browserGeometryVerified: false }));
} catch (error) {
  console.error(JSON.stringify({ result: 'FAIL', error: error.message, next: 'Inspect the existing chat state before another attempt. No input, approval or automatic retry was sent.' }));
  process.exitCode = 1;
}
