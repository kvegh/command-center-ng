# Frontend review: src/, index.html, vite.config.mjs, tsconfig.json

Reviewed revision: origin/main 26bc5fc (detached checkout at the review checkout). Read-only review. `tsc` was not run because node_modules is absent.

## Summary

- **Scope:** 53 files under `src/`, 5,368 text lines (main.tsx 874, style.css 1,128), plus index.html, vite.config.mjs and tsconfig.json (33 lines), so about 5,400 lines. Two PNGs are also in scope (682 KB together).
- **Overall:** the code is not bloated by frameworks or dependencies. Most small files have one clear purpose and their own tests. The excess comes from three things. Code was left behind when features were replaced (one confirmed dead component, dead CSS). CSS was added version by version as patches (hard-coded dark colours that need 186 light-theme overrides, and overlapping breakpoint blocks). `main.tsx` grew into a single 590-line `App` with 38 `useState`, 22 `useRef` and 18 effects, and with JSX lines up to 4,000 characters.
- **Confirmed defects:** one. Heights for the `subagents` and `subagent-questions` overview sections are never saved, because the storage whitelist is out of date. Everything else below is dead code, duplication or a readability/maintenance cost.
- **Estimated removable lines:** about 300 (about 5-6%) with no feature loss. About 90 of these are low risk (dead code and dead CSS, plus small duplications). Most of the rest is CSS token consolidation at medium risk. Restructuring `main.tsx` removes few lines but greatly improves readability.
- **Assets:** `airport-control-tower.png` (492 KB) is not used by any code; the docs keep it on purpose. `command-center-icon.png` is 1254x1254 / 190 KB but is shown at 30x32 px and as the favicon.

---

## 1. Dead "Review branch summary" flow (BranchSummaryReview and returnReviews)

- **Location:** `src/branch-summary-review.tsx:1-38`; `src/main.tsx:35, 330 (returnReviews state), 433, 436, 464, 476, 606, 610, 862 (render)`; `src/escape-interrupt.ts:15` (`.branch-summary-review` selector); `src/style.css:356, 360-364, 441, 800` (`.return-dialog`, `.branch-summary-review`).
- **Evidence:** `returnReviews` starts as `[]` and the code never adds to it. The only `setReturnReviews` calls *remove* ids (`main.tsx:862`: `setReturnReviews(ids => ids.filter(...))`). Commit e7bb5e0 ("Add safe background branch handoff") deleted the only adder, `setReturnReviews(ids => ids.includes(active.id) ? ids : [...ids, active.id])`, and replaced the flow with `BranchHandoff` ("Hand back & close"). The same commit removed "Return summary" / "Send summary & close" from docs/usage.md. No current doc mentions this UI.
- **Problem:** The component and its CSS can never render. The `returnReviews` checks in four places (approval focus, site reload guard, composer focus, render) are always false, and they make the modal-blocking conditions harder to read. Tests still exercise the dead component (`tests/worker-ui.test.mjs:30,148-155`, `tests/site-update.test.mjs:74`).
- **Lean alternative:** Delete the file, the state, its four conditions, the render block, the CSS and the escape-interrupt selector. Update the two tests.
- **Features to preserve:** Branch "Hand back & close" (`BranchHandoff`), "Back to parent" and "Branch here". None of these depend on this code.
- **Estimated effect:** about 50 lines in `src/` (plus about 10 test lines). Low risk.
- **Necessity of current code:** 0/10.
- **Cross-scope hint for the server reviewer (not verified in depth):** `server/main.mjs:382-383` (`summary`, `return` actions) → `workspace.summarize` (`server/workspace.mjs:1676`) and `returnToParent` (`:1715`) were called only by this component. They are probably dead too.

## 2. main.tsx: one 590-line App component with very long JSX lines

