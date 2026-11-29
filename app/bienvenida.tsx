import React from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { ActionButton } from "@/src/components/ui/ActionButton";
import { AppText } from "@/src/components/ui/AppText";
import { ListGroup, ListRow } from "@/src/components/ui/ListGroup";
import { Screen } from "@/src/components/ui/Screen";
import { ScreenHeader } from "@/src/components/ui/ScreenHeader";
import { useDemo } from "@/src/demo/DemoContext";
import { spacing } from "@/src/theme/tokens";

export default function BienvenidaScreen() {
  const router = useRouter();
  const { dispatch } = useDemo();

  const handleEnterDemo = () => {
    dispatch({ type: "SET_DATA_SOURCE_MODE", mode: "demo" });
    dispatch({ type: "SET_ONBOARDING", completed: true });
    router.replace("/(tabs)");
  };

  const handleEnterLive = () => {
    dispatch({ type: "SET_DATA_SOURCE_MODE", mode: "belo_live" });
    dispatch({ type: "SET_ONBOARDING", completed: true });
    router.replace("/(tabs)");
  };

  return (
    <Screen
      hasBottomNav={false}
      header={<ScreenHeader title="CardOps." isDemo />}
    >
      <View style={styles.intro}>
        <AppText role="sheetTitle">
          Gasta mejor. Ahorra más. Consigue lo que quieres.
        </AppText>
        <AppText role="rowMetadata" tone="muted">
          Copiloto financiero conversacional sobre Belo MCP. Protege tu liquidez
          multimoneda con reglas claras y aprobación humana 2FA.
        </AppText>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText role="sectionLabel" tone="sectionCanvas">
            Cómo funciona
          </AppText>
        </View>
        <ListGroup>
          <ListRow
            icon="shieldAlert"
            iconTone="risk"
            title="Protege tu saldo"
            subtitle="Detecta posibles duplicados sin afirmar fraude"
          />
          <ListRow
            icon="repeat"
            iconTone="neutral"
            title="Optimiza recurrentes"
            subtitle="Revisa suscripciones y compara planes equivalentes"
          />
          <ListRow
            icon="tag"
            iconTone="neutral"
            title="Caza ofertas con criterio"
            subtitle="Verifica compatibilidad y capacidad real de pago"
          />
          <ListRow
            icon="lock"
            iconTone="positive"
            title="Tú autorizas cada movimiento"
            subtitle="Permisos de consulta separados de cualquier operación"
          />
        </ListGroup>
      </View>

      <View style={styles.actions}>
        <ActionButton
          label="Conectar con Belo (Live)"
          variant="confirm"
          onPress={handleEnterLive}
        />
        <ActionButton
          label="Explorar en modo Demo"
          variant="secondary"
          onPress={handleEnterDemo}
        />
        <ActionButton
          label="Conocer alcance y permisos"
          variant="ghost"
          onPress={() => router.push("/preferencias")}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: spacing.s2,
    marginBottom: spacing.s6,
  },
  section: {
    marginBottom: spacing.s8,
  },
  sectionHead: {
    marginBottom: spacing.s3,
  },
  actions: {
    gap: spacing.s2,
  },
});
