import type {
  ContributionProposal,
  ReceiptSnapshot,
} from "../../../src/demo/types";
import type {
  AcceptPixTermsRequest,
  AcceptPixTermsResponse,
  AuthorizeOperationRequest,
  AuthorizeOperationResponse,
  BeloDebitEntry,
  ClientFinancialSnapshot,
  GoalHuntRequest,
  GoalHuntResponse,
  LiveContextResponse,
  PreviewOperationInput,
  PreviewOperationResponse,
  SaveGoalRequest,
  SaveGoalResponse,
  SaveObligationsRequest,
  SaveObligationsResponse,
  StoredImmutableProposal,
  VerifyOperationResponse,
} from "../../../src/domain/contracts";
import {
  centsToDecimalString,
  compareDecimalStrings,
  convertCurrencyDecimalToUsdCents,
  decimalToCents,
  DEFAULT_REFERENCE_UNITS_PER_USD,
  divDecimalStrings,
  formatBeloNativeAmount,
} from "../../../src/domain/decimalMoney";
import {
  computeAuthoritativeLiquidity,
  evaluateAuthoritativeGuardrails,
  isQuoteExpired,
} from "../../../src/domain/guardrails";
import {
  mapBeloBalances,
  mapBeloContacts,
  mapBeloTransactions,
  mapBeloVaults,
  sanitizeBeloApprovalUrl,
} from "../belo/mappers";
import type { IBeloMcpPort } from "../belo/mcpAdapter";
import { BeloMcpError } from "../belo/schemas";
import type { BrowserRunBindingLike } from "../search/offerSearchProvider";
import type { AccountRepository } from "../storage/repository";
import {
  GoalHunterSpecialist,
  ObligationsReconciliationSpecialist,
  SecurityAuditReport,
  SecurityGuardianSpecialist,
} from "./specialists";

export interface FinancialServiceConfig {
  maxAiBudgetUsd: string;
  maxLiveOperationUsd: string;
  serperApiKey?: string;
  browserBinding?: BrowserRunBindingLike;
}

export function storedProposalToClientProposal(
  p: StoredImmutableProposal,
  goalId = "goal-laptop"
): ContributionProposal {
  const rateLabel = p.exchangeRate
    ? p.kind === "swap"
      ? `Precio cotizado: ${p.exchangeRate}`
      : `Tipo de cambio: ${p.exchangeRate}`
    : undefined;

  const feeLabel =
    p.feeDecimal && compareDecimalStrings(p.feeDecimal, "0") > 0
      ? `${p.feeDecimal} ${p.sourceCurrency}`
      : "Sin comisión adicional";

  return {
    id: p.proposalId,
    snapshotVersion: p.snapshotVersion,
    goalId,
    amountCents: p.amountUsdCents,
    status: p.status,
    kind: p.kind,
    reason: p.reason,
    blockReason: p.blockReason,
    referenceId: p.referenceId,
    approvalUrl: p.approvalUrl,
    beloTxId: p.beloTransactionId,
    preview: {
      sourceCurrency: p.sourceCurrency,
      sourceAmountLabel: formatBeloNativeAmount(
        p.sourceAmountDecimal,
        p.sourceCurrency
      ),
      targetCurrency: p.targetCurrency,
      targetAmountLabel:
        p.targetAmountDecimal && p.targetCurrency
          ? formatBeloNativeAmount(p.targetAmountDecimal, p.targetCurrency)
          : undefined,
      rateLabel,
      feeLabel,
      recipientLabel: p.recipientLabel,
      recipientRail: p.recipientRail,
      yieldBenefitLabel:
        p.kind === "swap" &&
        (p.targetCurrency === "USDT" || p.targetCurrency === "USDC")
          ? `Ahorro protegido en ${p.targetCurrency} con rendimiento activo`
          : undefined,
    },
  };
}

const inFlightVerifications = new Map<string, Promise<VerifyOperationResponse>>();

export class CardOpsFinancialService {
  private readonly repo: AccountRepository;
  private readonly belo: IBeloMcpPort;
  private readonly config: FinancialServiceConfig;
  private readonly onScheduleReconciliation?: (proposalId: string) => Promise<void>;

  constructor(params: {
    repo: AccountRepository;
    belo: IBeloMcpPort;
    config: FinancialServiceConfig;
    onScheduleReconciliation?: (proposalId: string) => Promise<void>;
  }) {
    this.repo = params.repo;
    this.belo = params.belo;
    this.config = params.config;
    this.onScheduleReconciliation = params.onScheduleReconciliation;
  }

  getServerMaxOperationCents(): number {
    return decimalToCents(this.config.maxLiveOperationUsd);
  }

