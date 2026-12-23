# Command Center NG

Command Center NG (CCNG) is a browser workspace for local AI coding sessions.
Keep conversations, project tasks, questions and progress together while the
native agent runtime continues to own execution and permissions.

**One CCNG deployment is currently intended for one engineer.** The application
does not provide multi-tenant isolation. Agent tabs organize projects and
conversations, not different human users. Additional reverse-proxy logins do not
create isolated CCNG accounts or workspaces.

Fresh **2.5.0** installations use `~/ccng-wd/{codex,claude,mistral,gemini}`
for provider state and `~/ccng-wd/projects` for shared project directories. CCNG
creates missing project folders safely within that root. The Linux account and
native permission controls still govern access; these folders do not isolate
agents or separate installations using the same account.

## Why it exists

Working across several projects makes it easy to lose context or miss a question.
CCNG puts each conversation in a tab, keeps its tasks close to the chat, and adds
a coordinator overview so you can see where your attention is needed.

![Worker chat with linked tasks and report/model settings](docs/screenshots/worker-workspace.png)

Development screenshot: worker chat, project tasks and settings in one workspace.
Screenshots show an earlier UI; displayed versions and task states are historical.

<details>
<summary>See the coordinator dashboard and image attachments</summary>

![Coordinator chat and clickable project progress overview](docs/screenshots/coordinator-overview.png)

The coordinator brings project progress and decisions together.

![A worker conversation with image attachments in its draft](docs/screenshots/image-attachments.png)

Paste or attach images while keeping the conversation and project tasks visible.

</details>

<details>
<summary>See the mobile interface</summary>

| Overview and tasks | Chat and input |
| --- | --- |
| <img src="docs/screenshots/mobile-overview.jpg" alt="Mobile wrapped tabs, project tasks and compact worker settings" width="280"> | <img src="docs/screenshots/mobile-chat-input.jpg" alt="Mobile conversation, activity status and chat input controls" width="280"> |

[Full-size overview](docs/screenshots/mobile-overview.jpg) · [Full-size chat](docs/screenshots/mobile-chat-input.jpg)

Mobile development screenshots from the 0.44.0 era; displayed versions and task
states are historical. EXIF metadata was removed without changing image pixels.

</details>

## What you can do

