// Motion system built on Reanimated 4.5 (already a direct dependency).
// Pairs with the duration/easing/spring/stagger values in tokens.ts so every
// animation in the app pulls from the same handful of curves instead of each
// screen inventing its own.
//
// Reduce Motion: every Reanimated withTiming/withSpring/layout animation
// defaults to ReduceMotion.System, i.e. it jumps straight to its end value
// when the OS setting is on (and a reversing withRepeat loop never starts).
// That covers translation and scale, but "fewer and gentler" also means
// keeping the opacity changes that explain what happened — those are opted
// back in below with ReduceMotion.Never. CSS transitions (caretStyle) don't
// read the setting at all, so they take it explicitly.
import * as Haptics from "expo-haptics";
import type { ReactNode } from "react";
import { useEffect } from "react";
import type { PressableProps, StyleProp, ViewStyle } from "react-native";
import { Pressable } from "react-native";
import Animated, {
  cubicBezier,
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

import { motion as motionTokens } from "./tokens";

const bezier = (points: readonly [number, number, number, number]) => Easing.bezier(points[0], points[1], points[2], points[3]);

export const easing = {
  standard: bezier(motionTokens.easing.standard as [number, number, number, number]),
  decelerate: bezier(motionTokens.easing.decelerate as [number, number, number, number]),
  accelerate: bezier(motionTokens.easing.accelerate as [number, number, number, number]),
  out: bezier(motionTokens.easing.out as [number, number, number, number]),
  inOut: bezier(motionTokens.easing.inOut as [number, number, number, number]),
  sheet: bezier(motionTokens.easing.sheet as [number, number, number, number]),
};

/** Expand/collapse disclosure motion (ExpandableCard, CollapsibleSection).
 *  `layoutTransition` goes on every view whose position or size can change
 *  when a disclosure opens — the growing card itself and everything below
 *  it — so siblings slide instead of jumping. Under Reduce Motion the layout
 *  snaps and the exit is instant, but the detail content still fades in
 *  (opacity only). Exiting can't keep its fade: the layout has already
 *  snapped shut, so the fading ghost would sit on top of the next card. */
export const disclosure = {
  layoutTransition: LinearTransition.duration(motionTokens.duration.base).easing(easing.inOut),
  entering: FadeIn.duration(motionTokens.duration.base).easing(easing.out).reduceMotion(ReduceMotion.Never),
  exiting: FadeOut.duration(motionTokens.duration.fast).easing(easing.out),
};

/** Style for a disclosure caret: rotates 180° on a CSS transition when
 *  `expanded` flips, instead of snapping — snaps under Reduce Motion (pass
 *  useReducedMotion()). */
export function caretStyle(expanded: boolean, reduced: boolean) {
  return {
    transform: [{ rotate: expanded ? "180deg" : "0deg" }],
    transitionProperty: "transform",
    transitionDuration: reduced ? 0 : motionTokens.duration.base,
    transitionTimingFunction: cubicBezier(...(motionTokens.easing.inOut as [number, number, number, number])),
  } as const;
}

/**
 * Fade + rise entrance for a single item. Pass a list index to stagger it —
 * delay is capped at `motion.staggerCap` items so long lists don't take
 * seconds to finish animating in. Reduce Motion: a plain short fade, no
 * rise and no stagger.
 */
export function useEntrance(index = 0) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(reduced ? 0 : 8);

  useEffect(() => {
    if (reduced) {
      opacity.value = withTiming(1, { duration: motionTokens.duration.fast, easing: easing.out, reduceMotion: ReduceMotion.Never });
      translateY.value = 0;
      return;
    }
    const delay = Math.min(index, motionTokens.staggerCap) * motionTokens.staggerStep;
    opacity.value = withDelay(delay, withTiming(1, { duration: motionTokens.duration.base, easing: easing.decelerate }));
    translateY.value = withDelay(delay, withTiming(0, { duration: motionTokens.duration.base, easing: easing.decelerate }));
    // Intentionally re-runs only when the item's position changes, not on
    // every parent re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  return useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));
}

// Reduce Motion press feedback: a dim instead of a scale, so a press still
// visibly registers without anything changing size.
const REDUCED_PRESS_OPACITY = 0.7;

/** Raw press-scale shared value + handlers, for components that need the
 *  animated style merged into a larger style array. */
export function usePressScale(target = 0.97) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const onPressIn = () => {
    if (reduced) {
      opacity.value = withTiming(REDUCED_PRESS_OPACITY, { duration: motionTokens.duration.fast, easing: easing.out, reduceMotion: ReduceMotion.Never });
      return;
    }
    scale.value = withTiming(target, { duration: motionTokens.duration.fast, easing: easing.standard });
  };
  const onPressOut = () => {
    if (reduced) {
      opacity.value = withTiming(1, { duration: motionTokens.duration.fast, easing: easing.out, reduceMotion: ReduceMotion.Never });
      return;
    }
    scale.value = withSpring(1, motionTokens.spring);
  };

  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));

  return { style, onPressIn, onPressOut };
}

export interface PressableScaleProps extends PressableProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  /** Opt-in haptic, fired on press-in. v4 rule: one haptic per *commit* (a selection
   *  change, a completed action), never on every press. */
  haptic?: "selection" | "light";
}

/** Fires a haptic and swallows the error (devices without haptics reject). */
export function fireHaptic(kind: "selection" | "light" | "success" | "error") {
  const p =
    kind === "selection"
      ? Haptics.selectionAsync()
      : kind === "light"
        ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        : Haptics.notificationAsync(kind === "success" ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error);
  p.catch(() => {});
}

/**
 * Drop-in replacement for RN's `Pressable` that adds the standard 0.97
 * press-scale feedback. This is the default way to write anything pressable in this app.
 */
export function PressableScale({ children, style, scaleTo, disabled, haptic, onPressIn, onPressOut, ...rest }: PressableScaleProps) {
  const { style: animatedStyle, onPressIn: startPress, onPressOut: endPress } = usePressScale(scaleTo);

  return (
    <AnimatedPressable
      disabled={disabled}
      onPressIn={(e) => {
        startPress();
        if (!disabled && haptic) fireHaptic(haptic);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        endPress();
        onPressOut?.(e);
      }}
      style={[animatedStyle, style]}
      {...rest}
    >
      {children}
    </AnimatedPressable>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface AnimatedListItemProps {
  index: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Wraps one list row so it can call `useEntrance` on its own render — a
 * component instance per item, not a hook called inside `.map()`, so this
 * stays valid even as the list's length changes between renders.
 */
export function AnimatedListItem({ index, children, style }: AnimatedListItemProps) {
  const entranceStyle = useEntrance(index);
  return <Animated.View style={[entranceStyle, style]}>{children}</Animated.View>;
}

/** Raw animated shared value driving toward `target` — pair with an
 *  `AnimatedCurrency`/`AnimatedNumber` display component (built alongside
 *  the screens that render live IDR figures) rather than plain RN Text,
 *  which can't subscribe to a Reanimated shared value directly. */
export function useCountUp(target: number, durationMs: number = motionTokens.duration.slow): SharedValue<number> {
  const value = useSharedValue(target === 0 ? 0 : 0);

  useEffect(() => {
    value.value = withTiming(target, { duration: durationMs, easing: easing.decelerate });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return value;
}
