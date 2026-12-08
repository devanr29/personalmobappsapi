"""Advisor advice items: concrete, checkable suggestions the user accepts or
dismisses, followed up by the nightly job.

candidates() is pure: it reads build_insights(), the category spikes, the
financial profile and wallet balances, and returns suggestions with every
figure computed. The model only writes the 'why' (from the same facts);
the template text is the fallback. Each item carries a metric saying how
it's checked:

    everyday_cap   {capPerDay, startDate, endDate}  everyday spend per day
    category_cap   {name, capPerDay, startDate, endDate}
    wallet_target  {walletId, walletName, target}    emergency fund balance
    manual         {}                                user marks it done
"""
import datetime
import logging

from config import now_jkt
from db import integrity_errors
from features.budget import repo
from features.budget.ai.facts import fmt_rp

logger = logging.getLogger(__name__)

MAX_ACTIVE = 3  # open + accepted at once, so advice never piles up
HIGH_INTEREST_PCT = 15
EMERGENCY_FUND_MONTHS = 6  # plan to close the emergency-fund gap over this many paydays
DISCLAIMER = "General guidance, not licensed financial advice."

# Investment split by risk tolerance: product types only, never named products.
ALLOCATIONS = {
    "low": [("Deposito / money market (RDPU)", 60), ("SBN retail", 40)],
    "medium": [("Money market (RDPU)", 30), ("SBN retail", 30), ("Index fund", 30), ("Gold", 10)],
    "high": [("Money market (RDPU)", 10), ("SBN retail", 20), ("Index fund", 60), ("Gold", 10)],
}

_AI_INSTRUCTION = (
    "Explain in 1 to 2 short sentences, plain text, why this suggestion makes sense now. "
    "Use only the facts; do not repeat the suggestion word for word."
)


