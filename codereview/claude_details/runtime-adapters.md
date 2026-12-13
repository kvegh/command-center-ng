# CCNG 2.x review: runtime adapters (Claude, Mistral/ACP, Codex RPC, branch handoff)

Revision: origin/main 26bc5fc (the review checkout). Read-only review.
SDK type references (sdk.d.ts) are from an identical installed @anthropic-ai/claude-agent-sdk 0.3.212 copy in another local checkout of the same commit (the review checkout has no node_modules).

## Summary

- Scope: 1,953 lines in 12 files (claude.mjs 757, branch-handoff.mjs 353, mistral.mjs 255, acp.mjs 112, chat-handover.mjs 110, codex-setup.mjs 80, claude-notifications.mjs 72, rpc.mjs 69, branch-topic.mjs 56, branch-continuation.mjs 40, worker-models.mjs 25, branch-summary.mjs 24). I also looked briefly at the Codex dispatch in workspace.mjs and main.mjs.
- Overall: the code is dense but not bloated. There is no large dead module. Nearly every export has a production caller. Most guards exist because of documented "never fabricate completion" requirements.
- Estimated removable: about 70–95 lines (4–5 %) without losing features. About half of that comes from the optional shared adapter scaffolding and the shared JSON-RPC core.
- The most valuable items are correctness and efficiency issues, not size: (1) the Mistral transport never restarts after a crash, (2) Claude Interrupt does not set the stop intent that the Coordinator checks, (3) handoff wait loops run native reads on every workspace change, and the Claude receipt check re-parses the whole transcript for each page.
- One architectural point needs a user decision (criticality 7). Codex is driven inline in workspace.mjs and branch-handoff.mjs, while Claude and Mistral are adapter classes. As a result, branch-handoff.mjs holds two interleaved provider implementations (12 provider branches).

---

## 1. Mistral transport is never restarted after a crash or a failed initialize (confirmed by code reading)

- **Location:** server/mistral.mjs:43-57, 245-253; server/acp.mjs:14
- **Evidence:**
  - `connect()` caches the promise forever: `if (!this.connection) this.connection = this.startConnection(); return this.connection;` (mistral.mjs:45).
  - `disconnected()` (245-253) marks agents offline but never clears `this.connection` or `this.rpc`.
  - `AcpRpc.start()` refuses reuse: `if (this.child || this.closed) throw failure('This Mistral transport cannot be started again.')`.
  - `startConnection()` calls `rpc.close()` only on a protocol-version mismatch (54). If `initialize` times out or is rejected, the rejected promise stays cached, and the spawned child keeps running until shutdown.
  - `/api/connect` (main.mjs:293-296) only calls `refreshObserved` for Mistral agents, and `MistralSessions.refresh` is a no-op (mistral.mjs:102-107). Nothing ever reconnects.
- **Problem:** After one `vibe-acp` exit, ACP protocol error or initialize failure, every later `list`, `create` or `open` call fails with the stale close reason until the CCNG backend restarts. That includes creating a brand-new Mistral chat. The docs say that saved chats cannot resume after a backend restart (usage.md:100). They do not say that new Mistral chats are impossible after a transport loss. In the failed-initialize case, a live child process stays orphaned until shutdown.
- **Lean alternative:** In `disconnected()` set `this.connection = null; this.rpc = null;`. In `startConnection()`, use `try { … } catch (e) { await rpc.close(); this.connection = null; throw e; }`. Already-managed agents stay `observingOnly` as today. Only new connections get a fresh process.
- **Features to preserve:** No replay or resume of existing sessions, and existing cards become unavailable (tests/mistral.test.mjs:114).
- **Estimated effect:** about +3 lines. Risk low.
- **Necessity of current behaviour:** 1/10 (no requirement to stay dead).

## 2. Claude Interrupt does not set `requestStopIntent`; stop intent is set in two different layers (likely bug)

- **Location:** server/claude.mjs:607; server/mistral.mjs:219; server/workspace.mjs:1596-1601; server/coordinator.mjs:690, 941, 1027
- **Evidence:**
  - `workspace.interrupt` returns early for local providers *before* `Object.defineProperty(agent, 'requestStopIntent', …)` (workspace.mjs:1598-1599).
  - Mistral sets the flag itself (mistral.mjs:219). `ClaudeSessions.interrupt` (claude.mjs:607) never sets it.
  - The Coordinator explicitly gates Claude auto-review on it (`agent.provider === 'claude' && … && !agent.requestStopIntent`, coordinator.mjs:690). It also gates summary delivery on it (941).
  - tests/claude-coordinator-concerns.test.mjs:80 sets `f.agent.requestStopIntent = true` manually, so the gate is expected to apply to Claude.
