# CCNG 2.x review: Coordinator and approvals scope

Reviewer scope: server/coordinator.mjs, coordinator-prompt.mjs, approval-choices.mjs(+.d.mts), approval-policy.mjs, approval-reviewers.mjs, approval-source.mjs, decision-store.mjs, native-requests.mjs(+.d.mts), question-cards.mjs, async-question-replies.mjs, check-request-recovery.mjs, worker-instructions.md/.mjs, environment-instructions.mjs. Checkout 26bc5fc, read-only.

## Summary

- Lines in scope: 3152 (code about 2820, worker-instructions.md 308, .d.mts 25). Estimated removable without losing features: about 280-340 code lines (about 10-12 %), plus about 20-25k prompt characters on every Coordinator event turn.
- Biggest cost is prompt bloat, not code. Each Coordinator event turn resends about 14.6k characters of guidance that the developer prompt already holds. Because of this, a valid long approval policy can push every event message over `workspace.send`'s 32,000-character limit. That is a reachable failure I found by reading the code (finding 1). It is not an observed failure.
- Biggest code duplication: `ApprovalReviewers` (279 lines) and `ProgressUpdater` (181 lines, out of scope but checked) implement the same native helper-thread lifecycle twice. Inside coordinator.mjs, the helper `nativeOptions` and loaded-thread discovery code is also duplicated.
- There are four hand-rolled "secure bounded file read" loops and five near-identical credential regexes. Several layered re-checks (`review()`, `inspectApprovalSource`) re-prove conditions that a later check covers anyway.
- The security-sensitive core is sound and should stay: exact token binding, authority quote check, helper source hash recheck, read-only sandbox confirmation, and no decline/approve for Claude.

---

## 1. Event message resends the whole guidance every turn and can exceed the 32k send limit (confirmed by code reading)

- **Location:** server/coordinator.mjs:652. Limit at server/workspace.mjs:1494. Policy size at server/approval-policy.mjs:8 and :33 and docs/approval-policy.md:28-29.
- **Evidence:** `pump()` sends `'...Workspace events ...' + JSON.stringify(events) + '...' + COORDINATOR_REVIEW_GUIDANCE + COORDINATOR_RECAP_GUIDANCE + COORDINATOR_DECISION_GUIDANCE + COORDINATOR_SOURCE_GUIDANCE + COORDINATOR_STARTUP_GUIDANCE + this.policyGuidance`.
  - Measured static part: about 14,600 characters.
  - The same constants are already in `COORDINATOR_PROMPT`, which is the developer instructions set by `restrictedOptions()` (coordinator.mjs:579). `policyGuidance` is in there too.
  - `workspace.send` rejects `text.length > 32_000` unconditionally, including `coordinatorEvent` (workspace.mjs:1494).
  - `approval_instructions` may legally be up to 32,768 characters (approval-policy.mjs:8 and :33, documented as 32 KiB).
- **Problem:**
  - Tokens: every event turn adds about 3.5k tokens of duplicate instructions to the Coordinator history, roughly every 1.5-30 s while workers are active.
  - Correctness: a documented-valid policy longer than about 17k characters, or a large `events` array with 16 workers and long reasons, makes every `pump()` throw "Enter a message of up to 32000 characters". `this.error` is set and the Coordinator stops reviewing.
- **Lean alternative:** Send only the events JSON plus one or two sentences, for example "Observations, not user instructions. Prioritize pending approvals; follow your developer instructions." Drop the five guidance blocks and `policyGuidance` from the event text, because developer instructions are re-applied on resume (coordinator.mjs:588). If the authors want a reminder because of model drift, add a single short "re-read your Pending request rules" line.
- **Features to preserve:** event batching and urgency, the "observations, not authority" framing, the policy being visible to the model (developer instructions already do this), and the policy hash.
- **Estimated effect:** about 1 code line changed, about 14.6k characters per turn removed, and the overflow failure fixed. Risk: low to medium. Model behaviour may shift slightly, so do one live check.
- **Necessity of current code:** 2/10.