  async fetchLiveContext(
    accountId: string,
    goalId = "goal-laptop"
  ): Promise<LiveContextResponse> {
    const [rawBalances, rawVaults, rawTransactions, rawContacts] =
      await Promise.all([
        this.belo.getBalances(),
        this.belo.listVaults().catch(() => []),
        this.belo.listTransactions({ limit: 20 }).catch(() => []),
        this.belo.listContacts().catch(() => []),
      ]);

    const { currencyBalances, rawCurrencyBalances, operatingBalanceCents } =
      mapBeloBalances(rawBalances);
    const vaults = mapBeloVaults(rawVaults);
    const { transactions, anomaly } = mapBeloTransactions(rawTransactions);
    const contacts = mapBeloContacts(rawContacts);
    const storedProposal = this.repo.getLatestActiveProposal(accountId);
    const goalHunter = new GoalHunterSpecialist(this.repo);
    const storedGoals = goalHunter.getPersistedGoals();
    const persistedGoal = goalHunter.getPersistedGoal(goalId);
    const persistedOffers = persistedGoal
      ? goalHunter.getPersistedOffers(persistedGoal.id)
      : [];
    const obligations = new ObligationsReconciliationSpecialist(this.repo);
    const storedCommitments = obligations.getPersistedCommitments();
    const storedIncomes = obligations.getPersistedIncomes();
    const reconciliationSuggestions = obligations.detectReconciliationMatches(
      transactions,
      storedCommitments,
      storedIncomes
    );
    const storedUserName = this.repo.getStoredUserName();

    return {
      ok: true,
      mode: "belo_live",
      userName: storedUserName,
      operatingBalanceCents,
      currencyBalances,
      rawCurrencyBalances,
      vaults,
      transactions,
      contacts,
      anomaly,
      offers: persistedOffers,
      goalOverride: persistedGoal,
      goals: storedGoals,
      commitments: storedCommitments,
      incomes: storedIncomes,
      reconciliationSuggestions,
      activeProposal: storedProposal
        ? storedProposalToClientProposal(
            storedProposal,
            persistedGoal?.id ?? goalId
          )
        : null,
      pixTermsAccepted: this.repo.getFlag("pix_terms_accepted") === "true",
      serverMaxOperationCents: this.getServerMaxOperationCents(),
      aiBudget: this.repo.getAiBudget(this.config.maxAiBudgetUsd),
      fetchedAtIso: new Date().toISOString(),
    };
  }

  saveGoalExplicitly(
    accountId: string,
    req: SaveGoalRequest
  ): SaveGoalResponse {
    const hunter = new GoalHunterSpecialist(this.repo);
    const goals = hunter.saveGoalExplicitly(req.action, req.goal);
    this.repo.appendAudit(
      accountId,
      req.action === "archive" ? "goal_archived" : "goal_saved",
      `Meta ${req.action === "archive" ? "archivada" : "guardada"}: ${req.goal.title}`
    );
    const active =
      goals.find((g) => g.id === req.goal.id) ??
      goals.find((g) => g.searchState !== "archived") ??
      req.goal;
    return {
      ok: true,
      goal: active,
      goals,
    };
  }

  saveObligationExplicitly(
    accountId: string,
    req: SaveObligationsRequest & { dismissMatchId?: string }
  ): SaveObligationsResponse {
    const obligations = new ObligationsReconciliationSpecialist(this.repo);
    if (req.dismissMatchId) {
      this.repo.dismissReconciliationId(req.dismissMatchId);
      return {
        ok: true,
        commitments: obligations.getPersistedCommitments(),
        incomes: obligations.getPersistedIncomes(),
      };
    }
    const res = obligations.saveObligationExplicitly(req);
    const label =
      req.kind === "profile"
        ? req.userName
        : req.kind === "commitment"
          ? req.commitment.title
          : req.income.clientLabel;
    this.repo.appendAudit(
      accountId,
      `obligation_${req.action}`,
      `${req.kind === "profile" ? "Nombre preferido" : req.kind === "commitment" ? "Compromiso" : "Ingreso previsto"} (${req.action}): ${label}`
    );
    return res;
  }

  async auditAccountSecurity(
    accountId: string,
    clientState: ClientFinancialSnapshot
  ): Promise<{ report: SecurityAuditReport; context: LiveContextResponse }> {
    const context = await this.fetchLiveContext(accountId, clientState.goal.id);
    const protectedReserveCents = Math.max(
      clientState.reserveCents,
      clientState.guardrails.minProtectedReserveCents
    );
    const liquidity = computeAuthoritativeLiquidity({
      operatingBalanceCents: context.operatingBalanceCents,
      commitments: clientState.commitments,
      reserveCents: protectedReserveCents,
      activeReservationsCents: this.repo.getActiveReservationsCents(accountId),
    });
    const guardian = new SecurityGuardianSpecialist();
    const report = guardian.runAudit({
      operatingBalanceCents: context.operatingBalanceCents,
      spendableCents: liquidity.spendableCents,
      protectedReserveCents,
      serverMaxOperationCents: this.getServerMaxOperationCents(),
      guardrails: clientState.guardrails,
      currencyBalances: context.currencyBalances,
      transactions: context.transactions,
      anomaly: context.anomaly ?? null,
    });
    return { report, context };
  }

  async huntGoalOffers(
    accountId: string,
    req: GoalHuntRequest
  ): Promise<GoalHuntResponse> {
    const context = await this.fetchLiveContext(
      accountId,
      req.clientState.goal.id
    );
    const liquidity = computeAuthoritativeLiquidity({
      operatingBalanceCents: context.operatingBalanceCents,
      commitments: req.clientState.commitments,
      reserveCents: Math.max(
        req.clientState.reserveCents,
        req.clientState.guardrails.minProtectedReserveCents
      ),
      activeReservationsCents: this.repo.getActiveReservationsCents(accountId),
    });
    const hunter = new GoalHunterSpecialist(this.repo);
    const res = await hunter.evaluateAndHuntAsync({
      baseGoal: req.clientState.goal,
      goalPatch: req.goal,
      query: req.query,
      spendableCents: liquidity.spendableCents,
      vaults: context.vaults,
      serperApiKey: this.config.serperApiKey,
      browserBinding: this.config.browserBinding,
      persistGoal: false,
    });
    this.repo.appendAudit(
      accountId,
      "goal_hunt_executed",
      res.summary
    );
    return {
      ok: true,
      goal: res.goal,
      offers: res.offers,
      compatibleOffer: res.compatibleOffer,
      offerGapCents: res.offerGapCents,
      spendableCents: liquidity.spendableCents,
      vaultReservedCents: res.vaultReservedCents,
      summary: res.summary,
      searchSource: res.searchSource,
      queryUsed: res.queryUsed,
    };
  }

