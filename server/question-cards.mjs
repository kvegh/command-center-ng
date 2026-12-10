import { createHash } from 'node:crypto';
import { CHAT_QUESTION_LABEL, sessionLabel } from './beads.mjs';

export const QUESTION_CARD_LABEL = 'ccng-native-question';
const fail = (message, status = 409, code = 'question_card_unavailable') => Object.assign(new Error(message), { status, code });
const deliveries = new Set(['pending', 'submitting', 'submitted', 'unconfirmed']);
const identifier = value => typeof value === 'string' && value.length > 0 && value.length <= 200 && !/[\x00-\x1f\x7f]/.test(value);
const credentials = /\b(?:gh[pousr]_|github_pat_|sk-)[A-Za-z0-9_-]{20,}|\bAKIA[A-Z0-9]{16}\b|\bauthorization\s*:\s*(?:bearer|basic)\s+\S+|\b(?:password|passwd|api[_ -]?key|access[_ -]?token|client[_ -]?secret|token|secret)\s*[:=]\s*(?:"[^"\r\n]{8,}"|'[^'\r\n]{8,}'|[^\s"']{8,})|-----BEGIN (?:[A-Z ]*PRIVATE KEY|OPENSSH PRIVATE KEY)-----/i;
const fingerprint = (title, options) => createHash('sha256').update(JSON.stringify([title, options])).digest('hex');
const identityHash = data => createHash('sha256').update(JSON.stringify([data.threadId, data.turnId, data.messageId, data.questionIndex])).digest('hex').slice(0, 24);

function questionData(value, threadId) {
  if (!value || value.version !== 1 || value.threadId !== threadId || !identifier(value.turnId) || !identifier(value.messageId)
    || !Number.isInteger(value.questionIndex) || value.questionIndex < 0 || value.questionIndex >= 32
    || typeof value.title !== 'string' || !value.title.trim() || value.title.includes('\0')
    || !(value.options === null || Array.isArray(value.options) && value.options.length <= 16 && value.options.every(option => typeof option === 'string' && option.trim() && !option.includes('\0')))
    || value.title.length + (value.options || []).reduce((size, option) => size + option.length, 0) > 8000
    || !deliveries.has(value.delivery) || value.fingerprint !== fingerprint(value.title, value.options)
    || (value.attemptId !== undefined && !identifier(value.attemptId))
    || (value.deliveryTurnId !== undefined && !identifier(value.deliveryTurnId))
    || (value.delivery !== 'pending' && !value.attemptId)) throw fail('A saved question card has invalid or incomplete metadata.', 503);
  if (credentials.test([value.title, ...(value.options || [])].join('\n'))) throw fail('Question details appear to contain protected credential material. Keep them out of Beads and use the protected input mechanism.', 400, 'question_card_protected');
  return value;
}

function parseRows(text) {
  let rows;
  try { rows = JSON.parse(text); } catch { throw fail('Beads returned invalid question-card JSON.', 503); }
  if (!Array.isArray(rows)) throw fail('Beads returned an invalid question-card list.', 503);
  return rows;
}

function storedCard(row, threadId) {
  const labels = row?.labels;
  if (!Array.isArray(labels) || ![QUESTION_CARD_LABEL, CHAT_QUESTION_LABEL, sessionLabel(threadId)].every(label => labels.includes(label))) return null;
  const data = row.metadata?.ccngQuestion;
  // Handover may associate a question task with another conversation. The
  // original question identity still belongs to its originating worker only.
  if (data?.threadId !== threadId) return null;
  questionData(data, threadId);
  if (!identifier(row.id) || !new RegExp('^[A-Za-z0-9][A-Za-z0-9_-]*-q-' + identityHash(data) + '$').test(row.id)
    || typeof row.status !== 'string') throw fail('Beads returned an invalid managed question-card identity.', 503);
  return {
    id: row.id, threadId, turnId: data.turnId, messageId: data.messageId, questionIndex: data.questionIndex,
    title: data.title, options: data.options, state: row.status, delivery: data.delivery,
    ...(data.attemptId ? { attemptId: data.attemptId } : {}),
    ...(data.deliveryTurnId ? { deliveryTurnId: data.deliveryTurnId } : {}), updatedAt: row.updated_at || null,
  };
}

