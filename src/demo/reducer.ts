import { createH01Fixture } from "./fixtures";
import { formatMoney } from "./format";
import type {
  AgentChatResponse,
  GoalHuntResponse,
  LiveContextResponse,
  VerifyOperationResponse,
} from "../domain/contracts";
import {
  canAuthorizeProposal,
  getAvailableCents,
  getYieldSummaryLabel,
  validateGuardrailsForOperation,
} from "./selectors";
import {
  AgentGuardrails,
  AgentMessage,
  AnomalyResolution,
  Commitment,
  ContributionProposal,
  DataHealthState,
  DataSourceMode,
  DemoState,
  ExpectedIncome,
  Goal,
  GoalCategory,
  GoalDraftProposal,
  OperationKind,
  OperationPreviewDetails,
  PlanComparisonVariant,
  PreferencesState,
  RecurringClassification,
  ScenarioId,
  TransactionItem,
} from "./types";

export type DemoAction =
  | { type: "SELECT_SCENARIO"; scenario: ScenarioId }
  | { type: "RESET_DEMO"; scenario?: ScenarioId }
  | { type: "SET_ONBOARDING"; completed: boolean }
  | { type: "SET_USER_NAME"; userName: string }
  | { type: "SET_DATA_HEALTH"; health: DataHealthState }
  | { type: "SET_DATA_SOURCE_MODE"; mode: DataSourceMode }
  | { type: "UPDATE_GUARDRAILS"; patch: Partial<AgentGuardrails> }
  | { type: "REGISTER_INCOME_DELAY" }
  | { type: "SET_RECURRING_CLASSIFICATION"; classification: RecurringClassification }
  | { type: "CONFIRM_EXTERNAL_CANCELLATION" }
  | { type: "ADD_ESSENTIAL_EXPENSE_40" }
  | { type: "CREATE_REVISED_PROPOSAL"; amountCents: number }
  | {
      type: "CREATE_OPERATION_PROPOSAL";
      kind: OperationKind;
      amountCents: number;
      reason: string;
      preview: OperationPreviewDetails;
    }
  | {
      type: "START_2FA_APPROVAL";
      proposalId: string;
      approvalUrl: string;
      beloTxId?: string;
    }
  | {
      type: "VERIFY_2FA_CONFIRMED";
      proposalId: string;
      referenceId: string;
      note?: string;
    }
  | { type: "AUTHORIZE_PROPOSAL"; proposalId: string; snapshotVersion: number }
  | { type: "REJECT_PROPOSAL"; proposalId: string }
  | { type: "SIMULATE_PROPOSAL_OUTCOME"; outcome: "failed" | "uncertain" }
  | { type: "RUN_GOAL_SEARCH"; mode?: "found" | "no_changes" }
  | { type: "TOGGLE_GOAL_SEARCH_PAUSE" }
  | {
      type: "UPDATE_GOAL_INTENT";
      patch: {
        title?: string;
        category?: GoalCategory;
        brand?: string;
        brandStrict?: boolean;
        specsSummary?: string;
        targetCents?: number;
        ceilingCents?: number;
        deadlineMonths?: number;
      };
    }
  | {
      type: "CREATE_GOAL";
      title: string;
      category: GoalCategory;
      targetCents: number;
      ceilingCents?: number;
      deadlineMonths: number;
      brand?: string;
      specsSummary?: string;
    }
  | { type: "SELECT_ACTIVE_GOAL"; goalId: string }
  | { type: "ARCHIVE_GOAL"; goalId: string }
  | { type: "DELETE_GOAL"; goalId: string }
  | { type: "SET_LIVE_PROPOSAL"; proposal: ContributionProposal }
  | {
      type: "ADD_USER_COMMITMENT";
      id?: string;
      title: string;
      amountCents: number;
      kind: Commitment["kind"];
    }
  | {
      type: "ADD_EXPECTED_INCOME";
      id?: string;
      clientLabel: string;
      amountCents: number;
      dueLabel?: string;
    }
  | {
      type: "UPDATE_COMMITMENT_STATUS";
      id: string;
      status: Commitment["status"] | "deleted";
    }
  | {
      type: "UPDATE_INCOME_STATUS";
      id: string;
      status: "credited" | "deleted";
    }
  | {
      type: "SYNC_SAVED_OBLIGATIONS";
      commitments: Commitment[];
      incomes: ExpectedIncome[];
    }
  | { type: "DISMISS_RECONCILIATION"; matchId: string }
  | { type: "RESOLVE_ANOMALY"; resolution: AnomalyResolution }
  | { type: "TOGGLE_ANOMALY_SECOND_PENDING" }
  | { type: "MARK_NOTIFICATION_READ"; id: string }
  | { type: "MARK_ALL_NOTIFICATIONS_READ" }
  | { type: "SET_PLAN_COMPARISON_VARIANT"; variant: PlanComparisonVariant }
  | { type: "SEND_AGENT_MESSAGE"; text: string }
  | { type: "UPDATE_PREFERENCES"; patch: Partial<PreferencesState> }
  | { type: "HYDRATE_LIVE_CONTEXT"; payload: LiveContextResponse }
  | { type: "SET_LIVE_SYNC_ERROR"; message: string }
  | { type: "APPEND_USER_MESSAGE"; text: string }
  | { type: "RECEIVE_LIVE_AGENT_REPLY"; response: AgentChatResponse }
  | { type: "APPEND_GOAL_USER_MESSAGE"; goalId: string; text: string }
  | {
      type: "RECEIVE_GOAL_AGENT_REPLY";
      goalId: string;
      response: AgentChatResponse;
    }
  | { type: "SEND_GOAL_DEMO_MESSAGE"; goalId: string; text: string }
  | {
      type: "APPLY_GOAL_DRAFT";
      draft: GoalDraftProposal;
      messageId?: string;
      goalThreadId?: string;
    }
  | { type: "SYNC_SAVED_GOALS"; goals: Goal[]; activeGoal?: Goal }
  | { type: "APPLY_LIVE_VERIFY_RESULT"; result: VerifyOperationResponse }
  | { type: "APPLY_GOAL_HUNT_RESULT"; payload: GoalHuntResponse };

let monotonicMsgSeq = 0;
function nextMsgUid(prefix: string): string {
  monotonicMsgSeq += 1;
  return `${prefix}-${Date.now()}-${monotonicMsgSeq}`;
}

function upsertGoalInList(goals: Goal[], updated: Goal): Goal[] {
  const exists = goals.some((g) => g.id === updated.id);
  if (!exists) return [updated, ...goals];
  return goals.map((g) => (g.id === updated.id ? updated : g));
}

function markDraftAppliedInMessages(
  messages: AgentMessage[],
  draftId: string,
  messageId?: string
): AgentMessage[] {
  return messages.map((m) => {
    if (messageId && m.id !== messageId) return m;
    if (
      m.embeddedObject?.kind === "goal_draft_preview" &&
      m.embeddedObject.draft.id === draftId
    ) {
      return {
        ...m,
        embeddedObject: { ...m.embeddedObject, applied: true },
      };
    }
    if (
      m.embeddedObject?.kind === "goal_update_preview" &&
      m.embeddedObject.draft.id === draftId
    ) {
      return {
        ...m,
        embeddedObject: { ...m.embeddedObject, applied: true },
      };
    }
    return m;
  });
}

export function buildGoalFromDraft(
  draft: GoalDraftProposal,
  existingGoal: Goal | undefined,
  mode: DataSourceMode
): Goal {
  return {
    id: draft.goalId ?? existingGoal?.id ?? `goal-${Date.now()}`,
    title: draft.title.trim() || "Nuevo objetivo",
    category: draft.category,
    reservedCents: existingGoal?.reservedCents ?? 0,
    targetCents: Math.max(100, draft.targetCents),
    ceilingCents: Math.max(draft.targetCents, draft.ceilingCents),
    deadlineMonths: Math.max(1, draft.deadlineMonths),
    searchState: draft.mode === "archive" ? "archived" : "active",
    specsSummary: draft.specsSummary.trim() || "Planificación activa",
    brand: draft.brand?.trim() ?? "",
    brandStrict: draft.brandStrict ?? Boolean(draft.brand?.trim()),
    condition: existingGoal?.condition ?? "Nueva",
    market: draft.market?.trim() || existingGoal?.market || "Argentina",
    warranty: existingGoal?.warranty ?? "Garantía verificada",
    useCase: existingGoal?.useCase ?? "Personal",
    cadenceLabel:
      mode === "belo_live"
        ? "Búsqueda bajo demanda"
        : "Cada noche (23:00 ART · demo)",
    lastSearchLabel:
      draft.mode === "create" ? "Creada ahora" : "Actualizada ahora",
    nextSearchLabel:
      draft.mode === "archive"
        ? "Archivada"
        : draft.category === "purchase"
          ? "Lista para buscar alternativas"
          : "Planificación activa",
  };
}

