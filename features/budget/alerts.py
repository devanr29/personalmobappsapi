"""Budget alerts. evaluate_alerts() is pure — no DB, no delivery, so every
threshold is unit-testable with plain dicts. run_budget_alerts() is the
orchestration: gather from repo, evaluate, dedupe against budget_alert_log,
deliver (push, best-effort), and log every alert that fired regardless of
whether push succeeded — the in-app inbox is the primary channel, push is
on top of it, and only the in-app read state should ever suppress a repeat,
never a push failure (otherwise a broken push token would re-fire the same
alert every tick, forever)."""
import calendar
import datetime
import logging

from config import now_jkt
from database import state_get
from db import integrity_errors
from features.budget import repo
from features.budget.ai.facts import category_spikes, fmt_rp

logger = logging.getLogger(__name__)


def _days_until_due_day(today: datetime.date, due_day: int) -> int:
    """Same wrap-to-next-month arithmetic as service._next_bill_due —
    duplicated rather than imported to keep this module free of any
    dependency on service.py (avoids a circular import; service.py will
    import this module for the scheduler wiring)."""
    if due_day >= today.day:
        return due_day - today.day
    next_month = today.month % 12 + 1
    next_year = today.year + (1 if today.month == 12 else 0)
    days_in_next_month = calendar.monthrange(next_year, next_month)[1]
    clamped_due_day = min(due_day, days_in_next_month)
    days_in_this_month = calendar.monthrange(today.year, today.month)[1]
    return (days_in_this_month - today.day) + clamped_due_day


_fmt = fmt_rp


def evaluate_alerts(*, now: datetime.datetime, prefs: dict, view: dict, period: dict,
                    bills_due: list, category_status: list, checkin: bool = False) -> list:
    """Decides what SHOULD fire right now. Returns a list of
    {kind, ref_key, title, body} — ref_key is the dedupe key
    (UNIQUE(kind, ref_key) on budget_alert_log)."""
    today = now.date()
    today_str = today.isoformat()
    alerts = []

    # Only the 23:59 job asks for it (run_daily_checkin), right after a
    # Wallet sync; daily_checkin_time is no longer read.
    if checkin and prefs["daily_checkin_enabled"]:
        alerts.append({
            "kind": "daily_checkin",
            "ref_key": today_str,
            "title": "Daily budget check-in",
            "body": f"{_fmt(view['daily_budget'])}/day left, {view['days_left']} days from tomorrow to payday.",
        })

    for bill in bills_due:
        if bill["due_day"] is None:
            continue
        days_until = _days_until_due_day(today, bill["due_day"])
        if days_until <= prefs["bill_due_lead_days"]:
            alerts.append({
                "kind": "bill_due",
                "ref_key": f"bill:{bill['id']}:period:{period['id']}",
                "title": f"{bill['name']} due soon",
                "body": f"{_fmt(bill['amount'])} due in {days_until} day{'s' if days_until != 1 else ''}.",
            })

    if prefs["over_budget_enabled"]:
        threshold = prefs["over_budget_threshold_pct"]
        for cat in category_status:
            if not cat.get("limit"):
                continue
            pct = (cat["spend"] / cat["limit"]) * 100
            if pct >= threshold:
                alerts.append({
                    "kind": "over_budget",
                    "ref_key": f"cat:{cat['id']}:period:{period['id']}:pct:{threshold}",
                    "title": f"{cat['name']} at {int(pct)}% of budget",
                    "body": f"Spent {_fmt(cat['spend'])} of {_fmt(cat['limit'])}.",
                })

    if view["daily_budget"] < prefs["low_daily_budget_threshold"]:
        alerts.append({
            "kind": "low_daily_budget",
            "ref_key": f"period:{period['id']}:day:{today_str}",
            "title": "Daily budget is tight",
            "body": f"Only {_fmt(view['daily_budget'])}/day left.",
        })

    return alerts


def evaluate_anomalies(*, prefs: dict, period: dict, spikes: list) -> list:
    """category_spike alerts from facts.category_spikes() output. Pure,
    like evaluate_alerts(). One per category per period — a category that
    keeps climbing after its first spike alert is already on the user's
    radar, and the over_budget alert still covers the limit itself."""
    if not prefs.get("anomaly_enabled"):
        return []
    return [
        {
            "kind": "category_spike",
            "ref_key": f"cat:{s['categoryId']}:period:{period['id']}:spike",
            "title": f"{s['name']} spending is unusually high",
            "body": f"{_fmt(s['spend'])} so far vs a usual {_fmt(s['expected'])} by this point ({s['ratio']}x normal).",
        }
        for s in spikes
    ]


