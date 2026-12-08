"""Advice items: the pure candidate rules, then generation, follow-up and
the routes against a temp DB. The model is never reached."""
import datetime
import importlib

import pytest

from features.budget import advice as advice_pure
from tests.test_budget_ai_routes import _seed, budget_env  # noqa: F401 (fixture)

TODAY = datetime.date(2026, 12, 8)


def _insights(end_balance=-600_000, rate=200_000, days_left=16, savings=None):
    return {
        "period": {"id": 15, "endDate": "2026-12-25", "daysLeft": days_left, "elapsedDays": 14, "totalDays": 30},
        "forecast": {"projectedEndBalance": end_balance, "dailyRate": rate, "savingsRate": savings},
    }


def _profile(**kw):
    base = {"monthly_income": None, "emergency_fund_target": None, "emergency_fund_wallet_id": None,
            "risk_tolerance": None, "debts": []}
    base.update(kw)
    return base


def _cands(insights=None, spikes=(), profile=None, wallets=()):
    return advice_pure.candidates(insights=insights or _insights(), spikes=list(spikes),
                                  profile=profile or _profile(), wallets=list(wallets), today=TODAY)


def test_shortfall_suggests_the_break_even_everyday_cap():
    [c] = _cands()
    # available = -600.000 + 200.000 * 16 = 2.600.000 over 16 days
    assert c["kind"] == "everyday_cap" and c["metric"]["capPerDay"] == 162_500
    assert c["metric"]["startDate"] == "2026-12-09" and c["expires_on"] == "2026-12-25"
    assert "Rp 162.500" in c["title"]


def test_no_cap_when_on_track_or_already_hopeless():
    assert _cands(_insights(end_balance=100_000)) == []
    assert _cands(_insights(end_balance=-4_000_000)) == []  # cap would be <= 0


def test_spike_suggests_the_usual_daily_rate():
    spike = {"categoryId": None, "name": "Food", "spend": 900_000, "expected": 420_000, "excess": 480_000, "ratio": 2.1}
    c = _cands(_insights(end_balance=0), spikes=[spike])[0]
    assert c["kind"] == "category_cap" and c["metric"] == {
        "type": "category_cap", "name": "Food", "capPerDay": 30_000, "startDate": "2026-12-09", "endDate": "2026-12-25"}


def test_emergency_fund_debt_and_invest_rules():
    wallets = [{"id": 3, "name": "Savings", "balance": 4_000_000}]
    fund = _profile(emergency_fund_target=10_000_000, emergency_fund_wallet_id=3)
    [c] = _cands(_insights(end_balance=0), profile=fund, wallets=wallets)
    assert c["kind"] == "emergency_fund" and "Rp 1.000.000" in c["title"]  # 6.000.000 / 6
    assert c["metric"] == {"type": "wallet_target", "walletId": 3, "walletName": "Savings", "target": 10_000_000}

    rich = dict(monthly_income=10_000_000, risk_tolerance="medium")
    debt = _profile(debts=[{"name": "Card", "balance": 3_000_000, "rate_pct": 24, "min_payment": 0}], **rich)
    kinds = [c["kind"] for c in _cands(_insights(end_balance=0, savings=0.2), profile=debt)]
    assert kinds == ["debt"]  # no investing while a 24% debt is open

    [inv] = _cands(_insights(end_balance=0, savings=0.2), profile=_profile(**rich))
    assert inv["kind"] == "invest" and "Rp 2.000.000" in inv["title"]
    assert [a["pct"] for a in inv["metric"]["allocation"]] == [30, 30, 30, 10]
    assert advice_pure.DISCLAIMER in advice_pure._fallback_body(inv)


@pytest.fixture
def env(budget_env, monkeypatch):
    import features.budget.advice as advice_module
    importlib.reload(advice_module)

    def offline(*a, **k):
        raise RuntimeError("offline in tests")
    monkeypatch.setattr(budget_env["llm"], "groq_complete", offline)
    budget_env["advice"] = advice_module
    return budget_env


def _today():
    from config import now_jkt
    return now_jkt().date()  # the ledger's dates are WIB


def _today_item(repo, cap, kind="everyday_cap", source="t1", **metric):
    today = _today()
    tomorrow = (today + datetime.timedelta(days=1)).isoformat()
    repo.create_advice(kind, source, "Cap", "Body", {"type": kind, "capPerDay": cap, "startDate": today.isoformat(),
                                                     "endDate": tomorrow, **metric}, tomorrow)
    return repo.list_advice(limit=1)[0]


def test_evaluate_settles_caps_on_their_last_day_and_expires_open_items(env):
    repo, advice = env["repo"], env["advice"]
    wallet, _ = _seed(env)  # Rp 250.000 of Food today
    met = repo.set_advice_status(_today_item(repo, 300_000, source="a")["id"], "accepted")
    missed = repo.set_advice_status(_today_item(repo, 100_000, source="b")["id"], "accepted")
    food = repo.set_advice_status(_today_item(repo, 300_000, kind="category_cap", source="c", name="Food")["id"], "accepted")
    untouched = _today_item(repo, 1, source="d")

    now = datetime.datetime.combine(_today(), datetime.time(23, 59))
    changed = {item["id"]: status for item, status in advice.evaluate(now)}
    assert changed == {met["id"]: "done", missed["id"]: "missed", food["id"]: "done", untouched["id"]: "expired"}
    assert repo.get_advice(missed["id"])["outcome"] == "Averaged Rp 250.000/day against a Rp 100.000 cap."


def test_generate_adds_one_dedupes_and_caps_active(env, monkeypatch):
    advice = env["advice"]
    _seed(env)
    picks = [{"kind": "manual", "source_key": f"k{i}", "title": f"T{i}", "facts": ["Fact Rp 1.000."],
              "metric": {"type": "manual"}, "expires_on": "2099-01-01"} for i in range(5)]
    monkeypatch.setattr(advice, "_gather", lambda now: picks)
    titles = [advice.generate()["title"] for _ in range(3)]
    assert titles == ["T0", "T1", "T2"]
    assert advice.generate() is None  # MAX_ACTIVE reached
    assert env["repo"].list_advice()[0]["body"] == "Fact Rp 1.000."  # model offline -> fact text


def test_advice_routes(env, client, auth_headers):
    repo = env["repo"]
    item = _today_item(repo, 50_000)
    assert client.get("/api/budget/advice", headers=auth_headers).get_json()["data"]["items"][0]["progress"]["capPerDay"] == 50_000
    accepted = client.post(f"/api/budget/advice/{item['id']}/accept", headers=auth_headers).get_json()["data"]["item"]
    assert accepted["status"] == "accepted" and accepted["progress"] is not None
    assert client.post(f"/api/budget/advice/{item['id']}/accept", headers=auth_headers).status_code == 409
    assert client.post(f"/api/budget/advice/{item['id']}/nope", headers=auth_headers).status_code == 400
    assert client.post("/api/budget/advice/999/dismiss", headers=auth_headers).status_code == 404
    assert client.post(f"/api/budget/advice/{item['id']}/dismiss", headers=auth_headers).get_json()["data"]["item"]["status"] == "dismissed"
