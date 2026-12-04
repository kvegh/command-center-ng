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
   `etc/config.conf`.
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
or boot unit. Native Beads owns its shared Dolt server.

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
```

Passing these checks does not prove a real deployment; that needs a run of the
job template against a disposable RHEL 9 VM, a health check, a browser login
and a rerun that reports no rebuild.
