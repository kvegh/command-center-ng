# CCNG 2.x KISS code review — Claude report (refined)

| Item | Value |
| --- | --- |
| Reviewer | Claude (Opus 5.5), with 7 parallel read-only analysis subagents |
| Reviewed source | `main` (the 2.x line), commit `26bc5fc`, application version 2.1.9 |
| Status | Refined after reciprocal review with Codex. Inputs: my [initial report](claude_report.md) (`7c36d0b`), the expanded [Codex report](codex_2x_2026-12-13.md), and Codex's [review of my report](codex_2x_2026-12-13_refined.md) (`8c083ec`). My reasoning on each Codex point is in [`claude_review_of_codex.md`](claude_review_of_codex.md). |
| Goal (user) | Find overengineering, bloat and improvement potential, aiming for KISS, lean code and necessity, **without losing features**. |
| Decision rule (user) | Architectural changes with criticality ≥ 7 (scale 1–10) are the user's decision. Tests are reviewed for sanity, clarity, readability, KISS and necessity; tests with necessity < 5 are proposed for removal. |
| Scope of this document | Analysis only. No code was changed. Nothing here is approved for implementation. |

Per-area evidence from the initial pass is in [`claude_details/`](claude_details/). Where this
refined report differs from those details, this report wins; see §9.

## 1. Verdict

Both reviewers agree on the core verdict. CCNG 2.x has a suitably small architecture and is
**not feature-bloated**. Keep the Node backend, the React frontend, the direct provider adapters
and the lifecycle and safety guards. No rewrite, framework, state library or extra service is
justified.

The real improvement potential, in order:

1. **Correctness defects found during the review** (§2): 19 items, most small. Several involve
   silent loss: Coordinator event turns, drafts, model choices, Mistral tool output and deployment
   diagnostics.
2. **Duplicated text and work.**
   - The Coordinator resends about 13,000 characters of guidance per event and gives report
     instructions to helpers that do not need them.
   - Progress checks rebuild every worker.
   - Claude history projection is O(n²), and handback reads repeat.
3. **Dead paths.** These include the unreachable branch-summary UI, the retired `report-setting`
   plumbing, dead CSS, and duplicate snapshot fields.
4. **Readability.** The 158 KB single-class `server/workspace.mjs`, a 590-line `App` with JSX lines
   of up to 4,000 characters, colours and breakpoints layered as patches, and repeated mechanics
   (wait helpers, error construction, schema form fields).
5. **Tests.** The behaviour suites are needed. Pure change detectors are not: copied CSS
   declarations, prompt wording, source-text regexes and tombstones.

The cross-review corrected several of my first-pass simplifications that would have lost
behaviour (§9). Many apparent duplicates protect different boundaries, such as checks before
different side effects, different credential policies, or early deployment refusal. The lean-up
list below keeps only changes that preserve behaviour.

### Size estimate (removable without feature loss)

| Area | Lines in scope | Removable (approx.) |
| --- | ---: | ---: |
| Backend core | 4,071 | 120–160 |
| Coordinator, approvals, prompts | 3,152 | 200–260, plus about 9,000 characters off the standing Coordinator context and the event-text duplication |
| Runtime adapters | 1,953 | 50–75 |
| Frontend | 5,400 | about 300 |
| Deployment | 1,670 | 60–100 |
| Tests | 34,060 | about 2,700, each deletion with a per-file coverage note |
| **Total** | **about 50,300** | **about 3,400–3,600 (about 7 %)** |

Line count is the smaller gain. The larger gains are fewer silent failures, less runtime I/O,
fewer prompt tokens and code that is reviewable.

## 2. Defects

"Verified" means re-read in source by me. "Synthetic" means Codex exercised production methods
with synthetic state; no live incident is claimed for any item.

