import * as Haptics from "expo-haptics";
import { CheckCircle, Lightbulb, XCircle } from "phosphor-react-native";
import { useCallback, useState } from "react";
import { ActivityIndicator } from "react-native";
import Animated from "react-native-reanimated";

import { Card } from "@/components/Card";
import { Meter } from "@/components/charts";
import { Skeleton } from "@/components/Skeleton";
import { actOnAdvice, generateAdvice, listAdvice } from "@/features/budget/api";
import type { AdviceItem, AdviceStatus } from "@/features/budget/types";
import { useResource } from "@/hooks/useResource";
import { disclosure, PressableScale } from "@/theme/motion";
import { HStack, Stack, Text, type Tone } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";
import { formatRupiah } from "@/utils/currency";

const SETTLED_SHOWN = 3;
const SETTLED_LABEL: Partial<Record<AdviceStatus, { label: string; tone: Tone }>> = {
  done: { label: "Done", tone: "positive" },
  missed: { label: "Missed", tone: "negative" },
  expired: { label: "Expired", tone: "faint" },
};

/** Advisor suggestions: accept or dismiss, live progress once accepted,
 *  and the last few outcomes. The 23:59 job adds and settles items. */
export function AdviceSection({ revision }: { revision: number }) {
  const theme = useTheme();
  const fetcher = useCallback(() => listAdvice(), []);
  const { data, loading, error } = useResource<AdviceItem[]>(fetcher, "Couldn't load advice.", revision);
  const [overrides, setOverrides] = useState<Record<number, AdviceItem>>({});
  const [added, setAdded] = useState<AdviceItem[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const [askedEmpty, setAskedEmpty] = useState(false);

  if (error) return null;
  if (loading && !data) return <Skeleton height={140} radius={theme.radius.md} />;

  const items = [...added, ...(data ?? []).filter((d) => !added.some((a) => a.id === d.id))].map((i) => overrides[i.id] ?? i);
  const active = items.filter((i) => i.status === "open" || i.status === "accepted");
  const settled = items.filter((i) => SETTLED_LABEL[i.status]).slice(0, SETTLED_SHOWN);

  const act = async (item: AdviceItem, action: "accept" | "dismiss" | "done") => {
    setBusyId(item.id);
    try {
      const next = await actOnAdvice(item.id, action);
      (action === "dismiss"
        ? Haptics.selectionAsync()
        : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      ).catch(() => {});
      setOverrides((prev) => ({ ...prev, [item.id]: next }));
    } catch {
      // Card stays as it was; the buttons remain available to retry.
    } finally {
      setBusyId(null);
    }
  };

  const ask = async () => {
    setAsking(true);
    setAskedEmpty(false);
    try {
      const item = await generateAdvice();
      if (item) setAdded((prev) => [item, ...prev]);
      else setAskedEmpty(true);
    } catch {
      setAskedEmpty(true);
    } finally {
      setAsking(false);
    }
  };

  return (
    <Stack gap={3}>
      <HStack align="center" justify="space-between">
        <HStack align="center" gap={2}>
          <Lightbulb size={16} weight="fill" color={theme.colors.accent} />
          <Text variant="heading">Advice</Text>
        </HStack>
        {active.length < 3 ? (
          <PressableScale onPress={ask} disabled={asking} accessibilityRole="button" accessibilityLabel="Ask for new advice">
            {asking ? (
              <ActivityIndicator size="small" color={theme.colors.accent} />
            ) : (
              <Text variant="meta" tone="accent">
                New suggestion
              </Text>
            )}
          </PressableScale>
        ) : null}
      </HStack>

      {active.length === 0 ? (
        <Text variant="label" tone="muted">
          {askedEmpty
            ? "Nothing to suggest right now — your numbers look fine."
            : "No open advice. New suggestions arrive with the nightly check-in."}
        </Text>
      ) : null}

      {active.map((item) => (
        <Animated.View key={item.id} layout={disclosure.layoutTransition} entering={disclosure.entering} exiting={disclosure.exiting}>
          <AdviceCard item={item} busy={busyId === item.id} onAct={(action) => act(item, action)} />
        </Animated.View>
      ))}

      {settled.length > 0 ? (
        <Stack gap={1.5}>
          <Text variant="label" tone="muted">
            Recent results
          </Text>
          {settled.map((item) => (
            <HStack key={item.id} gap={2} align="flex-start">
              <Text variant="caption" tone={SETTLED_LABEL[item.status]!.tone} style={{ width: 56 }}>
                {SETTLED_LABEL[item.status]!.label}
              </Text>
              <Stack flex={1} gap={0.5}>
                <Text variant="caption">{item.title}</Text>
                {item.outcome ? (
                  <Text variant="caption" tone="faint">
                    {item.outcome}
                  </Text>
                ) : null}
              </Stack>
            </HStack>
          ))}
        </Stack>
      ) : null}
    </Stack>
  );
}

function AdviceCard({ item, busy, onAct }: { item: AdviceItem; busy: boolean; onAct: (a: "accept" | "dismiss" | "done") => void }) {
  const theme = useTheme();
  const accepted = item.status === "accepted";
  const allocation = item.metric.type === "manual" ? item.metric.allocation : undefined;
  const amount = item.metric.type === "manual" ? item.metric.amount ?? 0 : 0;

  return (
    <Card>
      <Stack gap={2}>
        <Text variant="cardTitle">{item.title}</Text>
        <Text variant="label" tone="secondary">
          {item.body}
        </Text>
        {allocation && amount > 0 ? (
          <Stack gap={1}>
            {allocation.map((a) => (
              <HStack key={a.type} justify="space-between" align="flex-start" gap={2}>
                <Text variant="caption" tone="muted" style={{ flex: 1 }}>
                  {a.type} · {a.pct}%
                </Text>
                <Text variant="caption" numeric>
                  {formatRupiah(Math.round((amount * a.pct) / 100))}
                </Text>
              </HStack>
            ))}
          </Stack>
        ) : null}
        {accepted && item.progress ? <Progress item={item} /> : null}
        <HStack gap={2} justify="flex-end" align="center">
          {busy ? <ActivityIndicator size="small" color={theme.colors.accent} /> : null}
          <ActionButton label="Dismiss" IconComponent={XCircle} disabled={busy} onPress={() => onAct("dismiss")} />
          {accepted ? (
            item.metric.type === "manual" ? (
              <ActionButton label="Mark done" IconComponent={CheckCircle} primary disabled={busy} onPress={() => onAct("done")} />
            ) : (
              <Text variant="caption" tone="faint">
                Tracking
              </Text>
            )
          ) : (
            <ActionButton label="Accept" IconComponent={CheckCircle} primary disabled={busy} onPress={() => onAct("accept")} />
          )}
        </HStack>
      </Stack>
    </Card>
  );
}

function Progress({ item }: { item: AdviceItem }) {
  const theme = useTheme();
  const p = item.progress!;
  if ("capPerDay" in p) {
    if (p.days === 0) {
      return (
        <Text variant="caption" tone="faint">
          Tracking starts tomorrow: at most {formatRupiah(p.capPerDay)}/day.
        </Text>
      );
    }
    const color = p.onTrack ? theme.status.comfortable : theme.status.short;
    return (
      <Stack gap={1}>
        <Meter value={p.capPerDay > 0 ? p.avgPerDay / p.capPerDay : 1} color={color} />
        <Text variant="caption" tone="muted" numeric>
          {formatRupiah(p.avgPerDay)}/day over {p.days} day{p.days === 1 ? "" : "s"} · cap {formatRupiah(p.capPerDay)}
        </Text>
      </Stack>
    );
  }
  return (
    <Stack gap={1}>
      <Meter value={p.pct} color={theme.colors.accent} />
      <Text variant="caption" tone="muted" numeric>
        {formatRupiah(p.balance)} of {formatRupiah(p.target)}
      </Text>
    </Stack>
  );
}

function ActionButton({
  label, IconComponent, onPress, primary, disabled,
}: { label: string; IconComponent: typeof CheckCircle; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  const theme = useTheme();
  return (
    <PressableScale onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}>
      <HStack
        align="center"
        gap={1.5}
        px={3}
        py={1.5}
        radius="pill"
        bg={primary ? theme.colors.accent : theme.colors.neutral[800]}
        style={{ opacity: disabled ? 0.5 : 1 }}
      >
        <IconComponent size={14} weight="bold" color={primary ? theme.colors.bg : theme.colors.neutral[300]} />
        <Text variant="label" style={{ color: primary ? theme.colors.bg : theme.colors.neutral[300] }}>
          {label}
        </Text>
      </HStack>
    </PressableScale>
  );
}
