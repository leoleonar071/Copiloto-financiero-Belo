import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { ActionButton } from "@/src/components/ui/ActionButton";
import { AppText } from "@/src/components/ui/AppText";
import { ListGroup, ListRow } from "@/src/components/ui/ListGroup";
import { Screen } from "@/src/components/ui/Screen";
import { ScreenHeader } from "@/src/components/ui/ScreenHeader";
import { SegmentedTabs } from "@/src/components/ui/SegmentedTabs";
import { StateView } from "@/src/components/ui/StateView";
import { useDemo } from "@/src/demo/DemoContext";
import { spacing } from "@/src/theme/tokens";
import { goBackOrFallback } from "@/src/utils/navigation";

type NotifFilter = "todas" | "unread";

export default function NotificacionesScreen() {
  const router = useRouter();
  const { state, dispatch } = useDemo();
  const [filter, setFilter] = useState<NotifFilter>("todas");

  const items =
    filter === "unread"
      ? state.notifications.filter((n) => !n.read)
      : state.notifications;

  const handleOpenNotification = (id: string, targetPath: string) => {
    dispatch({ type: "MARK_NOTIFICATION_READ", id });
    if (targetPath === "/plan") {
      router.push("/(tabs)/movimientos?tab=compromisos");
    } else if (targetPath === "/oferta/O-02") {
      router.push("/intencion");
    } else if (targetPath.startsWith("/anomalia/")) {
      router.push({
        pathname: "/anomalia/[id]",
        params: { id: "anom-dup-30" },
      });
    } else if (targetPath.startsWith("/suscripcion/")) {
      router.push({
        pathname: "/suscripcion/[id]",
        params: { id: "com-entertainment" },
      });
    } else {
      router.push("/(tabs)");
    }
  };

  return (
    <Screen
      hasBottomNav={false}
      header={
        <ScreenHeader
          title="Notificaciones"
          isDemo
          onPressBack={() => goBackOrFallback(router, "/(tabs)")}
        />
      }
    >
      <View style={styles.segmentWrap}>
        <SegmentedTabs
          options={[
            { value: "todas", label: "Todas" },
            { value: "unread", label: "Sin leer" },
          ]}
          value={filter}
          onChange={setFilter}
          accessibilityLabel="Filtro de notificaciones"
        />
      </View>

      {items.length === 0 ? (
        <StateView
          kind="empty"
          title="Sin novedades sin leer"
          description={state.goal.lastSearchLabel}
          actionLabel="Ver todas"
          onAction={() => setFilter("todas")}
        />
      ) : (
        <View style={styles.section}>
          <ListGroup>
            {items.map((n) => (
              <ListRow
                key={n.id}
                icon={
                  n.category === "priority"
                    ? "clock"
                    : n.category === "offer"
                      ? "tag"
                      : n.category === "anomaly"
                        ? "shieldAlert"
                        : "repeat"
                }
                iconTone={
                  n.category === "priority"
                    ? "warning"
                    : n.category === "anomaly"
                      ? "risk"
                      : "neutral"
                }
                title={n.title}
                subtitle={`${n.subtitle} · ${n.dateLabel}`}
                rightBottom={n.read ? "Leída" : "Nueva"}
                rightBottomTone={n.read ? "muted" : "warning"}
                onPress={() => handleOpenNotification(n.id, n.targetPath)}
              />
            ))}
          </ListGroup>
        </View>
      )}

      <View style={styles.actionsRow}>
        <ActionButton
          label="Marcar leídas"
          variant="compact"
          onPress={() => dispatch({ type: "MARK_ALL_NOTIFICATIONS_READ" })}
        />
        <ActionButton
          label="Preferencias"
          variant="link"
          onPress={() => router.push("/preferencias")}
        />
      </View>

      <AppText role="rowMetadata" tone="muted" style={styles.note}>
        Marcar una alerta como leída no resuelve cargos ni ejecuta pagos.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  segmentWrap: {
    marginBottom: spacing.s6,
  },
  section: {
    marginBottom: spacing.s6,
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.s3,
  },
  note: {
    marginTop: spacing.s4,
  },
});
