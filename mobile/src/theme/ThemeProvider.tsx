import React, { createContext, useContext, useMemo, type ReactNode } from "react";
import {
  blueDark,
  blueLight,
  chart,
  darkColors,
  darkGround,
  elevationDark,
  elevationLight,
  fontFamily,
  lightColors,
  lightGround,
  motion,
  neutralDark,
  neutralLight,
  numericType,
  radius,
  spacing,
  tileDark,
  tileLight,
  type,
  type ElevationLevel,
  type NineStepRamp,
  type TileTint,
} from "./tokens";

export type ThemeMode = "light" | "dark";

// v4: the palette is fixed. Only the mode is user-selectable.
export interface ThemeConfig {
  mode: ThemeMode;
}

export type StatusLevel = "comfortable" | "manageable" | "tight" | "short";

type ModeColors = { [K in keyof typeof lightColors]: string };

export interface Theme {
  mode: ThemeMode;
  colors: ModeColors & {
    bg: string;
    surface: string;
    neutral: NineStepRamp;
    accentRamp: NineStepRamp;
  };
  radius: typeof radius;
  spacing: typeof spacing;
  elevation: Record<"sm" | "md" | "lg", ElevationLevel>;
  type: typeof type;
  numericType: typeof numericType;
  fontFamily: typeof fontFamily;
  motion: typeof motion;
  status: Record<StatusLevel, string>;
  chart: {
    sequential: typeof chart.sequential;
    /** Second categorical series: the mode's text color (see tokens.ts chart). */
    categoricalSecondary: string;
    track: string;
    axis: string;
    categorical: [string, string];
  };
  /** Icon-tile fill pairs (bg + fg): the reference's 3 fills, as 5 index-stable entries. */
  tile: readonly TileTint[];
  // Translucent surface, used as the fallback wherever glass material isn't available.
  glassFallback: string;
}

export const defaultThemeConfig: ThemeConfig = { mode: "light" };

function resolveTheme(config: ThemeConfig): Theme {
  const isDark = config.mode === "dark";
  const palette = isDark ? darkColors : lightColors;
  const ground = isDark ? darkGround : lightGround;
  const resolvedNeutral = isDark ? neutralDark : neutralLight;

  return {
    mode: config.mode,
    colors: {
      ...palette,
      bg: ground.bg,
      surface: ground.surface,
      neutral: resolvedNeutral,
      accentRamp: isDark ? blueDark : blueLight,
    },
    radius,
    spacing,
    elevation: isDark ? elevationDark : elevationLight,
    type,
    numericType,
    fontFamily,
    motion,
    status: {
      comfortable: palette.positive,
      manageable: palette.accent,
      tight: palette.tight,
      short: palette.negative,
    },
    chart: {
      ...chart,
      categoricalSecondary: palette.text,
      track: resolvedNeutral[800],
      axis: resolvedNeutral[700],
      categorical: [palette.accent, palette.text],
    },
    tile: isDark ? tileDark : tileLight,
    glassFallback: `${ground.surface}eb`, // ~92% opacity
  };
}

const ThemeContext = createContext<Theme>(resolveTheme(defaultThemeConfig));

export function ThemeProvider({
  config = defaultThemeConfig,
  children,
}: {
  config?: ThemeConfig;
  children: ReactNode;
}) {
  const theme = useMemo(() => resolveTheme(config), [config]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