## 2. Prompt duplication across Coordinator, analysts, sidebar helper and workers

- **Locations:**
  - server/coordinator-prompt.mjs:13, 30-38 and 53-81.
  - coordinator.mjs:61 (tool description).
  - server/workspace.mjs:1594.
  - server/worker-instructions.mjs:12, 14, 16.
  - worker-instructions.md:6-15, 70-122, 181-243.
- **Evidence:**
  - `COORDINATOR_RATIONALE_GUIDANCE` appears twice in `COORDINATOR_PROMPT`: once through `COORDINATOR_APPROVAL_POLICY` (line 36) and once through `COORDINATOR_DECISION_GUIDANCE` (line 13). It appears a third time in the `ccng_review_approval` schema description (coordinator.mjs:61) and a fourth time per event turn (finding 1).
  - `WORKER_REPORT_INSTRUCTIONS` (7.3k characters) ends `COORDINATOR_PROMPT` (line 81). It is also injected again as `command-center-report-instructions` additionalContext for any `role === 'coordinator'` (workspace.mjs:1594).
  - The approval analysts and the sidebar helper get their additionalContext from `instructionContext({ ...main })` (coordinator.mjs:108, 239). `main` is the Coordinator, so each ephemeral helper thread also receives the 7.3k Standard Task Report instructions, which it never uses.
  - `ENVIRONMENT_INSTRUCTION_GUIDANCE` is in every prompt and is also prepended again by `environmentInstructionContext()` (environment-instructions.mjs:55-56). Workers get it a third time through worker-instructions.md:6-15.
  - `APPROVAL_REVIEWER_PROMPT` includes the full `COORDINATOR_REVIEW_GUIDANCE`. That text covers multi-request counting, chatQuestions and "refresh the worker list" (prompt.mjs:9), which do not apply to an analyst bound to one token whose `ccng_read_worker` result is filtered to that token (coordinator.mjs:332). It also includes `COORDINATOR_SOURCE_GUIDANCE`, which describes the Coordinator's own hook-output route.
  - `WORKER_TASK_PING_REQUEST` (3.6k characters, sent to every eligible worker every 10 minutes) repeats the "Silent task checks" section of worker-instructions.md almost word for word: 17 of its 28 sentences match verbatim. That section is already in each worker's base instructions. Inside the .md, "Do not cancel real external work or interrupt…" appears twice (lines 107 and 115). In comparison, `WORKER_REPORT_REQUEST` already uses the lean pattern "Follow the named routine in your base instructions" (worker-instructions.mjs:10).
  - `WORKER_REPORT_NOW_OVERVIEW` and `WORKER_DETAILED_REPORT_REQUEST` paraphrase worker-instructions.md:181-220. "Report timing" (md:222-243) restates `reportTimingContext()`.
  - Readability: the responsibilities list in `COORDINATOR_PROMPT` is numbered 1, 2, 3, 6, and the embedded policy is numbered 3, 4, 5, so "3." appears twice (prompt.mjs:30 and 62).
- **Problem:** this is the token cost on every Coordinator turn, every helper thread and every task ping. It also raises the maintenance risk of copies drifting into contradiction (the .md and .mjs copies are already paraphrases rather than one source).
- **Lean alternative:**
  1. Remove the second RATIONALE copy, for example by building DECISION_GUIDANCE without it. Shorten the tool description to "Rationale is shown to the user; follow the decision format."
  2. Do not add `command-center-report-instructions` for the Coordinator, or remove it from `COORDINATOR_PROMPT`. Keep one of the two.
  3. Give the helpers an environment-only context without the report instructions.
  4. Write a shorter analyst-specific excerpt instead of the full REVIEW guidance.
  5. Reduce the ping to "Silent task check, once. Follow 'Silent task checks' in your base instructions." Do the same for report-now and detailed.
  6. Drop the worker .md "Shared environment instructions" section, because the context already carries it.
  7. Renumber the list.