- **Location:** `src/main.tsx:279-872`. Longest lines: `:774` (4,010 chars, the whole worker tab), `:863` (3,639, the whole composer), `:862` (2,917, the conversation pane), `:736` (2,176, a message row), `:67` (1,614, the `Agent` type), `:844` (1,568, the settings section).
- **Evidence:** In `App`: 38 `useState`, 22 `useRef`, 12 `useEffect`, 6 `useLayoutEffect`, 4 `useMemo`, 3 `useCallback`. `TaskDialog` (`:138-171`) and `AgentDialog` (`:173-228`) live in the same file. The overview is a 35-line inline array of section objects with inline JSX (`:810-845`).
- **Problem:** Readability is the main maintenance cost. A single line holds a tab's pointer, drag, keyboard, close, move and handoff logic, so it cannot be reviewed, diffed or blamed in a useful way. This is the opposite of the "small files with a coherent purpose" style the rest of `src/` follows.
- **Lean alternative (no behaviour change):** Format the JSX over multiple lines. Extract these presentational pieces that already receive everything as props:
  - `WorkerTab` (`:771-775`)
  - `ProjectOverview` (the sections array `:810-845`)
  - `Composer` (`:863`)
  - `MessageRow` (body of `:736-743`)
  - `TaskDialog` / `AgentDialog` into their own files

  Keep state ownership in `App`. No state library or context is needed.
- **Features to preserve:** All of them. This is mechanical extraction. Tests that compile `main.tsx` fragments by AST (e.g. `tests/message-history-ui.test.mjs`, `tests/site-update.test.mjs`, `tests/child-request-ui.test.mjs:187-221`) depend on the current source shape and need updating.
- **Estimated effect:** about 0-30 lines removed, but most of the file becomes reviewable. Medium risk (test coupling, not runtime).
- **Necessity of current shape:** 3/10.
- **Criticality:** 5/10. Architectural layout of the main file; worth doing before further feature work.

## 3. CSS: hard-coded colours force 186 light-theme overrides

- **Location:** `src/style.css`. There are 357 hard-coded hex colours, 186 `:root[data-theme="light"]` selectors and 27 `contrastful` selectors. Tokens are defined at `:1-18`, `:692-734`.
- **Evidence:** Base rules embed dark-theme colours directly, e.g. `.context-label { color: #7e94b2 }` (`:143`), `.goal-row h2 { color: #e4eefc }` (`:145`), `.status { color: #9eafc6 }` (`:146`), `.empty-workspace { background: #131b28 }` (`:296`). The light theme then repeats a selector for each of them (`:750-1000`), e.g. `:root[data-theme="light"] .question-heading { color: #5c3b07; }` (`:923`).
- **Problem:** Every new rule needs two or three colour definitions. A missing override makes the light theme silently wrong. Theme blocks make up roughly a quarter of the stylesheet.
- **Lean alternative:** Map the repeated hard-coded colours to a small set of semantic tokens (e.g. `--text-dim`, `--text-strong`, `--surface-sunken`, `--amber-text`). Each theme then redefines only the tokens. Do it step by step, one component group at a time. `tests/theme-colors.test.mjs` already covers contrast.
- **Features to preserve:** Classic, Contrastful and Light themes. Exact colours and contrast (no content or visual change intended).
- **Estimated effect:** about 100-150 lines. Medium risk (visual regressions; rendered review required).
- **Necessity of current code:** 4/10.
- **Criticality:** 4/10.

## 4. CSS: breakpoint rules layered as patches

