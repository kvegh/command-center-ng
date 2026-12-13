# CCNG 2.x backend core review (workspace.mjs, main.mjs, stores, auth, config, beads, progress, messages, images)

Summary
- Scope: 34 files, **4071 lines** (workspace.mjs 1914, main.mjs 591, the rest 1566). workspace.mjs is 158 KB, so its lines average about 83 characters. Many lines hold 3 to 10 statements, and the longest are about 2,000 characters (snapshot() at line 266).
- Estimated removable lines **without losing features: about 150 to 190 (about 4 to 5 %)**. The code is not bloated by extra features. Its costs come from repeated defensive patterns, extreme line density, and two runtime hot paths that do more I/O than needed.
- Highest value: (1) remove repeated helper patterns in the request-recovery and handover code of workspace.mjs, (2) stop re-validating sessions on disk for every SSE broadcast, (3) share one atomic private-file writer, (4) share one guard for the repeated checks in send().
- Architectural items for the user to decide (Criticality ≥ 7): split workspace.mjs into modules; replace the full-state SSE broadcast with something leaner.
- Correctness: no serious bugs found. There are small defects (wrong charset on binary MIME types, redundant or dead code), and one inconsistency (`/api/connect` resumes threads without the epoch guards used everywhere else).

---

## 1. Request-recovery code in workspace.mjs repeats the same five patterns
**Location:** server/workspace.mjs:361-668 (loadFileDetails, loadLiveFileDetails, scheduleFileDetails, requestWaitEpisode, reconnectWaitingRequests, recoverRequests), also 670-730, 871-906, 1225-1249, 1700-1709.
**Evidence (verified by grep counts):**
- **"Wait until a change event or a timeout"** promise is hand-written 5 times: 576-584, 633-642, 1227-1248, 1700-1709 (`const finish = error => { clearTimeout(timer); this.off('change', check); ... }; this.on('change', check); check();`).
- **Snapshot of "turn state before an await"** `{ status: agent.thread.status, turnId: agent.turnId, finishedTurn: agent.finishedTurn }` appears 8 times (427, 520, 530, 588, 679, 798, 1417, 1580). The matching "did it change?" comparison is written inline each time (440, 517, 687, 803, 889, 1428, 1583).
- **"Native lineage mismatch → clear questions, mark pending unassociated"** is copied at 430-433, 510-514 and 885-887.
- **"Find item in a turns page by (turnId,itemId), addItem if fileChange"** is copied at 396-397, 449-451 and 570-572.
- **Message identity key** `JSON.stringify([turnId, id])` is built inline 8 times. **The "waitingOnApproval" predicate** is written 4 times (384, 413, 478, 716), plus local `waiting` lambdas at 413 and 507.
**Problem:** Each copy differs slightly, so a reader must diff them to confirm they mean the same thing. This file is where race-safety matters most, and duplicated race guards drift apart over time.
**Lean alternative:** Add about 6 small module-level helpers: `waitForChange(emitter, check, ms, onTimeout)`, `turnMark(agent)` / `sameTurn(agent, mark)`, `dropUnverifiedLineage(agent, parent)`, `fileItemFromPage(page, binding)`, `itemKey(turnId, id)`, `waitingOnApproval(thread)`. Do not change the logic.
**Features to preserve:** All epoch/revision/ownership checks, the one-attempt and overload-retry allowance, and "no answer is invented". Behaviour stays the same; only the expressions are shared.
**Estimated effect:** about 40 to 50 lines removed, plus much shorter lines. Risk: low to medium. The covering tests exist: tests/request-reconnection.test.mjs, file-approval-context, subagent-requests.
**Necessity of current form:** 3/10 (the logic is needed; the duplication is not).

