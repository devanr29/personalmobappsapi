import { Children, useState, type ReactNode } from "react";
import { View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";

import { fireHaptic } from "@/theme/motion";
import { HStack } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";
import type { SpacingKey } from "@/theme/tokens";

export type HeroPagerProps = {
  children: ReactNode;
  /** The screen's horizontal padding. The pager bleeds edge to edge, then re-insets each page. */
  inset?: SpacingKey;
  accessibilityLabel?: string;
};

/**
 * Swipeable hero cards. A native paging ScrollView gives 1:1 finger tracking,
 * fling velocity and platform overscroll without any hand-rolled gesture code.
 * The dots are driven on the UI thread from the scroll offset. A light haptic fires
 * once per page change, when the page settles.
 */
export function HeroPager({ children, inset = 5, accessibilityLabel }: HeroPagerProps) {
  const theme = useTheme();
  const pages = Children.toArray(children);
  const pad = theme.spacing[inset];
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const offset = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler((e) => {
    offset.set(e.contentOffset.x);
  });

  const onSettle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    const next = Math.round(e.nativeEvent.contentOffset.x / width);
    if (next !== index) {
      setIndex(next);
      fireHaptic("light");
    }
  };

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  if (pages.length === 1) return <View>{pages[0]}</View>;

  return (
    <View style={{ marginHorizontal: -pad }} onLayout={onLayout} accessibilityLabel={accessibilityLabel}>
      <Animated.ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={onSettle}
      >
        {pages.map((page, i) => (
          <View
            key={i}
            style={{ width: width || undefined, paddingHorizontal: pad }}
            accessibilityLabel={`${i + 1} of ${pages.length}`}
          >
            {page}
          </View>
        ))}
      </Animated.ScrollView>
      <HStack justify="center" gap={1.5} pt={3} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {pages.map((_, i) => (
          <Dot key={i} i={i} offset={offset} width={width} />
        ))}
      </HStack>
    </View>
  );
}

function Dot({ i, offset, width }: { i: number; offset: SharedValue<number>; width: number }) {
  const theme = useTheme();
  // The active dot stretches into a short pill. Width is animated, but on a childless
  // element that nothing else depends on, so there's no relayout cost worth avoiding.
  const style = useAnimatedStyle(() => {
    const p = width ? offset.get() / width : 0;
    const t = Math.max(0, 1 - Math.abs(p - i));
    return {
      width: interpolate(t, [0, 1], [6, 18]),
      opacity: interpolate(t, [0, 1], [0.35, 1]),
    };
  });
  return <Animated.View style={[{ height: 6, borderRadius: theme.radius.full, backgroundColor: theme.colors.text }, style]} />;
}