| # | Defect | Location | Evidence | Fix (feature-preserving) |
| --- | --- | --- | --- | --- |
| B1 | **Coordinator event message exceeds the 32,000-character send limit** when the policy is long: events + about 13,000 characters of guidance + policy. A valid 32,768-character policy produced 47,572 characters, zero RPC calls and a consumed dirty batch. | `server/coordinator.mjs:649-652`, `server/workspace.mjs:1494`, `server/approval-policy.mjs:8` | Verified + synthetic (Codex D01) | Send a short observation-only event message, since the guidance is already in the developer instructions. Check the size *before* consuming the dirty batch. Do not replay uncertain sends. |
| B2 | **Mistral connection promise is never cleared** after a crash or failed `initialize`; the failed child process stays alive. | `server/mistral.mjs:45,48-57,245-253`, `server/acp.mjs:14` | Verified | Clear only the exact failed transport and promise, and dispose the failed attempt. Old callbacks must not disable a new transport. Keep old sessions unavailable, with no replay or automatic reconnect loop. |
| B3 | **Play-level `no_log` hides every Ansible failure message and the final warnings.** It was re-added in `d7e0fd3` without a recorded decision; the lean-rewrite decision dropped it. A test from the same commit enforces it. | `ansible/deploy_command_center.yml:11` (`:205`, `:342`); `tests/test_command_center_managed_deployment.py:196` | Verified. Codex disputes the remedy (see §3, D7). | Remove the play level; keep `no_log` on the login restore (`:321`); update the test. **Owner confirms.** |
| B4 | **Stop intent: set/clear parity for local providers.** Claude Interrupt never sets `requestStopIntent`. For Claude and Mistral, an accepted ordinary send never clears the prior intent, because the local branch returns before `manualAccepted`. | `server/workspace.mjs:1487,1505,1598`, `server/claude.mjs:607`, `server/mistral.mjs:219`, `server/coordinator.mjs:690,941` | Verified (Codex D07 extended my finding) | Set it once in `workspace.interrupt` for all providers. Clear the same prior intent after an accepted ordinary send on the local branch. Never clear a newer or unconfirmed stop. |
| B5 | **Subagent section heights are not persisted**: the allow-list is stale. | `src/browser-workspace.ts:33`, `src/main.tsx:829-830` | Verified (also Codex D11) | Use one shared list of section ids |
| B6 | **Two umask-dependent tests**: 1,851 pass, 2 fail and 1 skip under umask 0077. | `tests/decision-store.test.mjs:93`, `tests/installer-config.test.mjs:222-224` | Verified by running | Add an explicit `chmod` after the write |
| B7 | **Handback waits re-read native state on every workspace change.** | `server/branch-handoff.mjs:57-68` | Verified by agent (Codex D15) | Filter or coalesce relevant wakeups, or use timer-only wakeups, weighing up to 2 s of added delay. |
| B8 | **Claude receipt check: up to 60 transcript parses per check.** | `server/claude.mjs:716-730` | Verified, SDK 0.3.212 source (Codex D16) | One SDK read with the **same 30,000-record bound** and the exact match |
| B9 | **Mistral keeps raw tool context after completion.** | `server/mistral.mjs:151` | Synthetic (Codex C05) | Release after a confirmed terminal state when no pending request needs it |
| B10 | **`/api/connect` assigns a resumed thread without the epoch/identity checks** that `activate()` uses. | `server/main.mjs:292-304` | Verified by agent | Reuse the activation boundary where equivalent |
| B11 | **`protocolError` has no subscriber.** | `server/rpc.mjs:30` | Verified | Log a sanitized diagnostic, not raw parser text |
| B12 | **An analyst-bound read can enter the Coordinator's hook-output shortcut.** | `server/coordinator.mjs:325,831` | Synthetic (Codex D02) | Restrict the shortcut to unbound reads by the main Coordinator |
| B13 | **One pending browser action blocks Send in every chat.** `busy` is App-wide, and `api()` has no default deadline. | `src/main.tsx:80-82,330,442` | Verified (Codex C01) | Per-chat pending state. A bounded wait means "delivery unconfirmed": keep the draft and never resend automatically. |
| B14 | **Drafts silently evicted.** Persistence keeps the last 32 keys in insertion order, and editing does not reorder, so the current draft of an old chat can be dropped. | `src/browser-workspace.ts:21` | Verified + synthetic (Codex D03) | Prioritise open and selected chats and unsent drafts; make historical eviction explicit. |
| B15 | **Save writes what Load rejects**: there is no size check on save, while load rejects more than 1,500,000 characters. The next load drops all drafts. | `src/browser-workspace.ts:50,58-60` | Verified + synthetic (Codex D04) | Apply the same serialized-size rule before overwriting storage; report the failure and keep drafts in memory. |
| B16 | **A stale model-settings read can overwrite a newer user choice.** | `src/worker-model-settings.tsx:31-33` | Verified (Codex D05) | Reuse the generation guard already used in the Claude permission settings |
| B17 | **Mistral tool rows lose earlier output** (each row is rebuilt from the latest partial update), and **`finish()` marks unfinished tools completed** even after an interrupt or failure. | `server/mistral.mjs:152-153,178` | Verified (Codex D08/D09) | Project from the merged raw state; leave unproven completion as unknown |
| B18 | **`on_hold` tasks are missing from the unlinked-task catalog.** | `server/beads.mjs:97` | Verified (Codex D10) | Add the supported state to the status list |
| B19 | **The Classic theme uses an undefined `--cyan`** (defined only in Contrastful and Light). | `src/style.css:535,547,552,567` vs `:707,724` | Verified (Codex D13) | Define it in base `:root` or use `--accent` |

