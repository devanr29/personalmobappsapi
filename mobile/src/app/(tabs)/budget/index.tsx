import { useCallback, useRef, useState, type ReactNode } from "react";
import { useRouter } from "expo-router";
import { CaretRight, GearSix, Plus, Sparkle } from "phosphor-react-native";
import { Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AskBar } from "@/components/AskBar";
import { Button } from "@/components/Button";
import { ChipGroup } from "@/components/Chip";
import { IconButton } from "@/components/IconButton";
import { Card } from "@/components/Card";
import { CollapsibleSection } from "@/components/CollapsibleSection";
import { FAB } from "@/components/FAB";
import { StackedBar } from "@/components/charts";
import { ListScreen } from "@/components/ListScreen";
import { Skeleton } from "@/components/Skeleton";
import { useBudgetRevision } from "@/features/budget/BudgetProvider";
import {
  createTransaction, getBreakdown, getLatestReview, listBills, listCategories, listTransactions, payBill, payCategory, snapshotFromBreakdown, unpayBill, unpayCategory,
} from "@/features/budget/api";
import { AdviceSection } from "@/features/budget/components/AdviceSection";
import { AdvisorPanel } from "@/features/budget/components/AdvisorPanel";
import { ReviewCard } from "@/features/budget/components/ReviewCard";
import { AiInsightsCard } from "@/features/budget/components/AiInsightsCard";
import { AttachTransactionSheet, type AttachMode, type AttachTarget } from "@/features/budget/components/AttachTransactionSheet";
import { BudgetItemSheet } from "@/features/budget/components/BudgetItemSheet";
import { FixedBudgetCard } from "@/features/budget/components/FixedBudgetCard";
import { MarkPaidSheet } from "@/features/budget/components/MarkPaidSheet";
import { SyncPill } from "@/features/budget/components/SyncPill";
import { TodayHero } from "@/features/budget/components/TodayHero";
import { TransactionRow } from "@/features/budget/components/TransactionRow";
import { TransactionSheet } from "@/features/budget/components/TransactionSheet";
import { VariableCategoryCard } from "@/features/budget/components/VariableCategoryCard";
import type { Bill, BudgetBreakdown, BudgetReview, BudgetVariableItem, Category, Transaction, Wallet } from "@/features/budget/types";
import { useResource } from "@/hooks/useResource";
import { PressableScale } from "@/theme/motion";
import { Box, HStack, Stack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";
import { formatRupiah } from "@/utils/currency";
import { wibDayKey, wibParts } from "@/utils/date";

// A single GET /breakdown carries the summary, wallet balances, and unread
// alert count together (see features/budget/serializers.py's
// camel_budget_breakdown) — this screen used to fire 4 parallel requests
// (getSummary + getBreakdown + listWallets + listAlerts), which meant the
// backend computed the ~9-query build_period_view() aggregate twice per
// screen load. Bills/categories are two extra small requests — they carry
// the ids and editable fields (amount/monthlyLimit) that the breakdown's
// serialized line items intentionally don't (see serializers.py), needed
// for the Fixed/Variable budget sections' edit sheets.
type OverviewResource = {
  breakdown: BudgetBreakdown | null;
  bills: Bill[];
  categories: Category[];
  todayTxns: Transaction[];
  review: BudgetReview | null;
};

type BudgetView = "today" | "plan" | "advisor";
const VIEWS = [
  { value: "today", label: "Today" },
  { value: "plan", label: "Plan" },
  { value: "advisor", label: "Advisor" },
] as const;
const TODAY_TXN_LIMIT = 5;

// Placeholder for the sheets' `target` prop while they're hidden.
const EMPTY_TARGET: AttachTarget = { kind: "bill", id: 0, name: "", amount: 0 };

export default function BudgetOverviewScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { revision, invalidate } = useBudgetRevision();
  const [view, setView] = useState<BudgetView>("today");
  const [visited, setVisited] = useState<Record<BudgetView, boolean>>({ today: true, plan: false, advisor: false });
  const showView = (next: BudgetView) => {
    setVisited((prev) => (prev[next] ? prev : { ...prev, [next]: true }));
    setView(next);
  };
  const [addSheetVisible, setAddSheetVisible] = useState(false);
  const [budgetSheet, setBudgetSheet] = useState<{ itemKind: "category" | "bill"; editing: Category | Bill | null } | null>(null);
  const [payPendingBillId, setPayPendingBillId] = useState<number | null>(null);
  const [payPendingCategoryId, setPayPendingCategoryId] = useState<number | null>(null);
  const [attachTarget, setAttachTarget] = useState<AttachTarget | null>(null);
  const [attachMode, setAttachMode] = useState<AttachMode>("pay");
  const [markPaidTarget, setMarkPaidTarget] = useState<AttachTarget | null>(null);
  // iOS can't present a Modal while another is still animating out, so
  // MarkPaidSheet's "Attach existing" hands off via its onDismiss there.
  const queuedAttach = useRef<AttachTarget | null>(null);

  const fetcher = useCallback(async (): Promise<OverviewResource> => {
    const [breakdown, bills, categories, today, review] = await Promise.all([
      getBreakdown(), listBills(), listCategories("variable"),
      listTransactions({ from: wibDayKey(new Date()), limit: TODAY_TXN_LIMIT }),
      getLatestReview().catch(() => null), // the Plan banner is optional; never fail the screen for it
    ]);
    return { breakdown, bills, categories, todayTxns: today.items, review };
  }, []);
  const { data, loading, error, refetch } = useResource<OverviewResource>(fetcher, "Couldn't load your budget.", revision);

  const handleSaved = () => {
    invalidate();
    refetch();
  };

  const billTarget = (bill: Bill): AttachTarget => ({ kind: "bill", id: bill.id, name: bill.name, amount: bill.amount });
  const categoryTarget = (item: BudgetVariableItem): AttachTarget => ({
    kind: "category", id: item.categoryId as number, name: item.name,
    amount: item.limit ?? item.remaining + item.spent - item.overBudget, spent: item.spent,
  });

  const openAttach = (target: AttachTarget, mode: AttachMode) => {
    setAttachMode(mode);
    setAttachTarget(target);
  };

  // Marking paid asks how first (MarkPaidSheet); un-marking a paid card
  // happens straight away, as before.
  const handleTogglePaid = async (bill: Bill, paidThisPeriod: boolean) => {
    if (!paidThisPeriod) {
      setMarkPaidTarget(billTarget(bill));
      return;
    }
    setPayPendingBillId(bill.id);
    try {
      await unpayBill(bill.id);
      handleSaved();
    } catch {
      // No per-card error slot to surface this in — the card just stays in
      // its last known-good (unchanged) state on failure.
    } finally {
      setPayPendingBillId(null);
    }
  };

  const handleLogSpend = async (categoryId: number, amount: number, walletId: number) => {
    await createTransaction({ amount, direction: "expense", categoryId, walletId });
    handleSaved();
  };

  const handlePayAmount = async (bill: Bill, amount: number, walletId: number) => {
    await payBill(bill.id, { amount, walletId });
    handleSaved();
  };

  const handleToggleCategoryPaid = async (item: BudgetVariableItem) => {
    const categoryId = item.categoryId as number;
    if (!item.paid) {
      setMarkPaidTarget(categoryTarget(item));
      return;
    }
    setPayPendingCategoryId(categoryId);
    try {
      await unpayCategory(categoryId);
      handleSaved();
    } catch {
      // No per-card error slot to surface this in — the card just stays in
      // its last known-good (unchanged) state on failure.
    } finally {
      setPayPendingCategoryId(null);
    }
  };

  const handlePayCategoryAmount = async (categoryId: number, amount: number, walletId: number, createTransactionFlag: boolean) => {
    await payCategory(categoryId, { amount, walletId, createTransaction: createTransactionFlag });
    handleSaved();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ListScreen
        data={data}
        loading={loading}
        error={error}
        refetch={refetch}
        skeleton={
          <Stack gap={5}>
            <HStack justify="space-between" align="center">
              <Skeleton height={38} width={140} radius={theme.radius.sm} />
              <Skeleton height={40} width={120} radius={theme.radius.pill} />
            </HStack>
            <Skeleton height={44} radius={theme.radius.pill} />
            <Skeleton height={168} radius={theme.radius.lg} />
            <HStack gap={3}>
              <Skeleton height={92} width={148} radius={theme.radius.lg} />
              <Skeleton height={92} width={148} radius={theme.radius.lg} />
            </HStack>
            <Skeleton height={220} radius={theme.radius.lg} />
          </Stack>
        }
      >
        {({ breakdown, bills, categories, todayTxns, review }) => {
          const summary = breakdown ? snapshotFromBreakdown(breakdown) : null;
          const wallets = breakdown?.wallets ?? [];
          const unreadAlerts = breakdown?.unreadAlertCount ?? 0;
          const categoryById = new Map(categories.map((c) => [c.id, c]));
          const stillOwedBillIds = new Set((breakdown?.stillOwed ?? []).map((e) => e.billId).filter((id): id is number => id != null));
          return (
          <ScrollView contentContainerStyle={{ padding: theme.spacing[5], paddingTop: theme.spacing[4], paddingBottom: theme.spacing[12] + theme.spacing[8], gap: theme.spacing[5] }}>
            <HStack align="center" justify="space-between" gap={2}>
              <Text variant="display" accessibilityRole="header">Budget</Text>
              <HStack align="center" gap={2}>
                <SyncPill onSynced={handleSaved} />
                <View>
                  <IconButton
                    IconComponent={GearSix}
                    onPress={() => router.push("/budget/settings")}
                    accessibilityLabel={unreadAlerts > 0 ? `Budget settings, ${unreadAlerts} unread alerts` : "Budget settings"}
                  />
                  {unreadAlerts > 0 ? (
                    <View
                      pointerEvents="none"
                      style={{
                        position: "absolute", top: 8, right: 9, width: 9, height: 9,
                        borderRadius: theme.radius.full, backgroundColor: theme.status.short,
                        borderWidth: 1.5, borderColor: theme.colors.bg,
                      }}
                    />
                  ) : null}
                </View>
              </HStack>
            </HStack>

            {summary ? <ChipGroup layout="fill" options={VIEWS} value={view} onChange={showView} accessibilityLabel="Budget views" /> : null}

            {!summary ? (
              <Card>
                <Stack gap={2}>
                  <Text variant="cardTitle">No budget set up yet</Text>
                  <Text variant="label" tone="muted">
                    Wallets and categories haven&rsquo;t been configured yet.
                  </Text>
                  <Button title="Set up budget" trailingArrow onPress={() => router.push("/budget/setup")} style={{ marginTop: theme.spacing[2] }} />
                </Stack>
              </Card>
            ) : (
              <>
                <ViewPane visible={view === "today"} mounted={visited.today}>
                    <TodayHero today={breakdown?.today ?? null} summary={summary} />
                    <TodayTransactions items={todayTxns} onSeeAll={() => router.push("/budget/transactions")} />
                    {wallets.length > 0 ? <WalletStrip wallets={wallets} /> : null}
                </ViewPane>
                <ViewPane visible={view === "plan"} mounted={visited.plan}>
                    {review && !review.appliedAt && review.proposal.items.length > 0 ? (
                      <ProposalBanner count={review.proposal.items.length} onPress={() => showView("advisor")} />
                    ) : null}
                    {breakdown ? <Composition breakdown={breakdown} /> : null}

                    <CollapsibleSection
                      title="Fixed budget"
                      summary={fixedSummary(bills, stillOwedBillIds)}
                      addLabel="Add fixed budget"
                      onAdd={() => setBudgetSheet({ itemKind: "bill", editing: null })}
                    >
                      {sortBills(bills, stillOwedBillIds).map((bill) => (
                        <FixedBudgetCard
                          key={bill.id}
                          bill={bill}
                          paidThisPeriod={!stillOwedBillIds.has(bill.id)}
                          periodAmount={breakdown?.billPeriodAmounts?.[String(bill.id)]}
                          payPending={payPendingBillId === bill.id}
                          wallets={wallets}
                          onEdit={() => setBudgetSheet({ itemKind: "bill", editing: bill })}
                          onTogglePaid={() => handleTogglePaid(bill, !stillOwedBillIds.has(bill.id))}
                          onPayAmount={(amount, walletId) => handlePayAmount(bill, amount, walletId)}
                          onAttachTransaction={() => openAttach(billTarget(bill), "pay")}
                        />
                      ))}
                    </CollapsibleSection>

                    <CollapsibleSection
                      title="Variable budget"
                      summary={variableSummary(breakdown)}
                      addLabel="Add variable budget"
                      onAdd={() => setBudgetSheet({ itemKind: "category", editing: null })}
                    >
                      {(breakdown?.remainingVar ?? []).length === 0 ? (
                        <Text variant="label" tone="muted">
                          No variable budgets yet — add one below.
                        </Text>
                      ) : (
                        (breakdown?.remainingVar ?? []).map((item) => (
                          <VariableCategoryCard
                            key={item.categoryId ?? item.name}
                            item={item}
                            category={item.categoryId != null ? categoryById.get(item.categoryId) : undefined}
                            wallets={wallets}
                            payPending={payPendingCategoryId === item.categoryId}
                            onEdit={() => {
                              const category = item.categoryId != null ? categoryById.get(item.categoryId) : undefined;
                              if (category) setBudgetSheet({ itemKind: "category", editing: category });
                            }}
                            onLogSpend={(amount, walletId) => handleLogSpend(item.categoryId as number, amount, walletId)}
                            onAttachSpend={() => openAttach(categoryTarget(item), "spend")}
                            onTogglePaid={() => handleToggleCategoryPaid(item)}
                            onPayAmount={(amount, walletId, createTransactionFlag) =>
                              handlePayCategoryAmount(item.categoryId as number, amount, walletId, createTransactionFlag)
                            }
                          />
                        ))
                      )}
                    </CollapsibleSection>
                </ViewPane>
                <ViewPane visible={view === "advisor"} mounted={visited.advisor}>
                    <AskBar label="Ask your advisor" onPress={() => router.push("/budget/ask")} />
                    <AdvisorPanel revision={revision} />
                    <AdviceSection revision={revision} />
                    <ReviewCard revision={revision} onApplied={handleSaved} />
                    <AiInsightsCard revision={revision} />
                    <LinkRow label="Trends" hint="Spending charts, calendar and category patterns" onPress={() => router.push("/budget/insights")} />
                </ViewPane>
              </>
            )}
          </ScrollView>
          );
        }}
      </ListScreen>
      <FAB IconComponent={Plus} onPress={() => setAddSheetVisible(true)} accessibilityLabel="Add transaction" />
      <TransactionSheet visible={addSheetVisible} onClose={() => setAddSheetVisible(false)} onSaved={handleSaved} />
      <BudgetItemSheet
        visible={budgetSheet !== null}
        onClose={() => setBudgetSheet(null)}
        onSaved={handleSaved}
        itemKind={budgetSheet?.itemKind ?? "category"}
        editing={budgetSheet?.editing}
      />
      <MarkPaidSheet
        visible={markPaidTarget !== null}
        onClose={() => setMarkPaidTarget(null)}
        onPaid={handleSaved}
        onChooseAttach={() => {
          if (markPaidTarget) {
            if (Platform.OS === "ios") queuedAttach.current = markPaidTarget;
            else openAttach(markPaidTarget, "pay");
          }
          setMarkPaidTarget(null);
        }}
        onDismiss={() => {
          const target = queuedAttach.current;
          queuedAttach.current = null;
          if (target) openAttach(target, "pay");
        }}
        target={markPaidTarget ?? EMPTY_TARGET}
      />
      <AttachTransactionSheet
        visible={attachTarget !== null}
        onClose={() => setAttachTarget(null)}
        onAttached={handleSaved}
        target={attachTarget ?? EMPTY_TARGET}
        mode={attachMode}
      />
    </SafeAreaView>
  );
}

