import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { TransactionItem } from "../../src/demo/types";
import type {
  ClientFinancialSnapshot,
  FinancialCashflowItem,
} from "../../src/domain/contracts";
import {
  assessGoalFeasibility,
  computeSavingsCapacity,
  detectCompetingGoalsConflict,
  evaluateFinancialContextGate,
  forecastCashFlow,
} from "../../src/domain/financialPlanningEngine";
import type { FinancialPlanningInput } from "../../src/domain/financialPlanningEngine";
import type { AgentInferenceProvider } from "../src/ai/provider";
import {
  CARDOPS_SEMANTIC_TOOLS,
  CardOpsChatOrchestrator,
  filterSemanticToolsForIntents,
  normalizeGoalDraftHallucination,
  normalizeRecommendation,
} from "../src/agent/chatOrchestrator";
import {
  classifyFinancialTurnIntent,
  isGatedFinancialIntent,
} from "../src/agent/intentRouter";
import type { IBeloMcpPort } from "../src/belo/mcpAdapter";
import { CardOpsFinancialService } from "../src/operations/engine";
import { computeTransactionAnalytics } from "../src/operations/transactionIntelligence";
import { AccountRepository, ISqlExecutor } from "../src/storage/repository";

function createSqliteTestRepo(): AccountRepository {
  const db = new DatabaseSync(":memory:");
  const executor: ISqlExecutor = {
    exec<T = Record<string, unknown>>(query: string, ...bindings: unknown[]) {
      const trimmed = query.trim();
      if (/^CREATE\s+TABLE/i.test(trimmed)) {
        db.exec(trimmed);
        return { toArray: () => [] as T[] };
      }
      const stmt = db.prepare(trimmed);
      if (/^SELECT/i.test(trimmed)) {
        const rows = stmt.all(...(bindings as Array<string | number | null>));
        return { toArray: () => rows as T[] };
      }
      stmt.run(...(bindings as Array<string | number | null>));
      return { toArray: () => [] as T[] };
    },
  };
  const repo = new AccountRepository(executor);
  repo.initSchema();
  return repo;
}

function cashflowItem(
  overrides: Partial<FinancialCashflowItem> & {
    itemType: FinancialCashflowItem["itemType"];
    label: string;
    amountUsdCents: number;
  }
): FinancialCashflowItem {
  const now = Date.now();
  return {
    itemId: `fci-${Math.random().toString(36).slice(2, 10)}`,
    accountId: "belo-primary",
    amountDecimal: String(overrides.amountUsdCents / 100),
    currency: "USD",
    rangeMinUsdCents: null,
    rangeMaxUsdCents: null,
    cadence: "monthly",
    nextDateIso: null,
    remainingInstallments: null,
    isExternalToBelo: false,
    status: "active",
    source: "user_declared",
    confirmationStatus: "confirmed",
    uncertaintyLevel: "low",
    updatedAtIso: new Date(now).toISOString(),
    validUntilIso: new Date(now + 90 * 86_400_000).toISOString(),
    ...overrides,
  };
}

function basePlanningInput(
  overrides: Partial<FinancialPlanningInput> = {}
): FinancialPlanningInput {
  return {
    nowMs: Date.now(),
    operatingBalanceCents: 200_000,
    reserveCents: 10_000,
    spendableNowCents: 150_000,
    upcomingCommitmentsCents: 25_000,
    profile: null,
    cashflowItems: [],
    txAnalytics: null,
    goals: [
      {
        id: "goal-laptop",
        title: "Laptop",
        reservedCents: 0,
        targetCents: 80_000,
        ceilingCents: 90_000,
        deadlineMonths: 4,
        searchState: "active",
      },
    ],
    ...overrides,
  };
}

function tx(overrides: Partial<TransactionItem> & { id: string }): TransactionItem {
  return {
    title: "Movimiento",
    subtitle: "",
    amountCents: 0,
    dateLabel: "1 nov",
    cardLast4: "BELO",
    status: "posted",
    alreadyAccountedInBalance: true,
    currency: "USDT",
    direction: "outflow",
    createdAtIso: new Date().toISOString(),
    ...overrides,
  };
}

function isoMonthsAgo(nowMs: number, months: number): string {
  const d = new Date(nowMs);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString();
}

