"""End-of-period review: financial health, what changed, and next period's
variable budgets proposed from what was actually spent, applied with one
tap (the only write, and only on the user's tap).

build_review() is pure; every figure is computed here. The model writes
the short summary from the review's own fact sentences, which are also
the fallback. Runs from the 23:59 job on a period's last day, or on demand
for the latest completed period."""
import datetime
import logging

from config import now_jkt
from db import integrity_errors
from features.budget import repo
from features.budget.ai.facts import fmt_rp

logger = logging.getLogger(__name__)

HISTORY_PERIODS = 3  # proposal average and the "usual" baseline: this period + up to 2 before
MOVER_MIN_DIFF = 100_000
PROPOSAL_BUFFER = 1.05
PROPOSAL_STEP = 50_000

_SUMMARY_INSTRUCTION = (
    "Write a period review in 3 to 4 bullet points, one per line, each starting with '- '. "
    "First the overall result (savings), then the biggest change in spending, then one priority "
    "for the next period. At most 25 words per bullet."
)


def _round_up(n, step=PROPOSAL_STEP):
    return -(-int(n) // step) * step


def _days(p):
    return max((datetime.date.fromisoformat(p["end_date"]) - datetime.date.fromisoformat(p["start_date"])).days, 1)


def _metric(key, label, value, display, tone, fact):
    return {"key": key, "label": label, "value": value, "display": display, "tone": tone, "fact": fact}


def build_review(*, totals: list, cat_rows: list, categories: list, bills: list, profile: dict,
                 fund_balance, advice_items: list) -> dict:
    """totals: repo.period_totals() rows for the reviewed period (last) and
    the ones before it; cat_rows: repo.category_spend_by_period() for them;
    categories: active variable categories; bills: active bills."""
    period, prior = totals[-1], totals[:-1]
    pid = period["period_id"]
    rows_now = [r for r in cat_rows if r["period_id"] == pid]
    spend = period["spend"]
    everyday = sum(r["everyday"] for r in rows_now)
    income = period["income"] or (profile.get("monthly_income") or 0)
    income_source = "recorded" if period["income"] else "profile"
    metrics = []

    if income:
        rate = (income - spend) / income
        metrics.append(_metric(
            "savings_rate", "Saved", round(rate, 4), f"{round(rate * 100)}%",
            "good" if rate >= 0.2 else "watch" if rate >= 0.1 else "bad",
            f"Spent {fmt_rp(spend)} of {fmt_rp(income)} income, saving {round(rate * 100)}%."
            if rate >= 0 else f"Spent {fmt_rp(spend)}, {fmt_rp(spend - income)} more than the {fmt_rp(income)} income.",
        ))

    per_day = everyday // _days(period)
    usual_days = sum(_days(p) for p in prior)
    usual_per_day = sum(r["everyday"] for r in cat_rows if r["period_id"] != pid) // usual_days if usual_days else None
    metrics.append(_metric(
        "everyday", "Everyday spending", per_day, f"{fmt_rp(per_day)}/day",
        "info" if not usual_per_day else "good" if per_day <= usual_per_day
        else "watch" if per_day <= usual_per_day * 1.15 else "bad",
        f"Everyday spending averaged {fmt_rp(per_day)}/day"
        + (f", against a usual {fmt_rp(usual_per_day)}/day." if usual_per_day else "."),
    ))

    if spend:
        fixed_share = (spend - everyday) / spend
        metrics.append(_metric(
            "fixed_share", "Bills & fixed costs", round(fixed_share, 4), f"{round(fixed_share * 100)}%", "info",
            f"Bills, fixed costs and payments were {fmt_rp(spend - everyday)}, {round(fixed_share * 100)}% of spending.",
        ))

    average_spend = sum(p["spend"] for p in totals) / len(totals)
    if fund_balance is not None and average_spend > 0:
        months = fund_balance / average_spend
        metrics.append(_metric(
            "emergency_months", "Emergency fund", round(months, 1), f"{months:.1f} months",
            "good" if months >= 6 else "watch" if months >= 3 else "bad",
            f"The emergency fund ({fmt_rp(fund_balance)}) covers {months:.1f} months of spending.",
        ))

    min_payments = sum(d["min_payment"] for d in profile.get("debts") or [])
    if income and min_payments:
        dti = min_payments / income
        metrics.append(_metric(
            "debt_to_income", "Debt payments", round(dti, 4), f"{round(dti * 100)}% of income",
            "good" if dti <= 0.2 else "watch" if dti <= 0.36 else "bad",
            f"Minimum debt payments of {fmt_rp(min_payments)} take {round(dti * 100)}% of income.",
        ))

    movers = []
    if usual_days:
        now_by_name, before_by_name = {}, {}
        for r in cat_rows:
            target = now_by_name if r["period_id"] == pid else before_by_name
            target[r["name"]] = target.get(r["name"], 0) + r["everyday"]
        scale = _days(period) / usual_days
        for name in set(now_by_name) | set(before_by_name):
            usual = round(before_by_name.get(name, 0) * scale)
            diff = now_by_name.get(name, 0) - usual
            # A drop to zero is usually a payment now filed as a bill, not a habit change.
            if abs(diff) >= MOVER_MIN_DIFF and (diff > 0 or now_by_name.get(name, 0) > 0):
                movers.append({"name": name, "spend": now_by_name.get(name, 0), "usual": usual, "diff": diff})
        movers.sort(key=lambda m: -abs(m["diff"]))
        movers = movers[:4]

    results = {}
    for a in advice_items:
        results[a["status"]] = results.get(a["status"], 0) + 1

    window = [p["period_id"] for p in totals[-HISTORY_PERIODS:]]
    proposal = []
    for c in categories:
        spends = [sum(r["spend"] for r in cat_rows if r["period_id"] == p and r["category_id"] == c["id"]) for p in window]
        while spends and spends[0] == 0:  # periods before the category was used would drag the average down
            spends.pop(0)
        if not spends:
            continue
        average = sum(spends) / len(spends)
        current = c["monthly_limit"] or 0
        proposed = _round_up(average * PROPOSAL_BUFFER)
        if abs(proposed - current) >= PROPOSAL_STEP:  # smaller moves are rounding noise
            proposal.append({"categoryId": c["id"], "name": c["name"], "current": current, "proposed": proposed,
                             "average": round(average), "periods": len(spends)})
    bills_total = sum(b["amount"] for b in bills)

    facts = [m["fact"] for m in metrics]
    facts += [f"{m['name']} was {fmt_rp(abs(m['diff']))} {'above' if m['diff'] > 0 else 'below'} usual "
              f"({fmt_rp(m['spend'])} vs {fmt_rp(m['usual'])})." for m in movers[:2]]
    if results:
        facts.append("Advice this period: " + ", ".join(f"{n} {s}" for s, n in sorted(results.items())) + ".")
    if proposal:
        facts.append(f"{len(proposal)} variable budgets are proposed to change, based on the average spend "
                     f"over the last {len(window)} periods.")

    return {
        "period": {"id": pid, "startDate": period["start_date"], "endDate": period["end_date"]},
        "income": income, "incomeSource": income_source if income else None, "spend": spend, "everyday": everyday,
        "metrics": [{k: v for k, v in m.items() if k != "fact"} for m in metrics],
        "movers": movers,
        "adviceResults": results,
        "proposal": {"items": proposal, "billsTotal": bills_total,
                     "totalCurrent": sum(c["monthly_limit"] or 0 for c in categories),
                     "totalProposed": sum(c["monthly_limit"] or 0 for c in categories)
                     + sum(p["proposed"] - p["current"] for p in proposal)},
        "facts": facts,
    }


def _summarize(payload):
    from features.budget.ai import llm
    facts = [{"text": t} for t in payload["facts"]]
    reply = llm.narrate(facts, _SUMMARY_INSTRUCTION, max_tokens=300, feature="budget_review")
    bullets = llm.split_bullets(reply) if reply else []
    return "\n".join(bullets) if len(bullets) >= 2 else "\n".join(payload["facts"][:4])


def _period_to_review(totals, today):
    """The current period on its last day, else the latest completed one."""
    current = totals[-1]
    last_day = datetime.date.fromisoformat(current["end_date"]) - datetime.timedelta(days=1)
    if today >= last_day:
        return len(totals) - 1
    done = [i for i, p in enumerate(totals) if p["end_date"] <= today.isoformat()]
    return done[-1] if done else None


def build_for(today=None):
    """(period_id, payload) for the period to review now, or None."""
    from features.budget.service import ensure_current_period, get_payroll_day
    today = today or now_jkt().date()
    ensure_current_period(get_payroll_day())
    all_totals = repo.period_totals(limit=12)
    index = _period_to_review(all_totals, today) if all_totals else None
    if index is None:
        return None
    totals = all_totals[max(0, index - HISTORY_PERIODS + 1):index + 1]
    profile = repo.get_profile()
    fund_wallet = profile.get("emergency_fund_wallet_id")
    payload = build_review(
        totals=totals,
        cat_rows=repo.category_spend_by_period([p["period_id"] for p in totals]),
        categories=repo.get_categories(kind="variable"),
        bills=repo.get_bills(),
        profile=profile,
        fund_balance=repo.wallet_balances().get(fund_wallet, 0) if fund_wallet else None,
        advice_items=[a for a in repo.list_advice(limit=200) if a["expires_on"] == totals[-1]["end_date"]],
    )
    return totals[-1]["period_id"], payload


def generate(today=None):
    """The review for the period to review now, created on first call."""
    built = build_for(today)
    if built is None:
        return None
    period_id, payload = built
    existing = repo.get_review_for_period(period_id)
    if existing:
        return existing
    try:
        return repo.create_review(period_id, payload, _summarize(payload))
    except integrity_errors():
        return repo.get_review_for_period(period_id)


def apply(review_id):
    """Sets each proposed limit. The one write a review ever makes."""
    from features.budget import service
    from features.budget.errors import BudgetConflict, BudgetNotFound
    review = repo.get_review(review_id)
    if review is None:
        raise BudgetNotFound(f"No review with id {review_id}.")
    if review["applied_at"]:
        raise BudgetConflict("This proposal was already applied.")
    for item in review["payload"]["proposal"]["items"]:
        if repo.get_category(item["categoryId"]) is not None:  # skip a category deleted since
            service.update_category(item["categoryId"], monthly_limit=item["proposed"])
    return repo.mark_review_applied(review_id)


def run_nightly(now=None):
    """From alerts.run_daily_checkin: on a period's last day, write its
    review and push a heads-up (logged like any alert, deduped per period)."""
    from push import send_push_notification
    now = now or now_jkt()
    try:
        current = repo.period_totals(limit=1)
        if not current:
            return None
        last_day = datetime.date.fromisoformat(current[-1]["end_date"]) - datetime.timedelta(days=1)
        if now.date() != last_day:
            return None
        review = generate(now.date())
        if review is None:
            return None
        title, body = "Your period review is ready", review["summary"].split("\n")[0].lstrip("- ")
        try:
            repo.create_alert_log("period_review", f"period:{review['period_id']}", title, body)
        except integrity_errors():
            return review
        if send_push_notification(title, body):
            repo.mark_alert_delivered("period_review", f"period:{review['period_id']}")
        return review
    except Exception as e:
        logger.warning(f"period review failed: {e}")
        return None
