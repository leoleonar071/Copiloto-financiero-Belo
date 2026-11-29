import type {
  AgentGuardrails,
  AgentMessage,
  AnomalyCase,
  BeloCurrency,
  Commitment,
  ContentBlock,
  ContributionProposal,
  CurrencyBalance,
  ExpectedIncome,
  Goal,
  GoalDraftProposal,
  Offer,
  OperationKind,
  ProposalStatus,
  ReceiptSnapshot,
  TransactionItem,
  VaultSummary,
} from "../demo/types";

export const UNSUPPORTED_BELO_RAILS = [
  "CBU_USD",
  "ALIAS_USD",
  "BREB",
  "ACH",
  "SEPA",
  "INTERNATIONAL_ACCOUNT",
] as const;

export const VOLATILE_CRYPTO_ASSETS = [
  "BTC",
  "BITCOIN",
  "ETH",
  "ETHEREUM",
  "SOL",
  "SOLANA",
  "AVAX",
  "AVALANCHE",
  "MATIC",
  "POL",
  "BNB",
  "XLM",
  "OP",
  "ARB",
] as const;

export const SUPPORTED_BELO_TRANSFER_ADDRESS_TYPES = [
  "BITCOIN",
  "BITCOIN_LIGHTNING",
  "ETHEREUM",
  "TRON",
  "POLYGON",
  "OPTIMISM",
  "ARBITRUM_ONE",
  "BSC",
  "SOLANA",
  "PLASMA",
  "BASE",
  "STELLAR",
  "AVALANCHE",
  "CVU",
  "CBU",
  "ALIAS",
  "QR",
  "BELOTAG",
  "EMAIL",
  "USER",
  "DEPAY_QR",
] as const;

export type SupportedBeloTransferAddressType =
  (typeof SUPPORTED_BELO_TRANSFER_ADDRESS_TYPES)[number];

export type ApprovalMode = "in_app" | "link" | "demo";

export type OperationLifecycleState =
  | "REQUESTED"
  | "VALIDATING"
  | "PREVIEW_READY"
  | "AWAITING_USER_AUTHORIZATION"
  | "SUBMITTING_TO_BELO"
  | "AWAITING_2FA"
  | "VERIFYING"
  | "CONFIRMED"
  | "BLOCKED"
  | "REJECTED"
  | "EXPIRED"
  | "FAILED"
  | "PENDING"
  | "UNCERTAIN";

export interface BeloDebitEntry {
  currency: BeloCurrency;
  amount: string;
}

export interface BeloContactAddress {
  address: string;
  addressType: string;
  supported: boolean;
}

export interface BeloContactSummary {
  id: string;
  name: string;
  nickname?: string;
  addresses: BeloContactAddress[];
}

export interface AiBudgetSnapshot {
  spentUsd: string;
  limitUsd: string;
  remainingUsd: string;
}

