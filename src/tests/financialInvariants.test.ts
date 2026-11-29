import {
  computeGoalExactRatio,
  formatGoalPercent,
  formatMoney,
} from "../demo/format";
import { createH01Fixture, PLAN_COMPARISONS } from "../demo/fixtures";
import {
  resolveCategoryIcon,
  resolveMerchantBrand,
} from "../demo/merchants";
import { demoReducer } from "../demo/reducer";
import {
  canAuthorizeProposal,
  getActiveGoals,
  getActivityCashFlow,
  getAvailableCents,
  getLiquiditySegments,
  getSmartPriorities,
  getCommittedAndProtectedCents,
  getDeficitCents,
  getGoalProgressPercentLabel,
  getOfferGapCents,
  getOwnTotalCents,
  getPendingIncomeCents,
  getPrimaryCompatibleOffer,
  isOfferFinanciable,
  validateGuardrailsForOperation,
} from "../demo/selectors";

describe("CardOps 3.0 Financial Formatters & Invariants (H01 + Hero Flow)", () => {
  test("formats money with NBSP, Spanish decimals/thousands, and omits ,00", () => {
    expect(formatMoney(3500)).toBe("US$\u00A035");
    expect(formatMoney(79900)).toBe("US$\u00A0799");
    expect(formatMoney(122000)).toBe("US$\u00A01.220");
    expect(formatMoney(1550)).toBe("US$\u00A015,50");
    expect(formatMoney(35000, { signedNegative: true })).toBe(
      "\u2212US$\u00A0350"
    );
    expect(formatMoney(1500, { suffix: "/mes" })).toBe("US$\u00A015/mes");
  });

  test("rounds progress percentage while preserving exact bar ratio", () => {
    expect(formatGoalPercent(72000, 85000)).toBe("85%");
    expect(formatGoalPercent(73500, 85000)).toBe("86%");
    expect(computeGoalExactRatio(72000, 85000)).toBeCloseTo(720 / 850, 6);
    expect(computeGoalExactRatio(90000, 85000)).toBe(1);
  });

  test("Full Hero Flow transitions A -> B -> C -> D and branch C -> E -> revised proposal", () => {
    const stateA = createH01Fixture("A");
    expect(getAvailableCents(stateA)).toBe(3500);
    expect(stateA.incomes[0].status).toBe("expected");

    // A -> B (Client A income delay)
    const stateB = demoReducer(stateA, { type: "REGISTER_INCOME_DELAY" });
    expect(stateB.scenario).toBe("B");
    expect(stateB.incomes[0].status).toBe("late");
    expect(stateB.operatingBalanceCents).toBe(50000);
    expect(getAvailableCents(stateB)).toBe(3500);

    // B -> C (External recurring cancellation confirmed)
    const stateC = demoReducer(stateB, {
      type: "CONFIRM_EXTERNAL_CANCELLATION",
    });
    expect(stateC.scenario).toBe("C");
    expect(stateC.operatingBalanceCents).toBe(50000);
    expect(getAvailableCents(stateC)).toBe(5000);
    expect(stateC.activeProposal?.status).toBe("pendingApproval");
    expect(stateC.activeProposal?.amountCents).toBe(1500);

    // C -> D (Authorized contribution 15)
    const stateD = demoReducer(stateC, {
      type: "AUTHORIZE_PROPOSAL",
      proposalId: stateC.activeProposal!.id,
      snapshotVersion: stateC.activeProposal!.snapshotVersion,
    });
    expect(stateD.scenario).toBe("D");
    expect(stateD.operatingBalanceCents).toBe(48500);
    expect(getAvailableCents(stateD)).toBe(3500);
    expect(stateD.goal.reservedCents).toBe(73500);
    expect(getOwnTotalCents(stateD)).toBe(122000);
    expect(getGoalProgressPercentLabel(stateD)).toBe("86%");
    expect(stateD.lastReceipt?.status).toBe("confirmed");

    // Double-tap guard
    const stateDAgain = demoReducer(stateD, {
      type: "AUTHORIZE_PROPOSAL",
      proposalId: stateC.activeProposal!.id,
      snapshotVersion: stateC.activeProposal!.snapshotVersion,
    });
    expect(stateDAgain).toBe(stateD);

    // Branch C -> E (New essential expense 40 blocks proposal 15)
    const stateE = demoReducer(stateC, { type: "ADD_ESSENTIAL_EXPENSE_40" });
    expect(stateE.scenario).toBe("E");
    expect(getAvailableCents(stateE)).toBe(1000);
    expect(stateE.activeProposal?.status).toBe("blocked");
    expect(canAuthorizeProposal(stateE).valid).toBe(false);

    // Editing amount creates a new pending proposal (never auto-executes)
    const revised = demoReducer(stateE, {
      type: "CREATE_REVISED_PROPOSAL",
      amountCents: 1000,
    });
    expect(revised.activeProposal?.status).toBe("pendingApproval");
    expect(revised.activeProposal?.amountCents).toBe(1000);
    expect(revised.goal.reservedCents).toBe(72000);
  });

  test("Scenario A & B invariants: libre 35, committed 465, meta 720, total 1.220, pending 600", () => {
    for (const sc of ["A", "B"] as const) {
      const state = createH01Fixture(sc);
      expect(getAvailableCents(state)).toBe(3500);
      expect(getDeficitCents(state)).toBe(0);
      expect(getCommittedAndProtectedCents(state)).toBe(46500);
      expect(state.goal.reservedCents).toBe(72000);
      expect(getOwnTotalCents(state)).toBe(122000);
      expect(getPendingIncomeCents(state)).toBe(60000);

      const offer = getPrimaryCompatibleOffer(state)!;
      expect(offer.id).toBe("O-02");
      expect(getOfferGapCents(state, offer, true)).toBe(4400);
      expect(getOfferGapCents(state, offer, false)).toBe(7900);
      expect(isOfferFinanciable(state, offer, true)).toBe(false);
    }
  });

  test("Rejection, failure, uncertainty, anomaly resolution, and stale/error never mutate balances", () => {
    const stateC = createH01Fixture("C");

    const rejected = demoReducer(stateC, {
      type: "REJECT_PROPOSAL",
      proposalId: "prop-contrib-15",
    });
    expect(rejected.operatingBalanceCents).toBe(50000);
    expect(rejected.goal.reservedCents).toBe(72000);
    expect(rejected.activeProposal?.status).toBe("rejected");

    const failed = demoReducer(stateC, {
      type: "SIMULATE_PROPOSAL_OUTCOME",
      outcome: "failed",
    });
    expect(failed.operatingBalanceCents).toBe(50000);
    expect(failed.goal.reservedCents).toBe(72000);

    const uncertain = demoReducer(stateC, {
      type: "SIMULATE_PROPOSAL_OUTCOME",
      outcome: "uncertain",
    });
    expect(uncertain.operatingBalanceCents).toBe(50000);
    expect(uncertain.goal.reservedCents).toBe(72000);

    const resolvedAnomaly = demoReducer(stateC, {
      type: "RESOLVE_ANOMALY",
      resolution: "legitimate",
    });
    expect(resolvedAnomaly.operatingBalanceCents).toBe(50000);
    expect(resolvedAnomaly.anomaly.resolution).toBe("legitimate");

    const stale = demoReducer(stateC, {
      type: "SET_DATA_HEALTH",
      health: "stale",
    });
    expect(canAuthorizeProposal(stale).valid).toBe(false);
  });

  test("Catalog non-eligible offers and independent H-03/H-04 plan comparisons", () => {
    const stateD = createH01Fixture("D");
    for (const id of ["O-01", "O-03", "O-04", "O-05", "O-06"]) {
      const offer = stateD.offers.find((o) => o.id === id)!;
      expect(isOfferFinanciable(stateD, offer, true)).toBe(false);
    }

    expect(PLAN_COMPARISONS["H-03"].potentialAnnualSavingsCents).toBe(4800);
    expect(PLAN_COMPARISONS["H-03"].eligibleAndLiquid).toBe(true);
    expect(PLAN_COMPARISONS["H-04"].potentialAnnualSavingsCents).toBe(6000);
    expect(PLAN_COMPARISONS["H-04"].eligibleAndLiquid).toBe(false);
  });

  test("Resolves curated merchant brands automatically from bank descriptors", () => {
    expect(resolveMerchantBrand("APPLE.COM/BILL")).toBe("apple");
    expect(resolveMerchantBrand("UBER *TRIP")).toBe("uber");
    expect(resolveMerchantBrand("AMZN MKTP US")).toBe("amazon");
    expect(resolveMerchantBrand("Airbnb * HMQ12")).toBe("airbnb");
    expect(resolveMerchantBrand("ChatGPT Plus")).toBe("openai");
    expect(resolveMerchantBrand("Google Workspace")).toBe("google");
    expect(resolveMerchantBrand("Notion Labs")).toBe("notion");
    expect(resolveMerchantBrand("Netflix")).toBe("netflix");
    expect(resolveMerchantBrand("Figma")).toBe("figma");
    expect(resolveMerchantBrand("Alquiler")).toBeUndefined();
    expect(resolveMerchantBrand("Internet")).toBeUndefined();
  });

  test("Resolves household, health, lifestyle, and financial category icons automatically", () => {
    expect(resolveCategoryIcon("Luz Edenor")).toBe("zap");
    expect(resolveCategoryIcon("Agua AySA")).toBe("droplet");
    expect(resolveCategoryIcon("Gas natural")).toBe("flame");
    expect(resolveCategoryIcon("Farmacia y salud")).toBe("heartPulse");
    expect(resolveCategoryIcon("Seguro de vida")).toBe("shieldCheck");
    expect(resolveCategoryIcon("Supermercado")).toBe("shoppingBag");
    expect(resolveCategoryIcon("Restaurante")).toBe("utensils");
    expect(resolveCategoryIcon("Combustible")).toBe("car");
    expect(resolveCategoryIcon("Curso online")).toBe("bookOpen");
    expect(resolveCategoryIcon("Cambio de divisas FX")).toBe("movements");
    expect(resolveCategoryIcon("Dólares recibidos")).toBe("dollarSign");
    expect(resolveCategoryIcon("Inversión ETF")).toBe("trendingUp");
    expect(resolveCategoryIcon("Impuesto monotributo")).toBe("receipt");
  });

  test("CardOps 4.0 guardrails block unsupported rails, protected currencies, and excess swaps; 2FA verifies receipt", () => {
    const stateB = createH01Fixture("B");

    const usdRail = validateGuardrailsForOperation(stateB, {
      amountCents: 1000,
      rail: "CBU_USD",
    });
    expect(usdRail.allowed).toBe(false);

    const protectedUsdt = validateGuardrailsForOperation(stateB, {
      amountCents: 1000,
      sourceCurrency: "USDT",
    });
    expect(protectedUsdt.allowed).toBe(false);

    // Conversational swap request within free balance creates pendingApproval swap proposal
    const swapQuoted = demoReducer(stateB, {
      type: "SEND_AGENT_MESSAGE",
      text: "Pasar 15 USDT desde ARGt",
    });
    expect(swapQuoted.activeProposal?.kind).toBe("swap");
    expect(swapQuoted.activeProposal?.status).toBe("pendingApproval");

    // Start 2FA does not mutate balances yet
    const awaiting2fa = demoReducer(swapQuoted, {
      type: "START_2FA_APPROVAL",
      proposalId: swapQuoted.activeProposal!.id,
      approvalUrl: "belo://demo-2fa/test",
      beloTxId: "BELO-SWAP-1500",
    });
    expect(awaiting2fa.activeProposal?.status).toBe("awaiting_2fa");
    expect(awaiting2fa.operatingBalanceCents).toBe(50000);

    // Verify 2FA updates balances, goal progress, and receipt
    const confirmed = demoReducer(awaiting2fa, {
      type: "VERIFY_2FA_CONFIRMED",
      proposalId: awaiting2fa.activeProposal!.id,
      referenceId: "BELO-SWAP-1500",
    });
    expect(confirmed.activeProposal?.status).toBe("confirmed");
    expect(confirmed.operatingBalanceCents).toBe(48500);
    expect(confirmed.goal.reservedCents).toBe(73500);
    expect(confirmed.lastReceipt?.referenceId).toBe("BELO-SWAP-1500");
  });

  test("UX refinement: liquidity segments reconcile, priorities capped at 2, swaps excluded from cash flow", () => {
    const stateB = createH01Fixture("B");
    const seg = getLiquiditySegments(stateB);
    expect(seg.availableCents + seg.commitmentsCents + seg.reserveCents).toBe(
      stateB.operatingBalanceCents
    );
    expect(getSmartPriorities(stateB).length).toBeLessThanOrEqual(2);

    const flow = getActivityCashFlow({
      ...stateB,
      transactions: [
        ...stateB.transactions,
        {
          id: "tx-swap",
          title: "Conversión en Belo",
          subtitle: "1 USDT · swap",
          amountCents: 5000,
          dateLabel: "20 nov",
          cardLast4: "BELO",
          status: "posted",
          alreadyAccountedInBalance: true,
        },
      ],
    });
    expect(flow.internalSwapCount).toBe(1);
    expect(flow.outflowCents).toBe(
      getActivityCashFlow(stateB).outflowCents
    );
  });

  test("UX refinement: Live mode starts without demo goals/offers/incomes; goals can be created and archived", () => {
    const live = demoReducer(createH01Fixture("B"), {
      type: "SET_DATA_SOURCE_MODE",
      mode: "belo_live",
    });
    expect(live.goals).toHaveLength(0);
    expect(live.offers).toHaveLength(0);
    expect(live.agentMessages).toHaveLength(0);
    expect(getSmartPriorities(live).some((p) => p.id.startsWith("prio-offer"))).toBe(false);

    const created = demoReducer(live, {
      type: "CREATE_GOAL",
      title: "Laptop de trabajo",
      category: "purchase",
      targetCents: 85000,
      deadlineMonths: 4,
    });
    expect(getActiveGoals(created)).toHaveLength(1);
    expect(created.goal.reservedCents).toBe(0);

    const archived = demoReducer(created, {
      type: "ARCHIVE_GOAL",
      goalId: created.goal.id,
    });
    expect(getActiveGoals(archived)).toHaveLength(0);
  });

  test("Goal slot-filling & draft confirmation: vague request asks questions, complete draft waits for APPLY_GOAL_DRAFT, goalThreads stay isolated", () => {
    const stateB = createH01Fixture("B");

    // Vague prompt does NOT create a goal or emit draft yet
    const vague = demoReducer(stateB, {
      type: "SEND_AGENT_MESSAGE",
      text: "Quiero comprar una laptop nueva",
    });
    const lastVague = vague.agentMessages[vague.agentMessages.length - 1];
    expect(lastVague.embeddedObject).toBeUndefined();
    expect(vague.goals).toHaveLength(1);

    // Specific prompt with USD + months emits goal_draft_preview without adding to goals until confirmed
    const withDetails = demoReducer(vague, {
      type: "SEND_AGENT_MESSAGE",
      text: "Quiero comprar un monitor 4K de US$ 450 en 3 meses",
    });
    const draftMsg = withDetails.agentMessages[withDetails.agentMessages.length - 1];
    expect(draftMsg.embeddedObject?.kind).toBe("goal_draft_preview");
    expect(withDetails.goals).toHaveLength(1);

    if (draftMsg.embeddedObject?.kind === "goal_draft_preview") {
      const confirmed = demoReducer(withDetails, {
        type: "APPLY_GOAL_DRAFT",
        draft: draftMsg.embeddedObject.draft,
        messageId: draftMsg.id,
      });
      expect(confirmed.goals).toHaveLength(2);
      const updatedMsg = confirmed.agentMessages.find((m) => m.id === draftMsg.id);
      expect(
        updatedMsg?.embeddedObject?.kind === "goal_draft_preview" &&
          updatedMsg.embeddedObject.applied
      ).toBe(true);

      // Isolated goal thread message does not pollute general agentMessages
      const prevGeneralLen = confirmed.agentMessages.length;
      const inGoalChat = demoReducer(confirmed, {
        type: "SEND_GOAL_DEMO_MESSAGE",
        goalId: confirmed.goal.id,
        text: "Mejor pospongamos el plazo a 5 meses",
      });
      expect(inGoalChat.agentMessages).toHaveLength(prevGeneralLen);
      const gThread = inGoalChat.goalThreads[confirmed.goal.id] ?? [];
      expect(gThread).toHaveLength(2);
      expect(gThread[1]?.embeddedObject?.kind).toBe("goal_update_preview");
    }
  });

  test("HYDRATE_LIVE_CONTEXT preserves newly created optimistic goals before /api/goals/save finishes", () => {
    const liveClean = demoReducer(createH01Fixture("B"), {
      type: "SET_DATA_SOURCE_MODE",
      mode: "belo_live",
    });
    expect(liveClean.goals).toHaveLength(0);

    // 1. User creates Goal A and then Goal B optimistically
    const afterA = demoReducer(liveClean, {
      type: "APPLY_GOAL_DRAFT",
      draft: {
        id: "d-1",
        mode: "create",
        goalId: "goal-a",
        title: "Meta A",
        category: "purchase",
        targetCents: 50000,
        ceilingCents: 57500,
        deadlineMonths: 3,
        brand: "",
        brandStrict: false,
        specsSummary: "16GB RAM",
      },
    });
    const afterB = demoReducer(afterA, {
      type: "APPLY_GOAL_DRAFT",
      draft: {
        id: "d-2",
        mode: "create",
        goalId: "goal-b",
        title: "Meta B",
        category: "travel",
        targetCents: 90000,
        ceilingCents: 103500,
        deadlineMonths: 6,
        brand: "",
        brandStrict: false,
        specsSummary: "Río 7 noches",
      },
    });
    expect(afterB.goals).toHaveLength(2);

    // 2. An in-flight GET /api/context returns stale server goals (only Goal A saved so far)
    const afterStaleHydrate = demoReducer(afterB, {
      type: "HYDRATE_LIVE_CONTEXT",
      payload: {
        ok: true,
        mode: "belo_live",
        operatingBalanceCents: 82,
        currencyBalances: [],
        rawCurrencyBalances: {},
        vaults: [],
        transactions: [],
        contacts: [],
        goals: [afterA.goals[0]!],
        pixTermsAccepted: true,
        serverMaxOperationCents: 100,
        aiBudget: { spentUsd: "0.01", limitUsd: "1.00", remainingUsd: "0.99" },
        fetchedAtIso: new Date().toISOString(),
      },
    });

    // Both Goal B (optimistic) and Goal A remain visible on the Metas screen
    expect(afterStaleHydrate.goals.map((g) => g.id)).toEqual(["goal-b", "goal-a"]);
  });
});
