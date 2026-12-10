import test from 'node:test';
import assert from 'node:assert/strict';
import { BeadsTasks, sessionLabel } from '../server/beads.mjs';
import { QuestionCards, QUESTION_CARD_LABEL } from '../server/question-cards.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
function fixture() {
  const rows = new Map(), calls = [];
  let createErrorAfterWrite = false;
  const beads = new BeadsTasks({ run: async (_binary, args, settings) => {
    calls.push({ args, ...settings });
    const offset = args.indexOf('--readonly') >= 0 ? 2 : 1;
    const command = args[offset];
    const value = flag => args[args.indexOf(flag) + 1];
    const json = result => ({ stdout: JSON.stringify(result) });
    if (command === 'config') return json({ key: 'issue_prefix', value: 'sample' });
    if (command === 'list') {
      const labels = args.flatMap((arg, index) => arg === '--label' ? [args[index + 1]] : []);
      return json([...rows.values()].filter(row => labels.every(label => row.labels.includes(label))));
    }
    if (command === 'show') {
      const row = rows.get(args[offset + 1]);
      if (!row) throw Object.assign(new Error('Missing fixture row'), { stderr: 'No matching question.' });
      return json([row]);
    }
    if (command === 'create') {
      const id = value('--id');
      if (rows.has(id)) throw Object.assign(new Error('Duplicate fixture row'), { stderr: 'Already exists.' });
      const row = { id, title: value('--title'), description: value('--description'), status: value('--status'),
        labels: value('--labels').split(','), metadata: JSON.parse(value('--metadata')), updated_at: '2030-01-02T03:04:05Z' };
      rows.set(id, row);
      if (createErrorAfterWrite) throw Object.assign(new Error('Create receipt lost'), { stderr: 'Transport ended.' });
      return json(row);
    }
    if (command === 'update') {
      const row = rows.get(args[offset + 1]);
      row.metadata = JSON.parse(value('--metadata'));
      return json([row]);
    }
    if (command === 'close') {
      const row = rows.get(args[offset + 1]); row.status = 'closed';
      return json([row]);
    }
    throw new Error('Unsupported fixture command: ' + command);
  } });
  return { rows, calls, cards: new QuestionCards(beads), beads, loseCreateReceipt: () => { createErrorAfterWrite = true; } };
}
const message = (title = 'Please select the test environment.') => ({ id: 'native-message', turnId: 'native-turn', nativeQuestions: [
  { title, options: ['First test environment', 'Second test environment'], questionIndex: 0 },
  { title: 'What should the sample report contain?', options: null, questionIndex: 1 },
] });

async function firstCard(f) { return (await f.cards.capture('/project', 'worker-a', message()))[0]; }

