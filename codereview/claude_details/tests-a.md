# CCNG 2.x test review, part A (first 80 files of `git ls-files tests`, acp → installer)

Revision: 26bc5fc (detached origin/main), checkout `the review checkout`. Read-only review.

**Summary**
- In scope: 80 files, 18,574 lines, about 1,050 `test()` cases. In this half no test greps README or docs text. The real bloat comes from five things: source-text and AST checks on `src/main.tsx`, CSS-pinning tests, assertions on prompt wording, integration tests that repeat unit-level matrices, and tests of the manual deployed-verifier scripts.
- Proposed for removal: about **2,000 lines (about 11%)**. That covers 4 whole files (454 lines, necessity 3-4) and trims in 30 files. Shared helpers would save about 200 more lines (TSX loader in 25 files, fake `Rpc` in 6 files).
- Most files (66 of 80) score 6-9. They exercise real server and UI modules through small fakes and protect concrete security or data-loss properties (auth, origin checks, approval scope, credential and symlink refusal, installer data preservation, handoff and archive safety). By the evidence-based rule, these stay.
- Bugs found in the tests: 2 assertions depend on the umask and fail under umask 0077 (`decision-store.test.mjs:93`, `installer-config.test.mjs:224`). `postcss` is imported by 4 test files but only reaches the tree as a transitive dependency of vite.
- Speed: only 30 of 80 files can run without `npm install`, because `yaml`, `react`, `typescript` and `ws` are absent. Those take about 0.5 s each, except `installer-config` (34 s) and `installer` (23 s), which are about 95% of the measured runtime.

Rating scale: 0-10 necessity. Below 5 means delete. "trim" gives the approximate number of removable lines.

