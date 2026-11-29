/**
 * CardOps 3.0 — Dark & Light Editorial V6 Design Tokens
 * Normative source: CardOps_V6_tokens.css & Design System V6 §2 / §4 / §5.
 * No hex literals should be scattered in screens or feature components.
 */

export type ThemeMode = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export interface ThemeTokens {
  mode: ResolvedTheme;
  colors: {
    canvas: string;
    surface: string;
    raised: string;
    text: string;
    muted: string;
    section: string;
    sectionCanvas: string;
    meta: string;
    iconNeutralBg: string;
    iconNeutralFg: string;
    buttonSecondaryBg: string;
    buttonBorder: string;
    cardBorder: string;
    navBg: string;
    navBorder: string;
    navInactive: string;
    navActive: string;
    sheetBorder: string;
    scrim: string;
    textPositive: string;
    textWarning: string;
    textRisk: string;
    iconPositiveBg: string;
    iconWarningBg: string;
    iconRiskBg: string;
    iconPositiveFg: string;
    iconWarningFg: string;
    iconRiskFg: string;
    primaryBg: string;
    primaryFg: string;
    disabledBg: string;
    line: string;
    track: string;
    segmentBg: string;
    segmentActive: string;
    segmentBorder: string;
    focus: string;
  };
  elevation: {
    cardShadow: {
      shadowColor: string;
      shadowOffset: { width: number; height: number };
      shadowOpacity: number;
      shadowRadius: number;
      elevation: number;
    };
  };
}

export const spacing = {
  s1: 4,
  s2: 8,
  s3: 12,
  s4: 16,
  s5: 20,
  s6: 24,
  s8: 32,
} as const;

export const radii = {
  card: 16,
  pill: 999,
  sheet: 22,
  cta: 12,
  secondaryButton: 10,
  segment: 14,
  segmentActive: 11,
  demoBadge: 5,
} as const;

export const metrics = {
  rowMinHeight: 52,
  iconCircleSize: 36,
  iconSvgSize: 18,
  iconStrokeWidth: 1.75,
  navIconSize: 20,
  pillHeight: 32,
  ctaHeight: 48,
  minTouchTarget: 44,
  navTouchTarget: 48,
  progressBarHeight: 6,
  sheetHandleWidth: 32,
  sheetHandleHeight: 4,
  bottomScrollPadding: 104,
} as const;

export const LightTokens: ThemeTokens = {
  mode: "light",
  colors: {
    canvas: "#F2F2F7",
    surface: "#FFFFFF",
    raised: "#FFFFFF",
    text: "#111113",
    muted: "#696970",
    section: "#71717A",
    sectionCanvas: "#696970",
    meta: "#696970",
    iconNeutralBg: "#F2F2F7",
    iconNeutralFg: "#18181B",
    buttonSecondaryBg: "#F2F2F7",
    buttonBorder: "rgba(0,0,0,0.06)",
    cardBorder: "rgba(0,0,0,0.04)",
    navBg: "#FFFFFF",
    navBorder: "rgba(0,0,0,0.06)",
    navInactive: "#71717A",
    navActive: "#111113",
    sheetBorder: "rgba(0,0,0,0.04)",
    scrim: "rgba(0,0,0,0.60)",
    textPositive: "#047857",
    textWarning: "#A84B08",
    textRisk: "#B91C1C",
    iconPositiveBg: "#D1FAE5",
    iconWarningBg: "#FEF3C7",
    iconRiskBg: "#FEE2E2",
    iconPositiveFg: "#059669",
    iconWarningFg: "#D97706",
    iconRiskFg: "#DC2626",
    primaryBg: "#111113",
    primaryFg: "#FFFFFF",
    disabledBg: "#E7E7EA",
    line: "#E4E4E7",
    track: "#E4E4E7",
    segmentBg: "#E8E8ED",
    segmentActive: "#FFFFFF",
    segmentBorder: "rgba(0,0,0,0.04)",
    focus: "#3730A3",
  },
  elevation: {
    cardShadow: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.03,
      shadowRadius: 2,
      elevation: 0,
    },
  },
};

export const DarkTokens: ThemeTokens = {
  mode: "dark",
  colors: {
    canvas: "#09090B",
    surface: "#16161A",
    raised: "#18181D",
    text: "#F4F4F5",
    muted: "#A1A1AA",
    section: "#A1A1AA",
    sectionCanvas: "#A1A1AA",
    meta: "#A1A1AA",
    iconNeutralBg: "#222228",
    iconNeutralFg: "#E4E4E7",
    buttonSecondaryBg: "#222228",
    buttonBorder: "#34343B",
    cardBorder: "rgba(255,255,255,0.07)",
    navBg: "#121215",
    navBorder: "rgba(255,255,255,0.08)",
    navInactive: "#71717A",
    navActive: "#FAFAFA",
    sheetBorder: "rgba(255,255,255,0.10)",
    scrim: "rgba(0,0,0,0.60)",
    textPositive: "#10B981",
    textWarning: "#FBBF24",
    textRisk: "#F87171",
    iconPositiveBg: "rgba(16,185,129,0.15)",
    iconWarningBg: "rgba(245,158,11,0.15)",
    iconRiskBg: "rgba(239,68,68,0.15)",
    iconPositiveFg: "#10B981",
    iconWarningFg: "#FBBF24",
    iconRiskFg: "#F87171",
    primaryBg: "#FFFFFF",
    primaryFg: "#111113",
    disabledBg: "#25252B",
    line: "#323238",
    track: "#2B2B30",
    segmentBg: "#16161A",
    segmentActive: "#2B2B32",
    segmentBorder: "rgba(255,255,255,0.08)",
    focus: "#A5B4FC",
  },
  elevation: {
    cardShadow: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0,
      shadowRadius: 0,
      elevation: 0,
    },
  },
};