function createBaseClientState(): ClientFinancialSnapshot {
  return {
    commitments: [
      {
        id: "com-rent",
        title: "Alquiler",
        subtitle: "Esencial",
        amountCents: 25_000,
        kind: "essential",
        status: "upcoming",
        iconKey: "home",
        inferred: false,
      },
    ],
    incomes: [],
    guardrails: {
      maxPerOperationCents: 5000,
      minProtectedReserveCents: 10_000,
      protectedCurrencies: ["USDT", "USDC"],
      blockWhenIncomeLate: true,
      allowedRails: ["BELOTAG", "CVU_ARS", "PIX", "CRYPTO"],
    },
    goal: {
      id: "goal-laptop",
      title: "Nueva laptop",
      reservedCents: 72_000,
      targetCents: 85_000,
      ceilingCents: 100_000,
      deadlineMonths: 3,
      searchState: "active",
      specsSummary: "16 GB",
      brand: "Lenovo",
      brandStrict: true,
      condition: "Nueva",
      market: "Argentina",
      warranty: "Local",
      useCase: "Dev",
      cadenceLabel: "Diaria",
      lastSearchLabel: "Hoy",
      nextSearchLabel: "Mañana",
    },
    reserveCents: 10_000,
  };
}

function createMinimalBeloPort(): IBeloMcpPort {
  return {
    discoverTools: async () => [],
    getBalances: async () => [
      {
        currency: "USDT",
        available: "200.00",
        yield: null,
        earned: { today: "0", month: "0", total: "0" },
      },
    ],
    getDepositAddresses: async () => [],
    listTransactions: async () => [],
    getTransaction: async (id) => ({
      id,
      type: "swap",
      status: "success",
      currency: "USDT",
      amount: "0",
    }),
    listContacts: async () => [],
    getContact: async () => ({}),
    listVaults: async () => [],
    getVault: async () => ({}),
    getTransferNetworks: async () => [],
    findPixRecipient: async () => ({ name: undefined, raw: {} }),
    getPixPayoutPrice: async () => ({ price: undefined, raw: {} }),
    previewSwap: async (p) => ({
      id: "x",
      pairCode: p.pairCode,
      price: "1",
      fromAmount: "1",
      toAmount: "1",
      fee: null,
      expiresAt: new Date().toISOString(),
    }),
    previewTransfer: async (p) => ({
      id: "x",
      amount: p.quoteAmount,
      currency: p.currency,
      fee: null,
      expiresAt: new Date().toISOString(),
      debits: [{ currency: p.currency, amount: p.quoteAmount }],
    }),
    previewPixPayout: async (p) => ({
      id: "x",
      brlAmount: p.amount,
      amount: p.amount,
      fee: null,
      expiresAt: new Date().toISOString(),
      debits: [],
    }),
    confirmSwap: async () => ({ status: "awaiting_approval" }),
    confirmTransfer: async () => ({ status: "awaiting_approval" }),
    confirmPixPayout: async () => ({ status: "awaiting_approval" }),
    acceptPixPayoutTerms: async () => ({ status: "awaiting_approval" }),
    close: async () => {},
  };
}

function createMockAi(
  results: Array<{
    text: string;
    toolCalls: Array<{ id: string; name: string; argumentsJson: string }>;
  }>
): AgentInferenceProvider {
  let idx = 0;
  return {
    completeTurn: async () => {
      const r = results[Math.min(idx, results.length - 1)];
      idx += 1;
      return {
        text: r.text,
        toolCalls: r.toolCalls,
        modelUsed: "mock",
        promptTokens: 10,
        completionTokens: 5,
        estimatedCostUsd: "0",
      };
    },
  };
}

