"""Schema for the budget ledger. Versioned via bot_state['budget_schema_version']
rather than PRAGMA user_version, which is database-wide and would make this
feature the silent owner of a shared SQLite counter.

All statements are idempotent (CREATE TABLE IF NOT EXISTS / CREATE INDEX IF
NOT EXISTS) so re-running a partially-applied migration step is safe.
"""
import json

from database import state_get, state_set
from db import db_conn, IS_PG

_PK = "SERIAL PRIMARY KEY" if IS_PG else "INTEGER PRIMARY KEY"


def _migration_0():
    return [
        f"""
        CREATE TABLE IF NOT EXISTS budget_wallets (
            id              {_PK},
            name            TEXT    NOT NULL UNIQUE,
            kind            TEXT    NOT NULL DEFAULT 'cash',
            opening_balance BIGINT  NOT NULL DEFAULT 0,
            spendable       INTEGER NOT NULL DEFAULT 1,
            is_default      INTEGER NOT NULL DEFAULT 0,
            archived        INTEGER NOT NULL DEFAULT 0,
            sort_order      INTEGER NOT NULL DEFAULT 0,
            created_at      TEXT    NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS budget_categories (
            id            {_PK},
            name          TEXT    NOT NULL,
            kind          TEXT    NOT NULL,
            monthly_limit BIGINT,
            rollover      INTEGER NOT NULL DEFAULT 0,
            keywords      TEXT,    -- reserved; was read only by the removed quick-add NL parser
            icon          TEXT,
            color_index   INTEGER,
            archived      INTEGER NOT NULL DEFAULT 0,
            sort_order    INTEGER NOT NULL DEFAULT 0,
            created_at    TEXT    NOT NULL,
            UNIQUE(name, kind)
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS budget_periods (
            id              {_PK},
            start_date      TEXT    NOT NULL UNIQUE,
            end_date        TEXT    NOT NULL,
            payroll_day     INTEGER NOT NULL,
            expected_income BIGINT  NOT NULL DEFAULT 0,
            opening_balance BIGINT,
            closed_at       TEXT
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS budget_bills (
            id          {_PK},
            name        TEXT    NOT NULL,
            amount      BIGINT  NOT NULL,
            due_day     INTEGER,
            cadence     TEXT    NOT NULL DEFAULT 'monthly',
            category_id INTEGER REFERENCES budget_categories(id) ON DELETE SET NULL,
            wallet_id   INTEGER REFERENCES budget_wallets(id)    ON DELETE SET NULL,
            autopost    INTEGER NOT NULL DEFAULT 0,
            active      INTEGER NOT NULL DEFAULT 1,
            created_at  TEXT    NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS budget_goals (
            id                   {_PK},
            name                 TEXT    NOT NULL,
            kind                 TEXT    NOT NULL DEFAULT 'sinking',
            target_amount        BIGINT  NOT NULL,
            target_date          TEXT,
            monthly_contribution BIGINT,
            reserve_from_free    INTEGER NOT NULL DEFAULT 1,
            wallet_id            INTEGER REFERENCES budget_wallets(id) ON DELETE SET NULL,
            archived             INTEGER NOT NULL DEFAULT 0,
            created_at           TEXT    NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS budget_transactions (
            id                 {_PK},
            occurred_at        TEXT    NOT NULL,
            amount             BIGINT  NOT NULL,
            direction          TEXT    NOT NULL,
            category_id        INTEGER REFERENCES budget_categories(id) ON DELETE SET NULL,
            wallet_id          INTEGER REFERENCES budget_wallets(id)    ON DELETE SET NULL,
            transfer_wallet_id INTEGER REFERENCES budget_wallets(id)    ON DELETE SET NULL,
            period_id          INTEGER REFERENCES budget_periods(id)    ON DELETE SET NULL,
            bill_id            INTEGER REFERENCES budget_bills(id)      ON DELETE SET NULL,
            goal_id            INTEGER REFERENCES budget_goals(id)      ON DELETE SET NULL,
            note               TEXT,
            source             TEXT    NOT NULL DEFAULT 'manual',
            raw_input          TEXT,
            created_at         TEXT    NOT NULL,
            deleted_at         TEXT
        )
        """,
        "CREATE INDEX IF NOT EXISTS idx_budget_txn_occurred ON budget_transactions(occurred_at)",
        "CREATE INDEX IF NOT EXISTS idx_budget_txn_period   ON budget_transactions(period_id, category_id)",
        "CREATE INDEX IF NOT EXISTS idx_budget_txn_wallet   ON budget_transactions(wallet_id)",
        "CREATE INDEX IF NOT EXISTS idx_budget_txn_bill     ON budget_transactions(bill_id)",
        "CREATE INDEX IF NOT EXISTS idx_budget_txn_live     ON budget_transactions(deleted_at, period_id)",
        f"""
        CREATE TABLE IF NOT EXISTS budget_bill_payments (
            id             {_PK},
            bill_id        INTEGER NOT NULL REFERENCES budget_bills(id)        ON DELETE CASCADE,
            period_id      INTEGER NOT NULL REFERENCES budget_periods(id)      ON DELETE CASCADE,
            transaction_id INTEGER          REFERENCES budget_transactions(id) ON DELETE SET NULL,
            paid_at        TEXT    NOT NULL,
            UNIQUE(bill_id, period_id)
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS budget_goal_contributions (
            id             {_PK},
            goal_id        INTEGER NOT NULL REFERENCES budget_goals(id)        ON DELETE CASCADE,
            transaction_id INTEGER          REFERENCES budget_transactions(id) ON DELETE SET NULL,
            amount         BIGINT  NOT NULL,
            occurred_at    TEXT    NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS budget_alert_prefs (
            id                         INTEGER PRIMARY KEY CHECK (id = 1),
            daily_checkin_enabled      INTEGER NOT NULL DEFAULT 1,
            daily_checkin_time         TEXT    NOT NULL DEFAULT '20:00',
            bill_due_lead_days         INTEGER NOT NULL DEFAULT 2,
            over_budget_enabled        INTEGER NOT NULL DEFAULT 1,
            over_budget_threshold_pct  INTEGER NOT NULL DEFAULT 80,
            low_daily_budget_threshold BIGINT  NOT NULL DEFAULT 50000,
            updated_at                 TEXT    NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS budget_alert_log (
            id      {_PK},
            kind    TEXT NOT NULL,
            ref_key TEXT NOT NULL,
            sent_at TEXT NOT NULL,
            UNIQUE(kind, ref_key)
        )
        """,
    ]