export interface ReconciliationMatch {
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

export interface LiveContextResponse {
  ok: true;
  mode: "belo_live";
  userName?: string | null;
  operatingBalanceCents: number;
  currencyBalances: CurrencyBalance[];
  rawCurrencyBalances: Record<string, string>;
  vaults: VaultSummary[];
  transactions: TransactionItem[];
  contacts: BeloContactSummary[];
  anomaly?: AnomalyCase | null;
  activeProposal?: ContributionProposal | null;
  offers?: Offer[];
  goalOverride?: Goal | null;
  goals?: Goal[];
  commitments?: Commitment[];
  incomes?: ExpectedIncome[];
  reconciliationSuggestions?: ReconciliationMatch[];
  pixTermsAccepted: boolean;
  serverMaxOperationCents: number;
  aiBudget: AiBudgetSnapshot;
  fetchedAtIso: string;
}

export interface ClientFinancialSnapshot {
  userName?: string;
  operatingBalanceCents?: number;
  commitments: Commitment[];
  incomes: ExpectedIncome[];
  guardrails: AgentGuardrails;
  goal: Goal;
  goals?: Goal[];
  reserveCents: number;
}

export interface AgentChatHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export type AgentContextScope =
  | { kind: "general" }
  | { kind: "goal"; goalId: string }
  | { kind: "transaction"; txId: string };

export type FinancialDataSource =
  | "belo_verified"
  | "user_declared"
  | "inferred";

export type FinancialConfirmationStatus =
  | "confirmed"
  | "pending_confirmation"
  | "rejected";

export type FinancialUncertaintyLevel = "low" | "medium" | "high";

export type WorkModality =
  | "fixed_salary"
  | "freelance"
  | "mixed"
  | "business"
  | "unemployed"
  | "unknown";

export type IncomeStability = "stable" | "moderate" | "variable" | "unknown";

export type PayFrequency =
  | "monthly"
  | "biweekly"
  | "weekly"
  | "per_project"
  | "irregular"
  | "unknown";

export interface FinancialProfileRecord {
  accountId: string;
  occupation?: string | null;
  workModality: WorkModality;
  incomeStability: IncomeStability;
  payFrequency: PayFrequency;
  typicalPayDays: number[];
  preferredEmergencyReserveCents?: number | null;
  preferredReserveCurrency?: string | null;
  hasExternalAccounts?: boolean | null;
  externalMonthlyIncomeMinCents?: number | null;
  externalMonthlyIncomeMaxCents?: number | null;
  externalMonthlyExpenseCents?: number | null;
  familyObligationsNote?: string | null;
  preferencesJson?: Record<string, unknown>;
  source: FinancialDataSource;
  confirmationStatus: FinancialConfirmationStatus;
  uncertaintyLevel: FinancialUncertaintyLevel;
  updatedAtIso: string;
  validUntilIso: string;
  isStale?: boolean;
}

export type FinancialCashflowItemType =
  | "income_fixed"
  | "income_variable"
  | "expense_essential"
  | "expense_recurring"
  | "expense_variable"
  | "expense_extraordinary"
  | "debt_installment"
  | "family_obligation";

export type FinancialCadence =
  | "once"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "quarterly"
  | "annual"
  | "irregular";

export interface FinancialCashflowItem {
  itemId: string;
  accountId: string;
  itemType: FinancialCashflowItemType;
  label: string;
  amountDecimal: string;
  currency: string;
  amountUsdCents: number;
  rangeMinUsdCents?: number | null;
  rangeMaxUsdCents?: number | null;
  cadence: FinancialCadence;
  nextDateIso?: string | null;
  remainingInstallments?: number | null;
  isExternalToBelo: boolean;
  status: "active" | "paid" | "credited" | "cancelled";
  source: FinancialDataSource;
  confirmationStatus: FinancialConfirmationStatus;
  uncertaintyLevel: FinancialUncertaintyLevel;
  updatedAtIso: string;
  validUntilIso: string;
  isStale?: boolean;
  confirmedNone?: boolean;
}

export interface BeloTransactionAnalyticsSummary {
  windowDays: number;
  txCount: number;
  externalMovementCount: number;
  historyCompleteness: "insufficient" | "partial" | "sufficient";
  averageMonthlyInflowCents: number;
  medianMonthlyInflowCents: number;
  conservativeMonthlyInflowCents: number;
  inflowVariability: "low" | "moderate" | "high" | "unknown";
  recurringInflowDetected: boolean;
  possibleSalaryCents: number | null;
  averageMonthlyOutflowCents: number;
  recurringOutflowCents: number;
  variableOutflowCents: number;
  extraordinaryOutflowCents: number;
  historicalMonthlySavingsCents: number;
  excludedInternalSwapsCount: number;
  excludedSelfTransfersCount: number;
  excludedDuplicatesCount: number;
  excludedRefundsCount: number;
  pendingOutflowCents: number;
  inferredInsights: Array<{
    id: string;
    kind: "possible_salary" | "recurring_expense" | "spending_spike";
    label: string;
    amountUsdCents: number;
    confidence: "medium" | "high";
  }>;
  computedAtIso: string;
}

export interface AgentChatRequest {
  message: string;
  history?: AgentChatHistoryTurn[];
  contextScope?: AgentContextScope;
  clientState: ClientFinancialSnapshot;
}

export interface AgentChatResponse {
  ok: true;
  replyText: string;
  blocks?: ContentBlock[];
  userNameUpdated?: string;
  embeddedObject?: AgentMessage["embeddedObject"];
  activeProposal?: ContributionProposal | null;
  guardrailPatch?: Partial<AgentGuardrails>;
  pixTermsPrompt?: {
    required: true;
    approvalUrl?: string;
    requestId?: string;
  };
  updatedContext?: Partial<LiveContextResponse>;
  aiUsage?: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    estimatedCostUsd: string;
    totalSpentUsd: string;
  };
}

export interface GoalHuntRequest {
  goal?: Partial<Goal>;
  query?: string;
  clientState: ClientFinancialSnapshot;
}

export interface GoalHuntResponse {
  ok: true;
  goal: Goal;
  offers: Offer[];
  compatibleOffer: Offer | null;
  offerGapCents: number | null;
  spendableCents: number;
  vaultReservedCents: number;
  summary: string;
  searchSource?: "serper_live" | "browser_verified" | "catalog";
  queryUsed?: string;
}

export interface SaveGoalRequest {
  action: "upsert" | "archive" | "delete";
  goal: Goal;
}

