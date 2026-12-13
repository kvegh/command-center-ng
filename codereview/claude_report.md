# CCNG 2.x KISS code review — Claude report

| Item | Value |
| --- | --- |
| Reviewer | Claude (Opus 5.5), with 7 parallel read-only analysis subagents |
| Reviewed source | `main` (the 2.x line), commit `26bc5fc`, application version 2.1.9 |
| Review date | 2026-12-12/13, Europe/Vienna (CET); published 2026-12-13 |
| Goal (user) | Find overengineering, bloat and improvement potential. Aim for KISS, lean code and necessity, **without losing features**. |
| Decision rule (user) | Architectural changes with criticality ≥ 7 (scale 1–10) are the user's decision. Tests are reviewed for sanity, clarity, readability, KISS and necessity; tests with necessity < 5 are proposed for removal. |
| Parallel reviewer | A Codex agent writes its own report in this directory. The two reviewers then cross-review each other and publish `_refined.md` reports. |
| Status | Analysis only. No code was changed. Nothing here is approved for implementation yet. |

Detailed evidence for every area is in [`claude_details/`](claude_details/). Each detail file gives
`file:line` locations, evidence, a lean alternative, the features to preserve, the effect, the risk
and a necessity score. This main report consolidates, prioritises and cross-checks those details.

## 1. Verdict

CCNG 2.x is **not feature-bloated**. Nearly every module, export and dependency has a production
caller. No committed build output and no unused npm dependency were found. The safety core is
sound and must stay. It covers exact request identity, epoch/revision guards, no resend after
uncertain delivery, private atomic stores and Coordinator approval checks.

The excess comes from five places:

1. **Repeated defensive code.** The same guard, wait helper, file reader, credential pattern or
   recheck is written 3–9 times with small differences. The copies drift apart; for example, a
   `ghs_` token is caught in one path and missed in another.
2. **Prompt duplication.** The Coordinator resends about 13,000 characters of fixed guidance on
   every event turn. This is also a reachable failure (bug B1).
3. **Dense code.** `server/workspace.mjs` is 158 KB in one class. `src/main.tsx` has an `App` of
   590 lines with JSX lines of up to 4,000 characters.
4. **Patch-layered CSS and installer.** The CSS has 357 hard-coded colours, which need 186
   light-theme overrides, and the same selectors redefined up to 6 times. `install.sh` holds 8
   embedded Node.js blocks.
5. **Tests.** There are 34,060 test lines for about 15,500 lines of code. Most tests are
   necessary. About 3,350 lines are change detectors, such as regexes on `main.tsx` source, CSS
   value snapshots, prompt wording and tombstones for removed features.

### Size estimate (removable without feature loss)

| Area | Lines in scope | Removable (approx.) | Detail file |
| --- | ---: | ---: | --- |
| Backend core (`workspace.mjs`, `main.mjs`, stores, auth, config) | 4,071 | 150–190 | [backend-core](claude_details/backend-core.md) |
| Coordinator, approvals, prompts | 3,152 | 280–340, plus about 20,000–25,000 prompt characters per Coordinator turn | [coordinator-approvals](claude_details/coordinator-approvals.md) |
| Runtime adapters (Claude, Mistral/ACP, Codex RPC, branch handback) | 1,953 | 70–95 | [runtime-adapters](claude_details/runtime-adapters.md) |
| Frontend (`src/`) | 5,400 | about 300, plus about 150 KB less icon download | [frontend](claude_details/frontend.md) |
| Deployment (installer, Ansible, packaging) | 1,670 | 300–350 | [deployment](claude_details/deployment.md) |
| Tests, files 1–80 | 18,574 | about 2,000 | [tests-a](claude_details/tests-a.md) |
| Tests, files 81–160 | 15,486 | about 1,350 | [tests-b](claude_details/tests-b.md) |
| **Total** | **about 50,300** | **about 4,450–4,630 (about 9 %)** | |

Code-only removal is modest, at about 5 %. The bigger gains are readability, consistency, runtime
I/O and prompt tokens.

