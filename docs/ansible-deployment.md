# Deploy Command Center on RHEL 9

`ansible/deploy_command_center.yml` is built for genuine Red Hat Enterprise Linux
9 with systemd. Its first preflight rejects other distributions and major
versions before target changes. RHEL-compatible distributions are not accepted
by this playbook. Application code and deployment automation share the version
in `package.json`.

## Existing target prerequisites

Provision the selected HTTPS frontend with htpasswd before running this playbook.
Every deployment verifies its exact `command_center_public_origin` through one
unauthenticated, certificate-verified request from the execution environment.
The response must be HTTP 401 with a Basic challenge. Redirects and automatic
netrc credentials are disabled. A missing or incorrect frontend stops before
package installation or other managed target writes. This probe does not prove
every proxy route or direct-backend firewall restriction: the infrastructure
owner must enforce htpasswd on all routes and restrict direct backend access.
Proxy/TLS configuration remains outside this application playbook.

The playbook reuses an existing unprivileged Linux account and its home. The
default agent workspace is `~/ccng-wd`; first setup creates that directory and
initializes its native Beads tracker when none exists. Existing trackers and
authentication are preserved. It does not create the account, migrate project
data or replace native daemon management. Optional user-level boot units invoke
the existing native Beads lifecycle and Codex start commands, as described below.
Compatible `bd` and `dolt` programs on the application PATH are reused. With
package management enabled, missing programs are provisioned unattended using
the same versions as the maintained installer, without answering terminal prompts.
Codex availability,
login and native daemon checks produce warnings when unavailable; they do not
prevent CCNG installation. Agent operation still needs a usable native runtime.
When package management is enabled, deployment attempts a missing Codex CLI in
the application's local tool directory, then configures native questions as
described below. Existing global tools and other profile settings are preserved.
The application checkout accepts the existing SSH
mode or credential-free HTTPS for a public repository. SSH needs existing Git
access and trusted host keys; HTTPS uses normal certificate verification. No
automatic trust acceptance or authentication exception is used.

The maintained installer distinguishes native home telemetry from a workspace
tracker: only the exact real `~/.beads/machine-id` plus `eventsData/` layout may
be ignored when checking whether a selected fresh workspace already has routing.
Actual trackers, configuration, redirects, unexpected files and symlinks retain
their existing protection. The Ansible PATH includes both target-local
`tools/bin` (Dolt) and `tools/node_modules/.bin` (Codex/Beads).

Ansible connects using an existing Machine credential with become permission.
The playbook can install `acl`, `ca-certificates`, `coreutils`, `gcc`, `gcc-c++`,
`git`, `gzip`, `make`, `python3` and `tar`, plus RHEL's Node.js 22 common module
profile when the selected Node does
not meet 22.12+. It does not reset a conflicting module stream. Set
`command_center_manage_packages: false` when prerequisites are managed separately.
HTTPS mode also requires OpenSSL; the playbook installs the existing utility's
RPM when package management is enabled. These package operations run on the
selected VM only. It does not provision nginx, firewall rules or an external
access route.

## Inputs and private configuration

Inventory must contain the approved VM in group `command_center`. Synthetic
examples live in `ansible/examples/`; never replace them with real environment
values in this public repository.

For the CaC-managed target, inventory holds its already verified
`command_center_ssh_known_hosts` entries and enables SSH host-key checking.
Native delegated tasks preserve other execution-environment `known_hosts`
entries while installing this target's pins before the first SSH connection.
Minimal facts and the existing RHEL guard then run before any target change.
Direct deployments without this supplied pin list retain their existing SSH
trust configuration. The encrypted runtime loader cannot override connection
variables.