describe("Bloque A — Intenciones, selección de herramientas y consultas sin fricción", () => {
  it("(1) «¿Puedo permitirme una notebook de US$ 800?» rutea a evaluación y nunca expone búsqueda web", () => {
    const intents = classifyFinancialTurnIntent(
      "¿Puedo permitirme una notebook de US$ 800?"
    );
    expect(intents).toContain("affordability_eval");
    expect(intents).not.toContain("product_search");

    const tools = filterSemanticToolsForIntents(CARDOPS_SEMANTIC_TOOLS, intents);
    expect(tools.map((t) => t.name)).not.toContain(
      "evaluate_goal_and_hunt_offers"
    );
    expect(tools.map((t) => t.name)).toContain("assess_goal_feasibility");
  });

  it("(2) «¿Puedo llegar a fin de mes?» rutea a proyección de flujo de caja", () => {
    const intents = classifyFinancialTurnIntent("¿Puedo llegar a fin de mes?");
    expect(intents).toContain("month_end_liquidity");

    const tools = filterSemanticToolsForIntents(CARDOPS_SEMANTIC_TOOLS, intents);
    expect(tools.map((t) => t.name)).not.toContain(
      "evaluate_goal_and_hunt_offers"
    );
    expect(tools.map((t) => t.name)).toContain("forecast_cash_flow");
  });

  it("(17) con ingresos y liquidez holgados la evaluación es favorable y sin preguntas redundantes", () => {
    const input = basePlanningInput({
      spendableNowCents: 500_000,
      cashflowItems: [
        cashflowItem({
          itemType: "income_fixed",
          label: "Sueldo",
          amountUsdCents: 300_000,
        }),
        cashflowItem({
          itemType: "expense_essential",
          label: "Alquiler",
          amountUsdCents: 50_000,
        }),
        cashflowItem({
          itemType: "debt_installment",
          label: "Deudas",
          amountUsdCents: 0,
          confirmedNone: true,
        }),
      ],
    });
    const gate = evaluateFinancialContextGate(input, true);
    expect(gate.sufficient).toBe(true);
    expect(gate.canRecommend).toBe(true);
    expect(gate.questions).toHaveLength(0);

    const feas = assessGoalFeasibility(input, input.goals[0]);
    expect(feas.sufficientContext).toBe(true);
    expect(feas.feasibleConservative).toBe(true);
  });

  it("(18) consulta de saldo y educación financiera no exigen completar perfil", () => {
    const saldo = classifyFinancialTurnIntent("¿Cuánto saldo tengo?");
    const edu = classifyFinancialTurnIntent(
      "¿Qué diferencia hay entre USDT y ARGt?"
    );
    expect(isGatedFinancialIntent(saldo)).toBe(false);
    expect(isGatedFinancialIntent(edu)).toBe(false);

    const gate = evaluateFinancialContextGate(basePlanningInput(), false);
    expect(gate.gateRequired).toBe(false);
    expect(gate.questions).toHaveLength(0);
  });
});

