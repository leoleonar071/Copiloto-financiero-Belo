import React from "react";
import { Text, TextProps, TextStyle } from "react-native";
import { formatMoney, FormatMoneyOptions } from "@/src/demo/format";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import {
  TABULAR_NUMS_STYLE,
  TYPOGRAPHY,
  TypographyRole,
} from "@/src/theme/typography";

export type SemanticTone =
  | "default"
  | "muted"
  | "section"
  | "sectionCanvas"
  | "positive"
  | "warning"
  | "risk"
  | "accentInk"
  | "navInactive"
  | "navActive";

export interface AppTextProps extends Omit<TextProps, "role"> {
  role?: TypographyRole;
  tone?: SemanticTone;
  numeric?: boolean;
}

export function AppText({
  role = "rowTitle",
  tone = "default",
  numeric = false,
  style,
  children,
  ...rest
}: AppTextProps) {
  const { colors } = useThemeTokens();

  const colorMap: Record<SemanticTone, string> = {
    default: colors.text,
    muted: colors.meta,
    section: colors.section,
    sectionCanvas: colors.sectionCanvas,
    positive: colors.textPositive,
    warning: colors.textWarning,
    risk: colors.textRisk,
    accentInk: colors.primaryFg,
    navInactive: colors.navInactive,
    navActive: colors.navActive,
  };

  const composedStyle: TextStyle[] = [
    TYPOGRAPHY[role],
    { color: colorMap[tone] },
    ...(numeric ? [TABULAR_NUMS_STYLE] : []),
  ];

  return (
    <Text style={[composedStyle, style]} {...rest}>
      {children}
    </Text>
  );
}

export interface MoneyTextProps extends Omit<AppTextProps, "children" | "numeric"> {
  cents: number;
  formatOptions?: FormatMoneyOptions;
}

export function MoneyText({
  cents,
  formatOptions,
  role = "rowAmount",
  tone = "default",
  ...rest
}: MoneyTextProps) {
  return (
    <AppText role={role} tone={tone} numeric {...rest}>
      {formatMoney(cents, formatOptions)}
    </AppText>
  );
}
