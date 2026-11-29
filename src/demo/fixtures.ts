import {
  AgentMessage,
  DemoState,
  NotificationItem,
  Offer,
  PlanComparison,
  PlanComparisonVariant,
  ScenarioId,
} from "./types";

export const GOAL_HUNTER_CATALOG: Offer[] = [
  {
    id: "O-02",
    title: "Laptop Lenovo",
    specsLabel: "16 GB · SSD 512 GB",
    merchantLabel: "Comercio demo B",
    totalCents: 79900,
    validity: "compatible",
    conditionNote:
      "Equipo nuevo con garantía local en Argentina y stock verificado en catálogo demo. Costo total incluye impuestos y envío simulados.",
    inStock: true,
    foundAtLabel: "Hoy · Catálogo demo",
  },
  {
    id: "O-01",
    title: "Laptop Lenovo IdeaPad",
    specsLabel: "8 GB · SSD 512 GB",
    merchantLabel: "Comercio demo A",
    totalCents: 73000,
    validity: "incompatible",
    discardReason: "No cumple el requisito mínimo de 16 GB de RAM.",
    conditionNote: "Descartada automáticamente por incumplir requisito estricto.",
    inStock: true,
    foundAtLabel: "Hoy · Catálogo demo",
  },
  {
    id: "O-03",
    title: "Laptop Lenovo ThinkPad",
    specsLabel: "16 GB · SSD 512 GB",
    merchantLabel: "Comercio demo C",
    totalCents: 105000,
    validity: "over_ceiling",
    discardReason: "Supera tu presupuesto máximo confirmado de US$\u00A01.000.",
    conditionNote: "Informativa fuera de techo presupuestario.",
    inStock: true,
    foundAtLabel: "Hoy · Catálogo demo",
  },
  {
    id: "O-04",
    title: "Notebook Alternativa",
    specsLabel: "16 GB · SSD 512 GB",
    merchantLabel: "Comercio demo D",
    totalCents: 76000,
    validity: "incompatible",
    discardReason: "Otra marca; tu preferencia de marca Lenovo es estricta.",
    conditionNote: "Disponible solo si flexibilizas marca en criterios.",
    inStock: true,
    foundAtLabel: "Hoy · Catálogo demo",
  },
  {
    id: "O-05",
    title: "Laptop Lenovo Oferta Base",
    specsLabel: "16 GB · SSD 512 GB",
    merchantLabel: "Comercio demo E",
    totalCents: null,
    validity: "incomplete_cost",
    discardReason: "Precio anunciado US$\u00A0790 sin envío ni impuestos finales.",
    conditionNote: "Costo por verificar; no declarable como financiable.",
    inStock: true,
    foundAtLabel: "Hoy · Catálogo demo",
  },
  {
    id: "O-06",
    title: "Laptop Lenovo Flash",
    specsLabel: "16 GB · SSD 512 GB",
    merchantLabel: "Comercio demo F",
    totalCents: 78000,
    validity: "expired",
    discardReason: "Promoción vencida en el catálogo demo.",
    conditionNote: "Oferta expirada; no accionable.",
    inStock: false,
    foundAtLabel: "Ayer · Catálogo demo",
  },
];

export const PLAN_COMPARISONS: Record<PlanComparisonVariant, PlanComparison> = {
  "H-03": {
    id: "H-03",
    title: "Plan escalonado · Servicio independiente",
    currentMonthlyCents: 2000,
    currentAnnualCents: 24000,
    alternativeSummary: "US$\u00A010/mes × 3 meses, luego US$\u00A018/mes × 9 meses",
    immediateOutlayCents: 1000,
    alternativeAnnualCents: 19200,
    potentialAnnualSavingsCents: 4800,
    eligibleAndLiquid: true,
    liquidityNote: "Desembolso inmediato US$\u00A010 viable con liquidez actual.",
    conditionsNote:
      "Promoción demo sujeta a elegibilidad del comercio y verificación de prestaciones equivalentes.",
  },
  "H-04": {
    id: "H-04",
    title: "Pago anual anticipado · Servicio independiente",
    currentMonthlyCents: 2000,
    currentAnnualCents: 24000,
    alternativeSummary: "US$\u00A0180 en un solo pago anual hoy",
    immediateOutlayCents: 18000,
    alternativeAnnualCents: 18000,
    potentialAnnualSavingsCents: 6000,
    eligibleAndLiquid: false,
    liquidityNote:
      "Con saldo libre de ejemplo US$\u00A0100 faltan US$\u00A080 hoy: no viable sin afectar reservas.",
    conditionsNote:
      "Ahorro potencial anual US$\u00A060, pero no se recomienda como pago ejecutable por liquidez inmediata.",
  },
};

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "notif-delay",
    title: "Atención: cobro retrasado",
    subtitle: "Cliente A · US$\u00A0600 pendientes · revisar plan",
    category: "priority",
    dateLabel: "Hoy · 09:15",
    read: false,
    targetPath: "/plan",
  },
  {
    id: "notif-offer",
    title: "Nueva oportunidad · Lenovo US$\u00A0799",
    subtitle: "Compatible con tus requisitos · revisar financiación",
    category: "offer",
    dateLabel: "Hoy · 03:10",
    read: false,
    targetPath: "/oferta/O-02",
  },
  {
    id: "notif-dup",
    title: "Posible duplicado · Comercio demo",
    subtitle: "Dos cargos de US$\u00A030 · verificar movimientos",
    category: "anomaly",
    dateLabel: "Ayer · 19:40",
    read: false,
    targetPath: "/anomalia/anom-dup-30",
  },
  {
    id: "notif-rec",
    title: "Renovación próxima · Entretenimiento",
    subtitle: "Estimada en US$\u00A015/mes · suscripción flexible",
    category: "recurring",
    dateLabel: "Ayer · 11:00",
    read: true,
    targetPath: "/suscripcion/com-entertainment",
  },
];