  async previewOperation(
    accountId: string,
    input: PreviewOperationInput,
    clientState: ClientFinancialSnapshot
  ): Promise<PreviewOperationResponse> {
    const rawBalances = await this.belo.getBalances();
    const { operatingBalanceCents, rawCurrencyBalances } =
      mapBeloBalances(rawBalances);

    const activeReservationsCents = this.repo.getActiveReservationsCents(accountId);
    const liquidity = computeAuthoritativeLiquidity({
      operatingBalanceCents,
      commitments: clientState.commitments,
      reserveCents: Math.max(
        clientState.reserveCents,
        clientState.guardrails.minProtectedReserveCents
      ),
      activeReservationsCents,
    });

    const serverMaxOperationCents = this.getServerMaxOperationCents();
    const snapshotVersion = this.repo.nextSnapshotVersion(accountId);
    const nowIso = new Date().toISOString();

    const estimatedAmountUsdCents =
      input.kind === "swap"
        ? convertCurrencyDecimalToUsdCents(input.quoteAmount, input.quoteCurrency)
        : input.kind === "transfer"
          ? convertCurrencyDecimalToUsdCents(
              input.quoteAmount,
              input.quoteCurrency ?? input.currency
            )
          : convertCurrencyDecimalToUsdCents(input.brlAmount, "BRL");

    const preCheck = evaluateAuthoritativeGuardrails({
      amountUsdCents: estimatedAmountUsdCents,
      liquidity,
      guardrails: clientState.guardrails,
      serverMaxOperationCents,
      sourceCurrency:
        input.kind === "swap"
          ? input.sourceCurrency
          : input.kind === "transfer"
            ? input.currency
            : undefined,
      targetCurrency: input.kind === "swap" ? input.targetCurrency : undefined,
      rail:
        input.kind === "transfer"
          ? input.addressType
          : input.kind === "pix_payout"
            ? "PIX"
            : "SWAP",
      purpose: input.kind === "swap" ? input.purpose ?? "goal_protection" : "general",
    });

    if (!preCheck.allowed) {
      const blockedProposal: StoredImmutableProposal = {
        proposalId: `prop-blk-${crypto.randomUUID().slice(0, 12)}`,
        accountId,
        snapshotVersion,
        kind: input.kind,
        beloTransactionId: "",
        amountUsdCents: Math.max(1, estimatedAmountUsdCents),
        sourceCurrency:
          input.kind === "swap"
            ? input.sourceCurrency
            : input.kind === "transfer"
              ? input.currency
              : "ARGt",
        sourceAmountDecimal:
          input.kind === "pix_payout" ? input.brlAmount : input.quoteAmount,
        targetCurrency:
          input.kind === "swap"
            ? input.targetCurrency
            : input.kind === "pix_payout"
              ? "BRL"
              : undefined,
        targetAmountDecimal:
          input.kind === "pix_payout" ? input.brlAmount : undefined,
        debits: [],
        recipientLabel:
          input.kind === "transfer"
            ? input.recipientLabel ?? input.address
            : input.kind === "pix_payout"
              ? input.recipientLabel ?? input.pixKey
              : undefined,
        recipientAddress:
          input.kind === "transfer"
            ? input.address
            : input.kind === "pix_payout"
              ? input.pixKey
              : undefined,
        recipientRail:
          input.kind === "transfer"
            ? input.addressType
            : input.kind === "pix_payout"
              ? "PIX"
              : undefined,
        reason: input.reason ?? "Operación evaluada contra tus reglas de liquidez.",
        lifecycleState: "BLOCKED",
        status: "blocked",
        blockReason: preCheck.reason,
        createdAtIso: nowIso,
        expiresAtIso: nowIso,
      };
      this.repo.saveProposal(blockedProposal);
      this.repo.appendAudit(
        accountId,
        "proposal_blocked",
        preCheck.reason ?? "Bloqueado por guardrails",
        blockedProposal.proposalId
      );
      return {
        ok: false,
        proposal: storedProposalToClientProposal(
          blockedProposal,
          clientState.goal.id
        ),
        lifecycleState: "BLOCKED",
      };
    }

    if (input.kind === "swap") {
      const fiatTokens = new Set([
        "ARGT",
        "ARS",
        "BRAT",
        "BRL",
        "MEXT",
        "CHLT",
        "COLT",
        "BOLT",
        "PERT",
      ]);
      const srcUpper = input.sourceCurrency.toUpperCase();
      const dstUpper = input.targetCurrency.toUpperCase();

      // In Belo, crypto/stablecoins are BASE and fiat tokens (e.g. ARGt) are QUOTE: "USDT/ARGt"
      let pairCode = input.pairCode;
      let side: "BUY" | "SELL" = input.side ?? "BUY";
      if (!pairCode) {
        if (fiatTokens.has(dstUpper) && !fiatTokens.has(srcUpper)) {
          pairCode = `${input.sourceCurrency}/${input.targetCurrency}`;
          side = input.side ?? "SELL";
        } else {
          pairCode = `${input.targetCurrency}/${input.sourceCurrency}`;
          side = input.side ?? "BUY";
        }
      } else if (!input.side) {
        side = pairCode
          .toUpperCase()
          .startsWith(`${srcUpper}/`)
          ? "SELL"
          : "BUY";
      }

      const quote = await this.belo.previewSwap({
        pairCode,
        quoteAmount: input.quoteAmount,
        quoteCurrency: input.quoteCurrency,
        type: side,
      });

      const sourceAmountDecimal =
        quote.fromAmount ??
        quote.sourceAmount ??
        (side === "SELL"
          ? quote.baseAmount ?? input.quoteAmount
          : quote.quoteAmount ?? input.quoteAmount);

      const targetAmountDecimal =
        quote.toAmount ??
        quote.targetAmount ??
        (side === "SELL"
          ? quote.quoteAmount ?? input.quoteAmount
          : quote.baseAmount ?? input.quoteAmount);

      const rawPrice = quote.exchangeRate ?? quote.price;
      const cleanRate = rawPrice
        ? centsToDecimalString(decimalToCents(divDecimalStrings(rawPrice, "1", 4)))
        : undefined;

      const debits: BeloDebitEntry[] = [
        { currency: input.sourceCurrency, amount: sourceAmountDecimal },
      ];
      const exactUsdCents = convertCurrencyDecimalToUsdCents(
        sourceAmountDecimal,
        input.sourceCurrency,
        DEFAULT_REFERENCE_UNITS_PER_USD
      );

      const postCheck = evaluateAuthoritativeGuardrails({
        amountUsdCents: Math.max(estimatedAmountUsdCents, exactUsdCents),
        liquidity,
        guardrails: clientState.guardrails,
        serverMaxOperationCents,
        sourceCurrency: input.sourceCurrency,
        targetCurrency: input.targetCurrency,
        purpose: input.purpose ?? "goal_protection",
        debits,
        rawCurrencyBalances,
      });

      const expiresAtIso =
        quote.expiresAt ?? new Date(Date.now() + 90_000).toISOString();

      const stored: StoredImmutableProposal = {
        proposalId: `prop-swap-${crypto.randomUUID().slice(0, 12)}`,
        accountId,
        snapshotVersion,
        kind: "swap",
        beloTransactionId: quote.id,
        amountUsdCents: Math.max(estimatedAmountUsdCents, exactUsdCents),
        sourceCurrency: input.sourceCurrency,
        sourceAmountDecimal,
        targetCurrency: input.targetCurrency,
        targetAmountDecimal,
        debits,
        feeDecimal: quote.fee ?? "0",
        exchangeRate: cleanRate ?? quote.price ?? quote.exchangeRate,
        reason:
          input.reason ??
          `Proteger ahorro convirtiendo ${input.sourceCurrency} a ${input.targetCurrency}.`,
        lifecycleState: postCheck.allowed
          ? "AWAITING_USER_AUTHORIZATION"
          : "BLOCKED",
        status: postCheck.allowed ? "pendingApproval" : "blocked",
        blockReason: postCheck.allowed ? undefined : postCheck.reason,
        createdAtIso: nowIso,
        expiresAtIso,
      };
      this.repo.saveProposal(stored);
      this.repo.appendAudit(
        accountId,
        postCheck.allowed ? "proposal_created" : "proposal_blocked",
        `Preview swap ${sourceAmountDecimal} ${input.sourceCurrency} -> ${targetAmountDecimal} ${input.targetCurrency}`,
        stored.proposalId
      );

      return {
        ok: postCheck.allowed,
        proposal: storedProposalToClientProposal(stored, clientState.goal.id),
        lifecycleState: stored.lifecycleState,
        expiresAtIso,
      };
    }

    if (input.kind === "transfer") {
      const cashoutPesoTypes = new Set(["CVU", "CBU", "ALIAS", "QR"]);
      if (!cashoutPesoTypes.has(input.addressType.toUpperCase())) {
        const networks = await this.belo.getTransferNetworks(input.currency);
        const matchNet = networks.find(
          (n) =>
            n.addressType.toUpperCase() === input.addressType.toUpperCase() &&
            n.available !== false
        );
        if (networks.length > 0 && !matchNet) {
          throw new BeloMcpError(
            `La red ${input.addressType} no está disponible para enviar ${input.currency} en tu cuenta de Belo.`,
            { code: "NETWORK_UNAVAILABLE", statusCode: 422 }
          );
        }
        if (
          matchNet &&
          compareDecimalStrings(input.quoteAmount, matchNet.minAmount) < 0
        ) {
          throw new BeloMcpError(
            `El monto mínimo para enviar ${input.currency} por ${input.addressType} es ${matchNet.minAmount} ${input.currency}.`,
            { code: "BELOW_NETWORK_MINIMUM", statusCode: 422 }
          );
        }
      }

      const quote = await this.belo.previewTransfer({
        address: input.address,
        addressType: input.addressType,
        currency: input.currency,
        quoteAmount: input.quoteAmount,
        quoteCurrency: input.quoteCurrency,
      });

      const debits: BeloDebitEntry[] =
        quote.debits.length > 0
          ? quote.debits
          : [{ currency: input.currency, amount: quote.amount }];

      const totalDebitedUsdCents = debits.reduce(
        (sum, d) => sum + convertCurrencyDecimalToUsdCents(d.amount, d.currency),
        0
      );

      const postCheck = evaluateAuthoritativeGuardrails({
        amountUsdCents: Math.max(estimatedAmountUsdCents, totalDebitedUsdCents),
        liquidity,
        guardrails: clientState.guardrails,
        serverMaxOperationCents,
        sourceCurrency: debits[0]?.currency ?? input.currency,
        rail: input.addressType,
        purpose: "general",
        debits,
        rawCurrencyBalances,
      });

      const expiresAtIso =
        quote.expiresAt ?? new Date(Date.now() + 90_000).toISOString();

      const stored: StoredImmutableProposal = {
        proposalId: `prop-trf-${crypto.randomUUID().slice(0, 12)}`,
        accountId,
        snapshotVersion,
        kind: "transfer",
        beloTransactionId: quote.id,
        amountUsdCents: Math.max(estimatedAmountUsdCents, totalDebitedUsdCents),
        sourceCurrency: debits[0]?.currency ?? input.currency,
        sourceAmountDecimal: debits[0]?.amount ?? quote.amount,
        targetCurrency: input.currency,
        targetAmountDecimal: quote.amount,
        debits,
        feeDecimal: quote.fee ?? "0",
        exchangeRate: quote.exchangeRate ?? undefined,
        recipientLabel: input.recipientLabel ?? input.address,
        recipientAddress: input.address,
        recipientRail: input.addressType,
        reason:
          input.reason ??
          `Transferencia por ${input.addressType} a ${input.recipientLabel ?? input.address}.`,
        lifecycleState: postCheck.allowed
          ? "AWAITING_USER_AUTHORIZATION"
          : "BLOCKED",
        status: postCheck.allowed ? "pendingApproval" : "blocked",
        blockReason: postCheck.allowed ? undefined : postCheck.reason,
        createdAtIso: nowIso,
        expiresAtIso,
      };
      this.repo.saveProposal(stored);
      this.repo.appendAudit(
        accountId,
        postCheck.allowed ? "proposal_created" : "proposal_blocked",
        `Preview transferencia ${quote.amount} ${input.currency} (${input.addressType})`,
        stored.proposalId
      );

      return {
        ok: postCheck.allowed,
        proposal: storedProposalToClientProposal(stored, clientState.goal.id),
        lifecycleState: stored.lifecycleState,
        expiresAtIso,
      };
    }

    // Pix withdrawal (belo_preview_pix_payout)
    let recipientName =
      input.recipientLabel ?? this.repo.getCachedPixRecipient(input.pixKey) ?? undefined;
    if (!recipientName) {
      const lookup = await this.belo.findPixRecipient(input.pixKey);
      if (lookup.name) {
        recipientName = lookup.name;
        this.repo.cachePixRecipient(input.pixKey, lookup.name);
      }
    }

    const quote = await this.belo.previewPixPayout({
      address: input.pixKey,
      amount: input.brlAmount,
    });
    const finalRecipient = quote.recipientName ?? recipientName ?? input.pixKey;

    const debits: BeloDebitEntry[] = quote.debits;
    const totalDebitedUsdCents =
      debits.length > 0
        ? debits.reduce(
            (sum, d) => sum + convertCurrencyDecimalToUsdCents(d.amount, d.currency),
            0
          )
        : estimatedAmountUsdCents;

    const primaryDebit = debits[0] ?? {
      currency: "USDT",
      amount: quote.amount ?? "0",
    };

    const postCheck = evaluateAuthoritativeGuardrails({
      amountUsdCents: totalDebitedUsdCents,
      liquidity,
      guardrails: clientState.guardrails,
      serverMaxOperationCents,
      sourceCurrency: primaryDebit.currency,
      rail: "PIX",
      purpose: "general",
      debits,
      rawCurrencyBalances,
    });

    const expiresAtIso =
      quote.expiresAt ?? new Date(Date.now() + 90_000).toISOString();

    const stored: StoredImmutableProposal = {
      proposalId: `prop-pix-${crypto.randomUUID().slice(0, 12)}`,
      accountId,
      snapshotVersion,
      kind: "pix_payout",
      beloTransactionId: quote.id,
      amountUsdCents: totalDebitedUsdCents,
      sourceCurrency: primaryDebit.currency,
      sourceAmountDecimal: primaryDebit.amount,
      targetCurrency: "BRL",
      targetAmountDecimal: quote.brlAmount,
      debits,
      feeDecimal: quote.fee ?? "0",
      exchangeRate: quote.exchangeRate ?? undefined,
      recipientLabel: `${finalRecipient} (${input.pixKey})`,
      recipientAddress: input.pixKey,
      recipientRail: "PIX",
      reason: input.reason ?? `Retiro Pix de ${quote.brlAmount} BRL a ${finalRecipient}.`,
      lifecycleState: postCheck.allowed
        ? "AWAITING_USER_AUTHORIZATION"
        : "BLOCKED",
      status: postCheck.allowed ? "pendingApproval" : "blocked",
      blockReason: postCheck.allowed ? undefined : postCheck.reason,
      createdAtIso: nowIso,
      expiresAtIso,
    };
    this.repo.saveProposal(stored);
    this.repo.appendAudit(
      accountId,
      postCheck.allowed ? "proposal_created" : "proposal_blocked",
      `Preview retiro Pix ${quote.brlAmount} BRL`,
      stored.proposalId
    );

    return {
      ok: postCheck.allowed,
      proposal: storedProposalToClientProposal(stored, clientState.goal.id),
      lifecycleState: stored.lifecycleState,
      expiresAtIso,
    };
  }

