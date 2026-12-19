from ai import claude_cli
from config import groq_client, gemini_client, MODEL_CLAUDE_TEXT, MODEL_GROQ, MODEL_FALLBACK
from tracer import logger, trace

# The app gives most requests 35s; leave room for the fallback after a hung CLI.
CLAUDE_TIMEOUT = 20
# Without a system prompt the CLI would use its own coding-assistant one.
_DEFAULT_SYSTEM = "You are a helpful personal assistant. Follow the instructions exactly and output only what they ask for."


def _with_history(user_prompt: str, history: list[dict] | None) -> str:
    """Earlier turns as a transcript, for models called with a single prompt."""
    if not history:
        return user_prompt
    turns = "\n".join(f"{t['role']}: {t['content']}" for t in history)
    return f"Conversation so far:\n{turns}\n\nReply to the user's new message:\n{user_prompt}"


def claude_first(system_prompt: str, user_prompt: str, max_tokens: int = 1000, temperature: float = 0.7,
                  history: list[dict] | None = None, feature: str = "chat") -> str:
    """Claude first; Groq (-> Gemini) when the CLI is missing, down or errors."""
    if claude_cli.available():
        try:
            reply = claude_cli.complete(system_prompt or _DEFAULT_SYSTEM, _with_history(user_prompt, history),
                                        model=MODEL_CLAUDE_TEXT, timeout=CLAUDE_TIMEOUT, feature=feature)
            if reply:
                return reply
            logger.warning(f"{feature}: claude returned nothing, falling back to groq")
        except Exception as e:  # any failure here must fall back, not break the feature
            logger.warning(f"{feature}: claude failed, falling back to groq: {e}")
    return groq_complete(system_prompt, user_prompt, max_tokens=max_tokens, temperature=temperature, history=history)


@trace
def groq_complete(
    system_prompt: str,
    user_prompt: str,
    max_tokens: int = 1000,
    temperature: float = 0.7,
    history: list[dict] | None = None,
) -> str:
    """Call Groq (MODEL_GROQ).
    Falls back to Gemini 3.1 Flash Lite on any error (401, rate limit, etc.).

    If `history` is provided it is inserted between the system prompt and the
    current user message so the model has full multi-turn context.
    """
    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    if history:
        messages.extend(history)
    messages.append({"role": "user", "content": user_prompt})

    # --- Primary: Groq ---
    try:
        response = groq_client.chat.completions.create(
            model=MODEL_GROQ,
            messages=messages,
            max_tokens=max_tokens,
            temperature=temperature,
            reasoning_effort="none",  # reasoning would eat the small max_tokens caps
        )
        return response.choices[0].message.content.strip()
    except Exception as e:
        print(f"[Groq error] {e} — falling back to Gemini 3.1 Flash Lite")

    # --- Fallback: Gemini 3.1 Flash Lite ---
    prompt = _with_history(user_prompt, history)
    full_prompt = (f"{system_prompt} {prompt}" if system_prompt else prompt)
    response = gemini_client.models.generate_content(model=MODEL_FALLBACK, contents=full_prompt)
    return response.text.strip()