## 2. Bugs found on the way

"Verified" means the reviewer re-read the cited code. It is not a reproduced runtime failure.

| # | Bug | Location | Status | Fix size |
| --- | --- | --- | --- | --- |
| B1 | **The Coordinator can stop reviewing.** Each event turn sends events + about 13,000 characters of guidance (measured) + the approval policy. `workspace.send` rejects text over 32,000 characters, but a valid policy may be 32,768 characters. A policy over about 17,000 characters, or a long event list, makes every event turn fail. | `server/coordinator.mjs:652`, `server/workspace.mjs:1494`, `server/approval-policy.mjs:8,33` | Verified, reachable, not observed | Send only the events and one short line; the guidance is already in the developer instructions. Saves about 3,500 tokens per turn. |
| B2 | **Mistral stays broken after one transport loss.** The connection promise is cached forever and never cleared on disconnect or failed `initialize`. New Mistral chats fail until the backend restarts. A failed `initialize` leaves the child process running. This was already reported in `REFACTOR.md`, and it is still open. | `server/mistral.mjs:45,48-57,245-253`, `server/acp.mjs:14` | Verified | About +3 lines |
| B3 | **The Ansible play hides all its failure output again.** Play-level `no_log: true` came back in `d7e0fd3` against the recorded decision (`design_decisions_history.md:3773`). Every `assert` message, the npm/install output and the final "warn about missing prerequisites" task are hidden. | `ansible/deploy_command_center.yml:11` (also `:205`, `:342`) | Verified | Delete 3 lines; keep only `:321` |
| B4 | **Claude Interrupt does not set `requestStopIntent`.** Codex sets it at `workspace.mjs:1599` and Mistral at `mistral.mjs:219`. The Coordinator gates Claude auto-review and summary delivery on it. | `server/workspace.mjs:1598`, `server/claude.mjs:607`, `server/coordinator.mjs:690,941` | Verified | Set it once in `workspace.interrupt`, before dispatch |
| B5 | **Saved section heights are lost for the "Subagents" and "Subagent questions" panels.** The allow-list is stale and contains an unused `chat-questions` id. | `src/browser-workspace.ts:33`, `src/main.tsx:829-830` | Verified | 1 line; better to export one list of section ids |
| B6 | **Two tests depend on umask 022** and fail under the host's umask 0077. The full suite gives 1,851 pass, 2 fail and 1 skip in 97 s. | `tests/decision-store.test.mjs:93`, `tests/installer-config.test.mjs:222-224` | Verified by running | Add an explicit `chmod` after the write |
| B7 | **Handback waits do native I/O on every workspace change**, including every Claude stream delta from any agent. That can mean a `thread/read` or a `claude agents --json` spawn per token batch, for up to 30 minutes. | `server/branch-handoff.mjs:57-68` | Agent-verified, load not measured | Wake on the existing 2 s timer only |
| B8 | **The Claude handback receipt check parses the whole transcript up to 60 times per check.** It pages from the oldest end, and the SDK parses the full file on each page. | `server/claude.mjs:716-730` | Agent-verified | One read plus `findLast` |
| B9 | **Mistral leaks memory and keeps an error banner.** `toolCalls` is never pruned, and the unbound-request error is never cleared. | `server/mistral.mjs:34,151,185` | Agent-verified | About +2 lines |
| B10 | **`/api/connect` accepts a `thread/resume` result without the epoch/identity checks that `activate()` uses.** This is an inconsistency, not an observed failure. | `server/main.mjs:292-304` | Agent-verified | Call `workspace.activate(id, { force: true })` |
| B11 | **Native-connection errors are emitted to no listener**, so a broken update can vanish while the connection looks ready. This was already reported in `REFACTOR.md`, and it is still open. | `server/rpc.mjs:30` | Verified (no subscriber found by grep) | Log the error, or subscribe in `main.mjs` |
| B12 | **Approval analysts can reach the Coordinator's hook-output reader** through `ccng_read_project_file`. The impact is low because the analyst does not know the path. The intent is unclear. | `server/coordinator.mjs:339`, `:831-832` | Agent-verified | Skip the hook branch when a review token is bound |

