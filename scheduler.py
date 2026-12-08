from apscheduler.schedulers.background import BackgroundScheduler
from config import TZ_JKT

from tracer import trace
# ================================================================
# SCHEDULER INSTANCE — imported by app.py
# ================================================================
scheduler = BackgroundScheduler(timezone=TZ_JKT)

# ================================================================
# REGISTER ALL JOBS
# ================================================================
@trace
def register_jobs():
    from features.reminders import check_and_send_reminders
    from features.quotes import send_scheduled_quote
    from features.quran import send_scheduled_verse
    from features.budget.alerts import run_budget_alerts, run_daily_checkin, run_wallet_sync
    from features.budget.ai.summary import run_weekly_digest

    # 5 min rather than 1: a reminder firing up to 4 minutes later than its
    # exact time is not user-visible, and this job was the single largest
    # source of background log volume (every run logs on entry/exit).
    scheduler.add_job(check_and_send_reminders, "interval", minutes=5,  id="reminder_check")

    # Bills due, over budget, spikes. The daily check-in is not in here:
    # a 15-minute poll never lands on 23:59.
    scheduler.add_job(run_budget_alerts, "interval", minutes=15, id="budget_alerts")

    # Daily check-in, 23:59 WIB, after an automatic Wallet sync. The short
    # grace keeps a late fire from landing on the next date; the date
    # ref_key dedupes a double fire.
    scheduler.add_job(run_daily_checkin, "cron", hour=23, minute=59, misfire_grace_time=50, id="budget_daily_checkin")

    # Wallet auto-sync every 3 hours WIB (00, 03, … 21); the 23:59 check-in
    # still syncs on its own. Only one instance at a time (APScheduler default).
    scheduler.add_job(run_wallet_sync, "cron", hour="*/3", minute=0, id="wallet_sync_3h")

    # Weekly AI digest, Sunday 19:00 WIB. A fixed cron is fine here (unlike
    # the alerts job above) — its only pref is an on/off switch, checked
    # at fire time; the ISO-week ref_key dedupes a double fire.
    scheduler.add_job(run_weekly_digest, "cron", day_of_week="sun", hour=19, minute=0, id="budget_weekly_digest")

    # Quote push every 3 hours (Asia/Jakarta): 00, 03, 06, … 21.
    # The notification title is picked from the hour at fire time.
    scheduler.add_job(
        send_scheduled_quote, "cron",
        hour="*/3", minute=0,
        id="quote_3h",
    )

    # Quran verse push at 05:00 (after Subuh) and 20:00 WIB; the pushed
    # verse becomes the Home Verse card's verse.
    scheduler.add_job(send_scheduled_verse, "cron", hour="5,20", minute=0, id="quran_verse")
