# CCNG 2.x test review, part B (files 81-160 of `git ls-files tests`)

Revision: origin/main 26bc5fc (detached, clean). Reviewer: agent, read-only.

## Summary

- In scope: 80 files, 15,486 lines (71 `*.test.mjs`, 7 `verify-deployed-*`, 2 Python `unittest` files).
- Recommended for removal: about 1,350 lines (about 9 %). Most of it is CSS restatement, `main.tsx` source/AST text assertions, prompt-wording checks and tombstone checks. A further ~200 lines of copy-pasted TSX-loader boilerplate could go if the 26 UI files shared one loader (optional).
- Files with necessity below 5 (delete outright or delete most of the file): `worker-task-instructions` (1), `mobile-layout` (2), `message-history-ui` (3), `worker-aap-references` (3, keep its last test), `message-follow-up-ui` (4), `tab-layout` (4, keep the pure-function tests), `task-notification-controls` (4).
- The server/workspace race-condition suites are the core of the behaviour coverage: `integration`, `native-history-events`, `turn-delivery-race`, `unloaded-thread-input`, `request-reconnection`, `subagent-*`, `question-cards*`, `workspace-store`, `session-store`, `request-origin`, `tls-settings`. They exercise real modules against fake native RPC and must stay. The main problem in them is readability, not necessity.
- The 7 `verify-deployed-*` files are the automated functional tests against deployed software required by policy §13. All stay (necessity 9-10). Two of them are browser-console paste scripts, which is a §13 automation gap (see below).

Execution note: `node_modules` is absent and installs were not allowed, so most files fail with `ERR_MODULE_NOT_FOUND` (react, typescript, postcss, ws). The dependency-free files I ran all passed quickly: listen-address (10/10), request-referrals (3/3), task-report-format (6/6), worker-task-instructions (4/4). Speed was not measured beyond that.

Depth note: I read every small and medium file in full. For the large race suites (more than 300 lines) I read the setup, every test title and samples of the tests. Those ratings are based on test intent and structure, not on a check of every single assertion.

## Rating table

