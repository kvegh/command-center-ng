"""Exercise the deployment check with synthetic CLI event streams and no API access."""

import json
from pathlib import Path
import runpy
import unittest


checker = runpy.run_path(str(Path(__file__).parents[1] / "ansible/files/check_aap_clients.py"))
verify = checker["verify"]
JOB = {"id": 13, "name": "Example inventory check"}
ARGS = {"page": "1", "page_size": "1", "order_by": "-id"}
CONTENT = [{"type": "text", "text": json.dumps({"results": [JOB]})}]


def transcript(events):
    return "\n".join(map(json.dumps, events))


def claude():
    request = {"type": "tool_use", "name": "mcp__aap-mcp__jobs_list", "id": "request", "input": ARGS}
    response = {"type": "tool_result", "tool_use_id": "request", "content": CONTENT}
    return [
        {"type": "assistant", "message": {"content": [request]}},
        {"type": "user", "message": {"content": [response]}},
        {"type": "result", "is_error": False, "result": json.dumps(JOB)},
    ]


def codex():
    call = {"type": "mcp_tool_call", "server": "aap-mcp", "tool": "jobs_list",
            "arguments": ARGS, "status": "completed", "result": {"content": CONTENT}}
    return [
        {"type": "item.completed", "item": call},
        {"type": "item.completed", "item": {"type": "agent_message", "text": json.dumps(JOB)}},
        {"type": "turn.completed"},
    ]


class ClientChecks(unittest.TestCase):
    def test_clients_need_a_real_call_and_a_matching_reply(self):
        for client, events in (("claude", claude()), ("codex", codex())):
            with self.subTest(client=client):
                self.assertEqual(verify(client, transcript(events)), JOB["id"])
                with self.assertRaises((ValueError, KeyError)):
                    verify(client, transcript(events[1:]))
                with self.assertRaises(ValueError):
                    verify(client, transcript(events).replace("Example inventory check", "Other job", 1))

    def test_claude_authentication_failure_or_wrong_call_id(self):
        events = claude()
        events[2]["is_error"] = True
        with self.assertRaises(ValueError):
            verify("claude", transcript(events))
        events = claude()
        events[1]["message"]["content"][0]["tool_use_id"] = "unrelated"
        with self.assertRaises(KeyError):
            verify("claude", transcript(events))

    def test_codex_refusal_even_when_exit_code_is_zero(self):
        for change in ({"status": "failed", "error": {"message": "approval required"}},
                       {"server": "other"}, {"tool": "jobs_retrieve"},
                       {"arguments": dict(ARGS, order_by="id")},
                       {"arguments": dict(ARGS, page_size="2")},
                       {"result": {"isError": True, "content": CONTENT}}):
            events = codex()
            events[0]["item"].update(change)
            with self.subTest(change=change), self.assertRaises(ValueError):
                verify("codex", transcript(events))

    def test_only_the_codex_preview_notice_is_nonfatal(self):
        events = codex()
        notice = {"type": "error", "message": "Under-development features enabled: example"}
        events.insert(0, {"type": "item.completed", "item": notice})
        self.assertEqual(verify("codex", transcript(events)), JOB["id"])
        notice["message"] = "Google authentication failed"
        with self.assertRaises(ValueError):
            verify("codex", transcript(events))

    def test_reject_other_tools(self):
        events = codex()
        events.insert(1, {"type": "item.completed", "item": {"type": "command_execution"}})
        with self.assertRaises(ValueError):
            verify("codex", transcript(events))

    def test_scoped_codex_grant(self):
        command = checker["COMMANDS"]["codex"]
        self.assertIn('mcp_servers.aap-mcp.enabled_tools=["jobs_list"]', command)
        self.assertEqual([arg for arg in command if "approval_mode" in arg],
                         ['mcp_servers.aap-mcp.tools.jobs_list.approval_mode="approve"'])