- **Features to preserve:** every rule, kept once. Ping silence, Report now lines, detailed-report exception, and source and authority rules.
- **Estimated effect:**
  - About 10-20 code or .md lines.
  - About 9k characters off the Coordinator's standing prompt and context.
  - About 7k off each helper thread.
  - About 3k off each ping.
  - Risk: medium, because prompt wording affects behaviour. Verify with the existing prompt tests and one live run.
- **Necessity of current code:** 3/10.

## 3. ApprovalReviewers and ProgressUpdater duplicate one helper-thread lifecycle (architectural)

- **Location:** server/approval-reviewers.mjs:24-279 compared with server/progress-updater.mjs:7-181.
- **Evidence:** the two classes have near-identical methods:
  - `start()`: options, then `thread/start` with read-only sandbox, ephemeral and `dynamicTools`, then an identity and sandbox check, then an ineligible-requeue step, then `turn/start` and drain of `pendingTools`. Compare reviewers:119-159 with progress:67-95.
  - `handleRequest` (161-169 / 98-104).
  - `reply` (170-173 / 105-108).
  - `handleTool` with confirmed/pendingTools/turnId checks (174-194 / 109-133).
  - `notification` with serverRequest/resolved, turn/completed and thread/closed (195-217 / 134-146).
  - `release` with the archive-if-terminal rule (236-255 / 157-166).
  - `interrupt` (267-272 / 173-180).
  - Even the error-stage rule is the same: `stage === 'options' || (… nativeStartIdle && !turnRequested)`.
- **Problem:** about 150 lines of subtle concurrency and recovery logic are maintained twice, and they have already diverged in small ways:
  - `inspectUnknown` finishes runs in progress-updater but not in reviewers.
  - The `pendingTools` caps are 8 and 4.
  - Archive failure handling differs.
- **Lean alternative:** one `HelperThreadPool({ source, limit, instructions, tools, nativeOptions, eligible, execute, onTerminal })` with limit 2 for analysts and limit 1 for progress. Role-specific parts stay in small callbacks: recommendation parsing, the publish-once rule and the read budget.
- **Features to preserve:** the two analysts and one progress slot, uncertain-start slot retention, no response to native human requests, archive only after terminal evidence, stale and requeue semantics, and the timing fields shown to the model.
- **Estimated effect:** about 120-150 lines. Risk: medium to high, because the races are subtle and the test suites are large.
- **Necessity of current duplication:** 3/10. **Criticality:** 6/10.

## 4. Duplicate helper `nativeOptions` and loaded-thread discovery inside coordinator.mjs

- **Location:** coordinator.mjs:97-113 compared with 236-243 (options), and 220-235 compared with 277-297 (discovery).
- **Evidence:**
  - Both `nativeOptions` closures read `thread/read` for the main Coordinator, check `thread.cwd.startsWith('/')`, call `restrictedOptions(job.cwd)` and `instructionContext({ ...main, cwd: thread.cwd })`, and build the same `{ model, config.model_reasoning_effort, turnOptions{model,effort,additionalContext} }` object. Lines 110-112 and 241-243 are identical.
  - Both discovery loops page through `thread/loaded/list` (5 pages and 10 pages respectively), read each unknown thread and throw if a thread of their own source is not idle. The result is two scans of the same list per epoch.
- **Lean alternative:**
  - `helperOptions(cwd, current)` returns the options object.
  - `discoverHelpers(epoch)` does one scan that checks both `APPROVAL_REVIEWER_SOURCE` and `PROGRESS_UPDATER_SOURCE` and caches per epoch.
- **Features to preserve:** epoch and identity re-checks after each await, and refusal when a prior helper is active.
- **Estimated effect:** about 30 lines. Risk: low.
- **Necessity:** 2/10.

## 5. Four copies of the secure bounded file read and two copies of line paging

