import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/main.mjs';
import { setPassword } from '../server/auth.mjs';
import { ClaudeSessions } from '../server/claude.mjs';
import { Workspace } from '../server/workspace.mjs';

class Response extends EventEmitter {
  headers = {}; chunks = []; writableLength = 0;
  finished = new Promise(resolve => { this.finish = resolve; });
  setHeader(name, value) { this.headers[name.toLowerCase()] = value; }
  writeHead(status, headers = {}) { this.statusCode = status; this.headersSent = true; for (const [name, value] of Object.entries(headers)) this.setHeader(name, value); }
  write(chunk) { this.chunks.push(String(chunk)); return true; }
  end(chunk) { if (chunk !== undefined) this.write(chunk); this.writableEnded = true; this.finish(this); this.emit('finish'); }
  json() { return JSON.parse(this.chunks.join('')); }
}

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'ccng-history-navigation-http-'));
  const sessionId = '11111111-2222-4333-8444-555555555555';
  const rows = Array.from({ length: 605 }, (_, index) => ({
    type: 'user', uuid: 'row-' + index, session_id: sessionId,
    message: { content: 'Synthetic native message ' + index }
  }));
  rows[1] = { ...rows[1], type: 'assistant', parent_tool_use_id: 'native-child-tool', message: { content: 'Synthetic child reply' } };
  rows[2] = { ...rows[2], type: 'assistant', message: { content: 'Synthetic earlier parent reply' } };
  const historyReads = [], metadataReads = [], forbidden = [];
  const sdk = {
    listSessions: async () => [],
    getSessionInfo: async id => { metadataReads.push(id); return { sessionId, cwd: directory, lastModified: 1, fileSize: 1 }; },
    getSessionMessages: async (id, options) => { historyReads.push({ id, options }); return rows; },
    query() { forbidden.push('query'); assert.fail('Reading older history must not start a native query.'); }
  };
  const runtime = new ClaudeSessions({ loadSdk: async () => sdk, executable: async () => '/example/bin/claude', activeSessions: async () => [] });
  await runtime.initialize();
  const rpc = new EventEmitter(); rpc.ready = true; rpc.close = () => {};
  rpc.call = async () => { forbidden.push('codex-call'); assert.fail('Claude history must not invoke Codex.'); };
  rpc.respond = () => { forbidden.push('native-answer'); assert.fail('Reading history must not answer a native request.'); };
  const workspace = new Workspace(rpc, { beads: null, claude: runtime });
  const agent = await runtime.open('claude-' + sessionId); workspace.agents.set(agent.id, agent);
  assert.equal(agent.messages.length, 600); assert.equal(agent.olderCursor, 'row-5');
  const authFile = join(directory, 'auth.json'), password = randomBytes(24).toString('base64url');
  await setPassword(password, authFile);
  const app = await createApp({ rpc, workspace, authFile, workspaceFile: join(directory, 'workspace.json') });
  t.after(async () => { await app.close(); await rm(directory, { recursive: true, force: true }); });
  const request = (path, data, { cookie, origin = 'http://localhost:4242' } = {}) => {
    const incoming = new EventEmitter();
    Object.assign(incoming, {
      url: path, method: data === undefined ? 'GET' : 'POST',
      headers: { host: 'localhost:4242', origin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' },
      async *[Symbol.asyncIterator]() { if (data !== undefined) yield Buffer.from(JSON.stringify(data)); }
    });
    const response = new Response(); response.once('finish', () => incoming.emit('close'));
    app.server.emit('request', incoming, response); return response.finished;
  };
  const login = await request('/api/login', { password }); assert.equal(login.statusCode, 200);
  const cookie = login.headers['set-cookie'];
  historyReads.length = 0; metadataReads.length = 0;
  return { agent, runtime, workspace, rows, historyReads, metadataReads, forbidden,
    path: '/api/agents/' + encodeURIComponent(agent.id) + '/history', request,
    authenticated: (path, data, options = {}) => request(path, data, { cookie, ...options }) };
}

test('earlier-history HTTP action authenticates and checks origin and cursor before reading native history', async t => {
  const f = await fixture(t), body = { cursor: f.agent.olderCursor, showSubagentMessages: false };
  const before = f.agent.messages;
  const unauthenticated = await f.request(f.path, body);
  assert.equal(unauthenticated.statusCode, 403); assert.equal(unauthenticated.json().code, 'authentication_required');
  const foreign = await f.authenticated(f.path, body, { origin: 'https://unrelated.example' });
  assert.equal(foreign.statusCode, 403); assert.match(foreign.json().error, /origin/i);
  const invalid = await f.authenticated(f.path, { ...body, cursor: 'stale-boundary' });
  assert.equal(invalid.statusCode, 409); assert.match(invalid.json().error, /history changed/i);
  const invalidVisibility = await f.authenticated(f.path, { ...body, showSubagentMessages: 'false' });
  assert.equal(invalidVisibility.statusCode, 400); assert.match(invalidVisibility.json().error, /subagent/i);
  assert.deepEqual(f.historyReads, []); assert.deepEqual(f.metadataReads, []);
  assert.equal(f.agent.messages, before); assert.equal(f.agent.olderCursor, 'row-5');
  assert.deepEqual(f.forbidden, []); assert.equal(f.runtime.runs.size, 0);
});

test('authenticated earlier-history HTTP action restores the pre-cutoff Claude exchange and preserves pending native work', async t => {
  const f = await fixture(t), before = [...f.agent.messages];
  f.agent.turnId = 'current-native-turn'; f.agent.thread.status = { type: 'active' };
  f.agent.permissionMode = 'default';
  let answers = 0;
  const pendingAnswer = f.runtime.permission(f.agent, 'Bash', { command: 'synthetic protected action' }, { requestId: 'native-pending-request', toolUseID: 'native-pending-tool' });
  pendingAnswer.then(() => answers++);
  const questions = [...f.agent.questions], pending = [...f.runtime.requests.values()];
  const response = await f.authenticated(f.path, { cursor: f.agent.olderCursor, showSubagentMessages: false });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { ok: true, history: { pagesRead: 1, addedMessages: 4, addedConversationMessages: 4, hasMore: false, limitReached: false } });
  assert.equal(f.historyReads.length, 1); assert.equal(f.historyReads[0].id, f.agent.nativeSessionId);
  assert.equal(f.historyReads[0].options.dir, f.agent.cwd);
  assert.equal(f.agent.messages.length, 605); assert.equal(f.agent.olderCursor, null);
  assert.deepEqual(f.agent.messages.slice(5), before, 'all already loaded rows survive the prepend');
  assert.equal(f.agent.messages[0].text, 'Synthetic native message 0');
  assert.equal(f.agent.messages[2].text, 'Synthetic earlier parent reply');
  assert.equal(f.agent.messages[1].subagent.id, 'native-child-tool', 'the display preference does not delete a hidden child reply');
  assert.deepEqual(f.agent.questions, questions); assert.deepEqual([...f.runtime.requests.values()], pending);
  assert.equal(answers, 0); assert.equal(f.agent.turnId, 'current-native-turn');
  assert.equal(f.agent.thread.status.type, 'active'); assert.equal(f.agent.permissionMode, 'default');
  assert.deepEqual(f.forbidden, []); assert.equal(f.runtime.runs.size, 0);
  const state = await f.authenticated('/api/state'); assert.equal(state.statusCode, 200);
  const visible = state.json().agents.find(agent => agent.id === f.agent.id);
  assert.equal(visible.messages.length, 605); assert.equal(visible.olderCursor, null);
  assert.equal(visible.questions[0].id, questions[0].id); assert.equal(answers, 0);
});