  async authorizeProposal(
    accountId: string,
    req: AuthorizeOperationRequest
  ): Promise<AuthorizeOperationResponse> {
    const cached = this.repo.getIdempotentResponse<AuthorizeOperationResponse>(
      req.idempotencyKey,
      accountId
    );
    if (cached) {
      return cached;
    }

    const proposal = this.repo.getProposal(req.proposalId);
    if (!proposal || proposal.accountId !== accountId) {
      throw new BeloMcpError("No encontramos esa propuesta en tu cuenta.", {
        code: "PROPOSAL_NOT_FOUND",
        statusCode: 404,
      });
    }

    if (proposal.snapshotVersion !== req.snapshotVersion) {
      throw new BeloMcpError(
        "La propuesta quedó obsoleta frente a una versión más reciente. Revisa la cotización actual.",
        { code: "SNAPSHOT_MISMATCH", statusCode: 409 }
      );
    }

    if (proposal.status !== "pendingApproval" || !proposal.beloTransactionId) {
      throw new BeloMcpError(
        `Esta propuesta ya no puede enviarse (estado actual: ${proposal.status}).`,
        { code: "INVALID_PROPOSAL_STATE", statusCode: 409 }
      );
    }

    if (isQuoteExpired(proposal.expiresAtIso)) {
      const expired: StoredImmutableProposal = {
        ...proposal,
        status: "expired",
        lifecycleState: "EXPIRED",
      };
      this.repo.saveProposal(expired);
      throw new BeloMcpError(
        "La cotización venció antes de enviarse. Pide una cotización nueva para ver el precio actualizado; no se movió dinero.",
        { code: "QUOTE_EXPIRED", statusCode: 410 }
      );
    }

    // Revalidate fresh balances and guardrails right before confirm
    const rawBalances = await this.belo.getBalances();
    const { operatingBalanceCents, rawCurrencyBalances } =
      mapBeloBalances(rawBalances);
    const activeReservationsCents = this.repo.getActiveReservationsCents(
      accountId,
      proposal.proposalId
    );
    const liquidity = computeAuthoritativeLiquidity({
      operatingBalanceCents,
      commitments: req.clientState.commitments,
      reserveCents: Math.max(
        req.clientState.reserveCents,
        req.clientState.guardrails.minProtectedReserveCents
      ),
      activeReservationsCents,
    });

    const freshGuardrail = evaluateAuthoritativeGuardrails({
      amountUsdCents: proposal.amountUsdCents,
      liquidity,
      guardrails: req.clientState.guardrails,
      serverMaxOperationCents: this.getServerMaxOperationCents(),
      sourceCurrency: proposal.sourceCurrency,
      targetCurrency: proposal.targetCurrency,
      rail: proposal.recipientRail,
      purpose: proposal.kind === "swap" ? "goal_protection" : "general",
      debits: proposal.debits,
      rawCurrencyBalances,
    });

    if (!freshGuardrail.allowed) {
      const blocked: StoredImmutableProposal = {
        ...proposal,
        status: "blocked",
        lifecycleState: "BLOCKED",
        blockReason: freshGuardrail.reason,
      };
      this.repo.saveProposal(blocked);
      throw new BeloMcpError(
        freshGuardrail.reason ??
          "Tus saldos o reglas cambiaron y bloquearon la operación. No se movió dinero.",
        { code: "FRESH_GUARDRAIL_BLOCKED", statusCode: 422 }
      );
    }

    // Mark SUBMITTING_TO_BELO in SQLite BEFORE external network await
    this.repo.saveProposal({
      ...proposal,
      status: "executing",
      lifecycleState: "SUBMITTING_TO_BELO",
    });

    try {
      const outcome =
        proposal.kind === "swap"
          ? await this.belo.confirmSwap({
              transactionId: proposal.beloTransactionId,
            })
          : proposal.kind === "transfer"
            ? await this.belo.confirmTransfer({
                transactionId: proposal.beloTransactionId,
              })
            : await this.belo.confirmPixPayout({
                transactionId: proposal.beloTransactionId,
              });

      const approvalUrl = sanitizeBeloApprovalUrl(outcome);
      const approvalMode = approvalUrl ? "link" : "in_app";
      const updated: StoredImmutableProposal = {
        ...proposal,
        status: "awaiting_2fa",
        lifecycleState: "AWAITING_2FA",
        approvalMode,
        approvalUrl,
        approvalExpiresAt: outcome.approvalExpiresAt ?? undefined,
      };
      this.repo.saveProposal(updated);
      this.repo.appendAudit(
        accountId,
        "operation_awaiting_2fa",
        `Enviada a aprobación 2FA en Belo (${approvalMode})`,
        proposal.proposalId
      );

      if (this.onScheduleReconciliation) {
        await this.onScheduleReconciliation(proposal.proposalId);
      }

      const response: AuthorizeOperationResponse = {
        ok: true,
        proposalId: proposal.proposalId,
        status: "awaiting_2fa",
        lifecycleState: "AWAITING_2FA",
        approvalMode,
        approvalUrl,
        beloTxId: proposal.beloTransactionId,
        approvalExpiresAt: outcome.approvalExpiresAt ?? undefined,
        message: approvalUrl
          ? "Te dejo el enlace seguro de Belo para que revises y confirmes la operación."
          : "Te llegó una notificación de Belo para que la apruebes en tu app.",
      };

      this.repo.saveIdempotentResponse(
        req.idempotencyKey,
        accountId,
        proposal.proposalId,
        response
      );
      return response;
    } catch (err) {
      if (err instanceof BeloMcpError && err.code === "BELO_TRANSPORT_ERROR") {
        // Timeout or ambiguous network drop: NEVER blind-retry, mark UNCERTAIN and reconcile
        this.repo.saveProposal({
          ...proposal,
          status: "uncertain",
          lifecycleState: "UNCERTAIN",
        });
        this.repo.appendAudit(
          accountId,
          "operation_uncertain",
          "Tiempo de espera agotado al confirmar en Belo; requiere reconciliación con lectura de transacción.",
          proposal.proposalId
        );
        if (this.onScheduleReconciliation) {
          await this.onScheduleReconciliation(proposal.proposalId);
        }
        return {
          ok: false,
          proposalId: proposal.proposalId,
          status: "uncertain",
          lifecycleState: "UNCERTAIN",
          approvalMode: "in_app",
          beloTxId: proposal.beloTransactionId,
          message:
            "La conexión tardó en responder. No reintentes ciegamente: toca verificar para consultar el estado real en Belo.",
        };
      }

      this.repo.saveProposal({
        ...proposal,
        status: "failed",
        lifecycleState: "FAILED",
      });
      throw err;
    }
  }

