"""The Claude path of the budget AI: stream-json parsing (ai/claude_cli.py),
the MCP tool server, the Claude agent (agent._answer_claude) and the
narrate() fallback. The CLI is never run — claude_cli.run is scripted."""
import json

import pytest

from ai import claude_cli
from tests.test_budget_ai_agent import _fmt, _seed, env  # noqa: F401 (fixture)


def _events(*events):
    return [json.dumps(e) for e in events]


def _tool(name, args, result):
    return claude_cli.ToolCall("mcp__budget__" + name, args, json.dumps(result))


class _Claude:
    """Stand-in for claude_cli.run: each step is a ClaudeRun or an Exception."""
    def __init__(self, *steps):
        self.steps = list(steps)
        self.calls = []

    def __call__(self, prompt, **kw):
        self.calls.append({"prompt": prompt, **kw})
        step = self.steps.pop(0)
        if isinstance(step, Exception):
            raise step
        return step


@pytest.fixture
def claude_on(monkeypatch):
    monkeypatch.setattr(claude_cli, "available", lambda: True)


# ================================================================
# stream parsing
# ================================================================
def test_parse_stream_pairs_tool_calls_with_results():
    run = claude_cli.parse_stream(_events(
        {"type": "system", "subtype": "init", "session_id": "s1"},
        {"type": "assistant", "message": {"content": [
            {"type": "tool_use", "id": "t1", "name": "mcp__budget__get_bills", "input": {}}]}},
        {"type": "user", "message": {"content": [
            {"type": "tool_result", "tool_use_id": "t1", "content": [{"type": "text", "text": '{"bills": []}'}]}]}},
        {"type": "assistant", "message": {"content": [{"type": "text", "text": "No bills."}]}},
        {"type": "result", "subtype": "success", "is_error": False, "result": "No bills.", "session_id": "s1"},
    ) + ["not json", ""])
    assert run.text == "No bills." and run.session_id == "s1"
    assert [(c.name, c.result) for c in run.tool_calls] == [("mcp__budget__get_bills", '{"bills": []}')]


@pytest.mark.parametrize("lines", [
    [],
    _events({"type": "result", "subtype": "error_during_execution", "is_error": True}),
    _events({"type": "result", "subtype": "success", "is_error": True, "result": "Not logged in"}),
])
def test_parse_stream_errors(lines):
    with pytest.raises(claude_cli.ClaudeError):
        claude_cli.parse_stream(lines)


# ================================================================
# MCP server
# ================================================================
def test_mcp_server_protocol(env):
    _seed(env)
    from features.budget.ai import mcp_server
    ctx = env["agent"]._Context()
    factory = lambda: ctx  # noqa: E731

    init = mcp_server.handle({"jsonrpc": "2.0", "id": 1, "method": "initialize",
                              "params": {"protocolVersion": "2025-06-18"}}, factory)
    assert init["result"]["capabilities"] == {"tools": {}}
    assert mcp_server.handle({"jsonrpc": "2.0", "method": "notifications/initialized"}, factory) is None

    tools = mcp_server.handle({"jsonrpc": "2.0", "id": 2, "method": "tools/list"}, factory)["result"]["tools"]
    assert {t["name"] for t in tools} == set(env["agent"].TOOLS)

    call = mcp_server.handle({"jsonrpc": "2.0", "id": 3, "method": "tools/call",
                              "params": {"name": "get_category_spend", "arguments": {}}}, factory)["result"]
    assert not call["isError"]
    assert json.loads(call["content"][0]["text"])["totalSpend"] == 290_000

    bad = mcp_server.handle({"jsonrpc": "2.0", "id": 4, "method": "tools/call",
                             "params": {"name": "calculate", "arguments": {"expression": "x"}}}, factory)
    assert bad["result"]["isError"]
    assert mcp_server.handle({"jsonrpc": "2.0", "id": 5, "method": "nope"}, factory)["error"]["code"] == -32601


# ================================================================
# Claude agent
# ================================================================
def test_claude_agent_answers_from_tool_results(env, monkeypatch, claude_on):
    _seed(env)
    agent = env["agent"]
    model = _Claude(claude_cli.ClaudeRun("You spent Rp 250.000 on food.", "s1", [
        _tool("get_category_spend", {}, {"totalSpend": 290_000, "categories": [{"name": "Food", "spend": 250_000}]}),
    ]))
    monkeypatch.setattr(claude_cli, "run", model)
    monkeypatch.setattr(agent, "_generate", lambda *a, **k: pytest.fail("gemini should not run"))

    result = env["qa"].answer("how much on food?")
    assert result["source"] == "ai" and result["answer"] == "You spent Rp 250.000 on food."
    assert result["tools"] == [{"name": "get_category_spend", "args": {}}]
    assert result["model"] == f"claude:{agent.MODEL_CLAUDE_AGENT}"
    call = model.calls[0]
    assert set(call["allowed_tools"]) == {"mcp__budget__" + n for n in agent.TOOLS}
    assert call["mcp_servers"]["budget"]["args"] == [agent._MCP_SERVER]


