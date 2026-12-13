# CCNG 2.x deployment review: installer, Ansible, packaging

Reviewed checkout: the review checkout @ 26bc5fc (read-only). Scope: install.sh, installer/, ansible/, collections/, scripts/verify-claude-handback.mjs, etc/approval-policy-template.yml, package.json, vite.config.mjs, .gitignore, dist/.

## Summary

1. **Correctness regression:** the playbook has play-level `no_log: true` again. The recorded lean decision removed it. It now hides every assert `fail_msg` and the final warnings task, so that task has no visible effect.
2. **Duplicated tool pins with no upgrade path:** the Codex, Beads and Dolt pins are hardcoded in 3 files. `creates:` stops a changed pin (including the `command_center_codex_package` input) from taking effect on an existing host.
3. **Defensive guards in the "lean, disposable test VM" playbook:** about 120 lines of existing-install guards plus about 60 lines of Codex-boot guards. They partly duplicate checks the installer already makes. This is a user decision because AGENTS.md says "preserve existing ...".
4. **install.sh is no longer a "simple shell script"** (AGENTS.md:8). It has 8 embedded Node heredocs, with `readRuntimeConfig` loaded 5 times and a shell-quote helper copied 5 times. It also has several duplicated checks and a legacy shortcut cleanup that cannot trigger. Roughly 60 to 90 lines can go.
5. **Packaging:** no committed `dist/`, and every npm dependency is used. Frontend-only dependencies sit in `dependencies`, and the installer ships docs, design history and src into every installation (about 2.4 MB that nothing reads at runtime).

Tooling: `sh -n` passed on all 3 shell files. `ansible-playbook --syntax-check` passed (run on a copy outside the repo). `ansible-lint` did not run (`No module named 'ansible'` in its venv). shellcheck is not installed. Lint status is therefore **incomplete**, not passed.

---

## 1. Play-level `no_log: true` hides all failure messages and the final warnings

- **Location:** ansible/deploy_command_center.yml:11. Redundant task-level copies at :205 and :342. The intended one is at :321.
- **Evidence:** design_decisions_history.md:3771-3773 records that the lean rewrite dropped "the play-level `no_log` (kept only on the login restore)". `git log -S` shows d7e0fd3 ("Add managed provider homes ... 2.0.0") added it back. The only secret in the play is `command_center_codex_auth_json`, and :321 already protects it.
- **Problem:** with play-level `no_log`, Ansible replaces each task result with "the output has been hidden". This affects:
  - Every `assert` `fail_msg` (:48, :61, :91, :118, :158, :174, :267, :286, :365, :382, :412).
  - The final "Warn about missing prerequisites" `debug` (:533-539). Its whole purpose is to show the Codex-login and Basic-auth warnings, and the operator never sees them.
  - Failing `command`/`uri` output (npm, `bd init`, install.sh, health check), which makes AAP job failures undiagnosable.

  This also contradicts policy section 6 ("Failure messages must be useful").
- **Lean alternative:** delete :11, :205 and :342. Keep `no_log: true` only on "Restore the saved Codex login" (:321).
- **Features to preserve:** the auth.json content stays hidden.
- **Estimated effect:** 3 lines removed. Low risk.
- **Necessity of current code:** 1/10.

## 2. Tool pins duplicated in 3 places; `creates:` blocks upgrades, so `command_center_codex_package` has no effect on existing hosts

- **Location:**
  - ansible/deploy_command_center.yml:27-33, :289-296 (`creates: ~/.local/bin/{codex,bd}`), :297-313 (Dolt `creates:`)
  - installer/prerequisites.sh:75-82 and :87
  - installer/beads.sh:38-42 and :51
  - The play's comment at :27 says "Same pins as the interactive installer", which shows the duplication is maintained by hand.
- **Problem:**
  - A version bump has to be made in 3 files, and nothing checks that they agree.
  - On an existing host, `creates:` skips npm, so a new `command_center_codex_package` or a new Beads/Dolt pin is never applied.
  - docs/ansible-deployment.md:56 sells the variable as "Native Codex package selection". In practice it works only on the first run. That makes it a speculative option.
- **Lean alternative:**
  - Keep one source of truth, for example a small `"ccng": {"codex": "...", "beads": "...", "dolt": {"version":"2.2.0","sha256":{...}}}` block in package.json. The play already slurps package.json after checkout (:257) and before the tool tasks (:289+). The installer can read it with one `node -p`.
  - Either drop `command_center_codex_package`, or make upgrades real: compare `codex --version` / `bd version` with the pin instead of using `creates:`.