## 2. Every SSE broadcast re-validates every client's session on disk
**Location:** server/main.mjs:171-212 (publish), 284-289 (heartbeat); server/session-store.mjs:110-121, 28-38; server/auth.mjs:39-63.
**Evidence:** `publish()` is debounced to 80 ms and runs on every `workspace.changed()`, including every `item/agentMessage/delta` (workspace.mjs:1906-1912). For each client it awaits `sessions.valid(client.request)`. One `valid()` call runs `generation()` twice (each does `checkDirectory` with 2×lstat + 2×realpath, then open/stat/read/close), reads the session file, and runs `loadAuthState` (lstat, open, 2×stat, read, close). That is roughly 20 filesystem operations per client per broadcast, up to about 12 times per second while a worker streams.
**Problem:** This is wasted I/O on the hottest path. The 15-second heartbeat (main.mjs:284-289) already re-validates every stream.
**Lean alternative:** Validate when the stream opens and at each heartbeat. Stop validating in `publish()`. To keep logout immediate, `/api/logout` (main.mjs:272) can end the streams whose cookie token matches the revoked token. Today it relies on `publish()` re-validating.
**Features to preserve:** Logout closes that browser's stream at once. `--clear-logins` from another process still ends running streams "within about 15 seconds" (docs/installation.md:393; the heartbeat covers this). Backpressure handling stays.
**Estimated effect:** about 10 lines simpler, and a large I/O reduction. Risk: low to medium (security-relevant; the tests in event-broadcast / auth must still pass).
**Necessity of current form:** 3/10. **Criticality:** 5 (auth path; owner should confirm).

## 3. The atomic private-file write and the "outside checkout / private file" checks exist three times
**Location:** server/auth.mjs:16-36, server/session-store.mjs:21-23, 39-66, server/workspace-store.mjs:11, 66-106 (also decision-store.mjs:8, owned by another reviewer).
**Evidence:** Three separate copies of: temp name with random suffix → `open(O_CREAT|O_EXCL|O_WRONLY, 0o600)` → `writeFile` → `sync` → `rename` or `link` → `unlink(temp)` in finally. Also three copies of `appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')` plus the "store outside the checkout" check. The "private small regular file owned by me" stat check is copied too (workspace-store.mjs:78, session-store.mjs:44, auth.mjs:48-49).
**Problem:** Security-critical file handling is copied with small differences: O_NOFOLLOW only in session-store, directory fsync in only two of the three. That makes review harder and lets the copies drift apart.
**Lean alternative:** Create one small `private-file.mjs` with `writePrivateFile(path, text, { replace })`, `readPrivateFile(path, maxBytes)` and `assertOutsideCheckout(path)`. Use it from all three. This applies the strictest behaviour (O_NOFOLLOW + directory fsync) everywhere.
**Features to preserve:** link-vs-rename semantics (create-only first password, race-safe session create), mode 600/700, uid checks, size limits, error codes (`authentication_unavailable`).
**Estimated effect:** about 30 lines removed. Risk: low to medium.
**Necessity of current form:** 3/10.

## 4. send() repeats the same pre-flight guards up to three times
**Location:** server/workspace.mjs:1444-1590.
**Evidence:** `!agent.canSend` is checked at 1492, 1502 and 1520. Pending-question / attention is checked at 1495-1496, 1504 and 1515. The taskPing "active without turnId" check appears at 1490, 1503 and 1523. "Handoff in progress" appears at 1491, 1519 and 1566. `assertConcernDelivery(); assertSummaryDelivery(); assertBranchDirection();` is called as a triple at 1485/1462, 1499 and 1539.
**Problem:** Re-checking after an `await` is correct (activate and instructionContext can race). Copying each condition string at every await point is not needed. Several re-checks also follow no await at all: 1514-1515 only follow an await when `freshBranch` is true.
**Lean alternative:** Write one local `assertSendable(stage)` closure that holds the full guard set (and the stage-specific taskPing rules). Call it once before the first await and once right after each await. Keep the "no await between final check and native write" invariant (1537-1539).
**Features to preserve:** All existing error messages and codes (frontend and tests match on codes such as `native_input_not_sent`, `branch_topic_waiting_for_user`, `concern_review_wait`), the stop-intent handling, and the single steer retry.
**Estimated effect:** about 15 to 20 lines removed. Risk: medium (tests/turn-delivery-race.test.mjs covers this).
**Necessity of current form:** 4/10.