B1–B5 and B11 are small, low-risk corrections inside the existing design. They do not need an
architectural decision.

## 3. Decisions for the user (criticality ≥ 7)

Each item is a proposal. Nothing is implemented. My recommendation is given, but the choice is yours.

| # | Decision | Criticality | Options | Recommendation |
| --- | --- | :---: | --- | --- |
| D1 | **Split `server/workspace.mjs`** (158 KB, one class, about 75 methods) into cohesive modules: request recovery (`:361-668`), question cards (`:929-1085`) and handover (`:1139-1322`). These follow the existing `BranchHandoffs(this)` / `Coordinator(this)` pattern. | 7 | (a) Split. (b) Keep as is and only remove duplication. | **(a), after** the duplicate helpers from §4 are removed, so the code is moved once and already lean. It moves code rather than removing it, but it makes every later change cheaper for humans and agents. |
| D2 | **Broadcast model.** Every change sends the full workspace snapshot, which can exceed 4 MiB, up to about 12 times per second (`server/main.mjs:171-212`). | 7 | (a) Keep the full snapshot and drop the per-broadcast session-file validation (§4, item 2). (b) Raise the coalescing interval while any agent streams (1 line). (c) Per-agent revisions (protocol change). | **(a) + (b).** Do not do (c) without a measured problem; it adds a mechanism. |
| D3 | **Provider shape for handback.** Codex is driven inline, while Claude and Mistral are adapter classes. `branch-handoff.mjs` therefore interleaves two implementations (12 provider branches), and the Coordinator reads Claude adapter internals. | 7 | (a) A small per-provider handback strategy with 5 methods. (b) A full `CodexSessions` adapter. (c) Keep. | **(c) for now**, then (a) when handback changes next. (b) is not justified. |
| D4 | **Compatibility with older Coordinator threads that lack newer tools** (`coordinator.mjs:834-847`, plus prompt text). | 7 | (a) Start a fresh Coordinator thread when the saved thread's tool set is outdated; this loses the Coordinator chat context, while the decision history stays. (b) Keep the code. | **(a).** It removes about 15 lines and repeated prompt text, and makes behaviour predictable. |
| D5 | **Existing-install guards in the Ansible play** (`ansible/deploy_command_center.yml:66-181`, about 120 lines of Jinja regex and b64 parsing). They partly repeat `install.sh:68-78`. The lean decision (`design_decisions_history.md:3771-3773`) dropped such guards. `AGENTS.md:298-301` and `docs/ansible-deployment.md` (redeploying a managed-layout install) support keeping some protection. | 7 | (a) Keep one marker check on the system unit and let `install.sh` refuse foreign or 1.x installs. (b) Keep all. | **(a).** Redeploy stays protected by the marker check and the installer's own refusal. |
| D6 | **Embedded Node.js in `install.sh`** (8 heredocs; config reading copied 5 times, quote helper 5 times). `AGENTS.md:8` requires "a simple Linux shell script". | 7 | (a) Stay shell: one `node server/runtime-config.mjs --get/--print-env/--init-config` subcommand replaces the copies (about 60 lines). (b) A shell bootstrap plus an `installer/install.mjs` (a technology switch). (c) Keep. | **(a).** It honours the AGENTS.md rule and makes the JavaScript testable. |

Items rated 5–6 are agent-decidable under the user's rule. They are still listed openly in §4,
each with its rating, so you can see and override them:
- Shared helper-thread pool for approval analysts and the progress updater: criticality 6.
- `install.sh --yes` for the play: criticality 6. This changes the approval model, so I recommend
  option (b), shared pins and directories, instead.
- Extracting `main.tsx` components: criticality 5.
- Single answer-draft map: criticality 5.
- Upgrade semantics for tool pins: criticality 5.
- Codex boot-unit guards: criticality 5.