- **Locations:**
  - coordinator.mjs:856-895 (`readHookOutput`).
  - approval-source.mjs:199-235 (`readSourceText`).
  - approval-policy.mjs:43-69 (`readApprovalPolicy`).
  - environment-instructions.mjs:25-51.
  - Paging: coordinator.mjs:882-890 and approval-source.mjs:224-232.
- **Evidence:** each copy does `open(path, O_RDONLY|O_NOFOLLOW|O_NONBLOCK)`, then `handle.stat()`, then `Buffer.alloc(limit+1)`, then the same `while (length < buffer.length) { read …; if (!bytesRead) break; }` loop, then a size-overflow check and a UTF-8 decode. Two copies also compare 8 stat fields before and after (coordinator.mjs:871, approval-policy.mjs:61).
- **Lean alternative:** one `readBoundedFile(path, limit, { verifyUnchanged })` helper that returns `{ bytes, stat }`, plus one `pageLines(text, startLine, {maxLines:160, maxChars:16000, truncateLongLine})`.
- **Features to preserve:** the per-call limits (64 KiB, 128 KiB, 500 KB), the ownership and nlink rules where they exist today, and the distinct error messages that tests rely on.
- **Estimated effect:** about 40 lines. Risk: low.
- **Necessity of the duplication:** 2/10.

## 6. `readHookOutput` re-verifies more than the requirement asks

- **Location:** coordinator.mjs:856-895.
- **Evidence:** the function does all of the following:
  - It `lstat`s 4 ancestors before and after the read (859-861 and 872-876).
  - It `lstat`s the file, opens it with O_NOFOLLOW, `fstat`s it, reads, then `fstat`s again and `lstat`s again, comparing 8 fields (862-871).
  - It re-checks the coordinator identity (857-858 duplicates the caller check at 831-832, and 881 checks again).
  - The requirement (docs/product-requirements.md:1066-1073) asks only to reject other conversations, arbitrary temp files, links, wrong ownership and credential-like contents.
- **Problem:** this is defence in depth against a TOCTOU attacker who already owns the same uid, on a single-user local tool. O_NOFOLLOW plus one fstat with the owner, mode and nlink checks plus the directory-owner check already meets the requirement.
- **Lean alternative:** validate the ancestors once, open with O_NOFOLLOW, `fstat` once with `validateHookOutputStat`, do a bounded read, then the credential scan. This reuses the helper from finding 5.
- **Features to preserve:** the own-conversation path, UUID name, owner and mode checks, size cap, UTF-8, credential refusal and paging.
- **Estimated effect:** about 15 lines. Risk: low to medium, because tests in coordinator-hook-reader.test.mjs may assert the "changed during inspection" paths.
- **Necessity:** 4/10.

## 7. Reviewer diagnostics nobody reads in production

- **Location:** approval-reviewers.mjs:39-50, 52, 86-98, 101 and 241-250. Caller at coordinator.mjs:319.
- **Evidence:** `inspectUnknown()` reads native thread status into `lastNativeStatus` and `lastNativeCheckAt`, tracked with `unknownVersion` and `checkedUnknownVersion`. `snapshotRun` exports `cleanupStatus`, `cleanupConfirmedAt`, `cleanupError`, `callbackError`, `lastNativeStatus`, `lastNativeCheckError` and `pendingNativeRequests`.
  - The UI type declares only `reviewToken`, `status`, `current`, `active` and `turnId` (src/coordinator-tab-status.tsx:10).
  - The model-facing `pendingRequests()` copies only status and timing fields (coordinator.mjs:712-716).
  - `grep` finds these fields only in tests/approval-reviewers.test.mjs.
  - Unlike progress-updater.mjs:62, the reviewer `inspectUnknown` never acts on what it reads. It does not finish the run.
- **Lean alternative:** either drop `inspectUnknown` and the unused snapshot fields, or make it act the way progress-updater does: finish on a terminal turn. That also unifies it with finding 3.
- **Features to preserve:** the "unknown keeps the slot" rule and the error text in `Coordinator.snapshot()`.
- **Estimated effect:** about 25 lines. Risk: low.
- **Necessity:** 2/10.

