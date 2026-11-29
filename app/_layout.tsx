import React, { useEffect } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import {
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
  Geist_700Bold,
} from "@expo-google-fonts/geist";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { DemoProvider } from "@/src/demo/DemoContext";
import { ThemeProvider, useThemeTokens } from "@/src/theme/ThemeProvider";
import { ThemeMode } from "@/src/theme/tokens";

SplashScreen.preventAutoHideAsync();

function getInitialWebTheme(): ThemeMode {
  if (Platform.OS !== "web" || typeof window === "undefined") {
    return "system";
  }
  const params = new URLSearchParams(window.location.search);
  const param = params.get("tema") ?? params.get("theme");
  if (param === "light" || param === "dark" || param === "system") {
    return param;
  }
  return "system";
}

function RootNavigator() {
  const { colors } = useThemeTokens();
  const { width } = useWindowDimensions();
  const framed = Platform.OS === "web" && width > 560;

  const stack = (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.canvas },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="bienvenida" options={{ headerShown: false }} />
      <Stack.Screen name="notificaciones" options={{ headerShown: false }} />
      <Stack.Screen name="preferencias" options={{ headerShown: false }} />
      <Stack.Screen name="historial" options={{ headerShown: false }} />
      <Stack.Screen name="intencion" options={{ headerShown: false }} />
      <Stack.Screen name="suscripcion/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="anomalia/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="comparacion/[id]" options={{ headerShown: false }} />
    </Stack>
  );

  if (Platform.OS !== "web") {
    return stack;
  }

  // En desktop la app queda centrada en un lienzo de ancho de teléfono.
  // En navegadores móviles no se aplica ningún contenedor extra: el layout
  // nativo ocupa exactamente el ancho disponible, igual que en el teléfono.
  return framed ? (
    <View
      style={{
        flex: 1,
        width: "100%",
        maxWidth: 480,
        alignSelf: "center",
        backgroundColor: colors.canvas,
      }}
    >
      {stack}
    </View>
  ) : (
    stack
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider initialMode={getInitialWebTheme()}>
        <DemoProvider initialScenario="B">
          <RootNavigator />
        </DemoProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