## 4. Prioritised lean-up list (no feature loss)

Ordered by value divided by risk. Each line links to its detail file for evidence and preserved
features.

### Priority 1: bugs and cheap high-value items

1. Fix B1–B5, B11 and B6 (see §2).
2. **Stop re-validating every SSE client's session on disk at each broadcast.** That is about 20
   filesystem operations per client, up to about 12 times per second. Validate at connect and at
   the 15 s heartbeat, and let logout close its own streams directly. Criticality 5, because it is
   an auth path. ([backend-core §2](claude_details/backend-core.md))
3. **Remove the Coordinator prompt duplication.**
   - The rationale guidance appears 4 times.
   - The 7,300-character report instructions are given twice to the Coordinator and needlessly to
     its helper threads.
   - The 3,600-character task ping repeats the base instructions.

   Effect: about 9,000 characters off the standing Coordinator context and about 3,000 off each
   ping. Verify with one live run. ([coordinator-approvals §1–2](claude_details/coordinator-approvals.md))
4. **Unify the credential patterns into one module.** Five drifting regexes catch different
   secrets. ([coordinator-approvals §10](claude_details/coordinator-approvals.md))
5. **Remove the dead "Review branch summary" UI flow** (`src/branch-summary-review.tsx`,
   `returnReviews`). "Hand back & close" replaced it in `e7bb5e0`. The server routes `summary` and
   `return` (`server/main.mjs:382-383`, `workspace.summarize`, `workspace.returnToParent`) now have
   no frontend caller; they are likely dead too, so the owner should confirm no external client
   uses them. ([frontend §1](claude_details/frontend.md))
6. **Move frontend-only packages to `devDependencies`.** These are `react`, `react-dom`,
   `react-markdown` and `remark-gfm`. Also stop copying docs, history and `AGENTS.md` (about
   2.4 MB) into every installation. ([deployment §10](claude_details/deployment.md))
7. **Delete dead code.**
   - Legacy `~/.local/bin` shortcut cleanup (`install.sh:310-319`).
   - Dead CSS selectors (8).
   - `textInput`.
   - Duplicate snapshot fields `mistralAvailable` and `mistralError`.
   - Unused reviewer diagnostics (`inspectUnknown` plus 7 snapshot fields).
   - `includeProjectDirectory`-only dead branches.
   - The dead `ready()` fallback in `branch-handoff.mjs`.
8. **Downscale `src/assets/command-center-icon.png`** from 1254 px / 190 KB to 256 px or less. It
   is displayed at 30 px.

### Priority 2: consolidate repeated patterns (low to medium risk)

9. `workspace.mjs` request recovery: 6 small helpers replace these copies, about 45 lines
   ([backend-core §1](claude_details/backend-core.md)):
   - 5 copies of "wait for change or timeout";
   - 8 turn-state snapshots;
   - 3 lineage blocks;
   - 3 page-item lookups.
10. One `private-file.mjs` for the atomic private write, bounded read and outside-checkout check.
    It replaces 3 store copies and 4 bounded-read copies, and applies the strictest variant
    (`O_NOFOLLOW` + directory fsync) everywhere. About 70 lines.
11. One `assertSendable()` in `send()` and one `recheck()` in handover, instead of re-typed guard
    triples. About 30 lines.
12. One `httpError(status, message, extra)` instead of 17 local `fail` helpers and 138 inline
    `Object.assign(new Error…)` calls.
13. Coordinator:
    - shared `helperOptions` and a single loaded-thread scan (about 30 lines);
    - a `workerRow(agent)` helper so progress checks stop rebuilding the whole worker list;
    - re-checks in `review()` reduced to one block after the last `await`.
14. Runtime adapters:
    - drop the 7 repeated same-session checks after the guard at `claude.mjs:411`;
    - merge the duplicate `stateSeen` flags;
    - shrink Codex goal validation to `threadId` + `status`;
    - remove `typeof` checks against the exactly pinned SDK 0.3.212;
    - share the worker-record defaults and PATH lookup.