| File | Lines | Necessity | Verdict | Reason |
|---|---|---|---|---|
| acp.test.mjs | 68 | 8 | keep | Real ACP framing: request identity, oversized and duplicate frames, stderr containment, subprocess round trip. Passes. |
| activity-groups.test.mjs | 234 | 7 | trim ~20 | Real `groupMessages` behaviour. `:158` builds 1,232 messages where 3 would prove the same property. |
| agent-paths.test.mjs | 99 | 7 | keep | Path validation before worker creation. Small and real. |
| approval-choices.test.mjs | 176 | 9 | keep | Security core: which native decisions and grants are offered, injection of wire fields (`:160`). |
| approval-controls.test.mjs | 304 | 7 | trim ~15 | Real card rendering and focus. CSS pinning at `:128-136` restates `style.css`. |
| approval-focus.test.mjs | 48 | 8 | keep | Lean pure-helper test that protects a real stale-focus race. |
| approval-policy.test.mjs | 122 | 9 | keep | Fail-closed policy parsing: symlinks, hard links, FIFO, oversized input. |
| approval-request-time.test.mjs | 83 | 5 | trim ~40 | Timestamp label formatting. `:54` has a 13-value invalid table. Keep the ISO check and one absent-value check. |
| approval-review-context.test.mjs | 237 | 7 | keep | Analyst context identity and staleness. Has its own `Rpc` copy. |
| approval-reviewers.test.mjs | 357 | 7 | trim ~50 | 22 ownership and race tests. `:137`, `:154` and `:165` all assert "unconfirmed turn means no retry". Merge them. |
| approval-source.test.mjs | 781 | 9 | trim ~80 | Security unit tests for source inspection. The Podman/unittest mapping block `:306-560` repeats the same steps (write, inspect, check hash and limits) 7 times. Make it table-driven. |
| auth.test.mjs | 159 | 9 | keep | Session revocation across restarts, 503 on corrupt state, real CLI. |
| authentication-response-ui.test.mjs | 213 | 7 | trim ~10 | Real generation-race logic. Drop the `main.tsx` regexes at `:178` and `:185`. |
| beads-handoff.test.mjs | 138 | 8 | keep | Task-link transfer without truncation (>1000), partial failure and retry. Passes. |
| beads-tracker.test.mjs | 123 | 7 | keep | Tracker identity resolution. Passes. |
| beads.test.mjs | 260 | 7 | keep | Scoped reads, no transcript guessing, ID injection. |
| branch-handoff-ui.test.mjs | 160 | 5 | trim ~27 | Keep the component logic. Delete the `main.tsx` wiring test `:134-160` (regex `:155`). |
| branch-handoff.test.mjs | 378 | 8 | keep | Branches are never archived on uncertainty. These are data-loss guards. |
| branch-topic-ui.test.mjs | 246 | 5 | trim ~70 | Delete the `main.tsx` regex test `:132-139` and the source-string check `:122`. Collapse the 10 topic-heuristic tests `:150-246` into one table. |
| branch-topic.test.mjs | 223 | 7 | keep | Fork, setup turn, no duplicate child. Prompt regex `:90` is minor. |
| browser-stream-backpressure.test.mjs | 179 | 8 | keep | SSE backpressure plus revocation on blocked streams (security). |
| browser-workspace.test.mjs | 198 | 6 | trim ~80 | 19 tests, one per preference key, all following the same save/load/reject-invalid pattern (`:34-188`). Make it one table. |
| capacity.test.mjs | 63 | 8 | keep | Concurrent opens are capped at 16. A real race. |
| chat-draft.test.mjs | 98 | 7 | keep | Enter, IME and mobile handling. Real helper. |
| chat-handover-http.test.mjs | 210 | 6 | trim ~25 | Keep auth and origin. Drop the removed-route 404s (`:121`). The collision test `:173` repeats `chat-handover.test.mjs:353` at the HTTP layer. Keep only the 409 shape. |
| chat-handover.test.mjs | 503 | 7 | keep | Preparation and allocation safety. 25 distinct guards. |
| chat-header.test.mjs | 347 | 5 | trim ~115 | Delete the CSS test `:59-131` (73 lines, a hand-written contrast and cascade checker), the AST-eval test `:133-162`, and the regexes `:335-340`. Keep the `worker-status` logic tests `:164-304`. |
| child-request-ui.test.mjs | 260 | 5 | trim ~50 | Delete the `main.tsx` regexes `:137-138` and `:151-153`, the CSS test `:229-247`, and the AST heading test `:248-260`. |
| claude-branch-handoff.test.mjs | 480 | 7 | keep | Handback with no duplicate delivery and no data loss. |
| claude-branching-http.test.mjs | 216 | 7 | keep | Real SDK fork through authenticated routes. |
| claude-branching.test.mjs | 329 | 7 | keep | Fork cutoff validation and slot reservation. |
| claude-coordinator-concerns.test.mjs | 119 | 6 | trim ~8 | Real ask-only enforcement. `:112-119` only regexes tool descriptions and guidance. |
| claude-handoff-native.test.mjs | 445 | 7 | keep | Adapter-level handback. Passes, 0.55 s. |
| claude-history.test.mjs | 154 | 7 | merge ~15 | Move the SDK contract test `:137` into a single SDK-contract file (see pattern 6). |
| claude-message-visibility.test.mjs | 209 | 7 | trim ~20 | XSS and escaping (security, keep). The `main.tsx` AST integration `:93-141` is brittle. |
| claude-notifications.test.mjs | 207 | 7 | keep | Notification provenance must not be forgeable. The SDK import test `:69` overlaps pattern 6. |
| claude-permission-config.test.mjs | 154 | 7 | keep | Selector parsing refuses executable text, plus reload semantics. |
| claude-permission-http.test.mjs | 205 | 8 | keep | Auth and origin before native control. |
| claude-permission-settings.test.mjs | 132 | 6 | keep | UI pending-state and double-click guards. |
| claude-request-review.test.mjs | 103 | 5 | merge into approval-controls ~30 | Review display on the same approval card. The 6 small tests duplicate the approval-controls render setup. |
| claude.test.mjs | 1110 | 7 | trim ~150 | Real `ClaudeSessions` with a fake SDK. Duplicate SDK contract tests at `:1035` and `:1053`. The Auto/permission cluster `:791-950` (8 tests) can be table-driven. |
| codex-setup.test.mjs | 87 | 7 | keep | Read-only startup checks, no leaked output. Passes. |
| coordinator-audit-ui.test.mjs | 112 | 5 | trim ~20 | Delete the source regex at `:88` and the `main.tsx` regexes at `:100-112`. |
| coordinator-concern-notices.test.mjs | 243 | 7 | keep | Token stripping and withheld fields (security). Prompt regex `:108-109` is minor. |
| coordinator-hook-reader.test.mjs | 99 | 7 | keep | Link, owner and size refusal. Drop the guidance regex `:38-39`. |
| coordinator-progress-integration.test.mjs | 136 | 6 | keep | Concurrency independence. Has its own `Rpc` copy. |
| coordinator-reviewers-integration.test.mjs | 388 | 6 | trim ~25 | Delete the prompt-wording test `:284-301` and the regexes `:116-120`. The authority recheck tests are real. |
| coordinator-tab-status.test.mjs | 195 | 5 | trim ~65 | Logic tests `:24-130` are fine. Delete the CSS-cascade simulator `:131-163`, the pixel pinning `:164-181`, and the animation, source and `main.tsx` regex test `:182-195`. |
| coordinator-worker-card.test.mjs | 92 | 6 | keep | Small render tests. |
| coordinator.test.mjs | 2768 | 6 | trim ~500 | See the detailed finding. The source section repeats approval-source, the report-queue and startup clusters are near-duplicates, and there are prompt-text asserts. Split by concern. |
| decision-history-lifecycle.test.mjs | 64 | 7 | keep | Startup reload and shutdown drain. |
| decision-store.test.mjs | 111 | 8 | keep, fix | Private append-only store. `:93` depends on the umask (see the bugs finding). |
| delivered-file-recovery.test.mjs | 177 | 6 | trim ~20 | `:49` repeats `file-approval-context.test.mjs:354` (one guarded snapshot reconnect, no repeat). Keep one. |
| deployed-background-activity.test.mjs | 109 | 3 | delete | Tests a 68-line browser-console verification snippet with a 40-line hand-built DOM and `vm` fake. `:108` regexes the script source. |
| deployed-managed-projects-verifier.test.mjs | 68 | 3 | delete | Tests a manual acceptance script, not product code. |
| deployed-question-cards-verifier.test.mjs | 198 | 3 | delete | 198 lines to test a 137-line manual verifier. |
| deployed-recovery-evidence.test.mjs | 79 | 4 | delete (with the script) | Tests `server/check-request-recovery.mjs`, a one-off diagnostic CLI (README:532). If the script is kept, keep only `:18`. |
| desktop-chat-scroll.test.mjs | 298 | 6 | rewrite ~50 | Real past regressions (scroll-follow), but tested by pulling closures out of `main.tsx` with the AST and `new Function` (`:10-56`). Move the logic into `src/desktop-chat-scroll.ts` and test it there. |
| desktop-notifications.test.mjs | 159 | 6 | keep | Permission prompting rules. The `main.tsx` AST use at `:16-17` is brittle. |
| environment-instructions.test.mjs | 128 | 7 | keep | Instruction source discovery and refusal. Passes. |
| escape-interrupt.test.mjs | 83 | 7 | trim ~8 | Clean helper tests. Delete the `main.tsx` regex test `:76-83`. |
| event-broadcast.test.mjs | 187 | 6 | trim ~35 | Reconnect and replay are real. Delete the "withdrawn route returns 404" tests `:99-133`. They test that removed features stay absent. |
| file-approval-context.test.mjs | 361 | 7 | keep | Stale or foreign diff bodies are never attached (approval integrity). |
| file-approval-ui.test.mjs | 56 | 6 | keep | Escaped diff and exact-item rendering. |
| first-password-setup.test.mjs | 181 | 9 | keep | First-setup race, Host and Origin checks, forwarded-header spoofing. |
| fresh-beads.test.mjs | 154 | 7 | keep | Installer helper never initializes destructively. Pinned checksum. Passes, 2.3 s. |
| handover-artifact.test.mjs | 97 | 7 | trim ~18 | File-safety tests are real. `:80-97` regexes prompt wording ("atomically rename", "file mode 600"). |
| handover-chat-name.test.mjs | 82 | 6 | keep | Pure naming arithmetic. 7 short tests. Passes. |
| handover-controls.test.mjs | 197 | 6 | keep | Duplicate-submit guards. |
| history-navigation-http.test.mjs | 112 | 7 | keep | Auth, origin and cursor checks before native reads. |
| history-navigation-ui.test.mjs | 92 | 6 | keep | Explicit-click semantics. Uses a `main.tsx` AST. |
| history-navigation.test.mjs | 171 | 7 | keep | Paging bounds and cycle detection. Passes. |
| https.test.mjs | 217 | 9 | keep | Real TLS, secure cookies, SAN checks, IPv6 Host. |
| image-drafts.test.mjs | 111 | 7 | keep | Size and MIME bounds, per-chat binding. |
| image-input.test.mjs | 85 | 7 | keep | Server-side image validation. |
| image-picker.test.mjs | 120 | 6 | trim ~17 | Delete the `main.tsx` regex test `:104-120`. |
| installer-config.test.mjs | 328 | 8 | keep, fix, speed up | Data preservation on reinstall (high risk). Fails at `:224` under umask 0077. Takes 34 s; the slowest test is `:156` at 5.7 s. |
| installer-login.test.mjs | 105 | 7 | keep | Login is never launched non-interactively. Passes. |
| installer-prefix.test.mjs | 81 | 7 | keep | Prefix parsing before prerequisites. Passes. |
| installer.test.mjs | 113 | 8 | keep | Update path using a real git fixture. 23 s. |