def _add_column_if_missing(conn, table, column, decl):
    """ALTER TABLE ... ADD COLUMN is not idempotent on SQLite (no IF NOT
    EXISTS support, unlike Postgres) — and every statement above is
    written to be safely re-runnable if a migration step crashes halfway
    through and re-executes on next boot. Probe first, in whichever
    dialect is active, to preserve that guarantee."""
    if IS_PG:
        exists = conn.execute(
            "SELECT 1 FROM information_schema.columns WHERE table_name = %s AND column_name = %s",
            (table, column),
        ).fetchone() is not None
    else:
        exists = any(r[1] == column for r in conn.execute(f"PRAGMA table_info({table})").fetchall())
    if not exists:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {decl}")


def _migration_1():
    """Adds the fields the in-app alert inbox needs: a human-readable
    title/body (the log row itself becomes the inbox item, not just a
    dedupe marker), whether push delivery actually succeeded, and when
    the user read it."""
    def _add_alert_log_columns(conn):
        _add_column_if_missing(conn, "budget_alert_log", "title", "TEXT")
        _add_column_if_missing(conn, "budget_alert_log", "body", "TEXT")
        _add_column_if_missing(conn, "budget_alert_log", "delivered", "INTEGER NOT NULL DEFAULT 0")
        _add_column_if_missing(conn, "budget_alert_log", "read_at", "TEXT")

    return [_add_alert_log_columns]


