"""The budget agent's read-only tools (agent.TOOLS) as a stdio MCP server,
so `claude -p` can call them. agent.py starts it per question with:

    python /app/features/budget/ai/mcp_server.py

Newline-delimited JSON-RPC on stdin/stdout. Nothing but protocol
messages may reach stdout, so print() and logging are pointed at stderr
before anything else is imported. One process serves one question, so
one _Context (lazily built service data) is shared by all its calls."""
import json
import os
import sys

# Started by file path from a temp cwd, so put the app root on sys.path.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(
    os.path.abspath(__file__))))))

_out = sys.stdout
sys.stdout = sys.stderr

PROTOCOL_VERSION = "2025-06-18"


def tool_list():
    from features.budget.ai.agent import TOOLS
    return [{"name": name, "description": desc,
             "inputSchema": {"type": "object", "properties": props}}
            for name, (_, desc, props) in TOOLS.items()]


def handle(msg: dict, ctx_factory):
    """One JSON-RPC message -> the response dict, or None for notifications."""
    mid, method, params = msg.get("id"), msg.get("method"), msg.get("params") or {}
    if mid is None:
        return None
    if method == "initialize":
        result = {"protocolVersion": params.get("protocolVersion") or PROTOCOL_VERSION,
                  "capabilities": {"tools": {}},
                  "serverInfo": {"name": "budget", "version": "1"}}
    elif method == "tools/list":
        result = {"tools": tool_list()}
    elif method == "tools/call":
        from features.budget.ai.agent import run_tool
        out = run_tool(params.get("name"), params.get("arguments") or {}, ctx_factory())
        result = {"content": [{"type": "text", "text": json.dumps(out, default=str)}],
                  "isError": "error" in out}
    elif method == "ping":
        result = {}
    else:
        return {"jsonrpc": "2.0", "id": mid,
                "error": {"code": -32601, "message": f"method not found: {method}"}}
    return {"jsonrpc": "2.0", "id": mid, "result": result}


def main():
    from features.budget.ai.agent import _Context
    ctx = None

    def ctx_factory():
        nonlocal ctx
        if ctx is None:
            ctx = _Context()
        return ctx

    for line in sys.stdin:
        if not line.strip():
            continue
        try:
            msg = json.loads(line)
        except ValueError:
            continue
        reply = handle(msg, ctx_factory)
        if reply is not None:
            _out.write(json.dumps(reply) + "\n")
            _out.flush()


if __name__ == "__main__":
    main()
