import React, { useEffect, useMemo, useState } from "react";
import { Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ContributionSheet } from "@/src/components/finance/ContributionSheet";
import { HeroBalance } from "@/src/components/finance/HeroBalance";
import {
  HomeSheetKind,
  HomeSheets,
} from "@/src/components/finance/HomeSheets";
import {
  DetailSheetItem,
  ItemDetailSheet,
} from "@/src/components/finance/ItemDetailSheet";
import { ActionButton } from "@/src/components/ui/ActionButton";
import { AppText } from "@/src/components/ui/AppText";
import { DecisionSheet } from "@/src/components/ui/DecisionSheet";
import { ListGroup, ListRow } from "@/src/components/ui/ListGroup";
import { Screen } from "@/src/components/ui/Screen";
import { ScreenHeader } from "@/src/components/ui/ScreenHeader";
import { SegmentedTabs } from "@/src/components/ui/SegmentedTabs";
import { SwipeTabView } from "@/src/components/ui/SwipeTabView";
import { useDemo } from "@/src/demo/DemoContext";
import { formatMoney } from "@/src/demo/format";
import { resolveMerchantBrand } from "@/src/demo/merchants";
import {
  classifyTransactionVisual,
  getActivityCashFlow,
  getAvailableCents,
  getCommittedAndProtectedCents,
  getLiquiditySegments,
  getUnreadNotificationsCount,
} from "@/src/demo/selectors";
import type { Commitment, TransactionItem } from "@/src/demo/types";
import { beloClient } from "@/src/services/beloClient";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, radii, spacing } from "@/src/theme/tokens";
import { TYPOGRAPHY } from "@/src/theme/typography";

type MovTab = "actividad" | "compromisos" | "revision";
type TxFilter = "all" | "inflow" | "outflow" | "swap" | "review";
type AddRecordKind = "commitment" | "income" | null;

const TX_FILTER_OPTIONS: { value: TxFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "inflow", label: "Ingresos" },
  { value: "outflow", label: "Pagos y envíos" },
  { value: "swap", label: "Conversiones" },
  { value: "review", label: "Por revisar" },
];