def _migration_2():
    """Adds what the Wallet by BudgetBakers sync (features/budget/wallet/)
    needs: an updated_at on transactions (the push side has no way to tell
    "edited locally since last sync" without one — created_at never
    changes, and deleted_at only covers deletes), a local label table
    (Wallet has labels; we didn't), and a link table mapping our int PKs
    to Wallet's UUIDs per entity type. The link table is deliberately its
    own table rather than a wallet_remote_id column bolted onto each
    ledger table — same rationale as budget_alert_log staying separate
    from budget_transactions: if the Wallet integration is ever dropped,
    nothing about the core schema has to change."""
    def _add_txn_updated_at(conn):
        _add_column_if_missing(conn, "budget_transactions", "updated_at", "TEXT")

    return [
        _add_txn_updated_at,
        f"""
        CREATE TABLE IF NOT EXISTS budget_labels (
            id         {_PK},
            name       TEXT    NOT NULL UNIQUE,
            color      TEXT,
            archived   INTEGER NOT NULL DEFAULT 0,
            created_at TEXT    NOT NULL
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS budget_transaction_labels (
            transaction_id INTEGER NOT NULL REFERENCES budget_transactions(id) ON DELETE CASCADE,
            label_id       INTEGER NOT NULL REFERENCES budget_labels(id)       ON DELETE CASCADE,
            PRIMARY KEY (transaction_id, label_id)
        )
        """,
        f"""
        CREATE TABLE IF NOT EXISTS budget_wallet_links (
            id                {_PK},
            entity_type       TEXT NOT NULL,
            local_id          INTEGER NOT NULL,
            remote_id         TEXT NOT NULL,
            remote_updated_at TEXT,
            local_synced_at   TEXT,
            last_direction    TEXT,
            UNIQUE(entity_type, remote_id),
            UNIQUE(entity_type, local_id)
        )
        """,
    ]


def _migration_3():
    """Adds budget_category_payments, the variable-budget sibling of
    budget_bill_payments: lets a category be marked "paid" for a period
    as its own fact, independent of budget_transactions. A category's
    `remaining` is normally derived purely from real spend, so this table
    exists only to record the override (see compute_budget_by_id's
    paid_category_ids) and, optionally, which transaction backs it —
    transaction_id is nullable because service.pay_variable_category()
    lets the caller mark paid without logging a transaction at all."""
    return [
        f"""
        CREATE TABLE IF NOT EXISTS budget_category_payments (
            id             {_PK},
            category_id    INTEGER NOT NULL REFERENCES budget_categories(id)   ON DELETE CASCADE,
            period_id      INTEGER NOT NULL REFERENCES budget_periods(id)      ON DELETE CASCADE,
            transaction_id INTEGER          REFERENCES budget_transactions(id) ON DELETE SET NULL,
            paid_at        TEXT    NOT NULL,
            UNIQUE(category_id, period_id)
        )
        """,
    ]


def _migration_4():
    """Adds a read-only cache of Wallet by BudgetBakers category NAMES,
    used only as a *display* fallback on transactions whose category_id is
    NULL — never as a real budget category. This is NOT the category pull
    that was removed on 2026-08-31 (see features/budget/wallet/sync.py's
    module docstring for why): that pulled the full taxonomy in as
    budget_categories rows and produced ~85 inert categories plus
    resurrected deleted bills/goals. This table has no monthly_limit,
    kind, rollover, bills or goals — nothing joins on it except a
    transaction list's display label, so it cannot affect budget math even
    by accident."""
    def _add_txn_wallet_category(conn):
        _add_column_if_missing(conn, "budget_transactions", "wallet_category_remote_id", "TEXT")

    return [
        _add_txn_wallet_category,
        f"""
        CREATE TABLE IF NOT EXISTS budget_wallet_category_names (
            remote_id  TEXT PRIMARY KEY,
            name       TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
        """,
    ]


def _migration_5():
    """Adds budget_wallets.wallet_balance: Wallet by BudgetBakers'
    balance.currentBalance as of the last account pull. When non-NULL it
    IS the wallet's balance (repo.wallet_balances); NULL (never synced,
    local-only wallet) falls back to opening_balance + ledger."""
    def _add_wallet_balance(conn):
        _add_column_if_missing(conn, "budget_wallets", "wallet_balance", "BIGINT")

    return [_add_wallet_balance]


