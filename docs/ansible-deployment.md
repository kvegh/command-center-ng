# Deploy Command Center on RHEL 9

`ansible/deploy_command_center.yml` deploys CCNG on Red Hat Enterprise Linux 9
as a system service that runs under one unprivileged account. It is one play
with no task files. The app is built by its maintained installer (`install.sh`);
the play provides what that installer cannot do without a terminal.

## What the play does

1. Checks for RHEL 9 (x86_64 or aarch64) and the required inputs.
2. Installs `acl`, `git`, `tar`, `gzip` and the Node.js 22 module profile
   (`@nodejs:22/common`). No compilers: the installer runs `npm ci --ignore-scripts`.
3. Creates the account if it is missing and enables lingering for it, so its
   user manager and `/run/user/<uid>` stay after logout (Codex daemon, Beads
   Dolt server, rootless podman of agent tools).
4. Opens the port only for the reverse proxy address, using the certified
   `redhat.rhel_system_roles.firewall` role (skipped when bound to 127.0.0.1).
5. As the account: checks out the selected revision, installs the Codex and
   Beads CLIs (npm) and the pinned Dolt binary into `~/.local/bin`, restores a
   saved Codex login if none exists, starts the Codex daemon, initializes the
   workspace tracker, runs `install.sh` when the checkout changed and writes
   `etc/config.conf`. An explicit Codex boot option registers future startup
   without changing the existing start-if-absent behavior.
6. Installs `/etc/systemd/system/command-center-ng.service` (launcher run
   through `/bin/sh`, because SELinux denies systemd executing files in the
   home directory), starts it and waits
   until `/healthz` reports the checked-out version.
7. Warns, without failing, when Codex is not signed in or the public origin does
   not answer 401 with a Basic challenge.

## Inputs and private configuration

See `ansible/examples/deployment-vars.example.yml`.

| Variable | Default | Meaning |
|---|---|---|
| `command_center_user` | required | Account that runs CCNG; created if missing. Use the account your Claude/Codex sessions run as: CCNG only sees sessions of its own account. |
| `command_center_revision` | required | Tag, commit or branch to deploy. Pin a tag or commit for reproducible deployments. |
| `command_center_public_origin` | required | HTTPS address of the reverse proxy. |
| `command_center_proxy_address` | required unless bound to 127.0.0.1 | Address the proxy connects from; only it may reach the port. |
| `command_center_repository` | public HTTPS URL | Source repository. |
| `command_center_bind_address` | default IPv4 address | Listener address. |
| `command_center_port` | `4242` | Listener port. |
| `command_center_project_dir` | `~/ccng-wd` | Workspace of CCNG agents and its Beads tracker. |
| `command_center_codex_package` | `@openai/codex@0.167.0` | Codex CLI package. |
| `command_center_codex_boot_start` | `false` | Register and enable the native Codex boot trigger; accepts YAML booleans only. |
| `command_center_codex_auth_json` | unset | Whole saved `~/.codex/auth.json`; secret. |

Fixed paths: source `~/.local/src/command-center-ng`, installation
`~/commandcenter-ng`, application configuration `~/.config/command-center-ng`.