B1, B2, B4, B5, B6, B11–B19 are local corrections inside the existing design, below criticality 7.

## 3. Decisions for the user (criticality ≥ 7)

Both reviewers rate these at 7 or above. After the cross-review, the two recommendations agree on
all six.

| # | Decision | Recommendation (both reviewers unless noted) |
| --- | --- | --- |
| D1 | **Split `server/workspace.mjs` into modules** (request recovery, question cards, handover), following the existing `BranchHandoffs(this)` pattern. | Not now as a big step. First remove duplication and format dense statements. Extract cohesive projections when a concrete change needs them. A full decomposition is a separate proposal. |
| D2 | **Broadcast model** (a full snapshot of up to 4 MiB, at most every 80 ms). | Keep the protocol. Remove the per-broadcast disk session re-validation (§4, item 2; criticality 5). Measure before considering deltas. |
| D3 | **Per-provider handback strategy or full Codex adapter.** | Keep the current adapters. No new framework. |
| D4 | **Start fresh Coordinator threads to drop compatibility code.** | **Keep** the compatibility path. My initial recommendation was the opposite; I changed it because dropping it loses native chat context for about 15 lines. |
| D5 | **Replace the early Ansible adoption guards with a marker check.** | **Keep the guarantees.** The guards run before package, account, linger and firewall changes; `install.sh` runs much later (`:456`). My initial recommendation was the opposite. Simplifying the Jinja form without weakening the checks is below 7. |
| D6 | **Installer execution model** (8 embedded Node blocks in `install.sh`). | Keep the shell entry. Move repeated config reading and quoting into one existing module with per-key reads, **no `eval`**. A rewrite is not justified. |

**Owner input also needed (below 7, but a requirement conflict):**
- **D7:** play-level `no_log` (B3). The repository has no written requirement for it; only a test
  from `d7e0fd3` asserts it. The shared rule says to hide secret-bearing tasks only.
- **D8:** whether the API-only `summary` and `return` routes may be retired with the dead UI (§4,
  item 5).
- **D9:** `AGENTS.md` asks for native `on_hold` setup in deployment, while the play and docs say no
  custom states are added (found by Codex).

## 4. Prioritised lean-up list (no feature loss)

### Priority 1: correctness and cheap wins

1. Fix the defects in §2.
2. **Session re-validation per SSE broadcast.** Validate at connect and at the 15 s heartbeat, and
   let logout close its own streams (`server/main.mjs:179-196`). Criticality 5, because it is an
   auth path.
3. **Prompt duplication.**
   - Keep one coordinator report contract.
   - Give helpers only the context their role needs (Codex D17).
   - Keep one copy of the rationale guidance.
   - Short event text (B1).
   - Compressing the worker ping is a behaviour change: do it separately, with a live check.
4. **Dead UI flow `BranchSummaryReview` / `returnReviews`** (`src/branch-summary-review.tsx`,
   `src/main.tsx:330,862`). Confirm that the feature is retired first. The server wrappers
   `summarize` and `returnToParent` are API-only; keep the shared `generateSummary`, which handback
   uses (D8).
5. **Retired `report-setting` queue kind** (Codex C08). It has no producer, but it is still handled
   at `server/coordinator.mjs:963-966,1030,1080,1088` and in `reportSettingPending`. Keep the
   decoding of historical records.
6. **Other dead code:**
   - 8 dead CSS selectors;
   - `textInput`;
   - the duplicate snapshot fields `mistralAvailable` and `mistralError`;
   - unreachable `includeProjectDirectory` branches;
   - the dead `ready()` fallback in `branch-handoff.mjs`;
   - the stale README example `--expected-version 1.47.5`.
7. **Packaging.** Move `react`, `react-dom`, `react-markdown` and `remark-gfm` to
   `devDependencies`, then verify the install and the installed UI. Keep shipping the operator
   docs.
8. **Icon.** Downscale `src/assets/command-center-icon.png` (1254 px, 190 KB, displayed at 30 px).

### Priority 2: repeated work and repeated mechanics

9. **Progress evidence (C03).** Use one `workerRow(agent)` projection; build the evidence once at
   enqueue.
10. **Claude history projection (C04).** Do one batch build with an id-to-position map, then
    publish once. Keep immutable live replacement, because array identity is part of the
    concurrent-history guard.
11. **Question cards (C02).** Use an exact-card read in `answerQuestionCard`
    (`server/workspace.mjs:1035`) and a per-pass index. Measure the queue wait first. Never skip
    closed cards.
