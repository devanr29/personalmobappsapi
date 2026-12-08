// Nocturne v4: blue / ink / lime, using the Outfit typeface. Colors are sampled from the
// redesign reference (docs/UI_REDESIGN_PLAN.md §1). The palette is fixed:
// v4 dropped the user accent, ground and corner pickers. Spacing is a 4pt
// grid. Type roles are complete RN TextStyle objects.
import type { TextStyle } from "react-native";

export type NineStepRamp = {
  100: string; 200: string; 300: string; 400: string; 500: string;
  600: string; 700: string; 800: string; 900: string;
};

export type ElevationLevel = {
  shadowColor: string;
  shadowOffset: { width: number; height: number };
  shadowOpacity: number;
  shadowRadius: number;
  elevation: number;
  borderWidth: number;
};

export type TileTint = { bg: string; fg: string };

// Call sites pick two far-apart indices for an fg/bg pair (e.g. bg=900/fg=300).
// So each mode gets its own ramp, ordered "100 = farthest from the ground".
// This replaces v3's mechanical reverseRamp, which couldn't make muted text
// pass 4.5:1 on both grounds.
// Ink-hued greys. Light: 100 = ink ... 900 = the lightest fill.
export const neutralLight: NineStepRamp = {
  100: "#1d1c1e",
  200: "#2e2d31",
  300: "#45444a", // tone "secondary"
  400: "#5c5b61",
  500: "#6b6a70", // tone "muted": 5.3:1 on white
  600: "#727177", // tone "faint": 4.8:1 on white
  700: "#cfcfd4",
  800: "#e8e8ec", // tracks, hairlines
  900: "#f6f6f6", // surfaceMuted / chip fill
};

// Dark: 100 = the lightest text ... 900 = just above the ground.
export const neutralDark: NineStepRamp = {
  100: "#f2f2f4",
  200: "#e0e0e4",
  300: "#c8c8ce",
  400: "#a9a8af",
  500: "#8e8d94", // muted: 6.0:1 on #121214
  600: "#85848b", // faint: 5.0:1 on #121214
  700: "#4a4950",
  800: "#333238",
  900: "#232226",
};

// Brand blue ramp around #365FF8. Dark-native order (100 = palest),
// mirrored for light so that bg=900/fg=300 stays a pale-fill/dark-fg pair.
export const blueDark: NineStepRamp = {
  100: "#eef1fe",
  200: "#dce3fe",
  300: "#b9c6fd",
  400: "#93a8fc",
  500: "#6e8bff",
  600: "#4f6ff9",
  700: "#365ff8",
  800: "#2443b8",
  900: "#1a2350",
};

export const blueLight: NineStepRamp = {
  100: "#172a6e",
  200: "#2443b8",
  300: "#365ff8",
  400: "#4f6ff9",
  500: "#6e8bff",
  600: "#93a8fc",
  700: "#b9c6fd",
  800: "#dce3fe",
  900: "#eef1fe",
};

// Fixed brand roles, the same in both modes (lime always carries ink).
export const brand = {
  blue: "#365ff8",
  ink: "#1d1c1e",
  lime: "#d1fb58",
} as const;

export const lightColors = {
  text: "#1d1c1e",
  divider: "rgba(29,28,30,.08)",
  // Status colors are also used as text, so each one passes 4.5:1 on white (4.4+ on #f6f6f6).
  positive: "#178257",
  negative: "#c24a1b",
  tight: "#8f6209",
  accent: brand.blue,
  onAccent: "#ffffff",
  // Primary action fill (the ink pill). It inverts in dark mode so it stays the strongest element.
  ink: brand.ink,
  onInk: "#ffffff",
  highlight: brand.lime,
  onHighlight: brand.ink,
  lavender: "#dad9f4",
  lavenderStrong: "#b5b6fd",
  tileTint: "#eef1fe",
  surfaceMuted: "#f6f6f6",
} as const;

export const darkColors = {
  text: "#f2f2f4",
  divider: "rgba(255,255,255,.08)",
  positive: "#4fbf8f",
  negative: "#f0805e",
  tight: "#e6bc5c",
  accent: "#6e8bff", // #365ff8 is only 3.35:1 on ink. This lighter step passes.
  onAccent: "#0e0f14",
  ink: "#f2f2f4",
  onInk: "#1d1c1e",
  highlight: brand.lime,
  onHighlight: brand.ink,
  lavender: "#33335a",
  lavenderStrong: "#8c8ef0",
  tileTint: "#22243a",
  surfaceMuted: "#26252a",
} as const;

export const lightGround = { bg: "#ffffff", surface: "#ffffff" } as const;
export const darkGround = { bg: "#121214", surface: "#1d1c1e" } as const;

export const radius = {
  lg: 24,
  md: 16,
  sm: 12,
  pill: 9999,
  full: 9999, // avatars, FAB, icon buttons
} as const;

