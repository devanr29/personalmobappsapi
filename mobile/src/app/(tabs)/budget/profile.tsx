import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { Plus, Trash, WarningCircle } from "phosphor-react-native";
import { useCallback, useState, type ReactNode } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { Card } from "@/components/Card";
import { ErrorState } from "@/components/ErrorState";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Skeleton } from "@/components/Skeleton";
import { getProfile, listWallets, updateProfile, updateWallet } from "@/features/budget/api";
import { AmountField } from "@/features/budget/components/AmountField";
import { Chip, ChipRow } from "@/features/budget/components/Chip";
import { FieldInput } from "@/features/budget/components/FieldInput";
import type { FinancialProfile, InvestmentType, RiskTolerance, Wallet, WalletPurpose } from "@/features/budget/types";
import { parseIdr } from "@/features/budget/utils/parseIdr";
import { useResource } from "@/hooks/useResource";
import { PressableScale } from "@/theme/motion";
import { Box, HStack, Stack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";
import { Button } from "@/components/Button";

const RISKS: { value: RiskTolerance; label: string; hint: string }[] = [
  { value: "low", label: "Low", hint: "Keep the money safe, even if it grows slowly." },
  { value: "medium", label: "Medium", hint: "Some ups and downs are fine for better growth." },
  { value: "high", label: "High", hint: "Big swings are fine for long-term growth." },
];

const INVESTMENT_LABELS: Record<InvestmentType, string> = {
  deposito: "Deposito", rdpu: "Money market (RDPU)", sbn: "SBN retail", bond_fund: "Bond fund",
  index_fund: "Index fund", stocks: "Stocks", gold: "Gold", crypto: "Crypto", other: "Other",
};

const PURPOSES: { value: WalletPurpose; label: string }[] = [
  { value: "spending", label: "Spending" }, { value: "saving", label: "Saving" }, { value: "investment", label: "Investment" },
];

const amountText = (n: number | null) => (n == null ? "" : String(n));

type DebtDraft = { name: string; balance: string; rate: string; minPayment: string };
type InvestmentDraft = { type: InvestmentType; amount: string };

type Resource = { profile: FinancialProfile; wallets: Wallet[] };

export default function BudgetProfileScreen() {
  const theme = useTheme();
  const fetcher = useCallback(async (): Promise<Resource> => {
    const [profile, wallets] = await Promise.all([getProfile(), listWallets()]);
    return { profile, wallets };
  }, []);
  const { data, loading, error, refetch } = useResource<Resource>(fetcher, "Couldn't load your profile.");

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScreenHeader title="Financial profile" />
      {loading && !data ? (
        <Stack p={4} gap={3}>
          <Skeleton height={120} radius={theme.radius.md} />
          <Skeleton height={120} radius={theme.radius.md} />
        </Stack>
      ) : error || !data ? (
        <ErrorState message={error ?? "Couldn't load your profile."} onRetry={refetch} />
      ) : (
        <ProfileForm profile={data.profile} wallets={data.wallets} />
      )}
    </SafeAreaView>
  );
}