function formatShortReference(ref?: string): string {
  if (!ref) return "BELO";
  const cleaned = ref.trim();
  if (cleaned.length <= 12) return cleaned;
  return `#${cleaned.slice(0, 8).toUpperCase()}`;
}

function syncProposalCardInMessages(
  messages: AgentMessage[],
  updatedProposal: ContributionProposal
): AgentMessage[] {
  let changed = false;
  const next = messages.map((msg) => {
    if (
      msg.embeddedObject?.kind === "proposal_preview" &&
      msg.embeddedObject.proposalId === updatedProposal.id
    ) {
      changed = true;
      return {
        ...msg,
        embeddedObject: {
          ...msg.embeddedObject,
          proposalSnapshot: updatedProposal,
        },
      };
    }
    return msg;
  });
  return changed ? next : messages;
}

function appendProposalOutcomeMessage(
  messages: AgentMessage[],
  proposal: ContributionProposal,
  nextAvailableCents: number,
  mode: DataSourceMode
): AgentMessage[] {
  const outcomeMsgId = `msg-outcome-${proposal.id}-${proposal.status}`;
  if (messages.some((m) => m.id === outcomeMsgId)) {
    return messages;
  }

  const amt =
    proposal.preview?.sourceAmountLabel ?? formatMoney(proposal.amountCents);
  const dst = proposal.preview?.recipientLabel;
  const targetAmt = proposal.preview?.targetAmountLabel;
  const viaBelo = mode === "belo_live" ? " en Belo" : "";
  const timeLabel = mode === "belo_live" ? "Ahora · Belo MCP" : "Ahora · Demo";

  let text: string | null = null;
  if (proposal.status === "confirmed") {
    if (proposal.kind === "transfer") {
      text = `¡Listo! Ya le enviaste ${amt}${dst ? ` a ${dst}` : ""} con éxito${viaBelo}. Tu nuevo saldo disponible es ${formatMoney(nextAvailableCents)}.`;
    } else if (proposal.kind === "swap") {
      text = `¡Listo! Tu cambio de ${amt}${targetAmt ? ` a ${targetAmt}` : ""} ya quedó confirmado${viaBelo}. Tu saldo disponible actualizado es ${formatMoney(nextAvailableCents)}.`;
    } else if (proposal.kind === "pix_payout") {
      text = `¡Listo! Tu pago Pix de ${amt}${dst ? ` para ${dst}` : ""} se realizó con éxito${viaBelo}. Tu nuevo saldo disponible es ${formatMoney(nextAvailableCents)}.`;
    } else {
      text = `¡Listo! Sumaste ${amt} a tu meta. Tu nuevo saldo disponible es ${formatMoney(nextAvailableCents)}.`;
    }
  } else if (proposal.status === "rejected") {
    const noun =
      proposal.kind === "transfer"
        ? "el envío"
        : proposal.kind === "pix_payout"
          ? "el pago Pix"
          : proposal.kind === "swap"
            ? "el cambio"
            : "la operación";
    text = `Listo, cancelamos ${noun}${dst ? ` para ${dst}` : ""}. No se movió dinero y tu saldo sigue intacto.`;
  } else if (proposal.status === "failed") {
    text =
      "La operación no se completó en Belo (venció o fue rechazada). No salió dinero de tu cuenta.";
  }

  if (!text) return messages;

  return [
    ...messages,
    {
      id: outcomeMsgId,
      sender: "agent",
      text,
      timestampLabel: timeLabel,
    },
  ];
}