- **Location:** `src/style.css` media blocks at `:383, :386-457 (max 760), :472, :488-503 (min 901), :504-508 (max 900), :600-606, :608, :624-644, :645-648, :1032, :1042, :1053-1125 (compact query)`.
- **Evidence:** The same selectors are redefined many times: `.topbar` 6× (`:40, 387, 480, 601, 737, 1071`), `.context` 6×, `.workspace` 5×, `.composer` 5×, `.workspace-frame` 4×, `.overview-sections` 4×. Some earlier rules are fully overridden. For example, `.agent-panel { height: calc(100dvh - 145px); max-height: 1000px }` (`:384`) and `.agent-panel { height: calc(100dvh - 130px) }` (`:412`) can never apply, because `.workspace-frame .agent-panel { height: 100%; max-height: none }` (`:483`) has higher specificity and the panel is always inside `.workspace-frame`. Then `:1080` overrides it again for compact.
- **Problem:** The effective style for one element can only be worked out by reading 4-6 blocks. Overridden declarations stay in the file as dead weight. This matches the version history in docs/frontend.md: each layout change was appended rather than merged.
- **Lean alternative:** Merge into one desktop block (`min-width: 901px`), one compact block (the existing `compactLayoutQuery`) and the few small-phone tweaks. Delete declarations that are always overridden.
- **Features to preserve:** The approved mobile layout (docs/frontend.md "Approved mobile layout"): 30-line history, six-line composer, no resize controls on mobile, coarse-pointer landscape treated as compact. `tests/mobile-layout.test.mjs` checks parts of this.
- **Estimated effect:** about 40-80 lines. Medium risk (needs rendered phone/desktop check).
- **Necessity of current code:** 3/10.
- **Criticality:** 3/10.

## 5. Dead CSS selectors