// 4pt grid.
export const spacing = {
  0: 0,
  px: 1,
  0.5: 2,
  1: 4,
  1.5: 6,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

export type SpacingKey = keyof typeof spacing;

// v4 is nearly flat: tinted fills do the separating. sm is a barely-there
// lift for plain white cards on the white ground. md/lg are reserved for things that float
// (tab bar, sheets, FAB).
export const elevationDark = {
  sm: { shadowColor: "#000000", shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0, shadowRadius: 0, elevation: 0, borderWidth: 0 },
  md: { shadowColor: "#000000", shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.5, shadowRadius: 28, elevation: 12, borderWidth: 0 },
  lg: { shadowColor: "#000000", shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.5, shadowRadius: 28, elevation: 12, borderWidth: 0 },
} as const;

export const elevationLight = {
  sm: { shadowColor: "#1d1c1e", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 12, elevation: 1, borderWidth: 0 },
  md: { shadowColor: "#1d1c1e", shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.12, shadowRadius: 28, elevation: 8, borderWidth: 0 },
  lg: { shadowColor: "#1d1c1e", shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.12, shadowRadius: 28, elevation: 8, borderWidth: 0 },
} as const;

// Outfit, a free geometric stand-in for the reference's Gilroy (which is paid).
export const fontFamily = {
  light: "Outfit_300Light",
  regular: "Outfit_400Regular",
  medium: "Outfit_500Medium",
  semiBold: "Outfit_600SemiBold",
  bold: "Outfit_700Bold",
} as const;

// The reference's signature: headlines are big and *regular* weight, not bold.
// Weight is reserved for small labels that need it.
export const type: Record<
  "hero" | "display" | "bigNumber" | "title" | "heading" | "cardTitle" | "bodyStrong" | "body" | "label" | "meta" | "caption" | "tabLabel",
  TextStyle
> = {
  hero: { fontFamily: fontFamily.regular, fontSize: 44, lineHeight: 50, letterSpacing: -0.03 * 44 },
  display: { fontFamily: fontFamily.regular, fontSize: 32, lineHeight: 38, letterSpacing: -0.02 * 32 },
  bigNumber: { fontFamily: fontFamily.regular, fontSize: 28, lineHeight: 34, letterSpacing: -0.02 * 28 },
  title: { fontFamily: fontFamily.regular, fontSize: 24, lineHeight: 30, letterSpacing: -0.01 * 24 },
  heading: { fontFamily: fontFamily.medium, fontSize: 18, lineHeight: 24 },
  cardTitle: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 20 },
  bodyStrong: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 21 },
  body: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 21 },
  label: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18 },
  meta: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 16 },
  caption: { fontFamily: fontFamily.regular, fontSize: 11, lineHeight: 14 },
  tabLabel: { fontFamily: fontFamily.medium, fontSize: 11, lineHeight: 14 },
};

// Tabular-figure variants for every role that renders an IDR amount.
const numericRoles = ["hero", "display", "bigNumber", "title", "body", "bodyStrong", "label", "meta"] as const;
export const numericType: Record<(typeof numericRoles)[number], TextStyle> = Object.fromEntries(
  numericRoles.map((role) => [role, { ...type[role], fontVariant: ["tabular-nums"] }]),
) as Record<(typeof numericRoles)[number], TextStyle>;

export const motion = {
  duration: {
    instant: 0,
    press: 120,
    fast: 140,
    chip: 180,
    base: 220,
    slow: 360,
    deliberate: 600,
  },
  // Cubic-bezier control points (consumed by Reanimated's Easing.bezier / cubicBezier).
  easing: {
    standard: [0.4, 0, 0.2, 1],
    decelerate: [0, 0, 0.2, 1],
    accelerate: [0.4, 0, 1, 1],
    out: [0.23, 1, 0.32, 1],
    inOut: [0.77, 0, 0.175, 1],
    sheet: [0.32, 0.72, 0, 1],
  },
  spring: { damping: 18, stiffness: 220, mass: 0.9 },
  staggerStep: 40,
  staggerCap: 6,
} as const;

// Chart palette. Sequential = the blue ramp (pale to saturated, the same in both
// modes because it encodes magnitude). Categorical = blue + the mode's text
// color (ink / near-white). They differ in lightness, not just hue, so the pair
// survives every color-vision deficiency, and both are >= 5:1 on their ground. Blue +
// lavender/violet was rejected: both are bluish, and they merge under deutan/protan
// vision. Lime is allowed only as a highlight on an ink/blue track (1.19:1 on white).
export const chart = {
  sequential: [blueDark[300], blueDark[400], blueDark[500], blueDark[600], blueDark[700]] as const,
} as const;

// Icon-tile fills. v4 replaces the 5 colorful hues with the reference's 3 fills
// (tileTint, lavender, surfaceMuted) and an ink/blue glyph. There are still 5 entries
// so the index-based callers keep working.
export const tileLight: readonly TileTint[] = [
  { bg: "#eef1fe", fg: "#365ff8" },
  { bg: "#dad9f4", fg: "#1d1c1e" },
  { bg: "#f6f6f6", fg: "#1d1c1e" },
  { bg: "#eef1fe", fg: "#1d1c1e" },
  { bg: "#dad9f4", fg: "#365ff8" },
];

export const tileDark: readonly TileTint[] = [
  { bg: "#22243a", fg: "#93a8fc" },
  { bg: "#33335a", fg: "#f2f2f4" },
  { bg: "#26252a", fg: "#f2f2f4" },
  { bg: "#22243a", fg: "#f2f2f4" },
  { bg: "#33335a", fg: "#93a8fc" },
];
