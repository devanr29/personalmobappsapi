import { apiClient, LONG_REQUEST_TIMEOUT_MS } from "@/api/client";
import type { BudgetSnapshot } from "@/api/types";
import type {
  AdviceItem,
  AiAnswer,
  AiInsights,
  Alert,
  AlertPrefs,
  Bill,
  BudgetBreakdown,
  BudgetHistory,
  BudgetReview,
  BudgetInsights,
  Category,
  CategoryPatterns,
  FinancialProfile,
  Goal,
  GoalKind,
  SetupInput,
  SetupResult,
  Transaction,
  TransactionDirection,
  TransactionsPage,
  Wallet,
  WalletPullSummary,
  WalletSyncEntityResult,
  WalletSyncPreview,
  WalletSyncStatus,
} from "./types";

export function getSummary() {
  return apiClient.get<BudgetSnapshot | null>("/api/budget");
}

export function getBreakdown() {
  return apiClient.get<BudgetBreakdown | null>("/api/budget/breakdown");
}

// GET /breakdown already carries every field a BudgetSnapshot needs (see
// features/budget/serializers.py's camel_budget_breakdown) — this derives
// one client-side instead of the screen also firing GET /api/budget, which
// would recompute the same ~9-query build_period_view() a second time.
export function snapshotFromBreakdown(breakdown: BudgetBreakdown): BudgetSnapshot {
  return {
    remaining: breakdown.remaining,
    deductions: breakdown.totalDeductions,
    free: breakdown.freeMoney,
    dailyBudget: breakdown.dailyBudget,
    daysToPayday: breakdown.daysLeft,
    statusLevel: breakdown.statusLevel,
    computedAt: breakdown.computedAt,
  };
}

export function getInsights() {
  return apiClient.get<BudgetInsights | null>("/api/budget/insights");
}

export function getInsightsHistory(periods = 6, groupBy: "period" | "month" = "period") {
  return apiClient.get<BudgetHistory>(`/api/budget/insights/history?periods=${periods}&groupBy=${groupBy}`);
}

export function getAiInsights(refresh = false) {
  return apiClient.get<AiInsights | null>(`/api/budget/insights/ai${refresh ? "?refresh=1" : ""}`);
}

/** One turn of an Ask conversation: omit chatId to start one, then pass back the chatId it returns. */
export function askBudget(question: string, chatId?: number | null) {
  // The agent may take several model rounds plus a fallback pass.
  return apiClient.post<AiAnswer | null>(
    "/api/budget/ask",
    { question, converse: true, ...(chatId ? { chatId } : {}) },
    { timeoutMs: LONG_REQUEST_TIMEOUT_MS },
  );
}

export function getCategoryPatterns(months = 12) {
  return apiClient.get<CategoryPatterns>(`/api/budget/insights/categories?months=${months}`);
}

export function listWallets(includeArchived = false) {
  const qs = includeArchived ? "?includeArchived=1" : "";
  return apiClient.get<{ items: Wallet[] }>(`/api/budget/wallets${qs}`).then((r) => r.items);
}

export function updateWallet(id: number, input: Partial<Pick<Wallet, "purpose">>) {
  return apiClient.patch<{ wallet: Wallet }>(`/api/budget/wallets/${id}`, input).then((r) => r.wallet);
}

export function listCategories(kind?: "fixed" | "variable", includeArchived = false) {
  const params = new URLSearchParams();
  if (kind) params.set("kind", kind);
  if (includeArchived) params.set("includeArchived", "1");
  const qs = params.toString() ? `?${params.toString()}` : "";
  return apiClient.get<{ items: Category[] }>(`/api/budget/categories${qs}`).then((r) => r.items);
}

export type WalletCategory = { id: string; name: string };

export function listWalletCategories() {
  return apiClient.get<{ items: WalletCategory[] }>("/api/budget/wallet-categories").then((r) => r.items);
}

