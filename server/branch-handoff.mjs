import { randomUUID } from 'node:crypto';
import { realpath } from 'node:fs/promises';
import { readCodexGoal, pauseCodexGoal } from './branch-continuation.mjs';
import { HANDOFF_CHECKPOINT_REQUEST, summaryPrompt, readSummary } from './branch-summary.mjs';
import { hasOpenAsyncQuestions, observeHandoffQuestions, handoffQuestionNeedsReview } from './async-question-replies.mjs';

const sourceKinds = ['cli', 'vscode', 'exec', 'appServer', 'subAgent', 'subAgentReview', 'subAgentCompact', 'subAgentThreadSpawn', 'subAgentOther', 'unknown'];
const fail = message => Object.assign(new Error(message), { status: 409 });
const attention = agent => agent.questions.length || hasOpenAsyncQuestions(agent) || agent.thread.status?.activeFlags?.some(flag => ['waitingOnApproval', 'waitingOnUserInput'].includes(flag));
const checkpoint = `${HANDOFF_CHECKPOINT_REQUEST} The user requested Hand back & close for this branch. Stop starting ordinary project work. At the next safe checkpoint, save useful progress and unfinished tasks, record exact external job IDs and who must monitor them, and settle branch-owned local background terminals and all spawned agents. Do not interrupt unsafe work, answer pending permissions, change task states to complete, or archive anything. Finish this turn when local work is safely settled. The application will transfer task links and request the handoff summary separately.`;

