// Run only with an authorized, pre-existing harmless question card in a test chat.
// This verifier creates no chats, questions or native permission requests.
import assert from 'node:assert/strict';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const titlePrefix = 'CCNG question persistence verification';
const harmlessAnswer = 'CCNG question persistence verification answer.';
const identity = card => [card.id, card.threadId, card.turnId, card.messageId, card.questionIndex, card.title, card.options];
function selected(state, workerId, cardId, { writing = false, missing = false } = {}) {
  assert.match(state.version || '', /^[12]\.\d+\.\d+$/, 'Use an authorized 1.x or 2.x test deployment.');
  const worker = state.agents?.find(agent => agent.id === workerId);
  assert.ok(worker && worker.role !== 'coordinator' && (!worker.provider || worker.provider === 'codex'), 'Select the exact authorized Codex test worker.');
  assert.ok(Array.isArray(worker.questionCards), 'This deployment does not expose saved question cards.');
  assert.ok(!worker.questionCardsError, 'Saved question cards have a persistence error.');
  if (writing) {
    assert.ok(state.codexConnected && worker.canSend, 'Restore the selected native connection before a test write.');
    assert.ok(!(worker.questions || []).length && (worker.ownStatus ?? worker.status) !== 'attention', 'A current native request needs manual attention; leave it unchanged.');
    assert.ok(!worker.handoff && !worker.summarizing && !worker.returning, 'Complete the test worker handoff before a test write.');
  }
  const card = worker.questionCards.find(question => question.id === cardId);
  if (!card && missing) return { worker, card: null };
  assert.ok(card && card.threadId === workerId && card.state !== 'closed', 'The exact saved question is not visible for this worker.');
  assert.ok(card.title?.startsWith(titlePrefix), 'Only a pre-existing harmless question with the verification title prefix can be used.');
  return { worker, card };
}

// Read only the original metadata already present in each state response. An
// absent history page cannot establish loss or justify fetching/creating input.
function inspectInlineQuestion(worker, card) {
  const messages = (worker.messages || []).filter(message => message.id === card.messageId && message.turnId === card.turnId);
  if (!messages.length) return 'not-loaded';
  assert.equal(messages.length, 1, 'The original message identity is ambiguous.');
  const message = messages[0];
  assert.equal(message.nativeType, 'agentMessage', 'The original message is not a native assistant message.');
  assert.ok(!message.nativeQuestionsTruncated, 'The original question metadata is incomplete; inline retention cannot be verified.');
  assert.ok(Number.isInteger(card.questionIndex) && card.questionIndex >= 0 && card.questionIndex < 32, 'The original inline question index is invalid.');
  const questions = (message.nativeQuestions || []).filter(question => question.questionIndex === card.questionIndex);
  assert.ok(questions.length, 'The original inline question is missing from its loaded message.');
  assert.equal(questions.length, 1, 'The original inline question identity is ambiguous.');
  assert.equal(questions[0].title, card.title, 'The original inline question wording does not match the saved question.');
  assert.deepEqual(questions[0].options, card.options, 'The original inline question options do not match the saved question.');
  assert.equal(questions[0].savedCardId, card.id, 'The original inline question has a different or missing saved-card binding.');
  return 'matched';
}

