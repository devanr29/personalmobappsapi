import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { ArrowClockwise } from "phosphor-react-native";
import { useCallback, useEffect, useState } from "react";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { getWalletSyncStatus, pullWalletSync } from "@/features/budget/api";
import { easing, PressableScale } from "@/theme/motion";
import { HStack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";
import { parseNaiveDateTime } from "@/utils/date";

const STALE_MS = 24 * 60 * 60 * 1000;

function ago(date: Date, now: number): string {
  const mins = Math.max(0, Math.round((now - date.getTime()) / 60000));
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.round(mins / 60);
  return hours < 24 ? `${hours}h` : `${Math.round(hours / 24)}d`;
}

/** Tap: pull from Wallet. Long-press: the full sync screen. Amber once the last run is over a day old. */
export function SyncPill({ onSynced }: { onSynced: () => void }) {
  const theme = useTheme();
  const router = useRouter();
  const [lastAt, setLastAt] = useState<Date | null>(null);
  const [checkedAt, setCheckedAt] = useState(0);
  const [configured, setConfigured] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const spin = useSharedValue(0);

  const loadStatus = useCallback(() => {
    getWalletSyncStatus()
      .then((s) => {
        setConfigured(s.configured);
        setCheckedAt(Date.now());
        setLastAt(s.lastRun ? parseNaiveDateTime(s.lastRun.at) ?? new Date(s.lastRun.at) : null);
      })
      .catch(() => {});
  }, []);
  useEffect(loadStatus, [loadStatus]);

  useEffect(() => {
    if (busy) {
      spin.value = 0;
      spin.value = withRepeat(withTiming(360, { duration: 900, easing: Easing.linear }), -1);
    } else {
      cancelAnimation(spin);
      spin.value = withTiming(360 * Math.ceil(spin.value / 360), { duration: 200, easing: easing.out });
    }
  }, [busy, spin]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));

  const sync = () => {
    if (busy) return;
    if (!configured) {
      router.push("/budget/sync");
      return;
    }
    setBusy(true);
    setFailed(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    pullWalletSync()
      .then(() => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        loadStatus();
        onSynced();
      })
      .catch(() => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
        setFailed(true);
      })
      .finally(() => setBusy(false));
  };

  const stale = !lastAt || checkedAt - lastAt.getTime() > STALE_MS;
  const color = failed ? theme.status.short : stale ? theme.status.tight : theme.colors.neutral[300];
  const label = busy ? "Syncing…" : failed ? "Sync failed" : lastAt ? `Synced ${ago(lastAt, checkedAt)}` : "Sync";

  return (
    <PressableScale
      onPress={sync}
      onLongPress={() => router.push("/budget/sync")}
      accessibilityRole="button"
      accessibilityLabel={`${label}. Tap to sync from Wallet, long-press for details.`}
    >
      <HStack
        align="center"
        gap={1.5}
        px={3}
        py={1.5}
        radius="pill"
        bg={theme.colors.neutral[900]}
        style={{ borderWidth: 1, borderColor: stale || failed ? color : "transparent" }}
      >
        <Animated.View style={iconStyle}>
          <ArrowClockwise size={14} color={color} weight="bold" />
        </Animated.View>
        <Text variant="caption" numeric style={{ color }}>
          {label}
        </Text>
      </HStack>
    </PressableScale>
  );
}
