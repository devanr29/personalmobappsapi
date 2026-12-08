"""The nightly check-in (alerts.run_daily_checkin, 23:59 WIB): how today
went, where the period is heading, one tip for tomorrow. Facts are built
here with every figure computed; the model only words them, and the facts'
own text is the fallback when it can't."""
from features.budget.ai import facts as facts_mod
from features.budget.ai import llm
from features.budget.ai.facts import _fact, fmt_rp

_INSTRUCTION = (
    "Write tonight's budget check-in for a phone notification: 2 to 3 short sentences, plain text, "
    "no bullets, no greeting. Say how today went, then where the period is heading by payday, then "
    "one concrete tip for tomorrow based on the daily budget fact."
)
_MAX_OTHER = 2


def checkin_facts(insights: dict, today_categories: list) -> list:
    """Pure: build_insights() output + repo.day_spend_by_category(today)."""
    all_facts = facts_mod.build_facts(insights)
    by_key = {f["key"]: f for f in all_facts}
    chosen = [by_key["today"]]

    if today_categories:
        top = ", ".join(f"{c['name']} {fmt_rp(c['spend'])}" for c in today_categories[:3])
        chosen.append(_fact("today_categories", f"Today's everyday spending by category: {top}.", 1, "info"))

    chosen += [by_key["daily_budget"], by_key["projection"]]

    forecast = insights.get("forecast") or {}
    if forecast.get("savingsRate") is not None:
        rate = forecast["savingsRate"]
        chosen.append(_fact(
            "savings_rate",
            f"Projected spending this period is {fmt_rp(forecast['projectedPeriodSpend'])}, "
            + (f"which keeps {round(rate * 100)}% of monthly income as savings." if rate >= 0
               else f"{round(-rate * 100)}% more than monthly income."),
            2 if rate < 0.1 else 1, "watch" if rate < 0.1 else "good",
        ))

    used = {f["key"] for f in chosen}
    chosen += [f for f in all_facts if f["key"] not in used and f["severity"] >= 2][:_MAX_OTHER]
    return chosen


def build_checkin_body(insights: dict, today_categories: list) -> str:
    chosen = checkin_facts(insights, today_categories)
    reply = llm.narrate(chosen, _INSTRUCTION, max_tokens=220, feature="budget_checkin")
    return reply or " ".join(f["text"] for f in chosen[:3])