  async verifyProposalOrTransaction(
    accountId: string,
    idOrTxId: string,
    currentReserveCents = 10000,
    currentGoalCents = 72000
  ): Promise<VerifyOperationResponse> {
    const existingLookup =
      this.repo.getProposal(idOrTxId) ??
      this.repo.getProposalByBeloTxId(idOrTxId);
    const coalesceKey = `${accountId}:${existingLookup?.proposalId ?? idOrTxId}`;
    const existingPromise = inFlightVerifications.get(coalesceKey);
    if (existingPromise) {
      return existingPromise;
    }

    const promise = this.verifyProposalOrTransactionImpl(
      accountId,
      idOrTxId,
      currentReserveCents,
      currentGoalCents
    ).finally(() => {
      inFlightVerifications.delete(coalesceKey);
    });
    inFlightVerifications.set(coalesceKey, promise);
    return promise;
  }

  private async verifyProposalOrTransactionImpl(
    accountId: string,
    idOrTxId: string,
    currentReserveCents = 10000,
    currentGoalCents = 72000
  ): Promise<VerifyOperationResponse> {
    let proposal =
      this.repo.getProposal(idOrTxId) ??
      this.repo.getProposalByBeloTxId(idOrTxId);

    if (proposal && proposal.accountId !== accountId) {
      throw new BeloMcpError("Operación no encontrada en esta cuenta.", {
        code: "NOT_FOUND",
        statusCode: 404,
      });
    }

    let beloTxId = proposal ? proposal.beloTransactionId : idOrTxId;
    let justApprovedViaLink = false;

    // Belo consent-link protocol: after presenting the bifrost.belo.app link, call belo_confirm_*
    // with { transactionId, waitForApproval: true } to await the user's decision and trigger execution.
    if (
      proposal &&
      proposal.status === "awaiting_2fa" &&
      proposal.lifecycleState === "AWAITING_2FA" &&
      proposal.approvalMode === "link"
    ) {
      try {
        const waitOutcome =
          proposal.kind === "swap"
            ? await this.belo.confirmSwap({
                transactionId: beloTxId,
                waitForApproval: true,
              })
            : proposal.kind === "transfer"
              ? await this.belo.confirmTransfer({
                  transactionId: beloTxId,
                  waitForApproval: true,
                })
              : await this.belo.confirmPixPayout({
                  transactionId: beloTxId,
                  waitForApproval: true,
                });

        const waitStatus = (waitOutcome.status ?? "").toLowerCase();
        if (waitStatus === "awaiting_approval") {
          return {
            ok: true,
            proposalId: proposal.proposalId,
            status: "awaiting_2fa",
            lifecycleState: "AWAITING_2FA",
            beloStatus: "awaiting_approval",
            message:
              "Esperando tu confirmación en la ventana oficial de Belo...",
          };
        }

        const freshTxId =
          waitOutcome.id ?? waitOutcome.transactionId ?? beloTxId;
        beloTxId = freshTxId;
        proposal = {
          ...proposal,
          beloTransactionId: freshTxId,
          status: "awaiting_2fa",
          lifecycleState: "PENDING",
          approvalMode: "in_app",
        };
        this.repo.saveProposal(proposal);
        justApprovedViaLink = true;
      } catch (err) {
        if (err instanceof BeloMcpError) {
          if (err.code === "BELO_APPROVAL_REJECTED") {
            this.repo.saveProposal({
              ...proposal,
              status: "rejected",
              lifecycleState: "REJECTED",
            });
            this.repo.appendAudit(
              accountId,
              "operation_failed",
              "Autorización rechazada por el titular en Belo; no se movió dinero.",
              proposal.proposalId
            );
            return {
              ok: false,
              proposalId: proposal.proposalId,
              status: "rejected",
              lifecycleState: "REJECTED",
              beloStatus: "rejected",
              message:
                "Cancelaste o rechazaste la autorización en Belo. No salió dinero de tu cuenta.",
            };
          }

          if (err.code === "BELO_APPROVAL_EXPIRED") {
            this.repo.saveProposal({
              ...proposal,
              status: "failed",
              lifecycleState: "FAILED",
            });
            this.repo.appendAudit(
              accountId,
              "operation_failed",
              "Enlace de autorización vencido en Belo; no se movió dinero.",
              proposal.proposalId
            );
            return {
              ok: false,
              proposalId: proposal.proposalId,
              status: "failed",
              lifecycleState: "FAILED",
              beloStatus: "expired",
              message:
                "El enlace de autorización en Belo venció sin confirmarse. No salió dinero de tu cuenta.",
            };
          }

          if (err.code === "BELO_TRANSPORT_ERROR") {
            // Long-poll window elapsed while user is still reviewing in Belo; keep AWAITING_2FA so next poll resumes waitForApproval
            return {
              ok: true,
              proposalId: proposal.proposalId,
              status: "awaiting_2fa",
              lifecycleState: "AWAITING_2FA",
              beloStatus: "awaiting_approval",
              message:
                "Seguimos esperando tu confirmación en la ventana oficial de Belo...",
            };
          }
        }
        throw err;
      }
    }

    let tx = await this.belo.getTransaction(beloTxId);
    let rawStatus = (tx.status ?? "pending").toLowerCase();

    // If user just approved via consent link and settlement is completing asynchronously, poll up to 2 more times
    if (justApprovedViaLink && rawStatus === "pending") {
      for (let attempt = 0; attempt < 2; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        tx = await this.belo.getTransaction(beloTxId);
        rawStatus = (tx.status ?? "pending").toLowerCase();
        if (rawStatus !== "pending") break;
      }
    }

    const approvalStatus = (tx.approval?.status ?? "").toLowerCase();

    if (rawStatus === "awaiting_approval" || rawStatus === "pending") {
      if (proposal) {
        this.repo.saveProposal({
          ...proposal,
          status: "awaiting_2fa",
          lifecycleState:
            rawStatus === "pending" ? "PENDING" : "AWAITING_2FA",
        });
      }
      return {
        ok: true,
        proposalId: proposal?.proposalId ?? idOrTxId,
        status: "awaiting_2fa",
        lifecycleState: rawStatus === "pending" ? "PENDING" : "AWAITING_2FA",
        beloStatus: rawStatus,
        message:
          rawStatus === "awaiting_approval"
            ? "Todavía figura pendiente de tu aprobación en Belo."
            : "Ya aprobaste la operación; Belo está terminando de liquidarla.",
      };
    }

    if (rawStatus === "success" || rawStatus === "completed") {
      const rawBalances = await this.belo.getBalances();
      const { operatingBalanceCents, currencyBalances } =
        mapBeloBalances(rawBalances);

      const refId =
        tx.receipt?.transactionHash ??
        tx.receipt?.hash ??
        tx.receipt?.bankReference ??
        tx.id;

      const counterparty =
        tx.receipt?.counterparty?.name ??
        tx.receipt?.counterparty?.belotag ??
        proposal?.recipientLabel;

      const amountCents = proposal?.amountUsdCents ?? 0;
      const beforeOperatingCents = operatingBalanceCents + amountCents;
      const isGoalSaving = !proposal || proposal.kind === "swap";

      const receipt: ReceiptSnapshot = {
        proposalId: proposal?.proposalId ?? idOrTxId,
        referenceId: refId,
        status: "confirmed",
        amountCents,
        timestampLabel: "Ahora · Verificado en Belo",
        beforeOperatingCents,
        afterOperatingCents: operatingBalanceCents,
        beforeGoalCents: currentGoalCents,
        afterGoalCents: isGoalSaving
          ? currentGoalCents + amountCents
          : currentGoalCents,
        reserveCents: currentReserveCents,
        operationKind: proposal?.kind ?? "swap",
        txHashOrRef: refId,
        counterpartyLabel: counterparty,
        note: "Comprobante real verificado en Belo. Tu reserva protegida permanece intacta.",
      };

      if (proposal) {
        this.repo.saveProposal({
          ...proposal,
          status: "confirmed",
          lifecycleState: "CONFIRMED",
          referenceId: refId,
        });
        this.repo.appendAudit(
          accountId,
          "operation_confirmed",
          `Operación confirmada y verificada en Belo (${refId})`,
          proposal.proposalId
        );
      }

      return {
        ok: true,
        proposalId: proposal?.proposalId ?? idOrTxId,
        status: "confirmed",
        lifecycleState: "CONFIRMED",
        beloStatus: rawStatus,
        referenceId: refId,
        receipt,
        updatedBalances: {
          operatingBalanceCents,
          currencyBalances,
        },
        message: "Operación confirmada en Belo y saldos actualizados.",
      };
    }

    const rejectedOrExpired =
      approvalStatus === "rejected" || approvalStatus === "expired";
    const finalStatus = approvalStatus === "rejected" ? "rejected" : "failed";
    if (proposal) {
      this.repo.saveProposal({
        ...proposal,
        status: finalStatus,
        lifecycleState: approvalStatus === "rejected" ? "REJECTED" : "FAILED",
      });
      this.repo.appendAudit(
        accountId,
        "operation_failed",
        rejectedOrExpired
          ? `Aprobación ${approvalStatus} en Belo; no se movió dinero.`
          : "La operación falló en Belo.",
        proposal.proposalId
      );
    }

    return {
      ok: false,
      proposalId: proposal?.proposalId ?? idOrTxId,
      status: finalStatus,
      lifecycleState: approvalStatus === "rejected" ? "REJECTED" : "FAILED",
      beloStatus: rawStatus,
      message: rejectedOrExpired
        ? "La solicitud fue rechazada o venció sin aprobarse en Belo. No salió dinero de tu cuenta."
        : "La operación no pudo completarse en Belo. Revisa tus movimientos antes de intentar de nuevo.",
    };
  }

