import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/main.mjs';
import { setPassword } from '../server/auth.mjs';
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
  const directory = await mkdtemp(join(tmpdir(), 'ccng-question-cards-http-'));
  const rpc = new EventEmitter(); rpc.ready = true; rpc.close = () => {};
  rpc.call = async () => assert.fail('HTTP fixture must not call a live native runtime.');
  rpc.respond = () => assert.fail('A saved question card must never answer a native request.');
  const workspace = new Workspace(rpc, { beads: null });
  const id = 'synthetic-worker', cardId = 'synthetic-q-123.2';
  const card = { id: cardId, threadId: id, title: 'CCNG question persistence verification: choose a harmless scope.', turnId: 'old-turn', messageId: 'old-message', questionIndex: 0, options: null, delivery: 'pending', state: 'blocked' };
  const agent = { id, name: 'Synthetic worker', cwd: directory, provider: 'codex', canSend: true, turnId: null, thread: { status: { type: 'idle' } }, questions: [], messages: [], workers: [], tasks: [], questionCards: [card] };
  workspace.agents.set(id, agent);
  const writes = [], inputs = [];
  workspace.questionCards = {
    list: async () => card.state === 'closed' ? [] : [card],
    delivery: async (cwd, worker, selected, state) => { writes.push({ cwd, worker, selected, state }); assert.equal(worker, id); assert.equal(selected, cardId); card.delivery = state; },
    dismiss: async (cwd, worker, selected) => { writes.push({ cwd, worker, selected, action: 'dismiss' }); assert.equal(worker, id); assert.equal(selected, cardId); card.state = 'closed'; },
  };
  workspace.refreshTasks = async worker => workspace.refreshQuestionCards(worker);
  workspace.send = async (worker, text, { questionCardAnswer }) => { inputs.push({ worker, text }); questionCardAnswer.attempted = true; return { turnId: 'accepted-input-turn' }; };
  const authFile = join(directory, 'auth.json'), password = randomBytes(24).toString('base64url');
  await setPassword(password, authFile);
  const app = await createApp({ rpc, workspace, authFile, workspaceFile: join(directory, 'workspace.json') });
  t.after(async () => { await app.close(); await rm(directory, { recursive: true, force: true }); });
  const request = (path, data, { cookie, origin = 'http://localhost:4242', method = data === undefined ? 'GET' : 'POST' } = {}) => {
    const incoming = new EventEmitter();
    Object.assign(incoming, { url: path, method, headers: { host: 'localhost:4242', origin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' }, async *[Symbol.asyncIterator]() { if (data !== undefined) yield Buffer.from(JSON.stringify(data)); } });
    const response = new Response(); response.once('finish', () => incoming.emit('close'));
    app.server.emit('request', incoming, response); return response.finished;
  };
  const login = await request('/api/login', { password }); assert.equal(login.statusCode, 200);
  const cookie = login.headers['set-cookie'];
  return { id, cardId, card, agent, writes, inputs, workspace, request, path: `/api/agents/${encodeURIComponent(id)}/question-cards/${encodeURIComponent(cardId)}`, authenticated: (path, data, options = {}) => request(path, data, { cookie, ...options }) };
}

test('saved-card HTTP actions require authentication and a same-origin request before any write', async t => {
  const f = await fixture(t);
  for (const [action, body] of [['answer', { answer: 'A harmless answer.' }], ['dismiss', {}]]) {
    const unauthenticated = await f.request(`${f.path}/${action}`, body);
    assert.equal(unauthenticated.statusCode, 403); assert.equal(unauthenticated.json().code, 'authentication_required');
    const foreign = await f.authenticated(`${f.path}/${action}`, body, { origin: 'https://other.example' });
    assert.equal(foreign.statusCode, 403); assert.match(foreign.json().error, /origin/i);
  }
  assert.deepEqual(f.writes, []); assert.deepEqual(f.inputs, []);
});

test('invalid answer fields and dismiss payloads are rejected before saved-card or native changes', async t => {
  const f = await fixture(t);
  for (const body of [{ answer: 'Valid text', decision: 'accept' }, { answer: 'Valid text', requestId: 'native-request' }, { answer: '' }, { answer: 'x'.repeat(8001) }]) {
    const response = await f.authenticated(`${f.path}/answer`, body);
    assert.equal(response.statusCode, 400); assert.equal(response.json().code, 'invalid_question_card_answer');
  }
  const dismiss = await f.authenticated(`${f.path}/dismiss`, { decision: 'accept' });
  assert.equal(dismiss.statusCode, 400); assert.match(dismiss.json().error, /only the selected saved question/i);
  assert.deepEqual(f.writes, []); assert.deepEqual(f.inputs, []);
});

test('authenticated answer routes the exact worker/card and returns the ordinary-input receipt', async t => {
  const f = await fixture(t);
  const response = await f.authenticated(`${f.path}/answer`, { answer: 'Use only the harmless selected scope.' });
  assert.equal(response.statusCode, 200); assert.deepEqual(response.json(), { accepted: true, turnId: 'accepted-input-turn' });
  assert.deepEqual(f.writes.map(row => [row.worker, row.selected, row.state]), [[f.id, f.cardId, 'submitting'], [f.id, f.cardId, 'submitted']]);
  assert.equal(f.inputs.length, 1); assert.equal(f.inputs[0].worker, f.id);
  assert.match(f.inputs[0].text, /Use only the harmless selected scope/);
  assert.match(f.inputs[0].text, /not a native approval response/);
  const duplicate = await f.authenticated(`${f.path}/answer`, { answer: 'Do not duplicate the answer.' });
  assert.equal(duplicate.statusCode, 409); assert.equal(duplicate.json().code, 'question_card_not_current');
  assert.equal(f.inputs.length, 1);
});

test('dismissal closes only the exact saved card and sends no native input', async t => {
  const f = await fixture(t);
  const response = await f.authenticated(`${f.path}/dismiss`, {});
  assert.equal(response.statusCode, 200); assert.deepEqual(response.json(), { dismissed: true });
  assert.deepEqual(f.writes.map(row => [row.worker, row.selected, row.action]), [[f.id, f.cardId, 'dismiss']]);
  assert.equal(f.card.state, 'closed'); assert.deepEqual(f.inputs, []); assert.deepEqual(f.agent.questions, []);
});

test('a stale card ID cannot select another saved question or trigger a native answer', async t => {
  const f = await fixture(t);
  const response = await f.authenticated(`/api/agents/${f.id}/question-cards/unrelated-q/answer`, { answer: 'Do not send.' });
  assert.equal(response.statusCode, 409); assert.equal(response.json().code, 'question_card_not_current');
  assert.deepEqual(f.writes, []); assert.deepEqual(f.inputs, []);
});