## Cross-cutting patterns

1. **Source-text and AST assertions on `src/main.tsx` (14 files in scope).** These come in two kinds.
   (a) Pure regexes on source text. They break on any reformat and prove nothing about behaviour. Examples: `escape-interrupt:78-82`, `branch-topic-ui:134-139`, `child-request-ui:137-138,151-153,259`, `chat-header:335-340`, `coordinator-tab-status:191-194`, `coordinator-audit-ui:88,110-111`, `authentication-response-ui:178,185`, `branch-handoff-ui:155`, `image-picker:119`, `deployed-background-activity:108`, and the string check `branch-topic-ui:122`. **Delete all of them.**
   (b) Tests that use the TypeScript AST to pull an expression or closure out of `main.tsx` and run it with a hand-built scope. Examples: `chat-header:133-162,306-331`, `desktop-chat-scroll:10-56`, `child-request-ui:141-155,248-258`, `desktop-notifications:16`, `claude-message-visibility:95`, `history-navigation-ui`. These run real code, but they are tied to local variable names inside `App`. Fix: move the logic into small `src/*.ts` modules (some already exist, such as `desktop-chat-scroll.ts` and `escape-interrupt.ts`) and test those directly. Where the logic is pure JSX wiring, delete the test and rely on the deployed verifiers.