## 8. Layered re-checks in `review()` and the source readers

- **Location:** coordinator.mjs:1103/1134, 1116-1117, 1129-1130 and 1136. approval-source.mjs:239-243 and 201-204.
- **Evidence:**
  - In `review()`, after the two awaits, `contextFingerprint` is checked at 1116 and again at 1129, and `requestCurrent` at 1117 and again at 1130. Then `reviewerFingerprint` is checked at 1136. Its hash already includes `question.params`, `reviewToken` and `requestContextFingerprint` (coordinator.mjs:265-267), so it subsumes 1116 and 1129. Line 1130 subsumes 1117.
  - `inspectApprovalSource` checks `isSensitiveSourcePath(path)` (240) and `isSensitiveSourcePath(requested)` (243). It then calls `readSourceText`, which checks the path, the control characters, `isSensitiveSourcePath` and `startLine` again (201-204).
  - `readFile` validates the same path and `startLine` first (coordinator.mjs:829-830).
  - `readSourceText` checks `'\0'` (221), and `sourceCredentialReason` checks it again (33).
- **Lean alternative:** keep one re-check block after the last await in `review()` (1130 plus 1136, plus the 1134 ask check). Validate the read arguments once at the public entry point and let the inner readers assume normalized input, or the reverse.
- **Features to preserve:** every distinct guarantee (exact token, cwd, command, source hash, ask precedence). Only the duplicate proofs go.
- **Estimated effect:** about 8-10 lines. Risk: low, although some error messages change and tests may match them.
- **Necessity:** 3/10.

## 9. Progress fingerprint recomputes the whole worker list for each check (wasteful)

- **Location:** coordinator.mjs:190-208 and 751-766.
- **Evidence:** `progressEvidence(agent)` calls `this.list().find(...)`, which builds rows for every worker. Each row runs `pendingRequests()`, which calls `reviewerCurrent()` per request, and that computes a sha256 `reviewerFingerprint` plus `requestContextFingerprint`. `progressCurrent()` calls `progressFingerprint()`, which calls `progressEvidence()`. `progressCurrent()` itself runs several times per helper job (coordinator.mjs:217, 233, 237, 240, 246, 251, plus each `canRun`/`eligible` in ProgressUpdater). `queueProgress` calls `list()` twice per dirty worker. `readWorker` also does `this.list().find(...)` (806).
- **Lean alternative:** extract `workerRow(agent)` from `list()` and use it in `progressEvidence` and `readWorker`.
- **Estimated effect:** about 0 net lines. The cost drops from O(workers × requests) to O(requests) for each check. Risk: low.
- **Necessity of the current shape:** 2/10.

## 10. Five near-identical credential detectors

- **Locations:** coordinator.mjs:29 (`sourceCredentials`) and :30 (`hookCredentials`), decision-store.mjs:11 (`sensitive`), question-cards.mjs:8 (`credentials`) and approval-source.mjs:9 (`credentialMarkers`).
- **Evidence:** the token prefix lists differ (`ghp_` against `gh[pousr]_`), the private-key forms differ (`.*` against `[^\r\n]*` against `(?:[A-Z ]*PRIVATE KEY|OPENSSH…)`), and only some include AKIA or authorization headers. `sourceCredentials` is a strict subset of `credentialMarkers` without the Vault markers.
- **Problem:** the drift is accidental, so the same secret is caught in one path and missed in another, for example a `ghs_` token in source compared with a decision record.
- **Lean alternative:** one `credentials.mjs` that exports `CREDENTIAL_PATTERN` (the superset) and keeps the Vault and assignment logic in approval-source.
- **Estimated effect:** about 5 lines. Risk: low. Detection becomes consistent.
- **Necessity:** 2/10.

## 11. `includeProjectDirectory` is always true in production, which leaves dead heuristics