- **Features to preserve:** pinned, checksum-verified Dolt; no reinstall on repeat runs; existing Codex not replaced unexpectedly.
- **Estimated effect:** about 10 lines removed, 1 variable removed. Medium risk (upgrade semantics change).
- **Necessity of current code:** 4/10. **Criticality:** 5 (whether the play should ever upgrade Codex on an existing host is a product decision).

## 3. Existing-installation guard block (~120 lines) partly duplicates the installer's own refusal

- **Location:** ansible/deploy_command_center.yml:66-181. That is 9 tasks: getent, stat unit, assert, slurp unit, block (stat/assert/slurp/slurp), plus 2 large Jinja assert expressions (:133-161, :163-183).
- **Evidence:**
  - install.sh:68-78 already refuses an existing install directory that is not `command-center-ng` 2.x. The play's version check at :140 repeats that.
  - The asserts at :136-161 and :166-172 parse unit files and config with regex in Jinja: `regex_findall` on `Environment=`, `replace('%','%%') | to_json` string reconstruction, b64decode three times.
  - The lean decision (design_decisions_history.md:3771) dropped "path, unit and port guards" for disposable test VMs. These guards came back with d7e0fd3.
- **Problem:** this is the hardest code in the repo to read, and it guards a migration scenario that the documented target (fresh, disposable test VMs, docs/ansible-deployment.md:1-12, :14-20) does not have.
- **Lean alternative:**
  - Keep one guard for the system unit: stat it, slurp it, and assert it starts with `# Managed by ansible/deploy_command_center.yml.`.
  - Let install.sh refuse foreign or 1.x install directories. It already does, before any change.
  - Optionally assert that an existing `config.conf` has no foreign `beads_dir` (1 task).
  - Drop the per-variable Environment= regex reconstruction (:163-181). The unit is fully templated (:482), and the marker check proves the play owns it.
- **Features to preserve:** no takeover of a foreign or 1.x unit; no takeover of a 1.x installation (the installer covers this); no change to a foreign Beads routing.
- **Estimated effect:** about 90 to 100 lines removed. Medium risk.
- **Necessity of current code:** 4/10. **Criticality:** 7. User must decide: AGENTS.md:298-301 ("Preserve existing auth, native daemons, trackers ... unrelated units") is the basis for these guards, and the lean decision points the other way.

## 4. Codex boot-start: about 75 lines of guards for one optional oneshot unit

- **Location:** ansible/deploy_command_center.yml:341-441. Template: ansible/templates/codex-app-server-start.service.j2.
- **Evidence:**
  - There are 7 inspect/assert tasks (:345-412): parent-dir ownership, global unit conflicts in `/etc/systemd/user` and `/usr/lib/systemd/user`, and an exact 2-line header string match.
  - Only 3 tasks do the work: create the directory, apply the template, enable the unit.
  - The approving decision (design_decisions_history.md:4062-4097) asks for "one optional unit", "no stop command, restart policy ...". It does not ask for conflict scanning.
- **Problem:** about 75% of the feature is defensive code for a disposable VM account the play itself just created (:191).
- **Lean alternative:** use `ansible.builtin.file` (state=directory, `~/.config/systemd/user`, mode 0700), then `template`, then `systemd_service` (scope=user, enabled). If a header check is wanted, keep it as one slurp+assert. Also note that `Before=command-center-ng.service` (template :5) does nothing in the template's only consumer, because CCNG runs as a *system* unit (:482). The decision record itself says the ordering only applies when both units belong to the user manager.
- **Features to preserve:** optional (default false); enable without starting; no restart of native work.
- **Estimated effect:** about 55 to 60 lines removed. Low risk.
- **Necessity of current code:** 3/10. **Criticality:** 5.

## 5. install.sh embeds 8 Node.js heredocs; runtime-config reading repeated 5 times, quote helper 5 times

- **Location:**
  - Runtime-config reads: install.sh:45-59, :134-138, :170-174, :324-333; beads.sh:144-167 (all `import readRuntimeConfig`).
  - Quote helper `value => "'" + value.replaceAll(...)`: install.sh:243, :312, :330; beads.sh:76; installer/shell-path.mjs:10.
  - Other heredocs: install.sh:70-77, :197-235, :241-245, :310-322.