- **Problem:** After the user interrupts a Claude worker, Coordinator concern review and queued summary delivery are not held back the way they are for Codex and Mistral. The same intent is written in two places, and the third place is missing.
- **Lean alternative:** Set the stop intent once in `workspace.interrupt` before dispatching to any runtime, and delete the copy in mistral.mjs:219.
- **Features to preserve:** Clearing on the next manual send (workspace.mjs:1487).
- **Estimated effect:** about −1 line net. Risk low. I have not verified this with a running test, so confirm intent with the owner.
- **Necessity of current split:** 1/10.

## 3. Handoff wait loops do native reads on every workspace change event

- **Location:** server/branch-handoff.mjs:57-68 (`until`), plus callers 79, 106, 133, 155, 255, 325; server/workspace.mjs:143, 159
- **Evidence:**
  - `until()` re-runs `check()` on `setTimeout(poll=2000)` **or** on `w.once('change', wake)`.
  - Every runtime change event (each Claude `stream_event` delta, claude.mjs:495) becomes a workspace `change` event (workspace.mjs:143, 159), and the agent id is dropped.
  - `check()` bodies perform native I/O: Codex `thread/read` (71), `thread/turns/list` (114), `inspectHandoff()`, and `handoffReceipt()`.
  - With no managed Claude job, `inspectHandoff` calls `this.active(true)` (claude.mjs:703), which bypasses the 5 s cache and spawns `claude agents --json` (claude.mjs:75).
- **Problem:** While any agent streams, a waiting handoff can issue one RPC or one process spawn per token batch, for up to 30 minutes (`timeout = 30 * 60_000`). That is wasteful polling triggered by unrelated agents. I have not measured the practical load.
- **Lean alternative:** Wake on the existing 2 s timer only. Or keep the event wake but filter by id: emit `change` with the id and wake only for the branch or parent. Either way, `check()` runs at most once per poll interval.
- **Features to preserve:** Timeout messages, branch-identity checks and the "parent tab slot" waiting state.
- **Estimated effect:** about −3 lines. Risk low (adds up to 2 s latency per step).
- **Necessity of current code:** 3/10.

## 4. `handoffReceipt` re-parses the whole transcript once per 500-row page

- **Location:** server/claude.mjs:716-730; called from branch-handoff.mjs:165, 221, 325 inside `until()` loops
- **Evidence:**
  - The loop is `for (let offset = 0; offset < 30_000; offset += 500) { await this.sdk.getSessionMessages(…, { offset, limit: 500 }) … }`.
  - In SDK 0.3.212, `getSessionMessages` → `V1()` reads and parses the full JSONL file and only then applies offset/limit (`let o=await MSe(r.filePath,r.fileSize); … return G1(await LSe(o),t)`).
  - The receipt being searched for is the *newest* user message, but the scan starts from the oldest page.