15. Frontend:
    - one `modalOpen` condition instead of 4 variants;
    - shared `SchemaFields`, `RequestDetails` and `CoordinatorReview` components;
    - use the server's `displayState` instead of 3 client copies of the "needs input" rule;
    - one provider-label and one status-label source.
16. Deployment:
    - one source for the Codex, Beads and Dolt pins (currently in 3 files);
    - single installer checks (the name check is repeated 2 times, the prefix check 3 times and
      the Node version check 3 times);
    - a simpler `installer/shell-path.mjs` (118 lines → about 40);
    - Codex boot-unit guards reduced to file, template and enable (about 55 lines).

### Priority 3: readability restructuring (medium risk, do with related work)

17. `main.tsx`: extract `WorkerTab`, `ProjectOverview`, `Composer`, `MessageRow`, `TaskDialog` and
    `AgentDialog`, and wrap long JSX. This also lets the brittle AST tests import real modules
    (§5). Criticality 5.
18. CSS: replace the hard-coded colours with semantic tokens (about 100–150 lines) and merge the
    breakpoint blocks (about 40–80 lines). Do it one component group at a time, with rendered
    checks.
19. Single answer-draft map with fully controlled question components (about 35 lines).
    Criticality 5.
20. Shared helper-thread pool for approval analysts and the progress updater (about 120–150
    lines). Criticality 6. The race logic is subtle, so do this last.

## 5. Tests

The behaviour suites are good and must stay; their problem is readability, not necessity. They
include the server race suites, auth/origin/CSRF, approval scope, credential and symlink refusal,
installer data preservation, handoff safety and the `verify-deployed-*` functional tests. About
3,350 test lines (about 10 %) fall below necessity 5 or duplicate other coverage.

**Proposed for removal (necessity < 5):**

| Pattern | Where (examples) | Lines (approx.) |
| --- | --- | ---: |
| Regexes on raw `src/main.tsx` or other source text | many files (both test halves), e.g. `escape-interrupt:76-83`, `branch-topic-ui:132-139`, `tab-layout:120-141`, `task-ping-schedule-ui:42-56` | about 400 |
| CSS declaration snapshots via postcss (`postcss` is not even a declared dependency) | `mobile-layout:58-311`, `tab-layout:74-118`, `chat-header:59-131`, `coordinator-tab-status:131-195` | about 600 |
| Prompt-wording regexes | `worker-task-instructions` (whole file), `worker-aap-references:9-52`, `task-input-context:178-226`, `coordinator:104-106,2566-2572` | about 250 |
| Tombstones for removed features and 404 checks for withdrawn routes | `message-follow-up-ui:85-94`, `event-broadcast:99-133`, `chat-handover-http:121` | about 100 |
| Unit tests of the manual deployed-verifier scripts (the scripts themselves stay) | `deployed-background-activity`, `deployed-managed-projects-verifier`, `deployed-question-cards-verifier` | 375 |
| Cross-layer duplicates | the Coordinator source-reading section repeats `approval-source` matrices (`coordinator:2067-2485`); the SDK contract is tested in 4 places; the draft-sharing tests are duplicated | about 900 |
| Repetitive cases that a table can drive | report-queue cluster, startup cluster, `browser-workspace`, `branch-topic-ui`, Claude Auto cluster | about 700 |

Whole files to delete: `worker-task-instructions`, `mobile-layout` (keep its ~50-line scroll-intent
part), `message-history-ui`, and the 3 `deployed-*-verifier` unit tests. Also delete
`deployed-recovery-evidence` if `server/check-request-recovery.mjs` is retired.

**Keep but fix:**
- **Main-file closures (14 + 6 files).** These tests pull closures out of `main.tsx` through the
  TypeScript AST and run them with a hand-built scope. The behaviour they test is real, but the
  method is brittle. Move that logic into small `src/*.ts` modules (connection/recovery effect,
  site-update effect, `AgentDialog`, question gates, desktop scroll) and test those directly. This
  is a production-code move that goes together with §4, item 17.
