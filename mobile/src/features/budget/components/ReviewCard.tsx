import * as Haptics from "expo-haptics";
import { ArrowRight, CheckCircle, ClipboardText } from "phosphor-react-native";
import { useCallback, useState } from "react";
import { ActivityIndicator } from "react-native";
import Animated from "react-native-reanimated";

import { Card } from "@/components/Card";
import { Skeleton } from "@/components/Skeleton";
import { applyReview, generateReview, getLatestReview } from "@/features/budget/api";
import type { BudgetReview } from "@/features/budget/types";
import { useResource } from "@/hooks/useResource";
import { disclosure, PressableScale } from "@/theme/motion";
import { Box, HStack, Stack, Text, type Tone } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";
import { formatRupiah } from "@/utils/currency";
import { formatShortDate } from "@/utils/date";

const TONE: Record<BudgetReview["metrics"][number]["tone"], Tone> = {
  good: "positive", watch: "tight", bad: "negative", info: "primary",
};

const day = (iso: string) => formatShortDate(new Date(`${iso}T00:00:00+07:00`));

/** Latest end-of-period review: health, movers, and the one-tap budget proposal. */
export function ReviewCard({ revision, onApplied }: { revision: number; onApplied: () => void }) {
  const theme = useTheme();
  // Wrapped: useResource's null means "not loaded", and a null review is a real answer.
  const fetcher = useCallback(async () => ({ review: await getLatestReview() }), []);
  const { data, loading, error } = useResource<{ review: BudgetReview | null }>(fetcher, "Couldn't load the review.", revision);
  const [override, setOverride] = useState<BudgetReview | null>(null);
  const [busy, setBusy] = useState<"generate" | "apply" | null>(null);
  const [note, setNote] = useState<string | null>(null);

  if (error) return null;
  if (loading && !data) return <Skeleton height={120} radius={theme.radius.md} />;
  const review = override ?? data?.review ?? null;

  const generate = async () => {
    setBusy("generate");
    setNote(null);
    try {
      const made = await generateReview();
      if (made) setOverride(made);
      else setNote("No finished pay period to review yet.");
    } catch {
      setNote("Couldn't build the review. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const apply = async () => {
    if (!review) return;
    setBusy("apply");
    try {
      setOverride(await applyReview(review.id));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onApplied();
    } catch {
      setNote("Couldn't apply the budgets. Try again.");
    } finally {
      setBusy(null);
    }
  };

  if (!review) {
    return (
      <Card>
        <Stack gap={2}>
          <Header />
          <Text variant="label" tone="muted">
            {note ?? "A review of each pay period arrives on its last night. You can also review the last finished one now."}
          </Text>
          <PressableScale onPress={generate} disabled={busy !== null} accessibilityRole="button" accessibilityLabel="Review last period">
            {busy === "generate" ? (
              <ActivityIndicator size="small" color={theme.colors.accent} />
            ) : (
              <Text variant="meta" tone="accent">
                Review last period →
              </Text>
            )}
          </PressableScale>
        </Stack>
      </Card>
    );
  }

  const { proposal } = review;
  const results = Object.entries(review.adviceResults).map(([status, n]) => `${n} ${status}`).join(" · ");

  return (
    <Card>
      <Stack gap={3}>
        <Header subtitle={`${day(review.period.startDate)} – ${day(review.period.endDate)}`} />

        <Stack gap={1}>
          {review.summary.map((line, i) => (
            <Text key={i} variant="label" tone="secondary">
              • {line}
            </Text>
          ))}
        </Stack>

        <HStack gap={2} wrap>
          {review.metrics.map((m) => (
            <Box key={m.key} p={2} radius="md" bg={theme.colors.neutral[900]} style={{ minWidth: "47%", flexGrow: 1 }}>
              <Text variant="caption" tone="muted">
                {m.label}
              </Text>
              <Text variant="bodyStrong" tone={TONE[m.tone]} numeric>
                {m.display}
              </Text>
            </Box>
          ))}
        </HStack>

        {review.movers.length > 0 ? (
          <Stack gap={1}>
            <Text variant="label" tone="muted">
              Biggest changes vs usual
            </Text>
            {review.movers.map((m) => (
              <HStack key={m.name} justify="space-between" gap={2}>
                <Text variant="caption" style={{ flex: 1 }} numberOfLines={1}>
                  {m.name}
                </Text>
                <Text variant="caption" tone={m.diff > 0 ? "negative" : "positive"} numeric>
                  {m.diff > 0 ? "+" : "−"}
                  {formatRupiah(Math.abs(m.diff))}
                </Text>
              </HStack>
            ))}
          </Stack>
        ) : null}

        {results ? (
          <Text variant="caption" tone="faint">
            Advice: {results}
          </Text>
        ) : null}

        {proposal.items.length > 0 ? (
          <Stack gap={2}>
            <Text variant="label" tone="muted">
              Proposed variable budgets
            </Text>
            {proposal.items.map((p) => (
              <HStack key={p.categoryId} align="center" gap={2}>
                <Stack flex={1}>
                  <Text variant="caption" numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text variant="caption" tone="faint">
                    avg {formatRupiah(p.average)} over {p.periods} period{p.periods === 1 ? "" : "s"}
                  </Text>
                </Stack>
                <Text variant="caption" tone="muted" numeric>
                  {formatRupiah(p.current)}
                </Text>
                <ArrowRight size={12} color={theme.colors.neutral[500]} />
                <Text variant="caption" numeric style={{ fontFamily: theme.fontFamily.medium }}>
                  {formatRupiah(p.proposed)}
                </Text>
              </HStack>
            ))}
            <Text variant="caption" tone="faint" numeric>
              Total {formatRupiah(proposal.totalCurrent)} → {formatRupiah(proposal.totalProposed)}, plus{" "}
              {formatRupiah(proposal.billsTotal)} of bills.
            </Text>
            {review.appliedAt ? (
              <Animated.View entering={disclosure.entering} layout={disclosure.layoutTransition}>
                <HStack align="center" gap={1.5}>
                  <CheckCircle size={16} weight="fill" color={theme.status.comfortable} />
                  <Text variant="label" tone="positive">
                    Applied to your budgets
                  </Text>
                </HStack>
              </Animated.View>
            ) : (
              <PressableScale onPress={apply} disabled={busy !== null} accessibilityRole="button" accessibilityLabel="Apply proposed budgets">
                <HStack align="center" justify="center" gap={1.5} py={3} radius="pill" bg={theme.colors.accent}>
                  {busy === "apply" ? <ActivityIndicator size="small" color={theme.colors.bg} /> : null}
                  <Text variant="bodyStrong" style={{ color: theme.colors.bg }}>
                    Apply these budgets
                  </Text>
                </HStack>
              </PressableScale>
            )}
          </Stack>
        ) : (
          <Text variant="caption" tone="faint">
            Your variable budgets already match your spending. No changes proposed.
          </Text>
        )}

        {note ? (
          <Text variant="caption" tone="negative">
            {note}
          </Text>
        ) : null}
      </Stack>
    </Card>
  );
}

function Header({ subtitle }: { subtitle?: string }) {
  const theme = useTheme();
  return (
    <HStack align="center" justify="space-between">
      <HStack align="center" gap={2}>
        <ClipboardText size={16} weight="fill" color={theme.colors.accent} />
        <Text variant="heading">Period review</Text>
      </HStack>
      {subtitle ? (
        <Text variant="caption" tone="faint">
          {subtitle}
        </Text>
      ) : null}
    </HStack>
  );
}
