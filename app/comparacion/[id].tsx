import React, { useMemo, useState } from "react";
import { GestureResponderEvent, Pressable, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ActionButton } from "@/src/components/ui/ActionButton";
import { AppIcon } from "@/src/components/ui/AppIcon";
import { AppText } from "@/src/components/ui/AppText";
import { DecisionSheet } from "@/src/components/ui/DecisionSheet";
import { Screen } from "@/src/components/ui/Screen";
import { ScreenHeader } from "@/src/components/ui/ScreenHeader";
import { SegmentedTabs } from "@/src/components/ui/SegmentedTabs";
import { PLAN_COMPARISONS } from "@/src/demo/fixtures";
import { useDemo } from "@/src/demo/DemoContext";
import { formatMoney } from "@/src/demo/format";
import { getAvailableCents } from "@/src/demo/selectors";
import { PlanComparisonVariant } from "@/src/demo/types";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { radii, spacing } from "@/src/theme/tokens";
import { FONT_FAMILY } from "@/src/theme/typography";
import { goBackOrFallback } from "@/src/utils/navigation";

type PlanOptionId = "stepped" | "basic" | "current";

interface PlanMetric {
  label: string;
  value: string;
  isPositive?: boolean;
}

interface PlanOption {
  id: PlanOptionId;
  name: string;
  badge?: string;
  monthlyCents: number;
  monthlySavingsCents: number;
  annualSavingsCents: number;
  conditionSuffix: string;
  discountBadge?: string;
  showInfo: boolean;
  metrics: [PlanMetric, PlanMetric, PlanMetric];
}

const SIMILAR_PLATFORMS = [
  {
    id: "prime",
    name: "Prime Video",
    monthlyCents: 600,
    discountBadge: "-60%",
    note: "Incluye envíos y streaming HD sin anuncios adicionales en plan base.",
  },
  {
    id: "disney",
    name: "Disney+",
    monthlyCents: 900,
    discountBadge: "-40%",
    note: "Catálogo familiar y series en HD; pago mensual cancelable en cualquier ciclo.",
  },
  {
    id: "max",
    name: "Max (HBO)",
    monthlyCents: 1000,
    discountBadge: "-33%",
    note: "Estrenos y series HBO en Full HD para hasta 2 dispositivos.",
  },
] as const;

/**
 * S-10 Alternativas — Top-aligned radio cards with clear price/title hierarchy,
 * goal-impact bar anchored above sticky CTA, and compact Bottom Sheet metrics.
 */