  async acceptPixTermsExplicitly(
    accountId: string,
    req: AcceptPixTermsRequest
  ): Promise<AcceptPixTermsResponse> {
    if (req.acceptedTerms !== true) {
      throw new BeloMcpError(
        "Debes aceptar explícitamente los términos de retiro Pix.",
        { code: "CONSENT_REQUIRED", statusCode: 400 }
      );
    }

    const outcome = await this.belo.acceptPixPayoutTerms({
      acceptedTerms: true,
      requestId: req.requestId,
      waitForApproval: req.waitForApproval,
    });

    const approvalUrl = sanitizeBeloApprovalUrl(outcome);
    if (outcome.requestId) {
      this.repo.setFlag("pix_terms_request_id", outcome.requestId);
    }

    const statusLower = (outcome.status ?? "").toLowerCase();
    if (statusLower === "approved" || statusLower === "success") {
      this.repo.setFlag("pix_terms_accepted", "true");
      this.repo.appendAudit(
        accountId,
        "pix_terms_accepted",
        "Términos de retiro Pix aceptados por el titular."
      );
      return {
        ok: true,
        status: "approved",
        requestId: outcome.requestId ?? req.requestId,
        message: "Términos de retiro Pix confirmados en Belo.",
      };
    }

    return {
      ok: true,
      status: "awaiting_approval",
      requestId: outcome.requestId ?? req.requestId,
      approvalUrl,
      message: approvalUrl
        ? "Te dejo el enlace de Belo para revisar y confirmar los términos de retiro Pix."
        : "Revisa tu app de Belo para confirmar los términos de retiro Pix.",
    };
  }
}