function fixedSummary(bills: Bill[], stillOwedBillIds: Set<number>): string {
  const total = bills.reduce((sum, b) => sum + b.amount, 0);
  const unpaidCount = bills.filter((b) => stillOwedBillIds.has(b.id)).length;
  const base = `${bills.length} item${bills.length === 1 ? "" : "s"} · ${formatRupiah(total)}`;
  return unpaidCount > 0 ? `${base} · ${unpaidCount} unpaid` : base;
}

function variableSummary(breakdown: BudgetBreakdown | null): string {
  const items = breakdown?.remainingVar ?? [];
  const left = breakdown?.totalVarRemaining ?? 0;
  return `${items.length} item${items.length === 1 ? "" : "s"} · ${formatRupiah(left)} left`;
}

/** One of the three views. Mounted on first visit, then kept mounted and
 *  hidden, so switching back doesn't replay its count-ups and entrances or
 *  refetch its data. The switcher's sliding pill is the transition. */
function ViewPane({ visible, mounted, children }: { visible: boolean; mounted: boolean; children: ReactNode }) {
  const theme = useTheme();
  if (!mounted) return null;
  return <View style={{ display: visible ? "flex" : "none", gap: theme.spacing[6] }}>{children}</View>;
}

function WalletStrip({ wallets }: { wallets: Wallet[] }) {
  const theme = useTheme();
  const total = wallets.reduce((sum, w) => sum + w.balance, 0);
  return (
    <Stack gap={4}>
      <HStack align="baseline" justify="space-between">
        <Text variant="title">Wallets</Text>
        <Text variant="label" tone="muted" numeric>
          {formatRupiah(total)}
        </Text>
      </HStack>
      <HStack gap={3} wrap>
        {wallets.map((w, i) => (
          <Box key={w.id} flex={1} style={{ minWidth: 140 }}>
            <Card variant={i % 2 === 0 ? "tint" : "lavender"}>
              <Stack gap={1}>
                <Text variant="label" tone="muted" numberOfLines={1}>
                  {w.name}
                </Text>
                <Text variant="heading" numeric numberOfLines={1} adjustsFontSizeToFit style={{ color: w.balance < 0 ? theme.status.short : theme.colors.text }}>
                  {formatRupiah(w.balance)}
                </Text>
              </Stack>
            </Card>
          </Box>
        ))}
      </HStack>
    </Stack>
  );
}