- **Evidence:** AGENTS.md:8 says "The installer must be a simple Linux shell script". The `--check` path goes sh → node → `spawnSync('sh', ... ccng_environment_report)` → sh (:44-60) only to build an environment.
- **Problem:** two languages are mixed in one file, the same logic is copied, and the result is hard to test. No test exercises these heredocs directly; they are only reachable by running the installer. This falls under policy section 5's "embedded code" analysis: these are embedded JS blocks with no documented justification link (except :162).
- **Lean alternative (pick one):**
  - **(a) Minimal, stays shell.** Add one subcommand to an existing module, for example `node server/runtime-config.mjs --get KEY CONFIG` and `--print-env CONFIG` (shell-quoted exports). Replace :134-138, :170-174, :324-333 and the :45-59 spawn chain with it (`eval "$(node ... --print-env ...)"`). Move the default config writer (:197-235) into the same module (`--init-config`). Roughly 60 lines removed, and the JS becomes unit-testable.
  - **(b) Larger.** Keep sh only for the bootstrap (platform plus Node/npm prerequisites, which have to run before Node exists), then `exec node installer/install.mjs`. This conflicts with the AGENTS.md "shell script" requirement and the "no silent tech switches" rule.
- **Features to preserve:** atomic swap with rollback; preserved etc/; refusal of symlinked or foreign config; quoted PATH output; `--check` is read-only.
- **Estimated effect:** (a) about 60 lines, low to medium risk. (b) is a restructure, medium to high risk.
- **Necessity of current code:** 4/10. **Criticality:** 7. User must decide (a) vs (b) vs keep; (b) touches an explicit AGENTS.md requirement.

## 6. Duplicated checks inside install.sh / installer/prerequisites.sh

- **Location / evidence:**
  - The package.json `name` check runs twice: install.sh:70-77 (name and 2.x) and again at :91-93 (name only), on the same directory.
  - `CCNG_SOURCE_DIR` is computed twice (:34, then :89 with realpath). The second value is the one that matters for the swap; the first is only used for sourcing.
  - The Codex-prefix colon/control-character validation appears 3 times: install.sh:30, :84; prerequisites.sh:74.
  - The Node ≥22.12 check is the same inline `node -e` 3 times: prerequisites.sh:47, :56, :149.
  - The required-tool list is spelled out 3 times: prerequisites.sh:33+36, :44, :145.
  - The etc/config.conf/certs symlink checks exist in sh (install.sh:121-129) and again in Node (:204-216, `privateDirectory` and the config `lstat`). The Node check runs on the copied tree; `cp -a` keeps links as links, so it catches the same cases.
- **Lean alternative:** keep one name+version check (:70-77), one prefix validation after realpath (:84), a `ccng_node_ok()` function, and a `CCNG_REQUIRED_TOOLS` variable. The sh symlink checks can go if failing after the build is acceptable; otherwise drop the Node ones.
- **Features to preserve:** all refusal cases and messages.
- **Estimated effect:** about 20 to 25 lines removed. Low risk.
- **Necessity of current code:** 2/10.

## 7. Legacy `~/.local/bin/command-center-ng` shortcut removal cannot trigger

- **Location:** install.sh:310-319.
- **Evidence:** the shortcut format (`exec node '<dir>/server/main.mjs'`) was last written by pre-0.48 installers (removed in 6877e20, 0.48.0, 2026-11-09). install.sh:75 refuses any non-2.x existing install, so a 2.x run cannot reach a directory that owns such a shortcut.
- **Lean alternative:** delete it. Keep only the PATH-export print (:320-321). That could be a plain `printf` using the shell-path.mjs output, which already prints `exportCommand` (shell-path.mjs:111).
- **Estimated effect:** about 10 to 12 lines removed. Low risk.
- **Necessity of current code:** 1/10.

## 8. Launcher generation stitched from 3 fragments