describe("Bloque B — Memoria persistente, vigencia, correcciones y compartición Chat↔Voz", () => {
  it("(4) los gastos externos a Belo se descuentan de la capacidad de ahorro aunque el saldo parezca alto", () => {
    const input = basePlanningInput({
      operatingBalanceCents: 500_000,
      spendableNowCents: 450_000,
      cashflowItems: [
        cashflowItem({
          itemType: "income_fixed",
          label: "Sueldo",
          amountUsdCents: 200_000,
        }),
        cashflowItem({
          itemType: "expense_essential",
          label: "Alquiler",
          amountUsdCents: 60_000,
          isExternalToBelo: true,
        }),
        cashflowItem({
          itemType: "expense_recurring",
          label: "Tarjeta",
          amountUsdCents: 40_000,
          isExternalToBelo: true,
        }),
      ],
    });
    const cap = computeSavingsCapacity(input);
    expect(cap.conservative).toBe(100_000);
    expect(cap.conservative).toBeLessThan(input.operatingBalanceCents);
  });

  it("(6) un salario vigente marca el ingreso como conocido y prohíbe volver a preguntarlo", () => {
    const input = basePlanningInput({
      cashflowItems: [
        cashflowItem({
          itemType: "income_fixed",
          label: "Salario",
          amountUsdCents: 140_000,
        }),
      ],
    });
    const gate = evaluateFinancialContextGate(input, true);
    expect(gate.knownIncome).toBe(true);
    expect(gate.staleIncome).toBe(false);
    expect(gate.questions.join(" ")).not.toMatch(/cuánto estás cobrando|ingreso/i);
  });

  it("(7) un salario vencido dispara una pregunta breve de reconfirmación", () => {
    const past = new Date(Date.now() - 10 * 86_400_000).toISOString();
    const input = basePlanningInput({
      cashflowItems: [
        cashflowItem({
          itemType: "income_fixed",
          label: "Salario",
          amountUsdCents: 140_000,
          validUntilIso: past,
        }),
      ],
    });
    const gate = evaluateFinancialContextGate(input, true);
    expect(gate.staleIncome).toBe(true);
    expect(gate.questions.length).toBeGreaterThan(0);
    expect(gate.questions[0]).toMatch(/sigues cobrando|cambió/i);
  });

  it("(8) corregir el ingreso sobrescribe sin duplicar fuentes", () => {
    const repo = createSqliteTestRepo();
    repo.upsertFinancialCashflowItem("belo-primary", {
      itemType: "income_fixed",
      label: "Salario",
      amountDecimal: "1000.00",
      currency: "USD",
      amountUsdCents: 100_000,
    });
    repo.upsertFinancialCashflowItem("belo-primary", {
      itemType: "income_fixed",
      label: "Salario",
      amountDecimal: "1400.00",
      currency: "USD",
      amountUsdCents: 140_000,
      replacePrimaryIncome: true,
    });
    const incomes = repo
      .listFinancialCashflowItems("belo-primary")
      .filter((i) => i.itemType === "income_fixed");
    expect(incomes).toHaveLength(1);
    expect(incomes[0].amountUsdCents).toBe(140_000);
  });

  it("(14) el modo Voz con contextScope de meta comparte la memoria del hilo de la meta (no el general)", async () => {
    const repo = createSqliteTestRepo();
    const belo = createMinimalBeloPort();
    const service = new CardOpsFinancialService({
      repo,
      belo,
      config: { maxAiBudgetUsd: "1.00", maxLiveOperationUsd: "1.00" },
    });
    const ai = createMockAi([
      { text: "¡Listo! Te preparé el ajuste de tu meta.", toolCalls: [] },
    ]);
    const orch = new CardOpsChatOrchestrator({
      repo,
      belo,
      financial: service,
      ai,
      maxAiBudgetUsd: "1.00",
    });
    await orch.handleChatTurn("belo-primary", {
      message: "hola",
      contextScope: { kind: "goal", goalId: "goal-laptop" },
      clientState: createBaseClientState(),
    });
    expect(repo.getFlag("agent_mem_belo-primary_goal_goal-laptop")).toBeTruthy();
    expect(repo.getFlag("agent_mem_belo-primary")).toBeNull();
  });
});

describe("Bloque C — Higiene contable de movimientos Belo e incertidumbre", () => {
  it("(3) ingresos variables con dispersión alta usan escenario conservador (mediana/P25), no el promedio", () => {
    const now = Date.now();
    const items: TransactionItem[] = [
      tx({ id: "i1", direction: "inflow", amountCents: 50_000, createdAtIso: isoMonthsAgo(now, 3) }),
      tx({ id: "i2", direction: "inflow", amountCents: 120_000, createdAtIso: isoMonthsAgo(now, 2) }),
      tx({ id: "i3", direction: "inflow", amountCents: 80_000, createdAtIso: isoMonthsAgo(now, 1) }),
      tx({ id: "i4", direction: "inflow", amountCents: 200_000, createdAtIso: isoMonthsAgo(now, 0) }),
    ];
    const summary = computeTransactionAnalytics(items, 180, now);
    expect(summary.inflowVariability).toBe("high");
    expect(summary.conservativeMonthlyInflowCents).toBeLessThan(
      summary.averageMonthlyInflowCents
    );
  });

  it("(5) historial insuficiente marca historyCompleteness=insufficient sin inventar ingresos", () => {
    const items: TransactionItem[] = [
      tx({ id: "a", direction: "inflow", amountCents: 100_000 }),
      tx({ id: "b", direction: "outflow", amountCents: 20_000 }),
    ];
    const summary = computeTransactionAnalytics(items, 90);
    expect(summary.externalMovementCount).toBeLessThan(4);
    expect(summary.historyCompleteness).toBe("insufficient");
  });

  it("(9) una transferencia desde cuenta propia se clasifica como fondeo propio, no como salario", () => {
    const items: TransactionItem[] = [
      tx({
        id: "own",
        direction: "self_transfer",
        amountCents: 500_000,
        title: "Fondeo desde mi banco",
      }),
    ];
    const summary = computeTransactionAnalytics(items, 90);
    expect(summary.excludedSelfTransfersCount).toBe(1);
    expect(summary.recurringInflowDetected).toBe(false);
    expect(summary.averageMonthlyInflowCents).toBe(0);
  });

  it("(10) un swap ARGt→USDT se clasifica como conversión interna (efecto neto US$0)", () => {
    const items: TransactionItem[] = [
      tx({ id: "swap", direction: "internal_swap", amountCents: 120_000 }),
    ];
    const summary = computeTransactionAnalytics(items, 90);
    expect(summary.excludedInternalSwapsCount).toBe(1);
    expect(summary.externalMovementCount).toBe(0);
    expect(summary.averageMonthlyInflowCents).toBe(0);
    expect(summary.averageMonthlyOutflowCents).toBe(0);
  });
});

