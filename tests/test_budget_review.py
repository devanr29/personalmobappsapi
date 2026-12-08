"""Period review: the pure builder, then generate / apply / nightly and
the routes against a temp DB. The model is never reached."""
import datetime
import importlib

import pytest

from features.budget import review as review_pure
from tests.test_budget_ai_routes import _seed, budget_env  # noqa: F401 (fixture)


def _p(pid, start, end, spend, income=0):
    return {"period_id": pid, "start_date": start, "end_date": end, "spend": spend, "income": income}


TOTALS = [_p(1, "2026-09-25", "2026-10-25", 6_000_000), _p(2, "2026-10-25", "2026-11-25", 6_200_000),
          _p(3, "2026-11-25", "2026-12-25", 7_000_000, income=10_000_000)]


def _row(pid, cat_id, name, spend, everyday=None):
    return {"period_id": pid, "category_id": cat_id, "name": name, "kind": "variable" if cat_id else None,
            "spend": spend, "everyday": spend if everyday is None else everyday}


ROWS = [
    _row(1, 1, "Food", 1_000_000), _row(2, 1, "Food", 1_200_000), _row(3, 1, "Food", 1_400_000),
    _row(1, None, "Coffee", 200_000), _row(2, None, "Coffee", 200_000), _row(3, None, "Coffee", 800_000),
    _row(3, None, "Rent", 3_000_000, everyday=0),
    _row(1, None, "Loan", 900_000),  # paid as a bill in period 3: not a "mover"
    _row(2, 4, "Gym", 100_000), _row(3, 4, "Gym", 200_000),
    _row(1, 5, "Tea", 40_000), _row(2, 5, "Tea", 40_000), _row(3, 5, "Tea", 40_000),
]


def test_build_review_health_movers_and_proposal():
    profile = {"monthly_income": None, "debts": [{"name": "Card", "balance": 1, "rate_pct": 20, "min_payment": 1_000_000}]}
    r = review_pure.build_review(
        totals=TOTALS, cat_rows=ROWS, categories=[{"id": 1, "name": "Food", "monthly_limit": 1_000_000},
                                                  {"id": 2, "name": "Fun", "monthly_limit": 300_000},
                                                  {"id": 4, "name": "Gym", "monthly_limit": 0},
                                                  {"id": 5, "name": "Tea", "monthly_limit": 40_000}],
        bills=[{"amount": 3_000_000}], profile=profile, fund_balance=13_000_000,
        advice_items=[{"status": "done"}, {"status": "missed"}, {"status": "done"}])
    m = {x["key"]: x for x in r["metrics"]}
    assert m["savings_rate"]["value"] == 0.3 and m["savings_rate"]["tone"] == "good"
    assert m["everyday"]["value"] == 2_440_000 // 30
    # usual everyday: 3.68M over 61 days -> 60.327/day; 81.333 is > 15% above
    assert m["everyday"]["tone"] == "bad"
    assert m["emergency_months"]["display"] == "2.0 months" and m["emergency_months"]["tone"] == "bad"
    assert m["debt_to_income"]["value"] == 0.1 and m["fixed_share"]["display"] == "65%"
    assert [x["name"] for x in r["movers"]] == ["Coffee", "Food", "Gym"]
    assert r["adviceResults"] == {"done": 2, "missed": 1}
    # Food averages 1.2M -> 1.26M -> rounded up to 1.3M. Fun had no spend and stays. Gym averages only
    # the periods since its first spend (150k -> 200k). Tea's 40k -> 50k is rounding noise, dropped.
    assert r["proposal"]["items"] == [
        {"categoryId": 1, "name": "Food", "current": 1_000_000, "proposed": 1_300_000, "average": 1_200_000, "periods": 3},
        {"categoryId": 4, "name": "Gym", "current": 0, "proposed": 200_000, "average": 150_000, "periods": 2}]
    assert r["proposal"]["totalProposed"] == 1_840_000 and r["proposal"]["billsTotal"] == 3_000_000
    assert any("Coffee was Rp 603.279 above usual" in f for f in r["facts"])


def test_period_to_review_picks_last_day_or_latest_completed():
    assert review_pure._period_to_review(TOTALS, datetime.date(2026, 12, 24)) == 2
    assert review_pure._period_to_review(TOTALS, datetime.date(2026, 12, 8)) == 1
    assert review_pure._period_to_review(TOTALS[-1:], datetime.date(2026, 12, 8)) is None


@pytest.fixture
def env(budget_env, monkeypatch):
    import features.budget.advice as advice_module
    import features.budget.review as review_module
    importlib.reload(advice_module)
    importlib.reload(review_module)

    def offline(*a, **k):
        raise RuntimeError("offline in tests")
    monkeypatch.setattr(budget_env["llm"], "groq_complete", offline)
    budget_env["review"] = review_module
    return budget_env


def _last_day(env):
    from features.budget.periods import ensure_current_period
    period = ensure_current_period(env["service"].get_payroll_day())
    return datetime.date.fromisoformat(period["end_date"]) - datetime.timedelta(days=1)


def test_nightly_review_on_last_day_then_apply(env, monkeypatch, client, auth_headers):
    repo, review = env["repo"], env["review"]
    _, food = _seed(env)  # Food limit 1.000.000, Rp 250.000 spent
    pushed = []
    monkeypatch.setattr("push.send_push_notification", lambda t, b: pushed.append((t, b)) or True)
    last_day = _last_day(env)

    assert review.run_nightly(datetime.datetime.combine(last_day - datetime.timedelta(days=1), datetime.time(23, 59))) is None
    made = review.run_nightly(datetime.datetime.combine(last_day, datetime.time(23, 59)))
    assert made["payload"]["proposal"]["items"][0]["proposed"] == 300_000  # 250.000 * 1.05, rounded up
    assert pushed[0][0] == "Your period review is ready" and len(made["summary"].split("\n")) >= 2
    review.run_nightly(datetime.datetime.combine(last_day, datetime.time(23, 59)))
    assert len(pushed) == 1  # deduped per period

    latest = client.get("/api/budget/reviews/latest", headers=auth_headers).get_json()["data"]["review"]
    assert latest["id"] == made["id"] and "facts" not in latest and latest["appliedAt"] is None
    applied = client.post(f"/api/budget/reviews/{made['id']}/apply", headers=auth_headers).get_json()["data"]["review"]
    assert applied["appliedAt"] and repo.get_category(food["id"])["monthly_limit"] == 300_000
    assert client.post(f"/api/budget/reviews/{made['id']}/apply", headers=auth_headers).status_code == 409
    assert client.post("/api/budget/reviews/999/apply", headers=auth_headers).status_code == 404


def test_generate_without_a_finished_period_is_none(env):
    _seed(env)
    assert env["review"].generate(_last_day(env) - datetime.timedelta(days=2)) is None