function ProfileForm({ profile, wallets }: { profile: FinancialProfile; wallets: Wallet[] }) {
  const theme = useTheme();
  const router = useRouter();
  const [income, setIncome] = useState(amountText(profile.monthlyIncome));
  const [fundTarget, setFundTarget] = useState(amountText(profile.emergencyFundTarget));
  const [fundWalletId, setFundWalletId] = useState(profile.emergencyFundWalletId);
  const [risk, setRisk] = useState(profile.riskTolerance);
  const [debts, setDebts] = useState<DebtDraft[]>(
    profile.debts.map((d) => ({ name: d.name, balance: String(d.balance), rate: String(d.ratePct), minPayment: d.minPayment ? String(d.minPayment) : "" })),
  );
  const [investments, setInvestments] = useState<InvestmentDraft[]>(
    profile.investments.map((i) => ({ type: i.type, amount: String(i.amount) })),
  );
  const [purposes, setPurposes] = useState<Record<number, WalletPurpose | null>>(
    Object.fromEntries(wallets.map((w) => [w.id, w.purpose])),
  );
  const [notes, setNotes] = useState(profile.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const optionalAmount = (text: string, label: string) => {
    if (!text.trim()) return null;
    const n = parseIdr(text);
    if (n === null) throw new Error(`${label}: enter an amount like 12jt or 12.000.000.`);
    return n;
  };

  const save = async () => {
    // Unmounting a focused input on router.back() crashes Android ("not a descendant of this view").
    Keyboard.dismiss();
    setFormError(null);
    let body: Parameters<typeof updateProfile>[0];
    try {
      body = {
        monthlyIncome: optionalAmount(income, "Monthly income"),
        emergencyFundTarget: optionalAmount(fundTarget, "Emergency fund target"),
        emergencyFundWalletId: fundWalletId,
        riskTolerance: risk,
        debts: debts.map((d) => {
          const ratePct = d.rate.trim() ? Number(d.rate.replace(",", ".")) : 0;
          if (!d.name.trim()) throw new Error("Each debt needs a name.");
          if (!Number.isFinite(ratePct) || ratePct < 0 || ratePct > 100) throw new Error(`${d.name}: interest must be 0–100 % a year.`);
          return {
            name: d.name.trim(), ratePct,
            balance: optionalAmount(d.balance, d.name) ?? 0,
            minPayment: optionalAmount(d.minPayment, `${d.name} minimum payment`) ?? 0,
          };
        }),
        investments: investments.map((i) => ({ type: i.type, amount: optionalAmount(i.amount, INVESTMENT_LABELS[i.type]) ?? 0 })),
        notes: notes.trim() || null,
      };
    } catch (e) {
      setFormError((e as Error).message);
      return;
    }
    setSaving(true);
    try {
      await Promise.all(
        wallets.filter((w) => purposes[w.id] !== w.purpose).map((w) => updateWallet(w.id, { purpose: purposes[w.id] })),
      );
      await updateProfile(body);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.back();
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Couldn't save your profile.");
    } finally {
      setSaving(false);
    }
  };

  const updateDebt = (index: number, patch: Partial<DebtDraft>) =>
    setDebts((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)));
  const updateInvestment = (index: number, patch: Partial<InvestmentDraft>) =>
    setInvestments((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)));

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: theme.spacing[4], gap: theme.spacing[5] }} keyboardShouldPersistTaps="handled">
        <Text variant="caption" tone="faint">
          The advisor uses this, together with your transactions, to give advice that fits you. Every field is optional.
        </Text>

        <Section title="Income" hint="Your usual take-home pay per month.">
          <AmountField compact rawText={income} onChangeRawText={setIncome} />
        </Section>

        <Section title="Emergency fund" hint="How much you want set aside, and the wallet that holds it.">
          <AmountField compact rawText={fundTarget} onChangeRawText={setFundTarget} />
          <ChipRow>
            <Chip label="No wallet" selected={fundWalletId === null} onPress={() => setFundWalletId(null)} />
            {wallets.map((w) => (
              <Chip key={w.id} label={w.name} selected={fundWalletId === w.id} onPress={() => setFundWalletId(w.id)} />
            ))}
          </ChipRow>
        </Section>

        <Section title="Wallet purposes" hint="What each wallet is for. Saving and investment balances count as money put aside.">
          {wallets.map((w) => (
            <Stack key={w.id} gap={1.5}>
              <Text variant="label">{w.name}</Text>
              <HStack gap={2}>
                {PURPOSES.map((p) => (
                  <Chip
                    key={p.value}
                    label={p.label}
                    selected={purposes[w.id] === p.value}
                    onPress={() => setPurposes((prev) => ({ ...prev, [w.id]: prev[w.id] === p.value ? null : p.value }))}
                  />
                ))}
              </HStack>
            </Stack>
          ))}
        </Section>

        <Section title="Risk tolerance" hint={RISKS.find((r) => r.value === risk)?.hint ?? "How much ups and downs you can live with."}>
          <HStack gap={2}>
            {RISKS.map((r) => (
              <Chip key={r.value} label={r.label} selected={risk === r.value} onPress={() => setRisk(risk === r.value ? null : r.value)} />
            ))}
          </HStack>
        </Section>

        <Section
          title="Debts"
          hint="Loans, credit cards, paylater. Interest is the yearly rate."
          onAdd={() => setDebts((prev) => [...prev, { name: "", balance: "", rate: "", minPayment: "" }])}
        >
          {debts.map((d, i) => (
            <RowCard key={i} onRemove={() => setDebts((prev) => prev.filter((_, j) => j !== i))}>
              <FieldInput value={d.name} onChangeText={(name) => updateDebt(i, { name })} placeholder="Name, e.g. Credit card" maxLength={60} />
              <Text variant="caption" tone="muted">Balance owed</Text>
              <AmountField compact rawText={d.balance} onChangeRawText={(balance) => updateDebt(i, { balance })} />
              <HStack gap={2}>
                <Stack flex={1} gap={1}>
                  <Text variant="caption" tone="muted">Interest % / year</Text>
                  <FieldInput value={d.rate} onChangeText={(rate) => updateDebt(i, { rate })} placeholder="e.g. 21" keyboardType="decimal-pad" />
                </Stack>
                <Stack flex={1} gap={1}>
                  <Text variant="caption" tone="muted">Minimum / month</Text>
                  <FieldInput value={d.minPayment} onChangeText={(minPayment) => updateDebt(i, { minPayment })} placeholder="e.g. 500rb" keyboardType="numbers-and-punctuation" />
                </Stack>
              </HStack>
            </RowCard>
          ))}
        </Section>

        <Section
          title="Investments"
          hint="What you already hold, by type."
          onAdd={() => setInvestments((prev) => [...prev, { type: "deposito", amount: "" }])}
        >
          {investments.map((inv, i) => (
            <RowCard key={i} onRemove={() => setInvestments((prev) => prev.filter((_, j) => j !== i))}>
              <ChipRow>
                {(Object.keys(INVESTMENT_LABELS) as InvestmentType[]).map((t) => (
                  <Chip key={t} label={INVESTMENT_LABELS[t]} selected={inv.type === t} onPress={() => updateInvestment(i, { type: t })} />
                ))}
              </ChipRow>
              <AmountField compact rawText={inv.amount} onChangeRawText={(amount) => updateInvestment(i, { amount })} />
            </RowCard>
          ))}
        </Section>

        <Section title="Notes" hint="Goals or context, e.g. saving for a house in 2028.">
          <FieldInput value={notes} onChangeText={setNotes} placeholder="Anything the advisor should know" multiline maxLength={1000} />
        </Section>

        {formError ? (
          <HStack align="center" gap={2}>
            <WarningCircle size={16} color={theme.status.short} />
            <Text variant="label" tone="negative" style={{ flex: 1 }}>
              {formError}
            </Text>
          </HStack>
        ) : null}

        <Button title="Save" onPress={save} disabled={saving} loading={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Section({ title, hint, onAdd, children }: { title: string; hint: string; onAdd?: () => void; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Stack gap={3}>
      <HStack align="center" justify="space-between" gap={2}>
        <Stack gap={0.5} style={{ flex: 1 }}>
          <Text variant="cardTitle">{title}</Text>
          <Text variant="caption" tone="muted">
            {hint}
          </Text>
        </Stack>
        {onAdd ? (
          <PressableScale onPress={onAdd} accessibilityRole="button" accessibilityLabel={`Add ${title.toLowerCase()}`}>
            <Box p={2} radius="pill" bg={theme.colors.neutral[800]}>
              <Plus size={16} color={theme.colors.accent} weight="bold" />
            </Box>
          </PressableScale>
        ) : null}
      </HStack>
      {children}
    </Stack>
  );
}

function RowCard({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
  const theme = useTheme();
  return (
    <Card>
      <Stack gap={2}>
        {children}
        <PressableScale onPress={onRemove} accessibilityRole="button" accessibilityLabel="Remove">
          <HStack align="center" gap={1.5}>
            <Trash size={14} color={theme.status.short} />
            <Text variant="caption" tone="negative">
              Remove
            </Text>
          </HStack>
        </PressableScale>
      </Stack>
    </Card>
  );
}