describe("Bloque D — Planificación, deudas, colisión de fondos y borradores pendientes", () => {
  it("(11) una deuda con vencimiento antes del próximo cobro reduce la liquidez de fin de mes", () => {
    const soon = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const income = cashflowItem({
      itemType: "income_fixed",
      label: "Sueldo",
      amountUsdCents: 200_000,
    });
    const withoutDebt = forecastCashFlow(
      basePlanningInput({ spendableNowCents: 100_000, cashflowItems: [income] })
    );
    const withDebt = forecastCashFlow(
      basePlanningInput({
        spendableNowCents: 100_000,
        cashflowItems: [
          income,
          cashflowItem({
            itemType: "debt_installment",
            label: "Préstamo",
            amountUsdCents: 50_000,
            nextDateIso: soon,
          }),
        ],
      })
    );
    expect(withDebt.upcomingObligationsCents).toBeGreaterThan(
      withoutDebt.upcomingObligationsCents
    );
    expect(withDebt.projectedMonthEndBalanceCents).toBeLessThan(
      withoutDebt.projectedMonthEndBalanceCents
    );
  });

  it("(12) una meta con ahorro acumulado descuenta lo acumulado del esfuerzo restante", () => {
    const input = basePlanningInput({
      cashflowItems: [
        cashflowItem({
          itemType: "income_fixed",
          label: "Sueldo",
          amountUsdCents: 300_000,
        }),
      ],
    });
    const goal = {
      ...input.goals[0],
      targetCents: 100_000,
      reservedCents: 40_000,
      deadlineMonths: 4,
    };
    const feas = assessGoalFeasibility(input, goal);
    expect(feas.remainingCents).toBe(60_000);
    expect(feas.requiredMonthlySavingCents).toBe(15_000);
  });

  it("(13) dos metas activas compitiendo por la misma liquidez detectan colisión de fondos", () => {
    const input = basePlanningInput({
      cashflowItems: [
        cashflowItem({
          itemType: "income_fixed",
          label: "Sueldo",
          amountUsdCents: 30_000,
        }),
      ],
      goals: [
        {
          id: "g1",
          title: "Laptop",
          reservedCents: 0,
          targetCents: 80_000,
          ceilingCents: 90_000,
          deadlineMonths: 4,
          searchState: "active",
        },
        {
          id: "g2",
          title: "Viaje",
          reservedCents: 0,
          targetCents: 60_000,
          ceilingCents: 70_000,
          deadlineMonths: 3,
          searchState: "active",
        },
      ],
    });
    // Required: g1 = 80000/4 = 20000, g2 = 60000/3 = 20000 → 40000.
    // Capacity = 30000 - 0 expenses = 30000. Conflict = 10000.
    expect(detectCompetingGoalsConflict(input)).toBe(10_000);
  });

  it("(15) un borrador de meta pendiente corrige la alucinación «Acabo de actualizar» y SQLite conserva la versión previa", async () => {
    const repo = createSqliteTestRepo();
    const clientState = createBaseClientState();
    repo.saveStoredGoals([{ ...clientState.goal, deadlineMonths: 3 }]);

    const belo = createMinimalBeloPort();
    const service = new CardOpsFinancialService({
      repo,
      belo,
      config: { maxAiBudgetUsd: "1.00", maxLiveOperationUsd: "1.00" },
    });
    const ai = createMockAi([
      {
        text: "",
        toolCalls: [
          {
            id: "c1",
            name: "propose_goal_draft_or_update",
            argumentsJson: JSON.stringify({ mode: "update", deadlineMonths: 6 }),
          },
        ],
      },
      { text: "Acabo de actualizar tu meta a 6 meses.", toolCalls: [] },
    ]);
    const orch = new CardOpsChatOrchestrator({
      repo,
      belo,
      financial: service,
      ai,
      maxAiBudgetUsd: "1.00",
    });

    const reply = await orch.handleChatTurn("belo-primary", {
      message: "cambia el plazo a 6 meses",
      clientState,
    });

    expect(reply.replyText).toBe(
      "Te preparé un ajuste para tu meta aquí abajo; confírmalo si te cierra."
    );
    expect(repo.getStoredGoals()[0].deadlineMonths).toBe(3);
  });

  it("(15b) normalizeGoalDraftHallucination corrige afirmaciones de ejecución consumada", () => {
    expect(
      normalizeGoalDraftHallucination("Acabo de actualizar tu meta", true)
    ).toBe("Te preparé un ajuste para tu meta aquí abajo; confírmalo si te cierra.");
    expect(
      normalizeGoalDraftHallucination("Te preparé el borrador, confírmalo", true)
    ).toBe("Te preparé el borrador, confírmalo");
  });

  it("(16) meta incompatible con la capacidad financiera produce diagnóstico honesto y alternativas", () => {
    const input = basePlanningInput({
      spendableNowCents: 7_000,
      cashflowItems: [
        cashflowItem({
          itemType: "income_fixed",
          label: "Sueldo",
          amountUsdCents: 9_000,
        }),
        cashflowItem({
          itemType: "expense_essential",
          label: "Alquiler",
          amountUsdCents: 2_000,
        }),
        cashflowItem({
          itemType: "debt_installment",
          label: "Deudas",
          amountUsdCents: 0,
          confirmedNone: true,
        }),
      ],
    });
    const goal = {
      ...input.goals[0],
      targetCents: 80_000,
      reservedCents: 0,
      deadlineMonths: 4,
    };
    const feas = assessGoalFeasibility(input, goal);
    expect(feas.sufficientContext).toBe(true);
    expect(feas.savingsCapacity.conservative).toBe(7_000);
    expect(feas.requiredMonthlySavingCents).toBe(20_000);
    expect(feas.feasibleConservative).toBe(false);
    expect(feas.alternatives.length).toBeGreaterThan(0);
    expect(feas.alternatives.some((a) => a.kind === "extend_deadline")).toBe(true);
    expect(feas.estimatedCompletionMonthsConservative).toBeGreaterThan(4);
  });
});