Secrets: only `command_center_codex_auth_json`. Supply it encrypted (Ansible
Vault, or an AAP credential that injects it as an extra variable). It is written
to `~/.codex/auth.json` (mode 0600) only when that file does not exist yet:
Codex refreshes its tokens in place, and an older copy must not replace them.
Codex documents copying this file to a trusted headless machine
([Codex authentication](https://learn.chatgpt.com/docs/auth)).

### Access and first login

The backend speaks plain HTTP. Put an HTTPS reverse proxy with Basic
authentication (htpasswd) on every route in front of it. No password is
deployed: `etc/config.conf` sets `first_password_setup: htpasswd-proxy`, so the
first visit through the proxy sets the CCNG password. Protect the proxy before
the first visit. The play checks the proxy's 401 answer at the end, as a warning.

### Service environment

The unit sets `User=`, `PATH` (`~/.local/bin` for Codex/Beads/Dolt and
`/usr/local/bin`, where Claude is expected) and `XDG_RUNTIME_DIR`. systemd sets
`HOME` from the account; the unit does not override it and does not set
`CLAUDE_CONFIG_DIR`, so CCNG uses the account's own Claude and Codex profiles.
Claude provider settings (for example Vertex AI) belong in the account's
Claude settings, not in the unit.

## Fresh workspace

The play creates `~/ccng-wd` and runs
`bd init --shared-server --non-interactive --skip-agents --skip-hooks` there
once (skipped when `.beads` exists). It sets no custom states, Beads settings
or Beads boot unit. Native Beads owns its shared Dolt server.

## Optional Codex startup after reboot

Set `command_center_codex_boot_start: true` to register and enable the owner-level
`codex-app-server-start.service`. Default `false` leaves any existing boot unit
untouched. This play already enables user lingering; the opt-in also makes its
user manager available to register the unit. It retains the existing default
`~/.codex` profile, `~/.local/bin/codex` executable and application tool PATH.
There is no new profile selector or change to the saved-login handling above.

The `Type=oneshot`, `RemainAfterExit=yes` unit invokes native
`codex app-server daemon start` at user-manager boot. Registration enables it
without `--now` or a start/restart action, and refuses conflicting units. There
is no stop command, restart policy, native bootstrap, upgrade or remote-control
change. The play's separate existing start-if-absent step remains: a normal
first deployment still starts an unavailable daemon and reuses a running one.
Boot registration does not restart or adopt that running daemon.

`Before=command-center-ng.service` orders startup only when CCNG also uses a
user unit. This play installs CCNG under the system manager, so its existing
native reconnection handles Codex becoming ready later. No cross-manager
supervisor or startup wrapper is added.

As the selected account, registration and current readiness can be checked with:

```sh
systemctl --user is-enabled codex-app-server-start.service
codex app-server daemon version
```

Current readiness may come from an earlier manual or deployment start. It does
not prove cold-boot startup. After a separately authorized reboot, inspect this
boot's unit journal and native readiness before manually starting anything:

```sh
journalctl --user -b -u codex-app-server-start.service --no-pager
codex app-server daemon version
```

Native `daemon start` and `daemon bootstrap` launch PID-backed processes rather
than an OS boot service. Bootstrap is not a substitute for this registration and
can restart a managed daemon. See the
[native lifecycle documentation](https://github.com/openai/codex/blob/main/codex-rs/app-server-daemon/README.md).

## Native Codex questions

`install.sh` enables Codex structured questions through
`server/codex-setup.mjs` when Codex is present; failures only warn.

## Logs

`journalctl -u command-center-ng.service`.

## AAP integration

The job template runs `ansible/deploy_command_center.yml` with privilege
escalation. The project installs `redhat.rhel_system_roles` from
`collections/requirements.yml` at the repository root. Inventory and Machine
credential can be asked at launch, so a workflow node can supply them. The
Codex login comes from a credential that injects `command_center_codex_auth_json`.
Environment values belong in the private CaC companion, not in this repository.

## Local validation

Do not run the playbook against the development machine.

```sh
ansible-playbook --syntax-check -i ansible/examples/inventory.example.yml \
  ansible/deploy_command_center.yml
ansible-lint --offline ansible/ collections/
python3.12 -m unittest discover -s tests -p 'test_command_center_codex_boot.py' -v
```

The Codex boot fixtures use disposable local files and command substitutes to
check enable-only registration, native profile preservation, repeat behavior
and refusal of conflicting units. They do not start a daemon or user manager;
a real reboot remains a separate acceptance check. The fixtures need existing
Python, Ansible and PyYAML. Check the rendered unit separately with an available
host `systemd-analyze --user verify` command. Ask before installing missing tools.

Passing these checks does not prove a real deployment; that needs a run of the
job template against a disposable RHEL 9 VM, a health check, a browser login
and a rerun that reports no rebuild.