export interface SaveGoalResponse {
  ok: true;
  goal: Goal;
  goals: Goal[];
}

export type SaveObligationsRequest =
  | {
      kind: "commitment";
      action: "upsert" | "mark_paid" | "cancel" | "delete";
      commitment: Commitment;
    }
  | {
      kind: "income";
      action: "upsert" | "mark_credited" | "delete";
      income: ExpectedIncome;
    }
  | {
      kind: "profile";
      action: "upsert";
      userName: string;
    };

export interface SaveObligationsResponse {
  ok: true;
  userName?: string | null;
  commitments: Commitment[];
  incomes: ExpectedIncome[];
}

export interface GoalPlanOption {
  id: string;
  label: string;
  subtitle: string;
  value: string;
  recommended?: boolean;
}

export interface GoalPlanQuestion {
  id: string;
  title: string;
  options: GoalPlanOption[];
  customPlaceholder: string;
}

export interface GoalPlanAnswer {
  questionId: string;
  questionTitle: string;
  selectedLabel: string;
  selectedValue: string;
}

export interface GoalPlanRequest {
  userInput: string;
  answers?: GoalPlanAnswer[];
  clientState: ClientFinancialSnapshot;
}

export interface GoalPlanResponse {
  ok: true;
  status: "needs_rephrase" | "needs_options" | "ready";
  assistantMessage: string;
  financialSummaryLabel: string;
  suggestions?: string[];
  questions?: GoalPlanQuestion[];
  draft?: GoalDraftProposal;
}

export type PreviewOperationInput =
  | {
      kind: "swap";
      sourceCurrency: string;
      targetCurrency: string;
      quoteAmount: string;
      quoteCurrency: string;
      pairCode?: string;
      side?: "BUY" | "SELL";
      purpose?: "goal_protection" | "general";
      reason?: string;
    }
  | {
      kind: "transfer";
      address: string;
      addressType: string;
      currency: string;
      quoteAmount: string;
      quoteCurrency?: string;
      recipientLabel?: string;
      reason?: string;
    }
  | {
      kind: "pix_payout";
      pixKey: string;
      brlAmount: string;
      recipientLabel?: string;
      reason?: string;
    };

export interface PreviewOperationRequest {
  operation: PreviewOperationInput;
  clientState: ClientFinancialSnapshot;
}

export interface PreviewOperationResponse {
  ok: boolean;
  proposal: ContributionProposal;
  lifecycleState: OperationLifecycleState;
  expiresAtIso?: string;
}

export interface AuthorizeOperationRequest {
  proposalId: string;
  snapshotVersion: number;
  idempotencyKey: string;
  clientState: ClientFinancialSnapshot;
}

export interface AuthorizeOperationResponse {
  ok: boolean;
  proposalId: string;
  status: ProposalStatus;
  lifecycleState: OperationLifecycleState;
  approvalMode: ApprovalMode;
  approvalUrl?: string;
  beloTxId?: string;
  approvalExpiresAt?: string;
  message: string;
}

export interface VerifyOperationRequest {
  proposalId: string;
}

export interface VerifyOperationResponse {
  ok: boolean;
  proposalId: string;
  status: ProposalStatus;
  lifecycleState: OperationLifecycleState;
  beloStatus?: string;
  referenceId?: string;
  receipt?: ReceiptSnapshot;
  updatedBalances?: {
    operatingBalanceCents: number;
    currencyBalances: CurrencyBalance[];
  };
  message: string;
}

export interface AcceptPixTermsRequest {
  acceptedTerms: true;
  requestId?: string;
  waitForApproval?: boolean;
}

export interface AcceptPixTermsResponse {
  ok: boolean;
  status: "awaiting_approval" | "approved" | "rejected";
  requestId?: string;
  approvalUrl?: string;
  message: string;
}

export interface StoredImmutableProposal {
  proposalId: string;
  accountId: string;
  snapshotVersion: number;
  kind: Exclude<OperationKind, "demo_contribution">;
  beloTransactionId: string;
  amountUsdCents: number;
  sourceCurrency: string;
  sourceAmountDecimal: string;
  targetCurrency?: string;
  targetAmountDecimal?: string;
  debits: BeloDebitEntry[];
  feeDecimal?: string;
  exchangeRate?: string;
  recipientLabel?: string;
  recipientAddress?: string;
  recipientRail?: string;
  reason: string;
  lifecycleState: OperationLifecycleState;
  status: ProposalStatus;
  approvalMode?: ApprovalMode;
  approvalUrl?: string;
  approvalExpiresAt?: string;
  referenceId?: string;
  blockReason?: string;
  createdAtIso: string;
  expiresAtIso: string;
}