/** Points at an unapplied budget proposal from the latest period review. */
function ProposalBanner({ count, onPress }: { count: number; onPress: () => void }) {
  const theme = useTheme();
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel="Open the budget proposal in Advisor">
      <HStack
        align="center"
        gap={3}
        p={4}
        radius="lg"
        bg={theme.colors.tileTint}
      >
        <Sparkle size={18} weight="fill" color={theme.colors.accent} />
        <Stack flex={1} gap={0.5}>
          <Text variant="bodyStrong">New budget proposal</Text>
          <Text variant="caption" tone="muted">
            Your period review suggests {count} variable budget change{count === 1 ? "" : "s"}.
          </Text>
        </Stack>
        <CaretRight size={16} color={theme.colors.accent} />
      </HStack>
    </PressableScale>
  );
}

/** Unpaid bills first, soonest due first; paid ones after, by due day. */
function sortBills(bills: Bill[], stillOwed: Set<number>): Bill[] {
  const today = wibParts(new Date()).day;
  // shortcut: treats every month as 31 days, so order can be off by a day near month end; fine for sorting.
  const daysUntil = (b: Bill) => (b.dueDay == null ? 99 : (b.dueDay - today + 31) % 31);
  return [...bills].sort(
    (a, b) => Number(stillOwed.has(b.id)) - Number(stillOwed.has(a.id)) || daysUntil(a) - daysUntil(b),
  );
}