## 5. workspace.mjs is a 158 KB god-object (architectural)
**Location:** server/workspace.mjs:119-1914 (single class, about 75 methods).
**Evidence:** One class holds these clusters: request contexts and subagent ownership (187-264), file-approval detail recovery and request reconnection (361-668), observation polling (670-730), history merge (792-870), question cards (929-1085), model/permission settings (1086-1126), handover (1139-1322), create/send (1323-1590), branching/return (1603-1755), and native request/notification routing (1757-1913).
**Problem:** Every change requires loading the whole file into context, for humans and for agents. Clusters such as question cards (about 160 lines) and handover (about 185 lines) only use a narrow part of `this`.
**Lean alternative:** Move cohesive clusters into modules that take the workspace as their first argument. Examples: `workspace-requests.mjs` (361-668), `workspace-question-cards.mjs` (929-1085), `workspace-handover.mjs` (1139-1322). The current `BranchHandoffs(this)` and `Coordinator(this)` already follow this pattern. Keep `Workspace` methods as thin delegates only where main.mjs or tests call them.
**Features to preserve:** All public methods called by main.mjs, coordinator.mjs, branch-handoff.mjs and 160 test files.
**Estimated effect:** about 0 lines removed (a move, not a cut). Large readability gain. Risk: medium (wide test surface).
**Necessity of current form:** 2/10. **Criticality:** 7. The user must decide; it touches many tests and other reviewers' files.

## 6. Every 5-second poll spawns 3 to 4 `bd` processes per open worker, serialized globally
**Location:** server/main.mjs:157-163; server/workspace.mjs:907-923, 929-978; server/beads.mjs:27-33, 74-83; server/question-cards.mjs:59-68.
**Evidence:** Each tick calls `refreshTasks(id)` for every open agent. That runs `bd list` and `bd blocked` (beads.mjs:76-78), then `refreshQuestionCards`, which runs at least one more `bd list` (question-cards.mjs:59). All `bd` calls share one global promise queue (beads.mjs:30-31) with a 10-second timeout. With 16 workers that is about 50 to 60 serialized child processes every 5 seconds. A single slow project delays every other project's view. `refreshObserved` adds one `thread/read` RPC per agent per tick.
**Problem:** The 5-second poll is a documented feature (docs/workspace-restore.md:48, docs/coordinator.md:48). The question-card read on every tick is not needed when the linked tasks did not change.
**Lean alternative:** In `refreshTasks`, call `refreshQuestionCards` only when the tracker content changed (the `content(before) !== content(agent.tracker)` comparison already exists at line 916-917), or when there are new candidates or a card answer is pending. Consider one queue per cwd instead of one global queue. Uncertainty: I did not confirm whether question-card tasks always carry the session label. If they do not, external card closure would need another trigger.
**Features to preserve:** 5-second freshness of tasks; card state reflecting external Beads changes; explicit refresh on turn completion (workspace.mjs:1900).
**Estimated effect:** about 2 to 5 lines; roughly one third fewer process spawns. Risk: medium.
**Necessity of current form:** 5/10.

## 7. createHandover / prepareHandover re-run identical checks many times
**Location:** server/workspace.mjs:1173-1322.
**Evidence:** `checkSource(); checkDuplicate();` runs at 1192, 1198, 1201, 1211 and 1214. `checkHandoverReservation(cwd, plan.nextName, id)` runs at 1208, 1212 and 1215. In prepareHandover, `checkPreparedSource()` is called 9 times. `verifyHandoverArtifact(path)` (lstat×3 + open + stat, chat-handover.mjs:72-90) runs 4 times: 1270, 1279, 1284, 1299. 1212 and 1215 are separated only by `await this.handoverPath()`. 1279 and 1284 are separated only by `create()` steps that do not touch the artifact.
**Problem:** Re-checking after each await is a valid TOCTOU defence, but the same three-call triple is written out each time instead of one `recheck()`. Four artifact verifications for a private 0600 file in a 0700 directory are more than the threat model needs. The first and the final (pre-import) check are enough.
**Lean alternative:** Use one `recheck = () => { checkSource(); checkDuplicate(); this.checkHandoverReservation(...) }`. Keep `verifyHandoverArtifact` after preparation and inside `beforeInput`; drop 1279 and 1299, or keep 1299 if owner policy requires it.
**Features to preserve:** "no duplicate receiving chat", name conflict handling, task linking safety, all user-visible error texts.
**Estimated effect:** about 8 to 10 lines. Risk: low.
**Necessity of current form:** 4/10.