export function demoReducer(state: DemoState, action: DemoAction): DemoState {
  switch (action.type) {
    case "SELECT_SCENARIO": {
      return createH01Fixture(action.scenario);
    }

    case "RESET_DEMO": {
      const fresh = createH01Fixture(action.scenario ?? "B");
      return {
        ...fresh,
        hasCompletedOnboarding: state.hasCompletedOnboarding,
      };
    }

    case "SET_ONBOARDING": {
      return {
        ...state,
        hasCompletedOnboarding: action.completed,
      };
    }

    case "SET_USER_NAME": {
      return {
        ...state,
        userName: action.userName.trim() || "Titular",
      };
    }

    case "SET_DATA_SOURCE_MODE": {
      if (action.mode === "demo") {
        const demoRestored = createH01Fixture(state.scenario);
        return {
          ...demoRestored,
          hasCompletedOnboarding: state.hasCompletedOnboarding,
          dataSourceMode: "demo",
          dataHealth: "ready",
          lastUpdatedLabel: "Hoy · Datos demo sincronizados",
        };
      }
      return {
        ...state,
        userName:
          state.userName === "Laura" ? "Titular" : state.userName,
        dataSourceMode: "belo_live",
        dataHealth: "loading",
        operatingBalanceCents: 0,
        currencyBalances: [],
        vaults: [],
        transactions: [],
        commitments: [],
        incomes: [],
        goals: [],
        offers: [],
        agentMessages: [],
        goalThreads: {},
        anomaly: {
          id: "anom-live-none",
          title: "Sin cargos duplicados",
          merchant: "Belo",
          amountCents: 0,
          reason: "Movimientos verificados desde Belo MCP.",
          resolution: "legitimate",
          movements: [],
        },
        activeProposal: null,
        guardrails: {
          ...state.guardrails,
          maxPerOperationCents: 100,
          minProtectedReserveCents: 0,
          protectedCurrencies: [],
        },
        reserve: {
          ...state.reserve,
          amountCents: 0,
        },
        lastUpdatedLabel: "Sincronizando saldos reales desde Belo MCP...",
      };
    }

    case "UPDATE_GUARDRAILS": {
      const nextGuardrails = {
        ...state.guardrails,
        ...action.patch,
      };
      const nextReserveAmount =
        action.patch.minProtectedReserveCents !== undefined
          ? action.patch.minProtectedReserveCents
          : state.reserve.amountCents;
      return {
        ...state,
        guardrails: nextGuardrails,
        reserve: {
          ...state.reserve,
          amountCents: nextReserveAmount,
        },
      };
    }

    case "SET_DATA_HEALTH": {
      return {
        ...state,
        dataHealth: action.health,
        lastUpdatedLabel:
          action.health === "stale"
            ? "Última consulta: hace 2 días · Desactualizado"
            : action.health === "error"
              ? "Sin conexión simulada · Último dato conservado"
              : "Hoy · Datos demo sincronizados",
      };
    }

    case "REGISTER_INCOME_DELAY": {
      if (state.scenario !== "A") return state;
      return {
        ...state,
        scenario: "B",
        incomes: state.incomes.map((i) => ({
          ...i,
          status: "late",
          dueLabel: "Cobro retrasado",
        })),
        auditLog: [
          {
            id: `evt-delay-${Date.now()}`,
            scenario: "B",
            timestampLabel: "Ahora · Demo",
            kind: "income_delayed",
            summary:
              "Cobro de Cliente A (US$\u00A0600) marcado como retrasado. Saldo operativo intacto.",
          },
          ...state.auditLog,
        ],
      };
    }

    case "SET_RECURRING_CLASSIFICATION": {
      return {
        ...state,
        recurringClassification: action.classification,
      };
    }

    case "CONFIRM_EXTERNAL_CANCELLATION": {
      if (state.recurringExternalConfirmed) return state;
      const nextCommitments = state.commitments.map((c) =>
        c.id === "com-entertainment"
          ? {
              ...c,
              status: "cancelled" as const,
              renewalLabel: "Cancelación confirmada",
            }
          : c
      );
      return {
        ...state,
        scenario: "C",
        recurringExternalConfirmed: true,
        commitments: nextCommitments,
        activeProposal: {
          id: "prop-contrib-15",
          snapshotVersion: 1,
          goalId: state.goal.id,
          amountCents: 1500,
          status: "pendingApproval",
          reason: "Compromiso futuro de entretenimiento liberado.",
        },
        auditLog: [
          {
            id: `evt-cancel-${Date.now()}`,
            scenario: "C",
            timestampLabel: "Ahora · Demo",
            kind: "recurring_cancelled",
            summary:
              "Cancelación confirmada en comercio demo. Compromiso futuro de US$\u00A015 liberado; disponible ahora US$\u00A050.",
          },
          ...state.auditLog,
        ],
      };
    }

    case "ADD_ESSENTIAL_EXPENSE_40": {
      if (state.scenario === "E" || state.scenario === "D") {
        return state;
      }
      const alreadyHas = state.commitments.some(
        (c) => c.id === "com-extra-essential"
      );
      if (alreadyHas) return state;

      const nextCommitments = [
        ...state.commitments,
        {
          id: "com-extra-essential",
          title: "Nuevo gasto esencial",
          subtitle: "Esencial",
          amountCents: 4000,
          kind: "essential" as const,
          status: "upcoming" as const,
          iconKey: "laptop" as const,
          inferred: false,
        },
      ];

      return {
        ...state,
        scenario: "E",
        commitments: nextCommitments,
        activeProposal: {
          id: "prop-contrib-15",
          snapshotVersion: 2,
          goalId: state.goal.id,
          amountCents: 1500,
          status: "blocked",
          reason: "Compromiso futuro de entretenimiento liberado.",
          blockReason: "Faltan US$\u00A05 de saldo libre.",
        },
        auditLog: [
          {
            id: `evt-exp40-${Date.now()}`,
            scenario: "E",
            timestampLabel: "Ahora · Demo",
            kind: "expense_added",
            summary:
              "Nuevo gasto esencial de US$\u00A040 registrado. Propuesta de aporte US$\u00A015 bloqueada.",
          },
          ...state.auditLog,
        ],
      };
    }

    case "CREATE_REVISED_PROPOSAL": {
      const available = getAvailableCents(state);
      const safeAmount = Math.min(action.amountCents, available);
      if (safeAmount <= 0) return state;
      const nextVersion = (state.activeProposal?.snapshotVersion ?? 1) + 1;
      return {
        ...state,
        activeProposal: {
          ...state.activeProposal,
          id: `prop-contrib-${safeAmount}-${nextVersion}`,
          snapshotVersion: nextVersion,
          goalId: state.goal.id,
          amountCents: safeAmount,
          status: "pendingApproval",
          reason: "Monto ajustado al saldo libre disponible.",
          blockReason: undefined,
        },
      };
    }

    case "CREATE_OPERATION_PROPOSAL": {
      const nextVersion = (state.activeProposal?.snapshotVersion ?? 0) + 1;
      const check = validateGuardrailsForOperation(state, {
        amountCents: action.amountCents,
        sourceCurrency: action.preview.sourceCurrency,
        rail: action.preview.recipientRail,
      });
      return {
        ...state,
        activeProposal: {
          id: `prop-${action.kind}-${Date.now()}`,
          snapshotVersion: nextVersion,
          goalId: state.goal.id,
          amountCents: action.amountCents,
          status: check.allowed ? "pendingApproval" : "blocked",
          kind: action.kind,
          reason: action.reason,
          blockReason: check.allowed ? undefined : check.reason,
          preview: action.preview,
        },
      };
    }

    case "START_2FA_APPROVAL": {
      const proposal = state.activeProposal;
      if (!proposal || proposal.id !== action.proposalId) return state;
      const updatedProposal: ContributionProposal = {
        ...proposal,
        status: "awaiting_2fa",
        approvalUrl: action.approvalUrl,
        beloTxId: action.beloTxId,
      };
      return {
        ...state,
        activeProposal: updatedProposal,
        agentMessages: syncProposalCardInMessages(
          state.agentMessages,
          updatedProposal
        ),
      };
    }

    case "VERIFY_2FA_CONFIRMED": {
      const proposal = state.activeProposal;
      if (!proposal || proposal.id !== action.proposalId) return state;
      const beforeOperatingCents = state.operatingBalanceCents;
      const afterOperatingCents = Math.max(
        0,
        beforeOperatingCents - proposal.amountCents
      );
      const isGoalSaving =
        proposal.kind === "swap" || proposal.kind === "demo_contribution";
      const beforeGoalCents = state.goal.reservedCents;
      const afterGoalCents = isGoalSaving
        ? beforeGoalCents + proposal.amountCents
        : beforeGoalCents;
      const confirmedProposal: ContributionProposal = {
        ...proposal,
        status: "confirmed",
        referenceId: action.referenceId,
      };
      const syncedMsgs = syncProposalCardInMessages(
        state.agentMessages,
        confirmedProposal
      );
      const nextAvail = getAvailableCents({
        ...state,
        operatingBalanceCents: afterOperatingCents,
      });

      return {
        ...state,
        scenario: "D",
        operatingBalanceCents: afterOperatingCents,
        goal: {
          ...state.goal,
          reservedCents: afterGoalCents,
        },
        goals: upsertGoalInList(state.goals, {
          ...state.goal,
          reservedCents: afterGoalCents,
        }),
        activeProposal: confirmedProposal,
        agentMessages: appendProposalOutcomeMessage(
          syncedMsgs,
          confirmedProposal,
          nextAvail,
          state.dataSourceMode
        ),
        lastReceipt: {
          proposalId: proposal.id,
          referenceId: action.referenceId,
          status: "confirmed",
          amountCents: proposal.amountCents,
          timestampLabel: "Ahora · Verificado con 2FA Belo",
          beforeOperatingCents,
          afterOperatingCents,
          beforeGoalCents,
          afterGoalCents,
          reserveCents: state.reserve.amountCents,
          operationKind: proposal.kind ?? "swap",
          txHashOrRef: action.referenceId,
          counterpartyLabel: proposal.preview?.recipientLabel,
          note:
            action.note ??
            "Operación verificada tras aprobación 2FA. Reserva protegida intacta.",
        },
        auditLog: [
          {
            id: `evt-2fa-${Date.now()}`,
            scenario: "D",
            timestampLabel: "Ahora · 2FA Belo",
            kind: "proposal_confirmed",
            summary: `${proposal.kind === "pix_payout" ? "Pago Pix" : proposal.kind === "transfer" ? "Transferencia" : "Swap ARGt → USDT"} verificado (${action.referenceId}).`,
          },
          ...state.auditLog,
        ],
      };
    }

    case "AUTHORIZE_PROPOSAL": {
      const proposal = state.activeProposal;
      if (
        !proposal ||
        proposal.id !== action.proposalId ||
        proposal.snapshotVersion !== action.snapshotVersion
      ) {
        return state;
      }

      if (proposal.status !== "pendingApproval") {
        return state;
      }

      const check = canAuthorizeProposal(state);
      if (!check.valid) {
        const blockedProposal: ContributionProposal = {
          ...proposal,
          status: "blocked",
          blockReason: check.reason,
        };
        return {
          ...state,
          activeProposal: blockedProposal,
          agentMessages: syncProposalCardInMessages(
            state.agentMessages,
            blockedProposal
          ),
          auditLog: [
            {
              id: `evt-blocked-${Date.now()}`,
              scenario: state.scenario,
              timestampLabel: "Ahora · Demo",
              kind: "proposal_blocked",
              summary: `Propuesta bloqueada: ${check.reason ?? "condición inválida"}`,
            },
            ...state.auditLog,
          ],
        };
      }

      const beforeOperatingCents = state.operatingBalanceCents;
      const afterOperatingCents = beforeOperatingCents - proposal.amountCents;
      const beforeGoalCents = state.goal.reservedCents;
      const afterGoalCents = beforeGoalCents + proposal.amountCents;
      const referenceId = `DEMO-H01-${String(proposal.amountCents).padStart(4, "0")}`;
      const confirmedDemoProposal: ContributionProposal = {
        ...proposal,
        status: "confirmed",
        referenceId,
      };
      const syncedDemoMsgs = syncProposalCardInMessages(
        state.agentMessages,
        confirmedDemoProposal
      );
      const nextDemoAvail = getAvailableCents({
        ...state,
        operatingBalanceCents: afterOperatingCents,
      });

      return {
        ...state,
        scenario: "D",
        operatingBalanceCents: afterOperatingCents,
        goal: {
          ...state.goal,
          reservedCents: afterGoalCents,
        },
        goals: upsertGoalInList(state.goals, {
          ...state.goal,
          reservedCents: afterGoalCents,
        }),
        activeProposal: confirmedDemoProposal,
        agentMessages: appendProposalOutcomeMessage(
          syncedDemoMsgs,
          confirmedDemoProposal,
          nextDemoAvail,
          state.dataSourceMode
        ),
        lastReceipt: {
          proposalId: proposal.id,
          referenceId,
          status: "confirmed",
          amountCents: proposal.amountCents,
          timestampLabel: "Ahora · Aporte simulado confirmado",
          beforeOperatingCents,
          afterOperatingCents,
          beforeGoalCents,
          afterGoalCents,
          reserveCents: state.reserve.amountCents,
          note: "Simulación local verificada. No se movió dinero real.",
        },
        auditLog: [
          {
            id: `evt-confirmed-${Date.now()}`,
            scenario: "D",
            timestampLabel: "Ahora · Aporte simulado",
            kind: "proposal_confirmed",
            summary: `Aporte simulado de US$\u00A0${Math.round(proposal.amountCents / 100)} a ${state.goal.title}.`,
          },
          ...state.auditLog,
        ],
      };
    }

    case "REJECT_PROPOSAL": {
      const proposal = state.activeProposal;
      if (!proposal || proposal.id !== action.proposalId) {
        return state;
      }
      if (
        proposal.status !== "pendingApproval" &&
        proposal.status !== "blocked" &&
        proposal.status !== "awaiting_2fa"
      ) {
        return state;
      }
      const rejectedProposal: ContributionProposal = {
        ...proposal,
        status: "rejected",
      };
      const syncedRejMsgs = syncProposalCardInMessages(
        state.agentMessages,
        rejectedProposal
      );
      return {
        ...state,
        activeProposal: rejectedProposal,
        agentMessages: appendProposalOutcomeMessage(
          syncedRejMsgs,
          rejectedProposal,
          getAvailableCents(state),
          state.dataSourceMode
        ),
        lastReceipt: {
          proposalId: proposal.id,
          referenceId:
            state.dataSourceMode === "belo_live"
              ? "BELO-CANCELADA"
              : "DEMO-RECHAZADA",
          status: "rejected",
          amountCents: proposal.amountCents,
          timestampLabel: "Ahora · Cancelada",
          beforeOperatingCents: state.operatingBalanceCents,
          afterOperatingCents: state.operatingBalanceCents,
          beforeGoalCents: state.goal.reservedCents,
          afterGoalCents: state.goal.reservedCents,
          reserveCents: state.reserve.amountCents,
          operationKind: proposal.kind,
          counterpartyLabel: proposal.preview?.recipientLabel,
          note: "Operación cancelada por ti. No se movió dinero.",
        },
        auditLog: [
          {
            id: `evt-rejected-${Date.now()}`,
            scenario: state.scenario,
            timestampLabel:
              state.dataSourceMode === "belo_live"
                ? "Ahora · Belo MCP"
                : "Ahora · Demo",
            kind: "proposal_rejected",
            summary: "Propuesta cancelada sin movimiento de fondos.",
          },
          ...state.auditLog,
        ],
      };
    }

    case "SIMULATE_PROPOSAL_OUTCOME": {
      const proposal = state.activeProposal;
      if (!proposal || proposal.status !== "pendingApproval") {
        return state;
      }
      return {
        ...state,
        activeProposal: {
          ...proposal,
          status: action.outcome,
        },
        lastReceipt: {
          proposalId: proposal.id,
          referenceId:
            action.outcome === "uncertain"
              ? "DEMO-INCIERTO"
              : "DEMO-FALLIDO",
          status: action.outcome,
          amountCents: proposal.amountCents,
          timestampLabel:
            action.outcome === "uncertain"
              ? "Verificación pendiente"
              : "Ejecución simulada fallida",
          beforeOperatingCents: state.operatingBalanceCents,
          afterOperatingCents: state.operatingBalanceCents,
          beforeGoalCents: state.goal.reservedCents,
          afterGoalCents: state.goal.reservedCents,
          reserveCents: state.reserve.amountCents,
          note:
            action.outcome === "uncertain"
              ? "Resultado no confirmado; revisar estado antes de reintentar."
              : "Fallo simulado; no se modificaron los saldos.",
        },
      };
    }

    case "RUN_GOAL_SEARCH": {
      const nextMode = action.mode ?? "found";
      return {
        ...state,
        searchStatus: nextMode,
        goal: {
          ...state.goal,
          lastSearchLabel:
            nextMode === "no_changes"
              ? "Última revisión: recién · Sin novedades"
              : "Última revisión: recién · 1 compatible (O-02)",
        },
        auditLog: [
          {
            id: `evt-search-${Date.now()}`,
            scenario: state.scenario,
            timestampLabel: "Ahora · Búsqueda demo",
            kind: "search_executed",
            summary:
              nextMode === "no_changes"
                ? "Búsqueda demo ejecutada sin nuevas ofertas materiales."
                : "Búsqueda demo ejecutada: 1 oferta compatible (O-02) y 5 descartadas.",
          },
          ...state.auditLog,
        ],
      };
    }

    case "TOGGLE_GOAL_SEARCH_PAUSE": {
      const nextPaused = state.goal.searchState === "active";
      const updatedGoal: Goal = {
        ...state.goal,
        searchState: nextPaused ? "paused" : "active",
        nextSearchLabel: nextPaused
          ? "Seguimiento pausado"
          : "Próxima búsqueda: esta noche",
      };
      return {
        ...state,
        goal: updatedGoal,
        goals: upsertGoalInList(state.goals, updatedGoal),
        preferences: {
          ...state.preferences,
          followUpPaused: nextPaused,
        },
      };
    }

    case "UPDATE_GOAL_INTENT": {
      const updatedGoal: Goal = {
        ...state.goal,
        ...action.patch,
        searchState: "active",
        nextSearchLabel: "Próxima búsqueda: esta noche",
      };
      return {
        ...state,
        goal: updatedGoal,
        goals: upsertGoalInList(state.goals, updatedGoal),
      };
    }

    case "CREATE_GOAL": {
      const cleanTitle = action.title.trim() || "Nuevo objetivo";
      const targetCents = Math.max(100, action.targetCents);
      const ceilingCents = Math.max(
        targetCents,
        action.ceilingCents ?? Math.round(targetCents * 1.15)
      );
      const deadlineMonths = Math.max(1, action.deadlineMonths);
      const newGoal: Goal = {
        id: `goal-${Date.now()}`,
        title: cleanTitle,
        category: action.category,
        reservedCents: 0,
        targetCents,
        ceilingCents,
        deadlineMonths,
        searchState: "active",
        specsSummary:
          action.specsSummary?.trim() ||
          (action.category === "emergency"
            ? "Colchón de liquidez protegida"
            : action.category === "travel"
              ? "Presupuesto estimado de viaje"
              : action.category === "savings"
                ? "Ahorro planificado"
                : "Especificaciones por definir"),
        brand: action.brand?.trim() || "",
        brandStrict: Boolean(action.brand?.trim()),
        condition: "Nueva",
        market: "LATAM",
        warranty: "Garantía verificada",
        useCase: "Personal",
        cadenceLabel:
          state.dataSourceMode === "belo_live"
            ? "Revisión bajo demanda"
            : "Cada noche (23:00 ART · demo)",
        lastSearchLabel: "Creada ahora",
        nextSearchLabel:
          action.category === "purchase"
            ? "Lista para buscar alternativas"
            : "Planificación activa",
      };
      return {
        ...state,
        goal: newGoal,
        goals: [newGoal, ...state.goals],
      };
    }

    case "SELECT_ACTIVE_GOAL": {
      const found = state.goals.find((g) => g.id === action.goalId);
      if (!found) return state;
      return {
        ...state,
        goal: found,
      };
    }

    case "ARCHIVE_GOAL": {
      const nextGoals = state.goals.map((g) =>
        g.id === action.goalId
          ? { ...g, searchState: "archived" as const, nextSearchLabel: "Archivada" }
          : g
      );
      const nextActive =
        nextGoals.find((g) => g.searchState !== "archived") ??
        nextGoals[0] ??
        state.goal;
      return {
        ...state,
        goal: nextActive,
        goals: nextGoals,
      };
    }

    case "DELETE_GOAL": {
      const nextGoals = state.goals.filter((g) => g.id !== action.goalId);
      const nextActive =
        nextGoals.find((g) => g.searchState !== "archived") ??
        nextGoals[0] ??
        state.goal;
      return {
        ...state,
        goal: nextActive,
        goals: nextGoals,
      };
    }

    case "SET_LIVE_PROPOSAL": {
      return {
        ...state,
        activeProposal: action.proposal,
      };
    }

    case "ADD_USER_COMMITMENT": {
      const cleanTitle = action.title.trim();
      if (!cleanTitle || action.amountCents <= 0) return state;
      const newCom: Commitment = {
        id: action.id ?? `com-user-${Date.now()}`,
        title: cleanTitle,
        subtitle:
          action.kind === "essential"
            ? "Registrado por ti · Esencial"
            : "Registrado por ti · Flexible",
        amountCents: action.amountCents,
        kind: action.kind,
        status: "upcoming",
        iconKey: action.kind === "essential" ? "home" : "repeat",
        renewalLabel: "Próximo vencimiento",
        inferred: false,
      };
      return {
        ...state,
        commitments: [...state.commitments, newCom],
      };
    }

    case "ADD_EXPECTED_INCOME": {
      const cleanClient = action.clientLabel.trim();
      if (!cleanClient || action.amountCents <= 0) return state;
      return {
        ...state,
        incomes: [
          ...state.incomes,
          {
            id: action.id ?? `inc-user-${Date.now()}`,
            clientLabel: cleanClient,
            amountCents: action.amountCents,
            status: "expected",
            dueLabel: action.dueLabel?.trim() || "Cobro previsto",
            declaredByUser: true,
          },
        ],
      };
    }

    case "UPDATE_COMMITMENT_STATUS": {
      const nextCommitments =
        action.status === "deleted"
          ? state.commitments.filter((c) => c.id !== action.id)
          : state.commitments.map((c) =>
              c.id === action.id
                ? {
                    ...c,
                    status: action.status as Commitment["status"],
                    renewalLabel:
                      action.status === "paid"
                        ? "Pagado y conciliado"
                        : "Cancelado",
                  }
                : c
            );
      return {
        ...state,
        commitments: nextCommitments,
        reconciliationSuggestions: (
          state.reconciliationSuggestions ?? []
        ).filter((r) => r.targetId !== action.id),
      };
    }

    case "UPDATE_INCOME_STATUS": {
      const nextIncomes =
        action.status === "deleted"
          ? state.incomes.filter((i) => i.id !== action.id)
          : state.incomes.map((i) =>
              i.id === action.id
                ? { ...i, status: "credited" as const, dueLabel: "Acreditado" }
                : i
            );
      return {
        ...state,
        incomes: nextIncomes,
        reconciliationSuggestions: (
          state.reconciliationSuggestions ?? []
        ).filter((r) => r.targetId !== action.id),
      };
    }

    case "SYNC_SAVED_OBLIGATIONS": {
      return {
        ...state,
        commitments: action.commitments,
        incomes: action.incomes,
      };
    }

    case "DISMISS_RECONCILIATION": {
      return {
        ...state,
        reconciliationSuggestions: (
          state.reconciliationSuggestions ?? []
        ).filter((r) => r.id !== action.matchId),
      };
    }

    case "RESOLVE_ANOMALY": {
      return {
        ...state,
        anomaly: {
          ...state.anomaly,
          resolution: action.resolution,
        },
        transactions: state.transactions.map((tx) =>
          tx.id === "tx-dup-30" || tx.flag === "possible_duplicate"
            ? {
                ...tx,
                stateLabel:
                  action.resolution === "legitimate"
                    ? "Legítimo"
                    : action.resolution === "unrecognized"
                      ? "En revisión"
                      : "Verificar",
              }
            : tx
        ),
        auditLog: [
          {
            id: `evt-anom-${Date.now()}`,
            scenario: state.scenario,
            timestampLabel: "Ahora · Demo",
            kind: "anomaly_resolved",
            summary:
              action.resolution === "legitimate"
                ? "Ambos cargos de US$\u00A030 confirmados como legítimos. Saldos sin cambios."
                : "Cargo marcado como no reconocido; revisión registrada sin débito ni devolución automática.",
          },
          ...state.auditLog,
        ],
      };
    }

    case "TOGGLE_ANOMALY_SECOND_PENDING": {
      return {
        ...state,
        anomaly: {
          ...state.anomaly,
          movements: state.anomaly.movements.map((m, idx) =>
            idx === 1
              ? {
                  ...m,
                  status: m.status === "posted" ? "pending" : "posted",
                }
              : m
          ),
        },
      };
    }

    case "MARK_NOTIFICATION_READ": {
      return {
        ...state,
        notifications: state.notifications.map((n) =>
          n.id === action.id ? { ...n, read: true } : n
        ),
      };
    }

    case "MARK_ALL_NOTIFICATIONS_READ": {
      return {
        ...state,
        notifications: state.notifications.map((n) => ({ ...n, read: true })),
      };
    }

    case "SET_PLAN_COMPARISON_VARIANT": {
      return {
        ...state,
        planComparisonVariant: action.variant,
      };
    }

    case "SEND_AGENT_MESSAGE": {
      const trimmed = action.text.trim();
      if (!trimmed) return state;

      const userMsg = {
        id: nextMsgUid("msg-u"),
        sender: "user" as const,
        text: trimmed,
        timestampLabel: "Ahora",
      };

      const lower = trimmed.toLowerCase();
      const availableCents = getAvailableCents(state);
      const availableDollars = Math.round(availableCents / 100);
      let nextProposal = state.activeProposal;
      let replyText =
        `Hoy tienes US$\u00A0${availableDollars} de saldo libre real sin tocar compromisos ni reserva. Puedes pedirme revisar tus saldos y rendimientos en Belo, proteger ARGt en USDT para tu meta, cotizar un pago por Pix o transferir a un contacto.`;
      let embeddedObject: AgentMessage["embeddedObject"] = undefined;

      if (
        lower.includes("saldo") ||
        lower.includes("rend") ||
        lower.includes("yield") ||
        lower.includes("cuánto") ||
        lower.includes("cuanto") ||
        lower.includes("balance")
      ) {
        replyText = `Tu saldo libre real es US$\u00A0${availableDollars} (descontando compromisos y reserva protegida de US$\u00A0${Math.round(state.reserve.amountCents / 100)}). ${getYieldSummaryLabel(state)}.`;
        embeddedObject = { kind: "balance_summary" };
      } else if (
        lower.includes("cbu_usd") ||
        lower.includes("ach") ||
        lower.includes("sepa")
      ) {
        const guardrailCheck = validateGuardrailsForOperation(state, {
          amountCents: availableCents,
          rail: lower.includes("ach")
            ? "ACH"
            : lower.includes("sepa")
              ? "SEPA"
              : "CBU_USD",
        });
        replyText =
          guardrailCheck.reason ??
          "Ese riel internacional no está soportado por el MCP de Belo.";
        embeddedObject = {
          kind: "guardrail_block",
          reason: replyText,
          maxSafeCents: guardrailCheck.maxSafeCents,
        };
      } else if (
        lower.includes("tarjeta") ||
        lower.includes("congelar") ||
        lower.includes("pausar tarjeta")
      ) {
        replyText =
          "Con el MCP actual de Belo no puedo congelar ni modificar tarjetas directamente. Lo que sí hago es vigilar tus movimientos reales, detectar posibles duplicados y bloquear pagos que rompan tu reserva.";
      } else if (
        lower.includes("alcanc") ||
        lower.includes("vault")
      ) {
        const vault = state.vaults[0];
        replyText = vault
          ? `Tu "${vault.name}" tiene US$\u00A0${Math.round(vault.balanceCents / 100)} y es de solo lectura en Belo MCP. Para seguir sumando a tu meta con plata real, te propongo pasar ARGt libres a USDT.`
          : "Las alcancías de Belo son de solo lectura vía MCP. Podemos proteger tu ahorro convirtiendo ARGt libres a USDT.";
        embeddedObject = { kind: "intent_summary" };
      } else if (
        lower.includes("swap") ||
        lower.includes("argt") ||
        lower.includes("usdt") ||
        lower.includes("proteger") ||
        lower.includes("dolar")
      ) {
        const requestedMatch = lower.match(/(\d+)/);
        const requestedUsd = requestedMatch
          ? Number(requestedMatch[1])
          : Math.min(availableDollars, 15);
        const requestedCents = Math.max(100, requestedUsd * 100);
        const check = validateGuardrailsForOperation(state, {
          amountCents: requestedCents,
          sourceCurrency: "ARGt",
        });

        if (!check.allowed) {
          replyText = `Frené esa conversión por seguridad: ${check.reason} Tu máximo seguro ahora es US$\u00A0${Math.round(check.maxSafeCents / 100)}.`;
          embeddedObject = {
            kind: "guardrail_block",
            reason: check.reason ?? "Supera tu saldo libre o tope.",
            maxSafeCents: check.maxSafeCents,
          };
          nextProposal = {
            id: `prop-swap-blk-${Date.now()}`,
            snapshotVersion: (state.activeProposal?.snapshotVersion ?? 0) + 1,
            goalId: state.goal.id,
            amountCents: requestedCents,
            status: "blocked",
            kind: "swap",
            reason: "Swap ARGt → USDT para proteger ahorro de meta.",
            blockReason: check.reason,
            preview: {
              sourceCurrency: "ARGt",
              sourceAmountLabel: `${(requestedUsd * 1200).toLocaleString("es-AR")} ARGt`,
              targetCurrency: "USDT",
              targetAmountLabel: `${requestedUsd} USDT`,
              rateLabel: "1 USDT = 1.200 ARGt",
              feeLabel: "Sin comisión de red",
            },
          };
        } else {
          const safeUsd = Math.round(requestedCents / 100);
          const propId = `prop-swap-${Date.now()}`;
          nextProposal = {
            id: propId,
            snapshotVersion: (state.activeProposal?.snapshotVersion ?? 0) + 1,
            goalId: state.goal.id,
            amountCents: requestedCents,
            status: "pendingApproval",
            kind: "swap",
            reason:
              "Proteger excedente en ARGt convirtiendo a USDT para tu meta sin tocar tu reserva.",
            preview: {
              sourceCurrency: "ARGt",
              sourceAmountLabel: `${(safeUsd * 1200).toLocaleString("es-AR")} ARGt`,
              targetCurrency: "USDT",
              targetAmountLabel: `${safeUsd} USDT`,
              rateLabel: "1 USDT = 1.200 ARGt",
              feeLabel: "Sin comisión de red",
              yieldBenefitLabel: "Pasa a rendir 5,4% anual en Belo",
            },
          };
          replyText = `Listo, coticé pasar ${safeUsd * 1200} ARGt a ${safeUsd} USDT para tu meta. Tu reserva protegida y gastos esenciales quedan cubiertos. Revísalo y confirma con 2FA de Belo.`;
          embeddedObject = { kind: "proposal_preview", proposalId: propId };
        }
      } else if (
        lower.includes("pix") ||
        lower.includes("transfer") ||
        lower.includes("pagar") ||
        lower.includes("belotag")
      ) {
        const isPix = lower.includes("pix");
        const safeUsd = Math.min(availableDollars, 20);
        const requestedCents = safeUsd * 100;
        const check = validateGuardrailsForOperation(state, {
          amountCents: requestedCents,
          sourceCurrency: "ARGt",
          rail: isPix ? "PIX" : "BELOTAG",
        });

        if (!check.allowed || safeUsd <= 0) {
          replyText = `No puedo preparar ese pago todavía: ${check.reason ?? "sin saldo libre disponible"}.`;
          embeddedObject = {
            kind: "guardrail_block",
            reason: check.reason ?? "Saldo libre insuficiente.",
            maxSafeCents: check.maxSafeCents,
          };
        } else {
          const propId = `prop-${isPix ? "pix" : "trf"}-${Date.now()}`;
          nextProposal = {
            id: propId,
            snapshotVersion: (state.activeProposal?.snapshotVersion ?? 0) + 1,
            goalId: state.goal.id,
            amountCents: requestedCents,
            status: "pendingApproval",
            kind: isPix ? "pix_payout" : "transfer",
            reason: isPix
              ? "Pago internacional en BRL vía Pix desde tu saldo libre."
              : "Transferencia interna belo → belo sin comisión.",
            preview: isPix
              ? {
                  sourceCurrency: "ARGt",
                  sourceAmountLabel: `${(safeUsd * 1200).toLocaleString("es-AR")} ARGt`,
                  targetCurrency: "BRL",
                  targetAmountLabel: `${(safeUsd * 5.7).toFixed(2).replace(".", ",")} BRL`,
                  rateLabel: "Cotización Pix en vivo",
                  feeLabel: "Incluida en cotización",
                  recipientLabel: "Comercio Brasil · Pix verificado",
                  recipientRail: "PIX",
                }
              : {
                  sourceCurrency: "ARGt",
                  sourceAmountLabel: `${(safeUsd * 1200).toLocaleString("es-AR")} ARGt`,
                  targetCurrency: "ARGt",
                  targetAmountLabel: `${(safeUsd * 1200).toLocaleString("es-AR")} ARGt`,
                  feeLabel: "Sin comisión (belo → belo)",
                  recipientLabel: "@proveedor.belo",
                  recipientRail: "BELOTAG",
                },
          };
          replyText = isPix
            ? `Encontré al titular Pix y coticé el pago en BRL usando tus ARGt libres (sin tocar tus USDT que rinden 5,4%). Revísalo antes de aprobar por 2FA.`
            : `Preparé la transferencia sin comisión hacia @proveedor.belo usando tu saldo libre. Ábrela para revisar y autorizar con 2FA.`;
          embeddedObject = { kind: "proposal_preview", proposalId: propId };
        }
      } else if (
        lower.includes("regla") ||
        lower.includes("guardrail") ||
        lower.includes("límite") ||
        lower.includes("limite")
      ) {
        replyText = `Tus reglas activas: tope de US$\u00A0${Math.round(state.guardrails.maxPerOperationCents / 100)} por operación, reserva intocable de US$\u00A0${Math.round(state.guardrails.minProtectedReserveCents / 100)}, monedas protegidas (${state.guardrails.protectedCurrencies.join(", ")}) y aprobación obligatoria por 2FA en Belo.`;
      } else if (
        lower.includes("quiero comprar") ||
        lower.includes("nueva meta") ||
        lower.includes("crear una meta") ||
        lower.includes("quiero ahorrar") ||
        lower.includes("quiero un viaje") ||
        lower.includes("irme de viaje")
      ) {
        const usdMatch = lower.match(/(?:us\$|usd|\$)\s*(\d+)/i) ?? lower.match(/(\d{3,5})/);
        const monthMatch = lower.match(/(\d+)\s*mes/);
        const isTravel = lower.includes("viaje");

        if (!usdMatch || !monthMatch) {
          replyText = isTravel
            ? `¡Vamos a armarlo bien! Antes de guardar tu meta de viaje y para darte un plan realista con tus US$\u00A0${availableDollars} libres: ¿a qué destino quieres ir y qué presupuesto y plazo en meses estimas (ej. US$\u00A0600 en 5 meses)?`
            : `¡Buenísimo! Para no crear una meta ambigua y buscarte alternativas reales: ¿qué especificaciones o uso necesitas (ej. 16 GB RAM para programar) y en qué presupuesto y plazo en meses pensabas (ej. US$\u00A0800 en 4 meses)?`;
        } else {
          const targetDollars = Math.max(50, Number(usdMatch[1]));
          const months = Math.max(1, Number(monthMatch[1]));
          const targetCents = targetDollars * 100;
          const draft: GoalDraftProposal = {
            id: `draft-demo-${Date.now()}`,
            mode: "create",
            title: isTravel ? "Viaje planificado" : "Compra planificada",
            category: isTravel ? "travel" : "purchase",
            targetCents,
            ceilingCents: Math.round(targetCents * 1.15),
            deadlineMonths: months,
            specsSummary: trimmed,
            summaryNote: `Esfuerzo estimado: ${formatMoney(Math.ceil(targetCents / months))}/mes sin tocar tu reserva.`,
          };
          replyText =
            "Armé el borrador estructurado de tu meta aquí abajo. Revísalo y confírmalo para guardarlo.";
          embeddedObject = { kind: "goal_draft_preview", draft };
        }
      } else if (
        lower.includes("pospon") ||
        lower.includes("cambiar plazo") ||
        lower.includes("bajar presupuesto")
      ) {
        const monthMatch = lower.match(/(\d+)\s*mes/);
        const nextMonths = monthMatch
          ? Math.max(1, Number(monthMatch[1]))
          : state.goal.deadlineMonths + 1;
        const draft: GoalDraftProposal = {
          id: `draft-upd-demo-${Date.now()}`,
          mode: "update",
          goalId: state.goal.id,
          title: state.goal.title,
          category: state.goal.category ?? "purchase",
          targetCents: state.goal.targetCents,
          ceilingCents: state.goal.ceilingCents,
          deadlineMonths: nextMonths,
          brand: state.goal.brand,
          brandStrict: state.goal.brandStrict,
          specsSummary: state.goal.specsSummary,
          summaryNote: `El ritmo baja a ${formatMoney(Math.ceil(Math.max(0, state.goal.targetCents - state.goal.reservedCents) / nextMonths))}/mes.`,
        };
        replyText = `Preparé el ajuste de plazo para «${state.goal.title}». Confírmalo en la tarjeta si estás de acuerdo.`;
        embeddedObject = {
          kind: "goal_update_preview",
          draft,
          previousTitle: state.goal.title,
          previousTargetCents: state.goal.targetCents,
          previousDeadlineMonths: state.goal.deadlineMonths,
        };
      } else if (
        lower.includes("laptop") ||
        lower.includes("lenovo") ||
        lower.includes("meta")
      ) {
        replyText =
          "Tu meta sigue activa: laptop Lenovo (16 GB RAM, 512 GB SSD), objetivo US$\u00A0850, máximo US$\u00A01.000 y fondo de US$\u00A0" +
          `${Math.round(state.goal.reservedCents / 100)} leído desde tu alcancía.`;
        embeddedObject = { kind: "intent_summary" };
      } else if (
        lower.includes("retras") ||
        lower.includes("cliente") ||
        lower.includes("cobro")
      ) {
        replyText =
          "El cobro de Cliente A (US$\u00A0600) figura pendiente y no se suma al disponible. Tus obligaciones esenciales (US$\u00A0350) y reserva (US$\u00A0100) están cubiertas.";
        embeddedObject = { kind: "plan_preview" };
      } else if (lower.includes("oferta") || lower.includes("precio")) {
        replyText =
          "Encontré una Laptop Lenovo en Comercio demo B por US$\u00A0799. Revisa su brecha financiera en la hoja de detalle.";
        embeddedObject = { kind: "offer_preview", offerId: "O-02" };
      } else if (
        lower === "sí" ||
        lower === "si" ||
        lower.includes("autorizar") ||
        lower.includes("aportar")
      ) {
        replyText =
          "Por seguridad, ninguna operación de dinero se autoriza por texto libre. Abre la hoja estructurada para revisar y confirmar con 2FA de Belo.";
        if (state.activeProposal) {
          embeddedObject = {
            kind: "proposal_preview",
            proposalId: state.activeProposal.id,
          };
        }
      }

      const agentMsg = {
        id: nextMsgUid("msg-a"),
        sender: "agent" as const,
        text: replyText,
        timestampLabel: "Ahora",
        embeddedObject,
      };

      return {
        ...state,
        activeProposal: nextProposal,
        agentMessages: [...state.agentMessages, userMsg, agentMsg],
      };
    }

    case "UPDATE_PREFERENCES": {
      return {
        ...state,
        preferences: {
          ...state.preferences,
          ...action.patch,
        },
      };
    }

    case "HYDRATE_LIVE_CONTEXT": {
      const { payload } = action;
      const primaryVault = payload.vaults[0];
      const baseGoal = payload.goalOverride ?? state.goal;
      const hydratedPrimaryGoal: Goal = primaryVault
        ? {
            ...baseGoal,
            reservedCents: primaryVault.balanceCents,
          }
        : {
            ...baseGoal,
            reservedCents: 0,
          };

      const serverGoals = payload.goals;
      let nextGoals: Goal[];
      if (serverGoals && serverGoals.length > 0) {
        const serverIds = new Set(serverGoals.map((g) => g.id));
        const unsyncedLocalGoals = state.goals.filter(
          (localGoal) => !serverIds.has(localGoal.id)
        );
        const merged = [...unsyncedLocalGoals, ...serverGoals];
        nextGoals = merged.map((g, idx) =>
          idx === 0 && primaryVault
            ? { ...g, reservedCents: primaryVault.balanceCents }
            : g
        );
      } else if (payload.goalOverride) {
        nextGoals = upsertGoalInList(state.goals, hydratedPrimaryGoal);
      } else {
        nextGoals = state.goals.map((g, idx) =>
          idx === 0 && primaryVault
            ? { ...g, reservedCents: primaryVault.balanceCents }
            : g
        );
      }
      const nextPrimary =
        nextGoals.find((g) => g.searchState !== "archived") ??
        hydratedPrimaryGoal;

      const serverCommitments = payload.commitments;
      let nextCommitments = state.commitments;
      if (serverCommitments) {
        const sComIds = new Set(serverCommitments.map((c) => c.id));
        const unsyncedLocalCom = state.commitments.filter(
          (c) => !sComIds.has(c.id)
        );
        nextCommitments = [...serverCommitments, ...unsyncedLocalCom];
      }

      const serverIncomes = payload.incomes;
      let nextIncomes = state.incomes;
      if (serverIncomes) {
        const sIncIds = new Set(serverIncomes.map((i) => i.id));
        const unsyncedLocalInc = state.incomes.filter(
          (i) => !sIncIds.has(i.id)
        );
        nextIncomes = [...serverIncomes, ...unsyncedLocalInc];
      }

      return {
        ...state,
        userName: payload.userName?.trim() || state.userName,
        dataSourceMode: "belo_live",
        dataHealth: "ready",
        operatingBalanceCents: payload.operatingBalanceCents,
        currencyBalances: payload.currencyBalances,
        vaults: payload.vaults,
        transactions: payload.transactions,
        offers: payload.offers ?? [],
        searchStatus:
          payload.offers && payload.offers.length > 0 ? "found" : state.searchStatus,
        commitments: nextCommitments,
        incomes: nextIncomes,
        reconciliationSuggestions:
          payload.reconciliationSuggestions ?? state.reconciliationSuggestions,
        anomaly: payload.anomaly ?? {
          id: "anom-live-none",
          title: "Sin cargos duplicados",
          merchant: "Belo",
          amountCents: 0,
          reason: "Movimientos verificados desde Belo MCP.",
          resolution: "legitimate",
          movements: [],
        },
        activeProposal:
          payload.activeProposal !== undefined
            ? payload.activeProposal
            : state.activeProposal,
        goal: nextPrimary,
        goals: nextGoals,
        lastUpdatedLabel: "Ahora · Conectado en vivo a Belo MCP",
      };
    }

    case "SET_LIVE_SYNC_ERROR": {
      return {
        ...state,
        dataHealth: "error",
        lastUpdatedLabel: action.message,
      };
    }

    case "APPEND_USER_MESSAGE": {
      const trimmed = action.text.trim();
      if (!trimmed) return state;
      return {
        ...state,
        agentMessages: [
          ...state.agentMessages,
          {
            id: `msg-u-${Date.now()}`,
            sender: "user",
            text: trimmed,
            timestampLabel: "Ahora",
          },
        ],
      };
    }

    case "RECEIVE_LIVE_AGENT_REPLY": {
      const { response } = action;
      const nextGuardrails = response.guardrailPatch
        ? { ...state.guardrails, ...response.guardrailPatch }
        : state.guardrails;
      const nextReserveCents =
        response.guardrailPatch?.minProtectedReserveCents !== undefined
          ? response.guardrailPatch.minProtectedReserveCents
          : state.reserve.amountCents;

      const ctx = response.updatedContext;
      const enrichedEmbedded =
        response.embeddedObject?.kind === "proposal_preview" &&
        response.activeProposal
          ? {
              ...response.embeddedObject,
              proposalSnapshot: response.activeProposal,
            }
          : response.embeddedObject;

      const agentMsg: AgentMessage = {
        id: `msg-a-${Date.now()}`,
        sender: "agent",
        text: response.replyText,
        timestampLabel: "Ahora · Belo MCP",
        blocks: response.blocks,
        embeddedObject: enrichedEmbedded,
      };

      return {
        ...state,
        userName:
          response.userNameUpdated?.trim() ||
          (ctx ? ctx.userName?.trim() || "" : state.userName),
        dataHealth: ctx ? "ready" : state.dataHealth,
        operatingBalanceCents:
          ctx?.operatingBalanceCents ?? state.operatingBalanceCents,
        currencyBalances: ctx?.currencyBalances ?? state.currencyBalances,
        vaults: ctx?.vaults ?? state.vaults,
        transactions: ctx?.transactions ?? state.transactions,
        offers: ctx?.offers ?? state.offers,
        goal: ctx?.goalOverride ?? state.goal,
        goals: ctx?.goals?.length
          ? ctx.goals
          : ctx?.goalOverride
            ? upsertGoalInList(state.goals, ctx.goalOverride)
            : state.goals,
        guardrails: nextGuardrails,
        reserve: {
          ...state.reserve,
          amountCents: nextReserveCents,
        },
        activeProposal:
          response.activeProposal !== undefined
            ? response.activeProposal
            : state.activeProposal,
        agentMessages: [...state.agentMessages, agentMsg],
      };
    }

    case "APPEND_GOAL_USER_MESSAGE": {
      const trimmed = action.text.trim();
      if (!trimmed) return state;
      const existingThread = state.goalThreads[action.goalId] ?? [];
      return {
        ...state,
        goalThreads: {
          ...state.goalThreads,
          [action.goalId]: [
            ...existingThread,
            {
              id: `gmsg-u-${Date.now()}`,
              sender: "user",
              text: trimmed,
              timestampLabel: "Ahora",
            },
          ],
        },
      };
    }

    case "RECEIVE_GOAL_AGENT_REPLY": {
      const { goalId, response } = action;
      const ctx = response.updatedContext;
      const enrichedEmbedded =
        response.embeddedObject?.kind === "proposal_preview" &&
        response.activeProposal
          ? {
              ...response.embeddedObject,
              proposalSnapshot: response.activeProposal,
            }
          : response.embeddedObject;

      const existingThread = state.goalThreads[goalId] ?? [];
      const agentMsg: AgentMessage = {
        id: `gmsg-a-${Date.now()}`,
        sender: "agent",
        text: response.replyText,
        timestampLabel: "Ahora · Belo MCP",
        blocks: response.blocks,
        embeddedObject: enrichedEmbedded,
      };

      return {
        ...state,
        userName:
          response.userNameUpdated?.trim() ||
          (ctx ? ctx.userName?.trim() || "" : state.userName),
        dataHealth: ctx ? "ready" : state.dataHealth,
        operatingBalanceCents:
          ctx?.operatingBalanceCents ?? state.operatingBalanceCents,
        currencyBalances: ctx?.currencyBalances ?? state.currencyBalances,
        vaults: ctx?.vaults ?? state.vaults,
        transactions: ctx?.transactions ?? state.transactions,
        offers: ctx?.offers ?? state.offers,
        activeProposal:
          response.activeProposal !== undefined
            ? response.activeProposal
            : state.activeProposal,
        goalThreads: {
          ...state.goalThreads,
          [goalId]: [...existingThread, agentMsg],
        },
      };
    }

    case "SEND_GOAL_DEMO_MESSAGE": {
      const trimmed = action.text.trim();
      if (!trimmed) return state;
      const targetGoal =
        state.goals.find((g) => g.id === action.goalId) ?? state.goal;
      const existingThread = state.goalThreads[action.goalId] ?? [];
      const lower = trimmed.toLowerCase();
      const remaining = Math.max(
        0,
        targetGoal.targetCents - targetGoal.reservedCents
      );
      const pace = Math.ceil(
        remaining / Math.max(1, targetGoal.deadlineMonths)
      );
      const avail = getAvailableCents(state);

      let replyText = `Para «${targetGoal.title}» faltan ${formatMoney(remaining)} (${formatMoney(pace)}/mes en ${targetGoal.deadlineMonths} meses). Tu saldo libre hoy es ${formatMoney(avail)} sin tocar reservas.`;
      let embeddedObject: AgentMessage["embeddedObject"] = undefined;

      if (
        lower.includes("pospon") ||
        lower.includes("mes") ||
        lower.includes("plazo")
      ) {
        const mMatch = lower.match(/(\d+)/);
        const nextMonths = mMatch
          ? Math.max(1, Number(mMatch[1]))
          : targetGoal.deadlineMonths + 1;
        const draft: GoalDraftProposal = {
          id: `gdraft-upd-${Date.now()}`,
          mode: "update",
          goalId: targetGoal.id,
          title: targetGoal.title,
          category: targetGoal.category ?? "purchase",
          targetCents: targetGoal.targetCents,
          ceilingCents: targetGoal.ceilingCents,
          deadlineMonths: nextMonths,
          brand: targetGoal.brand,
          brandStrict: targetGoal.brandStrict,
          specsSummary: targetGoal.specsSummary,
          summaryNote: `Tu cuota mensual sugerida pasa a ${formatMoney(Math.ceil(remaining / nextMonths))}/mes.`,
        };
        replyText =
          "Preparé el cambio de plazo para tu meta. Revísalo aquí abajo y aplícalo si te cierra.";
        embeddedObject = {
          kind: "goal_update_preview",
          draft,
          previousTitle: targetGoal.title,
          previousTargetCents: targetGoal.targetCents,
          previousDeadlineMonths: targetGoal.deadlineMonths,
        };
      } else if (lower.includes("archiv") || lower.includes("no quiero seguir")) {
        const draft: GoalDraftProposal = {
          id: `gdraft-arch-${Date.now()}`,
          mode: "archive",
          goalId: targetGoal.id,
          title: targetGoal.title,
          category: targetGoal.category ?? "purchase",
          targetCents: targetGoal.targetCents,
          ceilingCents: targetGoal.ceilingCents,
          deadlineMonths: targetGoal.deadlineMonths,
          specsSummary: targetGoal.specsSummary,
          summaryNote:
            "Se retirará de tus metas activas sin mover dinero de Belo.",
        };
        replyText = "Confirma en la tarjeta si deseas archivar esta meta.";
        embeddedObject = {
          kind: "goal_update_preview",
          draft,
          previousTitle: targetGoal.title,
        };
      }

      return {
        ...state,
        goalThreads: {
          ...state.goalThreads,
          [action.goalId]: [
            ...existingThread,
            {
              id: `gmsg-u-${Date.now()}`,
              sender: "user",
              text: trimmed,
              timestampLabel: "Ahora",
            },
            {
              id: `gmsg-a-${Date.now() + 1}`,
              sender: "agent",
              text: replyText,
              timestampLabel: "Ahora · Demo",
              embeddedObject,
            },
          ],
        },
      };
    }

    case "APPLY_GOAL_DRAFT": {
      const { draft, messageId, goalThreadId } = action;
      const existing = draft.goalId
        ? state.goals.find((g) => g.id === draft.goalId)
        : undefined;
      const built = buildGoalFromDraft(draft, existing, state.dataSourceMode);
      const nextGoals = upsertGoalInList(state.goals, built);
      const nextPrimary =
        built.searchState !== "archived"
          ? built
          : nextGoals.find((g) => g.searchState !== "archived") ?? built;

      const updatedAgentMessages = markDraftAppliedInMessages(
        state.agentMessages,
        draft.id,
        goalThreadId ? undefined : messageId
      );
      const updatedGoalThreads = goalThreadId
        ? {
            ...state.goalThreads,
            [goalThreadId]: markDraftAppliedInMessages(
              state.goalThreads[goalThreadId] ?? [],
              draft.id,
              messageId
            ),
          }
        : state.goalThreads;

      return {
        ...state,
        goal: nextPrimary,
        goals: nextGoals,
        agentMessages: updatedAgentMessages,
        goalThreads: updatedGoalThreads,
      };
    }

    case "SYNC_SAVED_GOALS": {
      const nextActive =
        action.activeGoal ??
        action.goals.find((g) => g.searchState !== "archived") ??
        state.goal;
      return {
        ...state,
        goal: nextActive,
        goals: action.goals,
      };
    }

    case "APPLY_LIVE_VERIFY_RESULT": {
      const { result } = action;
      const currentProposal = state.activeProposal;
      const nextProposal =
        currentProposal && currentProposal.id === result.proposalId
          ? {
              ...currentProposal,
              status: result.status,
              referenceId: result.referenceId ?? currentProposal.referenceId,
            }
          : currentProposal;

      if (result.status === "confirmed") {
        const nextOperating =
          result.updatedBalances?.operatingBalanceCents ??
          state.operatingBalanceCents;
        const nextGoalReserved =
          result.receipt?.afterGoalCents ?? state.goal.reservedCents;
        const nextAvailable = getAvailableCents({
          ...state,
          operatingBalanceCents: nextOperating,
        });

        const syncedMsgs = nextProposal
          ? appendProposalOutcomeMessage(
              syncProposalCardInMessages(state.agentMessages, nextProposal),
              nextProposal,
              nextAvailable,
              state.dataSourceMode
            )
          : state.agentMessages;

        const refId = result.referenceId ?? nextProposal?.beloTxId ?? `tx-${Date.now()}`;
        const alreadyInTx = state.transactions.some((tx) => tx.id === refId);
        let nextTransactions = state.transactions;
        if (!alreadyInTx && nextProposal) {
          const dst = nextProposal.preview?.recipientLabel;
          const srcAmt = nextProposal.preview?.sourceAmountLabel;
          const dstAmt = nextProposal.preview?.targetAmountLabel;
          const newTx: TransactionItem = {
            id: refId,
            title:
              nextProposal.kind === "transfer"
                ? `Envío a ${dst ?? "contacto Belo"}`
                : nextProposal.kind === "pix_payout"
                  ? `Pago Pix · ${dst ?? "Brasil"}`
                  : `Swap ${srcAmt ?? ""}${dstAmt ? ` → ${dstAmt}` : ""}`,
            subtitle: `${srcAmt ?? formatMoney(nextProposal.amountCents)} · Confirmado con 2FA`,
            amountCents: nextProposal.amountCents,
            dateLabel: "Ahora",
            cardLast4: "BELO",
            status: "posted",
            alreadyAccountedInBalance: true,
            currency: nextProposal.preview?.sourceCurrency,
            receiptNote: `Ref: ${formatShortReference(refId)}`,
          };
          nextTransactions = [newTx, ...state.transactions];
        }

        return {
          ...state,
          dataHealth: "ready",
          operatingBalanceCents: nextOperating,
          currencyBalances:
            result.updatedBalances?.currencyBalances ?? state.currencyBalances,
          transactions: nextTransactions,
          goal: {
            ...state.goal,
            reservedCents: nextGoalReserved,
          },
          goals:
            state.goals.length > 0
              ? upsertGoalInList(state.goals, {
                  ...state.goal,
                  reservedCents: nextGoalReserved,
                })
              : state.goals,
          activeProposal: nextProposal,
          agentMessages: syncedMsgs,
          lastReceipt: result.receipt ?? state.lastReceipt,
          lastUpdatedLabel: "Ahora · Operación verificada en Belo",
          auditLog: [
            {
              id: `evt-live-ok-${Date.now()}`,
              scenario: state.scenario,
              timestampLabel: "Ahora · 2FA Belo",
              kind: "proposal_confirmed",
              summary: result.message,
            },
            ...state.auditLog,
          ],
        };
      }

      const syncedNonConfirmedMsgs = nextProposal
        ? appendProposalOutcomeMessage(
            syncProposalCardInMessages(state.agentMessages, nextProposal),
            nextProposal,
            getAvailableCents(state),
            state.dataSourceMode
          )
        : state.agentMessages;

      return {
        ...state,
        activeProposal: nextProposal,
        agentMessages: syncedNonConfirmedMsgs,
        lastReceipt:
          result.status === "failed" ||
          result.status === "rejected" ||
          result.status === "uncertain"
            ? {
                proposalId: result.proposalId,
                referenceId: result.referenceId ?? "BELO-VERIFICACION",
                status: result.status,
                amountCents: currentProposal?.amountCents ?? 0,
                timestampLabel: "Ahora · Verificación Belo",
                beforeOperatingCents: state.operatingBalanceCents,
                afterOperatingCents: state.operatingBalanceCents,
                beforeGoalCents: state.goal.reservedCents,
                afterGoalCents: state.goal.reservedCents,
                reserveCents: state.reserve.amountCents,
                operationKind: currentProposal?.kind,
                counterpartyLabel: currentProposal?.preview?.recipientLabel,
                note: result.message,
              }
            : state.lastReceipt,
      };
    }

    case "APPLY_GOAL_HUNT_RESULT": {
      const { payload } = action;
      return {
        ...state,
        goal: payload.goal,
        goals: upsertGoalInList(state.goals, payload.goal),
        offers: payload.offers,
        searchStatus: payload.compatibleOffer ? "found" : "no_changes",
        auditLog: [
          {
            id: `evt-hunt-${Date.now()}`,
            scenario: state.scenario,
            timestampLabel: "Ahora · Goal Hunter",
            kind: "search_executed",
            summary: payload.summary,
          },
          ...state.auditLog,
        ],
      };
    }

    default:
      return state;
  }
}
