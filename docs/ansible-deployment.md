# Deploy Command Center 2.x on RHEL 9

`ansible/deploy_command_center.yml` deploys a new CCNG development/test instance
on an existing Red Hat Enterprise Linux 9 VM. It also redeploys an installation
created with the same managed layout. The maintained `install.sh` builds the app;
the play supplies unattended prerequisites, native tools and service configuration.

`main` is the 2.x development branch. `prod-1.x` maintains the separate production
line. This play defaults to `main`, rejects the production branch and 1.x version
refs, and checks that the actual checkout has a 2.x package version before
initializing a workspace or using a native profile. It does not migrate or deploy
production installations.

## Deployment ownership and prerequisites

AutoDeployer owns reusable VM provisioning and common VM preparation. This play
receives an existing VM; it does not provision one. AAP controller projects, job
templates, inventory, credentials and target selection remain in the private
configuration-as-code companion. Updating this public playbook does not configure
AAP or authorize a job launch.

The target needs RHEL 9 on x86_64 or aarch64, package/repository network access,
a Machine credential with the required privilege escalation, and an HTTPS reverse
proxy prepared as described below. The execution environment needs Ansible and
the pinned certified `redhat.rhel_system_roles` collection from
`collections/requirements.yml`. The existing firewall role is retained; ordinary
`ansible.builtin` file, package, command and template orchestration supplies the
remaining deployment behavior. No additional collection or deployment framework
is introduced.

The play installs `acl`, `git`, `tar`, `gzip` and the Node.js 22 module profile,
then installs missing Beads and Dolt tools under the service account.
The Codex CLI is a prerequisite (since 2.5.0): install it for the account first,
in `~/.local/bin` or `/usr/local/bin` (for example with `install.sh` or the
agent setup of the VM). The play fails with a clear message before any change
when `codex` is missing. The pins apply to new tools. Existing binaries are preserved. Check compatibility
before reuse. The installer requires Node.js 22.12 or later, npm, Bash, core
utilities and CA certificates. Ensure the guest can reach its RHEL repositories,
the source repository, the npm registry and the Dolt release archive.
Claude must already be installed in `/usr/local/bin` if it is required. The play
does not install or enable Mistral or Gemini. Account lingering is enabled so the
native user runtime can remain available after logout.

Use a fresh dedicated application account for a new instance. The play rejects
root and existing accounts with UID zero. Provider homes
separate configuration and state, not Linux permissions. A shared account can
still access its other files and may already have native tools, credentials,
Beads routing or a shared Dolt server. This play is not an account-isolation or
migration mechanism; resolve such existing state before selecting that target.

## Inputs and protected configuration

See [the example inputs](../ansible/examples/deployment-vars.example.yml).

| Variable | Default | Meaning |
| --- | --- | --- |
| `command_center_user` | Required | Unprivileged application account; created if missing. |
| `command_center_revision` | `main` | 2.x branch, tag or commit. Pin a commit for reproducible acceptance. |
| `command_center_repository` | Public CCNG HTTPS repository | AAP/target source checkout. |
| `command_center_public_origin` | Required | Protected HTTPS browser origin. |
| `command_center_bind_address` | Target default IPv4 address | Internal HTTP listener address. |
| `command_center_proxy_address` | Required unless bound to `127.0.0.1` | Proxy source address allowed through the firewall. |
| `command_center_port` | `4242` | Internal listener port. |
| `command_center_beads_boot_start` | `false` | YAML boolean to start shared Dolt during setup and enable startup at boot. |
| `command_center_codex_boot_start` | `false` | YAML boolean selecting optional owner-level boot registration. |
| `command_center_codex_auth_json` | Unset | Optional, for standalone use: protected native Codex authentication JSON, restored only when none exists. |
| `command_center_shared_instructions_file` | Unset | Existing shared rules file; a literal absolute path or a path relative to the installed `etc/config.conf`. |

Keep real account names, addresses, origins and target settings in the private
companion repository. Supply authentication values encrypted with Ansible Vault
or through the established protected AAP credential mechanism. Keep Vault
credentials outside Git; this play selects no new credential source. Tasks use
protected logging by default.