def _migration_6():
    """Lets one bill/category payment be settled by MANY transactions
    (budget_payment_transactions), replacing the single
    budget_*_payments.transaction_id column — which stays in place but is
    no longer read. created_by_payment tells unpay whether to soft-delete
    the row (pay created it) or only untie it (an existing expense was
    attached); prev_category_id lets unpay re-file an attached row back
    where it was. UNIQUE(kind, transaction_id) keeps one expense from
    settling two bills (or two categories).

    Backfilled rows take prev_category_id from the transaction's CURRENT
    category: the original one was never recorded, so unpay leaves the
    category as it is (the old behavior) rather than guessing.

    amount_override on both payment tables is the "this period only"
    amount chosen when an attached total differed from the card amount."""
    def _add_amount_overrides(conn):
        _add_column_if_missing(conn, "budget_bill_payments", "amount_override", "BIGINT")
        _add_column_if_missing(conn, "budget_category_payments", "amount_override", "BIGINT")

    def _backfill_links(conn):
        for kind, table, sources in (
            ("bill", "budget_bill_payments", "('bill')"),
            ("category", "budget_category_payments", "('category_payment')"),
        ):
            conn.execute(
                "INSERT INTO budget_payment_transactions "
                "(kind, payment_id, transaction_id, created_by_payment, prev_category_id) "
                "SELECT '" + kind + "', p.id, p.transaction_id, "
                "CASE WHEN t.source IN " + sources + " THEN 1 ELSE 0 END, t.category_id "
                "FROM " + table + " p JOIN budget_transactions t ON t.id = p.transaction_id "
                "WHERE p.transaction_id IS NOT NULL AND NOT EXISTS ("
                "SELECT 1 FROM budget_payment_transactions l "
                "WHERE l.kind = '" + kind + "' AND l.transaction_id = p.transaction_id)"
            )

    return [
        f"""
        CREATE TABLE IF NOT EXISTS budget_payment_transactions (
            id                 {_PK},
            kind               TEXT    NOT NULL,
            payment_id         INTEGER NOT NULL,
            transaction_id     INTEGER NOT NULL REFERENCES budget_transactions(id) ON DELETE CASCADE,
            created_by_payment INTEGER NOT NULL DEFAULT 0,
            prev_category_id   INTEGER,
            UNIQUE(kind, transaction_id)
        )
        """,
        "CREATE INDEX IF NOT EXISTS idx_budget_payment_txn_payment ON budget_payment_transactions(kind, payment_id)",
        _add_amount_overrides,
        _backfill_links,
    ]


def _migration_7():
    """Wallet records used to be stored with recordDate's UTC "Z" stripped
    instead of converted, so every synced transaction sits 7 hours early
    (wallet/mapping.py's record_date_to_wib now converts). Dropping the
    records watermark makes the next sync re-pull full history, and the
    update path rewrites occurred_at and period_id. Category and bill
    filings are never touched by a pull, so they survive."""
    def _reset_record_cursor(conn):
        raw = state_get("wallet_sync_cursors")
        if not raw:
            return
        cursors = json.loads(raw)
        for key in ("record", "record_offset", "record_running_max"):
            cursors.pop(key, None)
        state_set("wallet_sync_cursors", json.dumps(cursors))

    return [_reset_record_cursor]


def _migration_8():
    """Opt-outs for the AI-assisted alerts (features/budget/ai/): category
    spike alerts in the 15-minute alerts job, and the Sunday-evening
    weekly digest push. Both default on, like every other alert kind."""
    def _add_ai_alert_prefs(conn):
        _add_column_if_missing(conn, "budget_alert_prefs", "anomaly_enabled", "INTEGER NOT NULL DEFAULT 1")
        _add_column_if_missing(conn, "budget_alert_prefs", "weekly_digest_enabled", "INTEGER NOT NULL DEFAULT 1")

    return [_add_ai_alert_prefs]


def _migration_9():
    """Wallet transfer legs (Transfer system category) were pulled as
    expense/income, inflating spend and income. wallet/mapping.py now
    files them as 'transfer'; this re-files the rows already synced.
    Synced wallets take their balance from Wallet, so no balance moves."""
    return [
        "UPDATE budget_transactions SET direction = 'transfer' "
        "WHERE source = 'wallet' AND direction IN ('expense', 'income') "
        "AND wallet_category_remote_id = '5c5c4e21-00c8-8000-8000-000000000000'"
    ]


def _migration_10():
    """Financial profile for the AI advisor (singleton row, like alert
    prefs). debts/investments are JSON lists, validated in service.py."""
    return [
        """
        CREATE TABLE IF NOT EXISTS budget_profile (
            id                       INTEGER PRIMARY KEY CHECK (id = 1),
            monthly_income           BIGINT,
            emergency_fund_target    BIGINT,
            emergency_fund_wallet_id INTEGER,
            risk_tolerance           TEXT,
            debts                    TEXT NOT NULL DEFAULT '[]',
            investments              TEXT NOT NULL DEFAULT '[]',
            notes                    TEXT,
            updated_at               TEXT NOT NULL
        )
        """
    ]