export default function MovimientosScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { colors } = useThemeTokens();
  const { state, dispatch, refreshLiveContext } = useDemo();

  const isDemo = state.dataSourceMode === "demo";
  const modeTag = isDemo ? "DEMO" : "BELO LIVE";

  const initialTab: MovTab =
    params.tab === "actividad" ||
    params.tab === "compromisos" ||
    params.tab === "revision"
      ? params.tab
      : !isDemo
        ? "actividad"
        : "compromisos";

  const [tab, setTab] = useState<MovTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState("");
  const [txFilter, setTxFilter] = useState<TxFilter>("all");
  const [showResolvedInbox, setShowResolvedInbox] = useState(false);
  const [activeSheet, setActiveSheet] = useState<HomeSheetKind>(null);
  const [contributionOpen, setContributionOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<DetailSheetItem | null>(null);
  const [addRecordKind, setAddRecordKind] = useState<AddRecordKind>(null);
  const [recordTitle, setRecordTitle] = useState("");
  const [recordAmountUsd, setRecordAmountUsd] = useState("");
  const [recordComKind, setRecordComKind] =
    useState<Commitment["kind"]>("essential");

  useEffect(() => {
    if (
      params.tab === "actividad" ||
      params.tab === "compromisos" ||
      params.tab === "revision"
    ) {
      setTab(params.tab);
    }
  }, [params.tab]);

  const availableCents = getAvailableCents(state);
  const committedCents = getCommittedAndProtectedCents(state);
  const liquiditySegments = getLiquiditySegments(state);
  const cashFlow = useMemo(() => getActivityCashFlow(state), [state]);
  const unreadCount = getUnreadNotificationsCount(state);

  const activeCommitments = state.commitments.filter(
    (c) => c.status === "upcoming"
  );
  const recurringItem = state.commitments.find((c) => c.kind === "flexible");

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.transactions.filter((tx) => {
      const meta = classifyTransactionVisual(tx, state.anomaly.resolution);
      if (txFilter === "inflow" && !meta.isInflow) return false;
      if (
        txFilter === "outflow" &&
        (meta.isInflow || meta.excludeFromCashFlow)
      ) {
        return false;
      }
      if (txFilter === "swap" && meta.kind !== "swap") return false;
      if (
        txFilter === "review" &&
        tx.flag !== "possible_duplicate" &&
        tx.status !== "pending"
      ) {
        return false;
      }

      if (!q) return true;
      const haystack = `${tx.title} ${tx.subtitle} ${tx.currency ?? ""} ${tx.dateLabel}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [state.transactions, state.anomaly.resolution, searchQuery, txFilter]);

  const groupedTransactions = useMemo(() => {
    const groups: { dateLabel: string; items: TransactionItem[] }[] = [];
    for (const tx of filteredTransactions) {
      const key = tx.dateLabel || "Reciente";
      const existing = groups.find((g) => g.dateLabel === key);
      if (existing) {
        existing.items.push(tx);
      } else {
        groups.push({ dateLabel: key, items: [tx] });
      }
    }
    return groups;
  }, [filteredTransactions]);

  const hasActiveProposalForReview = Boolean(
    state.activeProposal &&
      (state.activeProposal.status === "pendingApproval" ||
        state.activeProposal.status === "awaiting_2fa" ||
        state.activeProposal.status === "blocked")
  );

  const hasPendingAnomaly =
    state.anomaly.resolution === "pending" &&
    state.anomaly.movements.length > 0 &&
    state.anomaly.amountCents > 0;

  const hasResolvedAnomaly =
    state.anomaly.resolution !== "pending" &&
    state.anomaly.movements.length > 0 &&
    state.anomaly.amountCents > 0;

  const hasUpcomingRecurring = Boolean(
    recurringItem && recurringItem.status === "upcoming"
  );
  const hasCancelledRecurring = Boolean(
    recurringItem && recurringItem.status === "cancelled"
  );

  const pendingInboxCount =
    (hasActiveProposalForReview ? 1 : 0) +
    (hasPendingAnomaly ? 1 : 0) +
    (hasUpcomingRecurring ? 1 : 0);

  const resolvedInboxCount =
    (hasResolvedAnomaly ? 1 : 0) + (hasCancelledRecurring ? 1 : 0);

  const openTransactionDetail = (tx: TransactionItem) => {
    const meta = classifyTransactionVisual(tx, state.anomaly.resolution);
    const isProtected = meta.kind === "protected";
    const analyzePrompt = `Analiza este movimiento: «${tx.title}» por ${formatMoney(tx.amountCents)} (${tx.subtitle}, fecha ${tx.dateLabel}, ID ${tx.id}).`;

    const copyTxId = () => {
      if (
        Platform.OS === "web" &&
        typeof navigator !== "undefined" &&
        navigator.clipboard
      ) {
        void navigator.clipboard.writeText(tx.id);
      }
    };

    const baseItem: DetailSheetItem = {
      kicker: `MOVIMIENTO · ${modeTag}`,
      title: tx.title,
      subtitle: `${meta.typeLabel} · ${tx.dateLabel}`,
      amountLabel: meta.isInflow
        ? `+${formatMoney(tx.amountCents)}`
        : formatMoney(tx.amountCents),
      statusLabel:
        tx.stateLabel ?? (tx.status === "pending" ? "En proceso" : "Confirmado"),
      statusTone: isProtected || meta.isInflow ? "positive" : "muted",
      note: isProtected
        ? "Este monto corresponde a tu reserva protegida de emergencias. No se utiliza para metas ni gastos flexibles."
        : tx.receiptNote ??
          "Movimiento conciliado dentro de tu actividad financiera.",
      details: [
        { label: "Tipo", value: meta.typeLabel },
        { label: "Detalle / riel", value: tx.subtitle },
        ...(tx.currency ? [{ label: "Moneda", value: tx.currency }] : []),
        { label: "Fecha", value: tx.dateLabel },
        { label: "Identificador", value: tx.id },
        {
          label: "Fuente",
          value: !isDemo ? "Belo MCP (tiempo real)" : "Escenario Demo",
        },
      ],
      actionLabel: "Analizar con el agente",
      onAction: () =>
        router.push({
          pathname: "/(tabs)/agente",
          params: { prompt: analyzePrompt },
        }),
      secondaryActionLabel:
        Platform.OS === "web" ? "Copiar identificador" : undefined,
      onSecondaryAction: Platform.OS === "web" ? copyTxId : undefined,
    };

    setDetailItem(baseItem);

    if (!isDemo) {
      beloClient
        .getTransactionStatus({
          txId: tx.id,
          reserveCents: state.reserve.amountCents,
          goalCents: state.goal.reservedCents,
        })
        .then((liveVer) => {
          if (liveVer.receipt) {
            setDetailItem({
              ...baseItem,
              note: liveVer.receipt.note || baseItem.note,
              details: [
                ...baseItem.details,
                ...(liveVer.receipt.counterpartyLabel
                  ? [
                      {
                        label: "Contraparte",
                        value: liveVer.receipt.counterpartyLabel,
                      },
                    ]
                  : []),
                ...(liveVer.receipt.txHashOrRef
                  ? [
                      {
                        label: "Comprobante Belo",
                        value: liveVer.receipt.txHashOrRef,
                      },
                    ]
                  : []),
              ],
            });
          }
        })
        .catch(() => {});
    }
  };

  const handleSaveRecord = async () => {
    const cleanTitle = recordTitle.trim();
    const parsedUsd = Number(recordAmountUsd.replace(",", ".").trim());
    if (!cleanTitle || Number.isNaN(parsedUsd) || parsedUsd <= 0) return;
    const amountCents = Math.round(parsedUsd * 100);
    const kindToSave = addRecordKind;

    setRecordTitle("");
    setRecordAmountUsd("");
    setAddRecordKind(null);

    if (kindToSave === "commitment") {
      const id = `com-user-${Date.now()}`;
      const newCom: Commitment = {
        id,
        title: cleanTitle,
        subtitle:
          recordComKind === "essential"
            ? "Registrado por ti · Esencial"
            : "Registrado por ti · Flexible",
        amountCents,
        kind: recordComKind,
        status: "upcoming",
        iconKey: recordComKind === "essential" ? "home" : "repeat",
        renewalLabel: "Próximo vencimiento",
        inferred: false,
      };
      dispatch({
        type: "ADD_USER_COMMITMENT",
        id,
        title: cleanTitle,
        amountCents,
        kind: recordComKind,
      });
      if (!isDemo) {
        try {
          const saved = await beloClient.saveObligation({
            kind: "commitment",
            action: "upsert",
            commitment: newCom,
          });
          dispatch({
            type: "SYNC_SAVED_OBLIGATIONS",
            commitments: saved.commitments,
            incomes: saved.incomes,
          });
        } catch {
          // Local commitment preserved if offline
        }
      }
    } else if (kindToSave === "income") {
      const id = `inc-user-${Date.now()}`;
      dispatch({
        type: "ADD_EXPECTED_INCOME",
        id,
        clientLabel: cleanTitle,
        amountCents,
      });
      if (!isDemo) {
        try {
          const saved = await beloClient.saveObligation({
            kind: "income",
            action: "upsert",
            income: {
              id,
              clientLabel: cleanTitle,
              amountCents,
              status: "expected",
              dueLabel: "Cobro previsto",
              declaredByUser: true,
            },
          });
          dispatch({
            type: "SYNC_SAVED_OBLIGATIONS",
            commitments: saved.commitments,
            incomes: saved.incomes,
          });
        } catch {
          // Local income preserved if offline
        }
      }
    }
  };

  return (
    <Screen
      header={
        <ScreenHeader
          title="Movimientos"
          isDemo={isDemo}
          liveHealth={state.dataHealth}
          onPressDemo={() => setActiveSheet("demoControls")}
          onPressLive={() => {
            void refreshLiveContext();
          }}
          onPressNotifications={() => router.push("/notificaciones")}
          onPressSettings={() => router.push("/preferencias")}
          hasUnreadNotifications={unreadCount > 0}
        />
      }
    >
      <View style={styles.segmentWrap}>
        <SegmentedTabs
          options={[
            { value: "actividad", label: "Actividad" },
            { value: "compromisos", label: "Compromisos" },
            {
              value: "revision",
              label:
                pendingInboxCount > 0
                  ? `Por revisar (${pendingInboxCount})`
                  : "Por revisar",
            },
          ]}
          value={tab}
          onChange={setTab}
          accessibilityLabel="Secciones de Movimientos"
        />
      </View>

      <SwipeTabView
        tabs={["actividad", "compromisos", "revision"]}
        activeTab={tab}
        onChangeTab={setTab}
        disabled={
          activeSheet !== null ||
          contributionOpen ||
          detailItem !== null ||
          addRecordKind !== null
        }
      >
        {tab === "actividad" ? (
          <>
            {state.transactions.length > 0 ? (
              <View style={styles.sectionCompact}>
                <View
                  style={[
                    styles.summaryCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.cardBorder,
                    },
                  ]}
                >
                  <View style={styles.summaryGrid}>
                    <View style={styles.summaryCol}>
                      <AppText role="rowMetadata" tone="muted">
                        Ingresos
                      </AppText>
                      <AppText
                        role="rowAmount"
                        tone={cashFlow.inflowCents > 0 ? "positive" : "default"}
                        numeric
                      >
                        {formatMoney(cashFlow.inflowCents)}
                      </AppText>
                    </View>
                    <View style={styles.summaryCol}>
                      <AppText role="rowMetadata" tone="muted">
                        Egresos
                      </AppText>
                      <AppText role="rowAmount" numeric>
                        {formatMoney(cashFlow.outflowCents)}
                      </AppText>
                    </View>
                    <View style={styles.summaryCol}>
                      <AppText role="rowMetadata" tone="muted">
                        Flujo neto
                      </AppText>
                      <AppText
                        role="rowAmount"
                        tone={cashFlow.netCents > 0 ? "positive" : "default"}
                        numeric
                      >
                        {cashFlow.netCents < 0
                          ? formatMoney(Math.abs(cashFlow.netCents), {
                              signedNegative: true,
                            })
                          : formatMoney(cashFlow.netCents)}
                      </AppText>
                    </View>
                  </View>

                  {cashFlow.internalSwapCount > 0 ? (
                    <AppText role="rowMetadata" tone="muted">
                      {`Excluye ${cashFlow.internalSwapCount} conversión(es) entre tus propias monedas.`}
                    </AppText>
                  ) : null}
                </View>
              </View>
            ) : null}

            {state.transactions.length > 0 ? (
              <View style={styles.filterBlock}>
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Buscar contraparte, moneda o descripción…"
                  placeholderTextColor={colors.meta}
                  accessibilityLabel="Buscar movimientos"
                  style={[
                    styles.searchInput,
                    TYPOGRAPHY.kvLabel,
                    {
                      color: colors.text,
                      backgroundColor: colors.surface,
                      borderColor: colors.cardBorder,
                    },
                  ]}
                />

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterPillsRow}
                >
                  {TX_FILTER_OPTIONS.map((opt) => {
                    const isSelected = txFilter === opt.value;
                    return (
                      <ActionButton
                        key={opt.value}
                        label={opt.label}
                        variant="compact"
                        onPress={() => setTxFilter(opt.value)}
                        style={
                          isSelected
                            ? {
                                borderColor: colors.text,
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {state.transactions.length === 0 ? (
              <View style={styles.lastSection}>
                <ListGroup>
                  <ListRow
                    icon="receipt"
                    iconTone="neutral"
                    title="Tus movimientos aparecerán aquí."
                    subtitle="Tus depósitos, conversiones y envíos sincronizados desde Belo se listarán por fecha."
                    showChevron={false}
                  />
                </ListGroup>
              </View>
            ) : groupedTransactions.length === 0 ? (
              <View style={styles.lastSection}>
                <ListGroup>
                  <ListRow
                    icon="info"
                    iconTone="neutral"
                    title="Sin coincidencias para este filtro"
                    subtitle="Prueba limpiar la búsqueda o cambiar el tipo de operación."
                    rightBottom="Limpiar"
                    rightBottomTone="positive"
                    onPress={() => {
                      setSearchQuery("");
                      setTxFilter("all");
                    }}
                  />
                </ListGroup>
              </View>
            ) : (
              groupedTransactions.map((group, idx) => (
                <View
                  key={group.dateLabel}
                  style={
                    idx === groupedTransactions.length - 1
                      ? styles.lastSection
                      : styles.sectionCompact
                  }
                >
                  <View style={styles.sectionHead}>
                    <AppText role="sectionLabel" tone="sectionCanvas">
                      {group.dateLabel}
                    </AppText>
                  </View>
                  <ListGroup>
                    {group.items.map((tx) => {
                      const meta = classifyTransactionVisual(
                        tx,
                        state.anomaly.resolution
                      );
                      const isDup = meta.kind === "duplicate";
                      const isProtected = meta.kind === "protected";

                      return (
                        <ListRow
                          key={tx.id}
                          icon={meta.icon}
                          merchant={resolveMerchantBrand(tx.title)}
                          iconTone={meta.iconTone}
                          title={tx.title}
                          subtitle={`${meta.typeLabel} · ${tx.subtitle}`}
                          rightTop={
                            meta.isInflow
                              ? `+${formatMoney(tx.amountCents)}`
                              : formatMoney(tx.amountCents)
                          }
                          rightBottom={
                            tx.stateLabel ??
                            (tx.status === "pending"
                              ? "Pendiente"
                              : !isDemo
                                ? "Confirmado"
                                : undefined)
                          }
                          rightBottomTone={
                            isDup
                              ? state.anomaly.resolution === "legitimate"
                                ? "positive"
                                : "risk"
                              : isProtected || meta.isInflow
                                ? "positive"
                                : tx.status === "pending"
                                  ? "warning"
                                  : "muted"
                          }
                          onPress={
                            isDup
                              ? () =>
                                  router.push({
                                    pathname: "/anomalia/[id]",
                                    params: { id: state.anomaly.id },
                                  })
                              : () => openTransactionDetail(tx)
                          }
                        />
                      );
                    })}
                  </ListGroup>
                </View>
              ))
            )}
          </>
        ) : null}

        {tab === "compromisos" ? (
          <>
            <HeroBalance
              label="Comprometido y protegido"
              amountCents={committedCents}
              segments={liquiditySegments}
              contextNote={`De ${formatMoney(state.operatingBalanceCents)} operativos · ${formatMoney(availableCents)} libres`}
            />

            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <AppText role="sectionLabel" tone="sectionCanvas">
                  Próximos compromisos
                </AppText>
                <ActionButton
                  label="Añadir ›"
                  variant="link"
                  onPress={() => setAddRecordKind("commitment")}
                />
              </View>

              {activeCommitments.length > 0 ? (
                <ListGroup>
                  {activeCommitments.map((c) => {
                    const isFlex = c.kind === "flexible";
                    const originTag = c.inferred
                      ? "Detectado por IA"
                      : "Registrado";
                    return (
                      <ListRow
                        key={c.id}
                        icon={c.iconKey}
                        merchant={c.merchant}
                        iconTone="neutral"
                        title={c.title}
                        subtitle={`${c.subtitle} · ${originTag}`}
                        rightTop={
                          isFlex
                            ? formatMoney(c.amountCents, { suffix: "/mes" })
                            : formatMoney(c.amountCents)
                        }
                        rightBottom={isFlex ? "Por renovar" : "Esencial"}
                        rightBottomTone={isFlex ? "warning" : "muted"}
                        onPress={() => {
                          if (isFlex) {
                            router.push({
                              pathname: "/suscripcion/[id]",
                              params: { id: c.id },
                            });
                            return;
                          }
                          setDetailItem({
                            kicker: `COMPROMISO · ${modeTag}`,
                            title: c.title,
                            subtitle: `${c.subtitle} · ${originTag}`,
                            amountLabel: formatMoney(c.amountCents),
                            statusLabel: "Próximo",
                            statusTone: "positive",
                            note: "Obligación descontada automáticamente antes de calcular tu saldo libre para gastar. Si ya la pagaste, márcala como pagada para actualizar tu liquidez y el ritmo de tus metas.",
                            details: [
                              { label: "Categoría", value: c.subtitle },
                              { label: "Origen", value: originTag },
                            ],
                            actionLabel: "Marcar como pagado",
                            onAction: () => {
                              dispatch({
                                type: "UPDATE_COMMITMENT_STATUS",
                                id: c.id,
                                status: "paid",
                              });
                              if (!isDemo) {
                                void beloClient
                                  .saveObligation({
                                    kind: "commitment",
                                    action: "mark_paid",
                                    commitment: c,
                                  })
                                  .catch(() => {});
                              }
                            },
                            secondaryActionLabel: "Eliminar compromiso",
                            onSecondaryAction: () => {
                              dispatch({
                                type: "UPDATE_COMMITMENT_STATUS",
                                id: c.id,
                                status: "deleted",
                              });
                              if (!isDemo) {
                                void beloClient
                                  .saveObligation({
                                    kind: "commitment",
                                    action: "delete",
                                    commitment: c,
                                  })
                                  .catch(() => {});
                              }
                            },
                          });
                        }}
                      />
                    );
                  })}
                </ListGroup>
              ) : (
                <ListGroup>
                  <ListRow
                    icon="clock"
                    iconTone="neutral"
                    title="No tienes compromisos próximos registrados."
                    subtitle="Registra gastos fijos o suscripciones para descontarlos de tu saldo libre."
                    rightBottom="Añadir compromiso"
                    rightBottomTone="positive"
                    onPress={() => setAddRecordKind("commitment")}
                  />
                </ListGroup>
              )}
            </View>

            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <AppText role="sectionLabel" tone="sectionCanvas">
                  Cobros esperados (no incluidos)
                </AppText>
                <ActionButton
                  label="Registrar ›"
                  variant="link"
                  onPress={() => setAddRecordKind("income")}
                />
              </View>

              {state.incomes.filter((inc) => inc.status !== "credited").length > 0 ? (
                <ListGroup>
                  {state.incomes
                    .filter((inc) => inc.status !== "credited")
                    .map((inc) => (
                      <ListRow
                        key={inc.id}
                        icon="dollarSign"
                        iconTone={inc.status === "late" ? "warning" : "neutral"}
                        title={inc.clientLabel}
                        subtitle={`${inc.dueLabel} · No aumenta tu saldo libre hasta acreditarse`}
                        rightTop={formatMoney(inc.amountCents)}
                        rightBottom={
                          inc.status === "late" ? "Retrasado" : "Previsto"
                        }
                        rightBottomTone={
                          inc.status === "late" ? "warning" : "muted"
                        }
                        onPress={() => {
                          if (isDemo) {
                            setActiveSheet("plan");
                            return;
                          }
                          setDetailItem({
                            kicker: `COBRO PREVISTO · ${modeTag}`,
                            title: inc.clientLabel,
                            subtitle: inc.dueLabel,
                            amountLabel: formatMoney(inc.amountCents),
                            statusLabel:
                              inc.status === "late" ? "Retrasado" : "Previsto",
                            statusTone:
                              inc.status === "late" ? "warning" : "muted",
                            note: "Por prudencia financiera, los ingresos esperados no se suman a tu saldo disponible hasta que ingresan efectivamente en Belo.",
                            details: [
                              { label: "Concepto / Cliente", value: inc.clientLabel },
                              { label: "Estado", value: inc.dueLabel },
                            ],
                            actionLabel: "Marcar como acreditado",
                            onAction: () => {
                              dispatch({
                                type: "UPDATE_INCOME_STATUS",
                                id: inc.id,
                                status: "credited",
                              });
                              void beloClient
                                .saveObligation({
                                  kind: "income",
                                  action: "mark_credited",
                                  income: inc,
                                })
                                .catch(() => {});
                            },
                            secondaryActionLabel: "Eliminar registro",
                            onSecondaryAction: () => {
                              dispatch({
                                type: "UPDATE_INCOME_STATUS",
                                id: inc.id,
                                status: "deleted",
                              });
                              void beloClient
                                .saveObligation({
                                  kind: "income",
                                  action: "delete",
                                  income: inc,
                                })
                                .catch(() => {});
                            },
                          });
                        }}
                      />
                    ))}
                </ListGroup>
              ) : (
                <ListGroup>
                  <ListRow
                    icon="dollarSign"
                    iconTone="neutral"
                    title="No tienes cobros esperados registrados."
                    subtitle="Los ingresos pendientes se siguen por separado sin inflar tu liquidez real."
                    rightBottom="Registrar ingreso"
                    rightBottomTone="muted"
                    onPress={() => setAddRecordKind("income")}
                  />
                </ListGroup>
              )}

              {isDemo && state.scenario === "A" ? (
                <View style={styles.sectionTopGap}>
                  <ListGroup>
                    <ListRow
                      icon="dollarSign"
                      iconTone="warning"
                      title="Simular retraso de Cliente A"
                      subtitle="Escenario demo A → B"
                      rightBottom="Ejecutar"
                      rightBottomTone="warning"
                      onPress={() => dispatch({ type: "REGISTER_INCOME_DELAY" })}
                    />
                  </ListGroup>
                </View>
              ) : null}
            </View>

            <View style={styles.lastSection}>
              <View style={styles.sectionHead}>
                <AppText role="sectionLabel" tone="sectionCanvas">
                  Reserva y protección
                </AppText>
              </View>
              <ListGroup>
                {state.reserve.amountCents > 0 ? (
                  <ListRow
                    icon="lock"
                    iconTone="positive"
                    title={state.reserve.title}
                    subtitle="Piso intocable · No es un gasto pendiente"
                    rightTop={formatMoney(state.reserve.amountCents)}
                    rightBottom="Protegida"
                    rightBottomTone="positive"
                    onPress={() =>
                      setDetailItem({
                        kicker: `RESERVA MÍNIMA · ${modeTag}`,
                        title: state.reserve.title,
                        subtitle: state.reserve.subtitle,
                        amountLabel: formatMoney(state.reserve.amountCents),
                        statusLabel: "Protegida",
                        statusTone: "positive",
                        note: "Fondo reservado para imprevistos. El agente nunca lo compromete en transferencias ni conversiones.",
                        details: [
                          { label: "Uso permitido", value: "Solo emergencias" },
                          { label: "Regla", value: "Bloqueo duro activo" },
                        ],
                        actionLabel: "Ajustar en Preferencias",
                        onAction: () => router.push("/preferencias"),
                      })
                    }
                  />
                ) : (
                  <ListRow
                    icon="lock"
                    iconTone="neutral"
                    title="Aún no tienes una reserva mínima."
                    subtitle="Define un colchón intocable para que ninguna operación comprometa tu liquidez base."
                    rightBottom="Configurar reserva"
                    rightBottomTone="positive"
                    onPress={() => router.push("/preferencias")}
                  />
                )}
              </ListGroup>
            </View>
          </>
        ) : null}

        {tab === "revision" ? (
          <>
            {hasActiveProposalForReview && state.activeProposal ? (
              <View style={styles.section}>
                <View style={styles.sectionHead}>
                  <AppText role="sectionLabel" tone="sectionCanvas">
                    Pendiente de autorización
                  </AppText>
                </View>
                <ListGroup>
                  <ListRow
                    icon={
                      state.activeProposal.kind === "swap"
                        ? "arrowLeftRight"
                        : state.activeProposal.kind === "pix_payout"
                          ? "zap"
                          : "send"
                    }
                    iconTone={
                      state.activeProposal.status === "blocked"
                        ? "risk"
                        : state.activeProposal.status === "awaiting_2fa"
                          ? "warning"
                          : "positive"
                    }
                    title={
                      state.activeProposal.kind === "swap"
                        ? "Conversión preparada"
                        : state.activeProposal.kind === "pix_payout"
                          ? "Pago Pix preparado"
                          : state.activeProposal.kind === "transfer"
                            ? "Transferencia Belo preparada"
                            : "Aporte a tu meta"
                    }
                    subtitle={
                      state.activeProposal.status === "blocked"
                        ? state.activeProposal.blockReason ?? "Frenada por tus reglas"
                        : state.activeProposal.status === "awaiting_2fa"
                          ? "Esperando aprobación 2FA en Belo"
                          : `${formatMoney(state.activeProposal.amountCents)} · Pendiente de autorización`
                    }
                    rightBottom={
                      state.activeProposal.status === "awaiting_2fa"
                        ? "Confirmar 2FA"
                        : "Pendiente de autorización"
                    }
                    rightBottomTone={
                      state.activeProposal.status === "blocked"
                        ? "risk"
                        : state.activeProposal.status === "awaiting_2fa"
                          ? "warning"
                          : "positive"
                    }
                    onPress={() => setContributionOpen(true)}
                  />
                </ListGroup>
              </View>
            ) : null}

            {hasPendingAnomaly || hasUpcomingRecurring ? (
              <View style={styles.section}>
                <View style={styles.sectionHead}>
                  <AppText role="sectionLabel" tone="sectionCanvas">
                    Asuntos por revisar
                  </AppText>
                </View>
                <ListGroup>
                  {hasPendingAnomaly ? (
                    <ListRow
                      icon="shieldAlert"
                      iconTone="risk"
                      title="Posible movimiento duplicado"
                      subtitle={`${state.anomaly.merchant} · Coincidencia heurística por verificar`}
                      rightTop={formatMoney(state.anomaly.amountCents)}
                      rightBottom="Pendiente"
                      rightBottomTone="risk"
                      onPress={() =>
                        router.push({
                          pathname: "/anomalia/[id]",
                          params: { id: state.anomaly.id },
                        })
                      }
                    />
                  ) : null}

                  {hasUpcomingRecurring && recurringItem ? (
                    <ListRow
                      icon="repeat"
                      merchant={recurringItem.merchant}
                      title={recurringItem.title}
                      subtitle="Suscripción flexible próxima a renovar"
                      rightTop={formatMoney(recurringItem.amountCents, {
                        suffix: "/mes",
                      })}
                      rightBottom="Por revisar"
                      rightBottomTone="warning"
                      onPress={() =>
                        router.push({
                          pathname: "/suscripcion/[id]",
                          params: { id: recurringItem.id },
                        })
                      }
                    />
                  ) : null}
                </ListGroup>
              </View>
            ) : !hasActiveProposalForReview ? (
              <View style={styles.section}>
                <ListGroup>
                  <ListRow
                    icon="check"
                    iconTone="positive"
                    title="No tienes movimientos pendientes de revisión."
                    subtitle="Las anomalías detectadas o autorizaciones pendientes aparecerán aquí."
                    showChevron={false}
                  />
                </ListGroup>
              </View>
            ) : null}

            {resolvedInboxCount > 0 ? (
              <View style={styles.lastSection}>
                <ActionButton
                  label={
                    showResolvedInbox
                      ? "Ocultar historial resuelto"
                      : `Ver asuntos resueltos (${resolvedInboxCount})`
                  }
                  variant="link"
                  onPress={() => setShowResolvedInbox((prev) => !prev)}
                />

                {showResolvedInbox ? (
                  <View style={styles.sectionTopGap}>
                    <ListGroup>
                      {hasResolvedAnomaly ? (
                        <ListRow
                          icon="shieldCheck"
                          iconTone={
                            state.anomaly.resolution === "legitimate"
                              ? "positive"
                              : "warning"
                          }
                          title={state.anomaly.title}
                          subtitle={state.anomaly.merchant}
                          rightTop={formatMoney(state.anomaly.amountCents)}
                          rightBottom={
                            state.anomaly.resolution === "legitimate"
                              ? "Resuelto · Legítimo"
                              : "En análisis"
                          }
                          rightBottomTone={
                            state.anomaly.resolution === "legitimate"
                              ? "positive"
                              : "warning"
                          }
                          onPress={() =>
                            router.push({
                              pathname: "/anomalia/[id]",
                              params: { id: state.anomaly.id },
                            })
                          }
                        />
                      ) : null}

                      {hasCancelledRecurring && recurringItem ? (
                        <ListRow
                          icon="repeat"
                          merchant={recurringItem.merchant}
                          title={recurringItem.title}
                          subtitle="Suscripción cancelada"
                          rightTop={formatMoney(0)}
                          rightBottom="Resuelto"
                          rightBottomTone="positive"
                          onPress={() =>
                            router.push({
                              pathname: "/suscripcion/[id]",
                              params: { id: recurringItem.id },
                            })
                          }
                        />
                      ) : null}
                    </ListGroup>
                  </View>
                ) : null}
              </View>
            ) : null}
          </>
        ) : null}
      </SwipeTabView>

      <DecisionSheet
        visible={addRecordKind !== null}
        onClose={() => setAddRecordKind(null)}
        kicker={`REGISTRO LOCAL · ${modeTag}`}
        title={
          addRecordKind === "commitment"
            ? "Añadir compromiso próximo"
            : "Registrar ingreso esperado"
        }
        subtitle={
          addRecordKind === "commitment"
            ? "Se descontará al calcular tu saldo libre para gastar."
            : "Se seguirá por separado sin sumarse al saldo libre hasta que ingrese."
        }
        footer={
          <View style={styles.sheetFooterStack}>
            <ActionButton
              label="Guardar registro"
              variant="confirm"
              onPress={handleSaveRecord}
            />
            <ActionButton
              label="Cancelar"
              variant="ghost"
              onPress={() => setAddRecordKind(null)}
            />
          </View>
        }
      >
        <View style={styles.formStack}>
          <View style={styles.field}>
            <AppText role="rowMetadata" tone="muted">
              {addRecordKind === "commitment" ? "Concepto" : "Origen o cliente"}
            </AppText>
            <TextInput
              value={recordTitle}
              onChangeText={setRecordTitle}
              placeholder={
                addRecordKind === "commitment"
                  ? "Ej: Alquiler, Internet, Luz"
                  : "Ej: Honorarios Cliente B"
              }
              placeholderTextColor={colors.meta}
              style={[
                styles.searchInput,
                TYPOGRAPHY.kvLabel,
                {
                  color: colors.text,
                  backgroundColor: colors.surface,
                  borderColor: colors.cardBorder,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <AppText role="rowMetadata" tone="muted">
              Importe estimado (US$)
            </AppText>
            <TextInput
              value={recordAmountUsd}
              onChangeText={setRecordAmountUsd}
              keyboardType="decimal-pad"
              placeholder="50"
              placeholderTextColor={colors.meta}
              style={[
                styles.searchInput,
                TYPOGRAPHY.kvLabel,
                {
                  color: colors.text,
                  backgroundColor: colors.surface,
                  borderColor: colors.cardBorder,
                },
              ]}
            />
          </View>

          {addRecordKind === "commitment" ? (
            <View style={styles.field}>
              <AppText role="rowMetadata" tone="muted">
                Prioridad
              </AppText>
              <SegmentedTabs
                options={[
                  { value: "essential", label: "Esencial fijo" },
                  { value: "flexible", label: "Suscripción flexible" },
                ]}
                value={recordComKind}
                onChange={setRecordComKind}
              />
            </View>
          ) : null}
        </View>
      </DecisionSheet>

      <HomeSheets
        activeSheet={activeSheet}
        onClose={() => setActiveSheet(null)}
        state={state}
        dispatch={dispatch}
      />

      <ContributionSheet
        visible={contributionOpen}
        onClose={() => setContributionOpen(false)}
        state={state}
        dispatch={dispatch}
        onOpenGoal={() => router.push("/(tabs)/metas")}
        onOpenHistory={() => router.push("/historial")}
      />

      <ItemDetailSheet
        item={detailItem}
        onClose={() => setDetailItem(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  segmentWrap: {
    marginBottom: spacing.s6,
  },
  section: {
    marginBottom: spacing.s8,
  },
  sectionCompact: {
    marginBottom: spacing.s5,
  },
  lastSection: {
    marginBottom: 0,
  },
  sectionTopGap: {
    marginTop: spacing.s3,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 28,
    marginBottom: spacing.s3,
  },
  summaryCard: {
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.s4,
    gap: spacing.s2,
  },
  summaryGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.s3,
  },
  summaryCol: {
    flex: 1,
    gap: 2,
  },
  filterBlock: {
    gap: spacing.s3,
    marginBottom: spacing.s5,
  },
  searchInput: {
    minHeight: metrics.minTouchTarget,
    borderRadius: radii.cta,
    borderWidth: 1,
    paddingHorizontal: spacing.s3,
    paddingVertical: 8,
  },
  filterPillsRow: {
    gap: spacing.s2,
  },
  formStack: {
    gap: spacing.s4,
    marginTop: spacing.s1,
  },
  field: {
    gap: spacing.s1,
  },
  sheetFooterStack: {
    gap: spacing.s1,
  },
});