// Persist display and delivery state in the already selected Beads tracker.
// This never stores native approval callbacks or makes saved text authority.
export class QuestionCards {
  constructor(beads) { this.beads = beads; this.prefixes = new Map(); }
  async rows(cwd, threadId) {
    const label = sessionLabel(threadId);
    // Read every matching row, including closed history. A command/buffer error
    // is visible rather than silently dropping older unanswered questions.
    return parseRows(await this.beads.command(cwd, ['list', '--json', '--flat', '--all', '--limit', '0', '--label', label, '--label', QUESTION_CARD_LABEL]));
  }
  async list(cwd, threadId) {
    return (await this.rows(cwd, threadId)).map(row => storedCard(row, threadId)).filter(Boolean);
  }
  async prefix(cwd) {
    if (this.prefixes.has(cwd)) return this.prefixes.get(cwd);
    let value;
    try {
      const config = JSON.parse(await this.beads.command(cwd, ['config', 'get', 'issue_prefix', '--json']));
      value = typeof config === 'string' ? config : config.value;
    } catch { throw fail('The existing Beads issue prefix could not be read.', 503); }
    if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/.test(value)) throw fail('The existing Beads issue prefix is invalid.', 503);
    this.prefixes.set(cwd, value); return value;
  }
  async capture(cwd, threadId, message) {
    sessionLabel(threadId);
    if (!message?.nativeQuestions?.length || message.nativeQuestionsTruncated) return [];
    if (!identifier(message.id) || !identifier(message.turnId) || message.nativeQuestions.length > 32) throw fail('The native question identity is incomplete.', 400);
    const questions = message.nativeQuestions.map(question => {
      const data = { version: 1, threadId, turnId: message.turnId, messageId: message.id, questionIndex: question.questionIndex,
        title: question.title, options: question.options ?? null, delivery: 'pending' };
      data.fingerprint = fingerprint(data.title, data.options);
      return questionData(data, threadId);
    });
    if (new Set(questions.map(question => question.questionIndex)).size !== questions.length) throw fail('The native question indices are ambiguous.', 400);
    const prefix = await this.prefix(cwd);
    const rows = new Map((await this.rows(cwd, threadId)).map(row => [row.id, row]));
    const cards = [];
    for (const data of questions) {
      const id = prefix + '-q-' + identityHash(data);
      let row = rows.get(id);
      if (!row) {
        const description = 'Needed: Please answer the saved assistant question. Read the complete wording and choices in Details.\nWhy: The worker needs your decision or answer to continue.\n\n## Details\n' + data.title + '\n\n'
          + (data.options?.length ? 'Choices:\n' + data.options.map(option => '- ' + option).join('\n') + '\n\n' : '')
          + 'This saved assistant question is linked to its original conversation. An answer is ordinary user input, not a restored native approval. The worker must process it before closing this task. Dismissal is an explicit user action.';
        try {
          await this.beads.command(cwd, ['create', '--id', id, '--type', 'task', '--status', 'blocked', '--priority', '2',
            '--title', 'Question: ' + data.title.replace(/\s+/g, ' ').trim().slice(0, 180), '--description', description,
            '--labels', [sessionLabel(threadId), QUESTION_CARD_LABEL, CHAT_QUESTION_LABEL].join(','), '--metadata', JSON.stringify({ ccngQuestion: data }), '--json'], { readonly: false });
        } catch (error) {
          // Native Beads owns uniqueness. A concurrent capture may already have
          // created this exact ID; inspect it once without retrying the write.
          try { row = parseRows(await this.beads.command(cwd, ['show', id, '--json'])).find(row => row.id === id); }
          catch { throw error; }
          if (!row) throw error;
        }
        if (!row) row = parseRows(await this.beads.command(cwd, ['show', id, '--json'])).find(row => row.id === id);
      }
      const card = storedCard(row, threadId);
      if (!card || row.metadata.ccngQuestion.fingerprint !== data.fingerprint) throw fail('The saved question identity or wording changed. Inspect its original conversation before answering.', 409, 'question_card_changed');
      cards.push(card);
    }
    return cards;
  }
  async read(cwd, threadId, id) {
    sessionLabel(threadId);
    if (!identifier(id) || !/^[A-Za-z0-9][A-Za-z0-9_-]*-q-[a-f0-9]{24}$/.test(id)) throw fail('Choose an exact saved question card.', 400);
    const row = parseRows(await this.beads.command(cwd, ['show', id, '--json'])).find(row => row.id === id);
    const card = storedCard(row, threadId);
    if (!card) throw fail('Choose a saved question belonging to this worker.', 404);
    return { row, card };
  }
  async delivery(cwd, threadId, id, state, { attemptId, turnId } = {}) {
    if (!deliveries.has(state) || !identifier(attemptId) || (turnId !== undefined && !identifier(turnId))) throw fail('The answer delivery identity is invalid.', 400);
    const { row, card } = await this.read(cwd, threadId, id);
    if (card.state === 'closed') throw fail('This saved question has already been answered or dismissed.');
    if (card.delivery === state && card.attemptId === attemptId && state !== 'pending') return card;
    const starting = state === 'submitting' && card.delivery === 'pending';
    const finishing = ['pending', 'submitted', 'unconfirmed'].includes(state) && card.delivery === 'submitting' && card.attemptId === attemptId;
    if (!starting && !finishing) throw fail('An answer is already submitted or its delivery needs verification. It will not be sent again.', 409, 'question_card_delivery_locked');
    const data = { ...row.metadata.ccngQuestion, delivery: state };
    if (state === 'pending') { delete data.attemptId; delete data.deliveryTurnId; }
    else { data.attemptId = attemptId; if (turnId) data.deliveryTurnId = turnId; }
    await this.beads.command(cwd, ['update', id, '--metadata', JSON.stringify({ ...row.metadata, ccngQuestion: data }), '--json'], { readonly: false });
    const verified = await this.read(cwd, threadId, id);
    if (verified.card.delivery !== state || state !== 'pending' && verified.card.attemptId !== attemptId) throw fail('Beads did not confirm the answer delivery state. Check the conversation before another response.', 503);
    return verified.card;
  }
  async dismiss(cwd, threadId, id) {
    const { card } = await this.read(cwd, threadId, id);
    if (card.state === 'closed') return card;
    // The Workspace guards actual in-process sends. A persisted submitting
    // marker may outlive that process; explicit dismissal must remain possible.
    await this.beads.command(cwd, ['close', id, '--reason', 'The user explicitly dismissed this saved question. No native request was answered or cancelled, and input already accepted by the worker was not cancelled.', '--json'], { readonly: false });
    const verified = await this.read(cwd, threadId, id);
    if (verified.card.state !== 'closed') throw fail('Beads did not confirm this question dismissal.', 503);
    return verified.card;
  }
}