The source checkout is `<home>/.local/src/command-center-ng`; the installed app
is `<home>/commandcenter-ng`. Its literal settings file is
`<home>/commandcenter-ng/etc/config.conf`, not YAML or a shell environment file.
There is no `command_center_project_dir` override in this managed deployment.

When `command_center_shared_instructions_file` is supplied, the play writes the
existing `shared_instructions_file` runtime setting. It must be a nonempty string
without control characters or a leading `~`; shell variables are not expanded.
Omission keeps the existing shared-source discovery behavior. The play does not
copy or provision the source file, change project directories, or grant access.
See [shared environment instructions](usage.md#shared-environment-instructions)
for source validation and native process lifetime behavior.

## Managed workspace initialization

CCNG owns creation and validation of this layout under the actual application
account's home:

```text
<home>/ccng-wd/
  codex/
  claude/
  mistral/
  gemini/
  projects/
  .beads/       # Created later by native Beads, not by CCNG's initializer.
```

After checking the selected checkout's 2.x version, the play invokes the app's
dependency-free initializer:

```sh
node <source>/server/workspace-layout.mjs --initialize <home>/ccng-wd
```

The app returns JSON paths and a `changed` boolean. It creates missing managed
directories privately, validates real owned directories, rejects unsafe paths
and preserves existing directory permissions and contents. Ansible checks the
returned layout and uses `changed` for repeat behavior. The play never creates
the provider/project layout itself. Initialization precedes native tool use,
Codex authentication restore and daemon startup; the installed
`command-center-ng --initialize-workspace` offers the same app-owned operation
using `workspace_root` from its configuration.

New project directories have user-selected names under `projects/`; several
agents and providers can share a project. A provider home is account-level
state, not one profile per chat. Shared edits and Git mutations still need
coordination. Existing projects and provider profiles are not moved.

| Setting | Selected value |
| --- | --- |
| Linux `HOME` | Actual account home, unchanged |
| `workspace_root` | `<home>/ccng-wd` |
| Default working directory | `<home>/ccng-wd/projects` |
| `CODEX_HOME` | `<home>/ccng-wd/codex` |
| `CLAUDE_CONFIG_DIR` | `<home>/ccng-wd/claude` |
| `VIBE_HOME` | `<home>/ccng-wd/mistral` |
| `GEMINI_CLI_HOME` | `<home>/ccng-wd/gemini` |
| `BEADS_DIR` and `beads_dir` | `<home>/ccng-wd/.beads` |

Gemini appends `.gemini` inside its selected home base. These variables do not
isolate external API keys, OS keychains or other accessible credentials, and
creating their directories does not enable another provider adapter.

The service and deployment/native commands share the selected homes and Beads
routing. systemd supplies the application account's `HOME`; CCNG's system unit
does not override it. It also supplies the existing tool `PATH` and account
`XDG_RUNTIME_DIR`. Codex authentication is restored only to the selected
`codex/auth.json`, mode `0600`, with `force: false`: refreshed native login state
is never replaced by an older saved copy. Authentication is not copied from an
existing default profile automatically.

## Tracker readiness

Native `bd init --shared-server --non-interactive --skip-agents --skip-hooks`
creates the workspace tracker once. Only this fresh-init subprocess unsets the
managed `BEADS_DIR` so native discovery uses its workspace working directory;
the daemon, installer and application retain explicit shared routing. Native
Beads owns its shared Dolt server. Fresh initialization starts it. An
existing tracker skips initialization. For automatic startup after reboot,
select [the optional Beads unit](#optional-database-startup-after-reboot).

The shell is needed to unset the inherited variable and set a private file
creation mask for that one process. The play uses the native Beads CLI because
file checks cannot resolve Beads routing or prove database access. On each run
it checks `bd --readonly where --json` against the selected workspace tracker,
then requests at most one task with `bd --readonly list`. Both checks disable
automatic server startup. An empty tracker is valid. If a check fails, inspect
the selected tracker and native server before a retry. Preserve partial data.

## Unattended installer input

The build/install command supplies a nonempty newline through native
`ansible.builtin.command` stdin, with automatic newline addition disabled. This
forces a pipe even when SSH provides a PTY; an empty stdin value can still leave
terminal input inherited. The installer's existing terminal guard then skips
optional confirmations, including native sign-in, without answering them. Missing
required prerequisites still fail. The ordinary interactive installer is unchanged.

The maintained shell installer owns application build/layout and preservation;
Ansible invokes it instead of duplicating that behavior in deployment tasks.
The focused regression runs the actual native command module under a synthetic
PTY and sources only the installer's confirmation function. It verifies completion
without a prompt or login branch, and preserves explicit yes/no confirmation on
an interactive terminal. It performs no installation, service or provider action.

## Existing-target prerequisites

Read-only checks precede package, account and service changes. An existing
installation is accepted only when its installed package is 2.x, its configuration
selects this account's exact managed workspace, and any existing CCNG system unit
is the generated regular file for this account and installation. Linked or
foreign units/files are refused. An explicit alternative or duplicate
`beads_dir`, conflicting native-home/Beads service environment, or environment-file
override is refused before mutation. The play does not overwrite that selection
or adopt the installation. The interactive installer can preserve separately
selected native routing; this fixed-layout play does not provide a routing
selector.

For an accepted repeat, CCNG preserves managed directory contents and permissions,
Codex authentication remains untouched, and a running daemon for the selected
profile is reused. The app rebuilds when the source revision changes or its
recorded revision is absent. After a rebuild or configuration change, the play
restarts this development/test CCNG service. It records the revision or updates
the timestamp of `.source-revision` only after a direct HTTP 200 response from
`/healthz` with the selected package version. If a previous run stopped before
this step, a newer service unit or listener file triggers the missed restart.
Preserve file timestamps when diagnosing a failed run. An unchanged healthy run
leaves the marker and running service alone. Native agents are separate.

A successful health response is deployment evidence only. Existing accounts,
custom routing, unavailable authentication or a failed/partial prior setup need
inspection rather than an automatic migration or blind retry.

## Access and first login

The backend uses internal HTTP. Configure the HTTPS reverse proxy to enforce
Basic authentication on every route before deployment. From the execution
environment, the play uses `ansible.builtin.uri` to check the actual HTTP challenge
with TLS validation, no netrc credentials and no redirects. The origin root
must respond with HTTP 401 and a Basic challenge before managed changes begin.
This checks one route. Verify all routes and direct access restrictions separately.
The firewall role adds an allow rule for the selected proxy address unless the
listener is on loopback or firewalld does not run on the target. A target
without a running firewalld stays without a host firewall: the role would
otherwise install and start it. Then only a network firewall or the network
layout must keep other hosts away from the port. Existing firewall grants and
the proxy remain external.

No application password is deployed. `first_password_setup: htpasswd-proxy`
allows the first protected browser visit to set it. A failed Codex login check
shows a fixed warning without exposing command output. Verify the login before
using the Coordinator. Retain normal TLS verification and all native controls.

## Optional AAP client verification

For a prepared deployment, set `command_center_verify_aap_clients: true`
in the host inventory. The default is off. Run the normal deployment play
with an authorized account. Each run uses one short model turn per client,
which can incur provider charges. The latest job record is visible to
both providers. Use only a trusted project and an approved controller.

The application account needs working Claude and Codex logins, both CLIs,
and a trusted `aap-mcp` connection with permission to list jobs. Prepare
Claude's Google login in its normal account when using Vertex. Keep all
login data outside the inventory. The optional Codex login input belongs
in a protected credential.

After startup, the play runs `ansible/files/check_aap_clients.py` once per
client under the service account. The Ansible controller modules can
retrieve jobs, but cannot exercise either model or validate its MCP events.
The helper uses the target's standard Python library and the installed
CLIs. It disables session persistence and limits the Codex approval to
`aap-mcp.jobs_list` for that process. Claude receives the corresponding
tool permission and no built-in tools. No saved approval changes.

Each request asks for one job in descending ID order. The reply must match
the ID and name in that same tool result. New jobs may arrive between
the two checks. A timeout (120 seconds per client), refused call, malformed
result, missing authentication or incorrect reply fails the play even if
the CLI exits successfully. The application can still be running. Do not
retry the entire deployment to diagnose a failed login.

To check one client separately, run `python3 ansible/files/check_aap_clients.py claude`
or substitute `codex`. Use the service account, service environment and
projects directory with an absolute path to the script. It returns zero
only for a verified answer. It keeps transcripts in memory and prints only
a fixed outcome. No browser session is tested. For offline fixtures run
`python3 -m unittest discover -s tests -p test_aap_clients.py`.

## Optional database startup after reboot

Set `command_center_beads_boot_start: true` in the deployment variables.
Use a dedicated application account. This option is independent of Codex
startup. Omission or `false` leaves existing Beads units alone.

After the native tracker location check, the play verifies that the tracker
is a real directory owned by the account and that its configuration selects
shared-server mode. It refuses conflicting settings, linked unit directories
and foreign units. It then installs, enables and starts the owner's
`beads-dolt.service` before the bounded task query. If the query fails,
deployment stops. Changing a template does not force a running server restart.

The existing lingering setting starts the user manager at boot without
an interactive login. The unit runs native `bd dolt start` from the managed
workspace with the same home, tool path and `BEADS_DIR`. The stop action
uses `bd dolt stop`. The unit is a oneshot with `RemainAfterExit=yes`.
It does not monitor the process or recover a crashed server. The system
CCNG service and the user unit can start in either order. The task reader
does not start Dolt. No additional database or credential is required.

After setup and again after a separately authorized reboot, run the
[read-only deployment check](../README.md#verify-shared-dolt-startup).
Inspect the current boot journal before manually starting anything. An
active oneshot alone cannot establish database availability.

## Optional Codex startup after reboot

`command_center_codex_boot_start: true` registers and enables the owner-level
`codex-app-server-start.service`. The default leaves existing boot units
untouched. Selected registration requires the owner systemd manager, refuses
foreign/linked unit conflicts, and uses the managed `CODEX_HOME`, shared
`BEADS_DIR`, existing executable and stable tool `PATH`.

The oneshot unit invokes native `codex app-server daemon start` at user-manager
boot. It is enabled without `--now` or a start/restart action. There is no stop
command, restart loop, native bootstrap or remote-control change. The play's
separate start-if-absent step still starts an unavailable daemon for the selected
profile on first deployment and reuses a running one.

A user unit cannot order the system-manager CCNG service. Existing CCNG
reconnection handles later native readiness. Registration is not proof of cold
boot behavior; reboot requires separate authorization. After that reboot, inspect
the owner unit's current-boot journal and native daemon status with the managed
profile environment before manually starting anything.

## AAP execution and acceptance

Configure the existing AAP project/job-template flow to use this 2.x source and
`ansible/deploy_command_center.yml`, with the selected test inventory, Machine
credential, protected inputs and privilege escalation. Record all AAP
configuration changes in its private configuration-as-code owner. See the
[official AAP job-template documentation](https://docs.redhat.com/en/documentation/red_hat_ansible_automation_platform/2.7/get_started-con_gs_auto_dev_job_templates).

Acceptance must use a newly provisioned, explicitly selected test VM through
AAP. Do not run deployment against the development host, production, or an
unselected existing VM.

1. Run the deployment job; inspect its actual outcome and selected source
   revision. Check the installed version, private managed layout, generated
   configuration and selected native profile/tracker environment.
2. Sign in through the protected proxy, create a named project through CCNG and
   verify its directory under `projects/`. Confirm a local native chat runs in
   that project and a second provider can select the same path when its existing
   installation/authentication is available. Verify tasks use the shared tracker.
   Use only disposable test conversations and files.
3. Run the automated managed-project workflow against that same test origin:
   `node tests/verify-deployed-managed-projects.mjs HTTPS_BASE AUTH_HEADERS_FILE`.
   See the [README](../README.md#development-and-contribution) for protected input,
   Codex authentication, two free worker slots and preserved test resources. It
   checks invalid paths and two real greeting-only chats sharing a newly created
   nested project, returning machine-detectable PASS/FAIL without retrying POSTs.
   Project directories/native histories remain. Also run the existing topic-branch
   verifier when its disposable source-chat prerequisites are available. Health
   alone does not establish deployed functionality.
4. Run the same deployment again with the same pinned revision. Confirm no
   application rebuild, layout recreation, profile migration, saved-login
   replacement or native daemon restart. Check the functional workflow again.
5. If boot startup was selected, keep next-boot acceptance separate until a reboot
   is explicitly authorized. Preserve uncertain native work and pending requests.

## AutoDeploy publication

`ansible/publish_command_center.yml` is specific to the AutoDeploy AAP
environment; the generic play above does not depend on it. It runs as an AAP
job on the AutoDeploy inventory with the survey value `tra_vm_name`, an
existing guest named `tra-<x>-vXY`. It derives the record `ccng-<x>.vXY` and
the guest's hypervisor, then:

1. makes `/etc/nginx/<guest>.htpasswd` on that hypervisor contain every entry
   of the hypervisor-wide AutoDeploy login file
   `/etc/nginx/autodeploy-logins.htpasswd` (one line per user name; a changed
   hash replaces the line; lines of other owners stay). AutoDeploy stage 52
   installs that file; the job fails if it is missing;
2. launches AutoDeploy Base **Publish DNS A record** and **Publish HTTPS
   reverse proxy** (limit: the hypervisor, guest port 4242);
3. launches **Deploy Command Center NG** (limit: the guest) with the account
   `ccng` and the origin `https://ccng-<x>.vXY.<zone>`.

The publication runs before the installation because the installer requires
the protected HTTPS origin before it changes the guest. Each run launches all
steps again; each launched job is safe to repeat. The job needs an AAP
credential for the launches and the hypervisor Machine credential. The job
template belongs to the private configuration-as-code companion.

Login ownership: this play owns no logins. AutoDeploy owns the hypervisor
login (private AutoDeploy CaC). Other use cases add their own extra users to
the guest file after this job (AIOps adds its users to the AIOps TRA). The play needs
`ansible.controller` from `collections/requirements.yml`.

Removal: there is no separate retire playbook. The AutoDeploy TRA use case
job **Retire TRA** removes the proxy and the DNS record `ccng-<x>.vXY` and
then retires the VM with the installation. The generic AutoDeploy proxy
retirement removes `/etc/nginx/<guest>.htpasswd` unless another enabled site
still uses it. The hypervisor-wide AutoDeploy file stays (AutoDeploy owns it).

## Local verification and remaining gaps

With existing dependencies, use:

```sh
python3 -m unittest discover -s tests -p 'test_command_center_managed_deployment.py' -v
ansible-playbook --syntax-check -i ansible/examples/inventory.example.yml \
  ansible/deploy_command_center.yml
ansible-lint --profile production --strict --offline ansible/ collections/
python3 -m unittest discover -s tests -p 'test_command_center_codex_boot.py' -v
```

The focused managed-deployment checks run the real CCNG initializer twice in owned temporary data, check private/idempotent directory
creation and retained profile contents, evaluate existing-target refusal, and
render the actual service/configuration templates. Shared-instruction cases pass
the rendered settings through the real runtime parser, covering omission and
absolute/config-relative paths with spaces and hash characters. Preflight cases
reject nonstrings, empty values, control characters and a leading `~`.
Synthetic cases also check UID zero, proxy challenges, tracker selection,
the fixed login warning, restart decisions and health-check ordering.

The test-only Python uses the existing Node.js runtime to exercise the JavaScript
parser and initializer directly rather than reproduce their behavior in a mock.
It needs existing Node.js, Python, PyYAML, Jinja2 and Ansible; it makes no provider
call or live-service change. The boot fixtures additionally need an existing Ansible
runtime. The fake user manager records enable and start requests separately.
Cases cover each option alone, both together, repeat deployment, conflicting
units and tracker settings, and opt-out without removing an existing unit.

These focused checks do not run the complete Ansible deployment or its
certified firewall role. Full-playbook syntax, strict Ansible lint/APME, Ansible
boot fixtures, live AAP installation, authenticated deployed workflows and
cold-boot acceptance remain separate checks. Local source fixtures do not
establish deployed acceptance. Do not install missing tools automatically. Application logs are
available through the CCNG system unit journal; retain protected logging when
investigating failures.