2. **CSS pinning with postcss (4 files, about 170 lines).** `chat-header:59-131`, `coordinator-tab-status:131-195`, `approval-controls:128-136` and `child-request-ui:237-247` assert exact pixel values, grid rows and animation strings. They restate `style.css`, so every intended style change also needs a test edit. `coordinator-tab-status:133-153` implements its own selector-specificity resolver. `postcss` is not in `package.json`; it is only present through vite (package-lock line 3682). **Delete.** If theme contrast matters, keep one small contrast check (the `--ink` ratio loop in `chat-header:90-124`) as a standalone test.
3. **Assertions on prompt and guidance wording.** Examples: `coordinator:104-106,184-186,2566-2572`, `coordinator-reviewers-integration:116-120,292-299`, `claude-coordinator-concerns:112-118`, `coordinator-hook-reader:38-39`, `handover-artifact:80-97`, `coordinator-concern-notices:108-109`, `branch-topic:90`. Keep the delivery checks, for example `developerInstructions.includes(GUIDANCE)` at `coordinator:101,112,121`. That is real wiring: guidance reaches new, resumed and event turns. Drop the regexes on wording.
4. **Duplicated scaffolding.** These blocks are copied into many files:
   - The TSX loader (`readFile` → `ts.transpileModule` → rewrite the `react` import → `import('data:...')`) appears in 25 files in scope and 51 suite-wide. Several copies also rewrite `../server/...` imports by regex because data URLs cannot resolve relative paths (`activity-groups:13`, `coordinator-tab-status:15`, `image-drafts:14`, `image-picker:14`).
   - The fake `class Rpc extends EventEmitter` appears in 6 files in scope (`coordinator`, `coordinator-reviewers-integration`, `coordinator-progress-integration`, `approval-review-context`, `capacity`, `image-input`) and 11 suite-wide.
   - `waitFor`/`until`/`tick` appear in 10+ files.

   One `tests/support/` module for each would remove about 200 lines and the drift between the copies.
