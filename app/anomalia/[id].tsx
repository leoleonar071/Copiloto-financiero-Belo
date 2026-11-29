import React from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { ActionButton } from "@/src/components/ui/ActionButton";
import { AppText, MoneyText } from "@/src/components/ui/AppText";
import { ListGroup, ListRow } from "@/src/components/ui/ListGroup";
import { Screen } from "@/src/components/ui/Screen";
import { ScreenHeader } from "@/src/components/ui/ScreenHeader";
import { useDemo } from "@/src/demo/DemoContext";
import { formatMoney } from "@/src/demo/format";
import { spacing } from "@/src/theme/tokens";
import { goBackOrFallback } from "@/src/utils/navigation";

export default function AnomaliaDetalleScreen() {
  const router = useRouter();
  const { state, dispatch } = useDemo();
  const { anomaly } = state;

  const isLegitimate = anomaly.resolution === "legitimate";
  const isUnrecognized = anomaly.resolution === "unrecognized";

  return (
    <Screen
      hasBottomNav={false}
      header={
        <ScreenHeader
          title="Posible duplicado"
          isDemo={state.dataSourceMode === "demo"}
          liveHealth={state.dataHealth}
          onPressBack={() =>
            goBackOrFallback(router, "/(tabs)/movimientos?tab=revision")
          }
        />
      }
    >
      <View style={styles.heroWrap}>
        <AppText role="rowMetadata" tone="muted">
          No implica fraude confirmado · Ya reflejado en saldo inicial
        </AppText>
        <MoneyText cents={anomaly.amountCents} role="hero" />
        <AppText
          role="stateLabel"
          tone={isLegitimate ? "positive" : isUnrecognized ? "warning" : "risk"}
        >
          {isLegitimate
            ? "Resuelta como legítima · Saldos sin cambios"
            : isUnrecognized
              ? "Marcada para revisión · Sin débito ni devolución automática"
              : anomaly.reason}
        </AppText>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText role="sectionLabel" tone="sectionCanvas">
            Movimientos comparados
          </AppText>
        </View>
        <ListGroup>
          {anomaly.movements.map((m) => (
            <ListRow
              key={m.id}
              icon="shieldAlert"
              iconTone={m.status === "pending" ? "warning" : "neutral"}
              title={m.label}
              subtitle={m.dateLabel}
              rightTop={formatMoney(anomaly.amountCents)}
              rightBottom={
                m.status === "pending" ? "Pendiente" : "Contabilizado"
              }
              rightBottomTone={m.status === "pending" ? "warning" : "muted"}
            />
          ))}
        </ListGroup>
        <View style={styles.inlineLink}>
          <ActionButton
            label="Alternar 2.º cargo contabilizado/pendiente (H-05 / H-06)"
            variant="link"
            onPress={() => dispatch({ type: "TOGGLE_ANOMALY_SECOND_PENDING" })}
          />
        </View>
      </View>

      <View style={styles.actions}>
        <ActionButton
          label="Reconozco ambos"
          variant="secondary"
          onPress={() =>
            dispatch({ type: "RESOLVE_ANOMALY", resolution: "legitimate" })
          }
        />
        <ActionButton
          label="No reconozco uno"
          variant="ghost"
          recommended
          onPress={() =>
            dispatch({ type: "RESOLVE_ANOMALY", resolution: "unrecognized" })
          }
        />
        <ActionButton
          label="Consultar con el agente"
          variant="ghost"
          onPress={() =>
            router.push({
              pathname: "/(tabs)/agente",
              params: {
                prompt: `Revisar posible cargo duplicado en ${anomaly.merchant}`,
              },
            })
          }
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroWrap: {
    gap: spacing.s1,
    marginBottom: spacing.s6,
  },
  section: {
    marginBottom: spacing.s8,
  },
  sectionHead: {
    marginBottom: spacing.s3,
  },
  inlineLink: {
    marginTop: spacing.s2,
    alignItems: "flex-start",
  },
  actions: {
    gap: spacing.s2,
  },
});
