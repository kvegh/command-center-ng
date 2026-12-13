# CCNG reimplementation scope — analysis, decisions and progress

| Item | Value |
| --- | --- |
| Status | **Scope discussion in progress. Paused by the user on 2026-12-13 09:54 CET.** Nothing here approves a rewrite. |
| Owner of decisions | The user. A rewrite and a new major version are user decisions (criticality 10). |
| Source baseline | `main`, `0b5ec6e`; application version 2.1.9 |
| Recorded by | Claude (Opus 5.5) |
| Next step | Continue round one at **feature 11 (Tool groups)**. See [How to continue](#how-to-continue). |

## How to continue

Read this section before the next step. It records how the user wants to work, as stated in
the original discussion.

1. **Read first:**
   - this document;
   - the latest entries in `design_decisions_history.md`;
   - the live Beads record for round one (title "Round 1: rate CCNG features k/s/d for clean
     reimplementation", status on hold). The record holds the current tracker state; this
     document holds the method and the ratings.
2. **One feature at a time.** Do not show the whole table. Present the next open feature only,
   then wait for the answer.
3. **Language:** plain, short English in the ASD-STE100 style. Use short sentences, active voice,
   one fact in each sentence, and consistent terms.
4. **For each feature, give:**
   - the feature number and name, for example "Feature 11 of 55: Tool groups", and its group;
   - **What it does:** what the user sees or gets, in 1–4 short sentences;
   - **Size now:** the code and test lines from the table;
   - **Recommendation:** k, s or d;
   - **Reason:** 1–3 short sentences. Mention known defects from the code reviews when relevant;
   - for **s**, the **simple version**: what stays and what goes;
   - the question: "Your rating for feature N: k, s or d?"
5. **Answers:** k = keep, s = simplify, d = drop. The user can add a condition, for example "d. We
   always start in auto". Record the condition in the Note column.
6. **After each answer:**
   - confirm the rating in one line;
   - add it to the table in §2 and to the Beads record notes;
   - for an **s** answer, write the agreed simple version in the Note column;
   - answer user questions before the next feature. For example, after feature 1 the user asked
     whether so many tests are necessary; that led to the test rule proposal in §3.
7. **Recommendations:**
   - base them on a single-user demo and development tool;
   - aim for KISS and necessity;
   - say so honestly when the user's earlier decisions affect a recommendation, for example the
     approved persistent logins for feature 47.
8. **When the user pauses:** update this document (table, Note column, next step, progress log),
   add the user decisions to `design_decisions_history.md`, set the Beads record on hold with the
   next feature as the resume condition, and push.
9. **After round one:** start round two (about 6–8 architecture and delivery questions, see §1)
   and ask for an answer to the open test rule in §3.

## 1. Background

1. Two parallel reviews (Claude and Codex) checked the 2.x code for KISS, necessity and bloat
   without feature loss. The results are in this directory:
   [`claude_report_refined.md`](claude_report_refined.md),
   [`codex_2x_2026-12-13.md`](codex_2x_2026-12-13.md) and
   [`codex_2x_2026-12-13_refined.md`](codex_2x_2026-12-13_refined.md).
2. Both reviews found a sound architecture but code that is not clean:
   - a 158 KB single-class `server/workspace.mjs`;
   - a 590-line `App` component;
   - repeated defensive code;
   - CSS and installer code added as patches;
   - 19 defects;
   - 34,000 test lines for about 16,000 code lines.

   With "no feature loss" as a fixed rule, both reviews estimated only about 7 % removable code.
3. The user compared this with the earlier Ansible rewrite, which removed about 90 % of the code.
4. Analysis (Claude): a large reduction is possible only when the features and guarantees
   themselves are reviewed for necessity.
   - The current requirements (`docs/product-requirements.md`, 1,190 lines, organised by version
     history) and 218 recorded decisions hold much of the complexity.
   - A rewrite of the unchanged requirements would rebuild most of it.
5. The user suggested a clean reimplementation from the product description. The agreed method:
   - **Round 1:** the user rates every feature and guarantee: k = keep, s = simplify, d = drop.
     Claude gives a recommendation for each.
   - **Round 2:** about 6–8 architecture and delivery questions: stack, repository or major
     version, state storage, authentication, deployment, tests, and the 1.x/2.x transition.
   - **Round 3:** follow-up questions, for example how far each "simplify" item goes.
   - Then decide between a full rebuild and an in-place rewrite of the worst modules, based on how
     much of the scope survives.
6. Check before round 1: no existing CCNG v3 effort was found (no branch, directory or Beads task).
   "Building Command Center v3" is only the label of a Codex worker; its conversation content was
   not read.

## 2. Round one: feature ratings

The user asked for one feature at a time. Line counts are estimates (about ±30 %) from `main`.
"Rec" is Claude's recommendation for a single-user demo and development tool.

| # | Group | Feature | What it does | Code / tests | Rec | User | Note |
|---|---|---|---|---|---|---|---|
| 1 | Providers | Codex chats | Open, run and watch Codex chats through the app-server | 760 / 1,350 | k | **k** | |
| 2 | Providers | Claude chats | Open, run and resume Claude chats through the official SDK | 550 / 980 | k | **k** | |
| 3 | Providers | Mistral chats | Optional local Mistral agent through `vibe-acp` | 440 / 870 | d | **k** | The new design supports three providers. |
| 4 | Providers | Claude Auto/Manual mode | Permission mode per chat, inheritance, operator file | 160 / 660 | s | **d** | Every Claude chat always starts in Auto; no mode switch. Genuine native questions still show as cards. |
| 5 | Providers | Model and effort | Select model and reasoning effort per worker | 100 / 0 | k | **k** | Must prevent an old read from overwriting a new choice. |
| 6 | Chats | Open or start chats | Open a chat, or start one in a valid project directory | 180 / 110 | k | **k** | |
| 7 | Chats | Send, steer, interrupt, drafts | Send, steer a running turn, stop it, keep drafts per tab | 630 / 710 | k | **k** | Must avoid the known defects: a global send block and lost drafts. |
| 8 | Chats | Restore tabs | Save open chats privately; show them read-only after a restart | 280 / 945 | k | **k** | |
| 9 | Chats | Markdown, copy, time | Markdown, copy buttons, author and time | 100 / 120 | k | **k** | |
| 10 | Chats | Images | Paste or attach images, with size and type checks | 150 / 320 | k | **k** | |
| 11 | Chats | Tool groups | Consecutive tool calls show as one group | 50 / 230 | k | open | **Continue here.** |
| 12 | Chats | Earlier history | Load older messages in native order | 200 / 1,700 | s | open | |
| 13 | Chats | Hide check turns | Hide silent task-check turns | 100 / 450 | d | open | Necessary only with #38. |
| 14 | Chats | Subagent labels | Label Claude subagent text; switch to hide it | 110 / 320 | s | open | |
| 15 | Chats | Browser recovery | Reconnect after sleep, network loss or update | 190 / 870 | s | open | |
| 16 | Chats | Shared instructions | One shared instruction file for each chat | 60 / 370 | k | open | |
| 17 | Chats | Worker base instructions | Built-in prompt rules for reports, questions, AAP names | 330 / 100 | s | open | |
| 18 | Branching | Branch a chat | Copy a chat at a point and continue in a new tab | 220 / 545 | k | open | |
| 19 | Branching | Branch topic dialog | Suggest a topic from the reply text | 210 / 470 | s | open | |
| 20 | Branching | Hand back & close | Summary to parent, move tasks, close the branch | 640 / 1,600 | s | open | |
| 21 | Branching | Chat handover | New chat with any provider from a handover file | 450 / 1,090 | s | open | |
| 22 | Coordinator | Request cards | Answer approvals, questions and forms with native choices | 820 / 940 | k | open | |
| 23 | Coordinator | File diffs | Show changed lines on file approvals | 100 / 590 | s | open | |
| 24 | Coordinator | Subagent requests | Codex subagent requests show on the parent chat | 100 / 970 | s | open | |
| 25 | Coordinator | Auto-reload of lost requests | Get missing request details again | 280 / 340 | d | open | |
| 26 | Coordinator | Coordinator | Separate read-only agent monitors workers and tasks | 440 / 870 | k | open | |
| 27 | Coordinator | Automatic approval review | Coordinator approves or refers requests in user scope | 310 / 1,120 | k | open | |
| 28 | Coordinator | Two approval analysts | Two helper agents give a second opinion | 340 / 745 | d | open | |
| 29 | Coordinator | Progress helper | Helper agent writes the sidebar recap | 305 / 215 | s | open | |
| 30 | Coordinator | Source reader and policy | Bounded helper-source reads; YAML policy scope | 430 / 1,320 | s | open | |
| 31 | Coordinator | Concern forwarding | Send Coordinator concerns to an engineering chat | 75 / 140 | d | open | |
| 32 | Coordinator | Coordinator tab status | "Evaluating" and fading "Concerned" labels | 230 / 560 | s | open | |
| 33 | Coordinator | Decision log | Save Coordinator decisions; audit panel | 260 / 450 | s | open | |
| 34 | Tasks | Beads task panel | Linked tasks, states, details, answer actions | 770 / 790 | k | open | |
| 35 | Tasks | Task notifications | Alerts on needs-input, failure or completion | 220 / 370 | s | open | |
| 36 | Tasks | Task reports | Scheduled, "Report now" and detailed reports | 420 / 1,280 | s | open | |
| 37 | Tasks | Question cards | Agent questions as Beads records that survive restarts | 750 / 1,910 | s | open | |
| 38 | Tasks | 10-minute task checks | The backend asks workers to check their tasks | 70 / 370 | d | open | |
| 39 | Tasks | Open questions list | Sidebar list of open requests per chat | 120 / 100 | k | open | |
| 40 | Tasks | Coordinator overview | Project cards: recap, cadence, needs-input tasks | 270 / 405 | k | open | |
| 41 | UI | Tabs | 16 tabs, two rows, drag reorder, colour tints | 370 / 645 | s | open | |
| 42 | UI | Resizable panes | Resize the sidebar, sections and composer | 280 / 260 | s | open | |
| 43 | UI | Mobile layout | Phone layout, keyboard fix, jump buttons | 350 / 790 | s | open | |
| 44 | UI | Scroll follow | Follow new output only at the bottom | 85 / 300 | k | open | |
| 45 | UI | Three themes | Classic, contrastful and light | 200 / 210 | s | open | |
| 46 | UI | Status strip | Activity, receipt, connection, last update | 190 / 0 | k | open | |
| 47 | Security | Password and sessions | Password login; persistent sessions; `--clear-logins` | 350 / 580 | s | open | Rec keeps the persistent sessions the user approved earlier. |
| 48 | Security | First-visit password setup | The first browser visit sets the password | 80 / 360 | d | open | |
| 49 | Security | Origin and host checks | Refuse cross-site requests | 50 / 0 | k | open | |
| 50 | Security | HTTPS and listeners | Automatic address selection; optional TLS | 160 / 480 | s | open | |
| 51 | Deploy | install.sh | Installer, tools, PATH block, update, project folder | 830 / 1,125 | s | open | |
| 52 | Deploy | config.conf | Key:value runtime configuration | 90 / 280 | k | open | |
| 53 | Deploy | User service | systemd user unit through the launcher | 105 / 180 | k | open | |
| 54 | Deploy | Ansible deployment | Playbook deploys CCNG, Codex and Beads through AAP | 650 / 570 | s | open | |
| 55 | Tests | Deployed tests | Scripts that test the deployed instance (two are manual) | 0 / 1,210 | s | open | Shared rules require automated tests of deployed software. |

Excluded from any new version, because these features are already withdrawn: Edit/Rewind,
native Goals, agent-owned report timers, a separate area for check turns, the branch-summary
review step, task guesses from chat text, and the silent history trim.

## 3. Proposals waiting for a user answer

- **Test rule (proposed by Claude after feature 1, not yet answered):** for each feature, write
  one test for each behaviour in the specification. Do not write tests that check source text, CSS
  values or prompt words. Example: Codex chats need about 7 behaviour tests (about 200–300 lines
  with a small fake app-server) plus one automated test of the deployed instance, instead of
  1,350 lines.
- **Code-review decisions D1–D9** (see `claude_report_refined.md` §3; Beads input records exist).
  They apply to the current 2.x code. A reimplementation can make several of them unnecessary.
  Answer them, or withdraw them, after the scope is clear.

## 4. Reviewer positions after the reciprocal review

Recorded so a later reader need not compare four reports:

- **Agreed:**
  - Keep the stack and the safety guards.
  - Most of the defects.
  - Criticality 7 for a whole-module decomposition, a protocol change, a handback framework,
    replacing Coordinator threads, replacing the early Ansible guards, and an installer rewrite.
  - Cosmetic-only test deletions need only a short reason.
- **Codex narrowed its `no_log` objection** in `b121bf4`: selective secret protection is a
  reasonable proposal. The decision stays with the user (D7).
- **Not endorsed by Codex** (Claude suggestions):
  - removing the per-broadcast authentication check;
  - merging the two Claude state flags;
  - removing all SDK runtime checks.

## 5. Progress log

| Time (CET) | Event |
| --- | --- |
| 2026-12-13, about 02:30 | Claude initial report published (`7c36d0b`). |
| 2026-12-13, about 03:30 | Claude refined report and reciprocal review published (`c6a2c0f`). |
| 2026-12-13, before 09:54 (exact time unknown) | Discussion: large reduction needs a feature-necessity review; user suggested a clean reimplementation; three-round method agreed. |
| 2026-12-13 09:54 | Round one paused after feature 10 at the user's request. |
| 2026-12-13 15:14 | Added "How to continue" (working method) so another chat can resume from the repository. |
