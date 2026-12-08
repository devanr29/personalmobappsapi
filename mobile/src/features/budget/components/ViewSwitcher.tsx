import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

import { HStack, Text } from "@/theme/primitives";
import { motion } from "@/theme/tokens";
import { useTheme } from "@/theme/ThemeProvider";

export type ViewSwitcherProps<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

/** Segmented control: the pill springs to the chosen segment (snaps under Reduce Motion — Reanimated's default). */
export function ViewSwitcher<T extends string>({ options, value, onChange }: ViewSwitcherProps<T>) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const segment = width / options.length;
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useSharedValue(0);

  useEffect(() => {
    x.value = withSpring(index * segment, motion.spring);
  }, [index, segment, x]);

  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      accessibilityRole="tablist"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width - theme.spacing[1] * 2)}
      style={{ padding: theme.spacing[1], borderRadius: theme.radius.full, backgroundColor: theme.colors.neutral[900] }}
    >
      {segment > 0 ? (
        <Animated.View
          style={[
            {
              position: "absolute", top: theme.spacing[1], bottom: theme.spacing[1], left: theme.spacing[1], width: segment,
              borderRadius: theme.radius.full, backgroundColor: theme.colors.accentRamp[800],
            },
            pillStyle,
          ]}
        />
      ) : null}
      <HStack>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              style={{ flex: 1, alignItems: "center", paddingVertical: theme.spacing[2] }}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={o.label}
              onPress={() => {
                if (selected) return;
                Haptics.selectionAsync().catch(() => {});
                onChange(o.value);
              }}
            >
              <Text variant="label" tone={selected ? "primary" : "muted"}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </HStack>
    </View>
  );
}
