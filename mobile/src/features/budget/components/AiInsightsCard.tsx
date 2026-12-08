import { useCallback, useState } from "react";
import { ArrowClockwise, Sparkle } from "phosphor-react-native";
import { ActivityIndicator } from "react-native";

import { Card } from "@/components/Card";
import { Skeleton } from "@/components/Skeleton";
import { getAiInsights } from "@/features/budget/api";
import type { AiInsights } from "@/features/budget/types";
import { useResource } from "@/hooks/useResource";
import { PressableScale } from "@/theme/motion";
import { HStack, Stack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

type AiResource = { insights: AiInsights | null };

/**
 * AI analysis of the current period (questions go to the Ask screen,
 * app/(tabs)/budget/ask.tsx). Fetched separately from the charts so a slow model call
 * never holds up the rest of the Insights screen — this card has its own
 * skeleton and quietly disappears on error.
 */
export function AiInsightsCard({ revision }: { revision: number }) {
  const theme = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  const [override, setOverride] = useState<AiInsights | null>(null);

  // Wrapped like the insights fetcher in insights.tsx: a null result
  // (budget not set up) is a valid empty state, not a fetch failure.
  const fetcher = useCallback(async (): Promise<AiResource> => {
    setOverride(null);
    return { insights: await getAiInsights() };
  }, []);
  const { data, loading, error } = useResource<AiResource>(fetcher, "Couldn't load AI analysis.", revision);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      setOverride(await getAiInsights(true));
    } catch {
      // Keep showing the last analysis; the refresh button stays available.
    } finally {
      setRefreshing(false);
    }
  }, []);

  if (error) return null;
  if (loading && !data) {
    return (
      <Card>
        <Stack gap={3}>
          <Skeleton height={18} width="40%" />
          <Skeleton height={14} />
          <Skeleton height={14} />
          <Skeleton height={14} width="80%" />
        </Stack>
      </Card>
    );
  }
  const insights = override ?? data?.insights;
  if (!insights) return null;

  return (
    <Card>
      <Stack gap={3}>
        <HStack align="center" justify="space-between">
          <HStack align="center" gap={2}>
            <Sparkle size={16} weight="fill" color={theme.colors.accent} />
            <Text variant="heading">AI analysis</Text>
          </HStack>
          <PressableScale
            onPress={refresh}
            disabled={refreshing}
            accessibilityRole="button"
            accessibilityLabel="Refresh AI analysis"
          >
            {refreshing ? (
              <ActivityIndicator size="small" color={theme.colors.accent} />
            ) : (
              <ArrowClockwise size={16} color={theme.colors.neutral[400]} />
            )}
          </PressableScale>
        </HStack>

        <Stack gap={2}>
          {insights.bullets.map((bullet, i) => (
            <HStack key={i} gap={2} align="flex-start">
              <Text variant="body" tone="accent">
                •
              </Text>
              <Text variant="body" style={{ flex: 1 }}>
                {bullet}
              </Text>
            </HStack>
          ))}
        </Stack>

        {insights.source === "rules" ? (
          <Text variant="caption" tone="faint">
            AI is unavailable right now, so these are the key numbers.
          </Text>
        ) : null}

      </Stack>
    </Card>
  );
}