| File | Lines | Necessity 0-10 | Verdict | Reason |
| --- | ---: | :---: | --- | --- |
| integration.test.mjs | 1119 | 8 | trim (readability) | Real CodexRpc and Workspace against a WebSocket fake, plus HTTP auth/origin/CSRF, password bounds, worker cap and approvals. Security-relevant. Problem: very dense lines and one 75-line catch-all auth test (:1015-1090). |
| listen-address.test.mjs | 93 | 8 | keep | Pure route/interface selection with injected `ip` output. Guards against binding all interfaces by accident. |
| listeners.test.mjs | 80 | 8 | keep | Real listeners on 127.0.0.2/127.0.0.1, bind rollback (EADDRINUSE). |
| login-setup-ui.test.mjs | 181 | 6 | trim | Login component and submit handler are real behaviour. Delete the `main.tsx` regex test (:171-181) and the source grep (:169). |
| managed-agent-paths.test.mjs | 143 | 7 | keep | Path-escape and symlink rejection before provider calls. Security property. |
| managed-initializer.test.mjs | 43 | 7 | keep (could merge with workspace-layout :114) | Runs the installed `main.mjs --initialize-workspace` and checks idempotency. |
| message-follow-up-ui.test.mjs | 94 | 4 | trim heavily | :85-94 is a tombstone test for the withdrawn "rewind" feature (greps main.tsx/CSS for removed names). :80 is a regex on main.tsx. The other tests evaluate `send`/copy expressions cut out of main.tsx. |
| message-history-ui.test.mjs | 138 | 3 | delete (keep :71-109 only after extraction) | Asserts React hook dependency arrays and AST positions in main.tsx (:24-51), and the absence of a superseded prop (:125-138). Implementation detail, not behaviour. |
| message-time-ui.test.mjs | 31 | 7 | keep | Clock formatting and `<time>` semantics. |
| message-time.test.mjs | 85 | 8 | keep | Timestamp normalisation and ordering on a real Workspace. |
| mistral-coordinator.test.mjs | 131 | 7 | keep | Provider isolation in the Coordinator. |
| mistral-http.test.mjs | 60 | 6 | keep | App lifecycle with Mistral. |
| mistral-infrastructure.test.mjs | 37 | 6 | merge into mistral.test.mjs | Three small real checks. A separate file adds no value. |
| mistral-ui.test.mjs | 209 | 6 | trim | Card and form tests are real. The `AgentDialog`/`runtimeReady` extraction from main.tsx (:28-33) duplicates reboot-codex-ui. The AST `queued` extraction (:200-208) is fragile. |
| mistral-workspace.test.mjs | 216 | 7 | keep | Mistral lifecycle and handover on a real Workspace. |
| mistral.test.mjs | 149 | 8 | keep | ACP session binding, permission identity, cancellation. |
| mobile-chat-jump.test.mjs | 395 | 6 | trim | Real component with fake geometry. 20 tests, and the fallback-bounds variants :306-380 overlap a lot. Can be cut by about 80 lines. A deployed browser check also exists. |
| mobile-layout.test.mjs | 391 | 2 | delete (keep only the scroll-intent part, ~50 lines) | Restates `style.css` declaration values through postcss (:58-311) and JSX layout through the main.tsx AST. Pure change-detector. |
| native-history-events.test.mjs | 479 | 8 | keep | History/lifecycle race regressions on a real Workspace. |
| native-message-question-ui.test.mjs | 487 | 5 | trim | Component tests are fine. Remove the main.tsx prop-text equality and regex blocks (:325-345, :88-90-style lines, :245, :67) and the duplicated draft-sharing setup. |
| native-message-question.test.mjs | 360 | 7 | keep | Exact question binding and replay protection. |
| native-requests.test.mjs | 90 | 8 | keep | MCP/permission answer shapes: exact-grant property. |
| open-questions.test.mjs | 102 | 6 | keep | Small component behaviour. |
| overview-sections.test.mjs | 230 | 6 | keep | Real component: resize and keyboard separators. |
| per-user-codex.test.mjs | 175 | 6 | keep | Runs the real `install.sh` with stubs. Complex shell monkeypatching (:20-40), but this is real installer behaviour. |
| persistent-question-cards.test.mjs | 432 | 5 | trim | 25 tests. The App/main.tsx AST tests (:283-362) duplicate the draft-sharing tests in native-message-question-ui. |
| prerequisites.test.mjs | 55 | 7 | keep | "Never invoke sudo" is a safety property. |
| progress-updater.test.mjs | 135 | 7 | keep | Slot and ownership races. |
| question-cards-http.test.mjs | 102 | 7 | keep | Auth/origin on the saved-card routes. |
| question-cards-workspace.test.mjs | 352 | 6 | trim | 25 tests. The inline-binding variants (:220-352) overlap native-message-question. Can be cut by about 60 lines. |
| question-cards.test.mjs | 181 | 7 | keep | Beads persistence, dedup, credential-shaped rejection. |
| quiet-status-visibility.test.mjs | 238 | 6 | trim | The "616 turns" test (:27-34) is an arbitrary count. The rest is real filtering logic. |
| reboot-codex-ui.test.mjs | 174 | 5 | keep coverage, simplify | Real picker behaviour, but through a hand-written hooks emulator (:38-74) and `AgentDialog` cut out of main.tsx. |
| reboot-runtime.test.mjs | 172 | 7 | keep | Late daemon connection and membership save through `createApp`. |
| recap-length.test.mjs | 79 | 7 | keep | Recap compaction logic. |
| report-messages.test.mjs | 305 | 7 | keep | Internal-input provenance. Prevents prose from being treated as an authority. |
| request-origin.test.mjs | 51 | 9 | keep | CSRF/Origin security property. |
| request-reconnection.test.mjs | 338 | 7 | keep (merge overload tests :81-157) | Retry bounds and stale-attachment guards. |
| request-referrals.test.mjs | 68 | 8 | keep | Approval fingerprints. Outcomes never become an authority. |
| resizable-composer.test.mjs | 259 | 6 | trim | Delete :203-212 (regex on effect source text and its deps array). The rest is real behaviour. |
| runtime-config.test.mjs | 280 | 7 | keep | Config precedence, FIFO rejection, path resolution. |
| runtime-options.test.mjs | 97 | 6 | trim | :60-63 matches help text against ~10 phrases. :65 already proves that help runs. |
| session-store.test.mjs | 149 | 9 | keep | Hashed sessions, expiry, revocation, symlinks. Security. |
| shell-path.test.mjs | 123 | 8 | keep | Profile editing safety, real bash sourcing. |
| site-update.test.mjs | 116 | 6 | keep, extract effect | Real "do not lose drafts on reload" logic, but cut out of main.tsx by AST (:11-21). |
| subagent-coordinator.test.mjs | 194 | 7 | keep | Child-request authority. |
| subagent-http.test.mjs | 199 | 7 | keep | HTTP layer of the child requests. |
| subagent-requests.test.mjs | 320 | 7 | keep | Lineage proof, foreign-callback isolation. |
| tab-attention.test.mjs | 362 | 6 | trim | `tabAttentionView` tests are real. The main.tsx wiring and theme tests (:276-362) evaluate cut-out JSX expressions. |
| tab-layout.test.mjs | 172 | 4 | trim heavily | Keep the pure `tabGridLayout`/`tabScrollOffset` tests. Delete the CSS snapshot (:74-118, 30 declaration equalities) and the main.tsx regex test (:120-141). |
| tab-reorder.test.mjs | 126 | 8 | keep | Pointer/drag logic module. |
| task-input-context.test.mjs | 253 | 6 | trim | Parser tests are real. :178-226 match prompt wording (duplicated in worker-ui :137). |
| task-notification-controls.test.mjs | 40 | 4 | merge test 2 into task-notifications, delete test 1 | Test 1 matches the exact tooltip text. Test 2 (stopPropagation) is real. |
| task-notifications.test.mjs | 171 | 8 | keep | Notification state machine. |
| task-ping-schedule-ui.test.mjs | 56 | 5 | trim | Delete :42-56 (compares JSX attribute source text from main.tsx). |
| task-ping.test.mjs | 201 | 8 | keep | Cadence, no catch-up bursts, no restarts. |
| task-report-format.test.mjs | 71 | 7 | trim | Validator tests :10-60 are real. Test :62-71 matches prompt wording. Keep only the `includes(REPORT_FORMAT_INSTRUCTIONS)` lines. |
| test_command_center_codex_boot.py | 201 | 7 | keep | Runs the real Ansible boot block locally and checks idempotency (`changed=0`). |
| test_command_center_managed_deployment.py | 368 | 5 | trim | Installer pty and initializer execution tests (:106-153) are real. :171-368 asserts playbook YAML structure, task-name order and substrings: a playbook snapshot. Keep the safety-gate ordering checks (:186-197). |
| theme-colors.test.mjs | 149 | 5 | trim | WCAG contrast computation (:65-149) is a real accessibility property: keep. :53-63 is a hex-palette snapshot: delete. |
| theme-switcher.test.mjs | 64 | 7 | keep | Keyboard menu behaviour (Escape must not interrupt the agent). |
| tls-settings.test.mjs | 88 | 9 | keep | Real openssl certs, no key leakage, expiry. |
| turn-delivery-race.test.mjs | 207 | 8 | keep | Retry-once and no duplicate sends. |
| unloaded-thread-input.test.mjs | 236 | 8 | keep | Resume and authority guards. |
| user-service.test.mjs | 180 | 8 | keep | Generated unit content. Secrets are never written. |
| verify-deployed-background-activity.js | 68 | 9 | keep | §13 deployed test (browser console). |
| verify-deployed-branch-topic.mjs | 66 | 10 | keep | §13 deployed test. |
| verify-deployed-claude.mjs | 40 | 9 | keep | §13 live provider check. |
| verify-deployed-history.mjs | 52 | 10 | keep | §13 deployed test. |
| verify-deployed-managed-projects.mjs | 112 | 10 | keep | §13 deployed test. |
| verify-deployed-mobile-jump.js | 59 | 9 | keep | §13 deployed test (browser console). |
| verify-deployed-question-cards.mjs | 137 | 10 | keep | §13 deployed test. |
| worker-aap-references.test.mjs | 63 | 3 | delete tests 1-3, keep test 4 | :9-52 assert prompt wording of worker-instructions.md. :54-63 checks real instruction-context assembly per provider/role. |
| worker-activity.test.mjs | 131 | 7 | keep | Activity scoping per worker. |
| worker-settings-compact.test.mjs | 216 | 5 | trim | Component tests are fine. The main.tsx AST action extraction (:181-195) is fragile. |
| worker-task-instructions.test.mjs | 42 | 1 | delete | 100 % regex on prompt prose, including a tombstone for withdrawn "Goals" (:22-25). |
| worker-ui.test.mjs | 300 | 6 | trim | Markdown safety (:80), clipboard and request routing are real. :137-144 duplicates task-input-context wording. Several pure label/markup checks. |
| workspace-layout.test.mjs | 122 | 8 | keep | Symlink/traversal safety for project creation. |
| workspace-state-order.test.mjs | 597 | 6 | keep coverage, extract effect | Login/reconnect race regressions are valuable, but the effect is cut out of main.tsx by AST (:11-36). Overlapping recovery variants (:405-530) could be cut by about 40 lines. |
| workspace-store.test.mjs | 599 | 8 | keep | Private, atomic store and restoration. |