export function createCategory(input: {
  name: string;
  kind: "fixed" | "variable";
  monthlyLimit?: number | null;
  rollover?: boolean;
}) {
  return apiClient.post<{ category: Category }>("/api/budget/categories", input).then((r) => r.category);
}

export type UpdateCategoryInput = Partial<{
  name: string;
  kind: "fixed" | "variable";
  monthlyLimit: number | null;
  rollover: boolean;
  archived: boolean;
}>;

export function updateCategory(id: number, input: UpdateCategoryInput) {
  return apiClient.patch<{ category: Category }>(`/api/budget/categories/${id}`, input).then((r) => r.category);
}

export function deleteCategory(id: number) {
  return apiClient.delete<{ id: number; deleted: boolean }>(`/api/budget/categories/${id}`);
}

/** How a budget item gets marked paid. Default (no fields) logs a new
 * expense; `createTransaction: false` records only the "paid" fact;
 * `transactionIds` settles it with expenses already in the ledger. When
 * those total something other than the card amount the server answers
 * 409 AMOUNT_MISMATCH (details `{ total, amount }`) unless `amountChange`
 * says whether the new amount is for this period only or permanent. */
export type PayInput = {
  walletId?: number;
  amount?: number;
  occurredAt?: string;
  createTransaction?: boolean;
  transactionIds?: number[];
  amountChange?: "period" | "permanent";
};

export function payCategory(id: number, input?: PayInput) {
  return apiClient.post<{ transaction: Transaction | null; summary: BudgetSnapshot | null }>(
    `/api/budget/categories/${id}/pay`,
    input ?? {},
  );
}

/** Files expenses already in the ledger under a variable category as this
 * period's spend — the card's remaining drops, it isn't marked paid, and
 * there's no amount check. */
export function attachCategorySpend(id: number, transactionIds: number[]) {
  return apiClient.post<{ transactions: Transaction[]; summary: BudgetSnapshot | null }>(
    `/api/budget/categories/${id}/spend`,
    { transactionIds },
  );
}

export function unpayCategory(id: number) {
  return apiClient.delete<{ category: Category; summary: BudgetSnapshot | null }>(`/api/budget/categories/${id}/pay`);
}

export function listBills(activeOnly = true) {
  return apiClient.get<{ items: Bill[] }>(`/api/budget/bills?activeOnly=${activeOnly ? 1 : 0}`).then((r) => r.items);
}

export function createBill(input: {
  name: string;
  amount: number;
  dueDay?: number | null;
  categoryId?: number | null;
  walletId?: number | null;
  cadence?: string;
}) {
  return apiClient.post<{ bill: Bill }>("/api/budget/bills", input).then((r) => r.bill);
}

export type UpdateBillInput = Partial<{
  name: string;
  amount: number;
  dueDay: number | null;
  categoryId: number | null;
  walletId: number | null;
  cadence: string;
  active: boolean;
}>;

export function updateBill(id: number, input: UpdateBillInput) {
  return apiClient.patch<{ bill: Bill }>(`/api/budget/bills/${id}`, input).then((r) => r.bill);
}

export function deleteBill(id: number) {
  return apiClient.delete<{ id: number; deleted: boolean }>(`/api/budget/bills/${id}`);
}

export function payBill(id: number, input?: PayInput) {
  return apiClient.post<{ transaction: Transaction | null; summary: BudgetSnapshot | null }>(
    `/api/budget/bills/${id}/pay`,
    input ?? {},
  );
}

export function unpayBill(id: number) {
  return apiClient.delete<{ bill: Bill; summary: BudgetSnapshot | null }>(`/api/budget/bills/${id}/pay`);
}

export function runSetup(input: SetupInput) {
  return apiClient.post<SetupResult>("/api/budget/setup", input);
}

export type TransactionsQuery = {
  categoryId?: number;
  walletCategoryId?: string;
  walletId?: number;
  direction?: TransactionDirection;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
};