def _round_up(n, step=50_000):
    return -(-n // step) * step


def candidates(*, insights: dict, spikes: list, profile: dict, wallets: list, today: datetime.date) -> list:
    """Suggestions in priority order. wallets: [{id, name, balance}]."""
    period = insights["period"]
    forecast = insights.get("forecast") or {}
    end = period["endDate"]
    start = (today + datetime.timedelta(days=1)).isoformat()
    days_left = period["daysLeft"]
    out = []

    if forecast and forecast["projectedEndBalance"] < 0 and days_left > 0:
        rate = forecast["dailyRate"]
        cap = (forecast["projectedEndBalance"] + rate * days_left) // days_left
        if 0 < cap < rate:
            out.append({
                "kind": "everyday_cap", "source_key": f"everyday_cap:period:{period['id']}",
                "title": f"Keep all everyday spending, including your category budgets, under {fmt_rp(cap)}/day until payday",
                "facts": [
                    f"At about {fmt_rp(rate)}/day of everyday spending, the period ends "
                    f"{fmt_rp(-forecast['projectedEndBalance'])} short before payday.",
                    f"Spending at most {fmt_rp(cap)}/day for the {days_left} days left reaches payday without a shortfall.",
                ],
                "metric": {"type": "everyday_cap", "capPerDay": cap, "startDate": start, "endDate": end},
            })

    if spikes:
        s = spikes[0]
        usual_per_day = s["expected"] // max(period["elapsedDays"], 1)
        if usual_per_day > 0 and days_left > 0:
            out.append({
                "kind": "category_cap", "source_key": f"category_cap:{s['name']}:period:{period['id']}",
                "title": f"Bring {s['name']} back to about {fmt_rp(usual_per_day)}/day",
                "facts": [
                    f"{s['name']} is at {fmt_rp(s['spend'])} so far, versus a usual {fmt_rp(s['expected'])} "
                    f"by this point ({s['ratio']}x normal).",
                    f"{s['name']} usually runs about {fmt_rp(usual_per_day)}/day.",
                ],
                "metric": {"type": "category_cap", "name": s["name"], "capPerDay": usual_per_day,
                           "startDate": start, "endDate": end},
            })

    target, wallet_id = profile.get("emergency_fund_target"), profile.get("emergency_fund_wallet_id")
    wallet = next((w for w in wallets if w["id"] == wallet_id), None)
    fund_short = bool(target and wallet and wallet["balance"] < target)
    if fund_short:
        gap = target - wallet["balance"]
        per_payday = _round_up(gap // EMERGENCY_FUND_MONTHS) if gap > EMERGENCY_FUND_MONTHS else gap
        out.append({
            "kind": "emergency_fund", "source_key": f"emergency_fund:period:{period['id']}",
            "title": f"Move {fmt_rp(per_payday)} to {wallet['name']} each payday",
            "facts": [
                f"The emergency fund in {wallet['name']} holds {fmt_rp(wallet['balance'])} of a "
                f"{fmt_rp(target)} target, {fmt_rp(gap)} to go.",
                f"{fmt_rp(per_payday)} each payday closes the gap in about {EMERGENCY_FUND_MONTHS} paydays.",
            ],
            "metric": {"type": "wallet_target", "walletId": wallet["id"], "walletName": wallet["name"], "target": target},
        })

    costly = sorted((d for d in profile.get("debts") or [] if d["rate_pct"] >= HIGH_INTEREST_PCT and d["balance"] > 0),
                    key=lambda d: -d["rate_pct"])
    if costly:
        d = costly[0]
        out.append({
            "kind": "debt", "source_key": f"debt:{d['name']}:period:{period['id']}",
            "title": f"Put spare money toward {d['name']} first",
            "facts": [
                f"{d['name']} has {fmt_rp(d['balance'])} left at {d['rate_pct']}% a year, the costliest debt.",
                f"Each {fmt_rp(1_000_000)} paid early saves about {fmt_rp(round(10_000 * d['rate_pct']))} of interest a year.",
            ],
            "metric": {"type": "manual"},
        })

    savings = forecast.get("savingsRate")
    income = profile.get("monthly_income")
    risk = profile.get("risk_tolerance")
    if not costly and not fund_short and risk and income and savings and savings >= 0.1:
        amount = round(income * savings)
        split = ", ".join(f"{name} {pct}% ({fmt_rp(amount * pct // 100)})" for name, pct in ALLOCATIONS[risk])
        out.append({
            "kind": "invest", "source_key": f"invest:period:{period['id']}",
            "title": f"Invest about {fmt_rp(amount)} this period",
            "facts": [
                f"This period is on course to keep {round(savings * 100)}% of income, about {fmt_rp(amount)}.",
                f"A {risk}-risk split: {split}.",
                "There is no high-interest debt and the emergency fund is on target.",
            ],
            "metric": {"type": "manual", "allocation": [{"type": n, "pct": p} for n, p in ALLOCATIONS[risk]],
                       "amount": amount},
        })
    for c in out:
        c["expires_on"] = end
    return out


def _fallback_body(candidate):
    body = " ".join(candidate["facts"])
    return f"{body} {DISCLAIMER}" if candidate["kind"] == "invest" else body


def _write_body(candidate):
    from features.budget.ai import llm
    facts = [{"text": t} for t in candidate["facts"]]
    reply = llm.narrate(facts, _AI_INSTRUCTION, max_tokens=160, feature="budget_advice")
    if not reply:
        return _fallback_body(candidate)
    return f"{reply} {DISCLAIMER}" if candidate["kind"] == "invest" else reply


def _gather(now):
    from features.budget.ai.facts import category_spikes
    from features.budget.service import build_category_patterns, build_insights
    insights = build_insights()
    if insights is None:
        return None
    period = insights["period"]
    spikes = category_spikes(insights["categories"], build_category_patterns(months=6),
                             period["elapsedDays"], period["totalDays"])
    balances = repo.wallet_balances()
    wallets = [{"id": w["id"], "name": w["name"], "balance": balances.get(w["id"], 0)} for w in repo.get_wallets()]
    return candidates(insights=insights, spikes=spikes, profile=repo.get_profile(), wallets=wallets, today=now.date())


def generate(now=None):
    """Adds the first new suggestion, if there's room. Returns it or None."""
    now = now or now_jkt()
    if len(repo.list_advice(statuses=("open", "accepted"))) >= MAX_ACTIVE:
        return None
    for c in _gather(now) or []:
        if repo.advice_source_exists(c["source_key"]):
            continue
        try:
            repo.create_advice(c["kind"], c["source_key"], c["title"], _write_body(c), c["metric"], c["expires_on"])
        except integrity_errors():
            continue
        return next(a for a in repo.list_advice(limit=1))
    return None


def progress(item, balances=None, today=None):
    """Live measure of an item's metric (through today), or None for manual items."""
    m = item["metric"]
    if m.get("type") in ("everyday_cap", "category_cap"):
        today = today or now_jkt().date()
        through = min(today + datetime.timedelta(days=1), datetime.date.fromisoformat(m["endDate"]))
        days = (through - datetime.date.fromisoformat(m["startDate"])).days
        if days <= 0:
            return {"days": 0, "spent": 0, "avgPerDay": 0, "capPerDay": m["capPerDay"], "onTrack": True}
        spent = repo.day_to_day_spend_between(m["startDate"], through.isoformat(), name=m.get("name"))
        avg = spent // days
        return {"days": days, "spent": spent, "avgPerDay": avg, "capPerDay": m["capPerDay"], "onTrack": avg <= m["capPerDay"]}
    if m.get("type") == "wallet_target":
        balance = (balances if balances is not None else repo.wallet_balances()).get(m["walletId"], 0)
        return {"balance": balance, "target": m["target"], "pct": round(min(balance / m["target"], 1), 4) if m["target"] else 1}
    return None


def evaluate(now=None):
    """Nightly follow-up: settles accepted items whose result is known and
    expires untouched ones. Returns [(item, status)] that changed."""
    now = now or now_jkt()
    today = now.date()
    balances = repo.wallet_balances()
    changed = []
    for item in repo.list_advice(statuses=("open", "accepted"), limit=200):
        last_day = datetime.date.fromisoformat(item["expires_on"]) - datetime.timedelta(days=1)
        kind = item["metric"].get("type")
        if item["status"] == "accepted" and kind == "wallet_target":
            p = progress(item, balances)
            if p["balance"] >= p["target"]:
                changed.append((repo.set_advice_status(item["id"], "done", f"Reached {fmt_rp(p['balance'])}."), "done"))
                continue
        if today < last_day:
            continue
        if item["status"] == "accepted" and kind in ("everyday_cap", "category_cap"):
            p = progress(item, today=today)
            status = "done" if p["onTrack"] else "missed"
            outcome = f"Averaged {fmt_rp(p['avgPerDay'])}/day against a {fmt_rp(p['capPerDay'])} cap."
            changed.append((repo.set_advice_status(item["id"], status, outcome), status))
        elif item["status"] == "open":
            changed.append((repo.set_advice_status(item["id"], "expired"), "expired"))
    return changed


def run_nightly(now=None):
    """From alerts.run_daily_checkin: follow up first, then maybe suggest."""
    try:
        evaluate(now)
        return generate(now)
    except Exception as e:
        logger.warning(f"advice nightly run failed: {e}")
        return None