def _period_progress(period: dict, today: datetime.date) -> tuple:
    """(elapsed_days, total_days), same clamping as service.build_insights."""
    start = datetime.date.fromisoformat(period["start_date"])
    end = datetime.date.fromisoformat(period["end_date"])
    through = max(min(today, end - datetime.timedelta(days=1)), start)
    return (through - start).days + 1, max((end - start).days, 1)


def _checkin_body(now):
    """The AI-written check-in, or None to keep the one-line rules text."""
    from features.budget.ai.checkin import build_checkin_body
    from features.budget.service import build_insights
    try:
        insights = build_insights()
        if insights is None:
            return None
        return build_checkin_body(insights, repo.day_spend_by_category(now.date().isoformat()))
    except Exception as e:
        logger.warning(f"daily check-in: AI body failed, sending the plain one: {e}")
        return None


def run_budget_alerts(now=None, checkin: bool = False) -> list:
    """Orchestration: gather live data, evaluate, dedupe, deliver
    (best-effort push), log. Returns the alerts that were newly logged
    this run (already-seen ref_keys are silently skipped, not returned)."""
    from features.budget.service import build_category_patterns, build_period_view, get_payroll_day
    from features.budget.periods import ensure_current_period
    from push import send_push_notification

    now = now or now_jkt()
    view = build_period_view()
    if view is None:
        return []

    period = ensure_current_period(get_payroll_day())
    prefs = repo.get_alert_prefs()
    bills_due = repo.bills_due_for_period(period["id"])

    variable = repo.get_categories(kind="variable")
    spend_rows = repo.category_spend_ranked_for_period(period["id"])
    spend_by_id = {r["category_id"]: r["spend"] for r in spend_rows}
    category_status = [
        {"id": c["id"], "name": c["name"], "limit": c["monthly_limit"], "spend": spend_by_id.get(c["id"], 0)}
        for c in variable
    ]

    candidates = evaluate_alerts(now=now, prefs=prefs, view=view, period=period,
                                 bills_due=bills_due, category_status=category_status, checkin=checkin)
    if prefs["anomaly_enabled"]:
        elapsed_days, total_days = _period_progress(period, now.date())
        spend = [{"categoryId": r["category_id"], "name": r["name"] or "Uncategorized", "spend": r["spend"]}
                 for r in spend_rows]
        spikes = category_spikes(spend, build_category_patterns(months=6), elapsed_days, total_days)
        candidates += evaluate_anomalies(prefs=prefs, period=period, spikes=spikes)

    for alert in candidates:
        if alert["kind"] == "daily_checkin":
            alert["title"] = "Tonight's check-in"
            alert["body"] = _checkin_body(now) or alert["body"]

    fired = []
    for alert in candidates:
        try:
            repo.create_alert_log(alert["kind"], alert["ref_key"], alert["title"], alert["body"])
        except integrity_errors():
            continue  # already fired — UNIQUE(kind, ref_key) is the dedupe guard
        delivered = send_push_notification(alert["title"], alert["body"])
        if delivered:
            repo.mark_alert_delivered(alert["kind"], alert["ref_key"])
        fired.append(alert)
    return fired


# Rounds of the bounded records pull, like the mobile Sync button's loop;
# a normal day is one round, a long backlog stops here and resumes next run.
_CHECKIN_SYNC_ROUNDS = 6
_CHECKIN_SYNC_SECONDS = 20


def run_wallet_sync():
    """Bounded Wallet pull (scheduler.py's 3-hourly job and the check-in).
    Logs and swallows failures, so callers carry on with the data already here."""
    from features.budget.wallet import sync as wallet_sync

    try:
        for _ in range(_CHECKIN_SYNC_ROUNDS):
            if not wallet_sync.pull_all(apply=True, max_seconds=_CHECKIN_SYNC_SECONDS)["records"].get("hasMore"):
                break
    except Exception as e:
        logger.warning(f"Wallet sync failed, keeping current data: {e}")


def run_daily_checkin(now=None) -> list:
    """23:59 WIB: pull today's Wallet records so the check-in counts them,
    then run the alerts with the check-in included. A failed or
    unconfigured sync still sends the check-in on the data already here."""
    now = now or now_jkt()  # taken before the sync, so a slow pull can't roll the date over
    run_wallet_sync()
    fired = run_budget_alerts(now=now, checkin=True)
    from features.budget import advice
    advice.run_nightly(now)  # follow up on advice, then maybe add one; never fails the check-in
    from features.budget import review
    review.run_nightly(now)  # the period's review on its last day; never fails the check-in
    return fired