export async function listTransactions(query: TransactionsQuery = {}): Promise<TransactionsPage> {
  const params = new URLSearchParams();
  if (query.categoryId !== undefined) params.set("categoryId", String(query.categoryId));
  if (query.walletId !== undefined) params.set("walletId", String(query.walletId));
  if (query.walletCategoryId !== undefined) params.set("walletCategoryId", query.walletCategoryId);
  if (query.direction) params.set("direction", query.direction);
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  params.set("limit", String(query.limit ?? 50));
  params.set("offset", String(query.offset ?? 0));

  const { data, meta } = await apiClient.getFull<
    { items: Transaction[] },
    { total: number; limit: number; offset: number; hasMore: boolean }
  >(`/api/budget/transactions?${params.toString()}`);
  return { items: data.items, ...meta };
}

export type CreateTransactionInput = {
  amount: number;
  direction: TransactionDirection;
  categoryId?: number | null;
  walletId?: number | null;
  note?: string | null;
  occurredAt?: string | null;
  offBudget?: boolean;
};

export function createTransaction(input: CreateTransactionInput) {
  return apiClient.post<{ transaction: Transaction; summary: BudgetSnapshot | null }>(
    "/api/budget/transactions",
    input,
  );
}

export type UpdateTransactionInput = Partial<CreateTransactionInput>;

export function updateTransaction(id: number, input: UpdateTransactionInput) {
  return apiClient.patch<{ transaction: Transaction; summary: BudgetSnapshot | null }>(
    `/api/budget/transactions/${id}`,
    input,
  );
}

export function deleteTransaction(id: number) {
  return apiClient.delete<{ id: number; deleted: boolean; summary: BudgetSnapshot | null }>(
    `/api/budget/transactions/${id}`,
  );
}

export function listGoals(includeArchived = false) {
  const qs = includeArchived ? "?includeArchived=1" : "";
  return apiClient.get<{ items: Goal[] }>(`/api/budget/goals${qs}`).then((r) => r.items);
}

export function createGoal(input: {
  name: string;
  targetAmount: number;
  kind?: GoalKind;
  targetDate?: string | null;
  monthlyContribution?: number | null;
  reserveFromFree?: boolean;
  walletId?: number | null;
}) {
  return apiClient.post<{ goal: Goal }>("/api/budget/goals", input).then((r) => r.goal);
}

export function contributeToGoal(id: number, amount: number, walletId?: number) {
  return apiClient.post<{ goal: Goal; transaction: Transaction | null; summary: BudgetSnapshot | null }>(
    `/api/budget/goals/${id}/contribute`,
    { amount, walletId },
  );
}

export async function listAlerts(unreadOnly = false, limit = 20): Promise<{ items: Alert[]; unreadCount: number }> {
  const params = new URLSearchParams();
  if (unreadOnly) params.set("unreadOnly", "1");
  params.set("limit", String(limit));
  const { data, meta } = await apiClient.getFull<{ items: Alert[] }, { unreadCount: number }>(
    `/api/budget/alerts?${params.toString()}`,
  );
  return { items: data.items, unreadCount: meta.unreadCount };
}

export function markAlertRead(id: number) {
  return apiClient.post<{ id: number; read: boolean }>(`/api/budget/alerts/${id}/read`);
}

export function getAlertPrefs() {
  return apiClient.get<AlertPrefs>("/api/budget/alerts/prefs");
}

export function updateAlertPrefs(input: Partial<AlertPrefs>) {
  return apiClient.patch<AlertPrefs>("/api/budget/alerts/prefs", input);
}

// ================================================================
// WALLET SYNC — manual-trigger one-directional pull from Wallet by
// BudgetBakers. See features/budget/wallet/ and docs/BUDGETBAKERS_API.md.
// Nothing is ever sent out: the server has no push route and its HTTP
// client has no write method, so there is no pushWalletSync() here.
// ================================================================
export function getWalletSyncStatus() {
  return apiClient.get<WalletSyncStatus>("/api/budget/sync/wallet/status");
}

