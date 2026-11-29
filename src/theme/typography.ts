import { TextStyle } from "react-native";

/**
 * CardOps 3.0 — Editorial V6 Typography Contract
 * Uses Geist Sans loaded via @expo-google-fonts/geist (400/500/600/700).
 * Only screenTitle and hero carry weight 700.
 */
export const FONT_FAMILY = {
  regular: "Geist_400Regular",
  medium: "Geist_500Medium",
  semibold: "Geist_600SemiBold",
  bold: "Geist_700Bold",
} as const;

export type TypographyRole =
  | "screenTitle"
  | "hero"
  | "sheetTitle"
  | "sectionLabel"
  | "rowTitle"
  | "rowAmount"
  | "rowMetadata"
  | "stateLabel"
  | "kvLabel"
  | "kvAmount"
  | "compactButton"
  | "modalConfirm"
  | "ghostLink"
  | "contextTab"
  | "bottomNav"
  | "bottomNavActive"
  | "demoBadge";

export const TYPOGRAPHY: Record<TypographyRole, TextStyle> = {
  screenTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontWeight: "700",
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: 28 * -0.035,
  },
  hero: {
    fontFamily: FONT_FAMILY.bold,
    fontWeight: "700",
    fontSize: 38,
    lineHeight: 44,
    letterSpacing: 38 * -0.03,
  },
  sheetTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontWeight: "500",
    fontSize: 24,
    lineHeight: 29,
    letterSpacing: 24 * -0.02,
  },
  sectionLabel: {
    fontFamily: FONT_FAMILY.medium,
    fontWeight: "500",
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0,
  },
  rowTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontWeight: "500",
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0,
  },
  rowAmount: {
    fontFamily: FONT_FAMILY.medium,
    fontWeight: "500",
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0,
  },
  rowMetadata: {
    fontFamily: FONT_FAMILY.regular,
    fontWeight: "400",
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0,
  },
  stateLabel: {
    fontFamily: FONT_FAMILY.medium,
    fontWeight: "500",
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0,
  },
  kvLabel: {
    fontFamily: FONT_FAMILY.regular,
    fontWeight: "400",
    fontSize: 14,
    lineHeight: 19,
    letterSpacing: 0,
  },
  kvAmount: {
    fontFamily: FONT_FAMILY.medium,
    fontWeight: "500",
    fontSize: 14,
    lineHeight: 19,
    letterSpacing: 0,
  },
  compactButton: {
    fontFamily: FONT_FAMILY.medium,
    fontWeight: "500",
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: 13 * -0.01,
  },
  modalConfirm: {
    fontFamily: FONT_FAMILY.medium,
    fontWeight: "500",
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 14 * -0.01,
  },
  ghostLink: {
    fontFamily: FONT_FAMILY.medium,
    fontWeight: "500",
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0,
  },
  contextTab: {
    fontFamily: FONT_FAMILY.medium,
    fontWeight: "500",
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 12 * -0.01,
  },
  bottomNav: {
    fontFamily: FONT_FAMILY.regular,
    fontWeight: "400",
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0,
  },
  bottomNavActive: {
    fontFamily: FONT_FAMILY.medium,
    fontWeight: "500",
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0,
  },
  demoBadge: {
    fontFamily: FONT_FAMILY.medium,
    fontWeight: "500",
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 10 * 0.06,
  },
};

export const TABULAR_NUMS_STYLE: TextStyle = {
  fontVariant: ["tabular-nums", "lining-nums"],
};
