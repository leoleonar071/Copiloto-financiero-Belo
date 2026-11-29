import React from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { AppText } from "@/src/components/ui/AppText";
import { ListGroup, ListRow } from "@/src/components/ui/ListGroup";
import { Screen } from "@/src/components/ui/Screen";
import { ScreenHeader } from "@/src/components/ui/ScreenHeader";
import { PLAN_COMPARISONS } from "@/src/demo/fixtures";
import { useDemo } from "@/src/demo/DemoContext";
import { formatMoney } from "@/src/demo/format";
import { spacing } from "@/src/theme/tokens";
import { goBackOrFallback } from "@/src/utils/navigation";

export default function HistorialScreen() {
  const router = useRouter();
  const { state } = useDemo();

  const contributedCents =
    state.lastReceipt?.status === "confirmed" ? state.lastReceipt.amountCents : 0;
  const releasedFutureCents = state.recurringExternalConfirmed ? 1500 : 0;
  const potentialAnnualCents =
    PLAN_COMPARISONS[state.planComparisonVariant].potentialAnnualSavingsCents;

  return (
    <Screen
      hasBottomNav={false}
      header={
        <ScreenHeader
          title="Historial e impacto"
          isDemo
          onPressBack={() => goBackOrFallback(router, "/(tabs)")}
        />
      }
    >
      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText role="sectionLabel" tone="sectionCanvas">
            Métricas separadas (no acumulables)
          </AppText>
        </View>
        <ListGroup>
          <ListRow
            icon="goals"
            iconTone="positive"
            title="Aportado a meta (simulado)"
            subtitle="Solo movimientos confirmados"
            rightTop={formatMoney(contributedCents)}
            rightBottom={contributedCents > 0 ? "Confirmado" : "Sin aporte"}
            rightBottomTone={contributedCents > 0 ? "positive" : "muted"}
          />
          <ListRow
            icon="repeat"
            iconTone="neutral"
            title="Compromiso futuro liberado"
            subtitle="No equivale a ingreso bancario"
            rightTop={formatMoney(releasedFutureCents)}
            rightBottom={
              state.recurringExternalConfirmed ? "Confirmado" : "Pendiente"
            }
          />
          <ListRow
            icon="tag"
            iconTone="neutral"
            title="Ahorro potencial (comparador)"
            subtitle="Estimación anual independiente"
            rightTop={formatMoney(potentialAnnualCents)}
            rightBottom="Potencial"
          />
        </ListGroup>
      </View>

      {state.lastReceipt ? (
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <AppText role="sectionLabel" tone="sectionCanvas">
              Último comprobante demo
            </AppText>
          </View>
          <ListGroup>
            <ListRow
              icon="check"
              iconTone={
                state.lastReceipt.status === "confirmed" ? "positive" : "warning"
              }
              title={`Referencia ${state.lastReceipt.referenceId}`}
              subtitle={state.lastReceipt.note}
              rightTop={formatMoney(state.lastReceipt.amountCents)}
              rightBottom={state.lastReceipt.timestampLabel}
            />
          </ListGroup>
        </View>
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText role="sectionLabel" tone="sectionCanvas">
            Registro de eventos
          </AppText>
        </View>
        <ListGroup>
          {state.auditLog.map((evt) => (
            <ListRow
              key={evt.id}
              icon="info"
              iconTone="neutral"
              title={evt.summary}
              subtitle={`${evt.timestampLabel} · Escenario ${evt.scenario}`}
            />
          ))}
        </ListGroup>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: spacing.s8,
  },
  sectionHead: {
    marginBottom: spacing.s3,
  },
});