export function previewWalletSync() {
  return apiClient.post<WalletSyncPreview>("/api/budget/sync/wallet/preview", undefined, {
    timeoutMs: LONG_REQUEST_TIMEOUT_MS,
  });
}

// The server bounds each records pull to a ~10s budget and returns
// pull.records.hasMore when more history is still paging in (a first
// backfill is thousands of rows and would otherwise blow the 20s request
// abort). Keep calling until it's caught up; each call resumes from the
// server-side per-page cursor. The cap is a safety stop against an
// unbounded spinner — when it's hit, the returned records.hasMore stays
// true so the caller can tell the user to run Sync again (each run picks
// up from where the last one stopped).
const SYNC_MAX_ROUNDS = 40;

function accumulateRecords(into: WalletSyncEntityResult, from: WalletSyncEntityResult) {
  into.created += from.created ?? 0;
  into.updated = (into.updated ?? 0) + (from.updated ?? 0);
  into.skipped = [...into.skipped, ...(from.skipped ?? [])];
}

export async function pullWalletSync(): Promise<{ pull: WalletPullSummary; summary: BudgetSnapshot | null }> {
  let last: { pull: WalletPullSummary; summary: BudgetSnapshot | null } | null = null;
  const records: WalletSyncEntityResult = { created: 0, updated: 0, skipped: [] };
  let hasMore = false;
  for (let round = 0; round < SYNC_MAX_ROUNDS; round++) {
    const res = await apiClient.post<{ pull: WalletPullSummary; summary: BudgetSnapshot | null }>(
      "/api/budget/sync/wallet/pull",
      undefined,
      { timeoutMs: LONG_REQUEST_TIMEOUT_MS },
    );
    accumulateRecords(records, res.pull.records);
    last = res;
    hasMore = !!res.pull.records.hasMore;
    if (!hasMore) break;
  }
  // hasMore is true here only if SYNC_MAX_ROUNDS ran out with history still
  // paging in — surfaced truthfully so the caller can prompt another Sync.
  last!.pull.records = { ...records, hasMore };
  return last!;
}

export function getProfile() {
  return apiClient.get<FinancialProfile>("/api/budget/profile");
}

export function updateProfile(input: Partial<Omit<FinancialProfile, "updatedAt">>) {
  return apiClient.patch<FinancialProfile>("/api/budget/profile", input);
}

export function listAdvice() {
  return apiClient.get<{ items: AdviceItem[] }>("/api/budget/advice").then((r) => r.items);
}

export function generateAdvice() {
  return apiClient.post<{ item: AdviceItem | null }>("/api/budget/advice/generate", undefined, {
    timeoutMs: LONG_REQUEST_TIMEOUT_MS,
  }).then((r) => r.item);
}

export function actOnAdvice(id: number, action: "accept" | "dismiss" | "done") {
  return apiClient.post<{ item: AdviceItem }>(`/api/budget/advice/${id}/${action}`).then((r) => r.item);
}

export function getLatestReview() {
  return apiClient.get<{ review: BudgetReview | null }>("/api/budget/reviews/latest").then((r) => r.review);
}

export function generateReview() {
  return apiClient.post<{ review: BudgetReview | null }>("/api/budget/reviews/generate", undefined, {
    timeoutMs: LONG_REQUEST_TIMEOUT_MS,
  }).then((r) => r.review);
}

export function applyReview(id: number) {
  return apiClient.post<{ review: BudgetReview }>(`/api/budget/reviews/${id}/apply`).then((r) => r.review);
}

/** Deletes an Ask conversation on the server (its turns and remembered figures). */
export function deleteChat(chatId: number) {
  return apiClient.delete<{ id: number; deleted: boolean }>(`/api/budget/chats/${chatId}`);
}
