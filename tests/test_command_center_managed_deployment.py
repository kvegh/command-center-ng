"""Check the managed deployment contract without targeting a real installation.

The CCNG directory initializer is executed twice in owned temporary data. Other
checks inspect deployment order and render the actual shipped templates. These
checks do not establish Ansible/AAP execution or a real provider login.
"""

import base64
import json
import re
import os
import pty
import signal
import sys
from pathlib import Path
import subprocess
import tempfile
import unittest

from jinja2 import Environment, StrictUndefined
import yaml


ROOT = Path(__file__).resolve().parents[1]
PLAY = yaml.safe_load((ROOT / "ansible/deploy_command_center.yml").read_text())[0]
OWNER = next(task for task in PLAY["tasks"] if task["name"] ==
             "Install and configure CCNG as the application account")


def named(tasks, name):
    return next(task for task in tasks if task["name"] == name)


def walk(tasks):
    for task in tasks:
        yield task
        yield from walk(task.get("block", []))


class ManagedDeploymentTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="ccng-managed-deployment-")
        self.addCleanup(temporary.cleanup)
        self.work = Path(temporary.name)
        self.home = self.work / "account home%h"
        self.home.mkdir(mode=0o700)
        root = self.home / "ccng-wd"
        self.variables = {
            "ccng_home": str(self.home), "ccng_workspace_root": str(root),
            "ccng_project_dir": str(root / "projects"),
            "ccng_codex_home": str(root / "codex"),
            "ccng_beads_dir": str(root / ".beads"),
            "ccng_source_dir": str(ROOT), "ccng_install_dir": str(self.home / "commandcenter-ng"),
            "ccng_account": {"uid": os.getuid()}, "ccng_user": "example-agent",
            "ccng_path": str(self.home / ".local/bin") + ":/usr/bin:/bin",
            "ccng_bind_address": "127.0.0.1", "ccng_port": 4242,
            "command_center_public_origin": "https://ccng.example.invalid",
        }
        self.engine = Environment(undefined=StrictUndefined)
        self.engine.filters["to_json"] = json.dumps

    def render(self, value):
        return self.engine.from_string(value).render(self.variables)

    def initialize(self):
        task = named(OWNER["block"], "Let CCNG initialize its managed workspace")
        args = [self.render(value) for value in task["ansible.builtin.command"]["argv"]]
        result = subprocess.run(args, cwd=ROOT, capture_output=True, text=True,
                                timeout=10, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)

    def installer_confirmation_fixture(self):
        # Only the shipped confirmation function runs: no installer prerequisites,
        # providers, services or tracker operations. See the deployment doc's
        # unattended-installer-input section for why the native PTY matters.
        fixture = self.work / "confirmation.sh"
        fixture.write_text(
            '. "$1"\nCCNG_CHECK_ONLY=0\n'
            'if [ -t 0 ]; then echo fixture-stdin:tty; else echo fixture-stdin:pipe; fi\n'
            'if ccng_confirm "Fixture optional sign-in?"; then echo login > "$2"; fi\n'
            'echo fixture-complete\n')
        marker = self.work / "synthetic-login"
        return ["sh", str(fixture), str(ROOT / "installer/prerequisites.sh"), str(marker)], marker

    def run_with_terminal_stdin(self, argv, reply=None):
        master, slave = pty.openpty()
        try:
            process = subprocess.Popen(argv, stdin=slave, stdout=subprocess.PIPE,
                                       stderr=subprocess.PIPE, text=True, start_new_session=True)
            try:
                if reply is not None:
                    os.write(master, reply)
                stdout, stderr = process.communicate(timeout=10)
            except subprocess.TimeoutExpired:
                # This session contains only this test's synthetic local fixture.
                os.killpg(process.pid, signal.SIGKILL)
                process.communicate()
                self.fail("Synthetic installer waited for terminal input")
            self.assertEqual(process.returncode, 0, stderr)
            return stdout
        finally:
            os.close(slave)
            os.close(master)

    def test_unattended_installer_uses_a_pipe_even_with_inherited_terminal(self):
        args, marker = self.installer_confirmation_fixture()
        task = named(OWNER["block"], "Build and install the app with its installer")
        command = dict(task["ansible.builtin.command"], argv=args, chdir=str(self.work))
        # Run the installed native module under a PTY, including run_command's
        # actual stdin handling. Reimplementing it would miss the falsey-empty
        # input that can leave stdin inherited from SSH.
        runner = ("import os, runpy; assert os.isatty(0); "
                  "runpy.run_module('ansible.modules.command', run_name='__main__')")
        # Use native module debug arguments, including its runtime's serialization
        # profile, rather than populate private module-bootstrap globals.
        result = json.loads(self.run_with_terminal_stdin(
            [sys.executable, "-c", runner, json.dumps({"ANSIBLE_MODULE_ARGS": command})]))
        self.assertEqual(result["rc"], 0, result)
        self.assertIn("fixture-stdin:pipe", result["stdout"])
        self.assertIn("fixture-complete", result["stdout"])
        self.assertNotIn("Fixture optional sign-in?", result["stdout"])
        self.assertFalse(marker.exists(), "Unattended installation must not select login")

    def test_interactive_confirmation_still_requires_the_terminal_answer(self):
        args, marker = self.installer_confirmation_fixture()
        for reply, approved in ((b"n\n", False), (b"y\n", True)):
            with self.subTest(reply=reply):
                output = self.run_with_terminal_stdin(args, reply)
                self.assertIn("fixture-stdin:tty", output)
                self.assertIn("Fixture optional sign-in?", output)
                self.assertIn("fixture-complete", output)
                self.assertEqual(marker.exists(), approved)

    def test_application_initialization_creates_layout_once_and_preserves_profile(self):
        before = dict(os.environ)
        result = self.initialize()
        self.assertTrue(result["changed"])
        for name in ("codex", "claude", "mistral", "gemini", "projects"):
            path = Path(result[name])
            self.assertTrue(path.is_dir())
            self.assertEqual(path.stat().st_mode & 0o777, 0o700)
        settings = Path(result["codex"]) / "config.toml"
        settings.write_text("# synthetic preserved state\n")
        settings.chmod(0o640)
        repeated = self.initialize()
        self.assertFalse(repeated["changed"])
        self.assertEqual(settings.read_text(), "# synthetic preserved state\n")
        self.assertEqual(settings.stat().st_mode & 0o777, 0o640)
        self.assertEqual(dict(os.environ), before)
        self.assertFalse((self.home / ".codex").exists())
        self.assertFalse((self.home / ".claude").exists())

    def test_layout_exists_before_native_profile_commands_and_authentication_restore(self):
        names = [task["name"] for task in OWNER["block"]]
        initialize = names.index("Let CCNG initialize its managed workspace")
        for name in ("Install the Codex and Beads CLIs", "Restore the saved Codex login",
                     "Read the Codex daemon state", "Start the Codex daemon",
                     "Initialize the Beads tracker of the workspace", "Build and install the app with its installer"):
            self.assertLess(initialize, names.index(name))
        env = OWNER["environment"]
        self.assertEqual(self.render(env["HOME"]), str(self.home))
        self.assertEqual(self.render(env["CODEX_HOME"]), self.variables["ccng_codex_home"])
        self.assertEqual(self.render(env["BEADS_DIR"]), self.variables["ccng_beads_dir"])
        restore = named(OWNER["block"], "Restore the saved Codex login")
        self.assertFalse(restore["ansible.builtin.copy"]["force"])
        self.assertTrue(restore["no_log"])
        self.assertEqual(self.render(restore["ansible.builtin.copy"]["dest"]),
                         self.variables["ccng_codex_home"] + "/auth.json")

    def test_ansible_does_not_create_the_managed_provider_or_project_directories(self):
        for task in walk(PLAY["tasks"]):
            module = task.get("ansible.builtin.file", {})
            if module.get("state") != "directory":
                continue
            loop = task.get("loop", [])
            values = [module.get("path", "")] + (loop if isinstance(loop, list) else [loop])
            for value in values:
                self.assertNotIn("ccng_workspace_root", value)
                self.assertNotIn("ccng_project_dir", value)
                self.assertNotIn("ccng_codex_home", value)
                self.assertNotIn("/.codex", value)
        init = named(OWNER["block"], "Let CCNG initialize its managed workspace")
        self.assertEqual(init["changed_when"], "(ccng_layout.stdout | from_json).changed | bool")

    def test_legacy_boundary_is_checked_before_mutating_host_tasks(self):
        names = [task["name"] for task in PLAY["tasks"]]
        gate = names.index("Preserve legacy and unrelated installations before deployment")
        self.assertLess(gate, names.index("Install the packages CCNG needs"))
        self.assertLess(gate, names.index("Create the application account if it is missing"))
        condition = named(PLAY["tasks"], names[gate])["ansible.builtin.assert"]["that"][0]
        self.assertIn("ccng_existing_service.stat.exists", condition)
        self.assertIn("ccng_existing_package", condition)
        self.assertIn("workspace_root", condition)
        self.assertIn("^2[.]", condition)
        self.assertTrue(PLAY["no_log"])

    def test_existing_installation_policy_allows_only_same_managed_2x_layout(self):
        task = named(PLAY["tasks"], "Preserve legacy and unrelated installations before deployment")
        conditions = task["ansible.builtin.assert"]["that"]
        engine = Environment(undefined=StrictUndefined)
        engine.filters["b64decode"] = lambda value: base64.b64decode(value).decode()
        engine.filters["from_json"] = json.loads
        engine.filters["regex_escape"] = re.escape
        engine.filters["regex_findall"] = lambda value, expression: re.findall(expression, value)
        engine.filters["to_json"] = json.dumps
        engine.tests["match"] = lambda value, expression: re.match(expression, value) is not None
        engine.tests["search"] = lambda value, expression: re.search(expression, value) is not None
        evaluate = [engine.compile_expression(value) for value in conditions]
        encode = lambda value: {"content": base64.b64encode(value.encode()).decode()} if value is not None else {}
        for name, service, version, config, allowed in [
            ("fresh", False, None, None, True),
            ("foreign service", True, None, None, False),
            ("stable1x", True, "1.53.0", "connection_type: http\n", False),
            ("unconfigured2x", True, "2.0.0", "connection_type: http\n", False),
            ("different profile root", True, "2.0.0", "workspace_root: /other/root\n", False),
            ("managed2x", True, "2.0.0", "workspace_root: " + self.variables["ccng_workspace_root"] + "\n", True),
        ]:
            with self.subTest(name=name):
                values = {
                    "ccng_user": "example-agent",
                    "ccng_existing_service": {"stat": {"exists": service}},
                    "ccng_existing_service_content": encode(
                        "# Managed by ansible/deploy_command_center.yml.\n"
                        "User=example-agent\nExecStart=/bin/sh " + json.dumps(
                            (str(self.home) + "/commandcenter-ng/command-center-ng").replace("%", "%%")) + "\n"),
                    "ccng_existing_package": encode(json.dumps({"version": version}) if version else None),
                    "ccng_existing_config": encode(config),
                    "ccng_existing_account": {"ansible_facts": {"getent_passwd": {
                        "example-agent": ["x", "1000", "1000", "", str(self.home), "/bin/sh"]}}},
                }
                self.assertEqual(all(condition(**values) for condition in evaluate), allowed)
                if name == "managed2x":
                    values["ccng_existing_service_content"] = encode(
                        "# Managed by ansible/deploy_command_center.yml.\nUser=another-account\n"
                        "ExecStart=/bin/sh /another/install/command-center-ng\n")
                    self.assertFalse(all(condition(**values) for condition in evaluate))
                    # Even a correctly managed service cannot authorize changing
                    # an established tracker or silently dropping duplicate keys.
                    values["ccng_existing_service"]["stat"]["exists"] = False
                    for selection, expected in (
                        ("beads_dir: " + self.variables["ccng_beads_dir"] + "\n", True),
                        ("beads_dir: /another/tracker/.beads\n", False),
                        ("beads_dir: " + self.variables["ccng_beads_dir"] + "\n" +
                         "beads_dir: " + self.variables["ccng_beads_dir"] + "\n", False),
                    ):
                        values["ccng_existing_config"] = encode(config + selection)
                        self.assertEqual(all(condition(**values) for condition in evaluate), expected)

    def test_existing_service_cannot_repoint_profiles_or_tracker_during_repeat_deployment(self):
        task = named(PLAY["tasks"], "Preserve the service-selected native profiles and tracker")
        names = [entry["name"] for entry in PLAY["tasks"]]
        self.assertLess(names.index(task["name"]), names.index("Install the packages CCNG needs"))
        engine = Environment(undefined=StrictUndefined)
        engine.filters["b64decode"] = lambda value: base64.b64decode(value).decode()
        engine.filters["regex_findall"] = lambda value, expression: re.findall(expression, value)
        engine.filters["to_json"] = json.dumps
        engine.tests["search"] = lambda value, expression: re.search(expression, value) is not None
        conditions = [engine.compile_expression(value) for value in task["ansible.builtin.assert"]["that"]]
        service = self.render((ROOT / "ansible/templates/command-center-ng.service.j2").read_text())
        values = {"ccng_existing_account": {"ansible_facts": {"getent_passwd": {
            "example-agent": ["x", "1000", "1000", "", str(self.home), "/bin/sh"]}}},
            "ccng_user": "example-agent"}
        for item in task["loop"]:
            with self.subTest(key=item["key"]):
                values["item"] = item
                line = "Environment=" + json.dumps(item["key"] + "=" +
                    (self.variables["ccng_workspace_root"] + "/" + item["leaf"]).replace("%", "%%"))
                for contents, expected in (
                    (service, True),
                    (service.replace(line, "Environment=" + json.dumps(item["key"] + "=/other/profile")), False),
                    (service + "\n" + line + "\n", False),
                    (service + "\nEnvironmentFile=/other/environment\n", False),
                    (service + "\n  EnvironmentFile = /other/environment\n", False),
                    (service + "\n Environment = " + json.dumps(item["key"] + "=/other/profile") + "\n", False),
                ):
                    values["ccng_existing_service_content"] = {
                        "content": base64.b64encode(contents.encode()).decode()}
                    self.assertEqual(all(condition(**values) for condition in conditions), expected)

    def test_service_and_boot_templates_agree_on_profile_and_tracker_selection(self):
        service = self.render((ROOT / "ansible/templates/command-center-ng.service.j2").read_text())
        boot = self.render((ROOT / "ansible/templates/codex-app-server-start.service.j2").read_text())
        for key in ("CODEX_HOME", "BEADS_DIR"):
            path = self.variables["ccng_codex_home" if key == "CODEX_HOME" else "ccng_beads_dir"]
            expected = "Environment=" + json.dumps(key + "=" + path.replace("%", "%%"))
            self.assertIn(expected, service)
            self.assertIn(expected, boot)
        self.assertIn("WorkingDirectory=" + self.variables["ccng_project_dir"].replace("%", "%%"), service)
        self.assertNotIn('Environment="HOME=', service)
        for key, leaf in (("CLAUDE_CONFIG_DIR", "claude"), ("VIBE_HOME", "mistral"),
                          ("GEMINI_CLI_HOME", "gemini")):
            self.assertIn("Environment=" + json.dumps(key + "=" +
                          (self.variables["ccng_workspace_root"] + "/" + leaf).replace("%", "%%")), service)
        config = self.render((ROOT / "ansible/templates/command-center-ng.conf.j2").read_text())
        self.assertIn("workspace_root: " + self.variables["ccng_workspace_root"], config)
        self.assertIn("beads_dir: " + self.variables["ccng_beads_dir"], config)
        self.assertNotIn("auth.json", config)

    def test_optional_shared_instruction_setting_reaches_the_runtime_parser(self):
        template = (ROOT / "ansible/templates/command-center-ng.conf.j2").read_text()
        for path, expected in (
            (None, None),
            ("/example/shared rules/AGENTS #1.md", "/example/shared rules/AGENTS #1.md"),
            ("shared rules/AGENTS #1.md", "/example/install/etc/shared rules/AGENTS #1.md"),
        ):
            with self.subTest(path=path):
                values = dict(self.variables)
                if path is not None:
                    values["command_center_shared_instructions_file"] = path
                rendered = self.engine.from_string(template).render(values)
                # Exercise the native parser, not a mock; see
                # docs/ansible-deployment.md#local-verification-and-remaining-gaps.
                result = subprocess.run(
                    ["node", "--input-type=module", "-e",
                     "import {readFileSync} from 'node:fs';"
                     "import {parseRuntimeConfig} from './server/runtime-config.mjs';"
                     "console.log(JSON.stringify(parseRuntimeConfig("
                     "readFileSync(0,'utf8'),'/example/install/etc')));"],
                    cwd=ROOT, input=rendered, capture_output=True, text=True,
                    timeout=10, check=False)
                self.assertEqual(result.returncode, 0, result.stderr)
                parsed = json.loads(result.stdout)
                self.assertEqual(parsed.get("sharedInstructionsFile"), expected)
                if path is None:
                    self.assertNotIn("shared_instructions_file:", rendered)
                else:
                    self.assertIn("shared_instructions_file: " + path, rendered)

    def test_shared_instruction_path_is_checked_before_host_changes(self):
        name = "Validate the optional shared-instruction path"
        task = named(PLAY["tasks"], name)
        names = [entry["name"] for entry in PLAY["tasks"]]
        self.assertLess(names.index(name), names.index("Install the packages CCNG needs"))
        self.assertEqual(task["when"], "command_center_shared_instructions_file is defined")
        engine = Environment(undefined=StrictUndefined)
        engine.tests["search"] = lambda value, expression: re.search(expression, value) is not None
        conditions = [engine.compile_expression(value)
                      for value in task["ansible.builtin.assert"]["that"]]
        for value, expected in (
            ("/example/shared/AGENTS.md", True),
            ("shared rules/AGENTS #1.md", True),
            (None, False), (False, False), ([], False),
            ("", False), ("  ", False), ("~/AGENTS.md", False),
            (" /example/AGENTS.md\nhost: 0.0.0.0", False),
            ("/example/AGENTS.md\rhost: 0.0.0.0", False),
            ("/example/rules\x00.md", False), ("/example/rules\t.md", False),
        ):
            with self.subTest(value=value):
                self.assertEqual(all(condition(command_center_shared_instructions_file=value)
                                     for condition in conditions), expected)

    def test_shared_tracker_and_installer_use_the_workspace_root_not_a_provider_or_project(self):
        task = named(OWNER["block"], "Initialize the Beads tracker of the workspace")
        command = task["ansible.builtin.shell"]
        self.assertIn("unset BEADS_DIR", command["cmd"])
        self.assertEqual(self.render(command["chdir"]), self.variables["ccng_workspace_root"])
        self.assertEqual(self.render(command["creates"]), self.variables["ccng_beads_dir"])
        install = named(OWNER["block"], "Build and install the app with its installer")
        args = [self.render(value) for value in install["ansible.builtin.command"]["argv"]]
        self.assertEqual(args[-2:], ["--workspace", self.variables["ccng_workspace_root"]])
        self.assertEqual(PLAY["vars"]["ccng_revision"], "{{ command_center_revision | default('main') }}")
        version_gate = named(OWNER["block"], "Require the selected application to be a 2.x development build")
        self.assertIn("^2[.]", version_gate["ansible.builtin.assert"]["that"][0])


if __name__ == "__main__":
    unittest.main()