// Process-local coordination only. Native history and Beads remain the durable
// records; a backend restart never fabricates completion or replays delivery.
export class BranchHandoffs {
  constructor(workspace, { timeout = 30 * 60_000, poll = 2000 } = {}) {
    this.workspace = workspace; this.records = new Map(); this.completions = []; this.deliveringParents = new Map();
    this.timeout = timeout; this.poll = poll;
  }
  ready(agent) { return this.workspace.readyFor ? this.workspace.readyFor(agent) : this.workspace.rpc.ready; }
  active(id) { return this.workspace.returnJobs.has(id); }
  incoming(id) { return this.deliveringParents.has(id); }
  observeQuestions(branch) {
    const record = this.records.get(branch.id);
    if (record && this.active(branch.id) && ['waiting', 'stopping'].includes(branch.handoff?.phase)) observeHandoffQuestions(branch, record.observedAsyncQuestions);
  }
  checkQuestions(branch, record) {
    if (handoffQuestionNeedsReview(branch, record.observedAsyncQuestions)) throw fail('A native question ended or its answer was unconfirmed. Your branch and any unsent answer are kept. Review them, then explicitly retry Hand back & close.');
  }
  state(branch, record, phase, detail) {
    branch.handoff = { phase, detail, parentId: branch.parentId, ...(record.taskCount !== undefined ? { taskCount: record.taskCount } : {}) };
    this.workspace.changed();
  }
  start(id) {
    const w = this.workspace, branch = w.agent(id);
    if (!branch.parentId || (branch.provider && !['codex', 'claude'].includes(branch.provider)) || branch.role === 'coordinator') throw fail('Choose a local Codex or Claude branch to hand back.');
    if (this.incoming(id)) throw fail('A child branch is delivering its handoff here. Wait for that delivery before handing this parent back.');
    if (this.active(id)) return { id, parentId: branch.parentId };
    if (w.summaryJobs.has(id)) throw fail('Wait for the current summary preparation before handing back.');
    if (!branch.canSend || !this.ready(branch)) throw fail('Reconnect a branch that accepts input before handing back.');
    const record = this.records.get(id) || { clientId: `ccng-handoff-${randomUUID()}` };
    if (record.archiveUncertain) throw fail('Native archive confirmation was lost. Inspect the native branch before closing its retained view; the summary was already delivered.');
    // A new explicit attempt follows user review; closed historical questions
    // alone must not permanently block retry. Never infer whether a draft exists.
    record.observedAsyncQuestions = new Map();
    this.records.set(id, record);
    this.state(branch, record, 'waiting', 'Handback queued. You can switch tabs; pending requests remain yours to answer.');
    // Reserve the existing handoff gate before any asynchronous work can race it.
    const job = Promise.resolve().then(() => this.run(branch, record)).catch(error => {
      this.state(branch, record, 'failed', error.message); branch.handoff.error = error.message;
    }).finally(() => {
      if (this.deliveringParents.get(branch.parentId) === id) this.deliveringParents.delete(branch.parentId);
      w.returnJobs.delete(id); w.changed();
    });
    w.returnJobs.set(id, job); this.observeQuestions(branch); w.changed();
    return { id, parentId: branch.parentId };
  }
  async until(branch, check, detail, timeout = this.timeout) {
    const w = this.workspace, deadline = Date.now() + timeout;
    while (true) {
      if (!this.ready(branch) || w.agents.get(branch.id) !== branch) throw fail('Native connection or branch changed. The branch is kept; reconnect and retry.');
      if (await check()) return;
      if (Date.now() >= deadline) throw fail(`${detail} The branch is kept. Resolve its pending work and retry Hand back & close.`);
      await new Promise(resolve => {
        const wake = () => { clearTimeout(timer); w.off('change', wake); resolve(); };
        const timer = setTimeout(wake, this.poll); w.once('change', wake);
      });
    }
  }
  async read(branch) {
    if (branch.provider === 'claude') { await this.workspace.claude.inspectHandoff(branch); return branch.thread; }
    const { thread } = await this.workspace.rpc.call('thread/read', { threadId: branch.id });
    if (!thread || thread.id !== branch.id) throw fail('Codex did not return the exact branch. It remains open.');
    branch.thread = thread; return thread;
  }
  async checkpoint(branch, record) {
    if (branch.provider === 'claude') return this.claudeCheckpoint(branch, record);
    const w = this.workspace;
    this.state(branch, record, 'waiting', 'Waiting for branch requests to be answered before its safe checkpoint.');
    await this.until(branch, async () => { await this.read(branch); this.observeQuestions(branch); this.checkQuestions(branch, record); return !attention(branch); }, 'The branch still needs an answer.');
    await w.activate(branch.id);
    await this.read(branch);
    this.checkQuestions(branch, record);
    if (attention(branch)) throw fail('The branch needs an answer before its checkpoint. The branch is kept.');
    if (record.checkpointUncertain) throw fail('Checkpoint acceptance is uncertain. Inspect the branch; no checkpoint request was repeated.');
    if (!record.checkpointTurn) {
      this.state(branch, record, 'stopping', 'Asking the branch to finish at a safe checkpoint and settle local work.');
      if (branch.thread.status?.type === 'active') {
        if (!branch.turnId) await w.history(branch.id);
        if (!branch.turnId) throw fail('The active native turn could not be identified. The branch is kept.');
        this.checkQuestions(branch, record);
        if (attention(branch)) throw fail('The branch needs an answer before its checkpoint. The branch is kept.');
        record.checkpointTurn = branch.turnId;
        try { await w.rpc.call('turn/steer', { threadId: branch.id, expectedTurnId: record.checkpointTurn, input: [{ type: 'text', text: checkpoint, text_elements: [] }] }); }
        catch (error) { record.checkpointUncertain = true; throw fail(`Checkpoint acceptance is uncertain. Check the branch before retrying. ${error.message}`); }
      } else {
        const context = await w.instructionContext(branch);
        this.checkQuestions(branch, record);
        if (attention(branch) || branch.thread.status?.type !== 'idle') throw fail('The branch changed before its checkpoint. The branch is kept.');
        record.checkpointUncertain = true;
        const { turn } = await w.rpc.call('turn/start', { threadId: branch.id, input: [{ type: 'text', text: checkpoint, text_elements: [] }], additionalContext: context });
        record.checkpointTurn = turn.id; record.checkpointUncertain = false;
        if (branch.finishedTurn?.id !== turn.id) { branch.turnId = turn.id; branch.thread.status = { type: 'active', activeFlags: [] }; }
      }
    }
    if (record.checkpointUncertain) throw fail('Checkpoint acceptance is uncertain. Inspect the branch; no checkpoint request was repeated.');
    await this.until(branch, async () => {
      await this.read(branch);
      this.observeQuestions(branch); this.checkQuestions(branch, record);
      if (attention(branch) || branch.thread.status?.type === 'active') return false;
      if (branch.finishedTurn?.id === record.checkpointTurn) {
        if (branch.finishedTurn.status !== 'completed') { delete record.checkpointTurn; throw fail('The checkpoint turn did not complete successfully. The branch remains open; retry requests a new safe checkpoint.'); }
        return branch.thread.status?.type === 'idle';
      }
      const page = await w.rpc.call('thread/turns/list', { threadId: branch.id, limit: 100, itemsView: 'full' });
      const turn = page.data?.find(turn => turn.id === record.checkpointTurn);
      if (turn && turn.status !== 'inProgress' && turn.status !== 'completed') { delete record.checkpointTurn; throw fail('The checkpoint turn was interrupted or failed. The branch remains open; retry requests a new safe checkpoint.'); }
      return turn?.status === 'completed' && branch.thread.status?.type === 'idle';
    }, 'Waiting for the branch to complete its safe checkpoint.');
    // Pause only AFTER an actual idle checkpoint. Pause is not assumed to be a
    // safe way to interrupt a running native tool, and accounting is preserved.
    const goal = await readCodexGoal(w.rpc, branch.id);
    await this.read(branch);
    this.checkQuestions(branch, record);
    if (branch.thread.status?.type !== 'idle' || attention(branch)) throw fail('Native work resumed before its goal could be paused. The branch is kept.');
    if (goal?.status === 'active') await pauseCodexGoal(w.rpc, branch.id);
    await this.settled(branch);
  }
  async claudeTurn(branch, record, key, text, timeout = this.timeout) {
    const w = this.workspace;
    // Claude input streaming can acknowledge queued text during an older turn.
    // Enqueue only at idle and bind both receipt and completion to this UUID.
    if (!record[key]) {
      await this.until(branch, async () => {
        const state = await w.claude.inspectHandoff(branch);
        this.observeQuestions(branch); this.checkQuestions(branch, record);
        return state.status === 'idle' && !state.queuedInputIds.length && !attention(branch);
      }, 'Waiting for Claude to finish its current turn before the handback request.');
      const context = await w.instructionContext(branch);
      const instructions = Object.values(context).map(part => part.value).join('\n\n');
      this.checkQuestions(branch, record);
      if (attention(branch)) throw fail('Claude needs an answer before handback. The branch is kept.');
      const request = { messageId: randomUUID(), text };
      record[key] = request; // Acceptance may be uncertain even if send throws.
      try {
        await w.claude.send(branch, text, { clientMessageId: request.messageId, internal: true, requireIdle: true, instructions,
          stillOpen: () => w.agents.get(branch.id) === branch && !attention(branch) });
      } catch (error) {
        // Only a definitive pre-enqueue rejection permits a fresh request.
        // A lost/uncertain acknowledgement must retain this exact UUID.
        if (error.code === 'native_input_not_sent') delete record[key];
        throw error;
      }
    }
    const request = record[key]; let completion;
    await this.until(branch, async () => {
      const state = await w.claude.inspectHandoff(branch);
      this.observeQuestions(branch); this.checkQuestions(branch, record);
      completion = state.completions?.find(item => item.messageIds.includes(request.messageId)) || state.lastCompleted;
      if (!completion?.messageIds.includes(request.messageId)) return false;
      if (completion.status !== 'completed') {
        delete record[key];
        if (key === 'claudeSummary') delete record.claudeCheckpoint;
        throw fail('The Claude handback request failed. The branch remains open; an explicit retry can request a new checkpoint.');
      }
      return state.status === 'idle' && !attention(branch) && await w.claude.handoffReceipt(branch, request);
    }, 'Claude handback completion and exact native receipt remain unconfirmed; no request was repeated.', timeout);
    return completion;
  }
  async claudeCheckpoint(branch, record) {
    this.state(branch, record, 'waiting', 'Waiting for Claude to finish its active turn and for branch requests to be answered.');
    await this.claudeTurn(branch, record, 'claudeCheckpoint', checkpoint);
    this.state(branch, record, 'stopping', 'Claude completed its checkpoint. Verifying local background work.');
    await this.settled(branch);
  }
  async prepareSummary(branch, record) {
    if (branch.provider !== 'claude') return this.workspace.generateSummary(branch);
    const w = this.workspace;
    await w.refreshTasks(branch.id);
    const prompt = summaryPrompt(branch.goal, branch.tracker?.tasks) + '\nReturn only a JSON object with one string field named "summary".';
    const completion = await this.claudeTurn(branch, record, 'claudeSummary', prompt, w.summaryTimeout);
    if (completion.sequence !== branch.handoffCompletedSequence) {
      delete record.claudeSummary; delete record.claudeCheckpoint;
      throw fail('Claude completed newer work after this summary. The branch is kept; retry to prepare a current summary.');
    }
    let text;
    try { text = readSummary(completion.text, 'Claude'); }
    catch (error) { delete record.claudeSummary; throw error; } // Completed invalid output can be regenerated on explicit retry.
    branch.returnSummary = { text, turnId: record.claudeSummary.messageId, delivered: false }; w.changed();
    return branch.returnSummary;
  }
  async pages(method, params) {
    const rows = [], cursors = new Set(); let cursor;
    do {
      const page = await this.workspace.rpc.call(method, { ...params, ...(cursor ? { cursor } : {}) });
      if (!Array.isArray(page.data) || !Object.hasOwn(page, 'nextCursor')) throw fail(`Native ${method} returned incomplete safety information. The branch is kept.`);
      rows.push(...page.data); cursor = page.nextCursor;
      if (cursor && cursors.has(cursor)) throw fail('Native pagination repeated a cursor. The branch is kept.');
      if (cursor) cursors.add(cursor);
    } while (cursor);
    return rows;
  }
  async settled(branch) {
    const w = this.workspace;
    if (branch.provider === 'claude') {
      const state = await w.claude.inspectHandoff(branch);
      if (!state.safe || attention(branch)) throw fail(state.reason || 'Claude still has local work or a pending request. The branch remains open.');
      return;
    }
    const descendants = await this.pages('thread/list', { ancestorThreadId: branch.id, sourceKinds, modelProviders: [], limit: 100 });
    for (const candidate of [branch, ...descendants]) {
      const { thread } = await w.rpc.call('thread/read', { threadId: candidate.id });
      if (!thread || thread.id !== candidate.id || !['idle', 'notLoaded'].includes(thread.status?.type) || thread.status?.activeFlags?.length) throw fail('The branch or a spawned agent still has native work or a request. It remains open.');
      if (candidate.id === branch.id && (thread.status.type !== 'idle' || attention(branch))) throw fail('The branch is no longer idle. It remains open.');
      const terminals = await this.pages('thread/backgroundTerminals/list', { threadId: candidate.id, limit: 100 });
      if (terminals.length) throw fail('Branch-owned local background terminals remain. Let the branch settle them before retrying.');
      if ((await readCodexGoal(w.rpc, candidate.id))?.status === 'active') throw fail('The branch or a spawned agent still has an active native goal. It remains open.');
    }
  }
  async received(parentId, record) {
    const parent = this.workspace.agent(parentId);
    if (parent.provider === 'claude') return this.workspace.claude.handoffReceipt(parent, { messageId: record.claudeDeliveryId, text: record.messageText });
    // Exact native identity, never matching summary text or treating RPC ACK as
    // durable delivery. Bound history reads while permitting safe explicit retry.
    let cursor;
    for (let pageNumber = 0; pageNumber < 3; pageNumber++) {
      const page = await this.workspace.rpc.call('thread/turns/list', { threadId: parentId, limit: 50, itemsView: 'full', ...(cursor ? { cursor } : {}) });
      if (!Array.isArray(page.data)) throw fail('Native parent receipt history is unavailable. The branch is kept.');
      if (page.data.some(turn => turn.items?.some(item => item.type === 'userMessage' && (item.clientId === record.clientId
        || (record.messageText && item.content?.filter(part => part.type === 'text').map(part => part.text).join('\n') === record.messageText))))) return true;
      if (!page.nextCursor || page.nextCursor === cursor) break;
      cursor = page.nextCursor;
    }
    return false;
  }
  async run(branch, record) {
    const w = this.workspace;
    if (branch.provider === 'claude' && !record.summary && record.claudeSummary) {
      const state = await w.claude.inspectHandoff(branch);
      const completed = state.completions.find(item => item.messageIds.includes(record.claudeSummary.messageId));
      // A completed summary can become stale while an earlier receipt check
      // failed and ordinary follow-up work was allowed. Uncertain inputs stay.
      if (completed && completed.sequence < state.completedSequence) {
        delete record.claudeSummary; delete record.claudeCheckpoint;
      }
    }
    if (record.summary && !record.delivered && !record.sendAttempted && record.summaryTurnId !== branch.lastCompletedTurnId) {
      delete record.summary; delete record.checkpointTurn; delete record.claudeCheckpoint; delete record.claudeSummary;
    }
    if (!record.summary) {
      await this.checkpoint(branch, record);
      this.state(branch, record, 'summarizing', 'Preparing the branch conclusions and unfinished work.');
      const summary = await this.prepareSummary(branch, record); record.summary = summary.text; record.summaryTurnId = summary.turnId;
    }
    this.state(branch, record, 'waiting', 'Waiting for the parent tab and any parent requests. You can switch tabs.');
    await this.until(branch, async () => {
      if (!w.agents.has(branch.parentId)) {
        try { await w.open(branch.parentId, { observeOnly: true }); }
        catch (error) {
          if (error.status !== 409) throw error;
          if (!branch.handoff.detail.includes('Close another')) this.state(branch, record, 'waiting', 'All worker tabs are open. Close another tab to open the parent; this branch and its summary are kept.');
          return false;
        }
      }
      const parent = w.agent(branch.parentId);
      if ((parent.provider || 'codex') !== (branch.provider || 'codex')) throw fail('Branch and parent native providers differ. The branch is kept.');
      await this.read(parent);
      return parent.canSend && !attention(parent) && !w.returnJobs.has(parent.id) && !w.summaryJobs.has(parent.id) && !this.incoming(parent.id);
    }, 'The parent has a pending request, handoff, or no free tab slot.');
    const parent = w.agent(branch.parentId);
    if (await realpath(branch.cwd) !== await realpath(parent.cwd)) throw fail('Parent and branch use different project directories. Their task transfer needs review.');
    await this.settled(branch);
    this.state(branch, record, 'transferring', 'Linking every branch task to the parent while retaining the branch history.');
    this.checkQuestions(branch, record);
    const linked = await w.beads.handoff(branch.cwd, branch.id, parent.id); record.taskCount = linked.taskIds.length;
    await Promise.all([w.refreshTasks(branch.id), w.refreshTasks(parent.id)]);
    this.state(branch, record, 'sending', 'Delivering the summary and task-history reference to the parent.');
    if (!record.delivered) {
      if (record.sendAttempted && await this.received(parent.id, record)) record.delivered = true;
      if (!record.delivered && record.sendAttempted) throw fail('Parent delivery is uncertain. The branch is kept; no duplicate summary was sent. Check the parent native history before retrying.');
      if (!record.delivered) {
        // Preflight happens before recording the potentially accepted write.
        await w.activate(parent.id);
        await this.read(parent);
        if (attention(parent)) throw fail('The parent needs an answer before summary delivery. The summary and tasks are kept.');
        const text = `Branch summary from "${branch.name}" (${branch.id}):\n\n${record.summary}\n\nAll ${record.taskCount} linked branch tasks are linked to this parent without changing their states. Full branch history remains in native conversation ${branch.id}. Query the original complete task records using Beads label ccng-session:${branch.id}; those branch links are retained. Continue monitoring any external job IDs recorded above.\n\nHandoff reference: ${record.clientId}`;
        const context = await w.instructionContext(parent);
        await this.read(parent);
        if (attention(parent) || w.agents.get(parent.id) !== parent || !parent.canSend || w.returnJobs.has(parent.id) || w.summaryJobs.has(parent.id) || this.incoming(parent.id)) throw fail('The parent changed before delivery. Its existing request and the branch are kept.');
        if (parent.thread.status?.type === 'active' && !parent.turnId) await w.history(parent.id);
        if (parent.thread.status?.type === 'active' && !parent.turnId) throw fail('The active parent turn is not identified. The branch is kept.');
        if (attention(parent) || w.agents.get(parent.id) !== parent || w.returnJobs.has(parent.id) || w.summaryJobs.has(parent.id) || this.incoming(parent.id)) throw fail('The parent changed while identifying its active turn. The branch is kept.');
        // Hold parent summary/return controls across native receipt and archive,
        // so an outgoing parent handoff cannot omit this incoming child result.
        this.deliveringParents.set(parent.id, branch.id);
        record.messageText = text; record.sendAttempted = true;
        try {
          if (parent.provider === 'claude') {
            record.claudeDeliveryId ||= randomUUID();
            // Default/next input can become a mid-turn attachment rather than
            // a persisted user message. Native later priority gives the summary
            // its own turn after current parent work, preserving exact receipt.
            await w.claude.send(parent, text, { clientMessageId: record.claudeDeliveryId, internal: true, priority: 'later', instructions: Object.values(context).map(part => part.value).join('\n\n'),
              stillOpen: () => w.agents.get(parent.id) === parent && !attention(parent) && this.deliveringParents.get(parent.id) === branch.id });
          } else {
            const params = { threadId: parent.id, input: [{ type: 'text', text, text_elements: [] }], clientUserMessageId: record.clientId };
            if (parent.thread.status?.type === 'active') {
              await w.rpc.call('turn/steer', { ...params, expectedTurnId: parent.turnId });
            } else {
              const { turn } = await w.rpc.call('turn/start', { ...params, additionalContext: context });
              if (parent.finishedTurn?.id !== turn.id) { parent.turnId = turn.id; parent.thread.status = { type: 'active', activeFlags: [] }; }
            }
          }
        } catch (error) {
          if (parent.provider === 'claude' && error.code === 'native_input_not_sent') {
            record.sendAttempted = false; delete record.claudeDeliveryId; delete record.messageText;
            throw error;
          }
          if (!await this.received(parent.id, record)) throw fail(`Parent delivery is uncertain; no automatic resend. ${error.message}`);
        }
        // An active Claude parent may queue input behind its current work. Use
        // the existing bounded handback window instead of failing after ten
        // seconds; only its exact persisted receipt can permit branch closure.
        const receiptTimeout = parent.provider === 'claude' ? this.timeout : Math.min(this.timeout, 10_000);
        if (parent.provider === 'claude') this.state(branch, record, 'sending', 'Waiting for Claude to receive the summary. Earlier parent work may still be running; this branch stays open until receipt is verified.');
        await this.until(branch, () => this.received(parent.id, record), 'Exact parent receipt is still unconfirmed.', receiptTimeout);
        record.delivered = true;
      }
    }
    branch.returnSummary = { ...(branch.returnSummary || {}), text: record.summary, delivered: true };
    this.state(branch, record, 'closing', 'Parent receipt confirmed. Rechecking local work before closing the branch.');
    await this.settled(branch);
    // Reverify all links immediately before archive, including work added since
    // the first transfer. Failed/partial transfers retain both views and data.
    await w.beads.handoff(branch.cwd, branch.id, parent.id);
    this.checkQuestions(branch, record);
    if (branch.provider === 'claude') {
      await w.claude.closeForHandoff(branch);
    } else {
      record.archiveUncertain = true;
      const archived = await w.rpc.call('thread/archive', { threadId: branch.id });
      if (!archived || typeof archived !== 'object' || Array.isArray(archived)) throw fail('Codex did not confirm branch archiving. Its delivered summary and retained branch view remain available.');
      record.archiveUncertain = false;
    }
    if (branch.provider === 'claude') {
      // The adapter reuses retained records on reopen. These process-local gates
      // must not make preserved native history permanently read-only.
      delete branch.handoff; delete branch.returnSummary;
    }
    w.agents.delete(branch.id); w.watched.delete(branch.id); w.coordinator?.closed(branch.id);
    this.completions.push({ branchId: branch.id, parentId: parent.id }); this.completions = this.completions.slice(-64);
    this.records.delete(branch.id); w.changed();
  }
}