| Variable | Meaning/default |
| --- | --- |
| `command_center_user` | Required existing non-root application account |
| `command_center_project_dir` | Agent workspace; default `<account-home>/ccng-wd`; retain an existing selected project/tracker on updates |
| `command_center_repository` | Required SSH or credential-free HTTPS application source URL |
| `command_center_revision` | Git revision to deploy; default `main`, fetched on every deployment for the newest source; an explicit existing pin remains supported |
| `command_center_source_dir` | Default `<account-home>/.local/src/command-center-ng` |
| `command_center_install_dir` | Default `<account-home>/commandcenter-ng` |
| `command_center_config_dir` | Default `<account-home>/.config/command-center-ng`; private auth/workspace metadata |
| `command_center_codex_home` | Default `<account-home>/.codex`; selected native profile |
| `command_center_path` | Existing account tool paths plus target-local tools and system executables |
| `command_center_bind_address` | Default `127.0.0.1` |
| `command_center_port` | Default `4242` |
| `command_center_public_origin` | Exact approved HTTPS origin; required for the pre-write frontend guard |
| `command_center_first_password_setup` | `disabled` by default; explicit `htpasswd-proxy` enables the existing first-browser password creation |
| `command_center_connection_type` | `http` by default; explicitly select `https` for a managed backend certificate |
| `command_center_tls_server_name` | Required in HTTPS mode; the selected DNS/IP certificate identity |
| `command_center_tls_days` | New self-signed certificate lifetime; default `365` days, from 1 to 3650 |
| `command_center_codex_package` | Default `@openai/codex@0.167.0`; used only for a missing local CLI |
| `command_center_claude_environment` | Default `{}`; optional explicit Claude Vertex provider selectors written to the existing private `service.env`, as described below |
| `command_center_manage_packages` | Default `true`; set `false` when system and CLI prerequisites are managed separately |
| `command_center_password` | Protected 12–4096-character initial password only when no auth file exists and browser-first setup is disabled |
| `command_center_force_install` | Default `false`; rebuild the selected revision explicitly |
| `command_center_beads_config` | Default `{}` preserves existing maintenance settings; only the nine documented native keys and string values are accepted |
| `command_center_beads_boot_start` | Default `false`; explicit `true` enables the selected tracker's existing native Dolt server at user startup |
| `command_center_codex_boot_start` | Default `false`; explicit `true` registers and enables native Codex startup at user-manager boot, without starting it during deployment; requires existing user lingering |

All actual settings, inventory data and AAP configuration belong as whole-file
Ansible Vault ciphertext in private `command-center-ng-secrets`. Keep the Vault
password source outside both repositories and select it with the user. Existing
auth files are validated and preserved; supplying a different password does not
rotate an existing login. Initial password creation uses the maintained password
helper's stdin interface, with protected logging, never a password command-line
argument. There is no shared default password or forced first-login password
change. With explicit `command_center_first_password_setup: htpasswd-proxy`, a
fresh deployment instead leaves the auth file absent and writes that existing
app option plus the exact HTTPS public origin into `INSTALLDIR/etc/config.conf`.
The user chooses the application password on first browser opening; no initial
password or setup code is requested by Ansible. Existing auth files are still
validated and preserved. Service environment files contain no password.

### Optional Claude Vertex provider selection

`command_center_claude_environment` accepts only `CLAUDE_CODE_USE_VERTEX`,
`CLOUD_ML_REGION` and `ANTHROPIC_VERTEX_PROJECT_ID`. Values must be strings without
control characters. The empty default writes no provider selectors and does not
choose a Claude provider. Supply an approved selection through the existing
whole-file encrypted instance settings, for example with synthetic values:

```yaml
command_center_claude_environment:
  CLAUDE_CODE_USE_VERTEX: "1"
  CLOUD_ML_REGION: "global"
  ANTHROPIC_VERTEX_PROJECT_ID: "example-project"
```

Existing `ansible.builtin.assert` and `ansible.builtin.template` capabilities
cover validation and idempotent rendering; no additional collection, script or
helper is required. The playbook JSON-quotes these values into its existing
owner-private `service.env`, which the existing systemd unit reads. It does not
source an interactive shell or copy terminal authentication, tokens, Google
credential files or arbitrary environment variables. `ANTHROPIC_API_KEY` and
`GOOGLE_APPLICATION_CREDENTIALS` are not accepted by this mapping. Any required
Vertex authentication must already be available to the approved service account
through its existing setup. Changing the managed environment uses the normal
application-service restart handler; it never restarts native Codex.

## Behavior and boundaries