## Detailed findings

### 1. Tests coupled to `src/main.tsx` source text and AST (cross-cutting, largest issue)

- **Location:** 14 files, 3,625 lines in this half: login-setup-ui, message-follow-up-ui, message-history-ui, mistral-ui, mobile-layout, native-message-question-ui, persistent-question-cards, reboot-codex-ui, site-update, tab-attention, tab-layout, task-ping-schedule-ui, worker-settings-compact, workspace-state-order.
- **Evidence:**
  - `message-history-ui.test.mjs:9-19` finds `const` declarations by name, then evaluates their *dependency arrays* (`hooks.get(name).arguments[1]`).
  - `native-message-question-ui.test.mjs:336-342` contains `assert.equal(props.key, 'JSON.stringify([activeId, message.id])')` and `assert.match(main, /<MessageText message=\{message\} \/>\{message.type === 'assistant' && <NativeMessageQuestions/)`.
  - `task-ping-schedule-ui.test.mjs:52-55` contains `assert.equal(control.connected, "runtimeReady(state, 'codex')")`.
  - `tab-layout.test.mjs:132-140` uses `assert.match(text, /desktopTabRows.current = tabLayout.twoRows && !compactLayout/)`.
  - `reboot-codex-ui.test.mjs:38-74` re-implements `useState/useRef/useEffect` to run a function cut out of main.tsx.