describe("Bloque E — Gate obligatorio, unknown vs confirmed_none y guardrail de recomendación", () => {
  it("(E1) sin ingresos/gastos/deudas declarados el gate no permite recomendar", () => {
    const gate = evaluateFinancialContextGate(basePlanningInput(), true);
    expect(gate.incomeStatus).toBe("unknown");
    expect(gate.expensesStatus).toBe("unknown");
    expect(gate.debtsStatus).toBe("unknown");
    expect(gate.sufficient).toBe(false);
    expect(gate.canRecommend).toBe(false);
    expect(gate.missing.length).toBeGreaterThan(0);
  });

  it("(E2) la ausencia confirmada (confirmed_none) SÍ permite recomendar y no se trata como unknown", () => {
    const input = basePlanningInput({
      cashflowItems: [
        cashflowItem({ itemType: "income_fixed", label: "Sueldo", amountUsdCents: 200_000 }),
        cashflowItem({ itemType: "expense_essential", label: "Alquiler", amountUsdCents: 50_000 }),
        cashflowItem({ itemType: "debt_installment", label: "Deudas", amountUsdCents: 0, confirmedNone: true }),
      ],
    });
    const gate = evaluateFinancialContextGate(input, true);
    expect(gate.incomeStatus).toBe("known");
    expect(gate.debtsStatus).toBe("confirmed_none");
    expect(gate.sufficient).toBe(true);
    expect(gate.canRecommend).toBe(true);
  });

  it("(E3) un perfil de ingresos vencido se marca stale y no permite recomendar", () => {
    const past = new Date(Date.now() - 10 * 86_400_000).toISOString();
    const input = basePlanningInput({
      cashflowItems: [
        cashflowItem({ itemType: "income_fixed", label: "Salario", amountUsdCents: 140_000, validUntilIso: past }),
      ],
    });
    const gate = evaluateFinancialContextGate(input, true);
    expect(gate.incomeStatus).toBe("stale");
    expect(gate.sufficient).toBe(false);
  });

  it("(E4) assessGoalFeasibility no concluye (null) sin contexto suficiente", () => {
    const feas = assessGoalFeasibility(
      basePlanningInput(),
      basePlanningInput().goals[0]
    );
    expect(feas.sufficientContext).toBe(false);
    expect(feas.feasibleConservative).toBeNull();
    expect(feas.alternatives).toHaveLength(0);
  });

  it("(E5) el guardrail degrada una recomendación personalizada cuando falta contexto", () => {
    const text = "Te recomiendo comprar la notebook y extender el plazo a 12 meses.";
    const out = normalizeRecommendation(text, {
      sufficient: false,
      missing: ["tus ingresos mensuales", "si tenés deudas o cuotas"],
    });
    expect(out).toMatch(/Todavía me faltan datos/);
    expect(out).not.toBe(text);
  });

  it("(E6) el guardrail no toca el texto cuando el contexto es suficiente", () => {
    const text = "Con tu ritmo actual podrías ahorrar US$200 al mes.";
    expect(normalizeRecommendation(text, { sufficient: true, missing: [] })).toBe(
      text
    );
  });

  it("(E7) el guardrail bloquea afirmaciones de protección garantizada", () => {
    const out = normalizeRecommendation(
      "Convertí tu plata a USDT para que quede protegida.",
      { sufficient: true, missing: [] }
    );
    expect(out).toMatch(/no es un depósito garantizado/);
  });

  it("(E8) el repo registra la última pregunta y respeta declinaciones", () => {
    const repo = createSqliteTestRepo();
    expect(repo.getGateLastAsked()).toBeNull();

    repo.recordGateAsked("income");
    expect(repo.getGateLastAsked()?.topic).toBe("income");

    repo.addDeclinedGateTopic("income");
    expect(repo.getDeclinedGateTopics()).toContain("income");
    repo.addDeclinedGateTopic("income"); // idempotente
    expect(repo.getDeclinedGateTopics()).toHaveLength(1);
  });

  it("(E9) el gate expone los topics de cada dato faltante y su pregunta", () => {
    const gate = evaluateFinancialContextGate(basePlanningInput(), true);
    expect(gate.missingTopics).toContain("income");
    expect(gate.missingTopics).toContain("expenses");
    expect(gate.missingTopics).toContain("debts");
    expect(gate.questionTopics[0]).toBe("income");
    expect(gate.questions[0]).toMatch(/cuánto estás cobrando/i);
  });

  it("(E10) «recomiéndame una notebook que pueda comprar» es una intención gated", () => {
    const intents = classifyFinancialTurnIntent(
      "Recomiéndame una notebook que pueda comprar"
    );
    expect(intents).toContain("advice_request");
    expect(isGatedFinancialIntent(intents)).toBe(true);
  });

  it("(E11) readiness es INCOMPLETE con datos faltantes y READY con el perfil completo", () => {
    expect(evaluateFinancialContextGate(basePlanningInput(), true).readiness).toBe(
      "INCOMPLETE"
    );
    const complete = basePlanningInput({
      cashflowItems: [
        cashflowItem({ itemType: "income_fixed", label: "Sueldo", amountUsdCents: 200_000 }),
        cashflowItem({ itemType: "expense_essential", label: "Alquiler", amountUsdCents: 50_000 }),
        cashflowItem({ itemType: "debt_installment", label: "Deudas", amountUsdCents: 0, confirmedNone: true }),
      ],
    });
    expect(evaluateFinancialContextGate(complete, true).readiness).toBe("READY");
  });

  it("(E12) con perfil incompleto el gate devuelve la pregunta y NUNCA llama al modelo", async () => {
    const repo = createSqliteTestRepo();
    const belo = createMinimalBeloPort();
    const service = new CardOpsFinancialService({
      repo,
      belo,
      config: { maxAiBudgetUsd: "1.00", maxLiveOperationUsd: "1.00" },
    });
    let aiCalled = false;
    const ai: AgentInferenceProvider = {
      completeTurn: async () => {
        aiCalled = true;
        return {
          text: "Te recomiendo comprar la notebook ya mismo.",
          toolCalls: [],
          modelUsed: "mock",
          promptTokens: 1,
          completionTokens: 1,
          estimatedCostUsd: "0",
        };
      },
    };
    const orch = new CardOpsChatOrchestrator({
      repo,
      belo,
      financial: service,
      ai,
      maxAiBudgetUsd: "1.00",
    });
    const reply = await orch.handleChatTurn("belo-primary", {
      message: "Recomiéndame una notebook que pueda comprar",
      clientState: createBaseClientState(),
    });
    expect(aiCalled).toBe(false);
    expect(reply.replyText).toMatch(/me falta un dato clave/i);
    expect(reply.replyText).not.toMatch(/te recomiendo/i);
  });

  it("(E13) declarar ingresos persiste en SQLite y sigue pidiendo el siguiente dato (no specs)", async () => {
    const repo = createSqliteTestRepo();
    const belo = createMinimalBeloPort();
    const service = new CardOpsFinancialService({
      repo,
      belo,
      config: { maxAiBudgetUsd: "1.00", maxLiveOperationUsd: "1.00" },
    });
    let aiCalled = false;
    const ai: AgentInferenceProvider = {
      completeTurn: async () => {
        aiCalled = true;
        return {
          text: "ok",
          toolCalls: [],
          modelUsed: "mock",
          promptTokens: 1,
          completionTokens: 1,
          estimatedCostUsd: "0",
        };
      },
    };
    const orch = new CardOpsChatOrchestrator({
      repo,
      belo,
      financial: service,
      ai,
      maxAiBudgetUsd: "1.00",
    });

    const reply = await orch.handleChatTurn("belo-primary", {
      message: "Estoy cobrando 780 dólares por mes",
      clientState: createBaseClientState(),
    });

    const incomes = repo
      .listFinancialCashflowItems("belo-primary")
      .filter((i) => i.itemType === "income_fixed");
    expect(incomes).toHaveLength(1);
    expect(incomes[0].amountUsdCents).toBe(78_000);

    expect(aiCalled).toBe(false);
    expect(reply.replyText).toMatch(/me falta un dato clave/i);
    expect(reply.replyText).not.toMatch(/RAM|SSD|pantalla|características|uso/i);
  });

  it("(E14) el reset del perfil limpia también el estado de recopilación del gate", () => {
    const repo = createSqliteTestRepo();
    repo.recordGateAsked("income");
    repo.addDeclinedGateTopic("debts");
    repo.upsertFinancialCashflowItem("belo-primary", {
      itemType: "income_fixed",
      label: "Salario",
      amountDecimal: "780.00",
      currency: "USD",
      amountUsdCents: 78_000,
    });

    repo.clearFinancialProfileAndMemory("belo-primary");

    expect(repo.getGateLastAsked()).toBeNull();
    expect(repo.getDeclinedGateTopics()).toHaveLength(0);
    expect(repo.listFinancialCashflowItems("belo-primary")).toHaveLength(0);
    expect(repo.getFinancialProfile("belo-primary")).toBeNull();
  });

  it("(E15) la recopilación devuelve bloques con quick replies para deudas", async () => {
    const repo = createSqliteTestRepo();
    repo.upsertFinancialCashflowItem("belo-primary", {
      itemType: "income_fixed",
      label: "Sueldo",
      amountDecimal: "780.00",
      currency: "USD",
      amountUsdCents: 78_000,
    });
    repo.upsertFinancialCashflowItem("belo-primary", {
      itemType: "expense_essential",
      label: "Alquiler",
      amountDecimal: "300.00",
      currency: "USD",
      amountUsdCents: 30_000,
    });
    const belo = createMinimalBeloPort();
    const service = new CardOpsFinancialService({
      repo,
      belo,
      config: { maxAiBudgetUsd: "1.00", maxLiveOperationUsd: "1.00" },
    });
    const ai = createMockAi([{ text: "x", toolCalls: [] }]);
    const orch = new CardOpsChatOrchestrator({
      repo,
      belo,
      financial: service,
      ai,
      maxAiBudgetUsd: "1.00",
    });
    const reply = await orch.handleChatTurn("belo-primary", {
      message: "Recomiéndame una notebook",
      clientState: createBaseClientState(),
    });
    expect(reply.blocks).toBeDefined();
    const qr = reply.blocks?.find((b) => b.type === "quick_replies");
    expect(qr).toBeDefined();
    if (qr && qr.type === "quick_replies") {
      expect(qr.options.length).toBeGreaterThan(0);
      expect(qr.options.some((o) => o.value === "No tengo deudas")).toBe(true);
    }
  });
});