export async function verifyQuestionCards(request, { workerId, cardId, action = 'inspect', output = value => console.log(JSON.stringify(value)) } = {}) {
  let pendingOperation = null;
  try {
    assert.ok(typeof workerId === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(workerId), 'Provide the exact test-worker ID.');
    assert.ok(typeof cardId === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,199}$/.test(cardId), 'Provide the exact pre-existing test-card ID.');
    assert.ok(['inspect', 'answer', 'dismiss'].includes(action), 'Choose inspect, answer or dismiss.');
    const initial = await request('/api/state');
    const first = selected(initial, workerId, cardId);
    const firstInline = action === 'inspect' ? inspectInlineQuestion(first.worker, first.card) : null;
    const repeated = await request('/api/state');
    const current = selected(repeated, workerId, cardId, { writing: action !== 'inspect' });
    assert.deepEqual(identity(current.card), identity(first.card), 'The selected question changed between snapshots; inspect it manually.');
    assert.equal(current.card.delivery, first.card.delivery, 'The question delivery state changed before verification.');
    const inlineRetention = action === 'inspect' ? {
      snapshots: [firstInline, inspectInlineQuestion(current.worker, current.card)],
      scope: 'API metadata only; browser visibility is not verified.'
    } : null;
    if (inlineRetention) inlineRetention.status = inlineRetention.snapshots.every(state => state === 'matched') ? 'verified' : 'unverified';
    let outcome = 'saved card visible across two fresh snapshots';
    if (inlineRetention) outcome += inlineRetention.status === 'verified'
      ? '; exact original inline question retained in both API snapshots'
      : '; inline retention unverified because the original message is not loaded in every snapshot';
    if (action !== 'inspect') {
      if (action === 'answer') assert.equal(current.card.delivery, 'pending', 'Only a question awaiting an answer can receive the harmless test input.');
      else assert.notEqual(current.card.delivery, 'submitting', 'Do not dismiss an answer while its delivery is in progress.');
      const path = `/api/agents/${encodeURIComponent(workerId)}/question-cards/${encodeURIComponent(cardId)}/${action}`;
      pendingOperation = action + ' selected harmless test question';
      // A lost POST response is uncertain. Never repeat or compensate for it.
      const receipt = await request(path, action === 'answer' ? { answer: harmlessAnswer } : {});
      if (action === 'answer') assert.equal(receipt.accepted, true, 'The test answer was not confirmed as accepted input.');
      else assert.equal(receipt.dismissed, true, 'The test dismissal was not confirmed.');
      pendingOperation = null;
      const after = await request('/api/state');
      const result = selected(after, workerId, cardId, { missing: true });
      if (action === 'answer') {
        if (result.card) assert.equal(result.card.delivery, 'submitted', 'The accepted answer is not recorded as submitted.');
        else {
          const detail = await request(`/api/agents/${encodeURIComponent(workerId)}/tasks/${encodeURIComponent(cardId)}`);
          assert.equal(detail.id, cardId, 'Task readback returned a different question.');
          assert.equal(detail.state, 'closed', 'The question disappeared without a submitted receipt or processed task closure.');
        }
        outcome = 'ordinary input accepted and recorded; model processing is not asserted';
      } else {
        assert.equal(result.card, null, 'The explicitly dismissed question is still visible.');
        outcome = 'explicit dismissal removed the selected saved question';
      }
    }
    const result = { result: 'PASS', version: initial.version, workerId, cardId, action, outcome, ...(inlineRetention ? { inlineRetention } : {}), nativeApprovalsAnswered: false, chatsCreated: 0 };
    output(result); return result;
  } catch (error) {
    output({ result: 'FAIL', workerId, cardId, action, pendingOperation, error: error.message, next: 'Inspect this test chat and its Beads question before retrying. An unconfirmed POST may have succeeded. No action was retried and no native approval was answered.' });
    error.reported = true; throw error;
  }
}

async function main() {
  const [base, headersFile, workerId, cardId, action, ...extra] = process.argv.slice(2);
  assert.ok(base && headersFile && workerId && cardId && action && !extra.length, 'Usage: node tests/verify-deployed-question-cards.mjs HTTPS_BASE AUTH_HEADERS_FILE WORKER_ID CARD_ID inspect|answer|dismiss');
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
  const request = async (path, data) => {
    const response = await fetch(new URL(path, origin), {
      method: data === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { Cookie: auth.cookie, ...(auth.authorization ? { Authorization: auth.authorization } : {}), Origin: origin.origin, ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(data === undefined ? {} : { body: JSON.stringify(data) })
    });
    assert.equal(response.status, 200, `Deployed API returned unexpected HTTP ${response.status}; expected 200.`);
    try { return await response.json(); } catch { throw new Error('Deployed API did not return valid JSON.'); }
  };
  await verifyQuestionCards(request, { workerId, cardId, action });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await main(); }
  catch (error) {
    if (!error.reported) console.error(JSON.stringify({ result: 'FAIL', error: error.message, next: 'Check the protected HTTPS origin, private authentication file and exact harmless test card. No verification action was started.' }));
    process.exitCode = 1;
  }
}
