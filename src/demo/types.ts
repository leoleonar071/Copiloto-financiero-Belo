import { MerchantBrand } from "./merchants";

/**
 * CardOps 3.0 — Complete Demo Financial Domain Types (S-01..S-20)
 * All monetary amounts are stored as integer cents (e.g. 3500 = US$ 35).
 */

export type ScenarioId = "A" | "B" | "C" | "D" | "E";

export type DataSourceMode = "demo" | "belo_live";

export type BeloCurrency = "ARGt" | "USDT" | "USDC" | "BRL" | "USD" | string;

export interface CurrencyBalance {
  currency: BeloCurrency;
  displayAmountLabel: string;
  usdEquivalentCents: number;
  yieldRatePercent: number;
  yieldTodayCents: number;
  yieldMonthCents: number;
  yieldTotalCents: number;
}

export interface VaultSummary {
  id: string;
  name: string;
  currency: BeloCurrency;
  balanceCents: number;
  targetCents: number;
  yieldRatePercent: number;
  readOnly: true;
}

export type BeloRail = "BELOTAG" | "CVU_ARS" | "PIX" | "CRYPTO";

export interface AgentGuardrails {
  maxPerOperationCents: number;
  minProtectedReserveCents: number;
  protectedCurrencies: BeloCurrency[];
  blockWhenIncomeLate: boolean;
  allowedRails: BeloRail[];
}

export type IncomeStatus = "expected" | "late" | "credited";

export interface ExpectedIncome {
  id: string;
  clientLabel: string;
  amountCents: number;
  status: IncomeStatus;
  dueLabel: string;
  declaredByUser: boolean;
}

export type CommitmentKind = "essential" | "flexible";
export type CommitmentStatus = "upcoming" | "paid" | "cancelled";
export type RecurringClassification = "essential" | "flexible" | "undecided";

export interface ReconciliationSuggestion {
  id: string;
  kind: "commitment_paid" | "income_credited";
  targetId: string;
  targetTitle: string;
  targetAmountCents: number;
  transactionId: string;
  transactionTitle: string;
  transactionAmountCents: number;
  transactionDateLabel: string;
  reason: string;
}

export interface Commitment {
  id: string;
  title: string;
  subtitle: string;
  amountCents: number;
  kind: CommitmentKind;
  status: CommitmentStatus;
  iconKey: "laptop" | "wifi" | "home" | "repeat";
  merchant?: MerchantBrand;
  renewalLabel?: string;
  inferred: boolean;
}

export interface Reserve {
  id: string;
  title: string;
  subtitle: string;
  amountCents: number;
  protected: boolean;
}

export type GoalSearchState =
  | "active"
  | "paused"
  | "completed"
  | "draft"
  | "archived";

export type GoalCategory = "purchase" | "travel" | "emergency" | "savings";

export interface Goal {
  id: string;
  title: string;
  category?: GoalCategory;
  reservedCents: number;
  targetCents: number;
  ceilingCents: number;
  deadlineMonths: number;
  searchState: GoalSearchState;
  specsSummary: string;
  brand: string;
  brandStrict: boolean;
  condition: string;
  market: string;
  warranty: string;
  useCase: string;
  cadenceLabel: string;
  lastSearchLabel: string;
  nextSearchLabel: string;
}

export type OfferValidity =
  | "compatible"
  | "incompatible"
  | "over_ceiling"
  | "incomplete_cost"
  | "expired";

export interface Offer {
  id: string;
  title: string;
  specsLabel: string;
  merchantLabel: string;
  totalCents: number | null;
  validity: OfferValidity;
  discardReason?: string;
  conditionNote: string;
  inStock: boolean;
  foundAtLabel: string;
  sourceUrl?: string;
  priceNativeLabel?: string;
  searchSource?: "serper_live" | "browser_verified" | "catalog";
}

export interface GoalDraftProposal {
  id: string;
  mode: "create" | "update" | "archive";
  goalId?: string;
  title: string;
  category: GoalCategory;
  targetCents: number;
  ceilingCents: number;
  deadlineMonths: number;
  brand?: string;
  brandStrict?: boolean;
  specsSummary: string;
  market?: string;
  summaryNote?: string;
}

export type TransactionStatus = "posted" | "pending" | "reviewed";

export interface TransactionItem {
  id: string;
  title: string;
  subtitle: string;
  amountCents: number;
  dateLabel: string;
  cardLast4: string;
  status: TransactionStatus;
  flag?: "possible_duplicate" | "recurring_due";
  stateLabel?: string;
  alreadyAccountedInBalance: boolean;
  currency?: BeloCurrency;
  receiptNote?: string;
  rawType?: string;
  createdAtIso?: string;
  direction?:
    | "inflow"
    | "outflow"
    | "internal_swap"
    | "self_transfer"
    | "refund";
  counterpartyBelotag?: string;
  counterpartyBank?: string;
  amountDecimal?: string;
}

export type AnomalyResolution = "pending" | "legitimate" | "unrecognized";

export interface AnomalyCase {
  id: string;
  title: string;
  merchant: string;
  amountCents: number;
  reason: string;
  resolution: AnomalyResolution;
  movements: {
    id: string;
    label: string;
    dateLabel: string;
    status: "posted" | "pending";
  }[];
}

export type ProposalStatus =
  | "pendingApproval"
  | "awaiting_2fa"
  | "rejected"
  | "blocked"
  | "executing"
  | "confirmed"
  | "failed"
  | "uncertain"
  | "expired";

