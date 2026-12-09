import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyManagedProjects } from './verify-deployed-managed-projects.mjs';

function fixture({ tool = false, lostCreation = false } = {}) {
  const agents = [], calls = [], output = [];
  const state = () => ({ version: '2.0.0', codexConnected: true, projectsRoot: '/example/ccng-wd/projects', defaultCwd: '/example/ccng-wd/projects', agents: structuredClone(agents) });
  const request = async (path, data, expectedStatus = 200) => {
    calls.push({ path, data, expectedStatus });
    if (path === '/api/state') return state();
    if (path === '/api/agents') {
      if (expectedStatus === 400) return { error: 'Invalid project directory.' };
      const id = 'test-chat-' + agents.length;
      agents.push({ id, cwd: data.cwd, ownStatus: 'idle', turnId: null, questions: [], messages: [
        { type: 'user', text: data.goal },
        ...(tool ? [{ type: 'activity', id: 'tool:read', nativeTool: { name: 'read' } }] : []),
        { type: 'assistant', text: 'CCNG managed directory verification complete.' }
      ] });
      if (lostCreation) throw new Error('Synthetic creation receipt unknown.');
      return { id };
    }
    const id = /^\/api\/agents\/(.+)\/close$/.exec(path)?.[1];
    assert.ok(id); agents.splice(agents.findIndex(agent => agent.id === id), 1); return { ok: true };
  };
  return { request, agents, calls, output, options: { output: row => output.push(row), pause: async () => assert.fail('Immediately idle fixtures must not poll again.'), nonce: 'synthetic-only' } };
}

test('deployed verifier checks negative directories and two actual creation responses sharing one cwd', async () => {
  const f = fixture(), result = await verifyManagedProjects(f.request, f.options);
  assert.equal(result.result, 'PASS'); assert.equal(result.sharedProject, true);
  assert.equal(f.calls.filter(call => call.expectedStatus === 400).length, 3);
  const creates = f.calls.filter(call => call.path === '/api/agents' && call.expectedStatus === 201);
  assert.equal(creates.length, 2); assert.equal(creates[0].data.cwd, creates[1].data.cwd);
  assert.match(creates[0].data.goal, /Do not use tools/);
  assert.equal(f.agents.length, 0); assert.equal(result.closedIds.length, 2);
  assert.ok(f.calls.every(call => !/stop|interrupt|answer|delete|send/.test(call.path)));
});

test('tool activity fails visibly and preserves the test chat and project without retries', async () => {
  const f = fixture({ tool: true });
  await assert.rejects(verifyManagedProjects(f.request, f.options), /tool activity/);
  assert.equal(f.agents.length, 1);
  assert.equal(f.calls.filter(call => call.expectedStatus === 201).length, 1);
  assert.equal(f.calls.filter(call => call.path.endsWith('/close')).length, 0);
  assert.deepEqual(f.output.at(-1).createdIds, ['test-chat-0']); assert.equal(f.output.at(-1).result, 'FAIL');
});

test('an unknown creation receipt is never retried or cleaned up using a guessed chat ID', async () => {
  const f = fixture({ lostCreation: true });
  await assert.rejects(verifyManagedProjects(f.request, f.options), /receipt unknown/);
  assert.equal(f.agents.length, 1); assert.equal(f.calls.filter(call => call.expectedStatus === 201).length, 1);
  assert.deepEqual(f.output.at(-1).createdIds, []);
  assert.match(f.output.at(-1).pendingOperation, /create/);
  assert.equal(f.calls.filter(call => call.path.endsWith('/close')).length, 0);
});

test('CLI preflight emits a readable JSON failure without opening a connection', async () => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const { fileURLToPath } = await import('node:url');
  const script = fileURLToPath(new URL('./verify-deployed-managed-projects.mjs', import.meta.url));
  await assert.rejects(promisify(execFile)(process.execPath, [script, 'http://example.test', '/unused-auth-file'], { timeout: 5000 }), error => {
    assert.equal(error.code, 1);
    const result = JSON.parse(error.stderr); assert.equal(result.result, 'FAIL');
    assert.match(result.error, /protected HTTPS/); assert.match(result.next, /No verification action was started/);
    return true;
  });
});
