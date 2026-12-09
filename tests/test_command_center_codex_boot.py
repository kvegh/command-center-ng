"""Exercise native Ansible boot registration only in disposable localhost fixtures.

Fake systemctl records enable/reload operations and fails on daemon lifecycle
commands. The production deployment is parsed, never run against this host.
Unit syntax is checked separately with the host systemd-analyze tool.
"""

import copy
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import yaml


ROOT = Path(__file__).resolve().parents[1]
PLAY = yaml.safe_load((ROOT / "ansible/deploy_command_center.yml").read_text())[0]


class CodexBootDeploymentTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="ccng-codex-boot-test-")
        self.addCleanup(temporary.cleanup)
        self.work = Path(temporary.name)
        self.home = self.work / "owner home%h"
        native = self.home / ".codex"
        native.mkdir(parents=True)
        self.preserved = {"config.toml": "preserve native configuration\n",
                          "auth.json": "synthetic unchanged login\n"}
        for name, value in self.preserved.items():
            (native / name).write_text(value)
        self.bin = self.work / "manager-bin"
        self.bin.mkdir()
        native_bin = self.home / ".local/bin"
        native_bin.mkdir(parents=True)
        self.calls = self.work / "manager-calls"
        self.enabled = self.work / "enabled"
        systemctl = self.bin / "systemctl"
        systemctl.write_text('''#!/bin/sh
set -eu
printf '%s\\n' "$*" >> "$CCNG_FIXTURE_CALLS"
[ "${1:-}" != --user ] || shift
case "$1" in
  show) printf 'LoadState=loaded\\nActiveState=inactive\\n' ;;
  is-enabled) if [ -f "$CCNG_FIXTURE_ENABLED" ]; then echo enabled
              else echo disabled; exit 1; fi ;;
  enable) touch "$CCNG_FIXTURE_ENABLED" ;;
  daemon-reload) : ;;
  *) echo 'Fixture refuses daemon lifecycle changes' >&2; exit 97 ;;
esac
''')
        systemctl.chmod(0o755)
        codex = native_bin / "codex"
        codex.write_text("#!/bin/sh\necho 'Fixture Codex must not be executed' >&2\nexit 98\n")
        codex.chmod(0o755)
        self.variables = {
            "ccng_home": str(self.home), "ccng_account": {"uid": os.getuid()},
            "ccng_codex_home": str(self.home / "ccng-wd/codex"),
            "ccng_beads_dir": str(self.home / "ccng-wd/.beads"),
            "ccng_path": f"{self.bin}:{native_bin}:/usr/bin:/bin",
            "command_center_codex_boot_start": True,
        }
        self.environment = {
            "PATH": self.variables["ccng_path"], "CCNG_FIXTURE_CALLS": str(self.calls),
            "CCNG_FIXTURE_ENABLED": str(self.enabled),
        }

    def production_boot_block(self):
        owner = next(task for task in PLAY["tasks"] if task["name"] ==
                     "Install and configure CCNG as the application account")
        block = copy.deepcopy(next(task for task in owner["block"] if task["name"] ==
                                   "Configure optional Codex startup after reboot"))
        for task in block["block"]:
            if task["name"] == "Inspect system-wide user-unit conflicts":
                task["loop"] = [str(self.work / "global-etc.service"),
                                str(self.work / "global-lib.service")]
            if "ansible.builtin.template" in task:
                task["ansible.builtin.template"]["src"] = str(
                    ROOT / "ansible/templates/codex-app-server-start.service.j2")
        return block

    def run_tasks(self, tasks, variables=None, success=True):
        fixture = self.work / "fixture.yml"
        fixture.write_text(yaml.safe_dump([{
            "name": "Validate isolated native boot registration",
            "hosts": "all", "gather_facts": False, "become": False,
            "no_log": True, "vars": variables or self.variables,
            "environment": self.environment, "tasks": tasks,
        }], sort_keys=False))
        fixture.chmod(0o600)
        environment = dict(os.environ)
        environment.update({
            "ANSIBLE_HOME": str(self.work / "ansible-home"),
            "ANSIBLE_LOCAL_TEMP": str(self.work / "local-tmp"),
            "ANSIBLE_REMOTE_TEMP": str(self.work / "remote-tmp"),
            "ANSIBLE_NOCOLOR": "1",
        })
        result = subprocess.run([
            "ansible-playbook", "-i", "localhost,", "--connection", "local",
            "-e", f"ansible_python_interpreter={sys.executable}", str(fixture),
        ], env=environment, capture_output=True, text=True, timeout=90, check=False)
        self.assertEqual(result.returncode == 0, success, result.stdout + result.stderr)
        return result

    def test_opt_out_preserves_existing_profile_and_does_not_contact_manager(self):
        self.run_tasks([self.production_boot_block()], {
            **self.variables, "command_center_codex_boot_start": False})
        self.assertFalse((self.home / ".config/systemd/user").exists())
        self.assertFalse(self.calls.exists())
        self.assert_profile_preserved()

    def test_registration_is_idempotent_and_never_starts_native_work(self):
        block = self.production_boot_block()
        self.run_tasks([block])
        unit = self.home / ".config/systemd/user/codex-app-server-start.service"
        before = unit.read_bytes()
        repeated = self.run_tasks([block])
        self.assertRegex(repeated.stdout, r"changed=0\b")
        self.assertEqual(unit.read_bytes(), before)
        self.assertEqual(unit.stat().st_mode & 0o777, 0o600)
        calls = self.calls.read_text().splitlines()
        self.assertEqual(calls.count("--user enable codex-app-server-start.service"), 1)
        self.assertEqual(calls.count("--user daemon-reload"), 1)
        self.assertFalse(any(f" {action} " in f" {line} "
                             for action in ("start", "restart", "stop") for line in calls))
        self.assert_profile_preserved()

    def test_foreign_or_linked_unit_is_preserved_without_manager_changes(self):
        unit = self.home / ".config/systemd/user/codex-app-server-start.service"
        unit.parent.mkdir(parents=True)
        original = "[Service]\nExecStart=/usr/bin/false\n"
        target = self.work / "unrelated.service"
        target.write_text(original)
        for linked in (False, True):
            with self.subTest(linked=linked):
                if unit.exists() or unit.is_symlink():
                    unit.unlink()
                if linked:
                    unit.symlink_to(target)
                else:
                    unit.write_text(original)
                self.run_tasks([self.production_boot_block()], success=False)
                self.assertEqual(unit.read_text(), original)
                self.assertEqual(unit.is_symlink(), linked)
                self.assertFalse(self.calls.exists())
                self.assert_profile_preserved()

    def test_linked_parent_is_preserved_and_existing_directory_modes_do_not_change(self):
        outside = self.work / "unrelated-config"
        outside.mkdir(mode=0o755)
        link = self.home / ".config"
        link.symlink_to(outside, target_is_directory=True)
        self.run_tasks([self.production_boot_block()], success=False)
        self.assertTrue(link.is_symlink())
        self.assertEqual(list(outside.iterdir()), [])
        self.assertEqual(outside.stat().st_mode & 0o777, 0o755)
        self.assertFalse(self.calls.exists())
        link.unlink()
        unit_directory = self.home / ".config/systemd/user"
        unit_directory.mkdir(parents=True, mode=0o750)
        original_modes = {path: path.stat().st_mode & 0o777
                          for path in (self.home / ".config", unit_directory.parent, unit_directory)}
        self.run_tasks([self.production_boot_block()])
        self.assertEqual({path: path.stat().st_mode & 0o777 for path in original_modes},
                         original_modes)
        self.assert_profile_preserved()

    def test_global_user_unit_is_not_shadowed(self):
        global_unit = self.work / "global-etc.service"
        original = "[Service]\nExecStart=/usr/bin/false\n"
        global_unit.write_text(original)
        self.run_tasks([self.production_boot_block()], success=False)
        self.assertEqual(global_unit.read_text(), original)
        self.assertFalse((self.home / ".config/systemd/user").exists())
        self.assertFalse(self.calls.exists())
        self.assert_profile_preserved()

    def test_non_boolean_selection_is_rejected_by_existing_preflight(self):
        preflight = copy.deepcopy(PLAY["tasks"][0])
        variables = {
            **self.variables, "command_center_codex_boot_start": "true",
            "ansible_facts": {"distribution": "RedHat", "distribution_major_version": "9",
                              "architecture": "x86_64"},
            "ccng_dolt": {"x86_64": {}}, "ccng_bind_address": "127.0.0.1",
            "command_center_user": "example-agent", "command_center_revision": "selected-ref",
            "command_center_public_origin": "https://ccng.example.invalid",
        }
        self.run_tasks([preflight, self.production_boot_block()], variables, success=False)
        self.assertFalse(self.calls.exists())
        self.assertFalse((self.home / ".config/systemd/user").exists())

    def assert_profile_preserved(self):
        for name, value in self.preserved.items():
            self.assertEqual((self.home / ".codex" / name).read_text(), value)


if __name__ == "__main__":
    unittest.main()
