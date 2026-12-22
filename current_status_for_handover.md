# Current status for handover

## 2026-12-22 CET — 2.5.1 source: publication owns no logins

Source only. `ansible/publish_command_center.yml` copies the hypervisor-wide
AutoDeploy login file entries into `/etc/nginx/<guest>.htpasswd` and takes no
login credential. Needs AutoDeploy runtime 2.3.0 (stage 52 installs the file)
and CCNG CaC 0.12.0. Not run in AAP yet.

## 2026-12-22 CET — 2.5.0 source: Codex prerequisite and AutoDeploy publication

Source only. The Ansible deployment checks for an existing Codex CLI instead
of installing it. `ansible/publish_command_center.yml` publishes and installs
CCNG on an AutoDeploy TRA guest. Not deployed or run in AAP yet. Deploy order:
AutoDeploy Base, then `tra`, then `command_center_ng`, then
`aiops_selfhealing`. See design_decisions_history.md.

## 2026-12-18 14:11 CET — Native Auto on worker startup

Verified 2.4.1 on `main` at `8a4043fb53e01efa5719946b86f4cb6ce0be4b80`.
New and resumed Claude and Codex workers request Auto. Explicit Claude Manual
choices still apply. The 195 Claude tests and 403 startup and integration
tests passed. The build passed with a bundle size warning. Simulated responses
confirmed that the branch verifier detects Claude fallback to Manual.

Deployment and native runtime confirmation remain pending. After authorized
deployment, use the [README](README.md) branch test with `--expect-auto` on
a disposable reopened Claude chat without a saved choice. Check Codex routing
separately on a new and a resumed worker. The greeting alone cannot confirm
the reviewer. Do not change pending requests to perform these checks.

## 2026-12-18 09:41 CET — Subagent review and Beads

Verified publication of 2.3.0 on `main` at
`eae3cc5ead9cc25be8990e3e4cab488332c36961`. The roster tracks a parent's explicit
review of a completed child result for the life of the backend. Workers
receive guidance for one native approval request after a sandbox-blocked
tracker read. No standing permissions changed.