- **Location:** install.sh:236-255 (heredoc, then a Node quoting call, then a second heredoc).
- **Problem:** about 20 lines and an extra Node process just to embed one quoted path.
- **Lean alternative:** write the launcher in one Node call (it is already inside the config-writer heredoc's process if 5(a) is taken), or use one `printf` with a sh-quote function. Alternatively the launcher can derive the Codex bin at runtime from `etc/config.conf`, which removes the generated part entirely.
- **Estimated effect:** about 10 lines removed. Low risk.
- **Necessity of current code:** 3/10.

## 9. install.sh and the playbook overlap: two tool locations, prompts only via TTY, and a stdin workaround

- **Location:**
  - Playbook :289-313 installs codex, bd and dolt into `~/.local/bin`; :443-447 runs `bd init`.
  - Installer: prerequisites.sh:63-70 puts bd in `<install>/tools`; beads.sh:31-68 puts dolt in `<install>/tools/bin`; beads.sh:134 runs `bd init`.
  - Playbook :460-463 has the `stdin: "\n"` workaround (documented at docs/ansible-deployment.md:146-160).
- **Problem:**
  - `ccng_confirm` (prerequisites.sh:4) can only say yes on a TTY. The play therefore has to re-implement every installer prerequisite step and then call the installer with a fake stdin so it skips them.
  - The same tool ends up in different places depending on the install path (`~/.local/bin` vs `<install>/tools/bin`). Support docs then have to cover both cases.
  - `bd init` flags are duplicated (playbook :445 vs beads.sh:118, :127, :134).
- **Lean alternative (pick one):**
  - **(a)** Add an explicit `--yes` (non-interactive approval) flag to install.sh. The play then calls `install.sh --yes --workspace ...` and drops its npm/get_url/unarchive/bd-init tasks and the stdin trick. This loses the native `get_url` checksum task, though the installer also verifies sha256.
  - **(b)** Keep the play native (preferred under policy section 5) but share pins (finding 2) and the same tool directory, so both paths produce the same layout.

  The installer cannot call the play: it targets unprivileged local users without Ansible. The play calling the installer is already the case.
- **Features to preserve:** the interactive installer must not install without explicit confirmation (AGENTS.md:314-317); the play stays unattended.
- **Estimated effect:** (a) about 40 playbook lines removed, medium risk. (b) about 5 lines, low risk.
- **Necessity of current code:** 5/10. **Criticality:** 6 (approval-model change for (a)).

## 10. Frontend-only packages in `dependencies`; installation ships unused docs, history and sources

- **Location:** package.json:17-23; install.sh:187 and :193.
- **Evidence:**
  - `react`, `react-dom`, `react-markdown` and `remark-gfm` are imported only under src/ (41 files import react; none under server/: `grep -rln react server` is empty). Vite bundles them into dist/.
  - `npm prune --omit=dev` (:193) keeps them because they are listed as `dependencies`.
  - The tar list ships `README.md docs AGENTS.md design_decisions_history.md` (docs is 2.1 MB, mostly screenshots; the history file is 272 KB) plus `src/`. No server module reads them: `environment-instructions.mjs` reads a *shared* repo's AGENTS.md, and coordinator.mjs:770 walks up from the agent cwd, which is under the workspace, not the install directory.
- **Lean alternative:** move the 4 frontend packages to `devDependencies` so the build still has them and prune removes them. Drop docs, history and AGENTS.md from the tar list (keep README if wanted). Optionally `rm -rf src` after the build.
- **Features to preserve:** the build in staging still needs src, index.html, tsconfig and vite.config. The `--dev` mode (server/main.mjs:410) imports vite, a devDependency, so dev mode already works only in a source checkout. That is unchanged.
- **Estimated effect:** a few lines changed; smaller runtime node_modules and about 2.4 MB less per install. Low risk (verify that no server code imports react: confirmed above).
- **Necessity of current code:** 2/10.

## 11. installer/shell-path.mjs: 118 lines for a marked .bashrc block

- **Location:** installer/shell-path.mjs:17-104.
- **Evidence:** per-line byte parsing that preserves CRLF (:22-34), bigint stat comparisons of 8 fields twice (:20, :74, :95), gid chown, O_NONBLOCK/O_NOFOLLOW, and `link()` vs `rename()` branches.
- **Problem:** this is the TOCTOU-proof atomic-replacement level of care for appending about 8 lines to the user's own .bashrc, which only the same user can race.
- **Lean alternative:** read the file (refuse a symlink with lstat), replace or append the marker block, write a temp file in the same directory with the same mode, and rename. About 40 lines. Keep the malformed-marker refusal and the idempotent `case ":$PATH:"` block.
- **Features to preserve:** idempotent, marker-bounded block; other content untouched; failure prints the manual export.
- **Estimated effect:** about 60 to 70 lines removed. Low to medium risk.
- **Necessity of current code:** 4/10.

## 12. Small speculative or stale items

- **`replace('%','%%') | to_json` on every systemd value** (service template :10, :15-20, :24; codex template :10-15; playbook :150, :171). This guards against `%` in home paths. It is not wrong, but it is speculative and hard to read. Keep it only if account names with `%` are in scope. About 0 lines, readability gain. Necessity 3/10.
- **vite.config.mjs:4:** `build: { outDir: 'dist' }` is Vite's default; `defineConfig({ plugins: [react()] })` does the same.
- **README.md:804:** the acceptance example uses `--expected-version 1.47.5`, but this is the 2.x line.
- **scripts/verify-claude-handback.mjs:28-29:** the timezone is hardcoded to `Europe/Vienna` in public code; use the local timezone or ISO UTC. The script is not shipped (not in the install.sh:187 tar list), not referenced by tests, and only documented in README. It is a manual, billable acceptance tool, so keep it but treat it as dev tooling. Necessity 5/10.
- **AGENTS.md drift:**
  - AGENTS.md:298 says the play "reuses an existing unprivileged account and signed-in Codex/Beads setup", but the play creates the account (:191) and installs the tools.
  - AGENTS.md:322-323 says the play "enables the native custom state", but no such task exists; the lean decision dropped "Beads custom states" (design_decisions_history.md:3772).
- **Playbook :494-499:** `daemon_reload: true` on "Enable and start" repeats the handler's reload. It is harmless.

## Docs overlap (brief)

- README "Protect access before first start" (README:233) and docs/installation.md:225 have the same heading and topic.
- The Codex PATH and Beads/Dolt sections appear in both docs/rhel9-prerequisites.md (:147-223) and docs/installation.md (:161-203, :316-338, :874-926).
- README:405-854 (about 450 lines) is deployed-verification recipes for developers. Move it to a docs/testing or verification page and keep README for users.

## Embedded / helper code inventory (policy section 5)

| Location | Caller | Purpose | Disposition |
|---|---|---|---|
| install.sh:45-59 (Node, spawns sh) | `--check` | env for report | simplify (finding 5a) |
| install.sh:70-77, :92, :112, :114, :294 (Node `-e`) | install/update | package.json name/version | consolidate (6) |
| install.sh:134-138, :170-174, :324-333; beads.sh:144-167 | install | read runtime config | consolidate into one CLI (5a) |
| install.sh:197-235 | install | default config.conf + private dirs | move to module (5a) |
| install.sh:241-245 | install | quote Codex bin into launcher | simplify (8) |
| install.sh:310-322 | install | legacy shortcut removal + PATH print | remove legacy part (7) |
| beads.sh:28 (Node `-e`) | beads setup | detect explicit Beads env | retain (a short `env \| grep -E` would also work) |
| beads.sh:74-85 | later-setup guidance | quoted commands | retain / reuse shared quote |
| installer/shell-path.mjs | install.sh:276 | .bashrc PATH block | simplify (11) |
| playbook :443-447 `shell` (unset, umask, exec bd init) | play | fresh tracker | retain: needs `unset`+`umask`; justification at docs/ansible-deployment.md (Beads section) |
| playbook :199-202 `command` loginctl `creates:` | play | linger | retain (no builtin module) |
| playbook :289-296 `command` npm `creates:` | play | Codex/bd | retain (community.general.npm is not certified); fix upgrade semantics (2) |
| playbook :456-466 `command` install.sh | play | build | retain (single build path, recorded decision) |

## Checked and fine

- No committed `dist/` (`git ls-files dist` → 0), and `.gitignore` excludes it.
- Every runtime dependency is imported: `ws` (server/rpc.mjs:4) is needed because Node's built-in WebSocket cannot use `ws+unix://` sockets; `yaml` (server/approval-policy.mjs:5); claude-agent-sdk is lazy-loaded (server/claude.mjs:159). The devDependencies are all used by the build.
- `collections/requirements.yml` is the AAP project-sync pin for the single certified collection `redhat.rhel_system_roles` (firewall role). The root-level location is correct.
- Native, idempotent Ansible where it counts: `get_url` with checksum, `unarchive` with `creates`, `git` with `force: false`, `template` with notify, a `restarted` handler plus `state: started` on the main task, auth.json `force: false` + `no_log`, the health check `until` on version, and the final checks with `failed_when: false`, used honestly as warnings.
- install.sh atomic stage → swap → rollback (:148-151, :263-267) is sound. It refuses root, preserves etc/, and fast-forwards only on `--update`.
- etc/approval-policy-template.yml is small, and the active `etc/approval-policy.yml` is gitignored and preserved.
- The example vars and inventory contain only placeholders (RFC 5737 / example.com). There are no secrets in the reviewed files.
