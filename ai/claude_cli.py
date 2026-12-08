"""Headless Claude via the Claude Code CLI (`claude -p`).

Auth is the CLAUDE_CODE_OAUTH_TOKEN env var (from `claude setup-token`),
so calls count against the Claude subscription rather than an API bill.

Every run is locked down: no built-in tools (--tools ""), no user/project
settings, no MCP servers except the ones passed in, and only the tools
named in `allowed_tools` may be called. A failed run raises ClaudeError;
after one, the CLI is skipped for _COOLDOWN_SECONDS so a down CLI costs
one timeout, not one per caller."""
import json
import os
import shutil
import subprocess
import threading
import time
from dataclasses import dataclass, field

from tracer import logger

_COOLDOWN_SECONDS = 60
_lock = threading.Lock()
_down_until = 0.0


class ClaudeError(RuntimeError):
    pass


@dataclass
class ToolCall:
    name: str
    input: dict
    result: str = ""
    is_error: bool = False


@dataclass
class ClaudeRun:
    text: str
    session_id: str | None
    tool_calls: list = field(default_factory=list)
    cost_usd: float = 0.0  # the CLI's API-price estimate, not what the subscription bills


def available() -> bool:
    return shutil.which("claude") is not None and time.monotonic() >= _down_until


def _mark_down():
    global _down_until
    with _lock:
        _down_until = time.monotonic() + _COOLDOWN_SECONDS


def _tool_result_text(content) -> str:
    if isinstance(content, str):
        return content
    return "\n".join(c.get("text", "") for c in content or [] if isinstance(c, dict))


def parse_stream(lines) -> ClaudeRun:
    """stream-json events -> ClaudeRun. Raises ClaudeError on an error result."""
    calls, by_id = [], {}
    session_id, text, result = None, "", None
    for line in lines:
        line = line.strip()
        if not line:
            continue
        try:
            event = json.loads(line)
        except ValueError:
            continue
        kind = event.get("type")
        session_id = event.get("session_id") or session_id
        if kind == "assistant":
            for block in event["message"].get("content", []):
                if block.get("type") == "tool_use":
                    call = ToolCall(block["name"], block.get("input") or {})
                    by_id[block["id"]] = call
                    calls.append(call)
                elif block.get("type") == "text":
                    text = block["text"]
        elif kind == "user":
            content = event["message"].get("content", [])
            for block in content if isinstance(content, list) else []:
                if block.get("type") == "tool_result" and block.get("tool_use_id") in by_id:
                    call = by_id[block["tool_use_id"]]
                    call.result = _tool_result_text(block.get("content"))
                    call.is_error = bool(block.get("is_error"))
        elif kind == "result":
            result = event
    if result is None:
        raise ClaudeError("claude produced no result")
    if result.get("is_error") or result.get("subtype") != "success":
        raise ClaudeError(f"claude {result.get('subtype')}: {str(result.get('result'))[:200]}")
    return ClaudeRun((result.get("result") or text or "").strip(), session_id, calls,
                     float(result.get("total_cost_usd") or 0))


def _record_usage(feature: str, model: str, cost_usd: float):
    """One ai_usage row per successful run; never lets a DB problem fail the AI call."""
    try:
        from config import now_jkt
        from db import db_conn
        conn = db_conn()
        try:
            conn.execute("INSERT INTO ai_usage (ts, feature, model, cost_usd) VALUES (?, ?, ?, ?)",
                         (now_jkt().isoformat(timespec="seconds"), feature, model, cost_usd))
            conn.commit()
        finally:
            conn.close()
    except Exception as e:
        logger.warning(f"ai_usage not recorded: {e}")


def run(prompt: str, *, model: str, system_prompt: str = "", mcp_servers: dict | None = None,
        allowed_tools: list | None = None, resume: str | None = None, persist: bool = False,
        timeout: float = 60, cwd: str | None = None, feature: str = "") -> ClaudeRun:
    """One `claude -p` run. `resume` continues an earlier session (which
    must have been started with persist=True)."""
    if not available():
        raise ClaudeError("claude CLI unavailable")
    cmd = [
        "claude", "-p", "--model", model,
        "--output-format", "stream-json", "--verbose",
        "--tools", "",
        "--setting-sources", "",
        "--disable-slash-commands",
        "--strict-mcp-config",
    ]
    if system_prompt:
        cmd += ["--system-prompt", system_prompt]
    if mcp_servers:
        cmd += ["--mcp-config", json.dumps({"mcpServers": mcp_servers})]
    if allowed_tools:
        cmd += ["--allowedTools", ",".join(allowed_tools)]
    if resume:
        cmd += ["--resume", resume]
    elif not persist:
        cmd += ["--no-session-persistence"]
    try:
        proc = subprocess.run(cmd, input=prompt, capture_output=True, text=True, timeout=timeout, cwd=cwd,
                              env={**os.environ, "DISABLE_AUTOUPDATER": "1"})
    except subprocess.TimeoutExpired:
        _mark_down()
        raise ClaudeError(f"claude timed out after {timeout}s")
    except OSError as e:
        _mark_down()
        raise ClaudeError(f"claude failed to start: {e}")
    try:
        # shortcut: error results (e.g. max turns) can carry a cost too but aren't recorded; add if they become common
        result = parse_stream(proc.stdout.splitlines())
    except ClaudeError:
        _mark_down()
        logger.warning(f"claude exit {proc.returncode}: {proc.stderr.strip()[-300:]}")
        raise
    _record_usage(feature, model, result.cost_usd)
    return result


def complete(system_prompt: str, user_prompt: str, model: str, timeout: float = 45, feature: str = "") -> str:
    """Plain text completion, no tools."""
    return run(user_prompt, model=model, system_prompt=system_prompt, timeout=timeout, feature=feature).text
