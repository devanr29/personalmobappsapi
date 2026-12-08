import type { Icon } from "phosphor-react-native";

import { PressableScale } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeProvider";

export type FABProps = {
  IconComponent: Icon;
  onPress: () => void;
  accessibilityLabel: string;
};

const SIZE = 56;

/** Lime action circle, bottom-right within thumb reach. */
export function FAB({ IconComponent, onPress, accessibilityLabel }: FABProps) {
  const theme = useTheme();

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={{
        position: "absolute",
        right: theme.spacing[5],
        bottom: theme.spacing[5],
        width: SIZE,
        height: SIZE,
        borderRadius: theme.radius.full,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: theme.colors.highlight,
        ...theme.elevation.md,
      }}
    >
      <IconComponent size={24} weight="bold" color={theme.colors.onHighlight} />
    </PressableScale>
  );
}