- **Problem:** Any rename, reformat or refactor of main.tsx breaks these tests without any behaviour change. The tests inject the closure variables themselves (`new Function(...Object.keys(environment), code)`), so they cannot detect wrong wiring. They only re-check that the text is the same. They also lock in the current structure, which makes the refactoring that would fix them harder.
- **Lean alternative:** Move the extracted logic into small modules that the tests can import directly: `AgentDialog`, the workspace connection/recovery effect, the site-update effect, `messageQuestionBlocked`/`ownQuestionHandoff`. The existing component tests (for example open-questions and theme-switcher) already work this way. Delete pure text/prop-equality assertions. Cover wiring with the deployed browser checks instead.
- **Coverage that must stay:** the login-generation and reconnect races (workspace-state-order), "refresh never discards drafts" (site-update), the picker never claiming "no conversations" on failure (reboot-codex-ui), and handoff gates for question answers (native-message-question-ui :262-299).

### 2. CSS declaration restatement

- **Location:** `mobile-layout.test.mjs:58-311` (about 330 lines), `tab-layout.test.mjs:74-118`, `theme-colors.test.mjs:53-63`.
- **Evidence:** `tab-layout.test.mjs:87` asserts the exact `--tab-width` formula string. `mobile-layout.test.mjs:126-129` contains `assert.deepEqual(properties('.app-shell', ...), { height: 'auto', 'min-height': '100dvh', overflow: 'visible' })`.
- **Problem:** These assertions copy the stylesheet. Every CSS edit needs the same edit in the test, and none of them proves that the layout renders correctly. A browser would be needed for that. The comment at `mobile-layout.test.mjs:20-21` admits this: "not browser layout emulation".
- **Lean alternative:** Delete them. Keep `verify-deployed-mobile-jump.js` (real browser) and the theme-colors WCAG contrast computation, which derives a real property instead of restating values.
- **Must stay:** contrast thresholds (theme-colors :65-149) and the `DesktopChatScrollIntent` behaviour (mobile-layout :343-391; move it to its own small test).

### 3. Prompt and instruction wording assertions