5. **Tests of test tooling.** The `deployed-*` files (454 lines) unit-test the manual acceptance scripts in `tests/verify-deployed-*.{js,mjs}` (534 lines) using DOM and fetch fakes. Those scripts are themselves the verification for deployed instances (policy §13). Testing them with mocks adds maintenance without product coverage. Delete these files and keep the scripts.
6. **The real installed SDK is tested in 4 places.** Each writes a synthetic transcript and calls `@anthropic-ai/claude-agent-sdk`: `claude:1035`, `claude:1053`, `claude-history:137` and `claude-notifications:69`. Make one SDK-contract file that pins the SDK behaviours CCNG relies on.
7. **Tests that assert removed features stay absent.** Examples: `event-broadcast:99-133` (withdrawn Goal and Edit/Rewind routes) and `chat-handover-http:121` (removed import routes). They have low necessity unless the removed route was a security risk, and no comment says it was.
8. **Readability.** Lines are dense, often with several `assert` statements on one line. There are 65 lines over 200 characters in `coordinator.test.mjs` and 20 in `claude.test.mjs`. Test titles are long and full of hedging ("without inventing…, never…, retains…"). Assertion messages are good. Statement density is the main barrier to reading.

## Detailed findings

### coordinator.test.mjs (2,768 lines, 121 tests): trim about 500, split into 3-4 files
- **Source-reading section `:2067-2485` (17 tests, about 420 lines) repeats `approval-source.test.mjs`.**
  - `:2156-2195` re-runs the credential and Vault content matrix (JSON and YAML password literals, `$ANSIBLE_VAULT`, symlink to `credentials/`). `approval-source:88-159` and `:160-221` already cover it at the unit level.
  - `:2197-2215` (unrelated, symlinked, sensitive, zip and oversized files) repeats `approval-source:88-107`.
  - `:2216-2236` checks the exact refusal message, which is already covered in `approval-source:198`.
  - What must stay at this layer is the wiring. Keep `:2067` (token-scoped, rejects changed source before approval), `:2098` (both tools agree, stale token rejected, a changed document blocks `ccng_review_approval`), `:2237` and `:2267` (approval cwd takes precedence and invalidation), `:2286`/`:2324` (native-project scope plus final recheck), and `:2421` (malformed cwd does not fall back).
  - Lean alternative: about 6 tests, about 150 lines.
- **Report-queue priority cluster `:1079-1290`.** `:1097`, `:1127`, `:1145`, `:1261` and `:1277` each set up "4 queued messages + Report now" and check one variant (paused, failed row, in-flight row, bound). Make one table-driven test over the variants `{paused, failedRow, inFlight}`. Saves about 100 lines while covering the same edges.
- **Startup and "Never" cadence cluster `:1320-1590` (12 tests).** These are distinct transitions, but each repeats about 15 lines of fixture setup. A local `startupFixture()` helper and two table-driven tests would save about 100 lines.
- **Prompt wording:** `:104-106`, `:184-186` and `:2566-2572` (pattern 3). Saves about 20 lines.
- **Keep (high value):** `:76` (coordinator sandbox and capability reduction: read-only, no shell or MCP, which is security), `:205-600` (user-authority quote checks, a core safety property), and `:224` (decision history never stores tokens or bodies).
- **Readability:** The `Rpc` fake at `:16-40` has 300-character one-line methods. Split the file into `coordinator-authority`, `coordinator-reports`, `coordinator-source` and `coordinator-events`.

### chat-header.test.mjs, coordinator-tab-status.test.mjs, child-request-ui.test.mjs, approval-controls.test.mjs: CSS and source pinning
- Evidence: `chat-header:84` (`assert.equal(declaration(title,'border-radius'),'7px 7px 0 0')`), `coordinator-tab-status:166` (`height '68px'`), and `:185` (`'coordinator-concern-fade 3s ease-in-out 3 forwards'`).
- Problem: these are change detectors. They cannot fail for a behavioural regression that the rendered UI would not also show. They fail on every intended style edit. They also depend on an undeclared package.
- Coverage that must stay: the `worker-status` logic in `chat-header:164-304` (receipt and connection state, a real past "stuck/working" confusion), and the `coordinator-tab-status:24-130` evaluation and concern-pulse baselines (no replay after reconnect).