The playbook canonicalizes paths, confines managed directories to the account's
home and refuses overlap with the existing Codex profile or project. A source
checkout must have the selected origin and a clean worktree. Updates fast-forward
only: local commits, divergent revisions and implicit downgrades fail without
discarding work. Existing source-parent permissions are preserved.

Installation calls the maintained `install.sh --prefix DIRECTORY` as the
application user. New installations receive an HTTP-default
`INSTALLDIR/etc/config.conf`. Existing configuration, certificates and managed
tools survive installer replacement; the playbook then writes the explicitly
selected desired connection settings into that same file.
An identical recorded source commit with an executable launcher skips rebuilding;
a changed commit, missing/broken launcher or explicit force rebuilds. This decision
has fixture coverage; full target idempotence still requires a VM rerun.

After the health and version checks pass, the application user writes the
revision to `INSTALLDIR/.ansible-source-revision`. For the same revision, the
playbook compares the modification times of the system unit, service environment,
runtime configuration and active HTTPS certificate with this marker. A newer
file requests a restart even if the previous play ended before the handler ran.
After a successful restart and health check, the playbook advances the marker
time. Unchanged reruns leave it alone. Recovery depends on reliable file times.
Restoring files with old timestamps can hide a change.

The system manager owns `/etc/systemd/system/command-center-ng.service`; its
`User=` runs Command Center unprivileged. A foreign or linked unit is refused.
The playbook refuses an occupied port on first deployment rather than stopping
an existing process. It writes protected runtime settings, restarts only Command
Center when its files change, enables startup and checks `/healthz` for the exact
deployed application version. It never restarts the native Codex daemon.

The public default remains HTTP on loopback. Optional HTTPS mode creates or
reuses the application's self-signed backend pair as described below. This
playbook's application work does not configure nginx, its public certificate,
htpasswd, firewall rules or a browser access route. Those environment operations
and deployment acceptance belong to the infrastructure owner. For an existing
HTTPS proxy, supply the actual `command_center_public_origin` from protected
configuration and arrange explicit backend certificate trust there.

## Fresh workspace

The default application directory remains `~/commandcenter-ng`; the separate
`~/ccng-wd` directory is for agents and Beads, with no demo repository checkout
required. Existing explicit installation/workspace paths remain supported.
The default `main` revision is fetched on each deployment. Existing source
commits still advance by fast-forward only, without discarding local changes.

