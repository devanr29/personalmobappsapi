import type { TabTriggerSlotProps } from "expo-router/ui";
import type { Icon } from "phosphor-react-native";
import { Pressable, View } from "react-native";

import { fireHaptic } from "@/theme/motion";
import { Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";
import { useStyles } from "@/theme/useStyles";

export type TabButtonProps = TabTriggerSlotProps & {
  IconComponent: Icon;
  label: string;
};

/** The active tab gets an ink pill behind its icon. The switch is instant on purpose: tabs are
 *  pressed 100+ times a day, so only a selection haptic marks the change. */
export function TabButton({ IconComponent, label, isFocused, onPress, ...props }: TabButtonProps) {
  const theme = useTheme();
  const styles = useStyles((t) => ({
    button: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: t.spacing[1],
      paddingVertical: t.spacing[2],
    },
    indicator: {
      width: 52,
      height: 32,
      borderRadius: t.radius.pill,
      alignItems: "center",
      justifyContent: "center",
    },
  }));

  return (
    <Pressable
      {...props}
      onPress={(e) => {
        if (!isFocused) fireHaptic("selection");
        onPress?.(e);
      }}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={styles.button}
    >
      <View style={[styles.indicator, { backgroundColor: isFocused ? theme.colors.ink : "transparent" }]}>
        <IconComponent size={20} weight={isFocused ? "fill" : "regular"} color={isFocused ? theme.colors.onInk : theme.colors.neutral[500]} />
      </View>
      <Text variant="tabLabel" style={{ color: isFocused ? theme.colors.text : theme.colors.neutral[500] }}>
        {label}
      </Text>
    </Pressable>
  );
}