- **Shared test support.** One `tests/support/` module for the TSX loader (51 copies), the fake
  `Rpc` (11 copies) and `waitFor` removes about 200 lines and the drift between copies.
- **Readability.** One statement per line, shorter titles, and a split of `integration:1015-1090`
  (one test covering auth, CSRF, images and logout).
- **Speed.** `installer-config` (34 s alone) and `installer` (23 s alone) are the slowest files.
  Run the read-only assertions against one shared install.

**Gap (§13 of the review policy):** `verify-deployed-mobile-jump.js` and
`verify-deployed-background-activity.js` must be pasted into a browser console by hand, so they are
not automated. Recorded as a gap only; adding a browser framework requires your decision.

## 6. Status of the earlier `REFACTOR.md` analysis (version 1.47.5)

I reviewed independently first and compared afterwards. Findings still open at `26bc5fc`:

| `REFACTOR.md` finding | Status now |
| --- | --- |
| The Mistral cached connection promise is never cleared | **Open** (B2) |
| RPC `protocolError` has no subscriber | **Open** (B11) |
| Full snapshot rebuilt and sent on every change | **Open** (D2) |
| Tests have become a miniature UI framework (AST extraction, hook emulators) | **Open and grown** (§5); `reboot-codex-ui:38-74` still emulates hooks |
| Responsive CSS rules layered as patches | **Open** (§4, item 18) |
| API helper has no deadline; one stalled Send can block chats | **Not re-verified.** `api()` still has no default timeout (`src/main.tsx:80`); the per-chat `busy` handling was not re-checked |
| Reconnect paths restore different things; browser startup failures need visible outcomes; Claude mode identity | **Not re-verified** in this review |

## 7. What should stay (checked and fine)

- The single-backend structure, direct official SDK/ACP interfaces, native ownership of execution
  and permissions, and no new framework or state library.
- The Coordinator approval safety core:
  - exact token;
  - real user-quote authority;
  - file read before file approval;
  - helper source hash recheck;
  - Claude ask-only;
  - read-only sandbox and no MCP.
- The private stores' logic, auth (scrypt, `timingSafeEqual`, rate limit), origin, host and CSP
  checks, and the symlink-safe `workspace-layout.mjs`.
- The frontend safety and recovery code: SSE instead of polling, Markdown without raw HTML, and
  listener cleanup. No stale-closure bugs or listener leaks were found.
- The Ansible play's native, idempotent core: `get_url` with checksum, `template` with handler,
  `state: started` and `no_log` on the login restore.
- All runtime npm dependencies (`ws` is needed for its `ws+unix://` support), and the
  `collections/requirements.yml` pin to the certified `redhat.rhel_system_roles`.

## 8. Method, evidence and limits

- **Static review.** 7 read-only subagents each covered one area. I re-read and confirmed the top
  findings myself (B1–B6, B11, the dead UI flow, the play-level `no_log` history, the measured
  guidance size).
- **Reference check.** A script checked every `file:line` reference in the detail files against
  `26bc5fc`. Three detail files had wrong line numbers, because several files had been read in one
  listing. They were corrected and re-checked. No finding changed.
- **Tests.** The full unit suite ran once (`node --test tests/*.test.mjs`): 1,854 tests, 1,851
  pass, 2 fail (B6) and 1 skip, in 97 s. The deployed functional tests were not run.
- **Not done or incomplete:**
  - `ansible-lint`: its environment is broken, so it did not run.
  - `shellcheck`: not installed.
  - `tsc` was not run separately.
  - No performance measurement; the I/O and token costs are counted from the code, not measured.
  - No live UI check.
  - Ratings for the large race suites rest on setup, titles and samples, not on every assertion.
- **Agent choices** (not user decisions):
  - Review on `main` as the 2.x line.
  - The area split for the subagents.
  - Detail files in `claude_details/` beside this report.
  - Comparing with `REFACTOR.md` only after the independent review.