export const INITIAL_AGENT_MESSAGES: AgentMessage[] = [
  {
    id: "msg-1",
    sender: "user",
    text: "Quiero juntar para una laptop Lenovo sin quedarme corto con mis gastos fijos.",
    timestampLabel: "Hoy · 09:00",
  },
  {
    id: "msg-2",
    sender: "agent",
    text: "Listo. Ya vinculé tu meta (objetivo US$\u00A0850, tope US$\u00A01.000) con tu alcancía de solo lectura en Belo (US$\u00A0720). Además tus USDT están rindiendo 5,4% anual.",
    timestampLabel: "Hoy · 09:01",
    embeddedObject: { kind: "intent_summary" },
  },
  {
    id: "msg-3",
    sender: "agent",
    text: "Ojo: el cobro de Cliente A (US$\u00A0600) sigue pendiente y hay una Lenovo compatible en US$\u00A0799. Podemos revisar tus saldos libres o preparar un swap de ARGt a USDT con 2FA cuando tú digas.",
    timestampLabel: "Hoy · 09:02",
    embeddedObject: { kind: "offer_preview", offerId: "O-02" },
  },
];

export function createH01Fixture(scenario: ScenarioId = "B"): DemoState {
  const isADelayed = scenario !== "A";
  const isRecurringCancelled =
    scenario === "C" || scenario === "D" || scenario === "E";
  const isContributionConfirmed = scenario === "D";
  const hasExtraEssential40 = scenario === "E";

  const operatingBalanceCents = isContributionConfirmed ? 48500 : 50000;
  const reservedCents = isContributionConfirmed ? 73500 : 72000;

  const commitments: DemoState["commitments"] = [
    {
      id: "com-software",
      title: "Figma",
      subtitle: "Software profesional · Esencial",
      amountCents: 6000,
      kind: "essential",
      status: "upcoming",
      iconKey: "laptop",
      merchant: "figma",
      inferred: false,
    },
    {
      id: "com-internet",
      title: "Internet",
      subtitle: "Esencial",
      amountCents: 4000,
      kind: "essential",
      status: "upcoming",
      iconKey: "wifi",
      inferred: false,
    },
    {
      id: "com-rent",
      title: "Alquiler",
      subtitle: "Esencial",
      amountCents: 25000,
      kind: "essential",
      status: "upcoming",
      iconKey: "home",
      inferred: false,
    },
    {
      id: "com-entertainment",
      title: "Netflix",
      subtitle: "Entretenimiento",
      amountCents: 1500,
      kind: "flexible",
      status: isRecurringCancelled ? "cancelled" : "upcoming",
      iconKey: "repeat",
      merchant: "netflix",
      renewalLabel: isRecurringCancelled
        ? "Cancelación confirmada"
        : "Por renovar",
      inferred: true,
    },
  ];

  if (hasExtraEssential40) {
    commitments.push({
      id: "com-extra-essential",
      title: "Nuevo gasto esencial",
      subtitle: "Esencial",
      amountCents: 4000,
      kind: "essential",
      status: "upcoming",
      iconKey: "laptop",
      inferred: false,
    });
  }

  const activeProposal =
    scenario === "C"
      ? {
          id: "prop-contrib-15",
          snapshotVersion: 1,
          goalId: "goal-laptop",
          amountCents: 1500,
          status: "pendingApproval" as const,
          kind: "swap" as const,
          reason:
            "Compromiso de entretenimiento liberado. Protege US$\u00A015 pasando ARGt libres a USDT con rendimiento.",
          preview: {
            sourceCurrency: "ARGt" as const,
            sourceAmountLabel: "18.000 ARGt",
            targetCurrency: "USDT" as const,
            targetAmountLabel: "15 USDT",
            rateLabel: "1 USDT = 1.200 ARGt",
            feeLabel: "Sin comisión de red",
            yieldBenefitLabel: "Pasa a rendir 5,4% anual en Belo",
          },
        }
      : scenario === "E"
        ? {
            id: "prop-contrib-15",
            snapshotVersion: 2,
            goalId: "goal-laptop",
            amountCents: 1500,
            status: "blocked" as const,
            kind: "swap" as const,
            reason: "Swap ARGt → USDT para proteger ahorro de meta.",
            blockReason: "Faltan US$\u00A05 de saldo libre.",
            preview: {
              sourceCurrency: "ARGt" as const,
              sourceAmountLabel: "18.000 ARGt",
              targetCurrency: "USDT" as const,
              targetAmountLabel: "15 USDT",
              rateLabel: "1 USDT = 1.200 ARGt",
              feeLabel: "Sin comisión de red",
            },
          }
        : scenario === "D"
          ? {
              id: "prop-contrib-15",
              snapshotVersion: 1,
              goalId: "goal-laptop",
              amountCents: 1500,
              status: "confirmed" as const,
              kind: "swap" as const,
              reason: "Swap ARGt → USDT confirmado y asignado a tu meta.",
              referenceId: "DEMO-H01-0015",
              preview: {
                sourceCurrency: "ARGt" as const,
                sourceAmountLabel: "18.000 ARGt",
                targetCurrency: "USDT" as const,
                targetAmountLabel: "15 USDT",
                rateLabel: "1 USDT = 1.200 ARGt",
                feeLabel: "Sin comisión de red",
                yieldBenefitLabel: "Rindiendo 5,4% anual en Belo",
              },
            }
          : null;

  const lastReceipt =
    scenario === "D"
      ? {
          proposalId: "prop-contrib-15",
          referenceId: "DEMO-H01-0015",
          status: "confirmed" as const,
          amountCents: 1500,
          timestampLabel: "Hoy · Swap confirmado",
          beforeOperatingCents: 50000,
          afterOperatingCents: 48500,
          beforeGoalCents: 72000,
          afterGoalCents: 73500,
          reserveCents: 10000,
          operationKind: "swap" as const,
          txHashOrRef: "BELO-SWAP-DEMO-0015",
          note: "Conversión ARGt → USDT verificada en demo. Reserva protegida intacta.",
        }
      : null;

  return {
    scenario,
    hasCompletedOnboarding: true,
    userName: "Martín",
    operatingBalanceCents,
    incomes: [
      {
        id: "inc-client-a",
        clientLabel: "Cliente A",
        amountCents: 60000,
        status: isADelayed ? "late" : "expected",
        dueLabel: isADelayed ? "Cobro retrasado" : "Cobro previsto",
        declaredByUser: true,
      },
    ],
    commitments,
    recurringClassification: "flexible",
    recurringExternalConfirmed: isRecurringCancelled,
    reserve: {
      id: "res-emergency",
      title: "Reserva protegida",
      subtitle: "Emergencias",
      amountCents: 10000,
      protected: true,
    },
    goal: {
      id: "goal-laptop",
      title: "Nueva laptop",
      category: "purchase",
      reservedCents,
      targetCents: 85000,
      ceilingCents: 100000,
      deadlineMonths: 3,
      searchState: "active",
      specsSummary: "16 GB RAM · SSD 512 GB · nueva · garantía local",
      brand: "Lenovo",
      brandStrict: true,
      condition: "Nueva",
      market: "Argentina",
      warranty: "Garantía local",
      useCase: "Programación",
      cadenceLabel: "Cada noche (23:00 ART · demo)",
      lastSearchLabel: "Última revisión: hoy 03:00 (demo)",
      nextSearchLabel: "Próxima búsqueda: esta noche",
    },
    goals: [
      {
        id: "goal-laptop",
        title: "Nueva laptop",
        category: "purchase",
        reservedCents,
        targetCents: 85000,
        ceilingCents: 100000,
        deadlineMonths: 3,
        searchState: "active",
        specsSummary: "16 GB RAM · SSD 512 GB · nueva · garantía local",
        brand: "Lenovo",
        brandStrict: true,
        condition: "Nueva",
        market: "Argentina",
        warranty: "Garantía local",
        useCase: "Programación",
        cadenceLabel: "Cada noche (23:00 ART · demo)",
        lastSearchLabel: "Última revisión: hoy 03:00 (demo)",
        nextSearchLabel: "Próxima búsqueda: esta noche",
      },
    ],
    offers: GOAL_HUNTER_CATALOG,
    searchStatus: "found",
    transactions: [
      {
        id: "tx-software",
        title: "Figma",
        subtitle: "Esencial · Tarjeta •4821",
        amountCents: 6000,
        dateLabel: "18 nov",
        cardLast4: "4821",
        status: "posted",
        alreadyAccountedInBalance: true,
      },
      {
        id: "tx-rent",
        title: "Alquiler",
        subtitle: "Esencial · Transferencia",
        amountCents: 25000,
        dateLabel: "15 nov",
        cardLast4: "4821",
        status: "posted",
        alreadyAccountedInBalance: true,
      },
      {
        id: "tx-dup-30",
        title: "Cargo duplicado",
        subtitle: "Mismo comercio · Tarjeta •4821",
        amountCents: 3000,
        dateLabel: "14 nov",
        cardLast4: "4821",
        status: "reviewed",
        flag: "possible_duplicate",
        stateLabel: "Verificar",
        alreadyAccountedInBalance: true,
      },
      {
        id: "tx-reserve",
        title: "Reserva protegida",
        subtitle: "Emergencias",
        amountCents: 10000,
        dateLabel: "10 nov",
        cardLast4: "4821",
        status: "posted",
        stateLabel: "Protegida",
        alreadyAccountedInBalance: true,
      },
    ],
    anomaly: {
      id: "anom-dup-30",
      title: "Posible cargo duplicado",
      merchant: "Comercio demo",
      amountCents: 3000,
      reason: "Mismo comercio e importe en un intervalo de 4 minutos.",
      resolution: "pending",
      movements: [
        {
          id: "mov-a",
          label: "Comercio demo · Tarjeta •4821",
          dateLabel: "14 nov · 18:40",
          status: "posted",
        },
        {
          id: "mov-b",
          label: "Comercio demo · Tarjeta •4821",
          dateLabel: "14 nov · 18:44",
          status: "posted",
        },
      ],
    },
    activeProposal,
    lastReceipt,
    notifications: INITIAL_NOTIFICATIONS,
    planComparisonVariant: "H-03",
    agentMessages: INITIAL_AGENT_MESSAGES,
    goalThreads: {},
    preferences: {
      followUpPaused: false,
      weeklyScoutEnabled: true,
      notifyRenewals: true,
      reserveProtectedLocked: true,
    },
    auditLog: [
      {
        id: `evt-init-${scenario}`,
        scenario,
        timestampLabel: "Demo · Snapshot inicial",
        kind: "scenario_loaded",
        summary: `Escenario ${scenario} cargado con datos sintéticos.`,
      },
    ],
    dataHealth: "ready",
    lastUpdatedLabel: "Hoy · Datos demo sincronizados",
    dataSourceMode: "demo",
    currencyBalances: [
      {
        currency: "ARGt",
        displayAmountLabel: isContributionConfirmed
          ? "246.000 ARGt"
          : "264.000 ARGt",
        usdEquivalentCents: isContributionConfirmed ? 20500 : 22000,
        yieldRatePercent: 0,
        yieldTodayCents: 0,
        yieldMonthCents: 0,
        yieldTotalCents: 0,
      },
      {
        currency: "USDT",
        displayAmountLabel: isContributionConfirmed
          ? "295 USDT"
          : "280 USDT",
        usdEquivalentCents: isContributionConfirmed ? 29500 : 28000,
        yieldRatePercent: 5.4,
        yieldTodayCents: 4,
        yieldMonthCents: 125,
        yieldTotalCents: 1480,
      },
    ],
    vaults: [
      {
        id: "vault-laptop",
        name: "Alcancía Laptop",
        currency: "USDT",
        balanceCents: 72000,
        targetCents: 85000,
        yieldRatePercent: 5.4,
        readOnly: true,
      },
    ],
    guardrails: {
      maxPerOperationCents: 5000,
      minProtectedReserveCents: 10000,
      protectedCurrencies: ["USDT", "USDC"],
      blockWhenIncomeLate: true,
      allowedRails: ["BELOTAG", "CVU_ARS", "PIX", "CRYPTO"],
    },
  };
}