export type OperationKind =
  | "demo_contribution"
  | "swap"
  | "transfer"
  | "pix_payout";

export interface OperationPreviewDetails {
  sourceCurrency: BeloCurrency;
  sourceAmountLabel: string;
  targetCurrency?: BeloCurrency;
  targetAmountLabel?: string;
  rateLabel?: string;
  feeLabel?: string;
  recipientLabel?: string;
  recipientRail?: string;
  yieldBenefitLabel?: string;
}

export interface ContributionProposal {
  id: string;
  snapshotVersion: number;
  goalId: string;
  amountCents: number;
  status: ProposalStatus;
  reason: string;
  blockReason?: string;
  referenceId?: string;
  kind?: OperationKind;
  preview?: OperationPreviewDetails;
  approvalUrl?: string;
  beloTxId?: string;
}

export interface ReceiptSnapshot {
  proposalId: string;
  referenceId: string;
  status: ProposalStatus;
  amountCents: number;
  timestampLabel: string;
  beforeOperatingCents: number;
  afterOperatingCents: number;
  beforeGoalCents: number;
  afterGoalCents: number;
  reserveCents: number;
  note: string;
  operationKind?: OperationKind;
  txHashOrRef?: string;
  counterpartyLabel?: string;
}

export interface AuditEvent {
  id: string;
  scenario: ScenarioId;
  timestampLabel: string;
  kind:
    | "scenario_loaded"
    | "income_delayed"
    | "recurring_cancelled"
    | "proposal_confirmed"
    | "proposal_rejected"
    | "proposal_blocked"
    | "expense_added"
    | "search_executed"
    | "anomaly_resolved";
  summary: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  subtitle: string;
  category: "priority" | "offer" | "anomaly" | "recurring";
  dateLabel: string;
  read: boolean;
  targetPath: string;
}

export type PlanComparisonVariant = "H-03" | "H-04";

export interface PlanComparison {
  id: PlanComparisonVariant;
  title: string;
  currentMonthlyCents: number;
  currentAnnualCents: number;
  alternativeSummary: string;
  immediateOutlayCents: number;
  alternativeAnnualCents: number;
  potentialAnnualSavingsCents: number;
  eligibleAndLiquid: boolean;
  liquidityNote: string;
  conditionsNote: string;
}

export interface QuickReply {
  id: string;
  label: string;
  value: string;
}

export type ContentBlock =
  | { type: "text"; content: string }
  | { type: "quick_replies"; question: string; options: QuickReply[] };

export interface AgentMessage {
  id: string;
  sender: "user" | "agent";
  text: string;
  timestampLabel: string;
  blocks?: ContentBlock[];
  embeddedObject?:
    | { kind: "intent_summary" }
    | {
        kind: "offer_preview";
        offerId: string;
        title?: string;
        subtitle?: string;
        gapCents?: number;
        sourceUrl?: string;
      }
    | {
        kind: "goal_draft_preview";
        draft: GoalDraftProposal;
        applied?: boolean;
      }
    | {
        kind: "goal_update_preview";
        draft: GoalDraftProposal;
        previousTitle?: string;
        previousTargetCents?: number;
        previousDeadlineMonths?: number;
        applied?: boolean;
      }
    | { kind: "plan_preview" }
    | {
        kind: "proposal_preview";
        proposalId: string;
        proposalSnapshot?: ContributionProposal;
      }
    | { kind: "balance_summary" }
    | { kind: "guardrail_block"; reason: string; maxSafeCents: number }
    | { kind: "tx_receipt"; referenceId: string }
    | {
        kind: "security_audit";
        status: "ok" | "attention";
        summary: string;
        spendableCents: number;
        capCents: number;
      }
    | {
        kind: "funding_info";
        currency: string;
        address: string;
        network: string;
      };
}

export interface PreferencesState {
  followUpPaused: boolean;
  weeklyScoutEnabled: boolean;
  notifyRenewals: boolean;
  reserveProtectedLocked: boolean;
}

export type SearchExecutionState =
  | "idle"
  | "searching"
  | "found"
  | "no_changes"
  | "error";

export type DataHealthState = "ready" | "loading" | "error" | "stale";

export interface DemoState {
  scenario: ScenarioId;
  hasCompletedOnboarding: boolean;
  userName: string;
  operatingBalanceCents: number;
  incomes: ExpectedIncome[];
  commitments: Commitment[];
  recurringClassification: RecurringClassification;
  recurringExternalConfirmed: boolean;
  reserve: Reserve;
  goal: Goal;
  goals: Goal[];
  offers: Offer[];
  searchStatus: SearchExecutionState;
  transactions: TransactionItem[];
  anomaly: AnomalyCase;
  activeProposal: ContributionProposal | null;
  lastReceipt: ReceiptSnapshot | null;
  notifications: NotificationItem[];
  planComparisonVariant: PlanComparisonVariant;
  agentMessages: AgentMessage[];
  goalThreads: Record<string, AgentMessage[]>;
  preferences: PreferencesState;
  auditLog: AuditEvent[];
  dataHealth: DataHealthState;
  lastUpdatedLabel: string;
  dataSourceMode: DataSourceMode;
  currencyBalances: CurrencyBalance[];
  vaults: VaultSummary[];
  guardrails: AgentGuardrails;
  reconciliationSuggestions?: ReconciliationSuggestion[];
}