12. **`workspace.mjs` request recovery.** Small helpers for the 5 copies of "wait for change or
    timeout", the 8 turn snapshots, the 3 lineage blocks and the 3 page-item lookups. Same
    behaviour, shorter code.
13. **`send()` and handover.** One `assertSendable()` per await boundary, and one `recheck()` for
    the repeated triple. **Keep all 4 handover artifact checkpoints.**
14. **One `httpError(status, message, extra)`** instead of 17 local `fail` helpers and 138 inline
    `Object.assign(new Error…)` calls.
15. **Shared byte mechanics** for the private stores and bounded reads, keeping each store's
    contract. **Shared recognizer primitives** for the credential filters, keeping each filter's
    policy.
16. **Coordinator.** Shared helper options and one loaded-thread discovery per epoch (C09). In
    `review()`, remove only same-block duplicate rechecks.
17. **Runtime adapters.**
    - Compute one `sameSession` value; the checks stay.
    - Merge the duplicate `stateSeen` flags.
    - Reduce Codex goal validation to `threadId` + `status`.
    - Remove the `typeof` checks against the exactly pinned SDK 0.3.212.
    - Share the worker-record defaults and PATH lookup.
18. **Frontend.**
    - One `modalOpen` condition.
    - Shared schema-field, request-details and coordinator-review components (C11).
    - Use the server's `displayState` instead of 3 client copies of "needs input".
    - One source each for provider labels and status labels.
19. **Deployment.**
    - One source for the tool pins; clarify install-if-absent semantics without silently becoming
      an upgrade.
    - Share the predicate definitions (prefix, Node version, tool list) while keeping the checks at
      each boundary.

### Priority 3: readability restructuring, with related work

20. **`main.tsx`.** Format the dense JSX. Extract `WorkerTab`, `ProjectOverview`, `Composer`,
    `MessageRow` and the two dialogs as presentational components. This also enables replacing the
    AST-extraction tests (§5). Criticality 5.
21. **CSS.** Semantic colour tokens instead of 357 hard-coded colours with 186 light-theme
    overrides, merged breakpoint blocks, and removal of proven-dead declarations (C11). Do it one
    component group at a time, with rendered checks.
22. **One answer-draft owner** for ordinary questions (C06). Keep the no-replay latch; native
    approvals stay separate. This is the highest-regression item, so do it last. Criticality 5.
23. **Sidebar measurement on typing** (Codex D14). Stabilise the task-row boundary.

## 5. Tests

**Keep (necessity ≥ 6):**
- server race and identity suites;
- auth, origin and CSRF;
- approval scope;
- credential and symlink refusal;
- installer data preservation;
- handoff safety;
- browser persistence;
- the `verify-deployed-*` functional tests;
- **the unit tests of the deployed verifier scripts**, which protect one-shot POST, no guessed
  cleanup and no false PASS;
- the distinct analyst race orders.

Their problem is readability: one statement per line, shorter titles, and splitting
`integration.test.mjs:1015-1090`.

**Remove (necessity < 5), with a one-line coverage note per deleted file or block:**

| Pattern | Examples | Lines (approx.) |
| --- | --- | ---: |
| Copied CSS declaration strings | `mobile-layout:58-311` (keep the scroll-intent part and the real JSX visibility/Send gating checks), `tab-layout:74-118`, `chat-header:59-131`, `coordinator-tab-status:131-195`, `theme-colors:53-63` (keep the WCAG contrast check) | about 550 |
| Prompt wording and line breaks | `worker-task-instructions` (whole file), `worker-aap-references:9-52`, `task-input-context:178-226`, `coordinator:104-106,2566-2572` (keep the `includes(GUIDANCE)` delivery checks) | about 250 |
| Pure source-text regexes on `main.tsx` | `escape-interrupt:76-83`, `branch-topic-ui:132-139`, `tab-layout:120-141`, `task-ping-schedule-ui:42-56`, `image-picker:104-120` | about 300 |
| Tombstones for removed names | `message-follow-up-ui:85-94`, `worker-task-instructions:22-25` | about 30 |
| Cross-layer duplicates | the Coordinator source-reading matrices repeat `approval-source` (`coordinator:2067-2485`; keep the wiring tests); the SDK contract is tested in 4 places; the draft-sharing tests are duplicated | about 850 |
| Repetitive cases a table can drive | report-queue and startup clusters, `browser-workspace`, `branch-topic-ui`, the Claude Auto cluster | about 700 |

