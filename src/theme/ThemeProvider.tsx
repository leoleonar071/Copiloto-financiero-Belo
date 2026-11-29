import React, { createContext, useContext, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import {
  DarkTokens,
  LightTokens,
  ResolvedTheme,
  ThemeMode,
  ThemeTokens,
} from "./tokens";

interface ThemeContextValue {
  mode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  isDark: boolean;
  tokens: ThemeTokens;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

interface ThemeProviderProps {
  children: React.ReactNode;
  initialMode?: ThemeMode;
}

/**
 * Provides unified Dark & Light Editorial V6 tokens.
 * Default follows system color scheme unless user explicitly overrides.
 * Switching themes preserves all financial state and navigation.
 */
export function ThemeProvider({
  children,
  initialMode = "system",
}: ThemeProviderProps) {
  const systemScheme = useColorScheme();
  const [mode, setMode] = useState<ThemeMode>(initialMode);

  const resolvedTheme: ResolvedTheme =
    mode === "system" ? (systemScheme === "light" ? "light" : "dark") : mode;

  const value = useMemo<ThemeContextValue>(() => {
    const tokens = resolvedTheme === "dark" ? DarkTokens : LightTokens;
    return {
      mode,
      resolvedTheme,
      isDark: resolvedTheme === "dark",
      tokens,
      setMode,
      toggleTheme: () =>
        setMode((prev) => {
          const current =
            prev === "system"
              ? systemScheme === "light"
                ? "light"
                : "dark"
              : prev;
          return current === "dark" ? "light" : "dark";
        }),
    };
  }, [mode, resolvedTheme, systemScheme]);

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}

export function useThemeTokens(): ThemeTokens {
  return useTheme().tokens;
}