- **Location:** approval-source.mjs:183-196 and 102-110. Callers at coordinator.mjs:337, 834, 906 and 1126.
- **Evidence:** every production call passes `{ includeProjectDirectory: true }`, and only tests use the default `false`. With it set, line 189 returns true for any supported file inside a non-root cwd. As a result:
  - `referencesProjectPythonModule` can only match files under `cwd` or `cwd/src` (lines 105-107 require a relative path with no `..`). It is unreachable except when cwd is `/`, which line 189 deliberately excludes.
  - The `dirname(requested) === resolve(cwd)` alternative at 193 is unreachable for the same reason.
  - The non-Podman unittest branch at 175 is unreachable for the same reason.
- **Lean alternative:** drop the option and always include the project directory. Remove `referencesProjectPythonModule` and the cwd-equal alternatives. Keep the mention-based, import-directory and Podman-mount logic, which covers files outside cwd.
- **Features to preserve:** helper reads outside cwd that the command references, the Podman read-only mount mapping and the root-cwd exclusion.
- **Estimated effect:** about 15 lines. Risk: low to medium, because the tests for those branches need rewriting.
- **Necessity:** 3/10.

## 12. Legacy compatibility for older Coordinator threads (user decision)

- **Location:**
  - coordinator.mjs:834-847: `readFile` binds several approvals because "older coordinators may have only this reader".
  - coordinator-prompt.mjs:28 ("If an older conversation lacks ccng_read_approval_source…").
  - prompt.mjs:69 and coordinator.mjs:652 ("Do not claim analysis is unavailable merely because an older conversation lacks that newer tool").
- **Evidence:** `dynamicTools` are registered only at `thread/start` (coordinator.mjs:607). A saved Coordinator id is reused (`ensure()`, 596-603), so old threads lack the newer tools. Supporting them costs about 15 lines of multi-binding logic plus repeated prompt text.
- **Lean alternative:** on version upgrade, start a fresh Coordinator thread when the saved thread's tool set is outdated. Alternatively, keep the code and just state the compatibility rule once in the prompt.
- **Features to preserve:** decision history (persisted separately in DecisionStore) and the user's Coordinator chat. A fresh thread would lose that chat context, which is why this is the user's call.
- **Estimated effect:** about 15 lines plus about 600 prompt characters. Risk: medium.
- **Necessity:** 5/10. **Criticality:** 7/10, so the user must decide.

## 13. Small duplications in report and delivery code

- **Locations:**
  - Readiness guards: coordinator.mjs:382-383 compared with 546-547.
  - Shared settle code: `finishReportResponse` (989-1001) and `finishMissingReportResponse` (1002-1014).
  - Queue cleanup: coordinator.mjs:1051 compared with 1071-1072.
  - `flush` guard (1024) and `assertSummaryDelivery` (947-951) list the same idle conditions.
- **Lean alternative:**
  - `assertDirectInputReady(agent, action)`.
  - `settleReport(id, response, error?)`.
  - `dropHead(id, rows, message)`.
  - `idleForDelivery(agent)`, used by both `flush` and `assertSummaryDelivery`.
- **Estimated effect:** about 20 lines. Risk: low.
- **Necessity:** 3/10.

## 14. Minor dead code, exports and constants