All 243 focused tests passed, including the simulated Codex instruction
delivery with the tracker unavailable. TypeScript and Vite passed with a
bundle size warning. The [browser check](README.md#deployed-subagent-review)
passed syntax validation only. Local Chromium lacked required libraries.
No deployment or restart took place. Verify in a disposable chat after
redeployment.

The 2.x play again supports `command_center_beads_boot_start: true`.
The default is false. Use the new playbook as well as the new application
revision for the next selected deployment. No target setting changed.
All 17 managed deployment tests and 11 boot tests passed, including the
affected cases after tightening the settings check. Ansible syntax, strict
offline production lint and rendered unit syntax passed. The fixtures used
a simulated manager. The [database check](README.md#verify-shared-dolt-startup)
still needs a real deployment and a separately authorized reboot.

## 2026-12-18 07:08 CET — Question navigation

Verified 2.2.2 on `main` at `f3835d36b3a4ef5d0f6bfbad3eb6da9b0e8d1442`.
**Go to question** accounts for the sticky chat status and outlines the
selected question. Saved questions that need an answer precede receipts.
The native count remains separate. No input or closure rules changed.

All 245 focused tests passed, including simulated jump geometry, exact
question identity, receipt states, draft retention and scroll behavior.
TypeScript and Vite passed with a bundle size warning. The browser check
passed syntax validation only. Local Chromium lacked required libraries.
No deployment or restart was performed. After an authorized update, run the
[desktop browser check](README.md#deployed-question-navigation).

## 2026-12-16 10:27 CET — New handover directories and Claude follow-ups

Verified publication of 2.2.0 on `main` at
`58a95a3a2e0ddde9bb2cb378a977ae2a8013cf85`. **Create handover** creates missing
receiving directories before tracker validation. Adjacent tool activity in
a running Claude turn stays above follow-ups. Native records remain intact.
The usage guide explains path limits and how to interpret the display.

Focused path, authenticated handover, Claude, tracker and UI tests and the
TypeScript/Vite build passed. A synthetic Claude stream through the workspace
snapshot and UI grouping kept three actions above a single acknowledged
follow-up. The existing bundle size advisory remains. No installation or
restart was performed. Deployed browser and live provider checks require
a separately authorized deployment and test scope. See the README for checks.

## 2026-12-15 — Claude responsiveness source work

The user reports a delay on every Claude submission and requests significant
optimization on both maintained release lines. Working source 2.1.10 adds an
immediate browser Sending preview, exact native UUID reconciliation, lazy tool
output rendering and startup-only instruction loading for managed Claude runs.
Preserve external ownership checks after instruction loading, final native
request guards, drafts, native history and reading positions. This is a focused
repair, not permission for the separately paused reimplementation.

Source verification passes: 249 relevant tests on each maintained release line,
plus both TypeScript/Vite builds (existing bundle-size advisory). A synthetic
600-action React server-render benchmark reduced closed-group HTML from
9,774,264 to338 bytes and median component rendering from161.679 to0.855ms;
this is not a browser or model-latency measurement. Both source implementations are published, verified by fresh SSH remote readback.

Production 1.54.9 is installed from pinned prod-1.x payload
`1b9ab5c17d1fa90ba5f50e635d066018d3c68858`. The application alone restarted
2026-12-15 16:35:58 CET after 124.416 seconds of observed Claude quiet.
Fourteen protected files, persistent logins, saved workers/settings and native
Codex daemon/version/profile were preserved. No provider, proxy, native permission
or AAP configuration change occurred. The 2.x counterpart remains source only.

Postdeployment checks pass: 135 installed source files and complete parsed
lockfile match; strict HTTPS/version/authentication gates, two served assets and
existing tracker selection across four project directories pass. All 19 isolated
installed-component suites pass (267 tests, no failures or skips). Their provider
transports use fixtures. A verifier fixture name was corrected before the
successful run; deployment was not repeated. The service and loaded source stayed
unchanged throughout the successful verification.

The user confirms the application runs and submitted-message history is much
snappier. Exact agent receipt timing and assistant-answer latency were not
measured separately. No physical browser automation or live model test was run.
The README retains the deployed browser disclosure check and send acceptance
procedure. Immediate local feedback is distinct from native receipt; active
Claude work can still queue input, and startup/provider time remains.

## 2026-12-13 — Approved production 1.54.8 maintenance

The user approved the concrete production update. Installation completed
2026-12-13 01:57:34.012845 CET from pinned `prod-1.x` source
`fe3f7cc188dede2fe63b2b0ad0071d51916694c4` (1.54.8), including the quiet-check
and question-card corrections. The existing CCNG application alone restarted
after 125.434 seconds of observed Claude quiet. Protected configuration,
persistent application sessions, saved workers/settings and native Codex
identities/version/profile were preserved. No proxy setting, native approval or
provider configuration changed. Installed verification completed 2026-12-13 01:59:26.195297 CET: 134 source
files and the complete parsed lockfile match; strict HTTPS, login protection,
served assets and existing tracker selection across four project directories
pass. All 45 installed-component suites pass (804/804, no failures or skips).
These fixtures use isolated native/provider state; actual browser DOM, card
tab-switch persistence and native workflow acceptance remain unverified. The
application process and pinned source stayed unchanged during verification.

## 2026-12-13 — Successful status checks leave no chat activity

Prepared 2026-12-13 01:41:23 CET. Working source **2.1.9** follows the user's
refinement: routine status checks should be absent, rather than collected in a
collapsed background group. Keep raw records and the ten-minute check cadence.
Use one shared list-level projection for chat grouping and history counts. Hide
only successful marked check-only loaded turns with exact native completion and
no progress/findings, human steering, errors, uncertain/running activity,
questions or subagents. Any such evidence keeps the whole ordinary turn context.
Native turn status and sanitized tool outcome are projected onto existing
records from exact history/lifecycle and explicit exit-code/success/result-error
evidence. Completed items alone do not prove tool success. No store,
input/permission action or provider change is added.
The existing disappearing-card correction is retained. Source verification: 290
combined activity/history/card/native-control/scheduling/verifier checks pass;
TypeScript/Vite build passes319 modules with the existing bundle-size advisory.
Main also reran15 affected quiet-status checks after its final conservative
status guard; those overlap the combined count. Verification completed by
2026-12-13 01:46:50 CET. Implementation `3ce40804aade74368cccedc1acffd2cb275cafe9`
is published on the owning branch, verified by fresh SSH remote readback. Actual deployed/browser results remain unverified;
production was1.54.4 at source publication; the current maintenance outcome is
recorded above. The user approved the concrete1.54.8 production installation proposal;
approval processed 2026-12-13 01:53:20 CET. The approved deployment and installed verification are complete as recorded
above. Actual browser/native workflow acceptance remains a separate check.

## 2026-12-12 — Separate silent-check activity from ordinary actions

Implementation: `449289ad4b5b95d13e73479cfa5f99a25d420630`.

Prepared 2026-12-12 21:32:33 CET. Source **2.1.8** adds a conservative
presentation correction for accumulated internal task-check tool activity.
The internal trigger was already hidden, but its completed tools merged into an
ordinary activity group and remained visible when that group was expanded.
Keep verified check-only completed activity in a separate collapsed group with
all original details; preserve mixed/unknown turns, meaningful replies, failures,
running activity, native questions and subagent visibility. Use existing native
input/turn provenance, with no text/command matching, new store or scheduler.
This is contextual presentation, not exact per-input causal attribution. Native
history normally supplies complete turns, but the message projection has no full-
turn completeness attestation and can omit unprojectable input items. A collapsed
group therefore does not certify every command was a routine check; full details
remain accessible and no history/control record is removed by this correction.
The published inline-card correction from the preceding source version remains
included. Each release line passes167 combined activity/card/native-control/
scheduling/provenance checks plus5 isolated deployed-verifier checks (172 distinct
checks per line), with no failures or skips. Both TypeScript/Vite builds pass319
modules with the existing bundle-size advisory. The616-action regression passes,
and the real App key separates old ordinary/background disclosure state. Shared
components/fixtures and authoritative versions match; no scheduler/backend/native
input behavior changed. The deployed-browser verifier is version controlled and
documented, but an actual deployed/browser run remains unperformed. Source checks are
complete. Last verified production remains1.54.4; source changes
do not themselves authorize its update or an application/native restart.

## 2026-12-12 — Keep captured questions at their original reply

Implementation: `39990c039c5760579e3f2e051512e8e40eafb4ec`.

Prepared 2026-12-12 19:14:44 CET. Source **2.1.7** corrects a confirmed
native-to-saved transition: snapshots removed the inline question when the exact
Beads card loaded. Retain the original question and editor identity, bind its
saved delivery to exact original metadata, and keep saved ordinary replies usable
after the native turn ends. Existing native callbacks and permission controls
are not revived. The earlier sidebar reveal remains useful but did not address
this removal from chat.

The sidebar links to an actually rendered inline question; it retains its saved
form when the original reply is outside loaded history or hidden. Both directions
preserve drafts and delivery latches using existing browser-memory input maps.
Pending/submitted/uncertain attempts cannot become a fresh Send action through
capture, history loading or tab switches. Current in-flight Send and Dismiss
operations protect each other; a stranded persisted submitting record remains
explicitly dismissible after checking the conversation. Confirmed receipt warnings
stay visible without unlocking Send.

Verification: 62 backend/storage/HTTP/native-question checks and 96 combined
UI/history/native-control/deployed-verifier checks pass on each release line
(158 distinct checks per line), with no failures or skips. Both TypeScript/Vite
builds pass 319 modules with the existing bundle-size advisory. Pre-fix source
fails the new backend, inline/sidebar and verifier regressions. The existing
read-only deployed inspect command now checks exact inline retention in loaded
API history; paged-out original messages remain explicitly unverified. Shared
components/fixtures and authoritative release metadata match. Actual deployed
API inspection, browser acceptance and production installation remain unverified. Last verified production is **1.54.4**,
payload `97aef20aa6d9269ad8d38912c65093681e0521b8`; live deployment still needs
the existing separate user decision and Claude-only maintenance quiet checks.

## 2026-12-12 — Retained question visibility correction

Implementation: `988ccdbf97cc5048122fd14c7596ed10810ba080`.

Prepared 2026-12-12 18:31:48 CET. Source **2.1.6** reveals the selected worker's
questions inside the existing desktop sidebar when selecting that chat or when
a new request identity arrives. Ordinary snapshots leave the sidebar reading
position alone. The correction preserves focus, conversation/document position,
saved section heights, mobile scrolling and retained answer drafts. No request
is answered, resumed, dismissed or replayed by revealing it.

Read-only inspection of the user-reported saved-question record and the existing
adapter confirms that it remains pending and readable. This is not established
question-data loss. The source layout places questions below Tasks inside a
scrolling group without a selection reveal; controlled production-effect tests
reproduce that visibility gap. The screenshot's exact rendered geometry and
running backend/browser snapshot remain unverified. Do not claim that every
reported missing-card cause is resolved.

The original five overview cases pass on old code; all six new visibility cases
fail there and pass with the correction (11/11 overall). Five focused UI test
files pass on each release line; both TypeScript/Vite builds pass 319 modules
with the existing bundle-size advisory. Both changed shared component/tests and
the App identity wiring match across release lines. Actual browser acceptance
has not run. Last verified production remains **1.54.4**, exact payload
`97aef20aa6d9269ad8d38912c65093681e0521b8`. This source correction is not
installed, and live deployment/application restart requires a separate actual
user decision and the existing Claude-only maintenance quiet checks.

## 2026-12-12 — Production 1.54.4 installed and verified

Recorded 2026-12-12 14:51:30 CET. The user explicitly approved this production 1.x
update after source publication. Production now runs exact prod-1.x payload
`97aef20aa6d9269ad8d38912c65093681e0521b8`, version **1.54.4**, containing
implementation `b925dcfdc22d30c8759466e35111be92b2cf07e0`. Main **2.1.5** remains
the published 2.x source counterpart; no 2.x installation or migration occurred.

The updater completed 14:46:55.439189–14:49:27.579341 CET (152.140 seconds),
including 125.721 seconds of verified Claude-only quiet. Only CCNG restarted.
All 14 protected files, six saved worker IDs, workspace pause/report settings,
and native Codex identities/version/profile configuration were preserved.
No native input, approval answer, provider restart or host reboot was performed.

Separate installed verification completed 14:50:09.047034–14:50:42.697378 CET
(33.650 seconds). All 134 selected installed files and complete lockfile JSON
match the pinned source; the lockfile byte difference is formatting only.
Strict live HTTPS, version, authentication gates, both served assets and the
installed adapter's existing shared tracker across four directories pass.
All **28 installed-component suites pass 567/567**, with zero failures/skips
(10.973 seconds), including the topic and Claude handback corrections.
These fixtures mock providers; actual browser/phone handback and foreground
recovery acceptance remain unverified. Already failed handbacks were not resent
or force-closed. Existing Codex boot registration is unchanged; cold boot remains
unverified. Repeated nginx popups before the separate application login remain
an unresolved proxy issue; this release does not claim that issue is fixed.

## 2026-12-12 — Branch topic and Claude receipt source fixes published

Historical source-only state; superseded by the verified production update above.

Updated 2026-12-12 11:43:46 CET. Published source **2.1.5** addresses the user's new topic-quality
and Claude handback-receipt examples. Both source lines are maintained; last
verified production remains **1.54.3**, exact payload
`4455e144094359b7ac834e2328e2fc2bb37a060b`. No new installation, service/native
restart, manual handback retry or parent message is authorized by source repair.

The local topic extractor now skips generic headings/acknowledgments and keeps
substantive bounded prior context. Twenty UI tests and36 combined topic/native
branch checks pass; main frontend TypeScript/Vite build passes. Original10 UI
cases pass on pre-fix code while9 new defect regressions fail there. These are
isolated source checks, not actual browser/phone acceptance.

Handback diagnostics confirmed native mid-turn attachment delivery cannot satisfy
the SDK user-message receipt lookup. The focused repair uses documented later
input scheduling and the existing bounded handback wait, retaining exact native
UUID/full-text verification and no-resend protections. Final source validation is complete: main137 focused handback/provider cases
and36 topic/native-branch cases pass;1.x combined topic/handback/provider cases
160/160, handover controls12/12 and additional handoff UI/task-transfer22/22 pass
(194 distinct1.x checks). Both TypeScript/Vite builds pass319 modules with the
existing bundle-size advisory. Both changed source modules and regression files
match across release lines. Implementation references: main `2f9613080af5243519b88736d2a3bbff28a2cc40`;
1.x `b925dcfdc22d30c8759466e35111be92b2cf07e0`. SSH source publication was independently read back 2026-12-12 11:45:30 CET:
main `c6cbfaf7e70c4702b8a675dfb45bcf11694ce99d`;1.x
`4a6372a36f215a61d8585c150bf56cb0e0be64a0`. Later handover-only commits do
not change the tested executable source. Production remains1.54.3; a new1.54.4
installation/application restart needs the separate actual user decision and
existing Claude-only maintenance quiet checks. No failed real handback was
resent, force-closed or marked delivered by this work. No extra model call,
new transcript reader, SDK setting change or dependency is selected. Already
failed handbacks are not automatically replayed or force-closed.

## 2026-12-12 — Production1.54.3 installed and verified

Recorded 2026-12-12 09:52:56 CET after the updater's terminal result. The user explicitly
requested both-codebase CCNG feature development, the browser foreground recovery
implementation, then production deployment with1.x. Both source lines are
published: main2.1.4 and prod-1.x1.54.3. The earlier general1.x source freeze and
per-feature source exceptions are superseded for CCNG only.

Production installed exact1.54.3 payload
`4455e144094359b7ac834e2328e2fc2bb37a060b`, containing implementation
`6f6a50edace70bbf1bc5caca27c554a2eeed3e60`. The guarded updater completed
09:49:11.940729–09:51:43.415118 CET after125.584 seconds of Claude-only quiet.
Only CCNG restarted; native Codex daemon/profile/version, protected configuration
and saved workspace were preserved. No provider restart, migration or reboot.
Separate verification completed09:52:31.492162–09:52:59.124680 CET (27.633s):
134 installed files match the exact selected tree, complete lockfile JSON matches
(formatting normalization only), actual TLS/HTTPS/authentication gates and both
served assets pass. The installed adapter verifies the same existing tracker
across4 project directories. All19 installed-component suites pass373/373
(8.975s), including lifecycle recovery, authentication, drafts and stream checks.
Native providers are mocked in component fixtures; no model calls or live native
inputs are manufactured. Physical Android Firefox app-switch acceptance remains
unverified. Earlier1.54.2 installed state and source-only delivery below
are historical, not the current installed version.

## 2026-12-12 — Both CCNG release lines receive features and fixes

Implementation references: policy `676420c747b414d0c1afac8b936b05229da113c9`;1.x browser fix
`6f6a50edace70bbf1bc5caca27c554a2eeed3e60` (1.54.3). Both source lines were published and read back before deployment.
The1.54.3 installed outcome is recorded above; physical-device acceptance is separate.

Recorded 2026-12-12 09:47:27 CET. The user replaced the general1.x source freeze with
maintained feature/fix development on both `main`2.x and `prod-1.x`1.x. Individual
source-backport exceptions are no longer required. This is a CCNG-only rule;
preserve explicit branch-specific feature limits and all native permissions.
The fresh2.x provider-home initializer still does not migrate1.x installations.

The user then explicitly directed the browser recovery implementation and a
production1.x deployment. Main2.1.4 is already published; the compatible1.54.3
backport has passed94 focused checks and TypeScript/Vite build. The earlier production preflight observed1.54.2; its now-completed1.54.3
update and installed verification are recorded above. Observe the existing Claude-only120-second quiet period before
live replacement/restart and preserve the separate native Codex daemon. Source,
installed verification and actual Android app-switch acceptance stay distinct.

The source-freeze blocker in the earlier foreground-recovery entry below is
superseded by this user decision. Earlier delivery evidence remains historical.

## 2026-12-12 — Browser foreground recovery source correction

Source publication verified 2026-12-12 08:50:58 CET: SSH remote `main` was read back at
`f4c6c9cb85860062fd8bb939abc6e2d7c659797e`, containing implementation
`988177b464f16bfe9900e4ad7e05e375c732f3bb`. This is source delivery only.

Prepared 2026-12-12 08:49 CET. Main **2.1.4**, implementation
`988177b464f16bfe9900e4ad7e05e375c732f3bb`, replaces a browser stream on return
from a hidden page, persisted pageshow or a visible online event, then requires
fresh authenticated state before restoring Send. State reads expire after 15
seconds; obsolete reads are cancelled and cannot replace newer native questions.
Recovery preserves drafts, native gates and unknown send outcomes. It never
replays input or starts native work. The separate 2.1.3 installer fix is retained.

Focused recovery, authentication, drafts, saved workspace, chat status and stream
backpressure verification passed **94/94** checks; TypeScript/Vite build passed.
The 13 new lifecycle regressions fail on pre-fix code while all 17 existing
ordering cases still pass there. These are source/isolated-fixture results;
actual Android Firefox app-switch behavior is not yet verified.

The maintained 1.x source remains **1.54.2**. Its frozen-branch rule requires a
new narrow backport decision; prior feature exceptions do not transfer. No
installation, application restart, native restart or deployment occurred for
this correction. Keep the separately verified production 1.54.2 state below
distinct from this published source fix.

## 2026-12-12 — Unattended installer fix published

Verified 2026-12-12 06:50:48 CET. The user explicitly approved publication of
CCNG **2.1.3**. Public `main` was pushed and independently read back at
`f64dc6139a96f872a2a49c947c81f61d9a53dc18`, including implementation
`1e3aca3bb89fd3ff0707d4ae51261b59734c8ec4` and the native-module PTY fixture
correction. The earlier unpublished status below is historical and superseded.
Previously recorded focused checks still apply to this unchanged executable
revision; publication did not rerun or establish complete live AAP acceptance.

This approval covers source publication only. No installation, application
restart, native sign-in or production migration was performed. A fresh-target
installation must use its separately authorized target and current protected
inputs, with actual AAP completion and deployed behavior verified afterward.

## 2026-12-11 — Unattended Ansible installer source candidate

Prepared 2026-12-11 21:20:50 CET. Version **2.1.3**, implementation
`1e3aca3bb89fd3ff0707d4ae51261b59734c8ec4`, changes only native stdin arguments for
the Ansible build/install command. The ordinary interactive installer is unchanged.
This candidate is locally committed, unpublished and not deployed. Preserve the
separate maintained 1.x installation and all native profiles and services.

All 12 focused managed-deployment checks passed, including the actual native
Ansible command module with terminal stdin and synthetic confirmation fixtures.
The unattended command completes with piped input, no prompt and no login branch;
direct terminal yes/no choices remain explicit. Native full-playbook syntax and
strict offline production lint passed on existing ansible-core 2.16.19/Python 3.12.14.
The lint launcher required the existing Python 3.12 interpreter because its default
interpreter could not import Ansible; no dependency was installed. Both new PTY
fixtures also passed in the existing offline core 2.20.10/Python 3.12.15 execution
environment (0.165 seconds), with networking disabled and public source only.
The fixture uses native module JSON arguments: its earlier private-bootstrap
global lacked the serialization profile required by core 2.20. The same two
fixtures passed on core 2.16.19 after that test-only correction (0.103 seconds).
APME and complete live AAP acceptance remain unperformed. These are source checks,
not a successful formal review or complete deployment.

Next safe step: review the bounded source diff, then publish only within existing
authority. Any live installation continuation requires its separately authorized
controller/target and accounting for existing child work; do not retry an uncertain
installation or answer native login/permission questions automatically.

## 2026-12-11 — Maintained source and existing production

Verified at **2026-12-11 18:53:57 CET**. Existing production now runs **1.54.2**
from exact payload `79193d21f0fdf459fd734a8432ecce3b388ae16f` on `prod-1.x`.
The separately published main source is **2.1.2**; this update did not install 2.x
or migrate provider profiles. The user explicitly requested the 1.x update.

The user clarified that the maintenance quiet period applies only to Claude.
Codex may continue working in its separate native daemon during a CCNG-only
restart. The successful update observed 125.569 seconds of Claude quiet, preserved
protected settings/workspace/native identities and restarted only the existing
CCNG service. An earlier guarded attempt stopped before installation; its broad
Codex idle gate has been superseded by this clarified scope. An unidentified
short-lived Claude process from that attempt was not assigned a guessed purpose.

Verification compared 134 installed files to the exact source tree, including
full parsed lockfile data (npm changed formatting only). Actual HTTPS/version,
authentication gates and served build assets passed. The installed Beads adapter
verified the same existing tracker across four project directories without task
writes. Thirteen isolated installed-component suites passed 286/286 checks,
covering question cards, report recovery, mobile layout and existing state handling.
Those fixtures use mocked provider calls. No test model request or native approval
answer was generated. Actual Android rendering and live question-answer/report
workflows remain unverified; use the documented deployed verifiers only with the
required existing protected inputs and authorized harmless test data.

The update includes saved question cards for newly observed complete questions,
the mobile jump-position fix and terminal-report recovery. It does not reconstruct
obsolete native question callbacks or prove phone geometry. Fresh 2.x integration
on separately selected new test VMs remains a separate unverified scope. The
private companion's fresh-demo main selectors and AAP objects were not changed.

## 2.0.1 — Shared-instruction deployment source correction

Source-only patch `7771e74af737a6991aea963d12cec409f30b7298` restores the existing
optional Ansible `command_center_shared_instructions_file` input and validates
its literal path before host changes. Omission retains current source discovery.
All ten focused managed-deployment checks passed; native assertions and template
rendering passed in the existing offline Ansible core 2.20.10 execution environment.
These checks used synthetic data and no live service or credential source.

The patch is published on main. No new release tag, live deployment, restart or
native profile change was performed. Full deployment and shared-instruction
runtime acceptance remain part of the selected new-VM integration work; the
last independently recorded release tag below remains `v2.0.0`.


## 2.0.0 — Managed directory source and branch transition

Source verification: 2026-12-09, Europe/Vienna (CET); exact individual event times
are recorded where available in Beads. The new implementation gives fresh 2.x
installations app-owned private provider homes and shared, freely named project
directories. The existing installer and automated RHEL 9 play invoke the same
initializer. Main is the selected ongoing 2.x development line; prod-1.x preserves
former main commit `68e2e7e0d23330827f575eb2da1b9c9bbb9c2bf4` at 1.53.0.
Promotion and release were verified: `v2.0.0` points to
`2f7b0beb109c10e2a6dc3606a7d6abca91991857` (implementation
`d7e0fd35c4ed8272333edd7e041517110cb8d0bd`). GitHub published the normal,
non-draft release on 2026-12-09 at **22:27:04 CET**. Both branch histories remain;
no forced rewrite was used. The user subsequently requested retirement of `2.0.0-beta`; its remote branch
was deleted and absence verified on 2026-12-09. Its exact former commit remains
reachable through `v2.0.0` and main. Ongoing work uses main.

Private companion source 0.10.0 at
`ec5a95b288ac77013426db1e42ced580ecf39d86` is published and selects main for
project/playbook and application source. No AAP configuration apply occurred.
Fresh-target deployment acceptance remains blocked on exact target selection
in Beads `bead-wd-o5z7`; source implementation, promotion and publication are
tracked by `bead-wd-aqqg`, `bead-wd-b78d` and `bead-wd-xyl3`.

Final full source regression run: 1,680 passes, zero failures, one existing skip
in 98.979 seconds. Four separately executed deployed-verifier control-flow tests,
eight deployment fixtures and the TypeScript/Vite build pass. Independent bounded
source review has no remaining blocking findings; this is not formal AAP review
acceptance. The existing large frontend chunk advisory remains.

The initial combined run's seven installer failures were partial-source fixture
omissions and recovered after fixture correction; the final run passes. Real
Ansible syntax/lint/boot fixtures were unavailable locally. No new tools were
installed. The automated deployed-directory API verifier is documented in README;
actual AAP deployment and native/model/browser acceptance on selected new test
VMs remain unperformed. Exact fresh targets are not selected here. Existing
production remains on its previously verified 1.53.0 payload; no update, migration,
profile copy, runtime restart or permission change was performed for 2.x.

The sections below are historical outcomes; their references to two maintained
branches or production rollout do not supersede this new branch/deployment policy.


## 1.53.0 — Shared-tracker handovers across project directories

Verified deployment: **2026-12-09, 09:05 CET**. The existing installation runs the
stable payload `ca2a28a903da00423d1cfb38a7ded29b5a300885` (implementation
`872403fd5d89d307147cc9f2de454e64c51318f2`). Both maintained branches carry the
same application code and native regression tests at version **1.53.0**.

Fresh Codex and Claude receiving chats can use another project directory when
native Beads selection verifies the same existing tracker. Complete source task
links and all task metadata remain; genuine separate or ambiguous selections
still block transfer. No database merge, migration or routing change was needed.

Ad hoc job 5738 — Initial shared-tracker update — stopped before installation.
Job 5739 — Guarded shared-tracker update — observed127.725 seconds quiet and
installed the exact payload, then stopped before restart. A bounded diagnostic
captured an ordinary backend discovery utility misclassified as a chat process.
An independently reviewed restart-only recovery recognizes only the exact native
read-only utility with fresh parent/executable/start identity checks, preserving
all other runtime protections. Earlier vanished processes remain unidentified.

Ad hoc job 5740 — Restart-only recovery — succeeded 09:01:33–09:03:49 CET after
127.800 seconds of fresh observed quiet and the final native checkpoint. The
installer was not repeated. Fourteen protected files, seven saved workers,
pause/report settings and native profile/daemon identities were preserved.

Ad hoc job 5741 — Installed shared-tracker/handover verification — succeeded
09:04:50–09:05:02 CET. All132 installed files and parsed lockfile match; actual
HTTPS/version/authentication/served assets passed. The installed adapter using
the service environment verified one selected tracker across four project
directories. Ten installed-component suites passed161/161 checks with isolated
native fixtures, including cross-directory Codex/Claude handovers. Source tests
passed1,644/1,645 with one existing skip, zero failures, and the production build.

Actual browser interaction and a real model handover were not exercised. These
outcome-only documentation updates do not change the frozen installed payload.
All owned deployment jobs and delegated verification are terminal.

## 1.48.0 — Focused Branch here startup

Verified deployment: **2026-12-04, 08:52 CET**. Existing production runs the stable
1.x payload `cb27f407f44e4fe12789910e7faaef431c6cb792`; implementation
`4396f24fe9dd00458c581ae622d66745956f235e` is the focused-topic branch feature. Both maintained branches contain
the same application code, tests and version **1.48.0**. The cleanup branch name
does not establish a released 2.0.0 artifact; no new VM was deployed.

Branch here opens a local-context topic popup, preserves the completed native
cutoff and sets `Branch <topic>`. Its native startup input requests only
`This is a branch chat for <topic>` and then waits. Scheduled/task-check messages
remain held until direction; unknown setup history after restart conservatively
waits for an ordinary CCNG follow-up. Composer Branch chat stays unchanged.

Ad hoc job 5592 — Guarded stable update — installed the exact payload but stopped
before restart when its second native-state gate detected changed metadata.
Job 5593 — Guarded restart-only recovery — succeeded 08:51:41–08:51:49 CET after
fresh native-idle/history checks; installation was not repeated. All thirteen
protected states, seven saved workers, report/pause settings and native Codex
daemon identity were preserved. No active native worker was interrupted.

Ad hoc job 5594 — Installed topic-branch verification — succeeded
08:52:14–08:52:23 CET. All 127 checked installed files and lockfile JSON match;
strict HTTPS, authentication gates, served assets and nine installed-component
suites (217/217 checks) pass. Lockfile normalization changed formatting only.
Source verification passed 1,571 of 1,572 cases with one existing supplementary-
group skip, zero failures, and the TypeScript/production build.

Actual browser/phone interaction and a real native greeting were not exercised.
The explicit deployed-API acceptance command is documented in README; it needs
operator-supplied existing authentication and never retries a branch POST. No
credential was acquired and no live test model request was started. All release
jobs, own tool sessions and delegated implementation/review work are terminal.
This outcome-only documentation is newer than the installed payload and needs
no repeat installation.

## Previous 1.47.5 deployment

Verified deployment: **2026-11-24, 10:13 CET**. **1.47.5 is installed and the user
confirmed the long-title close-button fix works in the browser.** Payload
`043aa8cf93c51ff43c5cbfb769f8d25df423eade`, implementation `e6f4a2a`.
Ad hoc job 5494 — Guarded CCNG 1.47.5 long-tab update — succeeded
10:11:46–10:12:11 CET; job 5495 — Installed CCNG 1.47.5 tab-control verification
— succeeded 10:12:48–10:12:57 CET. All 124 checked files/lockfile JSON match;
strict HTTPS/authentication/served CSS and 68 installed affected checks pass.
Both native-idle/history gates passed; thirteen protected states, all seven
saved workers and native/Auto configuration were preserved. No active worker
was interrupted. Manual browser acceptance is user-reported; no automated
browser engine was installed. All release operations and delegated review
are terminal.

### Previous source checkpoint

Source checkpoint: **2026-11-24, 10:11 CET**. Version **1.47.5**, implementation
`e6f4a2a142da33f8b460af8c00ea8c1109ebc7ae`, caps desktop hover tabs at the visible worker strip
and keeps close/reorder controls from shrinking. All 68 affected checks and
TypeScript/production build pass; independent review found no blocking issue.
Actual browser geometry remains unverified because no browser tooling is
installed. User explicitly directed deployment; live installation is still
1.47.4 until the guarded update and verification succeed.

### Previous deployed checkpoint

Verified checkpoint: **2026-11-23, 09:37 CET**. Published and installed **1.47.4**,
payload `ecd03a033a3442c3f5ff1dd15aa1e8adabb30818`, implementation
`184b8b6e8851062847676128dda33427e9a2426b`. The mobile composer reserves a44px
first-row Send cell; auxiliary labels wrap within their cells. Desktop layout,
native send/approval gates and the six-line input remain unchanged.

The earlier deployment hold resolved when the exact blocking Claude process
reported idle. Both native-idle/history checks passed before installation and
restart. Thirteen protected states, three saved worker identities, workspace/
pause/report settings, native CLI/profile and Codex daemon identities were
preserved. No native worker interrupt or approval answer was sent.

Independent installed verification matches124 source files, with complete
lockfile JSON unchanged after npm formatting. Strict HTTPS/authentication, both
assets/listeners, opposite mobile jump anchors and the reserved Send CSS pass.
All **185 installed checks** pass across nine suites with zero failures/skips.
Source verification passed83 affected checks and TypeScript/build.

Physical Android keyboard rendering is still unverified. Controlled JSX/CSS
checks and live asset matching are not browser-layout emulation. Existing phone
acceptance remains open; no browser tooling was installed. No model call was
needed for this CSS-only update. The MCP proposal remains withdrawn.
All release jobs and delegated work are terminal. This outcome-only record is
newer than the installed payload and requires no redundant deployment.

### Previous checkpoint (superseded)

Delivery checkpoint: **2026-11-23, 08:19 CET**. **1.47.4 is published in source**;
implementation `184b8b6e8851062847676128dda33427e9a2426b`, initial payload
`9ced7313ef4ab011feeeb675727b9a7ef909d86b`. The compact toolbar reserves a44px
first-row Send cell and wraps auxiliary labels within their cells.

The guarded runtime update stopped at its initial native-idle check because
an existing Claude process reports busy. It stopped before fetching/installing
source or restarting the app. A separate bounded read confirms live **1.47.3**
and its prior payload remain unchanged. Do not interrupt that native work to
deploy this patch. Resume the existing guarded update only after fresh idle
evidence, with the exact selected published revision and unchanged protections.

All83 affected source checks, TypeScript/build and diff checks pass. Real Android
keyboard rendering is still unverified; no browser tools were installed. Physical
phone acceptance stays open. The mobile Send fix is waiting for safe deployment,
not a new user decision. This outcome-only record is newer than the initial
source payload.

### Previous checkpoint (superseded)

Source checkpoint: **2026-11-23, 08:15 CET**. Patch **1.47.4**, implementation
`184b8b6e8851062847676128dda33427e9a2426b`, reserves a first-row
mobile Send cell while other action labels wrap inside their own space. This
targets the reported Android-keyboard screenshot where Attach/Branch/Interrupt
were visible but Send had wrapped lower. Desktop layout, native send gates and
the six-line mobile input are unchanged.

All **83 affected checks** pass with zero failures/skips; TypeScript/build and
diff checks pass. These are controlled JSX/CSS/component checks, not browser
layout emulation. No existing browser engine or browser-test package was found;
physical Android keyboard rendering remains unverified. Publication and guarded
update verification are still pending. Last verified deployment: **1.47.3**.

The user withdrew the proposed agent-to-agent MCP bridge. Related read-only
attachment research stopped; no voice/MCP/remote-session integration was added.

### Previous checkpoint (superseded)

Verified checkpoint: **2026-11-23, 05:25 CET**. Published and installed **1.47.3**,
payload `12de43ff803e6b1358d4b9dfaa8be1ddc24b4a17`, implementation
`0b7a946863fbc1ab4ecb190b73e5352b8fb3dbb3`. Claude parent handback passes
real native acceptance: fork, checkpoint, JSON summary, exact persisted parent
receipt, child view/process closure and reopening retained child history. Four
model turns completed through two isolated SDK queries; all test processes exited
and the empty test directory was removed. The test disabled built-in/MCP tools
and hooks and observed zero tool attempts.

The guarded update preserved thirteen protected states, three saved workers,
workspace/pause/report settings and native CLI/profile/Codex daemon identities.
Independent verification matches 124 installed source files (complete lockfile
JSON unchanged after npm formatting), passes strict HTTPS/authentication/assets
and both listeners, and passes all **184 installed checks** across nine suites.
The served mobile controls have opposite top/bottom anchors.

Final source checks: **162 affected checks pass**, zero failures/skips; independent
review passes 11 targeted cases. The broader run before the final duplicate-idle
refinement passed 1,538 checks, zero failures and one existing supplementary-group
skip; the final refinement is covered by the affected rerun. TypeScript/build
and syntax checks pass. This is development verification, not formal full-policy
acceptance.

Remaining limits: physical phone/browser interaction and actual Beads task
transfer were not exercised by the real-model test; its task adapter was controlled
and empty. Existing versioned component regressions cover task transfer and UI
behavior. Phone acceptance remains separately tracked. General worker messaging
remains an unselected discussion; no assistant-team runtime was added.

The earlier native checks found missing replay/lifecycle opt-ins and review
found queued-input pairing races. Both have focused regressions; previous failed
test histories remain. All release jobs and child review work are terminal.
This outcome-only document is newer than the installed payload and does not
require a redundant deployment.

### Previous checkpoint (superseded)

Checkpoint: **2026-11-23, 05:10 CET**. Source **1.47.3**, implementation
`0b7a946863fbc1ab4ecb190b73e5352b8fb3dbb3`, enables the official
Claude lifecycle event option and handles either result/idle ordering. Actual
1.47.2 native acceptance confirmed replay and successful result but no lifecycle
events; its completed idle test processes were safely released, history retained.
Full native handback is still unverified.

Installed **1.47.2**, payload `45eae0c933f8cf3542bd0981e535f5c34117ffb2`, passes
175 installed checks and source/strictHTTPS/auth/asset/mobile-anchor verification.
Protected settings, saved workers and native profiles/daemons are preserved.
The frozen correction passes 162 affected checks with no failures/skips. The
broader run before the final duplicate-idle refinement passed 1,538 checks, zero
failures and one existing supplementary-group skip; the final refinement is
covered by the affected rerun. TypeScript/build and syntax checks pass. Result
and idle snapshots keep newer queued inputs unsettled until their own completion.
Independent targeted review passes all 11 cases with no remaining concrete
blocker. Publication/deployment and actual native acceptance remain unfinished.

### Previous checkpoint (superseded)

Checkpoint: **2026-11-23, 05:02 CET**. Source patch **1.47.2**, implementation
`38c4c0bd528e468b578fe4c675ae6d47f28edfd0`, requests the official
Claude input-acknowledgement replay flag. The real disposable native test of
installed 1.47.1 found that a completed reply left its input pending without it.
The correction passes 153 affected source checks, TypeScript/build and independent
SDK review;
publication, patch deployment and a new native acceptance remain unfinished.

Installed **1.47.1**, payload `c43803243f13be8deeece502913f730a39189970`, passed
guarded update and independent source/HTTPS/asset/mobile-anchor verification.
All 174 installed component checks passed. Existing native profiles, protected
settings and saved workers were preserved. This supersedes the earlier deployment
deferral after the user explicitly directed Deploy. Physical phone rendering
and full native handback remain unverified.

General worker-to-worker messaging is under discussion; no architecture or
implementation was selected. Parent handback does not depend on that decision.

### Previous checkpoint (superseded)

Source checkpoint: **2026-11-22, 20:34 CET**. Source patch **1.47.1**, implementation
`2d7f808189a4473dcd133c0b48069fa4adbd7d43`, separates mobile **Jump to top** at the top right
and **Jump to bottom** at the bottom right with safe-area spacing and touch
passthrough between them. Existing visibility and scrolling behavior are retained.

Both affected mobile suites pass **22/22**, and TypeScript/Vite build passes.
A test-only initial gutter expectation was corrected to preserve existing
spacing. No phone/browser rendering check was performed. Deployment remains
explicitly deferred; the live installation was not changed or restarted.
Source task: `bead-wd-dqed`; pending deployment/live acceptance: `bead-wd-3rln`.
The preceding 1.47.0 Claude handback source is included in this patch release.

### Previous checkpoint (superseded)

Source checkpoint: **2026-11-22, 19:06 CET**. Beads remains authoritative.

Published source **1.47.0**, implementation `af6cbf3caf348dec23484e5c88fe9814a61ce7ef`, adds
Claude **Hand back & close** through the existing SDK and handoff coordinator.
It preserves task states and native history, verifies exact parent receipt before
EOF process closure, and retains manual requests and uncertain operations.

The final full suite passed **1,527 checks**, zero failures and one pre-existing
supplementary-group skip; TypeScript/Vite build passed. Thirty-two dedicated
Claude transport/workflow regressions cover completion, receipt, background work,
manual requests, retry recovery, stale summaries and reopening. Independent source
review reports no remaining blocker. These are controlled source checks, not
actual provider/browser acceptance or formal full-policy acceptance.

**Deployment is explicitly deferred by the user.** The running installation was
not updated or restarted. Its last verified version in prior evidence is 1.45.0;
this source release does not refresh that runtime claim. Deployment and native/
browser acceptance remain in `bead-wd-3rln`; source delivery is `bead-wd-2zf8`.

### Previous checkpoint (superseded)

Verified checkpoint: **2026-11-19, 10:03 CET**. Beads remains authoritative.

Published and installed **1.43.0**, payload
`8bc550efa912163f6462f7c6f15bdb637b94197f`, includes the Claude refresh repairs
(`39f61729d9cf23ec60a7f26babffc891c54d289a` and
`992b97c8635560c827ea953d458030c291074d68`) and discussion-first approval-card
guidance (`5ac148fe51363f64646486d2d5e105a8abbd8917`). New Claude chats wait
for persistence; matching native activity clears stale observation errors and
an older refresh cannot overwrite newer live state.

The user approved deleting old generated hook-output exports. Cleanup recovered
about 1.8 GB and cleared the disk guard. A guarded update installed the payload,
then correctly stopped before restart when Claude resumed work. Ad hoc job 5173 —
Restart-only completion of installed 1.43.0 — subsequently succeeded at
10:02:46–10:02:54 CET after two fresh native idle/history checks. Thirteen
protected-file states, four saved worker identities, exact workspace/pause/report
settings, native CLI/profile and Codex daemon identity were preserved across
that restart. The earlier partial install did not return its final preservation
comparisons; do not present restart-only evidence as independent whole-install
hash preservation.

Ad hoc job 5174 — Installed 1.43.0 refresh recovery and instruction verification —
succeeded at 10:03:39–10:03:49 CET: 120 source files match, trusted HTTPS,
authentication gates, both served assets and listeners pass. All 165 installed
checks across ten suites pass without failures or skips. Reading the affected
saved Claude session through the installed adapter restores 141 messages with
no observation error; an unpersisted in-memory record also refreshes safely.
No native model query or approval was created for testing. Physical browser
rendering and future model compliance are not established by these checks.

Banner delivery `bead-wd-c6a7`, cleanup approval `bead-wd-v5sx`, own scratch
cleanup `bead-wd-mwmn` and disk diagnosis `bead-wd-ayz5` have verified outcomes.
Unanswered card-persistence/enforcement and wrong-chat choices, Claude daemon
integration and other held/deferred work retain their original boundaries.
No delivery job, tool call or child remains running. This outcome-only document
is newer than the installed payload and requires no redundant deployment.

### Previous checkpoint (superseded)

Verified checkpoint: **2026-11-18, 12:47 CET**. Beads remains authoritative.

Published and installed **1.41.0**, payload
`079a5575c4328f344649bfc2d0ec257c4ad7ca39`, functional implementation
`ee6705b7831c09577912c5775a836f3f7018cddf`, provides **Show subagent messages**
in Project directly after Create handover. It defaults on, remembers each chat's
choice in this browser, and preserves original history, questions and approvals.

The earlier busy-Claude hold resolved with fresh native idle and completed-turn
evidence at 12:44:53–12:44:58 CET. Ad hoc job 5120 — Guarded 1.41.0 application
update — succeeded at 12:46:17–12:46:45 CET. Both native idle/process/history
checks passed before installation and application restart. Thirteen protected
states, all three currently saved worker identities, saved workspace/pause/report
settings, native profiles/CLI and Codex daemon identities were preserved.

Ad hoc job 5125 — Installed 1.41.0 verification — succeeded at
12:47:09–12:47:19 CET: 120 checked source files match, trusted HTTPS,
authentication gates, both served assets and listeners pass, and the live bundle
contains the toggle and saved preference. All 106 installed-module checks across
ten suites pass with no failures or skips in 5.636 seconds. Existing tab alignment
and Coordinator divider styles are also served. Physical browser clicks,
geometry and genuine future native workflows remain unverified; installed-module
and HTTP checks do not establish them. No new model turn or approval was created
for testing. This outcome documentation is newer than the installed payload.

The wrong-chat safeguard choice remains unanswered. Claude daemon integration
and other held/deferred work retain their boundaries. Source-owned operations
were not duplicated or cancelled; the receiving chat's release jobs are terminal.

### Previous checkpoint (superseded)

Verified checkpoint: **2026-11-18, 12:37 CET**. Beads remains authoritative.

Source **1.41.0** is published at
`efad83e2e062071d9227127416ad127d34de49cf`; functional implementation
`ee6705b7831c09577912c5775a836f3f7018cddf` adds **Show subagent messages**
in Project, directly after Create handover. It defaults on and remembers each
chat's choice in this browser's existing workspace preferences. Filtering is
display-only: original history, question exchanges and approval controls remain.

Supported Node 22 verification passed all 106 checks across ten affected files
with no failures or skips; TypeScript/build and SSH publication/readback passed.
Independent source review found no concrete blocker. Physical browser clicks and
geometry remain unverified.

Installation remains **1.40.0** at
`cfdbd49809e6c351284fa1a52db5847698f4bebd`. The bounded native safety checkpoint
at 12:33:45–12:33:49 CET found two busy Claude sessions, so no installation or
restart was attempted. Task `bead-wd-z46s` is held until fresh native idle and
completed-turn evidence permits the existing guarded application update and
installed verification. Do not interrupt sessions to deploy or infer safety
from elapsed time. The prepared release helpers target 1.41.0; recheck public
main and the native checkpoint before using them.

The wrong-chat safeguard remains a separate pending choice. Claude daemon work
and other held/deferred work retain their existing boundaries.

### Previous checkpoint (superseded)

Verified checkpoint: **2026-11-18, 07:38 CET**. Beads remains authoritative.

Published and installed **1.40.0**, payload
`cfdbd49809e6c351284fa1a52db5847698f4bebd`, functional implementation
`ae81565ed939d6773dad3e55a8afb3f2a392eec2`, keeps unanswered Codex cards usable
across unrelated follow-ups in their original active turn, attaches conversation
tabs to the pane and separates the taller Coordinator control visually. Release
notes now contain version changes; decision history contains functionality
decisions and implementation references, without validation/delivery logs.

The earlier busy-Claude hold resolved at a fresh native idle/completed-turn
checkpoint. The guarded update rechecked process/history before installation
and restart, preserving thirteen protected states, four saved worker identities,
pauses/report settings and native Codex daemon identities. Independent installed
verification passed, including the live bottom-alignment/divider styles. Physical
browser geometry and a new genuine question interaction remain unverified.
This handover documentation is newer than the installed payload.

The wrong-chat safeguard is a separate pending user choice; no scope rule or
chat-context implementation is included in 1.40.0. Claude daemon integration
remains explicitly deferred. Other held/deferred work is unchanged.

### Previous checkpoint (superseded)

Verified checkpoint: **2026-11-18, 06:46 CET**. Beads remains authoritative.

Published and installed **1.39.0**, payload
`eb2060b437dcdf64ddb4dc9e8eb766b1f557e32e` (functional change
`0d8848629505d03ccf94e2fc8808325c6f91b1c2`), includes automatic native-provenance
subagent labels and the source-only 1.38.1 activity/version/footer placement.
The user's explicit deployment request resolved the earlier hold. Fresh native
idle/completed-turn evidence and unchanged process/history checks preceded the
application restart. Thirteen protected states, four worker identities, saved
pauses/report settings and native Codex daemon identities were preserved.

Independent verification matched all 120 checked files, passed trusted HTTPS,
login gates, served assets and both listeners, and passed all 277 checks across
fifteen installed-module suites without failures/skips in 7.958 seconds.
Physical-browser geometry and genuine new native subagent interaction remain
unverified. No new model turn or original approval answer was manufactured.
Outcome documentation is newer than the installed payload.

The user deferred Claude daemon integration until future/native support. Native
CLI background sessions exist; a supported local SDK attachment for CCNG remains
unverified. Research found documented interactive-background versus SDK-stdio
lifecycles, but no public explanation or delivery date for unifying them. No
custom service, transport, SDK upgrade, migration or daemon activation is
authorized by that discussion. Other held/deferred work remains unchanged.

### Previous checkpoint (superseded)

Verified checkpoint: 2026-11-17, 13:20 UTC. Beads remains authoritative.

Published and installed **1.36.0** implementation
`e5cddb597a07e8e1c8ef7427f5f4cc06abeddaa8` includes the source-only 1.35.0
mode/indicator fixes. Handovers link the same all-status source tasks before
receiver instructions/import, retaining source associations and states/owners/
dependencies. Partial failures keep the known receiver/artifact/links without
import or duplicate creation. Different-project handovers require a complete
zero-task source read. One missing closed-task association was repaired in an
existing receiver and verified; no source task state or owner changed.

Native ask feedback stays on its original card. Necessary queued review feedback
binds to exact requests; resolved/replaced/context-changed requests cancel only
known-unsent bound rows, including final pre-write races. Ordinary summaries,
uncertain sends and pause/stop/manual controls remain. Arbitrary unrelated
free text remains subject to prompt guidance, not semantic filtering.

Native Auto-review for the requested existing Codex receiver is confirmed by a
natural later turn, and later natural Claude inputs confirm Auto. Open Claude
mode intent persists in existing workspace metadata, with explicit Manual and
acknowledgement/failure distinctions preserved. No extra native test turn was
created. The user's actual idle confirmation resolved the earlier uncertainty;
generic CLI waiting/input-needed alone was not proof of an approval wait.

Full source checks passed 1,394 with zero failures/one unavailable system-group
fixture skip; TypeScript/build passed. After a safety guard caught newer completed
native activity, fresh actual idle/history checks allowed the update. Thirteen
protected-file states, five workers, workspace/report settings and native Codex
daemon identity were preserved. Installed verification matched 120 files,
passed HTTPS/auth/assets/listeners and all 308 checks across fourteen suites.
Real future model/browser workflows and typing acceptance are not inferred from
fixtures; rt9g and unrelated held/deferred work remain intact. No new Goal,
timer, dispatcher, approval store, provider scope or ownership transfer.
Outcome docs are newer than the installed functional payload.

### Previous source-only 1.35.0 checkpoint (superseded before installation)

Verified checkpoint: 2026-11-17, 12:43 UTC. Beads remains authoritative.

Source **1.35.0** `b5573ed16986d5f0a8cd0a81e6a4cac884fec15d` is published;
the running installation remains **1.34.1**. The new source retains requested
Auto/Manual mode intent for open Claude chats across managed resumes/restarts
using existing private workspace metadata, with acknowledgement/disk-failure
handling and read-only restoration. The Coordinator tab now includes exact
capable Claude main concern reviews in Evaluating; Concerned retains its
nine-second new-event pulse. Manual approvals and all original callbacks remain.

Full source validation passed 1,373 tests, zero failures, one unavailable
system-group fixture skipped; TypeScript/build passed. The exact requested
receiver was separately configured for future Auto through the existing private
selector; one native control acknowledged Auto without a process restart or
approval answer. The last reported mode remains the earlier Default event;
fresh actual mode readback is unverified. Private companion 0.4.12 is published
and encrypted configuration/guard/six checks pass.

Final native metadata at 12:43 UTC reports the receiver waiting for input, with
the same app and Claude processes and durable exact-session selection. Current
callback identity is unavailable from that read. Hold the 1.35.0 application
restart and deployed verification until a fresh safe idle checkpoint; never
answer or interrupt the request to install. Tasks gjeq and edm9 retain this
specific resume condition. Existing typing acceptance rt9g and other holds stay
unchanged. No new timer, dispatcher, model turn or permission grant was created.

### Previous installed 1.34.1 checkpoint

Verified checkpoint: 2026-11-17, 11:42 UTC. Beads remains the task source of truth.

Published and installed release is **1.34.1**, implementation
`d6796665c5606c779c1414b455770f60fb8ff59a`. Verified native Claude completion
notices now display as collapsed activity, with readable headings and escaped
original details. Genuine user markup stays user text. The exact screenshot
notice passed an actual installed SDK/history classification check.

Ordinary composer draft edits reuse the grouped history through existing React
memoization; changed message/control/question inputs still update it. Native
approval/recovery controls remain live outside the history boundary. No framework,
history truncation, dependency or permission change was introduced.

Source verification passed 1,364 tests, zero failures, one unavailable
supplementary-group fixture skipped; TypeScript/build passed. The safe app update
preserved thirteen protected-file states, five saved workers, settings and native
Codex daemon identity. Installed verification matched 120 files, passed
HTTPS/auth/assets/listeners, and passed all 134 checks across twelve suites.
The disposable harness needed the existing development PostCSS parser linked;
no runtime package or service correction was needed.

Actual browser typing acceptance is pending the user's refresh/test of the long
chat (Beads typing task); no model turn, new test chat or history mutation was
manufactured. Broader holds/deferred work remain unchanged. Source-only 1.34.0
was superseded before deployment. This outcome documentation is newer than
the installed functional payload. Earlier handover/review defaults remain in place.

### Previous 1.33.0 checkpoint

Verified checkpoint: 2026-11-17, 10:06 UTC. Beads remains the task source of truth.

Current published and installed release is **1.33.0**, implementation
`f3d1cf6179829ef11f400ca332ea5d3332497c37`. Create handover defaults to the source
provider, prepares and verifies the private artifact first, then starts the
versioned receiver with automatic import as its first input. Import controls are
removed. Existing next versions require an explicit open-existing or confirmed
next-unused choice. No pending operation/import is replayed on restoration.

New Codex workers request native Auto-review without changing approval policy or
sandbox; new Claude workers request native Auto on their first managed query.
Existing chats are not overridden. Native mode confirmation remains authoritative;
fresh real provider startup and later Claude resumption behavior remain unverified.

Source regression passed 1,347 tests, zero failures and one unavailable group
fixture skip; TypeScript/build passed. A safe app update verified native Claude
idle twice and preserved thirteen protected-file states, five saved workers,
workspace/report/pause settings, native profiles and native Codex daemon identity.
Installed verification matched 119 files and passed HTTPS/auth/assets/listeners
and 164 relevant checks across eleven suites, zero failures/skips, including real
isolated HTTP and filesystem workflows with synthetic providers. Fresh browser
interaction remains unverified. The reported earlier missing-file incident was
import-before-write; that existing receiver subsequently loaded the original file,
and no duplicate engineering import was sent. Broader holds/deferred work remain
unchanged. This outcome documentation is newer than the installed payload.

### Previous 1.32.0 checkpoint

Verified checkpoint: 2026-11-17, 09:32 UTC. Beads remains the task source of truth.

Current published and installed release is **1.32.0**, implementation
`66c753b3c92dcc7e39c29e1552d62d3e88fa426d`. Project overview Create handover asks
Codex/Claude, starts a waiting receiver named with the next vN, and asks the
source to write its assigned private temporary file using the existing skill.
The source stays available. Import in the receiver defaults to that exact file
and uses the same chat. Assignment is saved for retained receivers in existing
private workspace metadata; it does not establish file readiness. Permissions,
live operations and task ownership are not transferred automatically.

User messages containing HTML/XML-looking text now render as escaped literal
text. The screenshot's exact rows remain unidentified; native history loss was
not established and no history was rewritten.

Source verification passed 1,318 tests with zero failures and one unavailable
supplementary-group fixture skipped; TypeScript/build passed. The safe app
update checked native Claude idle twice and preserved thirteen protected-file
states, five workers, workspace/pause/report settings and native Codex identity.
Installed verification matched 119 files and passed HTTPS/authentication/assets/
listeners plus 101 relevant checks with zero failures/skips, including isolated
HTTP workflows and restored file assignments. Actual browser interaction and
model-written/imported handovers remain unverified. No real project conversation
was created as an engineering test. Outcome documentation is newer than the
installed functional payload. Previous holds and deferred features remain intact.

### Previous 1.31.0 checkpoint

Verified checkpoint: 2026-11-17, 08:17 UTC. This is a development handover snapshot.
Beads remains the task source of truth; do not use this file as a second backlog.

Current published and installed release is **1.31.0**, functional payload
`c929b2972632087ca8d16fffc8fcdaad19f311d1`. Local Claude Branch chat and
completed-reply Branch here use the installed official SDK without starting a
model turn. The user approved ID-only parent links in existing private workspace
metadata; close/reopen and cold restart retain Back to parent. Parent work and
callbacks remain untouched; automatic handback remains Codex-only.

The update verified native Claude idle twice before restarting only the existing
application service. Thirteen protected-file states, five saved workers,
workspace/report settings, provider authentication, exact Auto selection and
native Codex daemon identity were preserved. Independent verification matched
117 installed source files and passed trusted HTTPS/authentication/assets/both
listeners plus 105 installed checks, zero failures/skips, including real HTTP
workflows using disposable native histories and authentication. Broad source
regression passed 1,270 tests, zero failures and one supplementary-group fixture
skip; final affected source checks and production build passed.

Actual browser interaction and provider continuation of a real branch remain
unverified. Broader Claude work and prior holds stay separate. No input remains
for this branch-storage decision. Outcome documentation is newer than the
installed functional payload.

### Previous 1.29.1 checkpoint (2026-11-16, 04:18 UTC)

Previously published and installed release was **1.29.1**, implementation and
installed payload `4cc2ad545e419329637a8eb728032cf5b104b721`.
The existing observation poll now reconciles an obsolete Coordinator turn only
against fresh inactive native state and latest terminal history, preserving
questions, pause/stop intent, live work and newer events. Historical unfinished
turns cannot replace a newer terminal native head.

Source and installed regression runs each passed 185 checks across five suites;
the TypeScript/production build passed. All 116 installed source files matched,
and HTTPS, authentication boundaries, served assets and both listeners passed.
Ten protected configuration files, four saved worker identities, native profiles
and saved Coordinator/report settings were preserved across the existing app
service restart. The restored Coordinator completed a real worker-list read
and a new native-confirmed approval at 04:17:44 UTC. This establishes actual
post-deployment work, not merely an active-process acknowledgement.

The user separately enabled native Auto-review for one additional selected
parent conversation; future and current-turn settings were verified, with its
approval policy, sandbox and permission profile unchanged. Existing requests
and active child-session reviewer inheritance remain separate; no blanket child
coverage or first actual native Auto-review decision is claimed by that setting
readback. Final outcome documentation is newer than the installed payload.

### Previous 1.24.0 checkpoint

Previously published and installed release was **1.24.0**, implementation
`b2d678cbe9b33ce11271f3a3aba3c44fa8605cd7`, installed payload
`72796593dd766dd4deb6216bf1e907b88c900dc9`. Engineering notices explain the
first matching fixed withholding category while preserving every prior field
redaction decision, scan boundary and token guard. Ordinary prose can match
code-like text; this is not proof of code or credentials. Earlier source-reader
refusal categories remain intact. Source-binding support and original manual
asks are unchanged; original Windows tests were not executed here.

Full suite: 1,137 passed, zero failed, one skipped. Installed modules: 520/520
checks across 32 suites passed; all 113 source files matched. Actual HTTPS,
authentication, assets, listeners, tracker and canonical CLI checks passed.
Nine protected files and saved worker/native/Coordinator settings were preserved;
only the existing CCNG service restarted. Final outcome documentation is newer
than the installed payload. The exact older Windows content trigger and owner
handoff remain held in Beads; this release does not resolve those original tasks.

Older version and task statements below are historical checkpoints, superseded
by current Beads records and the dated decision history.

## Versions and publication

New post1.4.1 incident: a different live-delivered file approval lacks its
proposal after the ordinary bounded history read.46mk is reopened and BLOCKED on
one distinct structured design choice: allow one guarded snapshot reconnect per
exact still-pending file request, or keep the current rule that never attaches
again for a delivered card. This extension is a proposal, not selected or
implemented. Native0.167 exact-item/list APIs read durable history only, while the
live snapshot requires resume. Keep the real approval pending; no answer,
cancellation, resubmission or permission change is authorized. The previous
recovery evidence and answered observation questions below remain valid; they
do not establish recovery of this new case. Production stays1.4.1 unchanged.

Published and installed **1.4.1** corrects the delivered RHEL file approval
with missing diff. Native source confirms paginated history omits transient
pending patch events; the same approved resume response can include a bounded
live snapshot. Match only the current request/thread/turn/item and preserve newer
live records. No extra attachment, answer, profile change or inferred shell patch.

Implementation3e8cccd and payload5ff61a5 are SSH-published/readback verified.
Final894 tests:893 passed, one alternate-group skip, zero failures; production
build and independent review pass. AAP3493 succeeded in23.891s preserving nine
protected files and unrelated Bash content/ownership/mode. Independent3494
succeeded in7.098s:108 source files match, running1.4.1 trusted HTTPS/assets,
authentication gates/both listeners and114 installed synthetic cases pass.

Actual native recovery is now verified. Fresh readback exposed the exact pending
file item with all four paths and complete diffs, totalChanges4 and truncatedfalse.
The Coordinator independently reviewed and approved it once under existing user
scope. The older AAP tool call also returned normally; its child is now idle with
its original turn completed, and independent AAP3492 status is successful in4.337s.
The Coordinator confirms completion without resubmission. Both observation
questions are answered and processed;46mk is CLOSED, with no further recovery
input needed. Earlier missing-readback/discovery hypotheses are superseded by
these actual outcomes, and no child-discovery redesign is selected.

The separate service-stop decision remains a genuine pending user action owned
by the originating worker. This closure neither answers it nor authorizes a stop,
retry or cancellation. Broader physical-phone/browser acceptance remains separate.
The strict CLI checker still declines combined/projected native log formats; real
recovery above was verified directly against exact original callback readbacks
and actual job state. All root subagents, tool calls and deployment jobs are
terminal, with no continuation loop or report timer.

Historical 1.4.0 checkpoint, superseded by the final recovery evidence above:

Published and installed **1.4.0** implements the user-approved automatic
reconnection of open local Codex worker roots and verified known children freshly
active with waitingOnApproval and no delivered request. The reconnection choice
is answered. Existing polling/jobs coalesce one attempt per connection and wait
episode; empty/failed replay does not create a hot retry loop. Pause/stop,
ownership, handoff, current history/connection and newer live outcomes remain
protected. Native resume can continue existing work during the accepted idle race.
No approval answer, uncertain command retry or permission/configuration override
is part of reconnection.

Implementation6947ad3 and payload98560b7 are SSH-published and remote-readback
verified. The final suite has 890 tests: 889 passed, one alternate-group skip,
zero failures; production build and independent review pass. AAP3490 succeeded
in23.483s, preserving nine protected files and unrelated Bash bytes/ownership/mode.
Independent3491 succeeded in7.097s:108 source files match, running1.4.0 trusted
HTTPS/assets/authentication gates/both listeners pass, and110 installed synthetic
backend regressions pass. No native daemon restart or security change occurred.

Real recovery evidence: fresh Coordinator readback after installation contained
four original RHEL command/file approvals, including both known child sessions.
The original AAP connection-check callback also returned, and its worker followed
the actual process through exit0. This proves delivery and an actual native
outcome, rather than just a successful resume response. Project-specific AAP/RHEL
results remain owned by those workers. One recovered file approval was correctly
referred to the user; do not answer it in this repair task.

A separate older AAP MCP wait remains unresolved: no current request body or
original tool return has been observed. Bounded native source inspection shows
ordinary MCP elicitations are replayable, so do not invent a generic MCP replay
limitation. An older child can be absent from the graph reconstructed from the
latest20 parent turns; current runtime graph membership and the exact pending
envelope remain unknown for this case. No exact matching currently retained
AAP ad hoc job was found in the bounded100-record audit; this is not proof that
nothing ever ran. Do not interrupt a genuine gate, answer an absent prompt or
retry that uncertain external operation.46mk remains unfinished for this residual.

Human-only native command checkpoints retain manual-only choices and hard
Coordinator queue/review denial; unknown kinds fail closed. Foreign replayed
worker tool callbacks retain their original executor. Empty-card placement remains
unselected, and physical browser acceptance remains separate. The strict read-only
CLI checker correctly declines the current combined/truncated Coordinator log
projections; live evidence above was inspected directly with exact call identities.

Published and installed **1.3.1** corrects the observed false Needs your answer footer and amber
classification for native attention without a delivered request. It reuses the
existing tab request evidence for the input header; native states and execution
gates remain unchanged. Empty-card placement is still a discussed recommendation,
not a selected layout change. Exact AAP cold-call investigation remains in46mk;
no native resume, answer, job retry or permission change is authorized by this
presentation correction. Final suite867:866passed,1alternate-group skip,0failed;
build and independent review pass. Implementation62ad95f/payloade31c1f1 are
SSH-published/readback verified. AAP3478 completed in24.637s preserving9protected
files; independent3481 completed in6.882s with107sourcefilematches, actual1.3.1
HTTPS/assets/auth/listeners and75installedsyntheticbackendregressions passing.
Physical browser acceptance remains unverified. A fresh native read after update
still reports the original AAP child waitingOnApproval with no actionable request
envelope or returned execution result. Never claim the UI correction recovered it.

Published and installed **1.3.0** integrates the unpublished 1.2.0 approval-button grouping
and Coordinator-aware tab attention with user-selected one-page mobile history,
automatic exact native file-detail loading and truthful blocked-task wording.
Mobile input remains six lines with internal overflow; saved desktop dimensions
and reading positions survive compact mode and same-chat rotation. Missing
request details show a status, without ordinary child Load/Retry controls or a
claim the original native client has a question. Parent reconnect remains an
explicit Advanced recovery action. Early delivered child request retention is
implemented privately in the existing bounded pending map, exposed only
after fresh native parent proof; no speculative foreign reads or child resume.

The final combined suite ran 864 tests: 863 passed, one unavailable alternate-
group case skipped, zero failed. Production build and independent integration
review pass. Implementation eb319b6/payload862169b are SSH-published and remote-
readback verified. AAP3476 updated production in25.245s preserving9protectedfiles
and unrelated Bash content/permissions. AAP3477 passed in6.741s:107installedfiles
match, actual1.3.0/HTTPS/assets/auth/listeners and75installedbackendregressions
pass with synthetic transport. User confirms1.3.0visible. The initial compound
Git command failed in the restricted sandbox; standalone git fetch origin then
succeeded with unchanged SSH configuration. Likewise standalone bd show works
after a compound Git/Beads inspection failed on the Dolt socket. Use separate
tool calls for approved Git/Beads operations so their existing command rules
apply. No security/configuration workaround or permission change is needed.
The latest verified production payload is862169b, version1.3.0. A subsequent
screenshot still shows two native waiting-without-details cards and falsely says
Needs your answer in the footer. Native reads confirm those children and parent
currently carry waitingOnApproval, but expose no request envelope. This remains
unresolved; source/task/backend verification does not prove live recovery.

Historical 1.3.0 boundary, superseded by the explicit 1.4.0 approval above:
automatic reconnection of missing child callbacks was not approved by
"no extra click" or the separate mobile choice alone. Native thread/resume can invoke
idle continuation. No real request was resumed, answered, cancelled or declared
recovered by this candidate. Real phone rendering/provider delivery and cold
callback recovery remain unverified.

Published and installed **1.1.0** implements manual replies to eligible current
Codex assistant-message questions from a completed message within the same
known active turn. Restored/history-only metadata cannot restart a turn.
Server-derived original native message IDs/zero-based indices bind per-
question option/free-text answers through ordinary active-turn input, not
approval RPCs. Partial replies preserve other editors. Native acceptance means
accepted input, not successful task completion or confirmed question
resolution. Native terminal retirement ends eligibility. CCNG ordinary-human-follow-up
retirement is conservative policy, not exact native cross-client parity or proof
of answering. Browser-memory drafts/latches survive worker switches but not
refresh; no localStorage/workspace/server answer persistence is added. Automatic
control/handoff gates must preserve live human decisions and ambiguous sends
using existing queues. Per-attempt observations defer unsafe branch closure,
retaining drafts and releasing the existing handoff job for explicit retry.
Unsafe, truncated, inactive, historical or unbound questions stay read-only;
normal ownership, connection, pending-request and handoff gates remain. No
automatic follow-up/retry, new store, native permissions or Claude feature is
added.

Source proof uses native 0.167.0 commit
`086ccc833bc9cf01024ad2dd6af7dbd421b6bf9a`: the ordinary AppServer envelope
binds the original message/index; its title is bounded to 512 UTF-8 bytes
before CR/LF normalization to spaces. Native async `accepted: true` is
emission, not an answer. The final combined827-test suite has826 passes, one
alternate-group skip and no failure; the clean production build and independent
review pass. Canonical replies authorize only through actual human answer text,
never model-written framing.

Implementation115cf9a and payloadbbd8a2b are SSH-published/readback verified.
AAP3460 updated/restarted production in20.634s, preserving nine protected files
and unrelated Bash bytes/uid/gid/mode. Independent3461 passed in5.439s:106 source
files matched, running1.1.0 trusted HTTPS/assets/both listeners/auth gates,
21 installed backend reply/authority/queue/handoff regressions passed, and the
served answer/retained-draft/detailed-report controls matched without a browser
Node-module shim. These installed tests use isolated synthetic native transport;
actual browser/provider reply delivery and full phone workflows remain unverified.

Previously verified **1.0.0** adds a one-off Detailed report checkbox beside
Report now. Give the normal overview first, then every linked actual in-progress
Beads task by title/ID with up to ten recent attributable timestamp/action/outcome
entries. Missing/fewer/unknown evidence must be explicit. Only this request may
make bounded read-only existing Beads/native-history lookups; it authorizes no
project execution, external checks, secret reads, model calls or permission
changes. Ordinary/scheduled reports and the 32,000-character limit are unchanged.
Unsent requests may upgrade but never downgrade; an already dispatched normal
request remains normal with visible feedback and no automatic resend. Related
backend, UI, instructions and tests ship together. The combined suite ran792
cases:791 passed, one alternate-group case skipped, none failed. The production
build and independent source review pass.

Implementation e7432ed and payload59036d9 are SSH-published/readback verified.
AAP3457 updated/restarted production in19.888s, preserving nine protected files
and unrelated Bash content/permissions. Independent3459 matched105 installed
files, running1.0.0, trusted HTTPS/assets/both listeners/auth gates and five
installed report HTTP/queue/native-gate regressions. The served build contains
the detailed checkbox and installed instructions preserve timestamp-evidence
limits. Attempt3458 passed its backend checks but could not run a TS-based UI
fixture because production omits the development compiler. No compiler was
installed: desktop/mobile component tests passed before publication, and the
served build was verified independently. Actual browser-generated report content
and complete phone/native workflows remain unverified.

Published and installed **0.48.0** offers missing Codex under the user's `~/.local`
prefix or a writable `--codex-prefix`, reuses compatible existing installations,
and adds a safe, idempotent Bash PATH block after successful app installation.
Existing app-local Codex is not migrated or removed. Beads and Dolt remain
app-local; no native profile, authentication, permissions or daemon boot
management is added. Current shells require the documented manual `source`
command; unsafe profile updates retain an explicit manual PATH fallback.

The worker overview now uses a `Project:` heading and a default-collapsed
Subagents section below Tasks. Actual pending child requests and recovery
warnings remain visible independently of that section. Silent unfinished-work
checks change from fifteen to ten minutes; report interval choices and timing
remain separate and unchanged.

The final combined suite ran **784 tests: 783 passed, one skipped, zero failed**.
The skipped group-ownership case requires an unavailable alternate supplementary
group. The `.bashrc` group-preservation correction is included and final source
review is clear. The production build passed; no frontend change followed it.
Implementation `6877e20308a3f2e4aeb86ee9d00f1ffe249940a8` and payload
`82e7861fd6d2570001f0ec8757f370813c73bc5f` are SSH-published/readback verified.
AAP 3454 failed command syntax before installer actions. Corrected 3455 succeeded
in 20.902s, preserving nine protected files and unrelated Bash bytes/uid/gid/mode.
Independent 3456 succeeded in 18.144s: 105 installed files match, actual HTTPS/assets,
both listeners and auth gates pass. The deployed-source installer/profile checks
ran 18 cases: 17 passed, one alternate-supplementary-group case skipped. Actual
managed Bash updates were repeated twice; Codex 0.167.0 resolved through that PATH.
Isolated installed checks verified the ten-minute task-check deadline and
separate fifteen-minute report deadline. The user confirms the collapsible
Subagents section is visible. Fresh real Codex installation, provider sign-in,
full phone/native interaction and reboot behavior remain unverified; fixture
tests establish only their documented scope.

Published and installed0.47.0 implements user-approved native child request/status visibility
under the main chat and existing Coordinator. Verified native lineage, original
child IDs/tokens/turn/item bindings and exact native confirmation remain required.
Child attention does not lock the main composer. Recovery reads native metadata
and preserves newer events; no automatic resume, guessed approval, new request
store, tab, model call, worker slot or timer is added.

The same release clarifies installation prerequisites with/without sudo,
ordinary browser Codex login versus optional device-code login, and later Beads
setup using the existing source installer and installation prefix. Existing
installation layout, authentication and trackers remain protected.

The combined suite passed761 tests and the production build;
independent review found and verified corrections for UI projection, exact detail
reload IDs, nullable bindings, stale ownership and delayed status reads. Installer
login/defer/Beads fixtures pass without real authentication or tracker changes.
Implementation `c76502dfb01070fbfda7672c3bf06043332278c2` is committed. Payload `8a26850d762b5c1e9d8ec0fdda7ff38a989e01de` is
SSH-published/readback verified. AAP3452 updated/restarted production in21.13s,
preserving nine protected files. Independent3453 finished in5.089s and verified
105 exact files, actual0.47.0 trusted HTTPS/assets/both listeners/login gates and
isolated installed child request/ACK routing. Synthetic/native
protocol fixtures do not establish real provider event delivery or rendered phone
acceptance. No live native approval was created or answered for testing.

Published and installed0.46.1 adds the user-requested conditional recovery
sequence to the fifteen-minute main-agent ping and coordinator/base guidance.
Check every child's actual wait/external-job state; safely interrupt only a
stalled child wait, preserve history/findings/request context, verify its pwd-only
reply under unchanged permissions and resume a specific authorized next step.
Unknown external outcomes, genuine decisions and user stops remain protected.
No blanket probing, timer, dispatcher or broader permission is introduced.

Implementationd1bc08be75eab274aad317b48953d0c53034cb55 and installed/source
checkpoint56b3499f35f16548a07a24e4733953bfc9e07259 were SSH-published/readback
verified. Six focused regression files/build pass; independent review is clear.
AAP3446 completed update/restart with nine protected files unchanged. Independent
3447 matched 105 files, actual0.46.1 trusted HTTPS health/assets, both listeners,
authentication gates and installed recovery/coordinator instructions. No native
approval, live pwd probe or model run was started for acceptance. The current
Coordinator received the instruction through the native message tool; model
compliance and full live recovery remain unverified.

The standalone normal Git push worked after the user's retry request. Earlier
compound/restricted SSH checks did not establish that this approved publication
path was unavailable. No SSH configuration, identity, transport or native policy
changed. Beads updates/readback also work normally; earlier restricted gate/socket
errors are not proof of a database credentials or host failure. The publication
input is actually resolved. The separate never-opened subagent approval/status
routing fix78kx remains open; this release is checking/recovery guidance only.

Historical working version0.46.0 (superseded by installed0.46.1) strengthens silent task checks for outstanding delegated
work, tool calls and external jobs. Inspect actual timing/progress and status,
investigate stale/unknown waits, collect results or surface a precise blocker;
a launch or in_progress label alone is insufficient. Preserve exact approvals,
scope, user stops, silence and the existing fifteen-minute schedule. Guidance
cannot guarantee recovery before a worker reaches its safe checkpoint. The
current Coordinator received this user-requested guidance through its exact
native thread. Six focused test files and production build pass. The broader
run passes71 of76 files; restricted socket listening/home writes prevent the
remaining five. Native SSH refuses system-config ownership in this environment,
so publication and the authorized production update remain pending. Existing
production0.45.1 is unchanged; no security/access workaround was attempted.


Published and installed correction0.45.1 adds the single-decision question rule to worker/shared
guidance and two approved mobile README screenshots. Exact original JPEG pixels,
compressed scan data and non-EXIF segments are preserved; Android build, capture
time/timezone and unique-image EXIF identifiers are removed. No GPS tag was
present. The user approved this metadata-only method after disclosure review.
Existing questions remain with their originating workers; this is instruction
guidance, not automatic semantic splitting or answer inference. All718 tests and
the production build pass, including existing instruction checks. EXIF absence,
preserved compressed data and README image references are verified.
Implementation `6c79c8f367cd434d6cd0aa83dd1eaa0b69e1f4ef` and installed payload
`1c533b191706e9d0ffb94aedb1b00dfa7b4a152d` are SSH-published/readback verified.
AAP3438 updated/restarted the existing service with nine protected files unchanged.
Independent3439 verified105 source matches, actual0.45.1 backend HTTPS health,
assets, both listeners/login gates, the installed question rule and EXIF-free
mobile gallery. The isolated installed HTTP withdrawal checks pass again without
native calls or real user history/login changes. Actual future agent compliance,
rendered phone interactions and the previously refused public path remain unverified.

Published and installed version0.45.0 removes Edit & rewind following the user's explicit
withdrawal. Keep communication traceable by retaining earlier messages and
recording corrections or changed decisions in follow-up messages. All rewind
variants, including previously deferred individual-message and Claude proposals,
are withdrawn. Copy this, normal input and branching remain available. Preserve
native conversation history and existing tasks, decisions, logins and permissions.
Removal implementation and source review are complete: all718 application tests
and the production build pass. Authenticated removed routes return404 without
native calls; passive observation retains stale-history/error recovery guards.
No actual native history rollback is authorized or performed. Implementation
`ffa76e145225f0e022ef1721c894219a313f4082` and installed payload
`3442e14fcf81cf5c96cee654226586d2ff0a56fc` are SSH-published/readback verified.
AAP3436 updated/restarted the existing service, preserving nine protected files
including session invalidation state. Independent3437 verified103 exact source
files, actual0.45.0 trusted HTTPS health, two served assets, both listeners and
login gates. Four real authenticated HTTP requests to the installed app in an
isolated temporary fixture returned404 for the withdrawn routes, with unchanged
fixture history and zero native calls. Removed feature files/served controls are
absent; Copy this and branching remain served. No real user login/history or
proxy settings were changed for testing; actual rendered browser review and the
previously refused public-origin path were not re-tested.

Historical rewind approval/choice statements below are superseded by this
withdrawal and are not current implementation or future-work authority.

Published and installed version 0.44.0 integrates the approved whole-turn Codex Edit & rewind.
Preview full affected turns/inputs, require confirmation, use native revert and
refresh retained history before returning original text to the normal composer.
Do not auto-send or undo files/tasks/commands/permissions. Selected images are
blocked; stale, busy, pending/uncertain and handoff cases fail safely. Existing
queues/schedules/drafts remain. Native cross-client atomicity is unavailable.
Publication, deployment and verification evidence is recorded below.
No real native history was rewound.
The same release integrates approved private decision-file persistence: new
coordinator summaries reload at startup, retain older disk rows and never replay
approvals/authority. Storage state/errors remain separate from native outcomes;
normal shutdown flushes queued records. Older native history is not imported.
Final combined verification passed all 738 application tests and the production
build. Individual-message rewind and
optional installed/native/browser exercises remain deferred. Public screenshots
are now explicitly approved unchanged and placed in the README gallery with
historical-UI captions; their original SHA256 values match.

Additional report-status investigation confirmed that topic-labelled reports
without literal four-section wording can be rejected despite being visible in
native history. A delivery-turn race during instruction loading was also found.
Focused fixes/regressions passed and the baseline full suite passed 672 tests.
An independently found managed-provider early-acknowledgement compatibility edge
was corrected and reviewed; correlation with the reported AAP warning remains
unverified. No duplicate report or native answer was submitted.
The user approved login persistence and --clear-logins. Backend and frontend
implementation/tests/review are complete and the production update/restart succeeded.
The user supplied a current RHEL file-approval example containing identifiers but
no paths/diff/reason. Exact native file-change projection and read-only detail
loading are implemented for cards and coordinator reads, with full-content review
fingerprints and stale-history guards. Direct raw pending-item reads are unavailable
under current native socket permissions; the original live case is not verified.
Assistant message-only question metadata is also retained/displayed, including
empty text. No supported exact reply binding was established, so those questions
explicitly require the native client; no fabricated IDs/answer controls exist.

The incoming published 0.43.1 Ansible protected-frontend patch at22cff73 is
integrated without lowering0.44.0 metadata. Its Basic401 probe remains distinct
from application-auth403. Ansible syntax/strict production lint pass (26 files);
32 of33 native Ansible fixtures pass. One TLS fixture is blocked by local socket
permissions, with assertions unchanged. No source-review blockers remain.

Implementation `85517d8b3d461f1cdaea9d80fb0f85a90ec6b365`, integration
`af453b2c1b6f11b15f0e0661312af63dc57445cc` and installed payload
`d2f270d7d01aa5079f89e7236d2a84719fdf3bbf` are SSH-published and independently
readback-verified. Authorized AAP job3433 updated/restarted the existing service;
eight protected files are unchanged. Job3434 verified 105 exact source files,
active process and actual HTTPS health0.44.0, matching index/two assets, both
listeners and application-auth403 without a Basic challenge. Installed session
restart/clear-logins and decision reload passed in isolated private temporary
profiles; no real login was revoked for testing. Private runtime storage modes
also passed inspection. One final app login is needed for the RAM-session migration.

Job3434 failed only at its final public-proxy probe: connection refused from the
application host. Follow-up read-only job3435 confirmed the configured HTTPS
origin resolves but refuses its TCP connection. Public proxy/TLS/Basic Auth and
authenticated browser retention are therefore not verified by these jobs; no
proxy, DNS, firewall, credential or listener setting was changed. This network
observation does not negate the completed application checks above. No actual
native rewind, approval or original missing-request recovery was exercised.

Earlier published/deployed version 0.43.0 implements the user's explicit correction: Never also
excludes automatic startup reports. Keep manual Report now, stored dashboard
summary/task reads, enabled cadence/coalescing and separate task checks.
Unsent automatic startup reports can be cancelled without dropping manual,
failed/unconfirmed or in-flight work. All 618 application tests and the production
build pass. Implementation ea9d917 and payload
cdc969fe02b15f8adedf154d0d476d628a3f8712 are SSH-published/readback-verified.
Production update/restart and independent verification passed: 96 matching files,
two served assets, trusted HTTPS0.43.0, login gates, both listeners and eight
unchanged protected files. Installed startup-skip code/instructions match; no
extra model turn or live native grant was started for validation.
The user deferred optional installed/native/browser workflow exercises; do not
install Playwright/Chromium or run real native grants merely for acceptance.
Whole-turn Edit and rewind is now approved with preview/confirmation; its isolated
implementation is separate from this release. Fine per-message rewind is deferred.

Published/deployed version 0.42.0 implements the user-selected htpasswd-protected
first-browser password setup without a temporary code. Configuration is explicit
and disabled by default; existing passwords remain unchanged. Atomic creation,
exact HTTPS public-origin/Host checks, normal API gates, confirmation and secure
sessions are covered by focused backend/UI tests. The installer prints setup
instructions without prompting or generating a password. Infrastructure and
Ansible integration remain with their owning conversation. Native file-change
approval controls also expose the supported session choice omitted by the earlier
fallback; manual filesystem/network requests can use native turn or session scope,
without inventing permanent grants or expanding coordinator permissions.
Report status now distinguishes a delivered request from an actual recognized
report; ending without one produces an error, not a false ready announcement.
The original AAP delay cause remains unverified; no interrupt/retry was added.
All 614 application tests and the production build pass, including real trusted
HTTPS first enrollment and exact native response fixtures. Combined source also
passes all 17 native-Ansible deployment fixtures, preserving the independently
published 0.41.1 bootstrap changes. Implementation bd3212a and payload
1aea82fc4a65852bd175fa34495ecd300118045c are SSH-published and remote-verified.
Authorized production update/restart and independent verification passed: 96
exact installed source files, two served assets, trusted HTTPS0.42.0, login gates,
both listeners and eight unchanged protected files. Existing auth remains configured;
fresh browser/proxy enrollment and actual native approval acceptance stay unverified.
The user accepted moving fresh-install validation to AAP AutoDeploy existing
rollout; that task is no longer awaiting input in this conversation.

Version 0.41.0 implements the user's bounded desktop overview: report/model
settings stay at the bottom while task/question content can scroll within the
available pane. Preserve resize/reset, saved preferences and mobile's continuous
page. All 585 application tests and the production build pass; focused review
found no concrete blocker. Actual browser/phone geometry remains unverified.
Implementation `fcbf2031155a32f609660f69f22250e700bce932` and installed payload
`e9335e0a9859c93de373118cdd3c2a786bd60608` are SSH-published and independently
readback verified. Authorized production update/restart and independent
verification succeeded: 95 exact source files, two served assets, trusted HTTPS
health0.41.0, login gates and both listeners. Eight protected files are unchanged.
The new bounded overview CSS and bottom-settings wiring are installed/served;
that artifact evidence does not replace actual rendered browser acceptance.

Edit & rewind still needs the user's whole-turn versus per-message-support
choice. No native form is currently exposed to the coordinator, so the same
blocked input task is labelled as an ordinary Question; no duplicate form/task
or inferred answer was created. No rewind implementation/action is authorized
by this visibility reconciliation.

Version 0.40.0 removes the Goals feature at the user's explicit
request. No Goal will be assigned to kept-open tasks and the earlier batch
approval question is withdrawn. Removed worker Goal controls, HTTP routes,
state/events, native start/resume/clear adapter paths, automatic Goal creation
and announcement formatting. Native Goals are no longer a harness requirement.
Ordinary Beads tracking, task lifecycle/ready-work guidance, reports, approvals
and existing branch handoff remain. Existing runtime Goal data is untouched;
branch handoff retains only its earlier safe continuation checks. No replacement
execution engine is selected. The user separately approved a fixed15-minute
silent task-attention reminder through the existing coordinator timer/queue,
with a next-dispatch counter and existing native/pause/stop/handoff guards.
Codex-only for now; Claude stays deferred. All581 application tests and the
production build pass; independent review confirmed the final stop/handoff race
fix. Implementation `43780d183436cf05d862ffe96927872ddc084c38`, race correction
`e6871479bb475b6353eadd225ff25e8bdafb792d`, installed/published payload
`5bbd5bea435448f573c2e8126178ffa81e3edbd6` are SSH-published and readback
verified. Authorized production update/restart and independent verification
succeeded: all95 checked source files and two served assets match, actual trusted
HTTPS health reports0.40.0, login gates and both listeners work. Eight protected
configuration/authentication/service/native-profile files are unchanged. Removed
Goal feature files are absent and the served bundle contains the new counter.
Real scheduled native adoption and rendered browser/phone acceptance remain
unverified in the existing installed-workflow record; no model/request was
started merely to test them. Earlier restricted socket/home/subprocess capture
attempts did not recur in the final complete run and are not active test blockers.

Previous 0.39.0 was published at `a0467e99efc84575081393ad135d28cbaa5f1cf6`
(implementation `2ea1956c8ff83425e414ec8f5b92eeb6a80f97a0`). Production update
and independent verification succeeded: 96 installed source files, trusted HTTPS
health/assets/authentication gates and both listeners matched; eight protected
files stayed unchanged. All 606 tests/build passed for that revision, but actual
native/browser Goal controls and continuation were not accepted. The user later
withdrew the feature after the one-active-Goal-per-chat limitation was clarified.
Do not resume the explicitly paused implementation Goal or recreate it for the
removal. Historical code/decision evidence remains available in Git.

The user confirmed backlog cleanup is CCNG-only. Read-only review found no safe
extra completion closures. Claude, mobile notifications and development charts
are deferred; request-recovery and general installed-workflow records were
renamed to distinguish published code from outstanding acceptance. The approved
browser-first password flow is still unimplemented; documentation now makes
that distinction clear rather than treating current installer prompts as the
completed future flow. Keep genuine unfinished and future work visible.

Version 0.38.0 (implementation `e7bb5e0e12d5363626609893d3d53a712baeecde`) adds one-click background Hand back & close and a compact
title-only composer colour tab. Handoff requests a safe checkpoint, proves local
work settled, links every Beads task to the parent while retaining provenance,
confirms exact native summary receipt, then archives last. Pending requests stay
manual; uncertain results keep the branch. Background closure does not steal
another tab's selection or draft. Workflow state stays process-local and is not
replayed on restart. Native APIs that cannot establish safety retain the branch.

Only the title is tinted; the selector/status remain neutral. Six choices are
cyan/violet/green/blue/teal/rose; legacy amber migrates to blue. All 560 tests and
the production build passed, with final authority-related focused regressions
passing again. Published payload `e22f020bd1400fe65007ebe5d211e3e49533fb93` is SSH-pushed and
remote-readback verified. AAP update/restart and independent verification both
succeeded: all 94 checked installed source files match, actual HTTPS health is
0.38.0, two served assets match, login gates and both listeners work. Eight
protected configuration/authentication/service/native-profile files were
unchanged. Real native handoff and rendered desktop/phone acceptance remain
unverified; do not infer them from fixtures or health checks.

Previous production verification confirmed 0.37.0 was installed and running;
the 0.38.0 result above supersedes that version checkpoint.
The user configured the previously missing sudo access; authorized AAP ad hoc
checks succeeded. All 92 checked installed source files match published payload
`ce587a3fd29e191d5960425ce5d38095a8b09845`, and the actual HTTPS health endpoint
reports 0.37.0. The existing user service is active, runtime files precede its
start, the served index/two hashed assets match, API state/events require login,
and both expected listeners are present. No reinstall/restart or configuration,
password, certificate or access-control change was performed by this agent.
This supersedes the earlier sudo/deployment blocker below. The standing minor
release deployment rule remains active; actual phone and fresh native-request
workflow acceptance retain their separate records.

The README is now a 148-line product/onboarding guide. Current operation lives
in `docs/usage.md`; chronological changes live in `docs/release-notes.md`, with
archived details linked. Documentation commit:
`a0bb7b590c17f752ad6029935c15c089cb7fcebd`. All three parse as GFM; 28 local links
and five anchors resolve. No executable/version change or additional deployment
occurred for this cleanup. Keep future release narratives out of the README.

Version 0.37.0 (implementation `e3a01ba6fefa45ee6e6fcacbcf444b1a7126f96e`)
completes the transferred mobile image picker with existing
per-chat in-memory drafts, limits and native delivery. It also repairs three
request visibility defects: reconnect clearing replayed cards while retaining
their map records, indefinitely postponed snapshots during continuous changes,
and a delayed initial browser read overwriting newer SSE state. Recovery reuses
only exact current pending records; resolution/disconnection still invalidate
them. Original native IDs/tokens and manual-answer protections remain intact.
The historical RHEL incident's exact triggering sequence is not established.
Actual Android Firefox and affected-runtime verification remain separate.
All 520 application tests and the production build pass. Independent review
found no concrete issue in the recovery or browser state fixes. Native cancel
uses a cleanup ref listener because React's input props do not offer onCancel.
Earlier elevated preflights failed with a sudo denial. The newer successful
production verification above resolves that blocker; credential selection is
answered and no replacement decision is pending.

Version 0.36.1 (implementation `64c8b2376a3a552cff6129219f86ecebed877a1f`)
corrects new-agent path validation: the form and backend trim
surrounding whitespace, preserving spaces within directory names. Both provider
creation paths check existing absolute directories and reject malformed/missing/
inaccessible paths with a status-400 validation message before native creation.
No directory creation, shell expansion or permission changes are performed.
All 505 tests and the production build pass; independent source review found no
concrete issue. The existing startup-report test now compares exact worker IDs
without assuming delivery order across independent asynchronous workers.
Installed/browser acceptance remains unverified; no service was changed.

The user now requires production deployment after minor releases through AAP
ad hoc, including the normal update/restart and outcome verification. The
initial 0.36.1 deployment attempt was blocked because the selected Machine login
has no sudo rights and cannot access the installation. No update/restart or
security change occurred. The user subsequently confirmed the existing
credential and configured sudo access, now verified as working above.
Preserve configuration/auth/certificates/native profiles and native permissions.

Version 0.36.0 implements the user's MOBILE ONLY overview compaction. Padding
and section gaps shrink to eight pixels; task heading/totals wrap together.
Empty question sections are omitted only without requests or attention in both
worker and coordinator views. One Worker settings row shows cadence and Report
now; native disclosure reveals cadence/model controls without unmounting them.
Queued/pending/error feedback stays visible. Desktop controls, fonts and saved
sizes remain unchanged, as do the three-task viewport and history/input bounds.
All 498 tests and the build pass; independent source review found no issue.
Implementation: `02a8f79e4330474dc58ef81ff3f02cb21e84237c`.
Actual phone rendering/keyboard/rotation remains unverified. Check remote refs
for publication; source work does not install or restart a running instance.

The old shared-default/forced-change proposal remains withdrawn. A separately
clarified first-browser password-creation flow (without an initial deployment
password) is not implemented: current startup still requires an auth profile.
Do not claim fresh password-free unattended deployment is ready. Mobile is the
current implementation focus; no authentication redesign is selected here.

Version 0.35.1 fixes the existing password-length mismatch: creation, protected
stdin and HTTP login support up to 4,096 actual password characters. A final
LF/CRLF is allowed by stdin without enlarging the password limit; oversized
replacements preserve the prior profile. All 489 application tests, two focused
Ansible password fixtures and the build pass. Implementation: `71fa8572193901028245475fca101d85f4fc0eb3`.
Check remote refs for publication;
no installed application/service/password was changed by this source patch.

The user withdrew the shared default password and first-login forced-change
proposal. Existing setup requires a user-chosen password before startup and
preserves configured authentication. The former first-access choice is closed
as withdrawn; do not keep reporting it as pending input. The later overview
scope was answered mobile-only and is implemented above.

Release 0.35.0 implements the approved continuous mobile page: wrapped tabs,
full-width overview above about 30 lines of internally scrolling chat history,
and a six-line textarea with internal overflow. The worker Coordinator recap
and resize handles are hidden on narrow/wide coarse-pointer mobile devices;
saved desktop sizes remain intact. Touch no longer enters tab drag capture;
mouse/pen dragging and arrow reordering remain available. The existing 483-test
suite, four new mobile layout checks and build pass. Actual phone keyboard,
rotation, long-paste rendering and desktop-size restoration acceptance remain
unverified. No running installation, proxy, native configuration or service was
changed. Implementation: `bcf49e16ed80582b674c3583cc336aee3e87b8ce`.
Check remote refs for publication; Beads retains phone acceptance open.

Release version 0.34.2 preserves user-message soft line breaks and whitespace
in Markdown paragraphs/list items. Data and clipboard text were already retained;
Markdown's normal paragraph whitespace collapsed their display. Assistant
formatting, tables/fenced code and copying stay unchanged. This is a focused
CSS correction, without content classification or command execution. Targeted
checks (32 UI cases) and the build pass. Implementation:
`37a88f337b58033504c37c3ddd20546083ecdf63`. Check remote refs for publication;
actual rendered browser verification remains unperformed.

Previous release 0.34.1 makes the selected per-chat colour persistently tint only
the header tab above the input. This follows the user's correction: colour its
background, not the composer frame or top agent tabs. All 481 tests and the
build pass, including palette/cascade contrast checks. Implementation:
`acb3293875432387f3d864a58b6908731005dd5b`. Check remote refs for publication;
rendered browser verification remains unperformed.

The 0.34.0 login task is now CLOSED after the coordinator relayed actual user
verification that both external and localhost access work. This is attributed
access verification; broader application/mobile acceptance remains open. The
user's rejection of agent-side host-setting removal remains in force, and no
further production configuration or restart is authorized by that verification.

Release version 0.34.0 prioritizes the SSH HTTPS login failure and dual-address
startup. Installed config can pin a public origin while an existing explicit
loopback service is accessed through a localhost SSH tunnel. The strict single
origin check rejected login before password verification. The focused fix keeps
exact public-origin validation and permits matching local HTTPS only on a
loopback listener with actual encrypted loopback socket endpoints.

The user approved default startup on exactly the one selected default-route
IPv4 address plus 127.0.0.1; explicit --host remains single-address. Both share
one application/auth/workspace process. Listener rollback/shutdown, public-proxy
behavior and TLS tunnel login receive targeted regression checks. Certificate
name/trust requirements and live restart ownership are unchanged. All 480 tests
and the build pass after integration of the published approval-button fix.
Implementation: `03a4fef944856dd4f75f3c788c73229f3403eb3a`.
Source publication is verified; the later attributed user report confirms both access paths. Password setup and native Goals are not part
of this priority release.

The published 0.33.1 approval-button correction is included unchanged:
implementation35469d671416b4a11c4d58c65898cdb0bcd6e46e, remote head
0ac4b4e413ced237abe11333ecce7d2418dfdcbf. Labels remain on one line and whole
choices wrap at the existing shorter height.

Previous release **0.33.0**, adding a draggable vertical composer resize and
correcting the header placement after published 0.32.0. The title/colour/status strip now belongs to the composer above its
input box and below scrolling history. Upper-right branding is retained.
The history/input divider resizes the whole composer, supports pointer and
keyboard input, cancel/reset, and restores one browser-local height preference.
Bounds follow available space, including the stacked overview on narrow screens.
The overview starts with the project name without GOAL; every sidebar font is
one pixel larger. Sidebar recap fields together aim for 20 words and cap at 25;
legacy long recaps preserve their full originals in expandable details.
Input requests now lead with Needed/Why, with exact steps/background/original
notes under Details. Shared and worker base instructions use the same default;
no AAP task or password/deployment action is taken by this UI work.
The release also corrects a stale installer fixture that still expected the old
Codex package pin after the 0.32.0 version update. All 469 application tests
and the production build pass after combined integration. Independent reviews
found no blocking issue; rendered browser acceptance remains unverified.
Implementation: `fad77316cde9e30c5bbf237694b7b8a8562d22c0`. Check current remote refs for publication.
The shared bootstrap-password/forced-first-login-change proposal was withdrawn.
Keep the existing user-chosen password flow and preserve configured passwords;
no authentication code change is needed for that decision. Interactive setup
prompts if auth is absent. Headless installation may stage files without a
password, but the server refuses startup without valid authentication. Deployment
requires protected 12–4096-character initial input only when the auth file is
absent and does not rotate an existing password. No initial-access choice remains
pending for the withdrawn proposal.

Previous release version was **0.32.0** in package.json and the lockfile.
Implementation: `283692d29b8a8bdc4580f5cac0673701929431c2`. It builds on the
published 0.31.3 source at428cc0041861b6d8bb88af2b1e4ed2faefb2b53a. The earlier
four deployment design choices were explicitly approved in the owning AAP
conversation; the previous review hold is resolved. See current Git refs and the
decision history for implementation/publication IDs. Source release does not
update or restart a running installation.

The user chose HTTP as the runtime/installer default, superseding the earlier
HTTPS-default proposal. Normal installation defaults to ~/commandcenter-ng with
--prefix overrides, creates private etc/config.conf after a successful build,
and preserves settings/certificates/tools on updates. Commented HTTPS/certificate
examples precede active HTTP. The file uses literal key:value text and comments;
YAML is explicitly deferred. Foreground/systemd startup reads that file, with
explicit CLI/environment values retaining priority. Default-route IPv4 selection
and startup/help interface/address logging are implemented.

Optional application HTTPS validates real certificate/key format, dates, matching
key and SAN identities. The CaC-style app playbook generates/reuses its selected
self-signed backend pair under INSTALLDIR/etc/certs and writes HTTPS settings.
Actual environment settings and credentials stay encrypted in the private
companion. Nginx is already handled by the other conversation, as the user
clarified; this worker's duplicate nginx draft/hooks were removed from the release.
No nginx rollout, live deployment or installation was run here. Private CaC
updates and normal deployment acceptance remain with their owning conversation.

Installer/deployment attempt native structured-question setup. Startup checks
read-only. Missing/unsupported/failed Codex setup is warning-only and does not
block installation/deployment/startup. Beta warnings stay visible; no native
TOML edit, warning suppression, daemon/worker restart or model call was used.
The user enabled the native flag and both saved/effective readback confirmed true;
that input task is closed. Existing worker adoption remains a live-validation gap.

The compact chat header places title/four-colour selector left and Codex
receipt/activity/connection status right. Native ACK gates receipt; true native
updates exclude history/polling/heartbeats. The age and transport freshness are
separate, with last-known state when unconfirmed and no guessed stuck diagnosis.
Per-chat colours persist in existing browser preferences. Rendered phone/desktop
acceptance is unverified; the user will test the protected public site.

Validation:449 Node checks,24 isolated Ansible fixture checks, production build,
syntax checks and strict production lint pass. Review fixes cover nonblocking
FIFO refusal, exact installer comment ordering, visible safe Codex warnings and
browser/backend/health SAN coverage. Earlier runs included withdrawn nginx
fixtures; those are not claimed as this release's deployment acceptance.

0.15.0 implementation: `af85de795c2339b64bf72e1256cc656d763491a6`.
Worker capacity implementation: `d69bbb9ebead227e107869e33e72ab80b68efb27`.
Implementation: `36f5eff4e66283314e4749fd82bcdcea3c07d819`.
Implementation: `2f8a45ad9846ea9799112395cb9effc4bf945a36`.
It adds explicit multiple-request visibility and continued independent review to
the published 0.11.1 recap wording and 0.11.0 UI/deployment artifacts. See
current Git/remote refs and design_decisions_history.md for implementation and
publication state. Earlier SSH publication retries preserved the existing keys
and access controls.
The formerly local 0.6.0/0.7.0 checkpoints and the 0.7.1 spacing correction are
included, alongside the 0.8.0 conversation safeguards. The earlier published baseline was 0.5.0 at
`c24d84c318fe967993bd3e00552e129e7d32531e`.
The agent did not update or restart the user's installation or native daemon;
source publication alone does not deploy these changes. The last explicitly
reported installed version was 0.22.0; the user subsequently confirmed the
user-level service was tested successfully and is running. This does not identify
the currently installed version. The agent's user-bus status query was restricted,
so service operation is user-verified.

The 0.29.0 work adds classic/contrastful/light themes, compact palette selection,
Logout after branding, grouped Add agent/count, Needs input ordering, ordinary
questions merged into Tasks, explicit task-input context and per-task Notify me.
Notifications use browser-local subscriptions and existing live snapshots;
desktop alerts are optional and do not work with the browser page closed.
Native requests without task identity remain worker-scoped. Report instructions
now explicitly cover every active workstream, including delegated audits.
An isolated Codex native Goal adapter is preparatory; no Goal UI/routes or
automatic activation are included. Claude Goal confirmation remains unverified.
See Git refs and the decision history for publication and validation evidence;
these changes do not upgrade or restart a running installation.

Validation for 0.29.0: all 322 application checks and the production build pass.
Coverage includes theme contrast/persistence/keyboard controls, task ordering and
input-context rendering, subscription compatibility, transition baselines,
worker-level request/error isolation and desktop permission/privacy behavior.
No live browser permission prompt, OS notification display, rendered desktop or
mobile layout, live model Goal execution or AAP deployment was tested here.

The 0.30.0 refinement moves report cadence beside coordinator project names and
prioritizes actual Needs input task titles in amber, preserving native badges
and click-to-tab navigation. Queued dependencies are excluded and cards read
only their own ready tracker. Source publication does not update the installed
copy. A later read of the configured installation's metadata found 0.27.2; this
supersedes the older last-reported 0.22.0 without proving the running process
version or browser acceptance.

All remaining Claude implementation, native Goals/rewind integration and live
validation were moved to Todo at the user's request. Retain existing published
SDK code and completed research, but do not resume Claude work automatically.
This is a historical checkpoint: Codex Goals were subsequently withdrawn in
0.40.0; Codex Edit & rewind remains unfinished.
The rollout input record is now assigned to AAP AutoDeploy by user direction;
do not repeat that credential question in this conversation. Its original CCNG
creation is evidenced, not a demonstrated cross-conversation read leak.

All 330 application checks and the production build pass for 0.30.0. Eight
new coordinator-card tests cover input priority, task/worker isolation,
dependency/unavailable exclusions, cadence/header placement and navigation.
Actual rendered desktop/mobile layout remains unverified.

Version 0.31.0 adds Codex-only native Allow always choices for offered command,
network-host and MCP tool rules, with visible scope and strict current-request
validation. Native Codex owns persistence; no CCNG permission store/config writer
was added. Native save warnings are shown per worker or globally when unscoped.
Request resolution is not independent disk-save confirmation. File/session and
turn-only permission limits, ordinary forms and coordinator restrictions remain.
Claude permission work is postponed. No live persistent approval, installation
update or native configuration change was made during implementation; deployed
native-save behavior and actual browser layout remain unverified.

All 358 application checks and the production build pass. Two bounded independent
reviews found no concrete blocking issue. Verification uses synthetic native
requests and real application protocol/HTTP fixtures; it does not establish that
a deployed provider wrote a persistent rule. No Claude code or dependencies changed.

Version 0.31.1 returns focus to the current chat draft after a confirmed manual
Codex approval. It preserves current draft text and uses the existing caret-at-end,
no-scroll behavior. Decline/Cancel/review/failure do not focus. A tab or dialog
change cancels delayed focus, including switching away and back; hidden, locked
or detached inputs are excluded. Claude behavior is unchanged. All 366 checks
and the production build pass. Actual rendered browser focus remains unverified;
no real approval, permission change, update or restart was performed for testing.

Version 0.31.2 fixes an uncontained absolute copy-status live region: each copy
control now establishes its containing block, with the hidden announcement
pinned inside it. This addresses a source-level cause of an outer scrollbar and
blank page below a bounded long-history workspace, present in the older installed
version too. Accessibility and existing chat/sidebar scrolling stay intact.
The actual browser symptom and its rendered correction remain unverified;
no browser binary was available and no installation was updated or restarted.

All 366 existing application checks and the production build pass for 0.31.2.
Independent source review identified the same containment defect. No synthetic
CSS assertion is presented as rendered overflow verification.

| Version | Local implementation | Decision record |
| --- | --- | --- |
| 0.5.0 | `38063bf322a849ff0ddce14e205bf91e73de6a74` | `c24d84c318fe967993bd3e00552e129e7d32531e` |
| 0.6.0 | `5b63d56a9e99b46631dbeb166f1ca24ff3d6c46e` | `a00a400b17c295e33bfb5282c181c7dbd60c84db` |
| 0.7.0 prerequisite checkpoint | `818b3cd059325456efe206ee06f61f179d3b4a7f` | `70ad201` |
| 0.7.1 spacing correction | `101f2f6` | `7ea87d4` |
| 0.8.0 conversation-role/project safeguards | `e1e9363` | Recorded in design_decisions_history.md |
| 0.8.1 coordinator tab style/order | `1cfc9b8` | Recorded in design_decisions_history.md |
| 0.9.0 pending request recovery | `6e78051` | Recorded in design_decisions_history.md |
| 0.9.1 connected folder tabs | `162bb73` | Recorded in design_decisions_history.md |
| 0.9.2 visible-tab emphasis and top spacing | `cf29429` | Recorded in design_decisions_history.md |
| 0.9.3 chat clipping inset and inactive tab fill | `a9f29df` | Recorded in design_decisions_history.md |
| 0.10.0 current-conversation branching | `ec4cb6e` | Recorded in design_decisions_history.md |
| 0.11.0 compact activity, drafts and RHEL 9 playbook | `70490b8` | Recorded in design_decisions_history.md |
| 0.11.1 named coordinator outcomes | `a75515d` | Recorded in design_decisions_history.md |
| 0.12.0 all delivered pending requests | `2f8a45a` | Recorded in design_decisions_history.md |
| 0.13.0 saved decision format and feedback | `36f5eff` | Recorded in design_decisions_history.md |

Inspect Git status and history before continuing. Use SSH for authorized Git
network operations and preserve unrelated edits. Keep numeric versions and
README changes consistent with implementation commits; record their real commit
IDs in design_decisions_history.md.

## Worker capacity: 0.14.0

The workspace accepts sixteen workers plus the separate coordinator. UI, backend,
branching, parent navigation and workspace save/restore use the same limit from
server/limits.json. Existing four-worker saved files need no migration. Native
Codex subagent concurrency and permissions are unchanged. Source publication
does not upgrade or restart an existing installation.

## Named outcomes in coordinator recaps: 0.11.1

The user explicitly rejected recaps dominated by task IDs, idle status and closed
record bookkeeping. Shared reporting guidance now asks for named work, useful
outcomes, unfinished work and a specific blocker/next action, distinguishing
published code from deployment and live verification. IDs are optional references
beside names when asked or needed for an internal handoff, not explanations.
New/restored native instructions, event reminders and worker report requests
carry the guidance. This does not require replacement of an existing coordinator
or updated native tool descriptions. After updating the app, Summarize now or
the next automatic event can produce a new recap; old prose is not rewritten.
No live worker report/model call was used for validation, and no approval policy,
native daemon or user installation was changed. Model wording still requires
real use to assess. Deployment and Claude prerequisites remain open separately.

## All delivered requests in coordinator review: 0.12.0

The user reported the coordinator seeing one request while four were open.
Source inspection and native-protocol fixtures confirm the backend already
retains simultaneous requests; the coordinator did not reliably inspect/continue
the full list. Worker reads now expose requestSummary counts alongside every
request's received parameters and independent token. Counts separate request
records from nested clarification prompts. Review results return the current
remaining list, and resolution/referral keeps other unreviewed approvals marked
for the existing scheduler. An ask leaves that request open without blocking
independent review of the others. Existing referrals/errors do not create
automatic repeat reviews. New/restored instructions and events carry this rule.
No bulk approval, permission change or automatic native rejoin is introduced.
Native waiting flags still cannot prove the number of unreplayed requests.
All 90 application tests and build pass; two new regressions failed before the
fix. Validation used synthetic requests only, not real user approvals.

The user also asked why two dashboard tasks looked blocked despite delivered
features. Existing records were narrowed to the pending ordinary-chat question
tracking choice and fresh Beads/Dolt provisioning choice. The wider sidebar,
structured questions and prerequisite installer remain delivered; no decision
was inferred from this status question. Ownership/labels/dependencies were kept.

## Saved decision format and worker feedback: 0.13.0

The user explicitly requested Git-saved instructions plus a direct message to
the existing coordinator. The message was sent through the native follow-up tool;
no restart, permission change or worker approval was performed. Base instructions
and every event now carry a shared decision-format/feedback policy: two bullets
per request, one high-level action summary and one actual decision/rationale,
each one or two sentences. Vivid Unicode status markers and words make them
findable in chat without new UI/HTML rendering or a new dependency.

Non-approval feedback is instructed through existing ccng_send_summary, combined
per worker within its message limit. Offer an easy legitimate alternative or
wait for the user; no security workaround or automatic retry is authorized.
An ask remains pending. Feedback queues until pending requests are resolved and
the worker is idle; do not claim earlier delivery. A fixture verifies this path
without replying to or interrupting the blocked worker. This is model guidance
using an existing tool, not a new guaranteed notification transport.

The user answered YES to ordinary-chat unanswered-question tracking: the old
scope-choice blocker is resolved and that task is open for implementation/design.
The user also requested Markdown rendering; the current renderer remains partial.
A full GFM renderer using react-markdown plus remark-gfm was recommended; library
installation/scope approval remains pending. Neither feature is implemented by
this instruction-format release.

## Delivered baseline: 0.5.0

The published baseline includes native Codex workers and a separate coordinator,
Beads task links, native approval/question resolution, branch-summary return and
child closure, worker-tab reordering, and workspace restoration. A private
backend file saves open worker/coordinator IDs and coordinator pause state;
browser storage saves drafts, selected tab, order and reading positions.
Restoring views does not resume unloaded workers or start model turns.

It also includes the clearer airport-tower logo, exact command center NG
wordmark, compact worker tabs with top spacing, and a right-hand Add agent plus
violet coordinator group. Branding stays rightmost. Rendered design review still
awaits the screenshot the user offered after updating.

## Published UI changes: 0.6.0

The desktop goal/task sidebar is approximately 40% wider: 364–448px instead of
260–320px, with the existing responsive sizing. Mobile context remains stacked.

Open questions shows live native clarification requests, command/file approvals,
coordinator requests for user decisions, and unconfirmed-answer errors. Amber
counts/cards retain request identity and remain until native resolution. A
request with several questions lists each one. Clicking a row reveals its
existing answer card and focuses an enabled control; it never answers or
resolves the request. Requests owned by another native client show a notice.
The implementation is in src/open-questions.tsx and src/main.tsx.

Branch chat moved from the goal sidebar to the chat composer beside Interrupt
and Send. Per-reply Branch here remains. Composer controls wrap on narrow screens.

**Not implemented:** inference/tracking of unanswered questions written in
ordinary chat prose. The user has not answered the scope choice below. If the
coordinator is extended for this, verify compatibility with restored native tool
schemas instead of assuming existing coordinator threads automatically acquire
new tools or fields. No new question store or model call has been introduced.

## Published installer checkpoint: 0.7.0

The user requested RHEL 9 prerequisite checking, offers to install missing RPMs
using sudo after approval, Beads installation/configuration, and complete RHEL 9
documentation. Other distributions must be described as not yet tested.

Implemented in install.sh and installer/prerequisites.sh:

- `--check` inventories the environment without installation or configuration.
- RHEL 9 checks cover Node.js 22.12+, npm, Bash, Git, coreutils, tar/gzip,
  certificate trust, Beads interface compatibility, Codex daemon support and
  sign-in credential presence. The Dolt binary is reported separately.
- Missing RPMs can be offered through sudo with explicit terminal confirmation;
  DNF also shows its transaction. No stream reset or automatic conflict removal.
- Missing Beads/Codex CLIs can be offered as pinned target-local npm installs
  (`@beads/bd@1.3.2`, `@openai/codex@0.166.0`). Compatible global tools are reused.
- CLI packages are staged with the app and preserved across updates. The
  launcher includes its local CLI directory on PATH.
- Native device-code login can be offered. Deferring sign-in allows installation
  to finish while clearly reporting that agent operation is not ready.

The detailed guide is docs/rhel9-prerequisites.md. It explains RPMs, RHEL
repositories/Node streams, CLI locations, native daemon PATH, Beads/Dolt modes and
validation limits. Existing daemons retain their original PATH; do not interrupt
running work merely to add the newly installed Beads path.

**Not implemented:** fresh tracker initialization, Dolt server installation or
configuration, and Codex Beads hook setup. Existing trackers/routing/credentials
remain untouched. This required part of the installer request awaits the user's
architecture choice. Beads 1.3.2 supports embedded Dolt without a separate server;
its documented multi-writer mode uses a Dolt SQL server. A private local shared
server is proposed for four workers plus the coordinator. Do not silently select
that approach, initialize or migrate a tracker, or start a new service.

## Conversation confusion and spacing corrections: 0.7.1/0.8.0

Read-only diagnosis confirmed that older coordinator conversations could be
selected/restored as workers. It also confirmed RHEL conversations whose native
working directory and loaded instructions belonged to the application project.
The investigation did not establish every cause of the reported task mixing.

Version 0.8.0 excludes coordinators from worker selection and checks roles before
native resume or read-only restoration. New coordinators carry a native source
marker; older ones are recognized by their reserved native name. A renamed old
coordinator without the marker remains a documented limitation. Role mismatches
warn and preserve saved IDs for explicit recovery, without history rewrites or
replacement coordinators. New-worker creation requires an explicitly entered
project directory. Existing chats keep their native directories and histories.
Task context reiterates that summaries and shared records are not assignments or
user authorization. No new database, service or permission policy was added.

Version 0.7.1 removes the extra workspace top padding below the tab bar on desktop
and mobile, preserving the tab bar's internal top inset. All 67 current regression
checks and the production build pass. Three role regressions failed before the
fix; they now pass, alongside an explicit-directory regression. Browser rendering
remains unverified because no browser executable/tool is available.

The existing shared Dolt server was started at the user's request with
`bd dolt start`; independent status, task and memory reads succeeded. This restores
an existing server and does not approve fresh-installer server provisioning.
Some combined shell commands can still encounter sandbox socket/filesystem
permission errors; those errors alone do not prove Dolt stopped. Tools confirmed
working include shell/file edits, Node/npm, Git over SSH, Beads and native Codex
conversation reads/title updates. No new dependency was installed.

## Coordinator tab revision: 0.8.1

The user explicitly requested the coordinator match worker tabs and move to the
left of Add agent. It now uses the shared tab shape, height, typography and state
styling, retaining its own icon/chat and staying outside worker reordering.
Startup/retry uses shared tab markup as well. Existing compact mobile labels and
the zero workspace top gap remain. Project contributor rules and current docs
reflect this newer direction. All 67 existing checks and the production build
pass; header-order source review passed. Rendered browser review remains pending.
The agent did not update or restart the running user installation.

## Missing request recovery and folder tabs: 0.9.0/0.9.1

The user reported attention notices claiming another client owned a pending
request while using Command Center. The native thread was waiting for approval,
but the old UI inferred ownership from missing details. A regression reproduced
requests being dropped during resume before watching was registered.

The app now watches before resume and offers Load pending request for the selected
already-active conversation. Fresh status is read first; a native rejoin can
replay the original request IDs. It starts no worker turn and adds no worker
model/permission override. Ordinary chat sends wait while request details are
missing. Loading/errors remain scoped to that conversation, and unavailable
replay leaves an error and the pending state. Coordinator restrictions and its
existing review policy remain. Native user-verification requests excluded from
replay keep their native limits; missing details alone prove no client ownership.
Startup restoration remains read-only, with no stored answers replayed.

All 75 checks and the production build pass; six regressions failed before the
fix. Matching native 0.166.0 source confirms replay behavior. Direct arbitrary
socket diagnostics are restricted in the session sandbox; native read tools work.
No worker approval, interruption, permission change or application restart was
performed by this development work. The user subsequently confirmed their
installation was on 0.9.1 and that Load pending request worked. The latest native
read showed the worker active without an approval-wait flag. This verifies live
request recovery; it does not establish completion of the worker's underlying
task. The recovery bug is closed.

The user's original folder-tab request was verified in coordinator history.
Version 0.9.1 joins selected tabs to the pane using common fill and stronger
label/side edges, removing the bottom selection stripe, header/pane joining
border and scrollbar gutter. Horizontal scrolling, status/focus controls and the
coordinator-before-Add-agent order remain. Rendered browser review is unverified.

## Visible-tab emphasis: 0.9.2

The user clarified that the selected tab means the conversation whose chat history
is currently visible, independently of running/idle/attention status. Their newer
direction doubles the top inset from 8 to 16 pixels, makes that tab bigger and
uses bold text only for its label. The selected tab is about 40 pixels tall with
a 13-pixel bold label; inactive tabs stay about 34 pixels with regular 12-pixel
labels. Both groups align at the pane. Cyan top/side edges and brighter fill
fading into the pane reinforce selection; status dots retain their own colors.
No bottom selection stripe or joining line returns. Mobile uses the same inset
and size distinction. All 75 existing tests and the production build pass;
rendered desktop/mobile review remains pending. No installation was restarted.

## Chat clipping and inactive tab fill: 0.9.3

The user wanted scrolling text to disappear before reaching the bottom of the
tabs and inactive tabs to share the chat-history background. The conversation
scroll viewport now starts twelve pixels inside the pane. This fixed inset stays
clear while content scrolls, preserving the folder-tab/pane connection. Inactive
worker/coordinator tabs use the pane fill across activity states; the earlier
amber attention background is removed, with status dots and top edges retained.
Selected size, bold label and fill treatment remain. Desktop/mobile share the
inset. All 75 tests and the production build pass; rendered review remains open.
No running installation or native daemon was updated/restarted.

## Current-conversation branching: 0.10.0

The user identified a branch ending at an earlier reply despite later conversation
messages being visible in its parent. Read-only native metadata and message checks
confirmed the app's default completed-turn cutoff excluded the newer exchange;
this was not random session mixing or just unloaded history. No private transcript
or native identifier is stored in source.

Branch chat now omits lastTurnId and takes the native current stored-history
snapshot, including persisted messages from an ongoing turn. Its copied partial
turn is interrupted only in the child; the parent keeps working and its questions
remain unanswered. Branch here still passes a validated completed-turn cutoff.
Both actions retain deferred goal continuation, worker limits and existing
settings. The composer no longer requires a completed reply to offer branching.

Two synthetic regressions failed before the correction; all 77 tests and the
production build now pass. Matching installed protocol/source and the official
App Server documentation confirm native snapshot handling. No real user branch
was created, rewritten, archived or interrupted for this validation. Existing
branches keep their old snapshot; after updating, make a fresh branch to include
a previously omitted exchange. Rendered review remains pending.

## RHEL 9 deployment and chat refinements: 0.11.0

The user approved genuine RHEL 9, an unprivileged systemd application process,
and reuse of an existing Codex/Beads account/profile. The later explicit layout
puts deployment code, templates, synthetic examples and tests in this public
project. AAP CaC and actual deployment settings belong only as whole-file Vault
ciphertext in private command-center-ng-secrets. The companion was created and
GitHub private visibility verified. Its scaffold has no actual payload yet.
The required Vault credential source has been asked for and remains undecided.
Target identity is recorded only in protected context/Beads, not public source.

The entry point is ansible/deploy_command_center.yml. Its first guard rejects
other platforms before target changes. It preserves existing auth and native
services, protects profile/project paths, refuses unrelated units and dirty or
divergent source, and deploys using the maintained installer. Its system unit
runs as the existing account. No new Codex/Dolt bootstrap or proxy setup is added.
All seven isolated real-Ansible fixtures, syntax checking, offline unit parsing
and production lint pass. This development machine was not a deployment target.
A live target run, shared AAP importer catalog integration, actual CaC capture,
credential bindings and browser access verification remain open.

Consecutive tool activity now appears in closed expandable groups, retaining
per-action detail controls and visible running/failure counts. Native question
cards and conversation messages stay separate. Draft editing stays enabled while
questions/attention block sending; Enter becomes a normal newline while blocked.
The existing backend send guard stays in force. Delayed send acknowledgment does
not erase newer typing. All 85 application tests and the production build pass.
Interactive browser review remains unperformed. No user installation was restarted.

## Local Claude management and remaining setup

The user explicitly selected local read-write Claude management through the
official Claude Agent SDK. This supersedes the older read-only/SSH proposal.
Use the existing local backend and native login/permissions; no remote monitoring,
new daemon or permission bypass. Claude integration is not implemented in 0.15.0.

Ordinary-chat unanswered-question tracking and fresh local Dolt provisioning plus
Beads initialization are approved follow-up work, not unanswered scope choices.
The working development server/trackers stay untouched during installer tests.
The AAP deployment target is confirmed, but actual encrypted payload/importer
bindings and a live rollout remain unfinished. Review the earlier credential
answer before treating the user's choice as missing; Machine and Vault credentials
are separate concerns. Model/effort controls are requested, not implemented.

## Worker sidebar, Markdown and branch review: 0.15.0

All linked current tasks are returned in a scrollable panel with total, in-progress,
needs-input and queued counts. Queued is based on actual unfinished prerequisites.
Task details allow direct answers/clarification through the existing worker input,
leaving Beads changes to the working agent. Worker-specific scheduled reports offer
1h/15min/5min/Never, persist cadence privately, wait for safe idle, respect pause,
and do not start turns during restoration. Instructions require vivid report
labels, project release/publication evidence and available structured questions.

Chat renders Markdown/GFM with raw HTML disabled and horizontally scrollable
tables. Branch summary review is a nonmodal card in the child tab. Each review
retains its own edits while switching tabs; blocked return errors name the parent
and offer Open parent. No request is answered or dismissed by navigation.
Source publication and updating the running installation are separate operations.
Interactive desktop/mobile review remains unperformed.

## Task records and historical checkpoints

Beads is the authoritative project backlog, including branch-associated records
outside the current conversation. The former copied status table was stale:
fresh Dolt/Beads setup, ordinary-chat questions, model controls and parent-handoff
errors are implemented and published. Their historical pending notes above are
release checkpoints, not a current implementation backlog. Later release entries
and actual task records take precedence.

The audit checked all 61 epic descendants plus standalone and branch-associated
records. Existing unfinished work remains in Beads; documented gaps for durable
decision summaries, real fresh RHEL 9 bootstrap and live report/dashboard/
notification acceptance now have explicit records. Browser visual review remains
in its older project branch. The deployment input record is AAP-owned. Do not
copy another conversation's input question into this chat or reopen completed
implementation work merely because its live acceptance is still unverified.

Read the relevant records before updating them. Use the next chat's own
conversation label, preserve other labels and ownership, and distinguish
unfinished implementation from validation or future design. No new feature,
deployment, live test, storage architecture or service is authorized by the audit.

## Git hook correction

Beads 1.3.2's native SessionStart hook generated an unconditional no-remote Git
rule when run from the non-Git parent workspace. Running the same bd prime
command inside this repository produced normal user-authorized Git wording.
The user explicitly asked to remove the generated restriction.

The supported resolved-tracker PRIME.md override is now installed. Its generic
source is maintained in Setup-Agentic-Dev-Environment/beads/PRIME.md. Exactly
five Git-authority wording entries were corrected; other workflow guidance,
native hooks, SSH settings and sandbox controls were preserved. Regenerated
workspace-root output was verified without the blanket prohibition, including
after the reported failure.

The previous session still had its original injected restriction and performed
no Git network operation for 0.6.0 or 0.7.0. This is not a repository-level GitHub
access restriction. In the next chat, inspect its actual current instructions and
existing user authorization before publication; do not treat the historical
generated ban as permanent policy or bypass active higher-priority instructions.

Historical environment template/rule commits in Setup-Agentic-Dev-Environment:
`800efccc95c0024acf146c9703085300383e5048` and
`4c83ae73dfd9f6390d788dd866768be109d6f235`. Keep workspace setup/rule document
copies synchronized when recording subsequent environment changes.

## Validation and recovery

All **63 regression checks** and the production build passed after prerequisite
changes. Shell syntax, metadata/privacy review, question rendering/navigation,
typed request targets and composer placement checks passed. Terminal tests with
simulated package commands verified yes, no and noninteractive consent paths.
A fresh staged home installation with a spaced target passed using existing
CLIs. No actual RPM, new CLI, tracker or service was installed during validation.
A clean minimal-RHEL bootstrap and interactive desktop/mobile rendering remain
unverified.

After the reported failure, shell/filesystem, local Git, Node/npm, the Beads
database, and native Codex socket/read requests were verified working. Files and
local commits survived. This Codex version does not support daemon status;
use the native socket for a read-only check rather than assuming that subcommand.
No owned asynchronous validation process or subagent remains running.

The latest capacity check did not reproduce the earlier critically low storage
condition. Recheck capacity before large builds/installations. No broad cleanup or deletion of other
projects' files is authorized. Keep secrets, actual private addresses/paths,
user transcripts and runtime configuration out of this public repository.

Validation for 0.14.0: the production build and all 61 tests that do not require
local sockets or installer writes under the home directory pass. Fixtures cover
concurrent opens/creates at the sixteen-worker boundary, branching, parent
navigation and read-only restoration of sixteen workers plus the coordinator.
The full suite was attempted; sandbox policy blocks its local Unix sockets and
installer home-directory fixtures. Interactive browser verification remains
unperformed. No live conversation was created or interrupted for these tests.

Validation for 0.15.0: all 109 application tests and the production build pass,
including real protocol/HTTP/installer fixtures, sixteen-worker boundaries,
report scheduling/restoration and request gates, dependency-derived task totals,
readonly task details, Markdown safety and named parent-handoff failures.
One older integration assertion still assumed four workers; it now uses the
shared capacity. Normal npm test ran these fixtures successfully in the parent
session; an alternate invocation encountered sandbox setup restrictions, so the
cause of earlier cross-invocation differences is not inferred. Interactive
browser review remains unperformed. No live approval, worker interruption,
service restart or VM deployment was performed for validation.

## Approved helper inspection and report queuing: 0.16.0

User explicitly approved read-only helper inspection for an exact pending approval,
including temporary source outside the project. ccng_read_approval_source enforces
current token/reference binding, bounded non-symlink source, sensitive/data-file
exclusions and hash rechecking before approval. It does not run helpers or change
native sandbox/approval policy. Remaining indirect-effect uncertainty stays manual.
Reports now queue when due during active work/questions and show queued/generating
state. Only one pending report accumulates; Never cancels unsent schedules and
completion starts a fresh delay. Existing request and handoff protections remain.
Comprehensive native request controls and local Claude SDK management are still
unfinished. SDK dependency version was checked; no live provider run was started.

The task-list viewport is capped at three visible rows on desktop and mobile;
all remaining tasks remain available by scrolling, and header totals include
the entire current list. This changes the viewport only, not task retrieval.

Validation for 0.16.0: all 113 application tests and the production build pass.
Synthetic helper fixtures verify request/token/worker binding, import references,
no execution, stale/changed-source rejection, symlink/sensitive/data/oversize
refusal and unchanged approval protections. Scheduler fixtures cover active work,
pending/missing requests, one queued report, generating state, Never cancellation,
fresh post-report delay and no interruption/answer. The three-row viewport was
checked through CSS/build review; interactive desktop/mobile review is pending.

0.16.0 implementation: `4248900ba0629b4400dd281755f0352f63870c59`. Consult current remote refs for publication.

## Native user requests and manual reporting: 0.17.0

Current Codex human requests render with worker identity, supported MCP form/
external controls and exact requested turn-scoped filesystem/network decisions.
Unsupported/legacy/unknown approval callbacks remain visible without auto-refusal.
Token refresh/attestation remain internal. Native confirmation, typed IDs,
coordinator exclusions and permission restrictions are tested. Report now after
Never queues/coalesces a report with normal delivery gates and no cadence change.
All 122 tests and build pass; no live approval or provider call was used.
Model/effort controls, the requested resizable sidebar/tab/version layout and
local official Claude SDK management are still unfinished. SDK package version
was checked, but no package installation or actual integration has occurred.

0.17.0 implementation: `63c5cf173eef5c295c8041e3151e29b933fc167c`. Check remote refs for publication.


## Worker model settings, flexible layout and report ownership: 0.18.0

Native model/effort controls, the resizable desktop sidebar, coordinator alignment,
full-width chat text and composer-footer version badge are implemented. The user
explicitly chose agent-owned report timing. CCNG recurring report polling/due-time
state is removed. Radio changes send one named Standard Task Report instruction,
coalesce unsent replacements and Never sends cancellation. Restoration preserves
selection but starts no turn and replays no instruction. Report now remains a
one-off request with exact native client identity and normal delivery gates.
The named format/timing/question guidance lives in server/worker-instructions.md.

All 129 tests and production build pass. No interactive browser review, live
provider timing test, global auto-review change, runtime restart or deployment.
Shared environment AGENTS runtime loading, official Claude SDK management,
fresh-install Dolt/Beads, ordinary-chat unanswered questions and actual AAP-to-TRA
CaC/live rollout remain unfinished; credential history review precedes re-asking.

0.18.0 implementation: `9aed87fb843463d3ec9cb23a27a21e87bef8cbce`. Consult current remote refs for publication.


## Proportionate coordinator helper review: 0.18.1

The user wants direct helper Python source read when necessary, without routinely
inspecting deeper dependencies. Base/restored/event guidance and the helper tool
description now state that boundary; project-reader rejection points to the
approval-source tool. Concrete unresolved concerns still require user review.
This is not permission to execute helpers, read credential/Vault data or approve
the quoted real action. The saved coordinator was found to retain its older tool
catalog without the helper reader. The existing reader now applies the same approval-scoped helper checks and
returns exact current bindings for directly referenced outside helpers. This
preserves that coordinator/history and native registration. Source publication
still requires an installation update before live behavior changes.

0.18.1 implementation: `ab05d4fb17544a9918dea7df2502b943f062a9b5`. Regression suite/build pass; installation not updated.


## Local providers, runtime rules and context refinements: 0.19.0

Implemented: official Claude Agent SDK0.3.212 with installed native CLI interface,
local headless history, managed streaming/send/interrupt and manual SDK requests;
shared local environment AGENTS import; worker-owned Beads ordinary-chat question
records and replies; confirmed fresh native Dolt/Beads installation;90ch maximum
chat text, hidden task assignees, natural-height first-three-row task viewport and
single-row model/effort controls without routine explanations. Current source
supersedes historical unfinished statuses above. See README for provider limits.

Root/subagents used separate source ownership and root reviewed integration.
External active Claude processes remain their own owners. Closing a tab keeps
managed work alive, closed-tab requests can be reopened, and app shutdown ends
SDK-owned processes while retaining native history. Model controls are managed-
process scoped; persistence across process restarts remains unverified. No live
model/approval, service restart or deployment is used for validation.

Remaining: actual AAP deployment/CaC/credential setup and live verification.
The original-chat audit found target/architecture choices but no captured Machine
or Vault source choice; a display acknowledgment is not an answered question.
The default environment template now allows7subagents+primary, but the live
user-level edit was blocked EROFS and automatically rejected for sandbox
escalation. Its application remains a separate blocked task, not a CCNG release.


Validation for0.19.0: all **163 application tests** and the production build pass.
Coverage includes real official-SDK reads of isolated native JSONL, local/external
ownership, streamed controls and exact callbacks, provider disconnect/restore
races, closed-tab pending requests, shared-source rereads/missing sources,
complete recorded chat questions, variable task-row sizing and isolated confirmed
Dolt/Beads installer fixtures. No live model/approval, development-host database
setup, runtime restart or deployment was used. Interactive browser/live provider
verification remains pending.

0.19.0 implementation: `d7d83b883a82dd73fae52e53d3d38b6ef82041af`. Source publication does not update a running installation.

## Approval helper directory correction: 0.19.1

Both coordinator readers use the pending command's native cwd for directly
referenced helpers, with worker cwd only for absent/null native cwd. Relative
source names in quoted subprocess argv lists match their equivalent absolute
paths. The older reader checks current approvals before worker-root realpath;
cross-directory ambiguity requires an exact token. Evidence includes cwd and
rejects directory changes before approval. Resolved hidden/sensitive paths remain
refused, including through relative names. Validation uses synthetic repositories
and never approves or executes the reported live action. Updating source does
not restart the user's running backend.

All172 application tests and the production build pass. Nine new synthetic
cases cover cwd/path matching, bindings, decoys, ambiguity, stale directory
evidence and resolved hidden/sensitive paths. A redirected test invocation
reported installer/integration file-wrapper failures without inner details;
the ordinary npm test invocation then passed all172. The separately tracked
test-environment discrepancy is not established as fixed by this reader patch.

0.19.1 implementation: `16006bccd4d7c17498ba26efed32d7b01ef46e51`.

## Older-history approval citation correction: 0.19.2

The coordinator reader exposed older user instructions while review searched
only recent messages. Bounded native page references now let review re-read the
exact page in the same worker and validate the actual user ID/quote. References
are tied to the open worker object, capped at 128 and contain no transcript text.
Other recent reads do not discard them; close/reopen or restart requires fresh
history inspection. Generated relays, branch summaries and assistant messages
cannot authorize actions. Recheck worker/request/token after asynchronous native
reads. No live approval, request replay, native permission change or service
restart is used for validation. Running installation update remains separate.

All **180 application tests** and the production build pass. Eight new synthetic
cases cover older citations and intervening reads, wrong quotes/provenance,
worker/reopen boundaries, unavailable/changed pages, resolved/closed-worker races,
bounded references and messages omitted by the response budget.

0.19.2 implementation: `3b3c868bc722c6abf7cb31b2abc2394e05fd8a0c`.

## Resizable overview sections: 0.20.0

Desktop worker and coordinator overviews have draggable horizontal boundaries
that resize both adjacent sections with independent scrolling and bounded
minimum heights. Keyboard controls and double-click reset are included. Heights
use existing browser preferences; mobile remains naturally stacked. Tasks keep
three rows by default and can show more when manually enlarged. No backend or
native permission changes, live model calls or running-service restart.

Validation: all183 application tests and production build pass, including
adjacent-section sizing, short-pair growth, separator semantics and browser
preference restoration/refusal checks. Interactive browser visual review remains
unperformed; no running installation was updated or restarted.

0.20.0 implementation: `76350c8ca73166dc001a5ea79f93974e3302911c`.

## Priority Standard Task Reports: 0.21.0

The shared report definition prioritizes due/explicit reports at the next safe
checkpoint using known evidence, then resumes work. Backend startup reloads
the installed MD; worker and coordinator runtime context carry the definition.
Report now precedes unsent summaries and reaches active Codex through native
steering/native message identity, or owned active Claude through SDK next
priority. Blocking requests, pause, handoff, failed/in-flight queue messages,
bounds, coalescing and external Claude ownership stay protected. No interrupts
or recurring CCNG timer. Focused coordinator checks and production build pass;
combined validation is recorded below.

## User-level systemd management: 0.22.0

The installed launcher supports service install/start/stop/restart/status/logs/
enable/disable/uninstall. The owner-only unit preserves supplied runtime options
and known non-secret native profile/config paths. Reinstall without options keeps
the existing owned unit, and unrelated/symlink units are refused. Installation
only reloads systemd; foreground migration and service start/enable are explicit.
No lingering/native daemon change or host activation was performed. The live
unit directory is outside the executing session writable roots; normal-terminal
installation remains necessary. See installation guide for exact commands.

Combined validation for0.22.0: all192 application tests and production build pass,
including six priority-report regressions and three user-service fixtures.
Systemd user-unit parser verification exits0 for a synthetic unit, with sandbox
bus/socket warnings; live manager activation is unverified. No installed copy,
live service, native daemon or lingering setting was changed by these tests.

0.21.0 report implementation: `b7856e84dc958f4e753b5d9693fca72d0c981b62`.
0.22.0 user-service implementation: `391a1f2fa57f5e324c4f22db3ce6688a86a45111`.

## Message author timestamps: 0.23.0

Conversation author headers display a24-hour browser-local clock, with full
date/source tooltip. Native timestamps are preferred; live receive time is
explicitly identified and remains stable through streaming/completion/refresh.
Historical untimed items stay unavailable. No separate transcript/time store
or native permission/provider-setting change. Older Claude SDK history can
omit native timestamps; no private transcript parser was added for this feature.

Validation for0.23.0: all200 application tests and production build pass. Eight
new timestamp checks cover provider/history mapping, stable streaming/refresh,
invalid/unknown times and local24-hour header rendering. No live model run or
running installation restart was used; interactive browser review is pending.

0.23.0 implementation: `45c2ac9df9d73df5a1aa64ccf3ad44a3d33da4bf`.

## 0.24.0 clipboard controls, concise concerns and branch return

Copy this sits left of Branch here and copies complete message text; each
fenced/indented Markdown block copies only its own exact code. Native clipboard
denial is surfaced rather than retried through another method. Browsers without
the API can use their supported legacy copy action, with focus/selection cleanup.
The header/favicon use a new simple generated cyan tower icon; its source asset
and reproducible prompt are documented in docs/brand-assets.md.

Coordinator instructions and the review tool's rationale description now request
short plain-language non-approval notes: the action, concern and actual user
decision/next step, normally two or three short lines and about sixty words.
Approval cards preserve line breaks. Existing notes, required evidence and native
approval safeguards remain intact; live model adherence has not been verified.

Restored unloaded branches now activate only on explicit summary/return actions,
then recheck native state. Named child errors distinguish pending requests,
active responses and an unavailable runtime. Read-only restore, exact questions,
parent delivery and archive retry protections remain.

All209 application tests and the production build pass. No browser executable
was available for interactive clipboard/layout verification. No live summary
turn was started, no request answered and no running installation restarted.
Update/restart and browser review remain separate from source publication.

0.24.0 implementation: `39b976a3f1c11db49ce36bef78a1e9a8163f91a7`.

## 0.24.1 service Beads routing correction

The existing user unit omitted explicit Beads tracker routing while worker CLI
commands used an existing shared tracker. Service generation now preserves
BEADS_DIR and BEADS_DOLT_SHARED_SERVER if supplied, alongside its existing
non-secret allowlist. It does not discover/select an alternate database, copy
credentials, initialize a tracker or start/migrate Dolt. Repeating install with
no runtime options still preserves the old unit; explicit options refresh it.

Failed task reads no longer display authoritative zero totals or a no-matches
suggestion in Link tasks. Exact errors and save protections remain. All210
application tests and production build pass. The live owner-only unit was read
but not changed; installation directories remain outside session writable roots.
Existing-unit registration with its original runtime options and the confirmed
tracker setting, restart, and actual task readback still need host verification.

0.24.1 implementation: `a7670529bc996896ecead487fb0a00679b6cbdbc`.

## 0.25.0 clipboard image input and report instruction recovery

Ctrl+V in the chat input adds removable image previews; image-only or captioned
messages use native Codex image inputs and official Claude SDK base64 blocks.
Draft images stay in per-chat browser memory across tab switches only; refresh
discards them. Newer text/images survive delayed send acknowledgements and
failed sends keep drafts. Pending questions still allow drafting but block send.
Supported types are PNG/JPEG/GIF/WebP, four images,4MiB each/8MiB total.

Authenticated message input has a12MiB request cap, other JSON routes retain
64KiB. Image signatures/base64/size/count are checked. Native history preserves
supported inline images; exact authenticated message/index URLs serve bytes,
while workspace snapshots omit image payloads. No remote URL fetch, arbitrary
local file read, upload directory, new attachment store or draft localStorage.
The native Codex receive cap is64MiB to accommodate image-bearing history pages;
a real native-protocol fixture exceeds the old16MiB cap without bloating SSE.
The nginx documentation example allows12m uploads; no live proxy was changed.

Report-setting delivery now shares safe active-turn priority with Report now,
follows queued reports and precedes ordinary summaries without bypassing failed
or in-flight messages. Failed settings allow explicit same-value retry. Saved
intervals are included in runtime instructions at native startup/new turns so
workers can reconcile without toggling the radio or replaying chat instructions.
Restoration alone remains read-only. Agent-managed timing remains selected,
with no CCNG recurring timer. Codex can follow timed instructions while active;
no documented app-server idle scheduler is established. Real native recurrence
and recovery after process termination are still unverified, not claimed fixed.

All231 tests and the production build pass. Installed Codex schema generation
confirmed image URL input shape without a daemon/model call; Claude native SDK
history fixtures preserve inline image content. No interactive browser paste
or live model image/schedule run was performed. The first expanded HTTP test
exposed a fixture missing Beads.context, which was corrected before final pass.
Running installation/systemd environment refresh remains a separate host step.

0.25.0 implementation: `a4c30659cf7150d777e9f767738721bb6b2e7196`.

## 0.26.0 CCNG timer and silent report requests

The user explicitly switched from agent-managed timing to a CCNG backend timer,
superseding the earlier no-CCNG-timer decision. The coordinator backend reads
existing saved per-worker interval metadata. After restoration, enabled sessions
queue one initial report and continue at their cadence; browser refresh and
reconciliation do not duplicate startup reports or reset deadlines. New radio
choices reset the next deadline; Never cancels unsent scheduled requests while
preserving explicit Report now and uncertain in-flight/failed actions. No missed
report bursts are replayed. Closing a tab removes its CCNG schedule.

One backend timer handles due work through existing bounded native queues,
without a coordinator model call per tick or scheduled-report completion. Native
questions, pause, permissions, ownership, unavailable runtimes and branch handoff
gates remain. Existing agent-owned report loops are canceled by the new runtime
instructions/one-off trigger, avoiding duplicate timing mechanisms. No new
service, attachment store or persistent message queue was added.

CCNG hides typed internal user report/control/coordinator-event inputs, including
restored Codex history through native client IDs or full-span UI metadata. Claude
uses official SDK synthetic input metadata; native history remains authoritative
and unchanged. Actual assistant reports, ordinary summaries and identical real
user-written text remain visible. Silence is presentation, not permission or
history deletion.

Long-running turns can release report bookkeeping when a new live completed
assistant message contains the four Standard Task Report sections in order, so
later timer reports do not wait for the whole project turn to end. This bounded
recognition changes no Beads task state or approval authority. Partial/stale/
quoted/code output stays pending; full native turn completion is a fallback.

The user separately raised interruption of CCNG-managed Claude on backend stop.
Read-only inspection confirms SDK query.close terminates its owned subprocess;
persistSession/resume retains history, not live execution. Native Claude has
background/attach commands, but supported local SDK detach/reattach compatibility
is not established. The user explicitly rejected a separate daemon/service after the assessment.
Keep current SDK ownership; no lifecycle change or restart-survival fix was made.

Validation for0.26.0: all246 application tests and the production build pass.
New checks cover saved startup intervals, no duplicate restore triggers, silent
native/SDK history, safe deferral/coalescing/Never and reports during active turns.
Live browser/provider cadence and actual running-installation update remain
separate; no model run, service restart or live unit change was used for tests.

0.26.0 implementation: `09b9f37bcbc11c47a92a543713c62e03dd55da69`.

## 0.27.0 current startup dashboard and report intervals

After saved-state loading, the coordinator requests one silent fresh startup
report per restored worker, including a one-off for Never. Existing timer/Report
now requests are reused; intervals/deadlines are not changed and Never still
means no periodic reports. Startup requests follow native questions, ownership,
pause, availability and handoff gates; errors remain visible without auto-retry.

The coordinator reads available native history, stored tasks/blockers and saved
interval/next-due metadata immediately and publishes sidebar progress. Fresh
startup results trigger finite, throttled per-worker updates rather than waiting
for every worker. Paused/unavailable coordination retains startup intent. Startup
inputs/events remain hidden; no repeated acknowledgements or summary loops.
Worker overview cards show Reports:1h/15min/5min/Never (Unknown if unavailable).

All251 application tests and production build pass, including57 coordinator
checks and15 restoration checks. Coverage includes startup coalescing, paused
Never workers, progressive results, preserved deadlines, loaded-state handoff
and coordinator sidebar publication. Running installation/model-generated
dashboard quality and browser presentation still need live acceptance. No
service restart, dependency installation or native permission change occurred.

0.27.0 implementation: `cfb0484f8b27670fc89a232a6a0e1b4a759d3bfa`.


## Mobile acceptance ownership

Responsive web layouts exist, but actual phone rendering/keyboard/approval flows
remain unverified. The user will test once the externally accessible site is
protected with htpasswd. That public nginx/htpasswd setup belongs to the other
AAP/infrastructure conversation; this chat tracks only CCNG UI acceptance. The
new mobile acceptance record is open, not a new unanswered deployment question.
Mobile notifications remain deferred and no native mobile app is selected.

The first-time walkthrough is in docs/installation.md. The user supplied their
actual update command, install.sh --update ./targetdir/, confirming the supported
installer update path with positional destination compatibility. Earlier advice
using the installed app launcher with --update was incorrect. The source wrapper
and installer entry points must be distinguished; do not request more logs merely
to establish the command already supplied.


The earlier per-user Codex location question is superseded by the user's approval
of the home default, custom prefix and managed Bash PATH approach. Its 0.48.0
candidate status and remaining verification are recorded above; it is no longer
waiting for a location decision. Native daemon boot management remains unchanged.