### deployed-*.test.mjs: delete (4 files, 454 lines)
- `deployed-background-activity:7-45` builds a fake `document`, `window` and `fetch` and runs the console snippet in `vm`, then rewrites a source literal (`:33`) to inject the turn ID. `deployed-question-cards-verifier` (198 lines) and `deployed-managed-projects-verifier` (68 lines) follow the same approach.
- These scripts are manual acceptance tools that run against live instances (README:411-509). Unit-testing them with mocks does not add product coverage.
- `deployed-recovery-evidence` tests `server/check-request-recovery.mjs` (90 lines, README:532). Delete the test with the script if the diagnostic is retired. Otherwise keep `:18` only.

### approval-source.test.mjs (781): keep, trim about 80
- High necessity. It covers credential detection, path sensitivity (`:60` auth-token boundary), refusal without leaking (`:198`), symlinks and FIFOs (`:765`), and paging at the exact character limit (`:722`).
- The container/unittest mapping block `:306-560` has 7 tests (literal unittest targets, direct scripts, numeric users, SELinux `:Z`, multi-selector), each with its own temp-dir setup. Table-drive the "maps" and "rejects" command lists, as `:410-458` already partly does. Keep one inspection test that checks reading, hashes and limits.

### desktop-chat-scroll.test.mjs (298): rewrite, not delete
- The 17 scenarios are real regressions: wheel and scrollbar intent, clamped scrollTop, worker switching. Keep them all.
- But the harness at `:10-56` finds `useLayoutEffect` bodies and `noteDesktopScrollDirection` in `main.tsx` by AST and evaluates them with `new Function` and a fake scope. Renaming a local variable in `App` breaks the whole file.
- Move these closures into `src/desktop-chat-scroll.ts`, where `DesktopChatScrollIntent` already lives, and test that module directly. About 50 lines of harness go away.

### Overlapping tests
- `delivered-file-recovery:49` and `file-approval-context:354` both test the same "one guarded snapshot reconnect, no repeat" property against different fixtures. Keep the `delivered-file-recovery` version, which is more specific, and drop `file-approval-context:354`. Alternatively, keep one file for the whole file-approval hydration topic.
- `chat-handover-http:173` and `chat-handover:353`: the collision and confirmation logic is tested twice. At the HTTP layer only the 409 body shape needs testing.
- `claude-request-review` (103 lines) renders the same approval card as `approval-controls`. Merge the two.

### Bugs in the tests (confirmed by running them)
- `decision-store.test.mjs:93` creates the "public-file" case with `writeFile(..., { mode: 0o644 })`. Under umask 0077 the file is created 0600, so it is not public, `f.store.load()` succeeds, and the test fails ("Missing expected rejection", observed). The same applies to `public-directory` via `mkdir`, which is masked but then `chmod`ed, so it is fine. Fix: `chmod(f.file, 0o644)` after the write.
- `installer-config.test.mjs:222-224` writes the profile with mode 0o640 and expects 0o640 after reinstall. Under umask 0077 it gets 0o600 from the start (observed: expected 416, actual 384). Fix: explicit `chmod`. These tests would also fail on a hardened CI runner.
- `installer.test.mjs` failed once with an overridden HOME and passed in the second run (23 s). It is sensitive to the git environment. Not investigated further.

### Speed (policy §11)
- Measured on the 30 files that run without dependencies. Most take 0.4-0.7 s. `installer-config` takes 34 s (each test runs a full stubbed `install.sh`, 2-5.7 s per test). `installer` takes 23 s (9 git-fixture subtests). `deployed-recovery-evidence` takes 1.3 s and `fresh-beads` 2.3 s.
- Proposal: run the read-only assertions in `installer-config` (`:70`, `:105`, `:201`, `:306`) against one shared install. Not proposed as a requirement.
- The other 50 files could not run because there is no `node_modules` and installing was out of scope. Their pass/fail state and timings are **unverified**.

### Lines proposed for removal (approximate)
- Whole files deleted: 454.
- coordinator: 500.
- claude: 150.
- chat-header: 115.
- approval-source: 80.
- browser-workspace: 80.
- branch-topic-ui: 70.
- coordinator-tab-status: 65.
- approval-reviewers: 50.
- child-request-ui: 50.
- desktop-chat-scroll: 50.
- Others: about 340.
- **Total: about 2,000 of 18,574 lines (about 11%).** Shared helpers (pattern 4) would save about 200 more.
