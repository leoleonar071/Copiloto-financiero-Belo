import React, { useEffect, useState } from "react";
import { Linking, StyleSheet, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { ActionButton } from "@/src/components/ui/ActionButton";
import { AppText } from "@/src/components/ui/AppText";
import { ListGroup, ListRow } from "@/src/components/ui/ListGroup";
import { Screen } from "@/src/components/ui/Screen";
import { ScreenHeader } from "@/src/components/ui/ScreenHeader";
import { SegmentedTabs } from "@/src/components/ui/SegmentedTabs";
import { useDemo } from "@/src/demo/DemoContext";
import { formatMoney } from "@/src/demo/format";
import { beloClient } from "@/src/services/beloClient";
import { useTheme } from "@/src/theme/ThemeProvider";
import { radii, spacing, ThemeMode } from "@/src/theme/tokens";
import { goBackOrFallback } from "@/src/utils/navigation";

export default function PreferenciasScreen() {
  const router = useRouter();
  const { mode, setMode, tokens } = useTheme();
  const { state, dispatch, refreshLiveContext } = useDemo();
  const [isBeloConnected, setIsBeloConnected] = useState<boolean>(true);
  const [oauthStatusLabel, setOauthStatusLabel] = useState<string>("Conectar ›");
  const [showManualMcpForm, setShowManualMcpForm] = useState<boolean>(false);
  const [mcpUrlInput, setMcpUrlInput] = useState<string>("");
  const [mcpTokenInput, setMcpTokenInput] = useState<string>("");
  const [mcpFeedback, setMcpFeedback] = useState<string | null>(null);
  const [preferredNameInput, setPreferredNameInput] = useState<string>(
    state.userName && state.userName !== "Titular" ? state.userName : ""
  );
  const [nameSavedNote, setNameSavedNote] = useState<string | null>(null);

  useEffect(() => {
    if (state.dataSourceMode !== "belo_live") return;
    let cancelled = false;
    beloClient
      .fetchBeloConnectionStatus()
      .then((status) => {
        if (!cancelled) {
          setIsBeloConnected(status.connected);
        }
      })
      .catch(() => {
        // Keep current visual state if offline
      });
    return () => {
      cancelled = true;
    };
  }, [state.dataSourceMode]);

  const handleDisconnectBelo = async () => {
    setMcpFeedback(null);
    try {
      const res = await beloClient.disconnectBeloAccount();
      setIsBeloConnected(false);
      setOauthStatusLabel("Conectar ›");
      setMcpFeedback(res.message);
    } catch (err) {
      setMcpFeedback(
        err instanceof Error ? err.message : "No se pudo cerrar la sesión."
      );
    }
  };

  const handleConnectBeloOAuth = async () => {
    setOauthStatusLabel("Conectando...");
    setMcpFeedback(null);
    try {
      const res = await beloClient.connectBeloOAuth(
        mcpUrlInput.trim() || undefined
      );
      if (res.state === "authenticating" && res.authUrl) {
        setOauthStatusLabel("Autoriza en Belo");
        await Linking.openURL(res.authUrl);
      } else {
        setIsBeloConnected(true);
        setOauthStatusLabel("Activa");
        await refreshLiveContext();
      }
    } catch (err) {
      setOauthStatusLabel("Usar Token ›");
      setShowManualMcpForm(true);
      setMcpFeedback(
        err instanceof Error
          ? err.message
          : "Ingresa tu URL y Token Bearer MCP de Belo."
      );
    }
  };

  const handleSaveManualMcpCredentials = async () => {
    if (!mcpTokenInput.trim()) {
      setMcpFeedback("Ingresa el Token Bearer de tu sesión MCP de Belo.");
      return;
    }
    setOauthStatusLabel("Guardando...");
    setMcpFeedback(null);
    try {
      await beloClient.connectBeloOAuth(
        mcpUrlInput.trim() || undefined,
        mcpTokenInput.trim()
      );
      setMcpTokenInput("");
      setShowManualMcpForm(false);
      setIsBeloConnected(true);
      setOauthStatusLabel("Activa");
      await refreshLiveContext();
      setMcpFeedback("Cuenta de Belo sincronizada en Cloudflare.");
    } catch (err) {
      setOauthStatusLabel("Reintentar");
      setMcpFeedback(
        err instanceof Error ? err.message : "No se pudo guardar la credencial."
      );
    }
  };

  const themeOptions: { value: ThemeMode; label: string }[] = [
    { value: "dark", label: "Oscuro" },
    { value: "light", label: "Claro" },
    { value: "system", label: "Sistema" },
  ];

  const sourceOptions: { value: "demo" | "belo_live"; label: string }[] = [
    { value: "demo", label: "Demo local" },
    { value: "belo_live", label: "Belo MCP (Live)" },
  ];

  const cycleMaxOperation = () => {
    const steps = [100, 2500, 5000, 10000];
    const idx = steps.indexOf(state.guardrails.maxPerOperationCents);
    const next = steps[(idx + 1) % steps.length];
    dispatch({
      type: "UPDATE_GUARDRAILS",
      patch: { maxPerOperationCents: next },
    });
  };

  const cycleMinReserve = () => {
    const steps = [0, 50, 10000, 15000];
    const idx = steps.indexOf(state.guardrails.minProtectedReserveCents);
    const next = steps[(idx + 1) % steps.length];
    dispatch({
      type: "UPDATE_GUARDRAILS",
      patch: { minProtectedReserveCents: next },
    });
  };

  return (
    <Screen
      hasBottomNav={false}
      header={
        <ScreenHeader
          title="Preferencias"
          isDemo={state.dataSourceMode === "demo"}
          onPressBack={() => goBackOrFallback(router, "/(tabs)")}
        />
      }
    >
      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText role="sectionLabel" tone="sectionCanvas">
            Tu perfil para el agente
          </AppText>
        </View>
        <View
          style={[
            styles.mcpFormCard,
            {
              backgroundColor: tokens.colors.surface,
              borderColor: tokens.colors.cardBorder,
            },
          ]}
        >
          <AppText role="rowMetadata" tone="muted">
            ¿Cómo prefieres que te llame CardOps al conversar por voz o chat?
          </AppText>
          <TextInput
            value={preferredNameInput}
            onChangeText={(txt) => {
              setPreferredNameInput(txt);
              if (nameSavedNote) setNameSavedNote(null);
            }}
            placeholder="Ej: Leo"
            placeholderTextColor={tokens.colors.meta}
            style={[
              styles.mcpInput,
              {
                color: tokens.colors.text,
                backgroundColor: tokens.colors.canvas,
                borderColor: tokens.colors.buttonBorder,
              },
            ]}
          />
          <ActionButton
            label="Guardar nombre"
            variant="secondary"
            onPress={() => {
              const clean = preferredNameInput.trim();
              if (!clean) return;
              dispatch({ type: "SET_USER_NAME", userName: clean });
              setNameSavedNote(`¡Listo! El agente te saludará como ${clean}.`);
              if (state.dataSourceMode === "belo_live") {
                void beloClient
                  .saveObligation({
                    kind: "profile",
                    action: "upsert",
                    userName: clean,
                  })
                  .catch(() => {});
              }
            }}
          />
          {nameSavedNote ? (
            <AppText role="rowMetadata" tone="positive">
              {nameSavedNote}
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText role="sectionLabel" tone="sectionCanvas">
            Apariencia
          </AppText>
        </View>
        <SegmentedTabs
          options={themeOptions}
          value={mode}
          onChange={setMode}
          accessibilityLabel="Tema de CardOps"
        />
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText role="sectionLabel" tone="sectionCanvas">
            Fuente de datos
          </AppText>
        </View>
        <SegmentedTabs
          options={sourceOptions}
          value={state.dataSourceMode}
          onChange={(nextMode) =>
            dispatch({ type: "SET_DATA_SOURCE_MODE", mode: nextMode })
          }
          accessibilityLabel="Fuente de datos Belo"
        />
        {state.dataSourceMode === "belo_live" ? (
          <View style={styles.actions}>
            {isBeloConnected ? (
              <ListGroup>
                <ListRow
                  icon="shieldCheck"
                  iconTone="positive"
                  title="Cuenta de Belo conectada"
                  subtitle="Sesión MCP activa en Cloudflare · Toca para actualizar saldos"
                  rightBottom="Activa"
                  rightBottomTone="positive"
                  onPress={() => {
                    void refreshLiveContext();
                  }}
                />
                <ListRow
                  icon="arrowLeftRight"
                  iconTone="neutral"
                  title="Cambiar cuenta o cerrar sesión"
                  subtitle="Desvincula esta cuenta si deseas iniciar sesión con otra"
                  rightBottom="Cerrar sesión ›"
                  rightBottomTone="warning"
                  onPress={() => {
                    void handleDisconnectBelo();
                  }}
                />
              </ListGroup>
            ) : (
              <>
                <ListGroup>
                  <ListRow
                    icon="shieldCheck"
                    iconTone="positive"
                    title="Conectar cuenta Belo (1 clic OAuth)"
                    subtitle="Inicia sesión en Belo vía Bifrost OAuth 2.1"
                    rightBottom={oauthStatusLabel}
                    rightBottomTone="positive"
                    onPress={() => {
                      void handleConnectBeloOAuth();
                    }}
                  />
                  <ListRow
                    icon="lock"
                    iconTone="neutral"
                    title="Usar URL / Token manual"
                    subtitle="Opcional para endpoints MCP personalizados"
                    rightBottom={showManualMcpForm ? "Ocultar" : "Abrir ›"}
                    rightBottomTone="muted"
                    onPress={() => setShowManualMcpForm((prev) => !prev)}
                  />
                </ListGroup>

                {showManualMcpForm ? (
                  <View
                    style={[
                      styles.mcpFormCard,
                      {
                        backgroundColor: tokens.colors.surface,
                        borderColor: tokens.colors.cardBorder,
                      },
                    ]}
                  >
                    <AppText role="rowMetadata" tone="muted">
                      URL del servidor MCP (por defecto https://b2b.belo.app/mcp)
                    </AppText>
                    <TextInput
                      value={mcpUrlInput}
                      onChangeText={setMcpUrlInput}
                      placeholder="https://b2b.belo.app/mcp"
                      placeholderTextColor={tokens.colors.muted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={[
                        styles.mcpInput,
                        {
                          color: tokens.colors.text,
                          backgroundColor: tokens.colors.canvas,
                          borderColor: tokens.colors.buttonBorder,
                        },
                      ]}
                    />
                    <AppText role="rowMetadata" tone="muted">
                      Token Bearer de Belo MCP
                    </AppText>
                    <TextInput
                      value={mcpTokenInput}
                      onChangeText={setMcpTokenInput}
                      placeholder="Pegar token de acceso MCP..."
                      placeholderTextColor={tokens.colors.muted}
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={[
                        styles.mcpInput,
                        {
                          color: tokens.colors.text,
                          backgroundColor: tokens.colors.canvas,
                          borderColor: tokens.colors.buttonBorder,
                        },
                      ]}
                    />
                    <ActionButton
                      label="Guardar credenciales en Cloudflare"
                      variant="confirm"
                      onPress={() => {
                        void handleSaveManualMcpCredentials();
                      }}
                    />
                  </View>
                ) : null}
              </>
            )}

            {mcpFeedback ? (
              <View style={styles.feedbackBox}>
                <AppText role="rowMetadata" tone="muted">
                  {mcpFeedback}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText role="sectionLabel" tone="sectionCanvas">
            Reglas del agente (Guardrails)
          </AppText>
        </View>
        <ListGroup>
          <ListRow
            icon="lock"
            iconTone="positive"
            title="Reserva mínima protegida"
            subtitle="Toca para ajustar el piso intocable"
            rightTop={formatMoney(state.guardrails.minProtectedReserveCents)}
            rightBottom={
              state.preferences.reserveProtectedLocked ? "Protegida" : "Editable"
            }
            rightBottomTone="positive"
            onPress={cycleMinReserve}
          />
          <ListRow
            icon="shieldCheck"
            iconTone="neutral"
            title="Tope por operación"
            subtitle="Toca para cambiar el máximo por propuesta"
            rightTop={formatMoney(state.guardrails.maxPerOperationCents)}
            rightBottom="2FA obligatorio"
            rightBottomTone="positive"
            onPress={cycleMaxOperation}
          />
          <ListRow
            icon="dollarSign"
            iconTone="neutral"
            title="Monedas protegidas"
            subtitle="Prioriza operar desde ARGt para conservar yield"
            rightBottom={state.guardrails.protectedCurrencies.join(" · ")}
            rightBottomTone="muted"
          />
          <ListRow
            icon="arrowLeftRight"
            iconTone="neutral"
            title="Rieles habilitados (Belo MCP)"
            subtitle="Bloquea CBU_USD, ACH y SEPA automáticamente"
            rightBottom={state.guardrails.allowedRails.join(" · ")}
            rightBottomTone="muted"
          />
        </ListGroup>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText role="sectionLabel" tone="sectionCanvas">
            Seguimiento proactivo
          </AppText>
        </View>
        <ListGroup>
          <ListRow
            icon="clock"
            iconTone={state.preferences.followUpPaused ? "warning" : "neutral"}
            title="Seguimiento Goal Hunter"
            subtitle={state.goal.cadenceLabel}
            rightBottom={
              state.preferences.followUpPaused ? "Pausado" : "Activo"
            }
            rightBottomTone={
              state.preferences.followUpPaused ? "warning" : "positive"
            }
            onPress={() => dispatch({ type: "TOGGLE_GOAL_SEARCH_PAUSE" })}
          />
          <ListRow
            icon="repeat"
            iconTone="neutral"
            title="Revisión semanal Savings Scout"
            subtitle="Alternativas para gastos recurrentes"
            rightBottom={
              state.preferences.weeklyScoutEnabled ? "Activa" : "Pausada"
            }
            rightBottomTone={
              state.preferences.weeklyScoutEnabled ? "positive" : "muted"
            }
            onPress={() =>
              dispatch({
                type: "UPDATE_PREFERENCES",
                patch: {
                  weeklyScoutEnabled: !state.preferences.weeklyScoutEnabled,
                },
              })
            }
          />
        </ListGroup>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText role="sectionLabel" tone="sectionCanvas">
            Cuenta y registros
          </AppText>
        </View>
        <ListGroup>
          <ListRow
            icon="clock"
            title="Historial e impacto"
            subtitle="Comprobantes y eventos de auditoría"
            onPress={() => router.push("/historial")}
          />
          <ListRow
            icon="info"
            title="Bienvenida y alcance"
            subtitle="Cómo funciona CardOps, guardrails y permisos 2FA"
            onPress={() => router.push("/bienvenida")}
          />
        </ListGroup>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText role="sectionLabel" tone="sectionCanvas">
            Privacidad y modo
          </AppText>
        </View>
        <ListGroup>
          <ListRow
            icon="info"
            iconTone="neutral"
            title="Alcance de permisos"
            subtitle={
              state.dataSourceMode === "belo_live"
                ? "Lectura vía MCP de Belo; toda operación requiere aprobación 2FA"
                : "Solo datos sintéticos locales; sin movimiento de dinero real"
            }
            rightBottom={
              state.dataSourceMode === "belo_live" ? "Belo MCP" : "Modo demo"
            }
          />
        </ListGroup>

        <View style={styles.actions}>
          <ActionButton
            label="Restablecer demo (Estado B)"
            variant="secondary"
            onPress={() => {
              dispatch({ type: "RESET_DEMO", scenario: "B" });
              router.replace("/(tabs)");
            }}
          />
        </View>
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
  actions: {
    marginTop: spacing.s4,
  },
  mcpFormCard: {
    marginTop: spacing.s3,
    padding: spacing.s4,
    borderRadius: radii.card,
    borderWidth: 1,
    gap: spacing.s2,
  },
  mcpInput: {
    minHeight: 44,
    paddingHorizontal: spacing.s3,
    paddingVertical: spacing.s2,
    borderRadius: radii.secondaryButton,
    borderWidth: 1,
    fontSize: 14,
  },
  feedbackBox: {
    marginTop: spacing.s2,
    paddingHorizontal: spacing.s2,
  },
});