test('complete questions use native tracker records and survive storage-object restart', async () => {
  const f = fixture(); const initial = await f.cards.capture('/project', 'worker-a', message());
  assert.equal(initial.length, 2);
  assert.notEqual(initial[0].id, initial[1].id);
  assert.match(initial[0].id, /^sample-q-[a-f0-9]{24}$/);
  assert.equal(initial[0].delivery, 'pending'); assert.equal(initial[0].state, 'blocked');
  assert.deepEqual((await new QuestionCards(f.beads).list('/project', 'worker-a')), initial);
  assert.deepEqual(await f.cards.list('/project', 'worker-b'), []);
  const row = f.rows.get(initial[0].id);
  assert.ok(row.labels.includes(QUESTION_CARD_LABEL));
  assert.ok(row.labels.includes('ccng-chat-question'));
  assert.ok(row.labels.includes(sessionLabel('worker-a')));
  assert.match(row.description, /^Needed: /); assert.match(row.description, /\nWhy: /); assert.match(row.description, /\n## Details\n/);
  const reads = f.calls.filter(call => call.args.includes('list'));
  assert.ok(reads.every(call => call.args.includes('--all') && call.args.includes('--readonly') && call.args[call.args.indexOf('--limit') + 1] === '0'));
  assert.ok(f.calls.every(call => call.args.includes('--sandbox') && call.timeout === 10000 && !call.shell));
});

test('repeated capture preserves native uniqueness, closed state and delivery state', async () => {
  const f = fixture(); const card = await firstCard(f);
  await f.cards.delivery('/project', 'worker-a', card.id, 'submitting', { attemptId: 'attempt-a' });
  await f.cards.delivery('/project', 'worker-a', card.id, 'submitted', { attemptId: 'attempt-a', turnId: 'reply-turn' });
  f.rows.get(card.id).status = 'closed';
  const captured = await f.cards.capture('/project', 'worker-a', message());
  assert.equal(captured[0].state, 'closed'); assert.equal(captured[0].delivery, 'submitted');
  assert.equal(captured[0].deliveryTurnId, 'reply-turn');
  assert.equal(f.calls.filter(call => call.args.includes('create')).length, 2);
  await assert.rejects(f.cards.capture('/project', 'worker-a', message('A changed question with the same native identity.')), /wording changed/);
});

test('a lost create acknowledgement reads the exact native ID once and does not create duplicates', async () => {
  const f = fixture(); f.loseCreateReceipt();
  const cards = await f.cards.capture('/project', 'worker-a', message());
  assert.equal(cards.length, 2); assert.equal(f.rows.size, 2);
  assert.equal(f.calls.filter(call => call.args.includes('create')).length, 2);
});

test('truncated, ambiguous and credential-shaped questions are never persisted', async () => {
  const f = fixture();
  assert.deepEqual(await f.cards.capture('/project', 'worker-a', { ...message(), nativeQuestionsTruncated: true }), []);
  const duplicate = message(); duplicate.nativeQuestions[1].questionIndex = 0;
  await assert.rejects(f.cards.capture('/project', 'worker-a', duplicate), /ambiguous/);
  await assert.rejects(f.cards.capture('/project', 'worker-a', message('password=fixture-value-should-not-be-saved')), error => error.code === 'question_card_protected' && !error.message.includes('fixture-value'));
  await assert.rejects(f.cards.capture('/project', 'worker-a', message('P'.repeat(8001))), /incomplete metadata/);
  assert.equal(f.rows.size, 0); assert.equal(f.calls.length, 0);
});

test('only the exact originating thread and intact app-managed identity can be changed', async () => {
  const f = fixture(); const card = await firstCard(f);
  f.rows.get(card.id).labels.push(sessionLabel('worker-b'));
  assert.deepEqual(await f.cards.list('/project', 'worker-b'), []);
  await assert.rejects(f.cards.dismiss('/project', 'worker-b', card.id), error => error.status === 404);
  f.rows.get(card.id).metadata.ccngQuestion.title = 'Changed outside the captured identity.';
  await assert.rejects(f.cards.list('/project', 'worker-a'), /invalid or incomplete metadata/);
  await assert.rejects(f.cards.delivery('/project', 'worker-a', card.id, 'submitting', { attemptId: 'attempt-a' }), /invalid or incomplete metadata/);
  assert.equal(f.calls.filter(call => call.args.includes('update') || call.args.includes('close')).length, 0);
});

test('ordinary linked questions without managed metadata are ignored and cannot be dismissed', async () => {
  const f = fixture();
  f.rows.set('sample-manual', { id: 'sample-manual', title: 'A manually recorded input', status: 'blocked', labels: [sessionLabel('worker-a'), 'ccng-chat-question', QUESTION_CARD_LABEL] });
  assert.deepEqual(await f.cards.list('/project', 'worker-a'), []);
  await assert.rejects(f.cards.dismiss('/project', 'worker-a', 'sample-manual'), /exact saved question/);
});

test('delivery survives restart and refuses another attempt or automatic resend', async () => {
  const f = fixture(); const card = await firstCard(f);
  await f.cards.delivery('/project', 'worker-a', card.id, 'submitting', { attemptId: 'attempt-a' });
  const restarted = new QuestionCards(f.beads);
  assert.equal((await restarted.list('/project', 'worker-a'))[0].delivery, 'submitting');
  await assert.rejects(restarted.delivery('/project', 'worker-a', card.id, 'submitting', { attemptId: 'attempt-b' }), error => error.code === 'question_card_delivery_locked');
  await assert.rejects(restarted.delivery('/project', 'worker-a', card.id, 'pending', { attemptId: 'attempt-b' }), error => error.code === 'question_card_delivery_locked');
  await restarted.delivery('/project', 'worker-a', card.id, 'unconfirmed', { attemptId: 'attempt-a' });
  await assert.rejects(restarted.delivery('/project', 'worker-a', card.id, 'submitting', { attemptId: 'attempt-a' }), error => error.code === 'question_card_delivery_locked');
  assert.equal(f.rows.get(card.id).status, 'blocked');
  assert.ok(!JSON.stringify(f.rows.get(card.id)).includes('Your reply text'));
});

test('only the same known pre-send attempt can reset pending; successful input does not close work', async () => {
  const f = fixture(); const card = await firstCard(f);
  const row = f.rows.get(card.id); row.metadata.unrelated = { preserved: true }; row.assignee = 'Existing owner';
  await f.cards.delivery('/project', 'worker-a', card.id, 'submitting', { attemptId: 'attempt-a' });
  const pending = await f.cards.delivery('/project', 'worker-a', card.id, 'pending', { attemptId: 'attempt-a' });
  assert.equal(pending.delivery, 'pending'); assert.ok(!pending.attemptId);
  await f.cards.delivery('/project', 'worker-a', card.id, 'submitting', { attemptId: 'attempt-b' });
  await f.cards.delivery('/project', 'worker-a', card.id, 'submitted', { attemptId: 'attempt-b', turnId: 'new-turn' });
  await f.cards.delivery('/project', 'worker-a', card.id, 'submitted', { attemptId: 'attempt-b', turnId: 'new-turn' });
  assert.equal(row.status, 'blocked'); assert.equal(row.assignee, 'Existing owner'); assert.deepEqual(row.metadata.unrelated, { preserved: true });
  await assert.rejects(f.cards.delivery('/project', 'worker-a', card.id, 'pending', { attemptId: 'attempt-b' }), error => error.code === 'question_card_delivery_locked');
});

test('explicit dismissal closes only the managed question and repeated capture cannot reopen it', async () => {
  const f = fixture(); const card = await firstCard(f);
  const before = clone(f.rows.get(card.id));
  const dismissed = await f.cards.dismiss('/project', 'worker-a', card.id);
  assert.equal(dismissed.state, 'closed');
  assert.deepEqual(f.rows.get(card.id).metadata, before.metadata);
  assert.deepEqual(f.rows.get(card.id).labels, before.labels);
  await f.cards.dismiss('/project', 'worker-a', card.id);
  assert.equal(f.calls.filter(call => call.args.includes('close')).length, 1);
  assert.equal((await f.cards.capture('/project', 'worker-a', message()))[0].state, 'closed');
  assert.equal((await f.cards.list('/project', 'worker-a')).filter(card => card.state !== 'closed').length, 1);
});


test('explicit dismissal after restart settles a stranded submitting card without authorizing another answer', async () => {
  const f = fixture(); const card = await firstCard(f);
  await f.cards.delivery('/project', 'worker-a', card.id, 'submitting', { attemptId: 'original-attempt' });
  const restarted = new QuestionCards(f.beads);
  const dismissed = await restarted.dismiss('/project', 'worker-a', card.id);
  assert.equal(dismissed.state, 'closed'); assert.equal(dismissed.delivery, 'submitting');
  assert.equal(dismissed.attemptId, 'original-attempt');
  await assert.rejects(restarted.delivery('/project', 'worker-a', card.id, 'submitting', { attemptId: 'new-attempt' }), /already been answered or dismissed/);
  assert.equal((await restarted.capture('/project', 'worker-a', message()))[0].state, 'closed');
  const close = f.calls.find(call => call.args.includes('close'));
  assert.match(close.args[close.args.indexOf('--reason') + 1], /input already accepted by the worker was not cancelled/);
});

test('concurrent capture uses native uniqueness and never duplicates or overwrites question rows', async () => {
  const f = fixture();
  const [first, second] = await Promise.all([
    f.cards.capture('/project', 'worker-a', message()),
    new QuestionCards(f.beads).capture('/project', 'worker-a', message()),
  ]);
  assert.deepEqual(first, second); assert.equal(f.rows.size, 2);
  assert.ok([...f.rows.values()].every(row => row.status === 'blocked' && row.metadata.ccngQuestion.delivery === 'pending'));
});