On phones, the page requests native content resizing when the keyboard opens,
including on Android Firefox. The chat input keeps Enter for newlines and reveals
its Send row when the keyboard reduces the visible page. Scrolling back to read
history pauses this automatic reveal until you tap or refocus the draft. Earlier-history navigation
stays above the status strip, which occupies its own space on phones instead of
covering the first message. Claude chats can load older native history without
dropping messages already loaded. Earlier-history loading works through long
background-only gaps and reports progress. Desktop shortcuts remain available.
See [mobile layout and controls](docs/usage.md#layout-and-lifecycle).

On desktop, scrolling up pauses automatic following of new replies and tool
actions. Returning to the bottom resumes following; changing tabs retains each
conversation's saved reading position. See [chat scrolling](docs/usage.md#desktop-chat-scrolling).

Agents discuss and clarify proposals in chat before requesting approval through
a card. Actual unanswered chat questions remain visible through Beads Tasks.
On desktop, selecting a chat with pending questions reveals its Open questions
section within the sidebar, keeping the conversation and answer drafts in place.
Captured assistant questions also stay beside their original reply through chat
updates. The sidebar links to that question, or offers its answer form when the
original reply is outside loaded history.

Operators can select one local shared `AGENTS.md` through the existing runtime
configuration, independently of each chat's project directory. Ansible accepts
the same optional source through protected deployment inputs. See
[shared environment instructions](docs/usage.md#shared-environment-instructions).

Claude groups actions from a running turn above follow-ups sent during that
work. The original conversation records stay in native order.

Ordinary draft edits reuse the existing rendered message list and unchanged
Markdown/timestamp rendering. Live message,
status and request updates still render normally. Successful status-only checks
leave no chat activity row or replacement group. Work updates, errors and question
controls stay visible, and the original native history is retained. Verified Claude task notices
appear as collapsed activity with readable headings and original details; genuine
user XML remains user text. Forwarded Claude subagent messages carry a native-source
label so their progress is distinguishable from the parent agent. Show or hide
these messages with the per-chat switch beside Create handover in Project;
questions and approvals remain visible. See [chat display and typing](docs/usage.md#chat-display-and-typing).

- Open local Codex or Claude conversations, or start new agents in explicit project directories.
  New Claude chats wait for native history to become available; a recovered session
  clears its earlier refresh error when it reports activity.
- Use the optional local Mistral Vibe ACP integration once its native runtime is
  separately installed and authenticated. See [Mistral setup and limits](docs/usage.md#local-mistral-vibe).
- Keep up to sixteen workers plus a separate coordinator in one workspace.
  Conversation tabs join their chat pane; the taller Coordinator control has a
  distinct outline and divider.
- Create a versioned receiving chat from the Project overview after choosing
  Codex, Claude or an available Mistral runtime, prepare and verify the file first,
  then import automatically at startup. Enter a new absolute directory in
  **Create handover** to create it for the receiver. Link the same source Beads tasks before import, keeping their states
  and source associations. Different project directories can share those tasks
  when they select the same Beads tracker, including Codex-to-Claude handover.
  Existing versions require an explicit open-or-increment choice. See [chat handovers](docs/usage.md#chat-handovers).
- Chat, steer active work, interrupt a turn and answer supported native questions or approvals, including eligible current assistant-question cards. Completed Claude question exchanges remain visible in chat after their pending cards close, including when reloading native history.
  New complete Codex question cards remain in Beads until answered or explicitly
  dismissed, including after completed turns, refreshes and backend restarts.
  If native Codex explicitly rejects an outdated turn, refresh its current state
  and retry ordinary input once when safe; uncertain deliveries are not repeated.
- See received native requests and matching file-change details automatically, including verified Codex child requests in their parent chat. Distinguish requests needing your answer from native waits with unavailable details.
- See native approval creation times and selected-tab attention highlights. See [request time and attention](docs/usage.md#request-time-and-attention).
  The Coordinator tab has two rows: its name above and green **Evaluating…**
  below during active approval review. A newly raised concern shows amber
  **Concerned.**, softly fades in and out three times over nine seconds, then
  clears. Reduced motion shows the text without animation for the same period.
  Refresh/reconnect does not replay old concerns; pending question cards remain
  available after the temporary indicator disappears.
  Amber marks actual user action: a concern or referral, a decision question or
  specific input. Configured Coordinator review and confirmation waits stay neutral.
- Attempt automatic reconnection of eligible active Codex waits with missing request details, without answering approvals. A delivered file approval missing its proposal can receive one guarded live snapshot after bounded history lookup.
  Reconcile an interrupted Coordinator with current native history so a stale
  active-turn indicator cannot indefinitely block reviews. Pending questions,
  actual active turns and pause controls remain authoritative.
- Write multiline messages on mobile with Enter for newlines and the Send button
  for sending; desktop keeps Enter to send and Shift+Enter for newlines.
- Branch a Codex or Claude conversation, then hand tasks and a summary back to its parent.
  **Branch here** suggests substantive topics from the selected reply and nearby conversation,
  lets you edit the topic, names the child `Branch <topic>`,
  and requests only a greeting before it waits for your direction.
  Claude handback waits for the parent turn boundary and verifies native receipt before closing.
- See linked Beads tasks with input needs and blockers first, conditional On hold states and optional native browser task notifications.
  Open ordinary tasks to read their recorded context and blocker notes directly;
  actual questions retain their separate Needed/Why answer prompts.
- Request task reports in a consistent colourful task/status table, with optional detailed action histories. Report now also explains what the worker is doing, what comes next and where it needs your input. Choose a saved interval, or Never to disable automatic startup and recurring reports. Report now remains available when ordinary coordinator messages fill the queue, retaining those messages and coalescing repeated report requests. Read-only history checks recover missed report completions; a finished invalid report releases Report now for another explicit request when worker input is available.
- Match the active conversation tab background to its chat-input title tab while retaining status frame colours.
- Fill available desktop tab space up to Coordinator and expand titles with their chat tint on hover up to the visible strip width, keeping close controls reachable; above six conversations use two rows with the selected row nearest the chat. Mobile keeps one horizontally scrollable row.
- Recheck overlooked tasks and stalled delegated work silently every 10 minutes, including safe recovery of stalled child waits, with the next check shown in the coordinator.
  Internal checks omit routine acknowledgements and tool introductions; useful findings and questions remain visible.
- Keep coordinator decision summaries across restarts in a private local file.
- Delegate worker progress, linked-task/blocker monitoring and sidebar recaps to one internal progress helper, independently of approvals.
- Keep loaded chat pages in native order across refreshes without the former silent 600-record trim; load earlier pages explicitly.
- Keep current Claude tool requests and confirmed progress visible below the selected top tab,
  including descriptions, recorded/first-seen age, last progress and reported run
  time. Input receipts distinguish CCNG queuing from the exact native echo;
  neither means the model processed the message. Missing progress stays unknown.
- Start new and reopened Claude and Codex worker chats with
  [native Auto review](docs/usage.md#native-review-on-worker-startup).
  Codex keeps its existing sandbox and approval policy. Claude uses Auto
  unless you select Manual. Open Claude tabs retain acknowledged choices
  across restarts. Branches inherit explicit Claude choices.
  See [Claude permissions](docs/usage.md#claude-auto-and-manual-permissions)
  for live settings and how to check the mode Claude actually reports.
- Review independent Codex approval requests with up to two read-only analysts; the Coordinator remains the sole automated approver. See [review boundaries and timing](docs/usage.md#coordinator-approval-review).
- Show Coordinator concerns on the exact Claude approval card while retaining
  its manual decision. Claude concern feedback does not answer the tool request.
- Cancel unsent review-related summaries when their exact requests resolve or
  change, so an old concern cannot become a new instruction to wait.
- Resolve relative command paths from the exact request's working directory, even when the chat or analyst started elsewhere; directory evidence still requires user authority for the action.
- Forward new Coordinator concerns to a designated engineering chat for proactive in-scope fixes, using the existing message queue while preserving every original approval. Withheld fields explain their fixed redaction category without revealing matches. See [concern review](docs/coordinator.md#engineering-review-of-recurring-concerns).
- Inspect safe playbooks, JSON, YAML, Markdown, Python and shell source through bounded read-only review tools, with secret protection and exact approval binding for source in a current request’s same-host project directory, even when the chat started elsewhere. Other outside-project helpers still require a direct command reference.
  Explicit Python unittest selectors or direct script paths in supported read-only Podman mounts can
  identify their host test file without running the test or the container.
  Multiple named tests retain exact file mapping; recognition does not approve container options or execute tests.
- Save the open-agent list when creating, opening, branching or closing tabs;
  restore the same conversations after restart and reconnect when Codex starts later.
- Reload an unloaded Codex conversation when sending input, preserving its saved history and native permissions.
- Recover browser updates after returning from another app with a fresh workspace read before restoring Send, distinguish browser reconnection from native disconnection, and stream large histories with output backpressure. See [browser connection recovery](docs/usage.md#browser-connection-recovery).
- Refresh the website automatically after a backend update/restart, saving text drafts first and waiting for unsent images or open forms.
- Read Markdown, copy messages/code, and paste or attach images to a draft.
- Keep desktop settings at the bottom of a full-height overview, with scrollable tasks and questions; task-list edges hand vertical scrolling to the sidebar.
- Use desktop resizing, natural mobile page scrolling with Jump to top at the upper screen edge and Jump to bottom at the lower edge of the visible phone viewport, a reserved mobile Send control, and three colour themes.

Native checkpoints requiring a fresh human decision stay manual: the Coordinator
cannot answer them or turn them into reusable permissions.

See the [usage guide](docs/usage.md) for controls and their limits.

Generic VM provisioning is owned by AutoDeployer; CCNG installs into an existing
VM. Demo and development backends remain separate local deployments with
separate origins. Recreation uses IaC and necessary project information from
repositories. Existing CloudCLI retirement remains gated on a clean replacement
deployment and successful demo tests; this feature performs no retirement.
See the [ownership and recovery decisions](design_decisions_history.md).

## Requirements

The backend runs on Linux. RHEL 9 is the documented automatic-prerequisite
installation target; other Linux distributions have not been verified.

- Node.js **22.12 or newer**, with working npm.
- Git, Bash, core utilities, tar/gzip and normal system certificate trust.
- A compatible **Codex CLI**, signed in under the account running CCNG, with its
  native app-server daemon running for agent operations.
- **Beads (`bd`)** on PATH for both CCNG and agents, with an existing tracker.
  To make the same tasks available from every project directory, start CCNG and its native agents with the same absolute `BEADS_DIR`.
  This selects the existing tracker; it does not merge separate databases.
- A modern desktop or smartphone browser.
- User-level systemd if you choose background service management.

Codex remains required for the Coordinator. Its workers need your own OpenAI
authentication: ChatGPT sign-in with Codex access or OpenAI API-key authentication.
This is separate from the CCNG application password; an API key is not mandatory.
See [native Codex authentication](https://learn.chatgpt.com/docs/auth?surface=cli).

Optional Claude and Mistral workers use their own local native runtimes and
authentication. CCNG does not install or authenticate Mistral Vibe; missing
`vibe-acp` does not prevent Codex/Claude use.

The installer can offer missing RHEL packages, per-user Codex/app-local Beads tools and fresh
Beads/Dolt setup after confirmation. Existing compatible tools and trackers are
preserved. [Check prerequisites](docs/rhel9-prerequisites.md) for the details.
The [Ansible deployment](docs/ansible-deployment.md) installs CCNG on RHEL 9 as a
system service of one unprivileged account (created if missing), with Beads,
Dolt and an optional saved Codex login. Install the Codex CLI for that account
first (since 2.5.0 the play checks it but does not install it). Configure the
HTTPS proxy first. In the AutoDeploy AAP environment,
[`ansible/publish_command_center.yml`](docs/ansible-deployment.md#autodeploy-publication)
publishes a TRA guest's CCNG (htpasswd, DNS, HTTPS proxy) and then installs it.
It owns no proxy logins: it copies the hypervisor-wide AutoDeploy login entries
into the guest's htpasswd file.
Prepared AAP installations can [verify both model logins through MCP](docs/ansible-deployment.md#optional-aap-client-verification) during deployment.
The play checks its Basic authentication challenge before making changes.
It verifies tracker access on each run and records the revision after the service
answers with the expected version. Its
[unattended installer input](docs/ansible-deployment.md#unattended-installer-input)
skips optional terminal confirmations; native sign-in remains explicit. CCNG creates the
[managed workspace](docs/installation.md#managed-workspace), with separate
provider homes and shared, freely named project directories. It deploys no password: behind an HTTPS htpasswd proxy, the first visit
sets it (the app's protected-proxy mode). An optional
[Codex boot trigger](docs/ansible-deployment.md#optional-codex-startup-after-reboot)
registers native daemon startup after reboot, retaining that account's profile
and tool PATH. Registration leaves a running daemon intact.
Set `command_center_beads_boot_start: true` separately to
[start shared Dolt during setup and at boot](docs/ansible-deployment.md#optional-database-startup-after-reboot).
The default leaves existing Beads services alone.

AAP deployment content uses the project label `ccng`, superseding
`command-center-ng`. Its definitions and protected deployment inputs belong in
the private `command-center-ng-secrets` companion. Applying labels changes AAP
metadata; it does not launch the installer or restart an application.

## Protect access before first start

**Protect browser-first password setup before exposing it.** That opt-in has no
existing application password: the first successful setup creates it. Normal
startup refuses a missing password; existing passwords are preserved.

Default HTTP is unencrypted; HTTPS encrypts traffic but does not restrict access.
Use, for example, a Basic Auth reverse proxy with an `htpasswd` file, or restrict
access through localhost, an SSH tunnel, VPN or firewall. The current browser-first
mode specifically requires an HTTPS htpasswd proxy with no backend bypass. The
installer does not create external protection. Read the
[first-start guide](docs/installation.md#protect-access-before-first-start).

## Install

Choose a RHEL 9 setup path:

- **Sudo and normal RHEL repository access:** install Git first if missing, then
  let the installer offer remaining prerequisites with confirmation.
- **No sudo:** ask an administrator to prepare the base packages and Node/npm
  first. Follow the [administrator checklist](docs/rhel9-prerequisites.md#2-no-sudo-administrator-prepares-prerequisites).

For the first path, before cloning:

```sh
sudo dnf install git
```

In either path, use an ordinary Linux account and keep the source checkout
separate from the installation directory. Never run the whole installer with sudo:

```sh
git clone https://github.com/kvegh/command-center-ng.git "$HOME/command-center-ng-src"
cd "$HOME/command-center-ng-src"
./install.sh --check
./install.sh
```

The default installation directory is `~/commandcenter-ng`. To choose another
location inside your home, use `./install.sh --prefix "$HOME/apps/commandcenter-ng"`.
The installer asks before installing missing tools or initializing a tracker.
If you defer the tracker, [finish Beads setup later](docs/installation.md#finish-beads-setup-later).
Missing Codex defaults to `~/.local/bin/codex`; `--codex-prefix DIRECTORY` selects
another writable prefix. Existing compatible Codex installations are reused.
See [CLI locations and Bash PATH](docs/installation.md#cli-locations-and-bash-path).
For a browser on another computer, see the
[manual Codex callback without port forwarding](docs/installation.md#manual-codex-callback-without-port-forwarding).

Existing application passwords are preserved; no default password is created.
For local use, choose a password of **12–4,096 characters** with
`node "$HOME/commandcenter-ng/server/password.mjs"` before starting CCNG.
For a new installation behind enforced HTTPS htpasswd protection, you can instead
[enable password creation on first browser opening](docs/installation.md#first-browser-password-creation).
The application password and your Codex sign-in are separate.

## Start and sign in

The installer prepares a managed Bash PATH block after the app installs. Apply
it to your current Bash terminal with `source "$HOME/.bashrc"`; the installer
cannot change its parent shell. If it reports a profile update problem, use its
printed PATH export instead. If you are not signed in
already, run `codex login` for normal browser sign-in before starting its daemon.
Device-code login is optional when your account/workspace enables it; sign-in may be
deferred during installation, but must finish before agent work.
Start the native daemon once if it is not already running, under the same Linux
account and tool PATH as CCNG. CCNG connects to it; it does not start it for you.

```sh
source "$HOME/.bashrc"
# Only if the native daemon is not already running:
codex app-server daemon start
"$HOME/commandcenter-ng/command-center-ng"
```

The native daemon runs in the background, so its starting terminal can close.
Reuse a running daemon; do not restart it while agents are working.
After a reboot, start it again if it is not already running. The installer and
CCNG service do not configure or verify native daemon boot autostart; saved
native login/history remain separate from the running process.

Open `http://localhost:4242` on the backend machine and sign in with your chosen
application password. The startup output prints the actual listening addresses.
By default these are the selected default-route IPv4 address and localhost;
`--host 127.0.0.1` selects localhost only.

HTTP is the default. Operator-supplied certificate/key files enable HTTPS through
`INSTALLDIR/etc/config.conf`. Use the [installation guide](docs/installation.md)
for remote browser access, TLS, reverse proxies, options and troubleshooting.
The basic installer does not configure nginx, certificates or firewall rules.

## Update and background service

From the clean source checkout, update the existing installation:

```sh
cd "$HOME/command-center-ng-src"
./install.sh --update
# Use the existing location if you installed elsewhere:
# ./install.sh --update --prefix "$HOME/apps/commandcenter-ng"
```

This fetches latest `main` and rebuilds the installation. Existing configuration,
certificates, password and saved workspace are preserved. Restart CCNG afterward;
the installer does not restart the native Codex daemon.

To maintain existing 1.x production, select a verified `prod-1.x` commit and run
its ordinary installer with the existing prefix. Do not use `--update` for 1.x:
automatic update follows `main`, which is the 2.x development line. Only Claude
requires the maintenance quiet period; Codex continues in its separate daemon.

Valid application logins survive normal restarts until their original 12-hour
expiry. Upgrading from older memory-only sessions requires one final login.
To explicitly sign out every application session, run the installed launcher
with `--clear-logins`; see [login management](docs/installation.md#login-management).

For background operation, follow the [user-level systemd instructions](docs/installation.md#user-level-systemd-service).
The installed launcher supports `service install`, `enable`, `start`, `stop`,
`restart`, `status` and `logs`. Installing a unit does not start or enable it.
For an existing Claude Vertex AI setup, explicit service registration preserves
the provider, region and project selectors from the calling environment. The
Ansible deployment expects them in the account's own Claude settings.
See [service authentication settings](docs/installation.md#claude-provider-settings)
and [Ansible deployment](docs/ansible-deployment.md). Existing credentials stay
with the native Claude/Google configuration; no new login is created.

## Current scope and limits

- Session management is **local to the backend host**; no SSH or remote-agent monitoring.
- Mistral uses the official local `vibe-acp` executable. Branching is unavailable;
  restored/external sessions remain metadata-only and cannot resume in CCNG after
  backend restart. See [Mistral usage](docs/usage.md#local-mistral-vibe) for native
  capability limits. Source tests do not establish
  actual Vibe authentication, model execution or live browser acceptance.
- Local Claude sessions support native current-history and completed-reply
  branching with the installed official Agent SDK. Broader Claude completion
  and live validation remain [deferred work](TODO.md). **Hand back & close** supports local Claude
  branches as well as Codex; Claude retains native history when closing its managed process.
- Conversations stay traceable: correct earlier inputs or decisions in follow-up
  messages. Edit/Rewind is withdrawn; branching remains separate and available.
- Native Goals controls and automatic Goal creation were withdrawn; tasks remain in Beads.
- Closing a tab does not stop its native conversation. Backend shutdown stops
  CCNG-owned Claude runs; native history remains available for later resume.
- Unsent image drafts disappear on browser refresh. Text drafts save immediately in browser storage, including before a permission card or sign-in page replaces the workspace.
- Newly observed complete Codex assistant questions are retained as Beads-backed
  cards with explicit Send answer and Dismiss question controls. Historical-only
  questions are not automatically imported as unanswered. Live native request
  controls remain separate. Eligible legacy assistant questions accept independent option/free-text
  answers. Submitted answer text stays visible, and already observed questions
  remain read-only history when native updates close their controls. Native reply
  messages retain quoted questions and answers after reload. Restored, terminal
  or unbound questions remain read-only. Missing native
  request details cannot be answered or reconstructed from a waiting status.
  Eligible active Codex contexts may be reconnected once. An explicit native
  overload rejection permits at most two additional attempts, at least five
  seconds apart. Recovery depends on native callback replay and is not guaranteed
  after a cold restart.
- Automated tests/builds do not establish phone rendering or every installed-runtime
  workflow.

## Documentation

| Start here | Details |
| --- | --- |
| [Installation](docs/installation.md#first-time-walkthrough) | First setup, passwords, configuration, TLS, updates and services |
| [Usage](docs/usage.md) | Chats, branches, requests, tasks, images, reports and layout |
| [Coordinator](docs/coordinator.md) | Summaries, approval review and authority limits |
| [Workspace recovery](docs/workspace-restore.md) | What is saved, restart behaviour and recovery |
| [Ansible deployment](docs/ansible-deployment.md) | RHEL 9 playbook, inputs and AAP setup |
| [Release notes](docs/release-notes.md) | User-facing changes by version |
| [Product requirements](docs/product-requirements.md) | Agreed behaviour and boundaries |
| [Agent requirements](docs/agent-harness-requirements.md) | Requirements for future native-runtime integrations |
| [Design decisions](design_decisions_history.md) | Rationale and implementation commit references |
| [2.x cleanup analysis](REFACTOR.md) | Quality findings, cleanup boundaries and the proposed development sequence |
| [Expanded Codex 2.x code review](codereview/codex_2x_2026-12-13.md) | Full production-source analysis, evidence, feature-preserving proposals and verification limits |
| [Codex reciprocal assessment](codereview/codex_2x_2026-12-13_refined.md) | Source-checked refinements, disagreements and test-necessity conclusions |
| [Claude 2.x code review](codereview/claude_report.md) | Parallel KISS review: bugs found, criticality-7 decisions, prioritised lean-up and test necessity |
| [Claude reciprocal review](codereview/claude_review_of_codex.md) | Source-checked review of the expanded Codex report and its review of the Claude report |
| [Claude refined review](codereview/claude_report_refined.md) | Final Claude conclusions after reciprocal review: defects, user decisions, lean-up list and test necessity |
| [Reimplementation scope](codereview/reimplementation_scope.md) | Paused discussion of a clean reimplementation: feature ratings, open proposals and progress |

## Development and contribution

To verify managed directory creation on an explicitly selected new 2.x test
instance through its actual authenticated API:

```sh
node tests/verify-deployed-managed-projects.mjs https://ccng.example.invalid /private/path/test-auth.json
```

Use a small owner-private mode-600 JSON file with an existing application session
`cookie` and optional proxy `authorization`, outside Git. Keep normal HTTPS trust.
The test needs a connected, signed-in Codex daemon and two free worker tabs. It
checks rejected outside/provider/traversal paths, creates two greeting-only native
chats in one unique nested project and verifies exact idle replies, shared cwd and
absence of tool activity or native questions. Only its own idle tabs are closed;
project directories and native histories remain for inspection. It prints JSON
PASS/FAIL and exits nonzero on failure, never retries a POST, and records known
chat IDs/uncertain operations for manual inspection before another run. This
consumes native model requests; do not run it against production. The command
ships with source but actual new-VM acceptance must be performed separately.

To verify the deployed topic-branch workflow through its actual authenticated API,
use an existing disposable source chat and completed reply:

```sh
node tests/verify-deployed-branch-topic.mjs https://ccng.example.invalid SOURCE_ID COMPLETED_TURN_ID /private/path/test-auth.json
```

The owner-private mode-600 JSON file contains `cookie` (an existing application
session Cookie header) and, when needed, `authorization` (the proxy's existing
Authorization header). Keep it outside Git and never paste it into chat. This
check does not acquire credentials or bypass either login layer. HTTPS must pass
normal certificate verification (use the operator's trusted CA configuration).
This explicit check needs a free worker slot and a signed-in Codex or Claude
runtime. It creates one greeting-only branch, checks title, parent, directory,
exact greeting and absence of native tool activity, then closes only its test tab
while preserving native history. For Claude, append `--expect-auto` and use
a reopened disposable chat without a saved choice. The test requires Auto
on the source and branch and checks the mode Claude reports on the branch.
Codex greeting success alone cannot confirm native reviewer routing. The test exits nonzero on failure and never retries a
POST; inspect a retained/uncertain child before rerunning. It does not establish
popup rendering or long-term automatic-check suppression; controlled regression
checks cover scheduling, and actual browser acceptance remains separate.

Maintain and publish features and bug fixes on both `main` (2.x) and
`prod-1.x` (1.x). Adapt changes to each branch's design and preserve its layout,
provider homes and explicit feature limits; the fresh-install provider-home and
project-directory initializer remains 2.x-only. This supersedes the 1.x source
freeze and individual source-backport exceptions, without requiring unrelated
branch changes or installation migration.

Production automation for existing 1.x installations selects `prod-1.x` or a
fixed 1.x revision. New dev/test deployments select `main`, or a fixed 2.x
release/commit for reproducibility. Source publication does not grant deployment,
application/native restart or migration authority; each uses its separately
authorized scope. `v2.0.0` identifies one release commit, independently of branch
names. The obsolete `2.0.0-beta` branch is retired.


### Verify shared Dolt startup

For a 2.x Ansible deployment with Beads boot enabled, run this check in the
application account's normal login environment after setup. Run it again
after a separately authorized reboot, before starting any services by hand.
It requires the user manager and the installed Beads CLI. It reads at most
one task and suppresses task data. No authentication input is needed.

```sh
(
  set -eu
  export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin"
  export BEADS_DIR="$HOME/ccng-wd/.beads" BEADS_DOLT_AUTO_START=0
  cd "$HOME/ccng-wd"
  test "$(loginctl show-user "$(id -un)" -p Linger --value)" = yes
  systemctl --user is-enabled --quiet beads-dolt.service
  systemctl --user is-active --quiet beads-dolt.service
  bd --readonly where --json | node -e '
    const data = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
    if (data.path !== process.env.BEADS_DIR) process.exit(1)'
  bd --readonly list --json --brief --flat --limit 1 >/dev/null
  echo "PASS shared Beads service and tracker read"
)
```

A nonzero exit indicates failure. An empty tracker can pass. For boot evidence,
also check `journalctl --user -b -u beads-dolt.service` for the successful
start at boot. A successful read alone cannot identify what started Dolt.

### Deployed subagent review

In an authorized disposable Codex chat, use two distinct direct subagents
named `review_pending` and `review_done`. After both finish, have the parent
review the second result first. Keep its normal update with a standalone
line such as “Reviewed `review_done` — Verified the test output.” visible
in the loaded history. Before the parent reviews the first result, run
[the read-only check](tests/verify-deployed-subagent-review.js) in the signed-in
browser console with that worker selected. The roster can stay collapsed.
The check compares the current API response and both labels. It prints JSON
with PASS or throws on failure. It sends no agent input. Complete the remaining
review afterwards.

[Worker instructions](server/worker-instructions.md) also explain how Codex
can request a single approved retry for a sandbox-blocked Beads read. These
instructions load independently of the tracker. See [task access](docs/usage.md#tasks-answers-and-notifications)
for limits and activation.

### Deployed quiet status checks

Use an authorized existing Codex test chat containing a completed, marked status-
only check and ordinary visible conversation. Keep the established protected
browser login. Put that existing native check turn ID into the placeholder in the
final call of [verify-deployed-background-activity.js](tests/verify-deployed-background-activity.js),
then run the file in the deployed browser console. Do not start a model turn or
manufacture an approval/question for this check; keep actual test IDs out of Git.

Expected: JSON `PASS`. The exact completed status-check activities remain in raw
API history but have no chat entries or background bucket. Ordinary conversation
and existing question/input controls remain intact. The verifier uses bounded
same-origin status reads only; it sends no message, approval answer or dismissal.
A missing/changed check, wrong selected worker or unverified completion fails
explicitly. This checks the selected deployed API/DOM state, not future scheduling,
command effects or native answer processing. Actual browser results remain
separate from the isolated verifier fixtures and builds.

### Deployed question navigation

In **Saved questions**, entries marked **Needs your answer** come first.
**Go to question** focuses the original question and outlines it in the chat.
See the [usage guide](docs/usage.md) for answer and receipt states.

To test a deployment, sign in through the desktop browser. Use a disposable
test chat with enough history to scroll, a visible status bar and two loaded
saved questions with distinct short titles. Leave one pending and submit a
harmless test answer to the other. Run the contents of
[`tests/verify-deployed-question-jump.js`](tests/verify-deployed-question-jump.js)
in the foreground tab's developer console while both questions are still open.
The script clicks each link twice and checks focus, outline and prompt visibility
below the status bar. It prints JSON with `PASS` or throws on failure. It changes
only focus and scroll position. It sends no input and dismisses no question.

### Deployed saved-question cards

Use an authorized disposable Codex test chat with Beads available. Ask it for a
harmless structured question whose title begins `CCNG question persistence verification`;
do not use an operational approval. Record its worker and Beads card IDs.
Keep existing HTTPS application/proxy authentication in an owner-private mode-600
JSON file with `cookie` and optional `authorization` fields, outside Git.

```sh
node tests/verify-deployed-question-cards.mjs https://ccng.example.invalid /private/path/test-auth.json WORKER_ID CARD_ID inspect
```

Expected: JSON `PASS` and exit zero, with the exact question retained in two fresh
snapshots. When the original assistant reply is loaded, `inspect` also checks
its exact inline question and saved-card binding in each snapshot. Paged-out
replies are reported as unverified for inline retention; API checks do not prove
browser visibility. Repeat `inspect` after a browser refresh and after a separately
authorized backend restart; the verifier never restarts services. Use `answer`
with one pending test card to send its fixed harmless answer, or `dismiss` with
a separate test card to verify explicit closure. Each write occurs once; unknown
POST outcomes fail visibly without retry or cleanup of unrelated resources.
The worker still processes accepted answers before closing its question task.
This verifies the deployed API/Beads path; actual browser layout and phone input
acceptance require the corresponding browser checks. No deployed result is
claimed by the fixture tests or build.

### Deployed mobile jump controls

Use an authorized 1.x or 2.x test deployment, an existing login and an open long test
chat in a foreground mobile browser (or its mobile layout). Close the keyboard.
Run the contents of [verify-deployed-mobile-jump.js](tests/verify-deployed-mobile-jump.js)
as one command in the browser console. It uses existing browser APIs and needs
no installed browser automation framework or additional protected input.

The check scrolls within the selected page, verifies both controls are visible
and uncovered, introduces a temporary wide DOM element and pans horizontally,
then clicks Top and Bottom and checks the composer. It removes its own element
and restores the initial page position even after failure. It sends no agent
input and changes no native session, task or external resource. It prints JSON `PASS` or `FAIL`
and throws on failure. Repeat after changing chats or viewport zoom to test
those states. Node/unit tests do not establish this deployed browser result.

For completed question/answer history and the original native response, see
[Questions and approvals](docs/usage.md#questions-and-approvals).

The frontend uses React, TypeScript, Vite and plain CSS; the backend is Node.js.
From a development checkout, run `npm ci --ignore-scripts`, `npm run password`
and `npm run dev`. Use `npm test` and `npm run build` for application checks.

To verify real request delivery after an update, use the read-only evidence check
with an existing local Coordinator rollout and a fresh cutoff:

```sh
node server/check-request-recovery.mjs --rollout /path/to/coordinator-rollout.jsonl --since 2026-01-01T12:00:00Z --worker WORKER_ID
```

This needs Node and read access to that native rollout. It accepts only a direct
Coordinator `text(await tools.ccng_list_workers({}));` call and its single returned
list, with both timestamps after the cutoff, in the bounded tail. Other projected
or combined log outputs are deliberately not proof for this check. It fails when no genuine request
is present, prints only request identities/counts, and never reconnects or answers
a request. A successful native resume alone does not establish recovery. Current
combined or metadata-wrapped client logs may be rejected conservatively; do not
interpret that as proof that a request failed to arrive. The recorded 1.4.1 live
recovery evidence uses direct inspection of exact original callbacks and actual
job state, separate from this checker and installed synthetic regression tests.
`package.json` is the authoritative version source. Read [AGENTS.md](AGENTS.md)
before changing code. Beads tracks active work, questions and event holds;
[TODO.md](TODO.md) preserves explicitly deferred project work independently of
the original tracker. A deferred entry does not authorize resuming it.

Publishing source does not update a running installation. Deployment acceptance
for 2.x uses the existing AAP workflow on explicitly selected fresh test VMs;
preserve the existing production instance and all native profiles. Generic VM
provisioning belongs to AutoDeployer; CCNG deployment receives an existing VM.
See the [contributor workflow](AGENTS.md#workflow) and
[current handover](current_status_for_handover.md) for development status.

This repository is public. Keep secrets, private configuration and transcripts
outside it; protected deployment data belongs in the private Vault companion.
No license has been selected; public visibility alone does not grant a license.

### Approval policy and source-reader verification

Deployment-specific approval instructions and source-reading exceptions belong
in a private YAML policy, outside this public repository. The installer ships
only `etc/approval-policy-template.yml` with conservative defaults, preserving
any separate active `etc/approval-policy.yml` on updates. See
[policy configuration](docs/approval-policy.md) for the schema, private-file
requirements and verification command. Actual secret/environment payloads remain
encrypted; an operator policy contains instructions, not credential values.

Restricted defaults reject sensitive paths and detected credential/Vault content.
An operator can explicitly select `source_reading: all` for native-readable local
text, including credential/Vault-named files and helpers outside project paths.
Both modes retain bounded UTF-8 text, no symlinks or execution, and exact current
approval/command/directory/source-hash checks. Reading never authorizes an action
or clears a pending manual request. Hook and concern sanitizers stay strict.
Source pages contain at most 160 lines and 16,000 characters. A line exactly
16,000 characters long is readable on its own page; longer single lines still
require private review or an inspectable input prepared by the owning worker.
The legacy project-file reader also supports one file referenced by pending
requests in different working directories. Each request retains its own directory
and current binding. An ambiguous relative path still requires an absolute path;
changed commands, directories, tokens or file contents require another read.
Shell review distinguishes literal text in quoted arguments/heredocs from actual
shell expansion. Backticks alone do not establish execution; valid quoting alone
does not establish authorization or safe effects.

Run the affected automated checks from a normal development checkout:

```bash
node --test tests/approval-policy.test.mjs tests/runtime-config.test.mjs tests/approval-source.test.mjs tests/coordinator.test.mjs tests/approval-reviewers.test.mjs tests/installer.test.mjs tests/coordinator-hook-reader.test.mjs tests/installer-config.test.mjs tests/per-user-codex.test.mjs
```

The tests use synthetic temporary files, mocked provider transport and isolated
requests. They exit nonzero on failure and cover policy loading, source reads,
strict defaults, request/hash checks, manual decisions and installer preservation.
They do not run helpers, decrypt private payloads or answer genuine approvals.

Browser-stream regressions also include earlier unblocked snapshots and verify
exact write increments while blocked and after drain, avoiding startup-timing
assumptions without loosening backpressure checks.
To exercise the actual installed server modules, use the same source release
as the installation. Development tests are not shipped inside the installation;
stage the existing tests temporarily and link their server imports to it:

```sh
(
  set -eu
  CCNG_READER_INSTALL="/absolute/path/to/installation"
  test -f "$CCNG_READER_INSTALL/server/coordinator.mjs"
  CCNG_READER_TEST_DIR=$(mktemp -d)
  trap 'rm -rf -- "$CCNG_READER_TEST_DIR"' EXIT
  mkdir "$CCNG_READER_TEST_DIR/tests"
  cp tests/approval-source.test.mjs tests/coordinator.test.mjs "$CCNG_READER_TEST_DIR/tests/"
  ln -s "$CCNG_READER_INSTALL/server" "$CCNG_READER_TEST_DIR/server"
  node --test "$CCNG_READER_TEST_DIR/tests/approval-source.test.mjs" "$CCNG_READER_TEST_DIR/tests/coordinator.test.mjs"
)
```

The temporary files are removed on exit; the installation remains unchanged.
Passing these tests does not establish a native client's current tool exposure
or resolve a pending human decision. See the [source-reader limits](docs/usage.md#coordinator-approval-review).

### Verify Claude mode retention and Coordinator indication

With the existing development dependencies, run:

```sh
node --test tests/claude.test.mjs tests/workspace-store.test.mjs tests/claude-permission-http.test.mjs tests/claude-permission-config.test.mjs tests/claude-coordinator-concerns.test.mjs tests/coordinator-tab-status.test.mjs
```

These checks exercise native-control contracts, authenticated HTTP handlers,
real private metadata writes and restart restoration, failed saves, unchanged
pending callbacks, and exact current concern capability. Native/model behavior
uses controlled SDK fixtures; no real chat or approval is created or answered.
After deployment, run against copied installed modules using the existing
temporary harness and development TypeScript/PostCSS parsers. Verify running
version, served assets and authentication separately. Real future resume mode
events and browser indicator observation remain separate acceptance evidence.

### Verify notification presentation and history rendering

With the existing development dependencies, run:

```sh
node --test tests/claude-notifications.test.mjs tests/claude.test.mjs tests/activity-groups.test.mjs tests/claude-message-visibility.test.mjs tests/worker-ui.test.mjs tests/message-time-ui.test.mjs tests/message-history-ui.test.mjs tests/native-message-question-ui.test.mjs tests/chat-draft.test.mjs tests/approval-focus.test.mjs tests/branch-handoff-ui.test.mjs tests/mobile-layout.test.mjs
```

The checks cover trusted native provenance, one SDK history-read pipeline,
normal history filtering, genuine user lookalikes, retained escaped details and
existing Markdown/time behavior. History checks cover draft-independent inputs,
current question/navigation routing and preserved focus/scroll behavior.
They do not create a model turn, rewrite a
transcript or measure browser typing latency. After deployment, run against
installed modules in the same temporary harness described below. For a real
history read, target an existing local session with known notification metadata
and report counts/IDs only; never print its conversation contents. A user's
post-update typing check or browser profiling is still needed to assess latency.

### Verify desktop reading position

With the existing development dependencies, run:

```sh
node --test tests/desktop-chat-scroll.test.mjs tests/mobile-layout.test.mjs tests/message-history-ui.test.mjs
```

These regression checks execute the production scroll handlers and layout effect
with controlled history positions. They cover short upward gestures during live
updates, explicit return to the bottom, saved worker positions and the unchanged
mobile document layout. They exit nonzero on failure and create no native agent
turns or project data. They do not measure browser layout or establish actual
Chrome input behavior.

After deployment, verify in the browser while a chat is producing replies and
actions: scroll up a short distance, keep reading through several updates, then
scroll to the bottom and confirm following resumes. Switch chats and back to
check the saved position. Use an existing authorized conversation; do not launch
unrelated work or answer a native approval for this check.

### Verify deployed earlier-history loading

Use an existing open Codex or Claude chat with **Load earlier messages** still
available and an existing authenticated application session:

```sh
node tests/verify-deployed-history.mjs https://ccng.example.invalid CHAT_ID /private/path/test-auth.json
```

The owner-private mode-600 JSON file contains `cookie` and, when needed,
`authorization` headers from the existing protected login. Keep it outside Git;
never paste credentials into chat or put them in the URL. Retain normal TLS
validation and supply the deployment CA through the usual Node trust settings.
The check performs one bounded earlier-history action on that view and verifies
that older dialogue is found, the cursor advances and loaded message order is retained. It sends no agent input, creates
no native conversation and answers no request. Output is counts and pass/fail,
with a nonzero exit on failure. Repeating it continues from the next available page;
choose another eligible chat once its beginning is reached. Actual phone
scrolling, visible text and taps remain a separate browser acceptance check.

### Verify local Mistral integration

With the existing Node development environment, run:

```sh
node --test tests/acp.test.mjs tests/mistral.test.mjs tests/mistral-workspace.test.mjs tests/mistral-coordinator.test.mjs tests/mistral-http.test.mjs tests/mistral-infrastructure.test.mjs tests/mistral-ui.test.mjs
```

Controlled fixtures verify stdio framing, local session lifecycle, exact native
requests, models, images, handover, HTTP authentication and UI controls. Mistral
history, requests and reports cannot fall through to Codex RPCs or approvals;
reports wait for idle and retain exact native turn bindings. Existing Claude
concern evidence is preserved. Tests exit nonzero on failure and clean up
temporary fixtures; child-process and temporary-directory access are required.
The handover fixture waits for its explicit preparation callback with a bounded
failure, rather than assuming a fixed number of event-loop cycles is enough.
No Vibe installation, authentication or model call is exercised. Actual native
and deployed browser acceptance remain separate, unperformed checks.

### Verify chat handover controls

With the existing development dependencies, run:

```sh
node --test tests/beads-tracker.test.mjs tests/chat-handover.test.mjs tests/chat-handover-http.test.mjs tests/handover-controls.test.mjs tests/handover-chat-name.test.mjs tests/handover-artifact.test.mjs tests/workspace-store.test.mjs tests/claude-message-visibility.test.mjs
```

The functional HTTP tests use a disposable authenticated loopback CCNG instance,
temporary project/skill files and synthetic native transports. They verify
source requests, source-provider defaults, version conflicts, verified file-before-
startup ordering, automatic initial import, retained assignments, input protections
and uncertain-delivery handling. They also verify same-record task labels before
receiver instructions/import, retained task state/content and source associations,
shared-tracker handovers into new nested directories, access and path checks,
separate-tracker safeguards and
partial-link failures without duplicate import.
User-message checks verify escaped HTML text remains visible without execution.
They exit nonzero on failure and clean up test
data; loopback-listener access is required. They do not ask a real model to
write/read a handover or change a real chat. UI checks use the existing React
and TypeScript tooling, without a new browser framework.

After deployment, copy these tests into a temporary `tests/` directory with
sibling `server/` and `src/` copied from the installation, its `package.json`,
and runtime dependencies linked from the installation. Add the already installed
development TypeScript tool for UI checks; do not install packages for this test.
Run the same command there to check installed application components. This establishes the
isolated API workflow, not actual model completion or browser interaction.

### Verify Claude branching

With the existing Node and SDK dependencies, run:

```sh
node --test tests/claude-branching.test.mjs tests/claude-branching-http.test.mjs
```

The HTTP check starts an isolated CCNG instance on an ephemeral loopback port,
logs in through its normal API and forks disposable native Claude histories.
It checks full/cutoff copies, parent navigation, unchanged source history,
authentication, origin checks and callback isolation. It exits nonzero on
failure and removes its temporary authentication, workspace and transcripts.
No protected inputs, provider access or real user sessions are needed. The host
must permit loopback listeners; a sandbox denial is a failed check, not a skip.

After deployment, stage these same two test files in a temporary `tests/`
directory and link its sibling `server` to the actual installation's `server/`.
Run the command there to exercise the installed application and SDK. This
verifies the API workflow in an isolated instance, not a user's browser or a
model's later continuation of the branch.

### Verify Claude branch handback

Run with the existing Node and SDK dependencies:

```sh
node --test tests/claude-handoff-native.test.mjs tests/claude-branch-handoff.test.mjs tests/branch-handoff.test.mjs tests/branch-handoff-ui.test.mjs tests/claude-branching-http.test.mjs
```

These checks exercise the actual workspace and Claude adapter with controlled SDK
streams and persisted native-history fixtures. They cover checkpoint and summary
completion, exact native parent receipt before EOF closure, preserved task links
and states, manual questions/approvals, background work, external ownership and
explicit retries after known failures. Unconfirmed delivery retains the branch
without resending. No real model, user chat or protected input is used.

For installed-component verification, stage these files in a temporary `tests/`
directory with sibling `server/` and `src/` copied from the installation, its
`package.json`, and dependencies linked from the installation. Reuse the existing
development TypeScript package for UI checks. The command exits nonzero on a
failure. Do not install tools or point fixtures at actual session storage.

This does not establish live model or browser acceptance. After an authorized
deployment, verify the same workflow with disposable Claude parent/branch chats:
wait for checkpoint and summary, confirm the exact summary in native parent
history, confirm the child tab and owned process close, and reopen the child's
preserved history. Keep actual pending requests manual. Deployment and this
native/browser acceptance must be recorded separately from component checks.
Claude explicitly enables native input replay and the official session-state
event option. Completion handles either native result/idle order; a replay alone
never proves persisted receipt. The lifecycle option follows the
[official SDK message contract](https://code.claude.com/docs/en/agent-sdk/typescript#sdksessionstatechangedmessage).

For a real native check against an already deployed installation, run:

```sh
node scripts/verify-claude-handback.mjs --install-dir /path/to/installation --expected-version 1.47.5
```

Use the existing application owner, approved Claude CLI/SDK and its existing
native authentication/environment. No additional tool installation or credentials
in command arguments are needed. This makes billable model calls only in two
new disposable chats, with at most one turn and US$1 per SDK query, no built-in
or MCP tools and no hooks. It verifies native fork, checkpoint, summary, exact
persisted parent receipt, child process closure and history reopening. Task-link
checks use a controlled empty adapter; actual Beads and browser clicks are not
covered. Original user sessions and configuration are untouched.

The command emits JSON metadata and a final `status: passed` on success. A failed
check exits nonzero after safe cleanup. If a native request or uncertain work
prevents safe cleanup, it emits `status: blocked` with the exact disposable IDs
and retains the process for inspection. Do not blindly retry or cancel it.
Native history is retained; only the test's own empty temporary directory is
removed. A successful run leaves no owned model processes.

### Verify Coordinator tab indicators

Run `node --test tests/coordinator-tab-status.test.mjs` from the source checkout
with its existing development dependencies. It exits nonzero if current review
detection, concern baselines, rendered labels, theme colors or finite fade rules
regress. It uses synthetic requests and needs no protected inputs or live model.

To check the installed component, use a source checkout at the same release and
an absolute installation path. This reuses the versioned tests without changing
the service or any real approval:

```sh
(
  set -eu
  CCNG_TAB_INSTALL="/absolute/path/to/installation"
  test -f "$CCNG_TAB_INSTALL/src/coordinator-tab-status.tsx"
  CCNG_TAB_TEST_DIR=$(mktemp -d)
  trap 'rm -rf -- "$CCNG_TAB_TEST_DIR"' EXIT
  mkdir "$CCNG_TAB_TEST_DIR/tests"
  cp tests/coordinator-tab-status.test.mjs "$CCNG_TAB_TEST_DIR/tests/"
  ln -s "$CCNG_TAB_INSTALL/server" "$CCNG_TAB_TEST_DIR/server"
  ln -s "$CCNG_TAB_INSTALL/src" "$CCNG_TAB_TEST_DIR/src"
  ln -s "$PWD/node_modules" "$CCNG_TAB_TEST_DIR/node_modules"
  node --test "$CCNG_TAB_TEST_DIR/tests/coordinator-tab-status.test.mjs"
)
```

These are installed-component checks, not browser interaction tests. Actual
layout, keyboard interaction and fade appearance still require a browser against
the deployed UI; [expected behavior](docs/usage.md#coordinator-approval-review)
describes the states. Do not create or answer a genuine approval just to test
an indicator.

### Verify Claude follow-up placement

On an authorized test deployment, use an already signed-in Claude test chat.
Select a received follow-up with a tool call immediately after it in the same
turn. Expand the corresponding action group. Run
[`tests/verify-deployed-follow-up.js`](tests/verify-deployed-follow-up.js) in
the browser console. It compares the authenticated state with the visible order
and checks the follow-up label and unique rows. It prints JSON PASS or throws
on failure. It sends no input and makes no changes. The test needs live turn
identities. Saved history alone can lack them.

### Verify chat responsiveness

Run `node --test tests/activity-groups.test.mjs tests/pending-input.test.mjs tests/message-follow-up-ui.test.mjs tests/claude.test.mjs tests/claude-permission-http.test.mjs tests/desktop-chat-scroll.test.mjs` with existing development dependencies.
The checks cover immediate Claude sending feedback before HTTP acknowledgement,
exact native message identity, retained drafts, startup instructions and lazy
output disclosure. They use isolated data and provider fixtures.

After an authorized deployment, run
[`tests/verify-deployed-lazy-activity.js`](tests/verify-deployed-lazy-activity.js)
in the browser console of an idle test chat with an existing closed tool group.
It uses the current protected login, opens and closes one tool disclosure,
compares displayed output with authenticated native history, and reports JSON
PASS or throws on failure. It sends no agent input or permission answer.
Preserve the test chat and normal TLS protections. A separate disposable Claude
send checks immediate Sending feedback, replacement by one native message and
first reply delay. Record browser/model timings separately; source render
benchmarks do not establish end-to-end response latency.