## 8. About 17 local error-factory helpers and 138 inline `Object.assign(new Error(..), {status})` calls
**Location:** workspace.mjs (138 occurrences), main.mjs:28, beads.mjs:7, image-input.mjs:3, workspace-layout.mjs:9, history-navigation.mjs:7, session-store.mjs:11-12, plus 13 other server files (grep `const fail`).
**Evidence:** Each module defines its own `fail` / `failure` / `invalid` with different defaults (status 400 vs 409 vs 502). workspace.mjs has no helper at all and writes the full `Object.assign(new Error('…'), { status: 409 })` form 138 times.
**Problem:** This is noise. It accounts for much of workspace.mjs's line length and makes status codes harder to scan.
**Lean alternative:** Add one exported `httpError(status, message, extra)` (for example in a tiny `errors.mjs`) and use it everywhere, starting with workspace.mjs.
**Features to preserve:** Exact messages, statuses and `code` values. The main.mjs:400 allowlist relies on `code`.
**Estimated effect:** about 15 helper lines removed, and roughly 3,500 characters off workspace.mjs. Risk: low (mechanical).
**Necessity of current form:** 2/10.

## 9. report-messages.mjs: four parallel regexes and four parallel flag branches
**Location:** server/report-messages.mjs:1-38; also workspace.mjs:1528 (nested ternary building the same prefixes) and message-visibility.mjs:3, 22-23 (the same four flag names).
**Evidence:** `isReportClientId`, `isReportSettingClientId`, `isCoordinatorEventClientId` and `isTaskPingClientId` differ only by prefix. Lines 31-36 repeat the four flags again. These four exports have **no caller outside this file** (grep across server/src/tests).
**Lean alternative:** Use one table `const KINDS = [['ccng-report-', 'internalReport'], ['ccng-report-setting-', 'internalReportControl'], ['ccng-event-', 'internalCoordinatorEvent'], ['ccng-task-ping-', 'internalTaskPing']]` with one UUID regex. Export `clientIdPrefix(kind)` for workspace.mjs:1528 and `INTERNAL_FLAGS` for message-visibility.
**Features to preserve:** Same provenance detection: clientId, the byte-range marker, and inheritance from the previous record.
**Estimated effect:** about 15 lines. Risk: low (tests/report-messages.test.mjs).
**Necessity of current form:** 3/10.

## 10. Hidden internal state via `Object.defineProperty` and a Symbol, because snapshot() spreads whole records
**Location:** workspace.mjs:40-48 (Symbol `nativeTurnHead`), 190-191, 385, 426, 480, 550, 565, 892, 1599, 1777-1778 (11 defineProperty calls); snapshot at 266 (`{ ...agent, ... }`); requestView at 271 (`{ ...question }`).
**Evidence:** Internal request state (`fileSnapshotAttempted`, `requestReconnectEpisode`, `nativeRequestProof`, `requestStopIntent`, `requestContext`, `unassociated`, `receivedRequestEpoch`, `fileDetails*`) is made non-enumerable only so it stays out of the JSON sent to the browser.
**Problem:** This is implicit. Correctness of the browser payload depends on remembering `defineProperty` instead of plain assignment, and a reader cannot see why a field is written that way.
**Lean alternative:** Keep this state in `WeakMap`s owned by Workspace (for example `this.requestState = new WeakMap()` keyed by agent or question). Or, as a bigger step, make snapshot() an explicit projection. A WeakMap is the low-risk choice.
**Features to preserve:** The same browser payload; state lifetime tied to the record.
**Estimated effect:** about 0 to 5 lines, clearer intent. Risk: low to medium.
**Necessity of current form:** 4/10.