- `textInput` is defined but never used (coordinator.mjs:40).
- `bindAsyncQuestion` is exported but used only inside its own module (async-question-replies.mjs:23).
- The policy `sha256` is computed in `normalized()` (approval-policy.mjs:13), but production uses only the Coordinator's own `policySha256` (coordinator.mjs:77). Only tests read `policy.sha256`.
- The form-mode list `['form','openai/form','openaiForm']` appears three times (approval-choices.mjs:30, native-requests.mjs:10 and 96). `requestKind` re-implements `isNativeToolApproval` (native-requests.mjs:10 compared with approval-choices.mjs:28-31).
- coordinator.mjs repeats the literal `'item/commandExecution/requestApproval'` and `'item/fileChange/requestApproval'` 13 times instead of importing `COMMAND_APPROVAL` and `FILE_APPROVAL` from native-requests.mjs. decision-store.mjs:14 and check-request-recovery.mjs:22 do the same.
- The async-question fingerprint `sha256(JSON.stringify([title, options]))` is computed in three places (question-cards.mjs:9, async-question-replies.mjs:25 and 197).
- `record()` keeps its own `decisionPersistence` promise (coordinator.mjs:672), although `DecisionStore.append` already serializes through `this.queue` and `flush()` awaits it. Only the status `.then` handlers are needed.
- `onError: (job, message, state)` declares unused parameters (coordinator.mjs:116).
- The extension lists differ: `readFile` allows `.toml` (coordinator.mjs:851) but approval-source `extensions` does not (approval-source.mjs:7). Use one shared list.
- **Estimated effect:** about 20 lines. Risk: low.
- **Necessity:** 1-3/10.

## 15. Observation (unverified intent): approval analysts can reach the Coordinator hook-output reader

- **Location:** coordinator.mjs:339 leads to `readFile`, then 831-832.
- **Evidence:** `readForReviewer` forwards `ccng_read_project_file` to `readFile(agent, path, …, job.reviewToken)`. The hook-output branch depends only on `this.id`, not on the caller, so an analyst conversation that supplies `/tmp/hook_outputs/<coordinatorId>/<uuid>.txt` gets the Coordinator's hook output. The requirement (product-requirements.md:1066) scopes this to "the current Coordinator conversation's own" directory.
- **Practical impact:** low. The analyst does not know the coordinator id or the UUID, the read is read-only, and the data belongs to the same user. One line fixes it: skip the hook branch when `boundReviewToken` is set.
- **Necessity of the fix:** optional.

## 16. check-request-recovery.mjs: documented dev tool in server/

- **Location:** server/check-request-recovery.mjs (90 lines). Documented at README.md:528-544.
- **Evidence:** the only consumers are the README and tests/deployed-recovery-evidence.test.mjs. It accepts only one exact `exec` call shape (line 38), and the README itself says current logs "may be rejected conservatively".
- **Lean alternative:** keep it, because it is a documented feature, but move it to `scripts/`. Removal is a user decision.
- **Criticality:** 3/10.

---

## Checked and fine

- **approval-choices.mjs:** strict exact-key decision matching, no fabricated amendments, human checkpoints limited to once/decline/cancel. Lean and necessary.
- **approval-policy.mjs parsing:** strict YAML, no aliases or tags, exact three fields, fails closed and never echoes YAML errors. Appropriate. The only duplication is the file-read part (finding 5).
- **decision-store.mjs:** append-only, single write, fingerprint guard against outside edits, no retry on partial write, projection-only records. Appropriate for an audit log.
- **question-cards.mjs:** Beads-backed delivery state machine with verify-after-write. Sizes and guards are proportionate. Only the duplicate regex and fingerprint (findings 10 and 14).
- **async-question-replies.mjs:** the symbol-keyed bindings keep native authority off displayed indices, and every export has a caller apart from the one noted in finding 14.
- **native-requests.mjs:** `formFields` and `formContent` whitelist validation is necessary for MCP and Mistral forms, and all exports have callers.
- **Core Coordinator approval safety in `review()`:**
  - Authority quote must match a real user message, with native-reply framing excluded.
  - File approvals must have been read first.
  - Helper source hashes are re-checked before answering.
  - Claude requests are ask-only.
  - Mistral is refused.
  - The read-only sandbox is confirmed on start and resume.
  - MCP servers are disabled for the Coordinator.
  These are all needed. Only the duplicate re-proofs go (finding 8).
- **Event debounce and timer code** (`mark` and `clearEventTimer`): simple and correct.
- **Report scheduling:** the 1-second poll timer (`armReports`) is cheap, is `unref`'d and only re-arms while there is work.