function Composition({ breakdown }: { breakdown: BudgetBreakdown }) {
  const theme = useTheme();
  const [accent, second] = theme.chart.categorical;

  return (
    <Card>
      <Stack gap={3}>
        <Text variant="heading">Where it&rsquo;s going</Text>
        <StackedBar
          segments={[
            { value: Math.max(0, breakdown.freeMoney), color: accent },
            { value: Math.max(0, breakdown.totalDeductions), color: second },
          ]}
          total={breakdown.remaining}
        />
        <HStack gap={4}>
          <LegendSwatch color={accent} label="Free" amount={breakdown.freeMoney} />
          <LegendSwatch color={second} label="Deductions" amount={breakdown.totalDeductions} />
        </HStack>
      </Stack>
    </Card>
  );
}

function LegendSwatch({ color, label, amount }: { color: string; label: string; amount: number }) {
  const theme = useTheme();
  return (
    <HStack align="center" gap={1.5} style={{ flex: 1 }}>
      <View style={{ width: 8, height: 8, borderRadius: theme.radius.full, backgroundColor: color }} />
      <Stack>
        <Text variant="caption" tone="muted">
          {label}
        </Text>
        <Text variant="meta" numeric>
          {formatRupiah(amount)}
        </Text>
      </Stack>
    </HStack>
  );
}


function TodayTransactions({ items, onSeeAll }: { items: Transaction[]; onSeeAll: () => void }) {
  const theme = useTheme();
  return (
    <Card padding={0}>
      <HStack align="center" justify="space-between" px={4} pt={4} pb={1}>
        <Text variant="cardTitle">Logged today</Text>
        <Button variant="ghost" title="See all" accessibilityLabel="See all transactions" onPress={onSeeAll} />
      </HStack>
      {items.length === 0 ? (
        <Text variant="label" tone="muted" style={{ paddingHorizontal: theme.spacing[4], paddingBottom: theme.spacing[3] }}>
          Nothing logged today yet.
        </Text>
      ) : (
        items.map((txn) => <TransactionRow key={txn.id} txn={txn} />)
      )}
    </Card>
  );
}

function LinkRow({ label, hint, onPress }: { label: string; hint: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Card>
        <HStack align="center" gap={3}>
          <Stack flex={1} gap={0.5}>
            <Text variant="cardTitle">{label}</Text>
            <Text variant="caption" tone="faint">
              {hint}
            </Text>
          </Stack>
          <CaretRight size={16} color={theme.colors.neutral[500]} />
        </HStack>
      </Card>
    </PressableScale>
  );
}
