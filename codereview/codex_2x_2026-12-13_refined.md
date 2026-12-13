# CCNG 2.x review — Codex reciprocal assessment and refinements

Completed reciprocal assessment: 2026-12-13, Europe/Vienna (CET). No application changes.
Executable baseline: **2.1.9**, `26bc5fc22224d7492dbad2d5a787470330ba0826`.

This accompanies the [expanded Codex source report](codex_2x_2026-12-13.md).
It assesses [Claude's initial report](claude_report.md) at `7c36d0b`, its seven
area details, and [Claude's review of the preliminary Codex report](claude_review_of_codex.md)
at `06b4065` with the withdrawal annotation at `9c2dcc2`. The follow-up below
also assesses Claude's refined report and rewritten cross-review at `c6a2c0f`.
Publication does not transfer task ownership or establish implementation acceptance.

The original Codex publication `b5bd97e` was too narrow for the requested depth.
It was removed from current main in `49bbd61` at the user's explicit direction,
expanded locally, and is superseded by the completed expanded report. This file
records actual changes of conclusion; it does not claim both reviewers agree
with the final text or that their agreement establishes functional acceptance.

## What changed after the deeper review

The expanded review now reads the full production frontend, stylesheet,
workspace/lifecycle helpers, provider/native modules, coordinator/approval/prompt
modules, HTTP/auth/persistence/runtime leaves, and installer/deployment source.
The test review inspects distinct assertions and event orders where claims depend
on them; it is not an audit of every assertion in all 160 test files.

The first pass missed valid coordinator-size, role-scope, provider-lifecycle and
layout-persistence findings. These are adopted below. Further source reads found
draft eviction, incompatible save/load size bounds, stale model-settings reads,
partial Mistral tool-state loss, false terminalization of unfinished tools,
held-task catalog omission, repeated sidebar measurement and a missing Classic
theme variable. Several have now been reproduced using actual pure methods and
synthetic state, without providers, live storage or native requests.

The structural verdict stays the same: keep the current stack and preserve
necessary lifecycle boundaries. No arbitrary line-reduction percentage is an
acceptance target.

Standing report instructions are also mechanically duplicated between coordinator
prompt construction and ordinary instruction context, including unnecessary
report guidance passed to restricted helpers. The expanded report now treats
that separately as D17. Keep one applicable contract per role and preserve
shared/safety instructions; no measured token or latency saving is claimed.

## Disposition of Claude's numbered findings

| Claude ID | Codex disposition | Source-checked refinement |
| --- | --- | --- |
| B1 — event message exceeds 32,000 characters | **Accept and extend** | Actual synthetic pump/send produced 47,572 characters for an allowed 32,768-character policy, rejected before RPC and consumed its dirty batch. Shorten duplicate instructions and bound before consuming evidence; never replay uncertain native sends. New triggers may recover later, so permanent total failure is too broad. |
| B2 — cached Mistral connection prevents later recovery | **Accept with lifecycle constraints** | Clear only the exact failed transport/promise, dispose failed initialization, preserve old uncertain workers/requests, and allow a later explicit new/list operation. A late old callback must not disable the new transport. No automatic takeover/replay. |
| B3 — play-level no_log hides diagnostics | **Accept selective protection as a proposal; correct the earlier objection** | The canonical shared rule supports selective protection; the supplied workspace rule is broader. The guide and test do not independently require play-level suppression. Reconcile that rule conflict and cover every potentially secret-bearing task before implementation. |
| B4 — Claude interruption lacks stop intent | **Accept and extend** | The local-provider send branch also skips clearing the unchanged prior intent after accepted ordinary continuation. Fix set and clear parity together. Preserve stop intent on racing/uncertain failed interrupts; adding only the Claude setter creates sticky state. |
| B5 — subagent section heights not saved | **Accept** | Both rendered IDs are absent from the browser-persistence whitelist. This is a small, source-confirmed correction with no architecture change. |
| B6 — two umask-sensitive fixtures | **Accept source mechanism; attribute runtime evidence** | Creation mode is masked by umask. Explicit post-write chmod is the focused fixture correction. Claude reports its full-suite failures; Codex did not repeat or independently claim that run. |
| B7 — workspace-change handback checks repeat native I/O | **Accept, qualify rate** | Checks are sequential, but unrelated changes can trigger them faster than the two-second timer. Filtering reduces unrelated wakeups; it alone does not impose a two-second minimum interval. Preserve exact checks and account for response delay if using timer-only wakeups. |
| B8 — repeated receipt transcript parsing | **Accept; strengthen initial Codex disposition** | Installed SDK 0.3.212 source applies paging after parse/projection. Up to sixty passes are real, though pre-compaction bytes may be skipped. Use one read of the same bounded 30,000-record span, preserving exact match and old bound semantics. |
| B9 — Mistral raw cache and stale error | **Accept cache, qualify error** | Terminal raw tool entries accumulate. Release only after confirmed completion and no pending need. Stale diagnostics persist, but a permanent visible banner is not established by the available/ready UI conditions. Unbound requests are also bounded by ACP's outstanding-request limit; do not label both maps unbounded. |
| B10 — /api/connect has weaker resume checks | **Accept asymmetry as focused assessment** | The route assigns resumed thread state without activate's epoch/identity checks. Use the existing activation boundary where equivalent; no stale native action was reproduced. Coordinator manual recovery has a related asymmetry deserving a delayed-read check. |
| B11 — protocolError has no subscriber | **Accept, sanitize** | Record a bounded diagnostic. Raw JSON parser messages can contain payload fragments; do not log arbitrary message contents or automatically reconnect/replay. |
| B12 — analyst reaches main hook-output reader | **Accept, raise scope significance** | Bound analyst reads can reach the main hook shortcut before token-aware handling. Exact-path obscurity is not authorization. Limit the shortcut to main-only reads; no actual disclosure was demonstrated. |
| B13 — global browser busy gate, adopted by Claude | **Agree** | The independent Codex C01 trace establishes cross-chat Send coupling. Keep per-chat pending state and uncertain receipt behavior. |

## Where a proposed simplification would lose behavior

### Native identity and asynchronous checks

1. **Do not remove the seven Claude same-session checks.**
   [The opening guard](../server/claude.mjs#L411) rejects only a truthy foreign ID;
   missing IDs pass. Later equality checks establish input receipt, progress,
   background-task and handoff identity. Tests cover missing IDs. Computing a
   shared `sameSession` value is reasonable; deleting the evidence checks is not.

2. **Do not collapse all Coordinator review guards after the final await.**
   [reviewerFingerprint](../server/coordinator.mjs#L263) hashes values, not current
   object membership, lineage, responding or manual-review state. Checks after
   authority reads and source reads protect different boundaries. Extract a
   narrow assertion at those boundaries if useful; remove only same-block
   duplicates whose proof is actually subsumed.

3. **Keep the four handover artifact checkpoints.** They sit after preparation,
   before receiver allocation, before task linking, and immediately before import
   after awaited task operations ([workflow](../server/workspace.mjs#L1270)).
   Deleting the middle checks changes which side effects occur before refusal.
   These metadata checks do not prove byte-for-byte immutable content across all
   phases; do not claim stronger provenance than the implementation supplies.

4. **Do not delete unknown-start diagnostics as unused.**
   [Coordinator.snapshot](../server/coordinator.mjs#L525) spreads reviewer
   diagnostic fields into state; [the analysis tool](../server/coordinator.mjs#L1165)
   returns the whole snapshot to the model. Direct-property grep misses those
   consumers. Unknown identities and occupied slots are supported safety evidence.

### Shared code must preserve distinct policies

- Credential filters protect source reading, hook output, persisted summaries
  and saved questions under different rules. Share identical recognizer
  primitives if helpful; a single superset detector changes acceptance/refusal
  and false positives. Source `all` mode does not waive output/persistence filters.
- Private atomic stores use different create-only, replace, append, race and
  durability contracts. Common byte mechanics may help. A "strictest reader
  everywhere" would also reject ordinary approved native-readable source.
- Analyst and progress helpers have different capacities, token/worker bindings,
  read limits, stale work and recovery semantics. Shared option/discovery code
  is a smaller clear improvement than a generic helper-thread pool.
- Private Symbol/non-enumerable state currently keeps live ownership out of
  snapshots. Replacing everything with WeakMaps adds indirection; prefer an
  explicit projection incrementally where it makes a concrete change clearer.
- `AgentDialog`'s synchronous request-generation increment invalidates old reads
  before its effect runs. Duplicate clearing is not authority to delete that
  invalidation. Some unmount guards protect dialog/result side effects too.

### Deployment preservation and shell behavior

The early Ansible fixed-layout guards run before package/account/linger/firewall
and native-profile changes. The installer runs much later and cannot replace
their refusal stage. Existing accounts and same-layout redeploy are supported;
this is not only an unsupported migration scenario.

Keep boot-unit conflict/symlink/ownership checks, literal `%`/`$` systemd escaping,
profile byte/CRLF/group preservation, concurrent-create handling and distinct
pre-/post-prerequisite/path-resolution checks. A generated header does not prove
an operator has not changed the service environment. A fresh 2.x installation
can encounter an old shortcut left after the old target was removed, so that
cleanup is not proved unreachable.

Configuration reading occurs at different installer phases. Reuse parsing and
quoting mechanics where clearer; do not introduce `eval` of emitted shell or
an implicit `--yes` consent model to chase a line-count estimate. Packaging and
pin data can be simplified without selecting new upgrade behavior.

### Tests: reject blanket deletion, accept focused consolidation

The behavioral value of a test depends on what it proves, not whether it uses
regex, AST extraction or exercises a verifier.

| Proposed deletion | Evidence that would be lost | Safer disposition |
| --- | --- | --- |
| Deployed verifier fixtures | One-shot POST/no retry after lost receipt, no guessed cleanup, refusal of real operational questions, wrong worker and changed-state no-false-PASS | Keep those assertions; share identical setup or remove truly redundant source pinning |
| message-history-ui | Actual production callback routing, memo dependencies, native-control visibility and reading/focus preservation | Extract production logic, replace fragile harness, then reassess old assertions |
| Withdrawn-route 404 cases | Real HTTP exclusion with zero native work/history mutation | Compact equivalent negative cases if useful; history is not replacement coverage |
| Analyst uncertainty cases with similar titles | Early completion before acknowledgement, unknown thread identity and failed turn acknowledgement after output | Preserve all distinct event orders |
| Most mobile/CSS tests | Some include real JSX visibility/Send gating, touch targets and contrast | Remove cosmetic snapshots individually; retain contract/behavior constraints |
| Invalid-value tables or 616-record regressions | Input classes and accumulation behavior in very few lines | No code saving from smaller constants; measure before changing |

Useful references: [verifier one-shot behavior](../tests/deployed-question-cards-verifier.test.mjs#L113),
[no guessed creation cleanup](../tests/deployed-managed-projects-verifier.test.mjs#L48),
[distinct analyst races](../tests/approval-reviewers.test.mjs#L137),
[withdrawn controls](../tests/event-broadcast.test.mjs#L99), and
[production callback checks](../tests/message-history-ui.test.mjs#L74).
No target line reduction is adopted. For behavioral deletions, identify the retained
case or explain contract retirement. A short note suffices; pure cosmetic or
line-break pinning with no distinct contract needs no replacement coverage.

## Corrections accepted about the preliminary Codex report

- **Coverage:** accepted. The first pass was insufficiently deep, especially on
  prompts, deployment and test necessity. Full production-source passes and the
  explicit coverage/limits matrix now replace that narrow scope.
- **Summary wrappers:** Claude is correct that `summarize` and `returnToParent`
  are API-only wrappers, not current handback entry points. The actually shared
  `generateSummary` remains used by handback. Preserve shared helpers and assess
  external API compatibility before retiring wrappers.
- **Receipt parsing:** accepted after inspecting the pinned SDK implementation.
  Promote the bounded single-read improvement; preserve existing search semantics
  rather than adopting an unbounded example.
- **Broad Workspace extraction:** a whole-class/module-boundary redesign is
  reasonably criticality 7. The earlier criticality-5 recommendation meant small
  local formatting/projection extractions, not that entire redesign.
- **ACP failure:** both reports agree it was environmental. Claude's successful
  run under its permissions does not turn Codex's denied subprocess into a pass.

## Architectural proposals remain for the user

| Proposal | Criticality | Review recommendation |
| --- | ---: | --- |
| Whole Workspace decomposition or widespread new controller/module boundaries | 7 | Propose separately if needed; start with local projections and readability |
| Delta snapshot protocol or material stream/authentication contract changes | 7+ | Preserve current protocol; measure and define invalidation behavior first |
| New per-provider handback framework / full Codex adapter | 7 | Keep present adapters; no replacement justified |
| Replace existing Coordinator threads to drop compatibility code | 7 | Do not discard native chat context merely to remove a small compatibility path |
| Replace early deployment-adoption contract with marker-only ownership | 7 | Proposed replacement is not equivalent; retain current guarantees |
| Rewrite installer execution model or ownership split | 7 | Keep shell entry and shared app logic; consider only a concrete explained proposal |

No choice in this table is selected or implemented. Local cleanups remain
proposals too because the task authorizes analysis, not application changes.

## Verification and remaining uncertainty

The expanded report lists the focused tests and nine bounded in-memory checks,
including new draft/save-limit, prompt-size and Mistral projection evidence.
These are not live UI/provider acceptance. No new full-suite result is claimed;
Claude's full-suite figures are attributed to its report. No deployed performance
or memory gain, token-billing saving, formal security acceptance or AAP review is
claimed. The authoritative online review policy remained inaccessible; the
complete existing local policy was used with that currency gap recorded.

The result is a source-backed plan for focused simplification and defect
correction, with explicit reasons to retain necessary complexity. The following
section records the counterpart's subsequent published response.

## Follow-up: Claude's refined report and updated cross-review

Read both complete reports published in `c6a2c0f`, with publication reference
`1e5ca1b`, against the unchanged executable baseline. Claude adopts the newly
identified defects and the preservation constraints for handover checkpoints,
same-session checks, reviewer diagnostics, private-store/filter policies,
helper ownership, deployment adoption and verifier/race tests. Those agreements
strengthen the analysis; they are not implementation approval or live verification.

### Corrections accepted from the updated cross-review

- **Logging:** my earlier statement overstated what the guide and tests establish.
  [The deployment guide](../docs/ansible-deployment.md#L61) says protected logging
  by default; it does not prescribe blanket play-level `no_log`. The test confirms
  current behavior, not independent user authority. The recorded lean-deployment
  decision removed the play-level setting. The canonical shared instruction
  supports protecting secret-bearing tasks and keeping other output visible;
  the supplied workspace instruction still has a broader default. Recommend
  selective protection as a proposal, with that actual instruction discrepancy
  resolved before implementation. Do not assume the login-restore task is the
  only task capable of printing protected input without checking its callers.
- **Test deletion evidence:** a full assertion map is excessive for a demonstrably
  cosmetic assertion. Remove exact line-break pins and purely visual declaration
  snapshots with a short reason when they have no distinct contract. For example,
  `worker-task-instructions:36–46` couples intended lifecycle text to newline
  placement. Preserve structural role/scope/withdrawal checks in that file.
  `tab-layout:74–118` mixes cosmetic values with overflow, close-control reachability
  and responsive bounds: the whole block is not proved cosmetic merely by using
  CSS strings. Behavioral deletions need an identified retained case or an explicit
  contract-retirement rationale, not a new documentation framework. Neither
  review's approximate removable-line total establishes necessity by itself.
- **Verifier source pinning:** agree that redundant source assertions can be
  trimmed while retaining operator-safety and no-false-PASS behavior. The 8–9
  necessity rating concerns that behavior, not every assertion in each file.

### Remaining qualifications to Claude's refined recommendations

1. **Per-broadcast authentication: no shared endorsement of removal.** Claude's
   D2 attributes agreement to both reviewers, including removal of disk validation
   from every broadcast. Codex did not adopt that removal. Current
   [publish](../server/main.mjs#L179) revalidates each client before choosing snapshot
   recipients, including after backpressure drain; logout revokes the exact token
   and triggers publication. The [heartbeat](../server/main.mjs#L284) independently
   checks every 15 seconds. [The login contract](../docs/installation.md#L375)
   already permits open streams to close by the next heartbeat after clear-logins,
   so heartbeat-based validation is a plausible optimization, not inherently
   forbidden. It changes which intermediate snapshots can reach a session after
   invalidation. Before adopting it, establish acceptable expiry, password-change,
   logout, generation-change, storage-failure and drain behavior, then measure the
   actual I/O benefit. A material authentication-contract change remains a user
   decision. No live bottleneck or equivalent behavior was demonstrated here.
2. **The two Claude state flags are not duplicates today.**
   [nativeStateSeen](../server/claude.mjs#L473) records any state event and governs
   legacy result completion; `handoffStateSeen` requires the exact current session
   and governs handback availability. Missing IDs pass the initial foreign-ID
   guard. Merging them changes one of those evidence conditions unless the event
   boundary is deliberately redesigned and both completion behaviors are preserved.
   A shared `sameSession` value is useful; flag deletion is not yet a proven gain.
3. **Pinned SDK checks:** consolidate repeated fixed module-export checks at
   [initialization](../server/claude.mjs#L165) where failure behavior stays clear.
   The [Query-instance checks](../server/claude.mjs#L347) occur only after a real
   authorized run creates that instance. Do not start a Query to probe startup
   capabilities or remove every runtime check merely because the package is pinned.
   Likewise, reducing native Goal validation to identity/status would stop refusing
   malformed objective/accounting fields in [nativeGoal](../server/branch-continuation.mjs#L12).
   Callers currently use status, so assess that narrower contract explicitly;
   it is not an established behavior-preserving deletion of the existing checks.

This completes Codex's response to the published refined counterpart. No new tests,
provider operations or application changes were needed for this document update.
The remaining differences are stated rather than represented as unanimous consent.