export default function ComparacionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const { colors, elevation, mode } = useThemeTokens();
  const { state, dispatch } = useDemo();

  const initialVariant: PlanComparisonVariant =
    params.id === "H-04" ? "H-04" : state.planComparisonVariant;
  const [variant, setVariant] = useState<PlanComparisonVariant>(initialVariant);
  const [selectedPlanId, setSelectedPlanId] = useState<PlanOptionId>("stepped");
  const [detailPlanId, setDetailPlanId] = useState<PlanOptionId | null>(null);
  const [expandedPlatformId, setExpandedPlatformId] = useState<string | null>(
    null,
  );
  const [appliedPlanId, setAppliedPlanId] = useState<PlanOptionId | null>(null);
  const [showConditions, setShowConditions] = useState(false);
  const [qaOpen, setQaOpen] = useState(false);

  const recurring = state.commitments.find((c) => c.kind === "flexible");
  const serviceName = recurring?.title ?? "Netflix";
  const currentMonthlyCents = recurring?.amountCents ?? 1500;
  const currentAnnualCents = currentMonthlyCents * 12;
  const availableCents = getAvailableCents(state);
  const fixturePlan = PLAN_COMPARISONS[variant];

  const positiveBadgeBorder =
    mode === "dark" ? "rgba(16,185,129,0.25)" : "rgba(5,150,105,0.22)";

  const planOptions = useMemo<PlanOption[]>(
    () => [
      {
        id: "stepped",
        name: "Plan escalonado",
        badge: "Recomendado",
        monthlyCents: 1200,
        monthlySavingsCents: Math.max(0, currentMonthlyCents - 1200),
        annualSavingsCents: Math.max(0, (currentMonthlyCents - 1200) * 12),
        conditionSuffix: " · Promedio · Mantiene HD",
        discountBadge: "-20%",
        showInfo: true,
        metrics: [
          { label: "Meses 1–3", value: formatMoney(1000) },
          { label: "Meses 4–12", value: formatMoney(1800) },
          { label: "Ahorro", value: "-20%", isPositive: true },
        ],
      },
      {
        id: "basic",
        name: "Plan básico",
        monthlyCents: 1000,
        monthlySavingsCents: Math.max(0, currentMonthlyCents - 1000),
        annualSavingsCents: Math.max(0, (currentMonthlyCents - 1000) * 12),
        conditionSuffix: " · Con anuncios",
        discountBadge: "-33%",
        showInfo: true,
        metrics: [
          { label: "Tarifa", value: `${formatMoney(1000)}/mes` },
          { label: "Calidad", value: "HD · 1 pant." },
          { label: "Ahorro", value: "-33%", isPositive: true },
        ],
      },
      {
        id: "current",
        name: "Plan actual",
        monthlyCents: currentMonthlyCents,
        monthlySavingsCents: 0,
        annualSavingsCents: 0,
        conditionSuffix: " · Sin cambios",
        showInfo: false,
        metrics: [
          { label: "Tarifa", value: `${formatMoney(currentMonthlyCents)}/mes` },
          { label: "Anual", value: `${formatMoney(currentAnnualCents)}/año` },
          { label: "Renovación", value: "En 5 días" },
        ],
      },
    ],
    [currentAnnualCents, currentMonthlyCents],
  );

  const selectedPlan =
    planOptions.find((p) => p.id === selectedPlanId) ?? planOptions[0];
  const detailPlan =
    planOptions.find((p) => p.id === detailPlanId) ?? null;

  const projectedAvailableCents =
    availableCents + selectedPlan.monthlySavingsCents;

  const handleSelectVariant = (next: PlanComparisonVariant) => {
    setVariant(next);
    dispatch({ type: "SET_PLAN_COMPARISON_VARIANT", variant: next });
  };

  const handleOpenInfo = (e: GestureResponderEvent, id: PlanOptionId) => {
    e.stopPropagation();
    setExpandedPlatformId(null);
    setDetailPlanId(id);
  };

  const handleSelectPlan = (id: PlanOptionId) => {
    setSelectedPlanId(id);
    if (appliedPlanId && appliedPlanId !== id) {
      setAppliedPlanId(null);
    }
  };

  const handlePrimaryCta = () => {
    if (selectedPlan.id === "current") {
      goBackOrFallback(router, "/suscripcion/com-entertainment");
      return;
    }
    setAppliedPlanId(selectedPlan.id);
  };

  const primaryCtaLabel =
    selectedPlan.id === "current"
      ? "Mantener plan actual"
      : appliedPlanId === selectedPlan.id
        ? `Plan aplicado (${formatMoney(selectedPlan.monthlyCents)}/mes)`
        : `Aplicar plan (${formatMoney(selectedPlan.monthlyCents)}/mes)`;

  return (
    <Screen
      hasBottomNav={false}
      header={
        <ScreenHeader
          title="Alternativas"
          isDemo
          onPressBack={() =>
            goBackOrFallback(router, "/suscripcion/com-entertainment")
          }
          onPressDemo={() => setQaOpen(true)}
        />
      }
    >
      <View style={styles.screenBody}>
        {/* Encabezado dinámico */}
        <View style={styles.heroWrap}>
          <AppText role="rowMetadata" tone="muted">
            {`Ahorro anual · ${serviceName}`}
          </AppText>
          <AppText role="hero" numeric>
            {`${formatMoney(selectedPlan.annualSavingsCents)}/año`}
          </AppText>
        </View>

        {/* Selector de 3 tarjetas con alineación superior */}
        <View style={styles.planList}>
          {planOptions.map((option) => {
            const isSelected = option.id === selectedPlanId;
            return (
              <Pressable
                key={option.id}
                testID={`plan-option-${option.id}`}
                onPress={() => handleSelectPlan(option.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                style={({ pressed }) => [
                  styles.planCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: isSelected ? colors.text : colors.cardBorder,
                  },
                  mode === "light" ? elevation.cardShadow : undefined,
                  pressed && { opacity: 0.9 },
                ]}
              >
                <View
                  style={[
                    styles.radioOuter,
                    {
                      borderColor: isSelected ? colors.text : colors.meta,
                    },
                  ]}
                >
                  {isSelected ? (
                    <View
                      style={[
                        styles.radioInner,
                        { backgroundColor: colors.text },
                      ]}
                    />
                  ) : null}
                </View>

                <View style={styles.planContent}>
                  {/* Fila 1: Título 16px semibold + Badge neutro */}
                  <View style={styles.planLineOne}>
                    <AppText
                      role="rowTitle"
                      style={styles.planTitle}
                      numberOfLines={1}
                    >
                      {option.name}
                    </AppText>
                    {option.badge ? (
                      <View
                        style={[
                          styles.recommendedBadge,
                          { backgroundColor: colors.buttonSecondaryBg },
                        ]}
                      >
                        <AppText
                          role="demoBadge"
                          tone="muted"
                          style={styles.badgeText}
                        >
                          {option.badge}
                        </AppText>
                      </View>
                    ) : null}
                  </View>

                  {/* Fila 2: Precio mensual prominente + condición secundaria */}
                  <AppText role="rowMetadata" tone="muted" numberOfLines={1}>
                    <AppText
                      role="stateLabel"
                      numeric
                      style={styles.planPrice}
                    >
                      {`${formatMoney(option.monthlyCents)}/mes`}
                    </AppText>
                    <AppText
                      role="demoBadge"
                      tone="muted"
                      style={styles.planCondition}
                    >
                      {option.conditionSuffix}
                    </AppText>
                  </AppText>

                  {/* Fila 3: Etiqueta verde de descuento */}
                  {option.discountBadge ? (
                    <View
                      style={[
                        styles.discountBadge,
                        {
                          backgroundColor: colors.iconPositiveBg,
                          borderColor: positiveBadgeBorder,
                        },
                      ]}
                    >
                      <AppText
                        role="demoBadge"
                        tone="positive"
                        numeric
                        style={styles.discountText}
                      >
                        {option.discountBadge}
                      </AppText>
                    </View>
                  ) : null}
                </View>

                {option.showInfo ? (
                  <Pressable
                    testID={`plan-info-${option.id}`}
                    onPress={(e) => handleOpenInfo(e, option.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Detalle de ${option.name}`}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={({ pressed }) => [
                      styles.infoBtn,
                      { backgroundColor: colors.buttonSecondaryBg },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <AppIcon name="info" size={15} color={colors.text} />
                  </Pressable>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {showConditions ? (
          <View
            style={[
              styles.conditionsCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.cardBorder,
              },
            ]}
          >
            <AppText role="rowMetadata" tone="muted">
              {fixturePlan.conditionsNote}
            </AppText>
          </View>
        ) : null}

        {/* Barra de impacto en la meta + Sticky Bottom CTA */}
        <View style={styles.bottomSection}>
          <View
            style={[
              styles.goalImpactBar,
              {
                backgroundColor: colors.buttonSecondaryBg,
                borderColor: colors.cardBorder,
              },
            ]}
          >
            <AppText
              role="demoBadge"
              tone="muted"
              style={styles.goalImpactLeft}
              numberOfLines={1}
            >
              {`Meta: ${state.goal.title}`}
            </AppText>
            {selectedPlan.monthlySavingsCents > 0 ? (
              <AppText
                role="demoBadge"
                tone="positive"
                numeric
                style={styles.goalImpactRight}
                numberOfLines={1}
              >
                {`+${formatMoney(selectedPlan.monthlySavingsCents)}/mes libres (${formatMoney(availableCents)} → ${formatMoney(projectedAvailableCents)})`}
              </AppText>
            ) : (
              <AppText
                role="demoBadge"
                tone="muted"
                numeric
                style={styles.goalImpactRight}
                numberOfLines={1}
              >
                {`Sin cambios (${formatMoney(availableCents)} libres)`}
              </AppText>
            )}
          </View>

          <View style={styles.actions}>
            <ActionButton
              label={primaryCtaLabel}
              variant={
                selectedPlan.id === "current" ||
                appliedPlanId === selectedPlan.id
                  ? "secondary"
                  : "confirm"
              }
              onPress={handlePrimaryCta}
            />
            <ActionButton
              label={showConditions ? "Ocultar condiciones" : "Ver condiciones"}
              variant="ghost"
              onPress={() => setShowConditions((prev) => !prev)}
            />
          </View>
        </View>
      </View>

      {/* Bottom Sheet minimalista con resumen de métricas */}
      <DecisionSheet
        visible={detailPlan !== null}
        onClose={() => setDetailPlanId(null)}
        title={detailPlan ? detailPlan.name : ""}
        compactHeader
        maxHeightRatio={0.78}
        footer={
          detailPlan ? (
            <ActionButton
              label="Seleccionar este plan"
              variant="confirm"
              onPress={() => {
                handleSelectPlan(detailPlan.id);
                setDetailPlanId(null);
              }}
            />
          ) : undefined
        }
      >
        {detailPlan ? (
          <View style={styles.sheetBody}>
            {/* 3 mini-tarjetas horizontales */}
            <View style={styles.metricGrid}>
              {detailPlan.metrics.map((metric) => (
                <View
                  key={metric.label}
                  style={[
                    styles.metricBox,
                    { backgroundColor: colors.buttonSecondaryBg },
                  ]}
                >
                  <AppText
                    role="demoBadge"
                    tone="muted"
                    style={styles.metricLabel}
                    numberOfLines={1}
                  >
                    {metric.label}
                  </AppText>
                  <AppText
                    role="stateLabel"
                    tone={metric.isPositive ? "positive" : undefined}
                    numeric
                    style={styles.metricValue}
                    numberOfLines={1}
                  >
                    {metric.value}
                  </AppText>
                </View>
              ))}
            </View>

            {/* Otras plataformas */}
            <View style={styles.similarSection}>
              <AppText role="sectionLabel" tone="section">
                Otras plataformas similares
              </AppText>
              <View
                style={[
                  styles.similarList,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.cardBorder,
                  },
                ]}
              >
                {SIMILAR_PLATFORMS.map((plat, idx) => {
                  const isExpanded = expandedPlatformId === plat.id;
                  return (
                    <Pressable
                      key={plat.id}
                      onPress={() =>
                        setExpandedPlatformId((prev) =>
                          prev === plat.id ? null : plat.id,
                        )
                      }
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.similarRow,
                        idx > 0
                          ? {
                              borderTopWidth: StyleSheet.hairlineWidth,
                              borderTopColor: colors.line,
                            }
                          : undefined,
                        pressed && { opacity: 0.8 },
                      ]}
                    >
                      <View style={styles.similarTopRow}>
                        <AppText role="stateLabel" style={styles.similarName}>
                          {plat.name}
                        </AppText>
                        <View style={styles.similarRight}>
                          <AppText role="rowMetadata" tone="muted" numeric>
                            {`${formatMoney(plat.monthlyCents)}/mes`}
                          </AppText>
                          <View
                            style={[
                              styles.discountBadgeInline,
                              {
                                backgroundColor: colors.iconPositiveBg,
                                borderColor: positiveBadgeBorder,
                              },
                            ]}
                          >
                            <AppText
                              role="demoBadge"
                              tone="positive"
                              numeric
                              style={styles.discountText}
                            >
                              {plat.discountBadge}
                            </AppText>
                          </View>
                          <AppIcon
                            name="chevronRight"
                            size={16}
                            color={colors.muted}
                          />
                        </View>
                      </View>
                      {isExpanded ? (
                        <AppText
                          role="rowMetadata"
                          tone="muted"
                          style={styles.similarNote}
                        >
                          {plat.note}
                        </AppText>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        ) : null}
      </DecisionSheet>

      {/* Sheet QA demo */}
      <DecisionSheet
        visible={qaOpen}
        onClose={() => setQaOpen(false)}
        kicker="MODO DEMO · QA"
        title="Escenario de comparación"
        subtitle="Alterna entre liquidez viable y caso sin liquidez inmediata"
        footer={
          <ActionButton
            label="Cerrar"
            variant="secondary"
            onPress={() => setQaOpen(false)}
          />
        }
      >
        <View style={styles.qaWrap}>
          <SegmentedTabs
            options={[
              { value: "H-03", label: "Viable (H-03)" },
              { value: "H-04", label: "Sin liquidez (H-04)" },
            ]}
            value={variant}
            onChange={handleSelectVariant}
            accessibilityLabel="Escenario de comparación demo"
          />
        </View>
      </DecisionSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screenBody: {
    flex: 1,
  },
  heroWrap: {
    gap: spacing.s1,
    marginBottom: spacing.s6,
  },
  planList: {
    gap: spacing.s3,
    marginBottom: spacing.s5,
  },
  planCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.s4,
    gap: 14,
  },
  radioOuter: {
    width: 20,
    height: 20,
    marginTop: 2,
    borderRadius: 999,
    borderWidth: 1.75,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  planContent: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  planLineOne: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s2,
    flexWrap: "wrap",
  },
  planTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: FONT_FAMILY.semibold,
    fontWeight: "600",
  },
  recommendedBadge: {
    paddingHorizontal: spacing.s2,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  badgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "500",
  },
  planPrice: {
    fontSize: 14,
    lineHeight: 19,
    fontFamily: FONT_FAMILY.medium,
    fontWeight: "500",
  },
  planCondition: {
    fontSize: 12,
    lineHeight: 18,
  },
  discountBadge: {
    alignSelf: "flex-start",
    marginTop: 6,
    paddingHorizontal: spacing.s2,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  discountBadgeInline: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  discountText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "600",
  },
  infoBtn: {
    alignSelf: "flex-start",
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  conditionsCard: {
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.s3,
    marginBottom: spacing.s4,
  },
  bottomSection: {
    marginTop: "auto",
    paddingTop: spacing.s4,
    paddingBottom: spacing.s2,
  },
  goalImpactBar: {
    borderRadius: radii.cta,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: spacing.s3,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.s2,
  },
  goalImpactLeft: {
    fontSize: 12,
    lineHeight: 16,
    flexShrink: 1,
  },
  goalImpactRight: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    textAlign: "right",
  },
  actions: {
    gap: spacing.s2,
  },
  sheetBody: {
    gap: spacing.s5,
  },
  metricGrid: {
    flexDirection: "row",
    gap: spacing.s2,
    marginTop: spacing.s2,
  },
  metricBox: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: spacing.s2,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  metricLabel: {
    fontSize: 11,
    lineHeight: 14,
  },
  metricValue: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: "600",
    textAlign: "center",
  },
  similarSection: {
    gap: spacing.s2,
  },
  similarList: {
    borderRadius: radii.card,
    borderWidth: 1,
    overflow: "hidden",
  },
  similarRow: {
    paddingHorizontal: spacing.s3,
    paddingVertical: spacing.s3,
    gap: spacing.s1,
  },
  similarTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.s2,
  },
  similarName: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  similarRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s2,
  },
  similarNote: {
    marginTop: 2,
  },
  qaWrap: {
    marginTop: spacing.s3,
  },
});
