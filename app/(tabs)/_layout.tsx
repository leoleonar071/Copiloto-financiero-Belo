import React from "react";
import { Tabs } from "expo-router/js-tabs";
import { BottomNav } from "@/src/components/ui/BottomNav";

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <BottomNav {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: "Inicio" }} />
      <Tabs.Screen name="movimientos" options={{ title: "Movimientos" }} />
      <Tabs.Screen name="metas" options={{ title: "Metas" }} />
      <Tabs.Screen name="agente" options={{ title: "Agente" }} />
    </Tabs>
  );
}
