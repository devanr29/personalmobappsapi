from features.memory import memory_context_block
from ai.groq_client import claude_first
from tracer import trace

@trace
def ai_brainstorm(topic: str) -> str:
    """Brainstorm with Claude (Groq -> Gemini fallback), enriched with semantic memory."""
    memory_ctx = memory_context_block(topic, min_score=0.45)
    prompt = (
        f"You are an enthusiastic brainstorming partner on WhatsApp.\n"
        f"Help the user brainstorm creative, actionable ideas for: {topic}"
        f"{memory_ctx}\n\n"
        f"Give 5-7 ideas. Use an emoji for each. Keep each idea concise but inspiring.\n"
        f"End with one short motivational line."
    )
    try:
        result = claude_first("", prompt, max_tokens=1000, temperature=0.8, feature="brainstorm")
        return f"🧠 *Brainstorm: {topic}*\n\n{result}"
    except Exception as e:
        print(f"[Brainstorm error] {e}")
        return "⚠️ Brainstorm failed. Please try again!"