- **Problem:** A long session can cost up to 60 full parses per check, and the check repeats on every wake (see #3).
- **Lean alternative:** `const messages = await this.sdk.getSessionMessages(id, { dir }); return messages.findLast(match) !== undefined;`. Keep the 30k fail-closed bound as a `messages.length` check if wanted.
- **Features to preserve:** Exact uuid + exact text + parent-chain match, and fail-closed behaviour on an unsupported format.
- **Estimated effect:** about −5 lines. Risk low.
- **Necessity of current paging:** 2/10.

## 5. Redundant same-session checks and duplicate lifecycle flags in `ClaudeSessions.consume`

- **Location:** server/claude.mjs:326, 411-487, 692
- **Evidence:**
  - Line 411 throws when `message.session_id && message.session_id !== agent.nativeSessionId`. After that line, every `session_id` is either the own session or absent.
  - The SDK types declare `session_id: string` as required on `session_state_changed`, `background_tasks_changed` and `result` (sdk.d.ts:2872, 4274; result success type at 4217).
  - The equality check is still repeated at 413, 419, 427, 462, 473, 474 and 487.
  - Two flags track the same fact: `job.nativeStateSeen = true` (475) and `job.handoffStateSeen ||= message.session_id === agent.nativeSessionId` (473).
  - Comment at 488: "Preserve the authoritative result separately from legacy UI finish". Two completion paths (`finishTurn` 516-526, `completeHandoffPair` 527-546) run side by side, each with its own bookkeeping.
- **Problem:** Readers must reason about a case the code has already excluded. The near-identical flags invite drift: `handoffBlocker` uses one flag and `finishTurn` gating uses the other.
- **Lean alternative:** Keep the line-411 guard and drop the later equality checks. Merge to one `stateSeen` flag. Optionally fold `completeHandoffPair` into one "turn settled" handler that also sets `finishedTurn`.
- **Features to preserve:** Result+idle pairing per acknowledged input id (needed because user input can merge into the handoff turn), and the fallback finish when the PATH `claude` CLI emits no state events (CLI version is not pinned).
- **Estimated effect:** about −6 to −10 lines and simpler reasoning. Risk low-medium (claude-branch-handoff tests cover it).
- **Necessity of duplicates:** 2/10.

## 6. Codex goal validation checks seven fields; callers use only `status`

- **Location:** server/branch-continuation.mjs:12-21; callers branch-handoff.mjs:121, 125, 216
- **Evidence:** `nativeGoal()` rejects the goal unless `objective`, `status`, `tokenBudget`, `tokensUsed`, `timeUsedSeconds`, `createdAt` and `updatedAt` all have exact types, and then copies all of them. Every caller reads only `goal?.status === 'active'`. The return value of `pauseCodexGoal` is ignored (125).
- **Problem:** Speculative strictness. If Codex changes an irrelevant field (for example `createdAt` to an ISO string, or a nullable `objective`), Hand back & close fails with 502 even though the safety decision only needs `threadId` and `status`.
- **Lean alternative:** Validate `object(value) && value.threadId === threadId && statuses.has(value.status)` and return `{ status }`.
- **Features to preserve:** Thread-identity check, and refusing to close while the status is `active`.
- **Estimated effect:** about −8 lines. Risk low.
- **Necessity:** 3/10.

## 7. Architecture: Codex has no adapter, so branch-handoff interleaves two implementations (criticality 7, user decision)

- **Location:** server/branch-handoff.mjs:70, 76, 176, 204, 221, 237, 297, 314, 323-324, 336, 344 (12 `provider === 'claude'` branches); server/claude.mjs:527-546, 684-750 plus job fields at 326 (about 130 lines of Claude-only handoff mechanics); server/workspace.mjs (32 direct `rpc.call` sites for Codex)
- **Evidence:**
  - Claude and Mistral implement a duck-typed adapter (`initialize/list/open/create/refresh/send/answer/interrupt/modelSettings/updateModel/shutdown`), selected via `localRuntime()` (workspace.mjs:174).
  - Codex is driven inline in workspace.mjs and branch-handoff.mjs through `rpc.call('thread/read'|'turn/start'|'turn/steer'|…)`.
  - In branch-handoff, every phase forks by provider: `read`, `checkpoint`/`claudeCheckpoint`, `prepareSummary`, `settled`, `received`, close/archive.
  - The Coordinator also reaches into Claude adapter internals (`runtime.requests.get(JSON.stringify(...))`, `runs`, `job.query`, `abortController`, coordinator.mjs:686-695). workspace.mjs:262 iterates `runtime.records`.
- **Problem:** Not bloat in line count, but hard to read: the reader of the handoff flow has to track both providers' state machines at once. Adapter internals leak into the Coordinator.
- **Lean alternative (proposal only):** Give each provider a small handoff strategy with the same five methods (`checkpoint`, `summary`, `settled`, `received`, `close`). `BranchHandoffs.run` would then become a provider-neutral sequence. A full `CodexSessions` adapter is a much larger change and is **not** recommended without a concrete need.
- **Features to preserve:** All documented handoff guarantees (usage.md "Hand back & close"): exact receipt, no duplicate delivery, Beads re-link before archive, goal pause after idle.
- **Estimated effect:** about 0 to −30 lines. Readability gain is the main benefit. Risk high (core safety flow with extensive tests).
- **Necessity of current shape:** 5/10. **Criticality:** 7.

## 8. Unbounded Mistral maps and a sticky error

- **Location:** server/mistral.mjs:34, 151, 185
- **Evidence:**
  - `this.toolCalls.set(key, { …, ...structuredClone(update) })` runs on every `tool_call` and `tool_call_update` and is never deleted. Updates include tool `content` (diffs and outputs).
  - `unboundRequests.set(...)` is deleted only when a later `create` binds the request.
  - `this.error = 'Mistral has an unsupported or unbound native request…'` is set and never cleared except by `initialize()`.
- **Problem:** Memory grows for the life of the process with every Mistral tool call. A transient unbound request leaves a permanent error banner (`mistralError` in the snapshot, workspace.mjs:266).
- **Lean alternative:** Delete the `toolCalls` entry when `status` is `completed` or `failed`, or delete all entries for the agent in `finish()`. Clear `this.error` after a successful bind.
- **Features to preserve:** `toolCallContext` attached to permission cards.
- **Estimated effect:** about +2 lines. Risk low.
- **Necessity of unbounded retention:** 1/10.

## 9. Runtime feature detection against an exact-pinned SDK

- **Location:** server/claude.mjs:168, 186 (`canBranch: typeof this.sdk?.forkSession === 'function'`), 209, 347-348, 360, 610; server/claude-notifications.mjs:5
- **Evidence:** package.json pins `"@anthropic-ai/claude-agent-sdk": "0.3.212"` (exact), and so does the lock file. In 0.3.212, `forkSession`, `renameSession`, `importSessionToStore` and `getSessionMessages` are exported. `Query` has `supportedModels`, `setModel`, `applyFlagSettings`, `setPermissionMode` and `close` (sdk.d.ts:669, 2555, 826, 2288, 2368, 2261, 2541).
- **Problem:** These branches create UI states ("SDK does not support branching", `modelSettingsAvailable=false`, `getSessionMessages` fallback without origin metadata) that cannot occur with the shipped dependency. They mainly keep minimal test fakes working.
- **Lean alternative:** Keep one capability check in `initialize()`. Drop the per-call `typeof` checks and the `readClaudeMessages` fallback, and update test fakes to provide these functions. Keep detection for the *CLI* (`claude` on PATH is not pinned), for example the state-event fallback.
- **Features to preserve:** The clear 503 at startup if the SDK is incompatible.
- **Estimated effect:** about −10 lines. Risk low-medium (test fixtures need edits).
- **Necessity:** 3/10.

## 10. Double-stat TOCTOU re-verification of a file the backend never reads

- **Location:** server/chat-handover.mjs:72-96 (re-check at 85-90)
- **Evidence:**
  - The comment at 79-80 says: "No file contents are read: the completed source turn supplies the content."
  - After an `O_NOFOLLOW|O_NONBLOCK` open plus `fstat`, the code runs `lstat` on the directory and the file a second time and compares `dev/ino/uid/mode/nlink/size/mtimeMs`.
- **Problem:** The receiving agent reads the file much later with its own tools. Re-confirming that nothing changed during the microseconds between `fstat` and return cannot protect that later read. The first-pass checks (private 0700 dir owned by the user, regular 0600 file, nlink 1, size bounds, no symlink) carry the real value.
- **Lean alternative:** Keep the parent `lstat`, the `O_NOFOLLOW` open and the `fstat` checks. Drop the second `lstat` comparison block.
- **Features to preserve:** All user-visible error messages and the FIFO-safe open.
- **Estimated effect:** about −6 lines. Risk low.
- **Necessity of the re-check:** 2/10.

## 11. Duplicated adapter scaffolding (optional consolidation)

- **Location:**
  - Agent skeleton: claude.mjs:186, mistral.mjs:61, workspace.mjs:336. About 18 identical default fields (`tasks: [], workers: [], questions: [], turnId: null, lastCompletedTurnId: null, olderCursor: null, activity: null, summary: null, reportIntervalMinutes: 0, reportError: null, …`).
  - PATH executable lookup: claude.mjs:67-72 vs mistral.mjs:22-28. They are inconsistent: Claude splits on `':'` and accepts relative PATH entries, while Mistral uses `delimiter` and `isAbsolute`.
  - `initialize/ready/changed`: claude.mjs:165-174 vs mistral.mjs:36-42.
  - `fail`/`bounded`/`object` one-liners are redefined in about 20 server files.
- **Problem:** The three agent shapes can drift apart. The UI expects one shape, and a field added to one provider can be forgotten in the others. Claude's PATH lookup is laxer than Mistral's for no stated reason.
- **Lean alternative:** One small module exporting `newWorkerRecord(provider, id, cwd, overrides)` and `findOnPath(name)`. Do **not** add a base class. The one-liner error helpers can stay local (moving them gains little).
- **Features to preserve:** Provider-specific fields (`configOptions`, `externalSession`, `managementNotice`).
- **Estimated effect:** about −15 to −20 lines. Risk low.
- **Necessity of duplication:** 3/10.

## 12. Two JSON-RPC clients with the same core (optional)

- **Location:** server/rpc.mjs:9-69 (WebSocket, Codex); server/acp.mjs:8-112 (stdio, ACP)
- **Evidence:** Both have a `pending` map with per-call timers, `++sequence` ids, a `receive` dispatcher that splits responses, requests and notifications, `respond` and `refuse`, and `disconnected()` rejecting all pending calls.
- **Problem:** Moderate duplication (about 25 lines). The ACP side adds strict validation, a `maxPending` limit, request tracking and `written` promises, so the two are not identical.
- **Lean alternative:** A shared `JsonRpcPeer` core with a transport-specific `write`. This is worth doing only if a third JSON-RPC runtime appears. Otherwise, accept the deviation.
- **Estimated effect:** about −20 lines. Risk medium.
- **Necessity of duplication:** 5/10.

## 13. Small cleanups in branch-handoff.mjs

- **Location / evidence:**
  - Line 19: `ready(agent) { return this.workspace.readyFor ? this.workspace.readyFor(agent) : this.workspace.rpc.ready; }`. The only construction is `new BranchHandoffs(this, …)` in workspace.mjs:127, and `Workspace` always defines `readyFor` (workspace.mjs:178). The fallback is dead.
  - Lines 267, 288 and 291 repeat the same parent-readiness predicate (`!attention(parent) && !w.returnJobs.has(parent.id) && !w.summaryJobs.has(parent.id) && !this.incoming(parent.id)`) three times. One `parentFree(parent)` helper would replace them.
  - `pages()` (191-201) and `readModelCatalog` (worker-models.mjs:3-16) are two cursor loops with repeated-cursor detection. `readModelCatalog` could reuse a shared paginator.
- **Estimated effect:** about −8 lines. Risk low. **Necessity:** 2/10.

## 14. Claude request keys as JSON strings, scanned with `JSON.parse`

- **Location:** server/claude.mjs:500, 548, 564, 597, 603, 689; coordinator.mjs:688
- **Evidence:** `[...this.requests.keys()].some(key => JSON.parse(key)[0] === agent.id)` runs in the `consume` finally block and in `handoffBlocker` (called on every handoff poll).
- **Problem:** Parsing every key to filter by agent is awkward. A per-agent map (`Map<agentId, Map<requestId, pending>>`) or a counter makes "does this agent have native requests" an O(1) lookup and removes the string encoding from six sites plus the Coordinator. The check itself has a purpose: workspace.mjs:1841 can filter `agent.questions` independently of `requests`.
- **Estimated effect:** about −4 lines. Risk low. **Necessity of encoding:** 3/10.

## 15. ACP line framing recomputes the byte length of the remainder for every line

- **Location:** server/acp.mjs:39 (`this.bufferBytes = Buffer.byteLength(this.buffer)` inside the line loop, plus `this.buffer.slice(at + 1)` per line)
- **Problem:** A large chunk with many lines takes quadratic time. This is minor in practice.
- **Lean alternative:** `const lines = this.buffer.split('\n'); this.buffer = lines.pop();`, then process `lines` and compute `bufferBytes` once.
- **Estimated effect:** about −1 line. Risk low. **Necessity:** 4/10.

---

## Checked and fine

- **Exports:** all exports in scope have production callers. The exceptions are `findMistralExecutable` (test plus default parameter), `readActiveClaudeSessions` and `BRANCH_TOPIC_INITIALIZATION`, which are exported but used only inside their own module (harmless).
- **`readClaudeMessages` import-store trick** (claude-notifications.mjs): justified. The SDK `SessionMessage` type has no `origin` or subagent metadata (sdk.d.ts:4605-4618), so this is the only SDK-supported way to recover task-notification origin without parsing JSONL yourself.
- **The `Inputs` async queue** (claude.mjs:59-65): minimal and needed. `query()` takes an `AsyncIterable<SDKUserMessage>` and the SDK has no push queue.
- **`claude agents --json`, 5 s cache:** needed for external-process detection. The SDK has no active-session API.
- **`background_tasks_changed` handling** follows the SDK guidance exactly: replacement snapshot, reset per process.
- **Claude `refresh()` merge** (283-298): complex, but it serves documented live/history reconciliation and paging by uuid.
- **Abort listeners** are removed in `confirm()`, `until()` cleans up its listener and timer, and `closeForHandoff` clears its timer. I found no listener leaks.
- **Kept Claude processes and records after tab close** are documented ("Closing a tab does not stop its native conversation", README.md:371).
- **Codex rpc.mjs** is lean. Its socket handlers do not check socket identity, but reconnect only happens after a close, so I found no practical race.
- **codex-setup.mjs, branch-summary.mjs, worker-models.mjs and branch-topic.mjs** are proportionate. The `"Branch "` vs `"Branch ·"` name-prefix heuristic (branch-topic.mjs:46) is a little fragile but documented as surviving reload.
- **`nextHandoverChatName` using BigInt** is unusual but correct and tiny.