def _migration_11():
    """Advisor advice items (features/budget/advice.py). metric is JSON
    describing how the item is checked; source_key dedupes generation."""
    return [
        f"""
        CREATE TABLE IF NOT EXISTS budget_advice (
            id          {_PK},
            created_at  TEXT NOT NULL,
            kind        TEXT NOT NULL,
            source_key  TEXT NOT NULL UNIQUE,
            title       TEXT NOT NULL,
            body        TEXT NOT NULL,
            metric      TEXT NOT NULL DEFAULT '{{}}',
            status      TEXT NOT NULL DEFAULT 'open',
            expires_on  TEXT NOT NULL,
            decided_at  TEXT,
            outcome     TEXT
        )
        """
    ]


def _migration_12():
    """End-of-period reviews (features/budget/review.py), one per period.
    payload is the computed review JSON; applied_at marks the one-tap
    budget proposal as applied."""
    return [
        f"""
        CREATE TABLE IF NOT EXISTS budget_reviews (
            id          {_PK},
            period_id   INTEGER NOT NULL UNIQUE,
            created_at  TEXT NOT NULL,
            payload     TEXT NOT NULL,
            summary     TEXT NOT NULL,
            applied_at  TEXT
        )
        """
    ]


def _migration_13():
    """Ask conversations (features/budget/ai/qa.py): the Claude session to
    resume, the turns so far, and every figure already shown in them, so a
    follow-up quoting one passes the grounding check."""
    return [
        f"""
        CREATE TABLE IF NOT EXISTS budget_chats (
            id          {_PK},
            created_at  TEXT NOT NULL,
            updated_at  TEXT NOT NULL,
            session_id  TEXT,
            messages    TEXT NOT NULL DEFAULT '[]',
            money       TEXT NOT NULL DEFAULT '[]',
            pct         TEXT NOT NULL DEFAULT '[]'
        )
        """
    ]


def _migration_14():
    """budget_transactions.off_budget: the user's own mark that an unfiled
    expense was paid from money outside the budget on purpose. Read only
    by the advisor; budget math ignores it, and a bill or category filing
    takes precedence over it."""
    def _add_off_budget(conn):
        _add_column_if_missing(conn, "budget_transactions", "off_budget", "INTEGER NOT NULL DEFAULT 0")

    return [_add_off_budget]


def _migration_15():
    """budget_wallets.purpose: the user's own label for what a wallet is
    for ('spending'|'saving'|'investment'; NULL = not said). Wallet sync
    never writes it, and budget math ignores it; only the advisor reads it."""
    def _add_wallet_purpose(conn):
        _add_column_if_missing(conn, "budget_wallets", "purpose", "TEXT")

    return [_add_wallet_purpose]


# MIGRATIONS[i] upgrades schema version i -> i+1.
MIGRATIONS = [
    _migration_0(), _migration_1(), _migration_2(), _migration_3(), _migration_4(), _migration_5(),
    _migration_6(), _migration_7(), _migration_8(), _migration_9(), _migration_10(), _migration_11(), _migration_12(), _migration_13(),
    _migration_14(),
    _migration_15(),
]
BUDGET_SCHEMA_VERSION = len(MIGRATIONS)


def _budget_tables_present(conn) -> bool:
    """Whether the ledger tables actually exist, checked independently of
    the bot_state version marker.

    The marker can run ahead of reality: copying bot_state into a fresh
    Postgres (scripts/migrate_sqlite_to_pg.py, or any restore) carries
    budget_schema_version with it, and the app then boots, sees "version N,
    nothing to do", and never runs the CREATE TABLE step — every budget
    request 500s with UndefinedTable. Probe for a canonical table rather
    than trusting the marker alone."""
    if IS_PG:
        row = conn.execute(
            "SELECT 1 FROM information_schema.tables "
            "WHERE table_schema = 'public' AND table_name = 'budget_wallets'"
        ).fetchone()
    else:
        row = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'budget_wallets'"
        ).fetchone()
    return row is not None


def init_budget_schema():
    current = int(state_get("budget_schema_version") or 0)
    conn = db_conn()
    try:
        present = _budget_tables_present(conn)
        if current >= BUDGET_SCHEMA_VERSION and present:
            return
        # Marker says "up to date" but the tables are gone -> replay from 0.
        # Every statement is idempotent (CREATE TABLE IF NOT EXISTS /
        # _add_column_if_missing), so a full replay is safe.
        start = current if present else 0
        for step in MIGRATIONS[start:]:
            for statement in step:
                if callable(statement):
                    statement(conn)
                else:
                    conn.execute(statement)
        conn.commit()
    finally:
        conn.close()
    state_set("budget_schema_version", str(BUDGET_SCHEMA_VERSION))