- **Location / evidence (grep shows 0 references in src/*.ts(x) and index.html):**
  - `.agent-actions` `:44`
  - `.attention-mark` `:319, :924`
  - `.conversation-top` `:192-193, :428-429, :756-757, :822-823`
  - `.footer-line` `:294`
  - `.question-heading` `:318, :923`
  - `.task-count` `:165, :996`
  - `.tiny-dot` `:228, :824`
  - `.workspace-footer` `:292-293, :443-444, :759, :832`

  (`.task-list-item` is generated by remark-gfm and is in use.)
- **Problem:** These are left over from removed markup.
- **Lean alternative:** Delete them. Where a theme override selector list includes them (e.g. `:756-759`, `:822-832`), remove only those list entries.
- **Features to preserve:** None affected.
- **Estimated effect:** about 20-25 lines. Low risk.
- **Necessity:** 0/10.

## 6. The same answer draft is stored in up to four places

- **Location:** `src/main.tsx:284-285` (`messageQuestionInputs`, `questionCardInputs`), `:721-732` (`retainedQuestionInputs` merge), `:736-742` (inline → saved sync), `:834-841` (saved → inline sync); `src/native-message-questions.tsx:19-27, 80-89` (local state plus a merge of own/saved); `src/persistent-question-cards.tsx:20-35` (local draft/delivery/error mirrored to `changeInput`).
- **Evidence:** An inline native question can have a saved sidebar card. To keep the two in step, `App` keeps two maps keyed differently (`[threadId, messageId, questionIndex]` vs `[threadId, cardId]`), syncs them in both directions in two inline handlers, and merges them again in a memo. `NativeMessageQuestions` then merges `own`/`saved` a third time (`:84-85`), using the same `['submitted','unconfirmed','submitting'].find(...)` precedence rule that is duplicated at `main.tsx:727`. Each item component also keeps local fallback state, even though `main.tsx` always passes `changeInput`.
- **Problem:** The key feature here is a shared send latch, so that an inline and a sidebar copy cannot both send. That latch is spread across five places, which makes changes risky. The `delivery: null` vs `'pending'` translation (`:741`, `:839`) shows the two shapes have drifted apart.
- **Lean alternative:** Keep one map keyed by saved card id when a card exists, and by native key otherwise. Resolve the key once (a single `questionKey(card|question)` helper). Make both item components fully controlled (remove the local `useState` fallbacks). The latch then lives in one entry.
- **Features to preserve:** Drafts survive tab switches in memory. A single send per question across inline and sidebar copies. Unconfirmed delivery is never resent. Dismissal state is shown inline. The reload guard reads unsent answers (`main.tsx:469-470`).
- **Estimated effect:** about 30-40 lines. Medium risk (send-once semantics; `tests/persistent-question-cards.test.mjs` and `tests/native-message-question-ui.test.mjs` cover it).
- **Necessity of current code:** 4/10.
- **Criticality:** 5/10.

## 7. The modal "blocked" condition is repeated four times

- **Location:** `src/main.tsx:433, 464, 606, 658` (plus the `document.querySelector('dialog[open], .resizing')` DOM probes at `:440` and `:658`).
- **Evidence:** `dialog || branchTopic || taskAgent || taskQuestion || returnReviews… || tabDrag` is retyped with small differences each time (`:606` omits `taskQuestion` and `tabDrag`; `:464` uses `returnReviews.length`).
- **Problem:** The subsets differ without a stated reason, so it is unclear whether that is intended. Each new dialog has to be added in four places.
- **Lean alternative:** Compute `const modalOpen = !!(dialog || branchTopic || taskAgent || taskQuestion)` once. Use it plus explicit extras (`tabDrag`, `busy`) where needed. Together with finding 1 this removes `returnReviews` from all of them.
- **Features to preserve:** Approval focus return, Escape-to-interrupt suppression, deferred site reload, composer focus on tab selection.
- **Estimated effect:** about 5 lines, clearer conditions. Low risk (check whether the omission at `:606` is intended).
- **Necessity:** 3/10.

## 8. Duplicated schema-form, request-details and review markup across request cards

- **Location:** `src/native-request-card.tsx:197-202` vs `src/mistral-request-card.tsx:64-69` (form fields); `claude-request-card.tsx:64`, `mistral-request-card.tsx:73`, `native-request-card.tsx:207` ("Native request details" `<details>`); `claude-request-card.tsx:40-42` vs `native-request-card.tsx:181-183` (coordinator review paragraph).
- **Evidence:** The boolean/array/options/input field renderer is copied almost character for character, including the `type`/`format` → input-type mapping and the `maxLength={Math.min(8000, …)}` clamp. Both already use the shared `formFields`/`formContent` from `server/native-requests.mjs`.
- **Problem:** A fix to one copy (e.g. a new format) is easily missed in the other.
- **Lean alternative:** Add a small `SchemaFields({ fields, content, setContent })` component, a `RequestDetails({ question })` component and a `CoordinatorReview({ review })` component in one shared file.
- **Features to preserve:** MCP/Claude elicitation forms, Mistral forms, read-only native details, coordinator review display.
- **Estimated effect:** about 15 lines (each line is long, so more like 3 KB of source). Low risk.
- **Necessity of duplication:** 2/10.

## 9. "Needs input" task classification is re-implemented on the client

- **Location:** `src/coordinator-worker-card.tsx:21-35`, `src/task-discussion.tsx:67-74`, `src/task-notifications.ts:27-39`. Server source of truth: `server/task-summary.mjs:3-13`.
- **Evidence:** All three repeat the server's `inputStates`, `terminalStates` and `blockedBy && state !== 'in_progress'` rules with the same `replace(/[ _-]/g,'').toLowerCase()` normalisation. `taskSummary` already projects `displayState: 'needs_input' | 'queued'` onto `agent.tasks`. `tab-attention.ts:61` simply uses `task.displayState === 'needs_input'`.
- **Problem:** There are four copies of one rule. `coordinator-worker-card` gets already-projected `worker.tasks` and classifies them again.
- **Lean alternative:** In `coordinator-worker-card`, filter `worker.tasks` by `displayState === 'needs_input'`. Raw tracker rows (notifications need completed tasks; the task-detail endpoint returns raw rows) cannot use the projection. For those, export one `taskNeedsInput(task)` from a shared `.mjs`, as `progress-recap.mjs` and `native-requests.mjs` already are.
- **Features to preserve:** Coordinator "Needs input" lists, task dialog status labels, desktop alerts on needs-input/completed/error.
- **Estimated effect:** about 15 lines. Low risk.
- **Necessity of duplication:** 2/10.

## 10. Overview section height whitelist is out of date (confirmed defect, minor)

- **Location:** `src/browser-workspace.ts:33`.
- **Evidence:** The allowed keys include `'chat-questions'`, which no section uses. They omit `'subagents'` and `'subagent-questions'`, which `main.tsx:829-830` renders as resizable sections.
- **Problem:** Heights the user sets for the two subagent sections are dropped on save/reload. The stale key is dead.
- **Lean alternative:** Fix the list. Better: keep the list next to the section ids (one exported constant) so they cannot drift apart again.
- **Features to preserve:** Saved section heights for all other sections.
- **Estimated effect:** ±1 line. Low risk.
- **Necessity of stale entry:** 0/10.

## 11. Three hand-written resize separators

- **Location:** `src/sidebar-divider.tsx:6-27`, `src/resizable-composer.tsx:116-146`, `src/overview-sections.tsx:60-87`.
- **Evidence:** Each one repeats the same steps: pointer capture in a try/catch, a drag ref plus `dragging` state, restore on cancel/lost capture, restore on Escape, Arrow ±16/±64 with Shift, Home/End, double-click reset.
- **Problem:** This is moderate duplication. Behaviour fixes (e.g. capture loss) have to be made three times.
- **Lean alternative (optional proposal):** One `useSeparatorDrag({ start, move, restore })` hook returning the handlers. Axis and clamp functions stay in each component.
- **Features to preserve:** Documented keyboard and pointer behaviour for overview width, section heights and composer height (docs/frontend.md "Resizing the composer").
- **Estimated effect:** about 30 lines. Medium risk (three tested components). Lower priority; only worth it when one of them changes anyway.
- **Necessity of duplication:** 4/10.

## 12. Small cleanups (each low risk, about 25 lines in total)

- **Provider label mapping repeated 6×:** `main.tsx:60` has `providerLabel`, but `background-requests.tsx:13`, `handover-controls.tsx:72`, `worker-status.tsx:57, 89` and `branch-topic-dialog.tsx:118` inline their own ternaries. Move `providerLabel` into a tiny shared module. (`branch-topic-dialog.tsx:118` maps anything other than Claude to "Codex". This is harmless today because Mistral has `canBranch: false` (`server/mistral.mjs:61`), but it shows the drift.)
- **Status labels defined twice:** `main.tsx:72` `labels` and `tab-attention.ts:22-24` `statusLabels`.
- **Notification kind union defined three times:** `task-notification-controls.tsx:3-8` (`TaskNotificationEvent`), `task-notifications.ts:15-23` (`TaskNotification`), `desktop-notifications.ts:1-2`. Use `TaskNotification` everywhere.
- **Worker count computed four ways:** `main.tsx:377` `workerCount`, `:750` `workerRows`, `:752` `workers.length`, and `:863` recomputes `state.agents.filter(agent => agent.role !== 'coordinator').length` twice.
- **`main.tsx:397`:** `provider === 'claude' ? [] : provider === 'mistral' ? [] : …` can be one condition.
- **`main.tsx:127` `Text`:** a one-line pass-through wrapper around `Markdown`; use `Markdown` directly.
- **`main.tsx:240`:** repeats the filter condition of `:237`.
- **`main.tsx:744`:** `navigate` is in the `messageHistory` memo deps but is not used inside.
- **`AgentDialog`:** resets the list both in the select `onChange` (`main.tsx:207`) and in the `[provider, ready]` effect (`:193`). One of the two is enough.
- **Unmount guards:** `history-navigation.tsx:16-17` `mounted` ref and `handover-controls.tsx:96,102` `alive` ref guard setState after unmount. That is a no-op in React 19 (package.json pins 19.2.7). Optional removal.
- **`validBranchTopic`:** (`branch-topic-dialog.tsx:13-15`) duplicates the server rule in `server/branch-topic.mjs:4-8`. It could import a shared predicate, following the existing client-imports-server-`.mjs` pattern.
- **Necessity of the duplicates:** 1-3/10.

## 13. Assets

- **Evidence (`ls -la`, `file`):**
  - `command-center-icon.png`: 190,285 B, 1254x1254. Used by `main.tsx:55` (brandmark, CSS `width: 30px; height: 32px` at `style.css:39`) and as the favicon (`index.html:7`).
  - `airport-control-tower.png`: 492,151 B, 1254x1254. No code reference. docs/brand.md:8,14 and docs/brand-assets.md:58 state that it "remains tracked" on purpose.
- **Problem:** The browser downloads a 190 KB, 1254 px image to draw it at 30 px. The unused 492 KB PNG has no runtime cost (Vite bundles only imported assets), but it adds to the checkout. Git history would keep it anyway.
- **Lean alternative:** Downscale `command-center-icon.png` to 256 px or smaller, keeping its alpha. The expected size is a few tens of KB; this is not measured. Whether to delete `airport-control-tower.png` (and update the two docs) is the user's decision, because the retention is documented.
- **Features to preserve:** Brand icon, favicon, light-theme `filter: brightness(0)` treatment (`style.css:855`).
- **Estimated effect:** about 150 KB less on every first page load. Removing the tower PNG saves 492 KB of checkout. Low risk.
- **Criticality (tower PNG removal):** 2/10. A documented retention, so the owner decides.

---

## Checked and fine

- **Dependencies/tooling:** React 19, react-markdown + remark-gfm, Vite with a one-line config, strict tsconfig. No state library, router or UI kit. This matches docs/frontend.md.
- **Tiny files:** e.g. `task-input-link.tsx`, `task-ping-schedule.tsx`, `task-totals.tsx`, `progress-recap.tsx`, `approval-focus.ts`, `escape-interrupt.ts`. Each has one purpose and is tested on its own. They are not needless wrappers.
- **Exports:** Exports not used elsewhere in `src/` are imported by tests (checked with grep); none are dead apart from type aliases.
- **Polling and connection handling:** No polling. Live state comes from SSE with heartbeat (`worker-status.tsx:63-79`). Reconnect, visibility and pageshow recovery (`main.tsx:491-582`) is complex, but each branch has a commented reason (a suspended mobile stream, a stale read after a newer snapshot). The only timer is the 1 Hz "last update" clock in `WorkerStatus`, which re-renders only that component.
- **Re-rendering:** Re-renders on every snapshot are acceptable. `Markdown` and `MessageTime` are memoised on primitive props, and the message history memo keeps typing cheap.
- **Effects and cleanup:** All listeners, observers, timers, `EventSource` and pointer capture are cleaned up (checked in `main.tsx`, `mobile-chat-jump.tsx`, `resizable-composer.tsx`, `task-list-viewport.tsx`, `theme-switcher.tsx`, `coordinator-tab-status.tsx`, `copy-button.tsx`). No stale-closure bugs found: refs (`browserSave`, `openTaskAlert`) are used on purpose for handlers that outlive renders. The `ImageAttachmentPicker` ref-cleanup return is valid in React 19.
- **Other complex code that serves documented features:**
  - `copyText` execCommand fallback: needed on non-secure HTTP origins.
  - `DesktopChatScrollIntent`: the "follow live output only on reader intent" behaviour.
  - `TabReorder`: documented pointer reordering.
  - The `apiAuthentication.generation` guard: login/logout races.
  - `browserWorkspace` validation: untrusted localStorage.
  - `desktop-notifications.ts`: permission only on a user gesture.
- **Server reuse:** The client already imports shared server logic (`native-requests.mjs`, `approval-choices.mjs`, `message-visibility.mjs`, `progress-recap.mjs`, `limits.json`, `image-limits.json`) instead of duplicating it. The exceptions are findings 9 and 12.
- **Safety:** Markdown never enables raw HTML. External links use `noopener noreferrer`. Image URLs are restricted to the CCNG API path or data URIs (`markdown.tsx:23`, `image-drafts.tsx:83`).
