"""snake_case ledger/compute dicts -> camelCase API dicts. Single place for
this conversion, replacing the one-off _camel_budget_breakdown that used to
live in api.py."""
from features.budget import repo


def camel_wallet(w: dict) -> dict:
    return {
        "id": w["id"], "name": w["name"], "kind": w["kind"],
        "openingBalance": w["opening_balance"], "spendable": w["spendable"],
        "isDefault": w["is_default"], "archived": w["archived"], "purpose": w["purpose"],
    }


def camel_category(c: dict) -> dict:
    return {
        "id": c["id"], "name": c["name"], "kind": c["kind"],
        "monthlyLimit": c["monthly_limit"], "rollover": c["rollover"],
        "archived": c["archived"],
    }


def camel_bill(b: dict) -> dict:
    return {
        "id": b["id"], "name": b["name"], "amount": b["amount"],
        "dueDay": b["due_day"], "cadence": b["cadence"], "active": b["active"],
        "categoryId": b["category_id"], "walletId": b["wallet_id"], "autopost": b["autopost"],
    }


def camel_transaction(t: dict) -> dict:
    # repo.get_transactions() (list queries) already joins these in; only
    # the single-row create/update/delete paths need the extra lookups —
    # 2 queries there is fine, it's the 50-row list that made the N+1 hurt.
    if "category_name" in t:
        category_name = t["category_name"]
    else:
        category = repo.get_category(t["category_id"]) if t["category_id"] is not None else None
        category_name = category["name"] if category else None
    if "wallet_name" in t:
        wallet_name = t["wallet_name"]
    else:
        wallet = repo.get_wallet(t["wallet_id"]) if t["wallet_id"] is not None else None
        wallet_name = wallet["name"] if wallet else None
    return {
        "id": t["id"],
        "occurredAt": t["occurred_at"],
        "amount": t["amount"],
        "direction": t["direction"],
        "categoryId": t["category_id"],
        "categoryName": category_name,
        "walletId": t["wallet_id"],
        "walletName": wallet_name,
        "note": t["note"],
        "source": t["source"],
        "billId": t["bill_id"],
        "goalId": t["goal_id"],
        "offBudget": t.get("off_budget", False),
    }


def camel_goal(g: dict) -> dict:
    return {
        "id": g["id"], "name": g["name"], "kind": g["kind"], "targetAmount": g["target_amount"],
        "targetDate": g["target_date"], "monthlyContribution": g["monthly_contribution"],
        "reserveFromFree": g["reserve_from_free"], "walletId": g["wallet_id"], "archived": g["archived"],
    }


def camel_alert(a: dict) -> dict:
    return {
        "id": a["id"], "kind": a["kind"], "title": a["title"], "body": a["body"],
        "sentAt": a["sent_at"], "delivered": a["delivered"], "readAt": a["read_at"],
    }


def camel_alert_prefs(p: dict) -> dict:
    return {
        "dailyCheckinEnabled": p["daily_checkin_enabled"], "dailyCheckinTime": p["daily_checkin_time"],
        "billDueLeadDays": p["bill_due_lead_days"], "overBudgetEnabled": p["over_budget_enabled"],
        "overBudgetThresholdPct": p["over_budget_threshold_pct"],
        "lowDailyBudgetThreshold": p["low_daily_budget_threshold"],
        "anomalyEnabled": p["anomaly_enabled"], "weeklyDigestEnabled": p["weekly_digest_enabled"],
    }


def camel_seed_result(result: dict) -> dict:
    return {
        "wallets": [camel_wallet(w) for w in result["wallets"]],
        "categories": [camel_category(c) for c in result["categories"]],
        "bills": [camel_bill(b) for b in result["bills"]],
        "periodId": result["periodId"],
        "openingBalance": result["openingBalance"],
    }


def camel_budget_breakdown(data: dict) -> dict:
    return {
        "wallets": [{**camel_wallet(w), "balance": w["balance"]} for w in data["wallets"]],
        "remaining": data["remaining"],
        "stillOwed": [
            {"billId": e.get("id"), "name": e["name"], "amount": e["amount"], "dueDay": e.get("due_day")}
            for e in data["still_owed"]
        ],
        "pendingAmounts": [
            {"billId": e.get("id"), "name": e["name"], "amount": e["amount"], "dueDay": e.get("due_day")}
            for e in data["pending_amounts"]
        ],
        "remainingVar": [
            {
                "categoryId": v.get("id"), "name": v["name"], "remaining": v["remaining"],
                "spent": v["spent"], "overBudget": v["over_budget"], "paid": v.get("paid", False),
                "limit": v.get("limit"),
            }
            for v in data["remaining_var"]
        ],
        # Bills paid at a "this period only" amount: {billId: amount}.
        # JSON object keys are strings, so the client reads them as such.
        "billPeriodAmounts": {str(k): v for k, v in data.get("bill_period_amounts", {}).items()},
        "unmatchedSpending": [{"name": u["name"], "amount": u["amount"]} for u in data["unmatched_spending"]],
        "totalStillOwed": data["total_still_owed"],
        "totalVarRemaining": data["total_var_remaining"],
        "totalDeductions": data["total_deductions"],
        "freeMoney": data["free_money"],
        "dailyBudget": int(data["daily_budget"]),
        "daysLeft": data["days_left"],
        "statusLevel": data["status_level"],
    }


def camel_profile(p: dict) -> dict:
    return {
        "monthlyIncome": p["monthly_income"], "emergencyFundTarget": p["emergency_fund_target"],
        "emergencyFundWalletId": p["emergency_fund_wallet_id"], "riskTolerance": p["risk_tolerance"],
        "debts": [{"name": d["name"], "balance": d["balance"], "ratePct": d["rate_pct"], "minPayment": d["min_payment"]}
                  for d in p["debts"]],
        "investments": p["investments"], "notes": p["notes"], "updatedAt": p["updated_at"],
    }


def camel_advice(a: dict, progress) -> dict:
    return {
        "id": a["id"], "createdAt": a["created_at"], "kind": a["kind"], "title": a["title"], "body": a["body"],
        "metric": a["metric"], "status": a["status"], "expiresOn": a["expires_on"],
        "decidedAt": a["decided_at"], "outcome": a["outcome"], "progress": progress,
    }


def camel_review(r: dict) -> dict:
    payload = {k: v for k, v in r["payload"].items() if k != "facts"}
    return {"id": r["id"], "periodId": r["period_id"], "createdAt": r["created_at"], "appliedAt": r["applied_at"],
            "summary": [line for line in r["summary"].split("\n") if line.strip()], **payload}
