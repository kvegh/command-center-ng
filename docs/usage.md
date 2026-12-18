# Using Command Center NG

This guide describes current controls, rather than the order they were added.
Start with [installation](installation.md#first-time-walkthrough) if the backend
or native Codex runtime is not ready. Claude completion and live validation
remain postponed; published SDK code is not a claim of production acceptance.

## Open the right conversation

Choose **Add agent**, then **Open existing** or **Start new**. New agents require
an absolute project directory on the backend host. A managed workspace creates
missing directories under its projects root. Elsewhere, **Start new** requires
an existing directory. Surrounding
whitespace is ignored; spaces within directory names are kept. Opening an
existing conversation retains its native working directory and instructions.
CCNG does not silently substitute its own installation directory for a project.

Up to sixteen workers and one separate coordinator can be open. This limit does
not change native subagent concurrency or permissions. Closing a tab removes
its view and report schedule, not its native history or running conversation.

Conversation tabs meet the top edge of their chat pane, including when the taller
Coordinator control increases the header height. Coordinator keeps its size but
has a separate closed outline, spacing and divider rather than joining the chat.

The selected tab has a larger bold title and highlighted edges. Status dots
indicate running or attention states independently of selection. Selecting a
tab focuses its input; the title directly above the input helps identify where
the next message will go. The active conversation tab matches the saved
background tint of the compact title folder tab attached to the input below.
Status/frame colours remain independent; inactive top tabs, the adjacent selector and status indicators
stay on neutral backgrounds. Choose **cyan**, **violet**, **green**, **blue**,
**teal** or **rose**. Older saved amber choices become blue, leaving amber for
attention states and preserving other preferences. Live activity and input receipts appear at the top of the conversation.
On phones, the status strip occupies its own space above the messages, including
when its text wraps. Desktop retains its compact floating overlay. When more
history is available, **Load earlier messages** sits before the strip. The
version badge sits between the top-right branding and Sign out, including on
narrow layouts. The redundant local-workspace footer is omitted.
Tab order, chat colours, text drafts and reading positions use existing browser
preferences. They do not synchronize across browsers or devices.

The worker overview is headed **Project: {chat/project name}**. The Coordinator
keeps its existing heading.

## Local Mistral Vibe

Mistral is an optional local worker provider. The Coordinator remains Codex.
CCNG connects to the official `vibe-acp` executable through ACP (Agent Client
Protocol), using the existing backend rather than another service or agent loop.
See [Mistral's official ACP guide](https://docs.mistral.ai/vibe/code/use-vibe-in-other-ides).

### Optional native setup

Install Vibe separately, only after the operator approves the installation and
its tooling. CCNG's installer does not install Vibe, Python, `uv` or credentials.
The [published Vibe 3.1.3 package](https://pypi.org/project/mistral-vibe/3.1.3/)
requires Python 3.12 or newer. If a
compatible Python and `uv` are already available and that exact installation is
approved, the pinned native installation command is:

```bash
uv tool install 'mistral-vibe==3.1.3'
command -v vibe
command -v vibe-acp
```

An isolated Python environment is an alternative when Python 3.12+ includes
`venv` and `ensurepip`, without adding `uv`. Approve this installation separately:

```bash
python3.12 -m venv "$HOME/.local/share/mistral-vibe-3.1.3"
"$HOME/.local/share/mistral-vibe-3.1.3/bin/python" -m pip install 'mistral-vibe==3.1.3'
```

These are operator instructions, not commands CCNG runs automatically. Authenticate
through Vibe's native setup using your selected supported account/key mechanism;
CCNG neither chooses a credential source nor stores a second API key. Never put
credentials in chat, source or example config. Ensure `vibe-acp` is on PATH for
the account and service running the backend; an interactive shell's PATH alone
is insufficient. Missing Vibe leaves the other providers available.

Select **Mistral** when starting a worker in an existing local project directory.
New sessions managed by this backend support text prompts and interruption of
their own active turn. Image input requires the native image capability; model
choices come only from native session configuration. There is no Mistral effort
or Auto/Manual setting. Coordinator reports queue until this session is idle.

Native permission options and supported input forms retain their exact scopes.
Unsupported forms stay visible and unanswered. Submitting an answer is distinct
from native confirmation; choosing a model or starting a turn grants no approval.
Claude Auto/Manual and Codex reusable-approval controls do not grant Mistral
permissions. No Coordinator approve/decline path is available for Mistral.

### Capability and verification limits

Native capabilities depend on the installed Vibe version and its ACP handshake.
Unsupported controls remain unavailable. Mistral branching is unavailable.
Restored/external sessions are metadata-only and offline: CCNG does not load
their history, send input, cancel their work or take control. Native session load
can initialize the engine and MCP tools, so it is not used as a history read.
After backend restart, a saved Mistral chat cannot resume in CCNG; continue through
its native client or create a new chat. A planned handover can transfer an
artifact and linked Beads records to a new session, never live callbacks or
native approvals. Sent-image history is likewise unavailable in metadata-only
restored views.

The source integration does not establish successful installation, authentication,
a real Vibe/model turn, restart recovery or browser acceptance. Keep actual
runtime verification and its approved scope separate from controlled ACP tests.
No remote session transport, Edit/Rewind or new background service is included.

## Shared environment instructions

CCNG supplies shared environment rules alongside each project's instructions.
To select a file outside the automatically searched project/backend trees, set
this optional key in `INSTALLDIR/etc/config.conf`:

```text
shared_instructions_file: /srv/example/shared/AGENTS.md
```

Use a literal absolute path or a path relative to the directory containing
`config.conf`. Shell variables and `~` are not expanded. This key has no CLI or
environment-variable equivalent. It does not change a conversation's working
directory. Without the key, existing local discovery of
`Setup-Agentic-Dev-Environment/AGENTS.md` remains in effect.

The configured file is authoritative: if missing, unreadable, empty, binary,
larger than 128 KiB or a final-component symlink, CCNG reports the source as
missing/unavailable instead of choosing another file. The backend account needs
existing read access to a regular text file; CCNG does not fetch a replacement
or change permissions. Native tool and permission controls remain authoritative.

Restart CCNG after changing this runtime setting. Codex reads the selected
context on app-started turns; an existing managed Claude process keeps its
startup context until its next process startup. Updating the file or restarting
CCNG does not promise hot reload into an already running Claude process. Preserve
active work and pending decisions when arranging a restart.

For Ansible deployment, set optional `command_center_shared_instructions_file`
in the existing protected deployment variables. The deployment renders the key
but does not provision the shared source. Keep actual paths in encrypted private
configuration; the example above is generic.

## Chat, activity and interruption

On mobile layouts, **Enter** inserts a newline; tap **Send** to send.
On desktop, **Enter** sends when sending is available; **Shift+Enter** inserts a newline.
You can keep editing a draft while a question or approval is pending. A parent's
own blocking request holds sending; a child-only wait does not. Enter inserts a
newline while sending is unavailable.
New text entered during an earlier send acknowledgement is preserved.

If Codex explicitly rejects a message because its expected active turn has been
replaced, CCNG reads the current turn and waiting state. Ordinary input can be
tried once more with the same content and delivery identity when the current
conversation is active and all existing request, stop and handoff checks allow
it. A timeout, disconnect or other uncertain response never triggers that retry.
This recovery does not start a replacement turn. If sending remains blocked,
the error explains that the message was not sent and the draft stays available.
Question answers stay with their original turn and are never moved to a newer one.
If current native state reveals a missing approval card, CCNG uses its existing
guarded request recovery; it does not answer the approval.

The input header distinguishes **Sending**, native-acknowledged **Input received**,
**Working**, actual **Needs your answer**, Coordinator-review/confirmation waits,
and completed/interrupted outcomes. A native wait without a delivered request
says **Request details unavailable**; it does not demand an answer or prove the
agent has resumed. Input
received confirms runtime acceptance, not model understanding. Connection health
and time since the last real agent update are separate: browser heartbeats do
not prove agent progress, and quiet work is not automatically declared stuck.

Claude submissions immediately show a temporary **Sending** entry in the browser.
The exact native message ID replaces this preview, including when a native update
arrives before the HTTP response. **Queued for Claude** and **Input not confirmed**
remain separate from native receipt and model processing. The preview uses the
existing per-chat browser receipt state; it is not saved transcript data. Drafts
remain until HTTP acceptance, and newer text and other chats remain intact.

Claude labels a follow-up **Sent during this turn** when the current turn
already has a different input ID. Adjacent tool actions from that turn stay
together above the follow-up, even if they arrive after it. A reply, question,
notice or different turn ends this grouping. The display shows which work was
in progress. It cannot establish when Claude read a particular message or which
message caused a tool call. Original timestamps and native records stay intact.
Without live turn and input IDs, CCNG keeps the supplied order.

Consecutive command/tool activity appears in a closed **N actions** group.
Expand the group for individual actions, then expand an action for details.
Closed groups do not build their entries; closed actions do not build output
bodies. Opening them shows the full retained text. Disclosure choices survive
ordinary live updates and group closure.
Successful status-only checks have no chat activity row, count or replacement
group. This applies only to a marked check with confirmed native turn completion,
completed known tool actions and no other user input, work/progress reply,
question, subagent or unsuccessful/uncertain activity in the loaded turn. Other
turns keep their ordinary presentation, including the surrounding command context
when a check reports a finding or error. Original native/API records stay intact;
no command text is matched or removed. Missing completion/provenance remains
visible. Checks keep their existing ten-minute schedule.
Running, failed and stopped counts remain visible while the group is closed.

Use **Interrupt** or **Escape** for the eligible running turn in the visible
chat. The action preserves the unsent draft and does not undo completed commands
or files. Escape keeps its local meaning in dialogs, selects, question controls,
summary editing, resizing and text composition. Other tabs are unaffected.

## Task outcomes

Beads stores each task's expected outcome, acceptance criteria, state and
dependencies. Workers update those records after real changes and reassess
other authorized ready work, using subagents for independent work when useful.
Native questions and permissions still apply; idle does not mean complete.

Native Goals controls and automatic Goal creation were withdrawn. CCNG does not
start Goals or a replacement task dispatcher. Existing runtime Goal data is
preserved. Task-report requests ask for status; they do not wake workers to
execute their backlog.

## Silent task checks

Every 10 minutes, the coordinator backend asks each open Codex worker to review tasks
that may have lost attention and identify independent authorized work it can
perform in parallel without conflicts. The request is silent in both chats;
useful agent findings and work remain visible. This is separate from task reports,
so **Never** stops recurring reports but does not disable task checks.

The check also asks the worker to inspect outstanding subagents, tool calls and
external jobs, including work already marked in progress. It must check available
IDs, timing, returned results and actual progress, investigate unexplained waits,
and collect results or identify the exact blocker and next action. Age alone does
not prove execution started, an approval is pending, or a call is stuck. The
reminder never authorizes blind retries/cancellation or answering approvals.

The main chat agent owns recovery of its children. For a diagnosed stalled wait,
it first checks what each child awaits and whether an external job started. If
safe within existing authority, it interrupts only that child wait, preserving
native history/findings/request context, then requests only `pwd` under unchanged
permissions. Verify each child's actual reply before resuming its specific
approved next step. A nonreply remains an explicit blocker; a `pwd` reply proves
responsiveness, not job success. Keep real external work, pending decisions and
user stops intact. This is conditional recovery, not a probe on every ping.

The coordinator overview shows **Next chat task-ping to send** with the next
scheduled local time. It is a schedule, not a guarantee of immediate delivery:
a pending question, paused coordinator, disconnected session, unknown active
turn or branch handoff can defer it. Known active Codex turns receive the check
through supported steering for their next safe checkpoint; no tool is interrupted. Checks coalesce and do not replay missed intervals
when CCNG restarts. Explicit user stops and project permissions remain in force;
the reminder does not authorize an arbitrary backlog task or native Goal.
This is an instruction at a safe checkpoint, not a watchdog that can recover a
worker unable to reach that checkpoint or guarantee model compliance.

### Coordinator control messages

| Message | Recipient | Trigger |
| --- | --- | --- |
| Silent task check | Main worker chat | Existing ten-minute cycle |
| Scheduled Standard Task Report | Worker chat | Saved enabled report interval |
| Startup dashboard report | Worker chat | Startup/restoration, enabled report intervals only |
| Report now | Worker chat | User presses Report now |
| Coordinator-requested report | Worker chat | Coordinator requests missing status evidence |
| Workspace events | Coordinator chat | Worker/task/request changes, with bounded review/recap/source/startup reminders |

Report now is the user's command to the selected worker. The backend queues and
delivers it directly through supported native input; the Coordinator model does
not decide whether to issue it. The queue coalesces duplicate requests, retains
unconfirmed delivery and respects native approval/handoff/pause gates. A known
active Codex turn can receive supported steering at its safe checkpoint.

These control inputs are hidden in CCNG history; actual reports and useful replies
stay visible. Informational summaries/handoffs use a separate, visible message
path. Changing the report interval sends no standalone message: the backend
updates its schedule and subsequent turn context. The older report-setting marker
remains supported for compatibility, but is not currently queued. Base/shared
instructions are injected as runtime context, not standalone chat messages.

## Chat display and typing

Typing updates the composer immediately. Ordinary draft changes do not rebuild
the existing message list. Unchanged message Markdown and absolute timestamps
reuse their existing React rendering, including during
unrelated workspace snapshots. New/streaming text, tool progress, requests,
status/task changes and changed timestamp metadata still update normally. This
avoids repeated parsing and formatting; it does not remove history or freeze the
conversation. A handover may reduce loaded history temporarily, but is not the
underlying rendering fix. Actual typing latency depends on the browser/device.

Claude task-completion notices with verified native origin metadata appear as
collapsed activity with a readable title and status. Expand them to read the
original escaped details. Pasting XML does not make a message an internal notice.
The application does not execute XML, rewrite native history, infer authority
from a notification or change native task/permission state.

For restored Claude history, CCNG uses the official SDK to read the original
session once into request-scoped memory, then lets the SDK apply its normal
conversation-chain and metadata filtering. Only the verified notification-origin
marker is retained by exact message identity. Raw import entries are released
after projection; no persistent store or extra transcript pass is added. These
pinned SDK APIs are alpha. If the metadata-capable API is unavailable, legacy
history remains readable without guessing notification identity from its text.

### Messages from Claude subagents

Use **Show subagent messages** in **Project**, beside **Create handover**, to
hide or show messages attributed to subagents. Messages are shown by default;
each chat's choice is remembered in this browser. Hiding affects only the chat
display: the agents continue working, original history is retained, and question
exchanges, pending questions and approval controls remain visible.

Forwarded subagent messages display **Message from subagent ‹name›:** above the
original text. CCNG derives the label from the native parent-tool link and its
available launch metadata; subagents do not have to write the prefix. When a
name is unavailable, the native launch ID identifies the source. Text alone
cannot establish subagent identity, and **Copy this** keeps the original text.

Interleaved parent/subagent streams remain separate. A child message does not
become a completed parent reply or change the parent's model display. Existing
native transcript metadata is retained when available; this does not reconstruct
child messages absent from the parent's native history or create another store.
Provider permissions, approvals and agent instructions are unchanged.

## Chat handovers

The worker Project overview offers **Create handover**. The agent choice defaults
to the source chat's provider. Keep the current project directory or enter
a new absolute path on the Linux host. Select **Create handover** to create
missing directories, including nested ones. New folders use private permissions
(`0700`). Creation requires a writable parent and a path without symbolic links
or `..` components. CCNG keeps existing files and the source directory intact.
On a managed installation, use a path inside the configured projects directory.
The same ownership and path checks apply as in **Start new**.

The new directory must exist for CCNG to check the selected Beads tracker.
It can remain if a later check fails. Check the path before you submit.
CCNG does not copy project files or initialize a tracker.

CCNG then checks the selected project's existing local chat names. If the next
version already exists, explicitly choose **Open existing** or **Create** the next
unused version. Opening an existing chat selects it without importing again,
creating another chat or sending model input. For example, `Project` normally
becomes `Project v2`; if that exists, you can open it or confirm `Project v3`.
Trailing `vN` versions advance numerically; bare numbers remain part of the name.
A name taken during preparation stops startup rather than silently advancing it.

After confirmation, the source uses its installed `handoff` skill to prepare the
complete file in a private temporary directory and atomically publish it at the
assigned path. CCNG waits for that exact native preparation turn to complete and
checks the saved file's metadata before starting the receiver. A source reply
claiming it saved a file does not bypass this check. Missing, empty, linked or
unsafe files prevent receiver startup; source errors, interruptions and uncertain
native delivery remain visible without automatic retries or cancellation.

Before the new chat's first input, CCNG links every source-associated Beads task
to the receiver using the same existing records, including closed, held, deferred
and normally hidden records. Source associations, states, owners, dependencies
and content are retained. The receiver reads its own conversation label and sees
its existing linked work; this does not reactivate held/deferred tasks or grant
authority for new work. Different project directories are allowed when native
`bd where --json` confirms the same selected tracker. An absolute shared
`BEADS_DIR` lets CCNG and its native agents select the existing tracker from any
project directory; changing directories does not create or merge databases.
Separate trackers, unavailable identity and ambiguous redirect-based database
selections block task transfer. A complete zero-task source read still permits a
different-tracker handover; later source additions stop it safely. An unavailable
tracker blocks rather than silently omitting tasks. If linking or final safety
checks fail after allocation, the known receiver, prepared file and completed
links remain, with no import or automatic duplicate creation. Inspect that exact
receiver before continuing.

The new chat's first input imports that exact file automatically, loads local
instructions and reconciles project/task/operation state. There is no Import
button or separate waiting startup turn. Source selection stays in place; use
**Open receiving chat** when it starts. Startup input acceptance still does not
prove that the model successfully read/reconciled the artifact: check its reply.

Codex and Mistral use the existing `.agents/skills/handoff/SKILL.md`; Claude
uses `.claude/skills/handoff/SKILL.md`. CCNG does not install skills. It checks file
metadata, not artifact contents; the receiving agent reads through native tools
and permissions. Only receiving/source IDs and artifact path use existing private
workspace metadata. Temporary files can be removed by the OS, so import promptly.

Preparation progress survives browser refresh while the existing backend remains
running. It is a one-off in-memory operation, without a new scheduler or replay
queue. Backend restart does not resume preparation or replay an import. Inspect
source/native history and any known receiving ID before trying again after an
uncertain result. A pending native decision stays pending for its original user.

The source stays available; closing its tab after preparation preserves native
history and does not stop native work. A handover is a working brief of relevant
goals, decisions, progress, tests, task/repository references, blockers and next
steps. Original history/files/tasks stay in place. Native permissions, credentials,
callbacks and running operations are not transferred; task states/owners are not
automatically copied. Original chats retain monitoring responsibility until an
explicit operational handoff is reconciled. Holds, withdrawals and pauses remain.

### Loading earlier conversation

**Load earlier messages** is available for Codex and Claude chats when the native
history has older content. A click keeps history already loaded and moves past
pages containing only hidden background controls or tool activity to find an
older user/assistant exchange. Each action reads at most fifty native pages and
shows loading, failure, end-of-history or the bounded-scan result. If it reaches
the limit, use the same control again to continue; no background loop runs.
The **Show subagent messages** choice also applies to what counts as an older
visible exchange.

Claude initially projects the latest 600 native messages, with earlier messages
available through this control. Already loaded messages remain after native
refreshes and new activity. CCNG still uses the existing SDK full-session read
to preserve native chain filtering and provenance; the display pages are bounded,
but this is not incremental disk reading. No second transcript store or native
agent turn is created by loading history. Reloading the backend or closing and
reopening a tab begins again with its recent window; native history stays intact.

### Native review on worker startup

CCNG requests Auto for new and reopened Claude and Codex workers, including
branches and handover receivers. Codex receives Auto-review on creation,
fork, idle resume and new worker turns. This includes the next turn in a
chat that was already loaded. Native approval policy and sandbox rules still
apply. The Coordinator keeps its separate restrictions.

Claude requests Auto at managed process startup unless an explicit Manual
choice applies. Check **Claude reports … mode** for the actual native mode.
See [Claude permissions](#claude-auto-and-manual-permissions).

Restoring tabs for observation starts no work. Reconnecting to an active
turn leaves its requests intact. Reopening an existing handover destination
does not repeat the import.

## Branch and return a summary

**Branch here**, beside a completed Codex or Claude reply, first opens a topic
popup. Choose a suggested short topic or edit it. Suggestions come from the
selected reply and nearby earlier conversation text, without a separate model
request. Specific reply headings take priority; generic section labels and short
acknowledgments are skipped. The request after “Okay.” is still considered.
Lookback is bounded to the 12 messages preceding the selected reply. Internal
notices, subagent messages, activity and fenced code are excluded from suggestions;
later messages are never used. Topics retain whole words within 60 characters.
These are local text suggestions, not semantic summaries: a topic absent from the
available context cannot be inferred. Edit the topic when needed; an empty result
asks for a name rather than filling the list with generic labels.
The popup shows source context and the proposed `Branch <topic>` tab title.
Cancel leaves the source unchanged and creates no child.

Confirming creates a native branch through the selected completed reply, includes
focused handover context, and requests only this greeting:

> This is a branch chat for <topic>

The child is instructed to use no tools or start inherited work, then wait for
your next instruction. Automatic task checks and scheduled messages must not
start work while it waits. Intermediate progress messages do not offer this
completed-turn control. Existing native permissions still apply.

If creation or startup is unconfirmed, check open tabs or native chats before
retrying: a child may already exist. Keep that child's history and avoid automatic
resends. After a reload, a focused branch with no reliable setup history keeps
automatic messages blocked until you send a direction in CCNG.
**Branch chat**, beside the composer controls, takes a native snapshot of current
stored history, including the ongoing exchange. Later parent messages are not
part of the snapshot. The parent continues running. Codex can mark a copied
partial turn interrupted in the child. Claude copies its persisted transcript,
including any unfinished tool-call text; live callbacks and approvals stay
with the parent. Text still streaming or not yet persisted is outside the copy.

For Claude, both **Branch here** and **Branch chat** inherit the parent's
explicitly requested Auto or Manual preference. Without a requested preference,
a branch uses the new-chat Auto default. An observed native fallback does not
redefine the requested preference, and an explicit Manual choice stays Manual.
The preference uses existing private workspace persistence; branching transfers
no native approval, pending callback or permission grant. Native acknowledgement
and the latest reported mode remain distinct from the requested preference.

A topic branch keeps its selected title and focus. For ordinary **Branch chat**,
the branch waits without a startup greeting and its first follow-up becomes its goal.
Branches share the project's directory; they do not create Git branches or
worktrees. Existing branches retain their original snapshots after an update.
Claude branch-to-parent IDs are retained in the existing private workspace file,
including after tab closure and backend restart. No transcript or permission
callback is saved there. Up to 256 Claude branch links are retained; reaching
that bound refuses a new branch and keeps existing links intact.

**Back to parent** only navigates. **Hand back & close** supports local Codex
and Claude branches and starts a background handoff with one click, including
while the branch is working. You can switch
tabs immediately. For Claude, CCNG waits for the current turn to finish before
sending its checkpoint request. CCNG asks the branch to settle
its local background work and prepare a concise summary of findings, decisions,
verification, open questions and next steps. It does not forcibly interrupt work
or answer a pending request. Resolve any request in its originating chat.

Every branch task is linked to the parent without changing its state, owner,
dependencies or existing branch association. The parent receives the summary
and a reference to the full native branch history and original task records.
For a Claude parent, the summary waits until the current turn finishes and then
starts a separate turn. This uses the SDK's supported `priority: 'later'` input
mode ([SDK input priorities](https://code.claude.com/docs/en/agent-sdk/typescript#sdkusermessage)):
mid-turn injection can persist as an attachment which the SDK's ordinary
user-message history does not expose as a verifiable receipt. Receipt checking
uses the existing configured handback window (30 minutes by default), rather
than an independent ten-second limit. Parent work and pending requests remain
protected; only the exact persisted message identity and full text confirm
receipt. No optimistic echo, queue acknowledgment or text-only match suffices.
Only after native receipt and fresh safety/task checks does CCNG remove the
branch tab. Codex archives its native branch. Claude has no native archive API:
CCNG ends input to its verified idle managed process, confirms process completion
and keeps the native conversation history available for later reopening. If the
child tab is selected, the parent opens; if another tab is selected, that tab and
its draft keep focus.

The branch status shows waiting, preparation, transfer, delivery or an actionable
failure. A full workspace may need a free tab slot for the parent. Errors and
uncertain delivery keep the branch available; retry does not blindly resend a
summary. The workflow runs in the existing backend process, so keep CCNG running
until it finishes. A restart preserves native history and Beads records, but
does not automatically resume an interrupted handoff. Navigation alone never
sends a summary, archives a branch or answers a question.

## Questions and approvals

**Open questions** lists delivered current native requests for the selected conversation.
Open one to reach its existing answer card. A request with several questions
shows each question. Opening a card does not answer or dismiss it.

Completed Claude question exchanges remain in the conversation outside collapsed
actions. Recognised native responses show each numbered question followed by its
own answer, with the original native response available in expandable details.
Unrecognised or ambiguous responses remain visible without guessed answer
pairings. Their contents are read-only and reconstructed from the existing
native transcript on reload. Copy this retains the original native tool text.
The result stays native tool output, not a fabricated user message or another
pending card. Other actions remain collapsed.

For Codex assistant-message questions, submitting an answer keeps its text visible
beside the original question. A native update that removes the question's answer
controls retains already observed question details as read-only history. The
native reply is also shown as a quoted question and answer, and reload reconstructs
that reply from native history. No answer is resent to restore its display.
Locally retained text remains browser-memory-only until the native reply appears;
reload cannot recover a question or answer absent from native history. Submission
acceptance does not mean the agent processed the answer or completed the task.

Run `node --test tests/native-message-question.test.mjs tests/native-message-question-ui.test.mjs`
for question/answer retention, partial submissions, native removal, history refresh
and stale-send guards. These isolated tests use controlled native transport and
rendered React output; real browser interaction remains separate acceptance.

### Claude work and input status

A new Claude chat can exist before its native history is written. CCNG waits
without showing a missing-session error during that interval. Native activity
from the same session clears an earlier refresh banner; it does not answer a
pending question or hide a run failure. A genuinely unavailable saved session
still reports an error. An older refresh cannot replace newer live messages or
restore a stale error after the session resumes.

The composer keeps Claude's current work visible while ordinary actions are
collapsed. A tool request shows Waiting on its tool name and optional description;
it becomes Running only after a matching native progress event. Requested/First
seen age is separate from the last reported run time and last tool-progress age.
Missing progress or time stays explicitly unknown. Old evidence is marked Last
known when the connection is unconfirmed; elapsed time never declares a stall.

Sending first queues the input in CCNG's existing Claude stream. Queued for Claude
remains until the exact source-owned message echoes back, when the status reads
Received by Claude. This confirms a native receipt, not model processing or a
completed task. A failed/uncertain send is not retried automatically. Input IDs
and status use existing in-memory messages, without another transcript store.

Current native questions/approvals take precedence over tool status. Reconnecting
or refreshing the browser never sends a probe, answers a request or restarts a
worker. Status ages reuse the existing status component's clock; they do not
rebuild conversation Markdown on each tick or ordinary typing.

Run `node --test tests/claude.test.mjs tests/chat-header.test.mjs tests/claude-permission-http.test.mjs tests/message-follow-up-ui.test.mjs tests/message-history-ui.test.mjs tests/chat-draft.test.mjs`
for exact progress/input bindings, requested-versus-running display, unavailable
and stale evidence, current-request precedence and isolated status rendering.
The native transport is controlled in these tests; installed checks and natural
post-update events provide separate deployment/runtime evidence.

### Coordinator approval review

The Coordinator tab is twice the normal tab height, with its name in the upper
half. Its lower half shows green **Evaluating…** while the main Coordinator or a
current, active analyst reviews an eligible request. It clears once that review
settles; another active review can keep it visible. Queued or superseded analyst
runs do not count as active evaluation.

A new Coordinator concern shows amber **Concerned.** with three gentle fade
cycles over nine seconds, then disappears. With reduced motion enabled it stays
static for nine seconds instead. Existing concerns are not replayed after a
refresh, restoration or reconnection. This temporary notice does not dismiss an
approval card or change the worker's attention state. Existing cards retain the
actual decision, reason and answer controls.

For a managed Claude tool approval, the Coordinator can attach a
**Needs your decision** explanation to the original card using its exact current
request token. This concern-only feedback does not answer the native request;
use the card's existing manual actions. Automated Coordinator approve/decline
is unavailable for Claude. Native Claude Auto mode remains a separate setting.
The explanation includes Request, Concern and Next; an ordinary Coordinator chat
reply is not a bound review. Stopped, replaced, externally owned or resolved
requests cannot receive this feedback, and it is not replayed after restart.

Run `node --test tests/claude-request-review.test.mjs tests/claude-coordinator-concerns.test.mjs`
for the focused card/feedback regressions. They use isolated request fixtures,
leave genuine approvals untouched and fail nonzero when a guard or display
regresses. Installed-module checks and actual native/browser observations are
reported separately in the decision history.

Regression checks: `node --test tests/coordinator-tab-status.test.mjs` exercises
current review detection, restored audit baselines, rendered indicator markup,
all-theme color precedence, layout rules and reduced-motion cleanup. It uses
synthetic state and makes no native request. `npm run build` checks TypeScript
and production assets. These checks do not establish real-browser geometry or
animation appearance; verify those visually against the deployed UI.

CCNG supports up to two internal read-only approval analysts working
on independent current requests. They use the same review policy as the main
Coordinator and can read only the context and source bound to their assigned
request. They return recommendations; the main Coordinator remains the sole
automated approver, with your existing manual controls unchanged.

Before applying a recommendation, the Coordinator still checks the exact live
request, real user authorization, command and working directory, and any inspected
source hashes. A worker's assertion or analyst recommendation is not authority.
Stale or changed evidence cannot authorize an answer. Ready analyses and pending
approvals take priority over optional recaps; running analysis is not duplicated.

Analysts load the canonical shared environment instructions using the main
Coordinator's current native working-directory metadata, rather than an old
cached directory. They also receive actual worker user instructions and hints
to already known older authorization pages. If retained worker history has no
real user instruction, one first native history page may supply it; this is not
an unbounded history search. The main Coordinator rechecks any original native
page used as authority, including a first page whose cursor is null. Missing or
truncated context stays explicit; it does not become invented authority or an
automatic declaration that the requested action is forbidden.

Source inspection recognizes an explicitly imported fully qualified Python
module only at the exact approval working directory or its `src` layout, with
the dotted name mapped to a `.py` file. It does not search installed packages,
inspect a virtual environment or environment configuration, import the module,
execute embedded scripts or recurse into dependencies. A helper named with
the ordinary word authenticated is not automatically authentication data;
auth-specific names, hidden/credential/Vault paths and sensitive content remain
protected. These source-reader corrections do not approve the command or
resolve an existing manual ask.

Shell review follows the actual evaluation layers of nested commands. Backticks
inside a properly quoted argument or fully quoted heredoc can be literal
documentation text. Their presence alone is not evidence of execution. Genuine
unquoted expansion or malformed quoting still requires review; a syntax-only
pass does not establish the action's targets, effects or user authorization.

The **source reader** is a restricted read-only tool the Coordinator uses to
inspect a file before deciding whether an action is authorized. It can review
safe playbooks and `.yml`, `.yaml`, `.json`, `.md`, `.py` and `.sh` files alongside
the existing JavaScript/TypeScript formats. Project files stay within the worker
directory. A directly referenced file outside that directory needs the exact
current command approval; Ansible `@file.yml` and `@file.json` arguments are
recognized. Older Coordinators can use their existing project-file tool for
these same bound reads when the dedicated approval-source tool is unavailable.

Pending requests in different working directories do not block the older
project-file reader when the requested path resolves to the same file for each
request. Use an absolute path when a relative name identifies different files.
Every returned approval binding keeps its own current working directory, command,
token and source hash; changes during the read invalidate the result.

The reader returns text; it does not execute Python, shell or playbooks, resolve
template/environment values, follow imported dependencies or grant approval.
The [private deployment policy](approval-policy.md) selects restricted or all
local-text reading. Restricted defaults reject credential/Vault content and
sensitive paths; explicitly selected all mode permits them without decryption.
Native permissions, bounded UTF-8/no-NUL files, symlink refusal, paging and exact
current-request/hash checks remain. Hook/concern/name sanitizers stay strict.
Detection is conservative, not proof that arbitrary text is secret-free:
credential-like metadata or unusual YAML tags/aliases may require private
review. In restricted mode, outside-project helper access ends with its approval;
explicit all-reading mode retains its separately authorized local text access.

The rationale starts with `Request:` to describe the action. When approval is
not possible, `Concern:` and `Next:` explain the concrete obstacle and next user
decision or permitted action on separate lines. An **ask** stays pending for your
decision; it is not a decline and is not automatically retried. You can answer
the current request manually or explicitly request a fresh Coordinator review.

If an analyst unexpectedly receives a native question or permission request,
CCNG preserves it and shows a Coordinator error identifying that exact native
conversation and request. Open that conversation in the native client to inspect
it. CCNG does not grant analyst permissions, answer the request or blindly retry
uncertain analysis to clear the wait.

Two analysts are the initial bounded concurrency choice for independent work,
not a response-time guarantee. Model reasoning, source/tool round trips, active
native turns and pending decisions can still delay completion. The event timer
retains the earliest scheduled wake and keeps urgent work urgent when ordinary
events arrive later. Its defaults are a **1.5-second debounce** for urgent work
and a **30-second routine interval**; these are scheduling intervals, not approval
deadlines. Native pause, question, ownership and safe-turn gates still apply.
Saved report intervals and the separate ten-minute task-check cadence are unchanged.

### Delivered worker and child requests

Known native Codex child runs expose delivered pending requests under their
parent, without separate child tabs. Expand **Subagents**, below Tasks, to view
their activity/status; this section starts collapsed. Pending approval/question
cards and necessary recovery warnings stay visible independently of that section.
Backend/Coordinator status remains available.
Native metadata must verify the parent lineage. Existing cards identify the
source child and retain its original thread/request IDs and native answer choices;
manual and Coordinator approval limits remain unchanged. Child-only waiting does
not prevent input to a parent that can otherwise accept it.

For Codex, **Completed — awaiting review** means CCNG has a completed
child turn and has seen no matching parent review. **Reviewed** means the
parent reported checking that result in a normal update. For example, the
parent can write the following standalone line after checking the output.

Reviewed `checks` — Verified the test result.

CCNG requires a unique direct child name and the same completed turn at the
start and end of the live parent message. A new child run needs its own review.
**Completed — review unknown** means CCNG lacks enough evidence to track
review for that result. The backend keeps this information in memory only.
After a restart it does not reconstruct reviews from historical text.
A review can find problems. It leaves tasks and native requests unchanged.

This child context is temporary. Early native requests can be retained in bounded
process memory before discovery; their contents stay private until native
metadata proves the parent lineage. Verified requests then appear automatically
with their original identities. Discovery itself does not resume a child or
answer approvals; eligible active waits have the separate reconnection path below.
Request details never delivered to this connection, or callbacks lost after a
cold restart, cannot be reconstructed from a waiting status. Unknown or
missing details stay explicit; a displayed count is not proof of every request.

Some Codex questions arrive as assistant-message metadata rather than a
blocking approval request. Newly observed complete questions are saved in the
selected Beads tracker and shown under **Open questions → Saved questions**.
The number beside **Native requests** counts only prompts from blocking requests.
It can be zero while a saved question still needs your answer.

**Needs your answer** entries come first. The sidebar omits list numbers because
each chat reply has its own numbering. **Answer received** means Codex accepted
the input. The worker must still process it. **Awaiting confirmation** and
**Delivery unconfirmed** indicate that receipt is uncertain.

On desktop, selecting the chat or receiving a new question reveals that section
inside the sidebar. Ordinary state updates do not repeatedly move it. This does
not focus or scroll the conversation, change saved section sizes, or send an answer.
Mobile retains its normal page scrolling.
A captured question stays beside its original assistant reply through later chat
updates. Select **Go to question** to focus and outline the original question.
On desktop, the jump leaves room for the status bar and pauses automatic
scrolling when you move away from the latest messages. If the reply is outside
loaded history, the sidebar retains its saved answer form. Existing drafts and
submitting, accepted or uncertain delivery state stay attached to the question.
Saved answers are limited to 8,000 characters; a longer retained draft must be
shortened before sending.
Their prompts and choices survive completed turns, history paging, browser
refreshes and backend restarts. This uses the existing tracker, not browser-local
question storage. Historic questions that were never captured are not guessed
to be unanswered or automatically imported.

Choose an option to fill the answer text, or enter free text, then use **Send
answer**. Each question is independent. A saved-card answer is a new ordinary
message to its original Codex worker, including when that original question turn
has completed. It is not a revived native request ID or an approval RPC. Existing
connection, worker ownership, native pending-request and handoff guards still
apply. The answer's native acceptance is distinct from the worker processing it:
Beads stays open until the worker processes the actual answer and closes the
question. A failed Beads receipt cannot erase confirmed native acceptance.

**Dismiss question** explicitly closes only that saved Beads question. It does
not answer or cancel any native permission request, nor cancel input already
accepted. An in-progress local submission prevents concurrent dismissal. After
restart, an uncertain old submission can be explicitly dismissed after checking
its conversation; it is never resent automatically. Submitted, submitting and
unconfirmed answers have no Send control. Native-client replies with exact
question metadata also record delivery; ordinary prose is not treated as an
answer or task closure.

Incomplete/truncated or credential-shaped questions are not persisted; the UI
shows incomplete native metadata or a safe persistence error. Do not put secret
values into question prompts. Use the existing protected input mechanism.
Coordinator, Claude/Mistral enforcement and actual native approval requests do
not gain this saved-question reply path. Native request forms stay separate and
retain their exact controls and callbacks.

Unsent answer drafts survive tab switching in browser memory only. Refresh can
discard drafts, but saved questions, delivery uncertainty and explicit dismissals
remain in Beads. Normal shutdown drains already-started question writes; an
unconfirmed write or hard kill has no durability guarantee. Never use a browser
refresh to retry uncertain input. Beads
provides persistence through its existing native routing; this feature does not
promise atomic input delivery across separate CCNG instances or add synchronization.

CCNG holds automatic Coordinator messages, reports, task checks,
summaries and handoffs while a verified live question awaits human input,
including ambiguous submission, using existing bounded queues and pre-send gates.
Those ordinary control inputs must not retire an editor without user intent.
No interval, timer, native RPC, permissions or separate model call is added.
Manual answers retain the exact native request identity and wait for native
resolution. Duplicate submissions are blocked while confirmation is pending.
A failed or unconfirmed answer stays visible with an error. Answers made in
another client clear here after the corresponding native resolution arrives.
Some external steps or unsupported answer formats still require the exact
native action shown by the card.

Received requests appear automatically. A native wait without its details is
shown as **Waiting for request details**, loading or unavailable status; it does
not establish a question you can answer or another client's ownership. There is
no normal Load/Retry step and no child recovery button. An optional parent-only
**Advanced recovery** action reconnects that session explicitly; it does not
answer a request or guarantee recovery of a lost callback.

### Automatic native reconnection

Since 1.4.0, CCNG permits a bounded reconnection attempt for an already-open local
Codex worker or a known child whose native parent lineage is verified. A fresh
native status must show active work with `waitingOnApproval`, and the wait must
have no delivered current request. Since 1.4.2, an exact delivered file approval
whose paths/diff remain unavailable after bounded history lookup may also receive
one guarded snapshot reconnect. An actionable card with available details keeps
its native controls without another reconnect. The existing
five-second backend poll coalesces the attempt once per context, connection and
wait episode. Since 1.28.4, an explicit native transport overload rejection
(`-32001`, `Server overloaded; retry later.`) permits at most two additional
attachment attempts, at least five seconds apart, while the same wait,
connection, history revision, ownership and delivery guards remain current.
Codex rejects that exact request before dispatch; no command or answer is retried.
A successful attachment, missing callback, timeout, disconnect or other failure
retains the existing one-attempt limit. The diagnostic and existing manual
controls remain available after the budget is exhausted. No new timer is added.

The delivered-file attempt remains tied to the original request, working
directory, connection and history revision. Failed history or snapshot reads
consume its automatic allowance; they do not cause a repeated poll/reload loop.

This reattaches the existing native conversation and can replay original request
IDs. Since 1.4.1, that same response requests one full recent turn so pending
file changes can be matched by exact thread, turn and item IDs even when durable
history omits them. Later live changes take precedence. It sends no approval
answer, permission/configuration override or command retry. Intentionally idle/unloaded, foreign, paused, stopped, Coordinator and
handoff contexts are excluded. If an eligible active context becomes idle before
reattachment arrives, native resume may continue that conversation; this race is
included in the approved behavior. There is no new timer, persistent store or
Claude support. Earlier unavailable waits are not claimed recovered; actual
replay and phone/browser acceptance require live verification.

File approvals automatically load available native proposed paths, change types
and diffs. CCNG joins them only to the exact conversation, turn, item and current
request; the coordinator receives the same content. Loading reads bounded native
history, without approving, executing or opening arbitrary files. Loading,
unavailable content and truncation remain explicit. Large proposals show their
limits rather than claiming the excerpt is complete. Request identifiers alone
do not describe the proposed changes.

Alongside **Allow once**, an offered Codex rule can expose **Allow always**.
The buttons stay together in a compact wrapping row. Exact saved-rule scopes
appear below it, with matching labels when more than one reusable rule is offered.
Review the displayed command-prefix, network-host or MCP-tool scope. Codex owns
rule saving; CCNG has no separate permission allowlist or native-config writer.
**Allow for this session** grants only the native session scope. File-change
requests expose that supported session choice even when the protocol does not
include an explicit decision list; they have no permanent option. Filesystem/network
permission requests offer once (turn) or session for exactly the requested profile,
never an invented permanent permission. Coordinator permission grants remain
unavailable. Unoffered or changed rules are rejected.

Native save warnings remain visible. Request resolution alone does not prove
that a rule was saved to disk; shared native settings can affect other sessions.
After a confirmed manual Codex approval, focus returns to the same editable
input unless tab/dialog changes or visibility make that unsafe. Decline,
coordinator review and failed answers do not move focus. Claude approval work
remains postponed.

### Request time and attention

An approval card's **Requested at** value comes from the native request's
`startedAtMs`: the time that request started. It shows the full local date and
time, including seconds and time zone, with its corresponding ISO value.
CCNG may receive or render the card later; browser arrival, first observation,
chat-message time and rendering time are different events. Missing or invalid
native time is shown as unavailable, without a substituted timestamp, estimate
or new timer.

Agent tabs stay neutral while an eligible delivered command/file approval awaits
a configured Coordinator, including startup, evaluation, pause or temporary
unavailability. Waiting for native confirmation also stays neutral. These waits
do not mean the Coordinator has a concern or needs you to decide.
Amber means actual user action is needed: a Coordinator referral or concern,
a decision question, explicit linked Beads input, a native manual-only approval
or permission, or an actual answer error. If no Coordinator is configured, a
native approval that needs manual review remains amber. Ordinary blocked or
queued tasks do not become questions. An analyst recommendation alone does not
create a Coordinator referral. A native wait
without a delivered request stays neutral with **Request details unavailable**.
When the selected conversation genuinely needs your attention, its top tab
edge stays amber in all three themes while its saved chat-colour fill remains.
The input header uses the same request evidence, including child requests,
Coordinator review and native confirmation. These indicators do not change
the actual pending request, its answer controls or execution gates.

Some native command checkpoints require a fresh human decision. CCNG declares
support for receiving these prompts and shows their original command and manual
Allow once, Decline and Cancel turn controls, subject to the actual native
choices. They cannot be sent to the Coordinator for approval, saved as rules or
granted for a session. Internal attestation and client-owned verification
exchanges remain outside ordinary approval recovery.

Codex structured questions use an under-development native feature. Installation
attempts its native setup and startup checks it; missing or unsuccessful setup
warns and continues. Existing native workers are not restarted automatically.
See [native question setup](installation.md#native-codex-question-setup).

## Tasks, answers and notifications

The backend loads [worker instructions](../server/worker-instructions.md)
at startup. After deployment, new Codex turns in new and existing worker
chats receive them even when Beads is unavailable. Steering an active turn
does not reload instructions.

If a sandbox blocks the Beads gate lock or local socket, the worker can
request native approval once for the same read with `BEADS_DOLT_AUTO_START=0`
and `bd --readonly`. Keep the same tracker, filters and limits. An empty
JSON list with exit code zero is a successful read. Approval applies only
to that command. This procedure grants no permanent access, makes no write
retry and leaves server startup settings unchanged.

The task section reads the project's existing Beads tracker directly. Agents
maintain task states; chat prose, plans and idle status do not close tasks.
Totals describe all linked current work. Actual **Needs input** items come first,
followed by **Blocked** work, then the remaining tasks in their usual order.
**Queued** means unfinished prerequisites and does not mean a user decision.
A parent-task relationship alone does not make its child Queued.
Three natural-height rows are visible by default; scroll for the rest.
Vertical scrolling at a Tasks list edge, including a short list with no internal
scroll range, can continue through the Tasks section to the surrounding sidebar.
The desktop sidebar remains bounded; on mobile the gesture can continue to the
normal page. Resizing Tasks does not add a second scroll barrier. This uses native
browser scrolling; there is no custom touchpad or wheel-event handling.
An ordinary **Blocked** task can await tools, resources or other work; it is not
automatically relabelled Needs input or shown as a question. Explicit input
states or worker-recorded Question tasks identify human input needs.

**Link tasks** associates existing records with this conversation through Beads
labels. It changes no task state, ownership, content or other labels. Link only
work that belongs in this chat. A record can deliberately have multiple links.
An unavailable tracker shows an error, rather than treating missing rows as
resolved work. CCNG does not initialize or migrate a tracker merely by opening it.

Click a task to read its recorded description and notes. Ordinary blocked tasks
show that context directly, without implying an answer is required. Queued tasks
show the prerequisite names. **Ask about blocker** requests the current blocker,
next step and whether an actual user decision is needed; optional direction stays
within the existing scope.

For actual input tasks, **Send to worker** sends your answer with task
context; **Ask what is needed** requests clarification. Input dialogs lead with
**Needed** and **Why**, with steps and background under expandable **Details**.
The worker must process the answer and update Beads. Sending it neither closes
the record automatically nor grants execution outside the existing scope.
Needed/Why must come from the task's recorded information. If the worker has not
recorded the question or reason, the dialog says so; it does not invent them.
Old question wording inside an ordinary task's description remains recorded
context; it does not establish a current input request by itself.

Discuss and clarify the problem and options in ordinary chat before an approval
card. A card should ask approval of a concrete, explained proposal, not force an
early approach choice. Actual unanswered chat questions are recorded in Beads;
recording a question does not turn the discussion into an approval. Existing
native command and permission approvals keep their own exact controls.

Each structured question item or ordinary input task asks for one independently
answerable decision or action. Options are alternatives for that decision;
independent decisions use separate items/tasks, even when a provider displays
several items together. The worker processes each answer separately and leaves
unanswered choices open. Native approval commands and controls keep their exact
scope; this rule does not split or rewrite them.

Ordinary prose questions are not guessed from transcripts. Agents record actual
unanswered chat questions in Beads, including discussion clarifications; those
appear once in Tasks with a **Question** label. Native approvals remain in
Open questions.

**Notify me** watches observed input needs, errors and completion for that task.
Alerts use native browser notifications while CCNG is open, including when its
page has focus. Browser consent and a supported secure context are required.
CCNG does not insert completion banners or substitute an in-app alert panel;
permission problems use existing settings feedback. Clicking a notification
opens the originating worker/task. Mobile notification work is postponed.
Refresh/reconnect establishes a baseline instead of replaying historical events.
Missing records do not imply completion, and Beads closure is not independent
proof of successful delivery. There is no closed-browser or email delivery.

## Reports, model and effort

Worker settings offer **Task report every**: **1h**, **15min**, **5min** or **Never**,
plus one-off **Report now**. Never is the default. Saved intervals belong to
CCNG's existing backend timer; browser refresh does not reset the deadline or
require selecting the radio again. Workers do not need their own report loops.

Reports begin with this fixed table, with one actual task per row (an optional
`## Standard Task Report` heading may precede it):

| Task | Status | Outcome / next step |
| --- | --- | --- |
| Example implementation | 🟨 In progress | Finish the affected checks. |

Statuses are **🟩 Done**, **🟨 In progress**, **🟥 Blocked**, **🟥 Needs input**,
**🟥 Failed**, **🟪 On hold**, **🟦 Queued**, **🟧 Deferred** or **⬜ Unknown**.
Each task and outcome must be nonempty. The overview covers every active
workstream in this conversation's authorized scope, using known evidence.
End the table with a blank line, then write the release evidence line:
`Release: <version or unknown>; publication: <evidence or unknown>; deployment: <verified scope or unverified>.`
An empty table must state `Tasks: none in scope.` or
`Tasks: unavailable — <reason>.` before that line; do not invent placeholder tasks.
The same schema is sent in manual, scheduled and detailed requests, including
steering an already-active worker. It is defined in
[worker base instructions](../server/worker-instructions.md).
CCNG validates the shape and exact status labels; it cannot establish factual
truth or force the model to comply. A nonconforming final reply remains visible
and produces a format error, without an automatic resend.

**Report now** adds three concise lines after the release evidence:

- **Doing now:** the worker's current activity.
- **Next:** the next authorized step, or the condition it is waiting for.
- **Need from you:** the existing decision, answer or action needed and why;
  **None** when no input is needed.

Unknown information must be stated as unknown. These lines summarize existing
needs and do not answer or replace native questions or approvals. Scheduled and
Coordinator-requested reports keep their existing concise overview. If Report
now coalesces with a report already dispatched or with an unconfirmed failed
send, its captured prompt stays unchanged; the new overview applies to the next
explicit report after that request is resolved. CCNG does not resend it.

Select **Detailed report** beside **Report now** for a one-off expanded report.
It starts with the normal overview and the three Report now lines, then each
linked Beads task actually marked in progress, with its title/ID and up to ten recent attributable actions indented
beneath it. Actions use available timestamps and evidenced outcomes; fewer or
missing entries and unknown times must be stated. This option does not change
scheduled reports or save a new reporting interval.

Only explicit detailed requests permit bounded read-only lookups of existing
linked Beads records/notes and supported native history. They authorize no new
project execution, tests, external checks, research, secret reads, model calls or
permission changes. Task-update time is not action time, and launching or returning from a
tool alone does not prove success. Details share the existing 32,000-character
report limit; omitted detail must be identified.

An unsent queued report can be upgraded to detailed, never downgraded. If a normal
request is already dispatched or cannot safely be upgraded, visible feedback
says it remains unchanged; CCNG does not send a second report automatically.
Check its status before making a later explicit request.

Internal report triggers are hidden in CCNG history; actual reports remain
visible. Native provider history is not deleted. At most one report is
outstanding per worker; Report now coalesces with a queued due report. An explicit
Report now can still queue when ordinary coordinator messages fill their four-
message limit. It retains every existing message and permits only one additional
manual report; scheduled and Coordinator-generated requests keep the normal cap. Native
questions, pause, ownership, branch handoff and failed sends still gate delivery.
Reports request the next safe checkpoint; they do not interrupt unsafe tools.

Stopping CCNG stops its report timer. Startup loads saved intervals, publishes
available dashboard evidence and requests one fresh report only for workers
with enabled intervals. Never skips startup reports as well as recurring reports;
the dashboard uses stored summaries/tasks. Report now remains a manual one-off.
Enabled schedules continue without replaying a
burst of missed intervals. Closing a tab removes that worker's CCNG schedule.

The Codex **Model** and **Effort** controls use the native runtime's catalog and
supported choices. Changes apply to subsequent turns without interrupting the
current turn or changing global permissions. Use follow-up messages to correct
earlier instructions, or the existing branch action for a separate conversation.

### Claude Auto and Manual permissions

New Claude chats, including handover receivers, start with Auto selected.
Branches inherit a parent's explicitly requested Auto/Manual preference; without
one, they use the same Auto default. Their
requested mode is retained with the existing private workspace metadata for open
chats, so a new managed process after restart uses the same preference. Explicit
Auto/Manual changes are retained only after the native control acknowledges them;
an observed fallback is not silently saved as your choice. Restoration only reads
the chat and preference; it does not start a process or answer a pending request.
A reopened chat without a saved preference requests Auto on its next managed
start. Only open tabs retain preferences across a backend restart. An empty
operator list does not turn off this default. A per-chat Manual choice
overrides an unchanged operator
Auto selection; changing the operator selection deliberately supersedes the older
preference for that affected chat. Configured intent, native acknowledgement and
the latest reported mode remain distinct evidence. The Auto configuration note
shows the requested startup mode, including the default for older chats. An explicit Manual
preference suppresses that note even when the operator list includes the chat.

Operators can enable Auto for exact sessions directly in the existing private
`INSTALL_DIR/etc/config.conf`; no browser is required. Use a comma-separated list
of full Claude worker IDs (at most sixteen), or `disabled`:

```text
claude_auto_review_sessions: claude-11111111-2222-4333-8444-555555555555
```

The example ID is synthetic. Keep real IDs and deployment settings in the
protected environment configuration. New managed processes for selected sessions
receive native Auto mode; no session starts or resumes merely from this setting.
Removing a previously selected ID requests Manual only for that affected managed
session. Other sessions and all Codex permissions remain unchanged.

After installing a version that supports this key, the service owner can reload
only these selections live, using the appropriate existing service manager:

```sh
systemctl --user kill --kill-whom=main --signal=HUP command-center-ng.service
```

For a system-managed deployment, use its existing system service instead.
Reloading does not restart the app or interrupt a worker. Check the existing
service journal for `Claude permission configuration reloaded` and its per-session
outcomes. A configured future mode, a native acknowledgement and a native reported
mode are distinct evidence; an unconfirmed result is never retried automatically.
An unchanged reload makes no duplicate setter call. To retry deliberately after
investigating an unconfirmed outcome, use the explicit per-chat control or change
the selection deliberately. Invalid settings leave the last selection intact.
This reload does not apply unrelated listener, authentication or provider settings.

### Optional browser controls

For a connected Claude session currently managed by Command Center, its worker
settings offer **Enable Auto** and **Use Manual**. These explicitly request
Claude's native `auto` or `default` permission mode for that session. Native
Claude determines whether Auto mode is available; an unsupported or rejected
request stays visible as an error. No global default, Codex permission setting
or other chat is changed.

The **Claude reports … mode** line uses native initialization/status evidence.
A request acknowledgement is displayed separately and does not claim that
Claude has reported the requested mode. Native fallback to Manual remains
visible even after an earlier Auto request was acknowledged. Pending and
unconfirmed changes are shown explicitly; **Refresh permissions** reads current
settings without starting work or automatically retrying a setter.

The controls are unavailable for externally owned sessions or after the managed
SDK process ends. Acknowledged Auto/Manual choices are also retained for the
next managed process; restoration does not start one. Changing modes never
answers, dismisses or replays an
already pending permission request; use that request's existing native controls.
Configuration and native acknowledgement alone do not establish a completed
tool action or full browser Claude-chat acceptance.

### Readable AAP references

AAP procedures, results, reports and input requests pair object IDs with verified
readable names: jobs, job/workflow templates, workflow runs, projects, inventories,
hosts, credentials and other referenced objects. A job names its actual job
template and includes its own name when different; workflow runs follow the same
rule. Generic examples are `Job <id> — <actual job-template name>` and
`Inventory <id> — <actual inventory name>`.

An ad hoc job without a template uses a verified readable purpose rather than an
invented template. If the name is unavailable, say
`<object type> <id> — name unavailable`; do not guess or request secret credential
values to identify it. This is reporting guidance, not additional AAP access,
configuration, native permissions or model authority. Public examples stay generic.

## Images, Markdown and copying

Paste an image into the input with the platform's paste shortcut, or choose
**Attach image** to use the native file picker. The picker works independently
of clipboard-image availability and stays tied to the chat where it opened.
Cancellation adds nothing; the same file can be selected again after removal
or a read error. Previews can be removed before sending.

Supported types are PNG, JPEG, GIF and WebP: at most **four images**, **4 MiB
each** and **8 MiB total** per message. An image can be sent alone or with text.
Provider/model limits still apply. Pending native requests permit drafting
attachments but block sending. Actual Android Firefox interaction remains
unverified; local tests do not prove the phone picker experience.

Unsent images live only in this page's per-chat memory. They survive tab changes
but disappear on refresh or page close; text drafts keep their existing browser
persistence. Sent images remain in native history and use authenticated message
URLs in CCNG. Remote image URLs and native local-file references are not fetched.
There is no image-draft upload directory, database or localStorage persistence.

Chat supports Markdown headings, lists, quotes, links, task lists, fenced code
and GitHub-flavoured tables. Tables scroll horizontally. Raw HTML remains
disabled; remote Markdown images appear as links instead of loading themselves.
Pasted user text retains line breaks and spacing. Code examples remain literal.

**Copy this** copies a message's complete source text. Each fenced or indented
code block has a separate copy control. Copy never runs code or sends messages.
Native clipboard denial is not bypassed; selectable text remains for manual copy.

## Desktop chat scrolling

The desktop history follows incoming replies and tool actions while you are at
the bottom. Scrolling upward pauses following immediately, including a small
movement near the latest message. Live updates and layout changes must not turn
following back on while you are reading earlier content. Scroll back to the
bottom to resume following. Each worker keeps its own saved reading position.

Mobile continues to use the ordinary page scroller and its existing navigation
controls. These scrolling gestures do not send messages or alter native work.

## Layout and lifecycle

The palette menu offers **classic**, **contrastful** and **light** themes. Desktop
overview width, section boundaries and the history/composer divider are resizable
with keyboard controls. Preferences stay in the current browser.


### Desktop overview height

The desktop overview fills its available pane height without extending the page.
Report and model controls stay at the bottom; the upper content, tasks and open
questions scroll when necessary. Saved section heights remain bounded by the
pane, so enlarging a section cannot push settings beyond the browser. Short
windows and long feedback can scroll within the settings area. Existing divider
keyboard controls and reset remain available. Mobile keeps its continuous page
and compact expandable settings rather than a pinned desktop footer.

Desktop tabs share the available strip width up to Coordinator. On hover they
expand horizontally up to the visible worker strip width, temporarily show their own saved
chat-colour tint and push neighbours aside; only the selected tab is taller. More than six conversation
tabs, counting Coordinator, use two stable rows. Selecting a worker places its
row nearest the chat without changing the saved tab order. The worker strip
scrolls horizontally beside Coordinator, so overflow remains reachable.

The close button stays visible at the right edge of a hovered tab. Titles wider
than the strip are shortened with an ellipsis; hover the title for its full
tooltip. Close and selected-tab reorder controls retain their width.

Mobile keeps one horizontally scrollable tab row, without hover expansion or
row switching. It uses one naturally scrolling full-width page with compact
overview and the chat history in the page flow, followed by a six-line input.
There is no separate 30-line history scroll area. Long input scrolls internally.

The page requests native content resizing when the software keyboard opens
([native viewport setting](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport#interactive-widget),
supported by Firefox 133 and later). This
lets the document use the area above the keyboard while preserving normal page
scrolling and pinch zoom. Browsers that ignore the hint retain their native
keyboard behavior. Actual phone visibility still needs device verification.

The mobile action row reserves space for **Send** on the right alongside Attach,
Branch and Interrupt; the other buttons can wrap their labels within their own
space instead of pushing Send onto a separate lower row. When the chat input
has focus, focusing it or reducing the visible viewport reveals the action row
using native page scrolling. Closing the keyboard does not pull the page back
to the composer. A touch swipe, mouse wheel or pointer interaction outside the
draft cancels pending reveals and pauses automatic scrolling, even if the draft
retains focus. Later browser toolbar or viewport changes therefore leave your
reading position alone. Tap the draft (including an already focused one) or focus
it again to restore keyboard assistance. Pinch zoom remains under browser control.
Navigation uses the browser’s native visual viewport when valid. If those
measurements are absent or temporarily invalid, it still uses explicit viewport
bounds: root client width (then window width), window height and zero offsets.
Wide chat content must not decide the buttons’ far edges. Normal page scrolling,
horizontal panning and pinch zoom remain available.

Accessible navigation controls stay at opposite edges of the mobile viewport
while the page scrolls: **Jump to top** at the top right and **Jump to bottom**
at the bottom right, respecting device safe areas. The space between them remains
available for normal scrolling and interaction. **Jump to top** appears when the app section above history is out of
view and returns to the page beginning. **Jump to bottom** appears independently
when the end of the chat is out of view, revealing the latest chat and its
composer without focusing the input. Both buttons appear in the middle; neither
is needed when both ends are visible. They follow the selected conversation and
its current height as messages arrive. Earlier messages still load only through
**Load earlier messages**. Desktop scrolling and saved positions are unchanged.
Mobile hides resize handles and worker coordinator recaps,
ignores desktop sizes without erasing them, and keeps the actual coordinator
dashboard. Worker settings collapse to a cadence/Report now row; expand for the
other controls. Phone keyboard and rotation acceptance remain separate checks.

Codex owns its native conversations and execution. Closing a browser or tab does
not end native work. CCNG currently owns its Claude SDK
processes inside the web backend: stopping the backend interrupts those runs, while native
history permits later resume. CCNG does not currently attach those processes to a separate Claude daemon.

Claude Code also provides a native background supervisor and terminal attachment.
That alone does not establish a supported SDK connection for CCNG's exact native
requests and events. With the assessed SDK 0.3.212, no documented local-daemon
attachment was verified; native background mode cannot combine with SDK/print
mode. See [native agent view](https://code.claude.com/docs/en/agent-view#dispatch-an-agent-from-your-shell)
and [the SDK subprocess model](https://code.claude.com/docs/en/agent-sdk/hosting#the-subprocess-model).
The user selected native support only: no custom daemon, socket protocol or bridge
is implemented to fill this gap. Native runtime migration remains unimplemented;
recheck supported interfaces if a future version supplies the needed capability.

See [workspace restore](workspace-restore.md) for persistence and recovery,
[coordinator guidance](coordinator.md) for review boundaries, and
[release notes](release-notes.md) for changes by version.

Report feedback distinguishes queuing from a confirmed request waiting for a
response; it does not claim the worker has started writing. If the turn ends
without a recognized Standard Task Report, a visible error replaces a false ready
announcement. Pending permissions and unsafe work are not interrupted, and
unconfirmed delivery is not automatically retried. A finished invalid or missing
report releases **Report now** for another explicit request when worker input is
available. The warning remains visible until another request is delivered.
A queued or confirmed pending report still disables duplicate requests; its status
explains the wait. Disconnected workers or workers that cannot accept input show
an availability note.

The existing read-only native history poll also recovers a missed completion event
for a confirmed Codex report. It requires the exact report turn to be terminal at
the native history head and preserves pending native requests, pause and stop
controls. It recognizes valid report text from that turn before settling it;
it never automatically resends a report or changes the saved cadence.

Recognition requires the table and release line above in a fresh completed
assistant reply associated with the confirmed request's exact turn. Quoted/code
examples, older messages and other turns cannot satisfy it. Invalid table
format is distinguished from a turn that produced no report. Existing native
permissions, pause, ownership and delivery guards remain unchanged.


## Correcting earlier messages

Send a follow-up message to correct an earlier input or change a decision. State
what has changed and which earlier instruction it supersedes, keeping the original
communication traceable. Edit/Rewind was withdrawn, including whole-turn,
individual-message and Claude variants.

Use **Branch here** or **Branch chat** when you want a separate conversation.
Branching preserves the original history and remains distinct from correcting
instructions in the current chat. It does not undo files, commands, deployments,
tasks or permissions.


## Saved coordinator decisions

Recent decisions show two readable bullets: the request and the decision/rationale.
A separate Saved/Saving/Not saved status describes local persistence; it does not
change whether a native approval was acknowledged. Coordinator summaries are
saved privately and reload after restart, including recorded names for closed
tabs. Delivery events remain temporary. A visible warning explains unavailable
or unsaved history even when the list is collapsed. Records do not grant authority
or replay native answers. Since 1.4.2, the latest matching needs-user explanation
can reappear, dated, on a verified current request after reconnect. It waits for
your decision until you explicitly ask the Coordinator to review again. Matching
requires a request fingerprint and a stable native identifier; old or ambiguous
records remain history-only. Answer current requests in Open questions.
See [storage details](coordinator.md#decision-summaries-after-restart).

The Coordinator can decide immediately when it already has sufficient current
action, source and original user-authorization evidence. It retains all final
checks; an analyst still running is not a reason by itself to delay that decision.

## Loaded conversation order

From 1.16.0, chat pages follow native turn/item order rather than clock sorting.
Refreshing recent history preserves loaded older pages, the earliest paging
boundary and newer live messages. The former silent 600-record trim is removed.
Use Load earlier to fetch more native pages; each fetch still requests 20 turns.
Loaded records remain process memory, so explicitly loading a very large history
uses more memory. Native compaction affects model context separately from this
chat view; absence from the current page alone does not prove deletion.

## Delegated sidebar monitoring

One internal progress helper follows worker progress, linked tasks and blockers
and updates sidebar recaps. It is separate from the two approval analysts and
uses the Coordinator's model/effort and shared instructions. It has bounded read
and sidebar-publication tools only. The main Coordinator retains final approvals,
concerns, user decisions and relevant relays; approvals do not await this helper.
No extra worker tab, report schedule or task-writing authority is added.

## Browser connection recovery

After a backend update or restart, the website refreshes once it receives the new
backend's workspace snapshot. This includes same-version configuration restarts.
Ordinary network or native Codex reconnects to the same backend do not refresh
the page. Existing browser storage saves text drafts, selected chat, tab order
and reading position first. Unsent images, retained question answers, open forms,
current actions or unavailable browser storage delay the refresh. No message or
approval is submitted by this operation. One manual refresh is needed to load
this feature into a tab opened before version 1.28.0.

A lost browser update stream is separate from the backend's native Codex
connection. During browser recovery, CCNG says it is reconnecting and keeps Send
disabled until it receives a fresh workspace snapshot or an authenticated
read-only state response. Transport open/heartbeat signals may trigger that
read, but do not prove the agent is connected. A failed recovery read can retry
on the next existing transport signal. Returning from a hidden page, restoring
from the browser back/forward cache, or regaining network connectivity replaces
the browser stream and reads fresh state. Overlapping recovery events share the
pending check; another background/foreground cycle supersedes an unfinished one.
Each state read has a 15-second deadline, so a suspended fetch cannot block later
recovery. There is no polling loop. Later snapshots, disconnections, cleanup and
login changes invalidate obsolete reads and errors. A successful current snapshot
or read clears only its own connection error, preserving unrelated errors.

Recovery does not submit input, answer requests or resume native conversations.
Unsent text and existing native request/ownership controls remain. Genuine native
disconnection retains its separate Reconnect Codex action.

Large history snapshots may exceed the stream buffer. CCNG now waits for output
to drain and coalesces intervening updates into the latest complete snapshot. It
does not discard loaded history or disconnect solely because a legitimate frame
is large. Other browser clients continue independently; session checks still
apply while a client is waiting and during heartbeats.

For connection diagnosis, the existing backend service log records numeric native
WebSocket close codes, allow-listed transport error codes and the first browser
backpressure event per connection. It contains no chat text, request bodies or
session tokens. An incomplete chunked response means an open HTTP stream ended
incompletely; that error alone does not identify which component closed it.