- **Location:** `worker-task-instructions.test.mjs` (whole file), `worker-aap-references.test.mjs:9-52`, `task-input-context.test.mjs:178-226`, `task-report-format.test.mjs:62-71`, `worker-ui.test.mjs:137-144`.
- **Evidence:** `worker-task-instructions.test.mjs:36` contains `assert.match(section, /Do not keep an empty loop running to\nmanufacture progress/)`. The test even pins line breaks inside the prose.
- **Problem:** Reworded LLM guidance fails the test while behaviour stays the same. The reverse also holds: model behaviour is not tested at all. These tests protect text, not features.
- **Lean alternative:** Delete. If a contract matters, assert it structurally. For example, keep `assert.ok(WORKER_REPORT_REQUEST.includes(REPORT_FORMAT_INSTRUCTIONS))` (task-report-format :68-69) and the instruction-context assembly (worker-aap-references :54-63).

### 4. Tombstone tests for removed features

- `message-follow-up-ui.test.mjs:85-94` (rewind), `worker-task-instructions.test.mjs:22-25` (Goals), `message-history-ui.test.mjs:125-138` ("superseded background bucket"), `theme-colors.test.mjs:62`.
- These grep source code for names that no longer exist. Git history already records the removal, so the tests protect nothing. Delete.

### 5. Readability of the behaviour suites (keep, but make clearer)

- **Evidence:**
  - `integration.test.mjs:23-24`: ten `const`/`let` declarations on one line.
  - `fixture()` (:22-82) is a 60-line protocol fake.
  - :1015-1090 tests auth, CSRF, image upload, answer timeout and logout in one test.
  - Many lines chain 2-4 `assert`s with `;`. The same style appears in native-message-question-ui and persistent-question-cards.
- **Problem:** When a test fails, its name does not say what broke. Reviewing the tests costs more than reviewing the code. This conflicts with policy §4 (readability is a primary acceptance criterion).
- **Lean alternative:** One statement per line. Split :1015-1090 into "unauthenticated is rejected", "cross-origin writes rejected", "image round trip", "logout revokes". Move the repeated `createApp` + `setPassword` + login + `post` block (:113-125, :147-160, :1015-1031) into one local helper in the same file.

### 6. Duplication across files

- `AgentDialog`/`runtimeReady` are extracted and tested in both mistral-ui (:28-33, :54-64) and reboot-codex-ui.
- The answer-draft sharing between inline and sidebar editors is tested in both native-message-question-ui (:195-247, :365-487) and persistent-question-cards (:283-422).
- The `taskInputMessage` wording is tested in worker-ui :137 and task-input-context :178.
- Initializer idempotency: managed-initializer :25 and workspace-layout :114 (different entry points; low priority).
- Each of 26 UI files repeats the same 5-10 lines of `transpileModule` + react-URL rewrite boilerplate. One shared `tests/tsx-loader.mjs` would remove about 200 lines. This is optional, because the owner is wary of helpers. Several files (mistral-ui :11-23, worker-ui :11-20) already re-implement a recursive version of it.

### 7. Python managed-deployment test

- **Evidence:** `test_command_center_managed_deployment.py:154-169` and :171-197 assert task-name order and argument substrings of `ansible/deploy_command_center.yml`, for example `self.assertIn("^2[.]", condition)`.
- **Problem:** This is a playbook snapshot. Policy §13 makes the full AAP end-to-end run the acceptance test, and that run proves order and effect for real.
- **Keep:** the real execution tests (:106-153) and the "legacy gate runs before any mutating task" ordering check (:186-197), which protects real installations. Trim the rest.

### 8. Deployed functional tests (§13)

- All 7 `verify-deployed-*` files stay. They are documented in README.md (:411, :430, :466, :488, :509, :685) and docs/installation.md:771.
- **Gap:** `verify-deployed-mobile-jump.js` and `verify-deployed-background-activity.js` must be pasted into a browser console by hand (README :509). They print JSON PASS/FAIL, but nothing runs them automatically, so they fall short of §13 "repeatable automated". The missing browser automation should be recorded as a gap. A new framework needs owner consultation per §13, so I do not propose adding one here.
- None of the verify-deployed or Python tests are part of `npm test` (`node --test tests/*.test.mjs`). That is correct, but the README should make clear which command runs which tier.

## Cross-cutting patterns (short)

1. Extracting code from main.tsx by AST and evaluating it with `new Function` (14 files). This is the main source of fragility and of hidden low-necessity assertions.
2. CSS and prompt text restated as assertions.
3. Tombstone greps for removed features.
4. Very long test titles that list 3-5 properties ("... without X, Y or Z"). Each test then checks many unrelated things, which hurts both diagnosis and KISS.
5. Behaviour coverage in the server suites is strong and protects real security and race properties. Do not reduce those suites. Make them easier to read instead.
