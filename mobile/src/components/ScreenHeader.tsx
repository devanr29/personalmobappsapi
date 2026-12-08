import { useRouter } from "expo-router";
import { CaretLeft } from "phosphor-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";

import { IconButton } from "@/components/IconButton";
import { HStack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

export type ScreenHeaderProps = {
  title: string;
  /** Reanimated scroll offset from the owning screen. The bottom hairline fades in as content scrolls under it. */
  scrollY?: SharedValue<number>;
  /** Right-side actions (IconButtons). */
  right?: ReactNode;
};

/** Pushed-screen header: an outline back circle, a regular-weight title, optional actions. */
export function ScreenHeader({ title, scrollY, right }: ScreenHeaderProps) {
  const theme = useTheme();
  const router = useRouter();

  const dividerStyle = useAnimatedStyle(() => ({
    opacity: scrollY ? Math.min(1, Math.max(0, scrollY.value / 24)) : 0,
  }));

  return (
    <View style={{ backgroundColor: theme.colors.bg }}>
      <HStack align="center" gap={3} px={5} py={3}>
        <IconButton IconComponent={CaretLeft} accessibilityLabel="Go back" onPress={() => router.back()} />
        <Text variant="heading" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>
          {title}
        </Text>
        {right ? <HStack gap={2}>{right}</HStack> : null}
      </HStack>
      <Animated.View
        style={[
          { position: "absolute", left: 0, right: 0, bottom: 0, height: 1, backgroundColor: theme.colors.divider },
          dividerStyle,
        ]}
      />
    </View>
  );
}