## 11. main.mjs router holds request-validation business logic
**Location:** server/main.mjs:351-374 (`requests`, `review` actions), 292-304 (`/api/connect`).
**Evidence:** The `review` action checks question method, `isHumanCommandApproval`, supported kind and subagent binding, then mutates `question.review` and calls the coordinator, all inside the router. The subagent `requests` binding check (352-357) repeats the binding check from `workspace.answer` (workspace.mjs:1799-1800). `/api/connect` resumes threads directly with `rpc.call('thread/resume')` and assigns `agent.thread = thread` (299) without the epoch, identity and ownership checks that `workspace.activate` (348-360) applies.
**Problem:** Domain rules are split across two files. The `/api/connect` path is the one place where a resume result is accepted without verifying `thread.id === agent.id` or the epoch. This is a real inconsistency, not a proven failure.
**Lean alternative:** Move `review` into `workspace.requestReview(id, data)` (or a coordinator method) and the binding check into a shared `workspace.currentRequest(parent, threadId, data)`. Make `/api/connect` call `workspace.activate(id, { force: true })` for Codex workers.
**Features to preserve:** Route shapes, status codes, messages; coordinator activation semantics (298).
**Estimated effect:** about 10 lines net. Risk: low to medium.
**Necessity of current form:** 4/10.

## 12. Duplicate validation of the same inputs across entry points
**Location:**
- Protocol: main.mjs:64 and 571, runtime-config.mjs:55, user-service.mjs:24. At main.mjs:64 `settings.protocol !== undefined` is always true because of the default at line 60.
- Port: main.mjs:570, runtime-config.mjs:64, user-service.mjs:25.
- Worker-ID regex: workspace-store.mjs:13 and runtime-config.mjs:35; similar in beads.mjs:11.
- cwd validation: workspace.mjs:1176-1180 (handover) vs 1326-1347 (create), with different messages and errno mapping.
- Control-char regex `/[\x00-\x1f\x7f]/`: about 8 copies.
**Lean alternative:** Export `validPort`, `validProtocol` and `WORKER_ID` from runtime-config.mjs. Add one `validateCwd(cwd, { create })` in workspace.mjs used by both create and createHandover. Remove main.mjs:571, since createApp validates.
**Features to preserve:** The CLI, config and service install each reject bad values before acting; the messages stay.
**Estimated effect:** about 12 to 15 lines. Risk: low.
**Necessity of current form:** 3/10.

## 13. Dead or duplicate outputs and unused exports
- **snapshot() duplicates Mistral state:** workspace.mjs:266 sends both `mistral: { available, error }` and `mistralAvailable`, `mistralError`. src/main.tsx:69/71/209 uses only `mistral?.available` and `mistral?.error`. The flat fields are read only by tests/mistral-workspace.test.mjs. Remove 2 fields and update 1 test.
- **list() for Claude sets `parentId` and `forkedFromId` to the same value** (workspace.mjs:303). The UI shows "Claude ·" for Claude rows regardless (src/main.tsx:213). Harmless; keep or drop one.
- **`loadPassword`** (auth.mjs:65-67) is used only by tests. Production uses `loadAuthState`. Remove it, or keep it as a test helper in tests/.
- **Exports with no external caller:** `isReportClientId` and three siblings (report-messages.mjs:1-4), `isDisplayedMessage` (message-visibility.mjs:6; tests only), `REPORT_STATUSES` (tests only), `emptyWorkspace` (tests only), `statusOf` (tests only). Most are fine to keep for tests. The report-messages ones disappear with finding 9.
- **Redundant code in workspace.mjs:** 1815 `const { requestId: ignoredRequestId, ...choice } = answer;` (requestId was already stripped at 1801); 807 `restoreTurn && page.data[0]?.id` (`restoreTurn` already requires `latestTurn?.id`) and 809 `latest = page.data[0]` (same as `latestTurn`); 607/610 `parent` and `agent` are the same `this.agent(id)` lookup; 1628 `const name = title;`.
- **Duck-typing guards for test doubles:** workspace.mjs:1163, 1170 `typeof this.beads.handoff/sameTracker === 'function'`, and `!this.beads` checks at 908, 926, 1129, 1135. Production always constructs `BeadsTasks` (constructor default, 120). Null beads appears only in tests (tests/agent-paths, auth, branch-topic, …). This is acceptable test seam cost; optionally collapse into one `requireBeads()`.
**Estimated effect:** about 10 lines. Risk: low. **Necessity:** 1-2/10.

