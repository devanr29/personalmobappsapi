from types import SimpleNamespace

import pytest

from ai import claude_cli, groq_client

HISTORY = [{"role": "user", "content": "my cat is Milo"}, {"role": "assistant", "content": "Cute!"}]


def test_chat_uses_claude_with_history(monkeypatch):
    seen = []
    monkeypatch.setattr(claude_cli, "available", lambda: True)
    monkeypatch.setattr(claude_cli, "complete", lambda s, u, **k: seen.append(u) or "Milo")
    monkeypatch.setattr(groq_client, "groq_complete", lambda *a, **k: pytest.fail("groq should not run"))
    assert groq_client.claude_first("sys", "what's my cat called?", history=HISTORY) == "Milo"
    assert "my cat is Milo" in seen[0] and seen[0].endswith("what's my cat called?")


@pytest.mark.parametrize("outcome", ["", claude_cli.ClaudeError("down")])
def test_chat_falls_back_to_groq(monkeypatch, outcome):
    def claude(*a, **k):
        if isinstance(outcome, Exception):
            raise outcome
        return outcome
    monkeypatch.setattr(claude_cli, "available", lambda: True)
    monkeypatch.setattr(claude_cli, "complete", claude)
    monkeypatch.setattr(groq_client, "groq_complete", lambda *a, **k: "from groq")
    assert groq_client.claude_first("sys", "hi") == "from groq"


def test_gemini_fallback_keeps_history(monkeypatch):
    def groq_down(**k):
        raise RuntimeError("404")
    prompts = []
    monkeypatch.setattr(groq_client, "groq_client", SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=groq_down))))
    monkeypatch.setattr(groq_client, "gemini_client", SimpleNamespace(models=SimpleNamespace(
        generate_content=lambda model, contents: prompts.append(contents) or SimpleNamespace(text="Milo"))))
    assert groq_client.claude_first("sys", "what's my cat called?", history=HISTORY) == "Milo"
    assert "my cat is Milo" in prompts[0]