def test_claude_agent_correction_resumes_session(env, monkeypatch, claude_on):
    _seed(env)
    tool = _tool("list_transactions", {"category": "food"}, {"totalAmount": 250_000})
    model = _Claude(
        claude_cli.ClaudeRun("You spent Rp 999.999 on food.", "s1", [tool]),
        claude_cli.ClaudeRun("You spent Rp 250.000 on food.", "s1", []),
    )
    monkeypatch.setattr(claude_cli, "run", model)

    result = env["agent"].answer("how much on food?")
    assert result["answer"] == "You spent Rp 250.000 on food."
    assert model.calls[1]["resume"] == "s1" and "999999" in model.calls[1]["prompt"]


def test_claude_failure_falls_back_to_gemini(env, monkeypatch, claude_on):
    _seed(env)
    agent = env["agent"]
    monkeypatch.setattr(claude_cli, "run", _Claude(claude_cli.ClaudeError("timed out")))
    monkeypatch.setattr(agent, "_generate", lambda *a, **k: type(
        "R", (), {"function_calls": None, "text": "You have a budget set up.", "candidates": []})())

    result = agent.answer("anything?")
    assert result["answer"] == "You have a budget set up."
    assert result["model"] == agent.MODEL_BUDGET_AGENT


def test_claude_still_ungrounded_falls_back_to_gemini(env, monkeypatch, claude_on):
    _seed(env)
    agent = env["agent"]
    monkeypatch.setattr(claude_cli, "run", _Claude(
        claude_cli.ClaudeRun("Rp 123.456 left.", "s1", []),
        claude_cli.ClaudeRun("Rp 654.321 left.", "s1", []),
    ))
    gemini = []
    monkeypatch.setattr(agent, "_answer_gemini", lambda q, view=None, chat=None: gemini.append(q))
    assert agent.answer("how much is left?") is None
    assert gemini == ["how much is left?"]


# ================================================================
# narrate
# ================================================================
def test_narrate_uses_claude_then_groq(env, monkeypatch, claude_on):
    llm = env["llm"]
    facts = [{"key": "a", "text": "Food spend is Rp 250.000."}]
    monkeypatch.setattr(llm, "groq_complete", lambda *a, **k: pytest.fail("groq should not run"))
    monkeypatch.setattr(claude_cli, "complete", lambda s, u, model, **k: "- Food: Rp 250.000")
    assert llm.narrate(facts, "summarize") == "- Food: Rp 250.000"

    monkeypatch.setattr(claude_cli, "complete",
                        lambda *a, **k: (_ for _ in ()).throw(claude_cli.ClaudeError("down")))
    monkeypatch.setattr(llm, "groq_complete", lambda *a, **k: "- Groq: Rp 250.000")
    assert llm.narrate(facts, "summarize") == "- Groq: Rp 250.000"


def test_failed_run_cools_down(monkeypatch):
    monkeypatch.undo()  # drop the conftest's available() stub
    monkeypatch.setattr(claude_cli.shutil, "which", lambda _: "/usr/bin/claude")
    monkeypatch.setattr(claude_cli, "_down_until", 0.0)
    assert claude_cli.available()
    claude_cli._mark_down()
    assert not claude_cli.available()


def test_run_builds_a_locked_down_command(env, monkeypatch):
    """The real run() with only the subprocess faked."""
    monkeypatch.setattr(claude_cli, "available", lambda: True)
    seen = {}

    def fake_run(cmd, **kw):
        seen.update(cmd=cmd, **kw)
        out = "\n".join(_events({"type": "result", "subtype": "success", "is_error": False,
                                 "result": "ok", "session_id": "s9", "total_cost_usd": 0.0125}))
        return type("P", (), {"stdout": out, "stderr": "", "returncode": 0})()

    monkeypatch.setattr(claude_cli.subprocess, "run", fake_run)
    run = claude_cli.run("hi", model="sonnet", system_prompt="sys", allowed_tools=["mcp__budget__get_bills"],
                         mcp_servers={"budget": {"command": "python"}}, persist=True, cwd="/tmp", timeout=5)
    assert (run.text, run.session_id) == ("ok", "s9")
    cmd = seen["cmd"]
    assert cmd[cmd.index("--tools") + 1] == "" and "--strict-mcp-config" in cmd
    assert cmd[cmd.index("--allowedTools") + 1] == "mcp__budget__get_bills"
    assert "--no-session-persistence" not in cmd
    assert seen["cwd"] == "/tmp" and seen["input"] == "hi"
    assert claude_cli.complete("s", "u", model="haiku") == "ok"
    assert "--no-session-persistence" in seen["cmd"]
    import db
    conn = db.db_conn()
    rows = conn.execute("SELECT feature, model, cost_usd FROM ai_usage ORDER BY id").fetchall()
    conn.close()
    assert [tuple(r) for r in rows] == [("", "sonnet", 0.0125), ("", "haiku", 0.0125)]