For the first default-workspace setup, Ansible creates only a missing private
directory, checks native tracker resolution and runs
`bd init --shared-server --non-interactive --skip-agents --skip-hooks` once.
The short shell invocation supplies `umask 077`, which the command module
cannot set; native Beads performs all initialization and server management.
Beads 1.3.2 may initialize local `.git` metadata in the fresh workspace; this is
its native setup behavior, not an AAP demonstration-repository checkout. No
source repository, remote, imported tasks or copied tracker is supplied. The
issue prefix defaults to the workspace directory name; no explicit prefix is
needed for `ccng-wd`. See the maintained version's
[initialization source](https://github.com/gastownhall/beads/blob/v1.3.2/cmd/bd/init.go#L1058-L1074).
Ansible adds no tracker database or server wrapper. The final native read must
succeed before application installation proceeds. Automatic database startup is
separately opt-in, as described below.

Reruns reuse a working tracker and preserve directory permissions, instructions,
hooks and authentication. A partial tracker, inherited tracker for the default
workspace, or conflicting user routing stops with a clear error instead of
being reset. The exact native home-telemetry layout described above is allowed.
Fresh initialization is limited to the default workspace; custom workspaces
must already have a usable tracker.

From1.5.0, both fresh preparation and tracker reuse enable native Beads
`on_hold` in `status.custom`. The playbook validates the current native JSON
response and appends the state only when absent, retaining the existing list.
Repeated deployment does not rewrite it. Unsupported responses or command
failures stop the play without replacing tracker data, routing or other settings.
On hold means waiting for a recorded circumstance; Deferred means optional
future work. No tasks are moved automatically, and no resume timer is added.

This application-specific metadata is managed through native `bd config`
commands using `ansible.builtin.command`: the existing system/tool preparation
does not expose a Beads configuration module. No custom module, wrapper or new
collection is needed. Task fixtures cover fresh setup, preservation and repeat
execution, existing custom states, and refused reads/writes or malformed replies.
The interactive installer still preserves existing tracker configuration; this
setting is part of the explicitly authorized Ansible deployment path.

From 1.7.0, `command_center_beads_config` can reproduce the nine native maintenance
settings through the same protected runtime loader. An empty map preserves them.
The playbook validates all requested values and reads their current state before
setting changed values only. It does not run history shortening or cleanup.
Keep `auto_compact_enabled` and `compaction_enabled` as string `"false"` when
preserving a setup where task-history shortening is disabled.
`issue_prefix` and schema/project/database identities are derived by native
initialization, rather than copied from a development tracker. Shared Dolt mode
is selected by `bd init --shared-server`.
Beads1.3.2 is pinned for missing programs. Fresh Dolt remains pinned to2.2.0;
an existing compatible binary is reused. Checking an existing CLI version does
not attest the running server version or change that fresh-install baseline.

### Beads configuration coverage

The encrypted runtime loader accepts the explicit maintenance map below, rather
than arbitrary native settings. Unknown keys, non-string values and invalid
native response formats fail before configuration writes. Other existing keys,
task contents and tracker routing remain unchanged.

| Native key | Deployment responsibility |
| --- | --- |
| `status.custom` | Native CLI merges required `on_hold`; other existing states are retained |
| `auto_compact_enabled` | Optional string `"true"` or `"false"` in the maintenance map |
| `compact_batch_size` | Optional string containing the selected native value |
| `compact_parallel_workers` | Optional string containing the selected native value |
| `compact_tier1_days` | Optional string containing the selected native value |
| `compact_tier1_dep_levels` | Optional string containing the selected native value |
| `compact_tier2_commits` | Optional string containing the selected native value |
| `compact_tier2_days` | Optional string containing the selected native value |
| `compact_tier2_dep_levels` | Optional string containing the selected native value |
| `compaction_enabled` | Optional string `"true"` or `"false"` in the maintenance map |
| `issue_prefix` | Native initialization derives a fresh workspace's identity |
| `schema_version` | Native Beads metadata; not a desired deployment input |

An existing immutable SCM/app revision in CaC must be advanced explicitly before
it can consume a newer playbook. Update-on-launch refreshes the selected revision;
it does not turn a fixed commit into `main`. Database/project IDs, task contents,
port files and live server identity are not copied as desired configuration.

### Optional database startup after reboot

With `command_center_beads_boot_start: true`, Ansible configures one owner-level
`beads-dolt.service`. It runs native `bd dolt start` and `bd dolt stop` from the
selected existing tracker, using its verified native location, the same home,
PATH and shared-server mode. Startup precedes the required database reads so an
existing stopped tracker can become usable without being initialized again.
The unit is `Type=oneshot` with `RemainAfterExit=yes`; Beads remains responsible
for server ownership and data. The playbook enables user lingering and the user
manager when needed, then enables and starts that unit. Existing matching
approved units can be adopted; conflicting units, unsafe paths and ownership
are refused. A repeat apply does not restart the server merely to rewrite a
unit. Privileged manager commands use trusted system executables; the selected
account's tool PATH is used only for its own Beads execution. Setting the option
to false leaves any existing service untouched.

This is the separately approved database startup mechanism, not an application
task-reader capability or another database server. No credential, database,
port or wrapper is created. The separate Codex boot trigger below is opt-in;
neither option runs native Codex bootstrap or restarts its daemon.

When task programs are absent and package management is enabled, Ansible uses
the installer's existing `@beads/bd@1.3.2` package and standalone Dolt 2.2.0
archives/checksums. Existing programs are not upgraded. `npm` installs Beads
because no builtin npm module exists; native `get_url`/`unarchive` handle the
HTTPS and SHA-256-verified Dolt archive. The pinned versions/checksums are
cross-checked against the maintained installer by a focused test. A short
shell-builtin `command -v` lookup checks the selected PATH without mistaking a
present but incompatible program for a missing program that may be replaced.

Missing tools first go into a private temporary target directory so the
standalone installer can use them without an interactive prompt or a misleading
tools-only application directory. After application installation they are
retained in `INSTALLDIR/tools`, then native tracker initialization uses that
stable PATH. Temporary downloads are removed on success or failure. No tool
installation, tracker or server is created on the Ansible operator machine.
With package management disabled, missing programs stop with a clear error.

### Optional Codex startup after reboot

Set `command_center_codex_boot_start: true` to register and enable the owner-level
`codex-app-server-start.service`. Only YAML booleans are accepted. The default
`false` leaves any existing unit and daemon untouched. The selected account must already have lingering enabled
(`loginctl show-user USER -p Linger` reports `Linger=yes`), so its user manager
starts at boot without an interactive login. The existing Beads boot option can
prepare lingering when separately selected; Codex-only setup does not change it.
An absent or unusable native Codex installation must be fixed through its normal
setup before enabling this option.

The `Type=oneshot`, `RemainAfterExit=yes` unit invokes only the existing native
`codex app-server daemon start`, with the same account, selected `CODEX_HOME`
and declared tool PATH. It runs once at user-manager startup and leaves daemon
lifecycle to Codex. There is no stop command, restart policy, native bootstrap,
package upgrade, sign-in or remote-control change. Conflicting units are refused.
Registration enables the unit without `--now`; the currently running daemon and
its agents are not started, stopped or adopted during deployment.

`Before=command-center-ng.service` orders startup when CCNG also uses an
owner-level user unit, as on a manually configured user-service installation. This playbook's
CCNG unit belongs to the system manager, so that relation does not order the two
different managers. If system-managed CCNG starts first, its existing native
connection recovery reconnects after Codex becomes ready; no cross-manager
supervisor or startup wrapper is added.

After registration, check enablement as the selected account:

```sh
systemctl --user is-enabled codex-app-server-start.service
codex app-server daemon version
```

The first command establishes boot registration; the second checks current native
readiness, which may come from an earlier manual start. Neither proves cold-boot
startup. After a separately authorized reboot, inspect this boot's user-unit
journal and native readiness before manually starting anything:

```sh
journalctl --user -b -u codex-app-server-start.service --no-pager
codex app-server daemon version
```

Native `daemon start` and `daemon bootstrap` launch PID-backed processes rather
than an OS boot service. Bootstrap is not a substitute for this registration and
can restart a managed daemon. See the
[native lifecycle documentation](https://github.com/openai/codex/blob/main/codex-rs/app-server-daemon/README.md).

## Backend certificates and native tools

With `command_center_connection_type: https`, the playbook manages:

- `INSTALLDIR/etc/certs/server.crt`: public self-signed certificate, mode 644.
- `INSTALLDIR/etc/certs/server.key`: matching private key, mode 600.
- `INSTALLDIR/etc/config.conf`: mode 600, with `connection_type: https` and both paths.

The directories are private (mode 700) and belong to the application account.
The certificate includes the selected server identity, the configured public
origin's hostname when present, and the health-check address in its subject
alternative names. HTTPS health verification
uses that public certificate with verification enabled; it does not disable
certificate checks. Existing pairs are verified for key agreement, validity,
signature and endpoint identity before reuse. Partial pairs, mismatched keys
and unsafe managed symlinks are refused. HTTP mode preserves an existing pair.
Repeated deployment does not regenerate or silently rotate certificates.
Renewal/replacement remains an explicit operator action.

The supported Red Hat certificate system role was considered first. It uses
certmonger and does not provide OpenSSL as a supported provider; adopting it
would add a certificate-management service for this one generated pair. This
playbook instead uses the existing OpenSSL utility through shell-free
`ansible.builtin.command` arguments, with guarded generation and native
verification. See [Red Hat's certificate role documentation](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html-single/automating_system_administration_by_using_rhel_system_roles/index)
and the [role's providers](https://github.com/linux-system-roles/certificate#cas-and-providers).

The selected Codex CLI is installed through the existing `npm` executable only
when absent and package management is enabled. The package version is pinned,
the prefix is the application's `tools/` directory, and an existing global CLI
is reused. There is no builtin npm package module; using the existing package
manager avoids another collection dependency for this local CLI operation.
Installation failures warn and continue. No new daemon or credential mechanism
is introduced.

## Native Codex questions

`server/codex-setup.mjs` is shared by installation, deployment and startup.
It uses native `codex features list` and, only during explicit setup,
`codex features enable default_mode_request_user_input`. Native Codex writes
its selected profile configuration; the helper does not edit TOML directly.
The deployment task runs as the application account with the selected PATH and
`CODEX_HOME`. The normal installer also attempts setup using its final tool
PATH. Startup calls the read-only check; it never enables a feature implicitly.

This bounded helper is necessary because no native Node/Ansible feature-settings
API is exposed. The inspected CLI has no JSON output for `features list`, so the
helper validates the exact feature row and checks the native result after an
update. Missing, unsupported or ambiguous interfaces, permission errors,
timeouts, failed commands and unconfirmed updates produce warnings and allow
CCNG installation, deployment or startup to continue. The Ansible task also
handles a missing or malformed helper response as a warning. No login credential
is copied or invented.

The feature is under development. Its compatibility warning remains visible;
no unstable-warning suppression setting is written. A selected profile may be
shared with other Codex clients, and enabling the flag can affect those clients.
No daemon or worker is restarted, and a saved flag is not proof that an existing
worker has adopted it. Native permissions and approvals remain in force.
See the [official native feature command reference](https://learn.chatgpt.com/docs/developer-commands?surface=cli#codex-features).

## Existing proxy and logs

If an external nginx proxy connects to this HTTPS backend, it must explicitly
trust the matching public certificate and verify the intended backend name.
Only the public certificate needs to reach the proxy; the backend private key
stays on the application host. The proxy's own public certificate and htpasswd
configuration remain its owner's responsibility. This project does not claim
that the real proxy or route was changed or verified during source development.

Application startup messages, errors and Codex warnings go to stdout/stderr and
are captured by systemd. For this playbook's system-managed service, use
`journalctl -u command-center-ng.service` and add `-f` to follow output, subject
to journal permissions. A manually installed user service instead uses
`journalctl --user -u command-center-ng.service` or the launcher's `service logs`.

## AAP integration

AAP synchronizes public code using an HTTPS SCM URL. Agent-side Git operations
use SSH, per workspace policy; the VM checkout may also use credential-free
HTTPS for the public source. That choice does not create or copy a Git identity.
The project-specific private CaC capture follows the existing shared
`deploy-cac-project.yml` importer format; its intended canonical path is
`vaults/cac/command-center-ng-cac-vault.yml`. The shared importer uses project ID
`command-center-ng` and its dedicated repository-reader/CaC-Vault pair. No second
importer or wrapper is introduced.

The application Job Template selects `ansible/deploy_command_center.yml`, the
approved target inventory and existing Machine/become access. Protected runtime
inputs must be supplied through the established AAP configuration process; merely
attaching a Vault credential does not load a file from another repository.
The CaC capture saves `command_center_runtime_settings_vault` as whole-file
ciphertext and `command_center_runtime_expected_instance` as the selected
instance key. The private runtime file uses the existing `instances` mapping:
each instance contains only the deployment inputs documented above. After the
RHEL platform guard, native tasks decrypt the ciphertext using the attached
Vault credential, reject a missing instance or unsupported variables, bind the
selected settings and always remove the temporary file. Without the ciphertext
variable, existing direct-input deployment is unchanged.
The server playbook deliberately does not clone the secrets repository onto the
VM. CaC import creates platform definitions; application deployment is a separate
job. Capture every actual AAP change in encrypted CaC before calling it complete.

## Optional AAP client verification

Use the existing deployment job on one authorized test guest. Select the
intended 1.x revision explicitly. The job still performs the normal deployment.
Set `command_center_verify_aap_clients: true` in the selected instance's
protected settings to run the check after the health and revision checks.
The option defaults to false. Each enabled run uses one billable model turn
per client on each selected guest. Disable it for later deployments if needed.
The deployment playbook rejects check mode.

The service account needs Python 3 at `/usr/bin/python3`, working Claude and
Codex CLIs, existing provider logins and an `aap-mcp` connection in each
client. The connected AAP must allow `jobs_list` and contain a visible job.
The check uses the service working directory, account home, PATH, Codex
profile, configuration directory and configured Claude provider selectors.
It uses existing credentials. For this test only, the helper allows
`aap-mcp` to run `jobs_list` without an interactive approval. It leaves
saved client settings unchanged. The check sends the tool result to each
model. Select an AAP whose job data both providers may process.

The [Python check](../ansible/files/check_aap_clients.py) compares each
client's reply with the job ID and exact name in its own MCP result. The
latest job can change between calls. The task fails if either client fails
or the evidence does not match. It hides the transcripts and reports no
configuration changes. On failure, check the selected profiles, provider
access, MCP permissions and job visibility before another billable run.
A failed client check does not undo a successful application installation.

Controller modules can query AAP directly, but that does not verify the two
clients' MCP connections. The Ansible script module runs a standard-library
helper to parse both clients' event streams and compare each tool call,
result and answer. This checks the client integrations only. Browser login,
the CCNG interface and other MCP tools require separate checks.

## Local validation

Do not run this deployment playbook against the development machine.
Syntax checking parses the real entry point without applying it:

```sh
ANSIBLE_LOCAL_TEMP=/tmp/ccng-syntax-local \
  ansible-playbook --syntax-check -i ansible/examples/inventory.example.yml \
  ansible/deploy_command_center.yml
python3.12 -m unittest discover -s tests -p 'test_command_center_*.py' -v
python3.12 -m unittest discover -s tests -p 'test_aap_clients.py' -v
ANSIBLE_HOME=/tmp/ccng-lint-home ANSIBLE_LOCAL_TEMP=/tmp/ccng-lint-local \
  python3.12 -m ansiblelint --offline --profile production --strict ansible/
```

The fixture suite invokes real Ansible only against disposable localhost files:
OS rejection before a sentinel change, inventory override precedence, canonical
path protection, rebuild decisions, real password hashing/preservation and
symlink rejection. Certificate fixtures use real temporary OpenSSL pairs to
verify SANs, trust, modes, reuse and refusal behavior.
The interrupted deployment fixture uses a temporary
restart receipt and a controlled health result to verify retry and unchanged
rerun behavior. Native question fixtures
use the actual helper with a stub Codex executable and temporary profile data
to verify setup, idempotence and warning-only failure. They do not alter a real
native profile. The suite renders the actual systemd template, including spaced
paths, then parses it offline with `systemd-analyze verify`. It does not install
packages, alter accounts, start services, connect to a VM or call a model.
Use already available Python/Ansible/lint/systemd tools; ask before installing
missing dependencies. Whole-playbook `--check` is explicitly refused because the
stateful installer requires real output files.

Claude provider fixtures exercise the actual defaults, runtime allowlist and
environment template: empty-default omission, preservation of the three allowed
values, protected-file mode, unchanged repeat rendering and rejection of unknown
keys, non-string values and control characters before writes. These checks do
not call Vertex or establish that the deployed account can authenticate; actual
Claude session startup and model response remain deployment acceptance checks.

Beads fixtures exercise the nine-setting map, repeat runs and refused reads
without changing unrelated tasks or routing. Boot fixtures use isolated native
command substitutes and disposable unit files for adoption, ordering, routing,
failure and repeat behavior. They do not start a real user manager or database;
a real deployment and reboot remain separate acceptance checks. Codex boot
fixtures separately exercise enable-only registration, repeat behavior, native
profile preservation and conflicting-unit refusal without starting a native
daemon or user manager.

Passing local checks does not prove a real RHEL 9 startup, an AAP execution
environment's dependencies, browser access or a successful live deployment.
Those remain deployment-owner acceptance work: running the approved Job Template
against the selected VM and
checking its final result, service identity, health and a preservation rerun.
Native-loader fixtures verify real Vault decryption, instance selection,
connection-override refusal and temporary-file cleanup. They do not establish
that the target account has signed in, that Git access works, or that the app
has started; those remain live acceptance checks. No live deployment is performed
as a local test of this playbook.