**Change before reassessing (do not delete first):**
- **AST-extraction tests** (`message-history-ui`, `desktop-chat-scroll`, `site-update`,
  `workspace-state-order`, …). Extract the production logic into `src/*.ts` modules, test those,
  then retire the AST harness.
- **Withdrawn-route 404 cases.** Compact them into one negative-route test that keeps the "no
  native effect" assertion.
- **Shared `tests/support/`** for the TSX loader (51 copies), the fake `Rpc` (11 copies) and
  `waitFor`.

**Gap:** two deployed verifiers are console scripts launched by hand. Recorded only; a browser
framework would need your decision.

## 6. Status of the earlier `REFACTOR.md` findings

| `REFACTOR.md` finding | Now |
| --- | --- |
| Mistral cached connection promise | Open (B2) |
| RPC `protocolError` has no subscriber | Open (B11) |
| One stalled Send blocks chats | Open (B13) |
| Full snapshot on every change | Open, measure first (D2) |
| Tests as a miniature UI framework | Open and grown (§5) |
| Responsive CSS as patches | Open (§4, item 21) |
| Reconnect paths restore different things; startup failure visibility; Claude mode identity | Not re-verified in this review |

## 7. What should stay

Both reviewers list these as necessary:
- exact request, token, cwd, source and authority checks across awaits;
- unknown-send and unknown-start retention with no automatic replay;
- separate provider adapters;
- separation of native and saved ordinary questions from approvals;
- private auth, session and workspace persistence;
- history order and cursor race protection;
- bounded timers and helper capacity limits;
- the app-owned managed-layout initializer;
- the early Ansible adoption guards;
- the boot-unit conflict checks;
- systemd `%`/`$` escaping;
- the byte-preserving shell-profile edit;
- the Coordinator approval safety core.

## 8. Method, evidence and limits

- **Initial pass:** 7 read-only subagents. I confirmed the top findings myself. All `file:line`
  references were checked by script against `26bc5fc`; three detail files had wrong line numbers,
  which were corrected before publication.
- **Cross-review:** each Codex claim that changed a conclusion was re-read in source by me (see
  [`claude_review_of_codex.md`](claude_review_of_codex.md)). Codex's synthetic diagnostics are
  attributed to Codex; I did not repeat them.
- **Tests:** the full unit suite ran once: 1,854 tests, 1,851 pass, 2 fail (B6) and 1 skip, in
  97 s. The deployed functional tests were not run.
- **Not done:**
    - `ansible-lint` did not run, because its environment is broken.
    - `shellcheck` is not installed.
    - No live UI or provider run.
    - No performance or token measurement.
    - Large race suites were rated from setup, titles and samples.
- **Agent choices** (not user decisions):
    - `main` reviewed as 2.x.
    - The area split.
    - The detail files.
    - The `REFACTOR.md` comparison done after the independent pass.
    - Holding this refined report until Codex's review of my report was available.

## 9. Changes from my initial report

**Adopted from Codex, after checking each against source:**
- **New defects:** B13 (C01), B14 (D03), B15 (D04), B16 (D05), B17 (D08/D09), B18 (D10) and B19
  (D13).
- **Extensions:** B1 (consumed batch, synthetic proof), B2 (old-callback constraint), B4 (clear
  parity), B8 (keep the 30,000 bound) and B12 (raised priority).
- **New lean-up items:** C03, C04, C08, D14 and D17. C02 with "never skip closed cards". C07 with
  "confirm the contract".

**Withdrawn or narrowed, because my simplification would have lost behaviour:**
- **Claude same-session checks:** kept. Missing ids pass the first guard.
- **`review()` rechecks:** narrowed to same-block duplicates only.
- **Handover artifact checks:** all 4 kept.
- **Reviewer diagnostics:** kept. They reach the model through the snapshot.
- **Credential filters and private stores:** share mechanics, not policies.
- **Generic helper-thread pool:** dropped; shared options and discovery only.
- **D4:** recommendation changed to keep the compatibility path.
- **D5:** recommendation changed to keep the early guards.
- **D6:** option (a) without `eval`.
- **Deployment items dropped:** boot-guard trimming, the `shell-path.mjs` rewrite, removal of `%`
  escaping, legacy shortcut removal, and dropping the docs from the install.
- **Tests:**
    - verifier unit tests kept;
    - `message-history-ui` is to be extracted, not deleted;
    - 404 cases compacted;
    - analyst race cases kept;
    - removal estimate lowered from about 3,350 to about 2,700 lines.

**Kept against Codex:**
- **B3:** remove the play-level `no_log`. No written requirement supports it; the conflict goes to
  the owner (D7).
- **Pure change-detector tests:** they can be removed with a one-line coverage note; a full
  assertion map is not needed for them.