## 14. Small correctness or efficiency defects
- **Wrong charset on binary static assets:** main.mjs:396 appends `; charset=utf-8` to every MIME type, including `image/png` and `image/x-icon`. Browsers ignore it. Append it only for text types. Risk: low.
- **TLS certificate parsed three times:** `loadTlsSettings` parses the X509 certificate (tls-settings.mjs:37), `certificateInfo` parses it again (main.mjs:80), and main.mjs:79 creates a third `X509Certificate`. Return the parsed certificate and info from `loadTlsSettings`. About 2 lines.
- **messageImage decodes base64 twice:** workspace.mjs:295-296 runs `readInlineImage` (which decodes and re-encodes to validate) and then `Buffer.from(..., 'base64')` again. `readInlineImage` could return the bytes. About 1 line.
- **Delta lookup ignores turnId:** workspace.mjs:1907 finds the message by `id` only, while every other place keys by `(turnId, id)`. Item IDs are probably unique per thread, so this is an unverified concern, not an observed bug.
- **requestContexts() is a "getter" with a side effect:** workspace.mjs:199 assigns `context.questions` on every call, and snapshot() calls it twice per agent per broadcast (248-249). Correct today, but surprising. Rename it or move the assignment to the places where pending questions change.
- **O(n²) loops:** workspace.mjs:834 (`live.find` inside the per-item loop of history()) and 720-721 (`requestContexts` recomputed per child). Bounded by 20 turns / 128 contexts, so low impact.

## 15. Full-state SSE snapshot on every change (architectural, user decision)
**Location:** main.mjs:171-212, 117; workspace.mjs:265-267.
**Evidence:** Every coalesced change (≤ 80 ms) serializes `runtimeSnapshot()` with all agents and all loaded messages. The code comment at 182 says one snapshot can exceed 4 MiB, and backpressure code (184-205) exists because of that.
**Problem:** During streaming, the server serializes and sends multi-MB payloads up to about 12 times per second per client.
**Lean alternative:** Two options: (a) raise the coalescing interval while any agent streams (one-line change), or (b) send per-agent revisions so unchanged agents are omitted. (b) is a protocol change for src/.
**Features to preserve:** Full-state model on reconnect; serverInstanceId-driven refresh.
**Estimated effect:** (a) 1 line; (b) a new mechanism, which contradicts lean code unless profiling shows a real problem. Not observed as a failure; listed for awareness.
**Necessity of current form:** 6/10 (simple and robust). **Criticality:** 7 for (b).

---

## Checked and fine (no change recommended)
- **workspace-layout.mjs:** fd-anchored `/proc/self/fd` traversal with O_NOFOLLOW is justified symlink-race protection for managed directories. Both CLI entry points (`workspace-layout.mjs --initialize` and `command-center-ng --initialize-workspace`) are documented and used by install.sh and ansible (ansible/deploy_command_center.yml:274), so keep both.
- **listen-address.mjs:** long, but every check maps to a documented automatic-selection rule (docs and `runtimeHelp`); injectable `runIp` and `interfaces` serve tests.
- **tls-settings.mjs, runtime-config.mjs, user-service.mjs:** clear, bounded, with good error messages. user-service quoting for systemd `%`/`$` is correct and needed.
- **session-store.mjs logic** (generation file, hashed filenames, link-based create): sound. Only the file-I/O duplication (finding 3) and the call frequency (finding 2) are issues.
- **workspace-store.mjs `workspaceRecord` validation:** strict, but it is the trust boundary for a user-editable file. Acceptable.
- **WorkspacePersistence:** queue, retry and restore-after-connect logic is coherent.
- **beads.mjs:** CLI wrapper with validation; handoff verification is proportionate for cross-label writes. beads-check.mjs (4 lines) is used by installer/prerequisites.sh, so keep it.
- **progress-updater.mjs:** cohesive state machine used by coordinator.mjs; no dead paths found.
- **progress-recap.mjs + .d.mts, message-visibility.mjs + .d.mts:** shared with src/ (TypeScript declarations are needed).
- **task-report-format.mjs, task-summary.mjs, message-time.mjs, history-navigation.mjs, image-input.mjs, image-limits.json, limits.json, version.mjs:** small, single-purpose, used. The 50-page history bound is documented in its comment.
- **auth.mjs** scrypt + timingSafeEqual + rate limit: appropriate. `scryptSync` blocks the loop briefly per login attempt, which is acceptable with the 10/5-minute limit.
- **main.mjs** `requestOriginAllowed`, host allowlist, CSP and security headers: justified, no simplification proposed.