@pytest.mark.parametrize("reply, expected", [
    ("Kamu belum punya batas budget khusus untuk makan, jadi tidak ada angka sisa.", True),
    ("Total pengeluaran makan Anda di periode lalu adalah Rp 1.313.898.", True),
    ("Total spend this period is Rp 1.313.898, with Rp 71.230 a day left until payday.", False),
    ("Lain lain has Rp 235.246 left, and Fuel has Rp 7.500 left.", False),
    ("You spent Rp 250.000 on food from your Pegangan BCA wallet.", False),
])
def test_not_english(env, reply, expected):
    assert env["agent"].not_english(reply) is expected


def test_indonesian_reply_gets_rewritten_in_english(env, monkeypatch, claude_on):
    _seed(env)
    tool = _tool("get_category_spend", {}, {"totalSpend": 250_000})
    model = _Claude(
        claude_cli.ClaudeRun("Kamu sudah belanja Rp 250.000 untuk makan, dan itu belum termasuk kopi.", "s1", [tool]),
        claude_cli.ClaudeRun("You've spent Rp 250.000 on food.", "s1", []),
    )
    monkeypatch.setattr(claude_cli, "run", model)

    result = env["agent"].answer("berapa sisa budget makan ku?")
    assert result["answer"] == "You've spent Rp 250.000 on food."
    assert model.calls[1]["resume"] == "s1" and "English" in model.calls[1]["prompt"]


# ================================================================
# conversations
# ================================================================
def test_follow_up_resumes_the_session_and_may_quote_earlier_figures(env, monkeypatch, claude_on):
    _seed(env)
    repo = env["repo"]
    model = _Claude(
        claude_cli.ClaudeRun("Food is at Rp 250.000.", "s1", [_tool("get_category_spend", {}, {"food": 250_000})]),
        claude_cli.ClaudeRun("Yes: that Rp 250.000 is your biggest category.", "s1", []),
    )
    monkeypatch.setattr(claude_cli, "run", model)

    first = env["qa"].answer("how much on food?", converse=True)
    second = env["qa"].answer("is that a lot?", chat_id=first["chatId"], converse=True)
    assert second["answer"] == "Yes: that Rp 250.000 is your biggest category."
    assert second["chatId"] == first["chatId"] and "_chat" not in second
    assert model.calls[0]["resume"] is None and model.calls[1]["resume"] == "s1"
    assert model.calls[1]["prompt"].startswith("is that a lot?")
    chat = repo.get_chat(first["chatId"])
    assert [m["role"] for m in chat["messages"]] == ["user", "assistant", "user", "assistant"]


def test_lost_session_replays_the_conversation(env, monkeypatch, claude_on):
    _seed(env)
    chat = {"session_id": "gone", "money": {250_000}, "pct": set(),
            "messages": [{"role": "user", "text": "food?"}, {"role": "assistant", "text": "Rp 250.000 on food."}]}
    model = _Claude(claude_cli.ClaudeError("No conversation found"),
                    claude_cli.ClaudeRun("Still Rp 250.000.", "s2", []))
    monkeypatch.setattr(claude_cli, "run", model)

    result = env["agent"].answer("and now?", chat=chat)
    assert result["answer"] == "Still Rp 250.000." and result["_chat"]["session_id"] == "s2"
    assert model.calls[1]["resume"] is None
    assert model.calls[1]["prompt"].startswith("Earlier in this conversation:\nUser: food?\nYou: Rp 250.000 on food.")


def test_advisor_tools_read_profile_forecast_advice_and_review(env):
    _seed(env)
    agent = env["agent"]
    ctx = agent._Context()
    assert agent.run_tool("get_financial_profile", {}, ctx)["monthlyIncome"] is None
    assert "dailyRate" in agent.run_tool("get_forecast", {}, ctx)
    assert agent.run_tool("get_advice", {}, ctx)["items"] == []
    assert agent.run_tool("get_period_review", {}, ctx)["review"] is None
