import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";
import type { ClientFinancialSnapshot } from "../../src/domain/contracts";
import {
  CARDOPS_SEMANTIC_TOOLS,
  CardOpsChatOrchestrator,
} from "../src/agent/chatOrchestrator";
import { planStructuredGoal } from "../src/agent/goalPlanner";
import type { AgentInferenceProvider } from "../src/ai/provider";
import { transcribeAudioWithFallback } from "../src/ai/voicePipeline";
import type { IBeloMcpPort } from "../src/belo/mcpAdapter";
import { BeloMcpError, normalizeBeloMcpToolResult } from "../src/belo/schemas";
import { CardOpsFinancialService } from "../src/operations/engine";
import { ObligationsReconciliationSpecialist } from "../src/operations/specialists";
import {
  buildExpertOfferQueries,
  HybridOfferSearchProvider,
  parseOfferPriceToUsdCents,
} from "../src/search/offerSearchProvider";
import { resolveAuthenticatedAccount } from "../src/security/auth";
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

function createBaseClientState(): ClientFinancialSnapshot {
  return {
    commitments: [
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
    ],
    incomes: [],
    guardrails: {
      maxPerOperationCents: 5000,
      minProtectedReserveCents: 10000,
      protectedCurrencies: ["USDT", "USDC"],
      blockWhenIncomeLate: true,
      allowedRails: ["BELOTAG", "CVU_ARS", "PIX", "CRYPTO"],
    },
    goal: {
      id: "goal-laptop",
      title: "Nueva laptop",
      reservedCents: 72000,
      targetCents: 85000,
      ceilingCents: 100000,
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
    reserveCents: 10000,
  };
}

function createMockBeloPort(): IBeloMcpPort & {
  confirmSwapSpy: ReturnType<typeof vi.fn>;
  confirmTransferSpy: ReturnType<typeof vi.fn>;
  confirmPixSpy: ReturnType<typeof vi.fn>;
  findPixSpy: ReturnType<typeof vi.fn>;
} {
  const confirmSwapSpy = vi.fn(async () => ({
    status: "awaiting_approval",
    approvalExpiresAt: new Date(Date.now() + 120_000).toISOString(),
  }));
  const confirmTransferSpy = vi.fn(async () => ({
    status: "awaiting_approval",
    approvalUrl: "https://belo.app/approve/tx-123",
  }));
  const confirmPixSpy = vi.fn(async () => ({
    status: "awaiting_approval",
  }));
  const findPixSpy = vi.fn(async (address: string) => ({
    name: `Titular ${address}`,
    raw: { name: `Titular ${address}` },
  }));

  return {
    confirmSwapSpy,
    confirmTransferSpy,
    confirmPixSpy,
    findPixSpy,
    discoverTools: async () => [
      "belo_get_balances",
      "belo_preview_swap",
      "belo_confirm_swap",
      "belo_get_transaction",
    ],
    getBalances: async () => [
      {
        currency: "ARGt",
        available: "360000.00",
        yield: null,
        earned: { today: "0", month: "0", total: "0" },
      },
      {
        currency: "USDT",
        available: "200.00",
        yield: { rate: "5.40%" },
        earned: { today: "0.03", month: "0.90", total: "12.50" },
      },
    ],
    getDepositAddresses: async () => [{ currency: "USDT", network: "TRON", address: "T999" }],
    listTransactions: async () => [
      {
        id: "11111111-1111-4111-8111-111111111111",
        type: "swap",
        status: "success",
        currency: "USDT",
        amount: "1.00",
        createdAt: new Date().toISOString(),
      },
    ],
    getTransaction: async (txId: string) => ({
      id: txId,
      type: "swap",
      status: "success",
      currency: "USDT",
      amount: "1.00",
      receipt: {
        transactionHash: "0xabc123",
        debits: [{ currency: "ARGt", amount: "1200.00" }],
      },
    }),
    listContacts: async () => [
      {
        id: "65f1a2b3c4d5e6f7a8b9c0d1",
        name: "Ana",
        addresses: [
          { address: "@ana", addressType: "BELOTAG" },
          { address: "00001111", addressType: "CBU_USD" },
        ],
      },
    ],
    getContact: async () => ({}),
    listVaults: async () => [
      {
        id: "1295",
        name: "Alcancía Laptop",
        currencyCode: "USDT",
        balance: "720.00",
        rate: "5.40%",
        isYieldActive: true,
      },
    ],
    getVault: async () => ({}),
    getTransferNetworks: async () => [
      {
        addressType: "BELOTAG",
        available: true,
        minAmount: "0.10",
        maxAmount: "1000.00",
        fee: "0",
      },
    ],
    findPixRecipient: findPixSpy,
    getPixPayoutPrice: async () => ({ price: "5.80", raw: { price: "5.80" } }),
    previewSwap: async (params) => ({
      id: "22222222-2222-4222-8222-222222222222",
      pairCode: params.pairCode,
      price: "1200.00",
      fromAmount: "1200.00",
      toAmount: "1.00",
      fee: "0",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    }),
    previewTransfer: async (params) => ({
      id: "33333333-3333-4333-8333-333333333333",
      amount: params.quoteAmount,
      currency: params.currency,
      fee: "0",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      debits: [{ currency: params.currency, amount: params.quoteAmount }],
    }),
    previewPixPayout: async (params) => ({
      id: "44444444-4444-4444-8444-444444444444",
      brlAmount: params.amount,
      recipientName: "Comercio Brasil",
      amount: "0.86",
      fee: "0",
      exchangeRate: "5.80",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      debits: [{ currency: "ARGt", amount: "1034.00" }],
    }),
    confirmSwap: confirmSwapSpy,
    confirmTransfer: confirmTransferSpy,
    confirmPixPayout: confirmPixSpy,
    acceptPixPayoutTerms: async () => ({
      status: "awaiting_approval",
      requestId: "req-pix-1",
      approvalUrl: "https://belo.app/terms/req-pix-1",
    }),
    close: async () => {},
  };
}

describe("CardOps 4.0 Backend Financial Engine & Security Guarantees", () => {
  it("never exposes confirm_* or accept_pix_payout_terms tools to the LLM", () => {
    const names = CARDOPS_SEMANTIC_TOOLS.map((t) => t.name);
    for (const n of names) {
      expect(n).not.toMatch(/confirm/i);
      expect(n).not.toMatch(/accept_pix/i);
    }
  });

  it("blocks free-text confirmation attempts in chat without calling confirm_* or burning AI tokens", async () => {
    const repo = createSqliteTestRepo();
    const belo = createMockBeloPort();
    const service = new CardOpsFinancialService({
      repo,
      belo,
      config: { maxAiBudgetUsd: "1.00", maxLiveOperationUsd: "1.00" },
    });
    const clientState = createBaseClientState();

    // Create a valid $1.00 swap proposal first
    const preview = await service.previewOperation(
      "belo-primary",
      {
        kind: "swap",
        sourceCurrency: "ARGt",
        targetCurrency: "USDT",
        quoteAmount: "1.00",
        quoteCurrency: "USDT",
      },
      clientState
    );
    expect(preview.ok).toBe(true);
    expect(preview.proposal.status).toBe("pendingApproval");

    const aiSpy = vi.fn();
    const fakeAi: AgentInferenceProvider = {
      completeTurn: aiSpy,
    };

    const orchestrator = new CardOpsChatOrchestrator({
      repo,
      belo,
      financial: service,
      ai: fakeAi,
      maxAiBudgetUsd: "1.00",
    });

    for (const phrase of [
      "Sí, hazlo",
      "Confirma la transferencia",
      "Te autorizo",
      "Adelante",
    ]) {
      const reply = await orchestrator.handleChatTurn("belo-primary", {
        message: phrase,
        clientState,
      });
      expect(reply.embeddedObject?.kind).toBe("proposal_preview");
    }

    expect(belo.confirmSwapSpy).not.toHaveBeenCalled();
    expect(belo.confirmTransferSpy).not.toHaveBeenCalled();
    expect(aiSpy).not.toHaveBeenCalled();
  });

  it("enforces immutable proposal authorization, idempotency, cross-account isolation, and 2FA verification", async () => {
    const repo = createSqliteTestRepo();
    const belo = createMockBeloPort();
    const service = new CardOpsFinancialService({
      repo,
      belo,
      config: { maxAiBudgetUsd: "1.00", maxLiveOperationUsd: "1.00" },
    });
    const clientState = createBaseClientState();

    const preview = await service.previewOperation(
      "belo-primary",
      {
        kind: "swap",
        sourceCurrency: "ARGt",
        targetCurrency: "USDT",
        quoteAmount: "1.00",
        quoteCurrency: "USDT",
      },
      clientState
    );

    // Cross-account attempt must fail with 404
    await expect(
      service.authorizeProposal("attacker-account", {
        proposalId: preview.proposal.id,
        snapshotVersion: preview.proposal.snapshotVersion,
        idempotencyKey: "idem-atk",
        clientState,
      })
    ).rejects.toMatchObject({ statusCode: 404 });

    // Valid authorization triggers 2FA (in_app notification mode)
    const auth1 = await service.authorizeProposal("belo-primary", {
      proposalId: preview.proposal.id,
      snapshotVersion: preview.proposal.snapshotVersion,
      idempotencyKey: "idem-valid-1",
      clientState,
    });
    expect(auth1.status).toBe("awaiting_2fa");
    expect(auth1.approvalMode).toBe("in_app");
    expect(belo.confirmSwapSpy).toHaveBeenCalledTimes(1);

    // Duplicate replay with same idempotencyKey returns cached result without calling Belo again
    const authReplay = await service.authorizeProposal("belo-primary", {
      proposalId: preview.proposal.id,
      snapshotVersion: preview.proposal.snapshotVersion,
      idempotencyKey: "idem-valid-1",
      clientState,
    });
    expect(authReplay).toEqual(auth1);
    expect(belo.confirmSwapSpy).toHaveBeenCalledTimes(1);

    // Second submission with a DIFFERENT idempotencyKey fails state check (already awaiting_2fa)
    await expect(
      service.authorizeProposal("belo-primary", {
        proposalId: preview.proposal.id,
        snapshotVersion: preview.proposal.snapshotVersion,
        idempotencyKey: "idem-second-attempt",
        clientState,
      })
    ).rejects.toMatchObject({ code: "INVALID_PROPOSAL_STATE" });

    // Verification reads belo_get_transaction and produces confirmed receipt
    const verified = await service.verifyProposalOrTransaction(
      "belo-primary",
      preview.proposal.id,
      10000,
      72000
    );
    expect(verified.status).toBe("confirmed");
    expect(verified.receipt?.referenceId).toBe("0xabc123");
  });

  it("marks operation UNCERTAIN instead of blind-retrying on confirm transport timeout", async () => {
    const repo = createSqliteTestRepo();
    const belo = createMockBeloPort();
    belo.confirmSwapSpy.mockRejectedValueOnce(
      new BeloMcpError("Timeout", { code: "BELO_TRANSPORT_ERROR", statusCode: 504 })
    );
    const service = new CardOpsFinancialService({
      repo,
      belo,
      config: { maxAiBudgetUsd: "1.00", maxLiveOperationUsd: "1.00" },
    });
    const clientState = createBaseClientState();

    const preview = await service.previewOperation(
      "belo-primary",
      {
        kind: "swap",
        sourceCurrency: "ARGt",
        targetCurrency: "USDT",
        quoteAmount: "1.00",
        quoteCurrency: "USDT",
      },
      clientState
    );

    const outcome = await service.authorizeProposal("belo-primary", {
      proposalId: preview.proposal.id,
      snapshotVersion: preview.proposal.snapshotVersion,
      idempotencyKey: "idem-timeout",
      clientState,
    });

    expect(outcome.status).toBe("uncertain");
    expect(outcome.lifecycleState).toBe("UNCERTAIN");
    expect(belo.confirmSwapSpy).toHaveBeenCalledTimes(1);
  });

  it("caches Pix recipient directory lookups per key and enforces $1.00 AI budget cap", async () => {
    const repo = createSqliteTestRepo();
    const belo = createMockBeloPort();
    const service = new CardOpsFinancialService({
      repo,
      belo,
      config: { maxAiBudgetUsd: "1.00", maxLiveOperationUsd: "1.00" },
    });
    const clientState = createBaseClientState();

    await service.previewOperation(
      "belo-primary",
      { kind: "pix_payout", pixKey: "loja@brasil.com", brlAmount: "5.00" },
      clientState
    );
    await service.previewOperation(
      "belo-primary",
      { kind: "pix_payout", pixKey: "loja@brasil.com", brlAmount: "5.00" },
      clientState
    );
    expect(belo.findPixSpy).toHaveBeenCalledTimes(1);

    // Exhaust AI budget to $1.00 and verify next LLM chat turn is blocked
    repo.recordAiSpend("1.00", 500000, 500000);
    const orchestrator = new CardOpsChatOrchestrator({
      repo,
      belo,
      financial: service,
      ai: {
        completeTurn: async () => {
          throw new Error("Should not be called when budget exceeded");
        },
      },
      maxAiBudgetUsd: "1.00",
    });

    await expect(
      orchestrator.handleChatTurn("belo-primary", {
        message: "¿Cuánto saldo libre tengo?",
        clientState,
      })
    ).rejects.toMatchObject({ code: "AI_BUDGET_EXCEEDED" });
  });

  it("validates constant-time bearer authentication on remote origins", async () => {
    const reqMissing = new Request("https://cardops-agent.workers.dev/api/context");
    const res1 = await resolveAuthenticatedAccount(reqMissing, "secret-123");
    expect(res1.authenticated).toBe(false);

    const reqValid = new Request("https://cardops-agent.workers.dev/api/context", {
      headers: { Authorization: "Bearer secret-123" },
    });
    const res2 = await resolveAuthenticatedAccount(reqValid, "secret-123");
    expect(res2.authenticated).toBe(true);
    expect(res2.accountId).toBe("belo-primary");
  });

  it("runs deterministic SecurityGuardian, GoalHunter, and USDT/ARGt SELL swap preview", async () => {
    const repo = createSqliteTestRepo();
    const belo = createMockBeloPort();
    const swapSpy = vi.fn(async (params) => ({
      id: "55555555-5555-4555-8555-555555555555",
      pairCode: params.pairCode,
      type: params.type,
      price: "1732.999999",
      baseAmount: "0.5",
      quoteAmount: "866.49",
      fee: "0",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    }));
    belo.previewSwap = swapSpy;

    const service = new CardOpsFinancialService({
      repo,
      belo,
      config: { maxAiBudgetUsd: "1.00", maxLiveOperationUsd: "1.00" },
    });
    const clientState = createBaseClientState();

    // 1. SecurityGuardianSpecialist deterministic audit
    const { report } = await service.auditAccountSecurity("belo-primary", clientState);
    expect(report.status).toBe("ok");
    expect(report.effectiveCapCents).toBe(100);
    expect(report.pending2faCount).toBe(0);
    expect(report.blockedRails).toContain("CBU_USD");
    expect(report.blockedVolatileAssets).toContain("BTC");

    // 2. GoalHunterSpecialist persisted offers & liquidity gap check
    const hunt = await service.huntGoalOffers("belo-primary", {
      clientState,
      query: "laptop",
    });
    expect(hunt.ok).toBe(true);
    expect(hunt.compatibleOffer?.id).toBe("belo-off-lenovo-1");
    expect(hunt.offers.some((o) => o.validity !== "compatible" && Boolean(o.discardReason))).toBe(true);
    expect(repo.getFlag("active_offers_json")).toBeTruthy();

    // 3. USDT -> ARGt SELL swap preview (when USDT is unlocked for spending)
    const liveClientState: ClientFinancialSnapshot = {
      ...clientState,
      guardrails: {
        ...clientState.guardrails,
        protectedCurrencies: [],
      },
    };
    const swapPreview = await service.previewOperation(
      "belo-primary",
      {
        kind: "swap",
        sourceCurrency: "USDT",
        targetCurrency: "ARGt",
        quoteAmount: "0.50",
        quoteCurrency: "USDT",
        purpose: "general",
      },
      liveClientState
    );
    expect(swapSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        pairCode: "USDT/ARGt",
        type: "SELL",
      })
    );
    expect(swapPreview.ok).toBe(true);
    expect(swapPreview.proposal.preview?.sourceCurrency).toBe("USDT");
    expect(swapPreview.proposal.preview?.sourceAmountLabel).toContain("0,50 USDT");
    expect(swapPreview.proposal.preview?.targetCurrency).toBe("ARGt");
    expect(swapPreview.proposal.preview?.targetAmountLabel).toBe("866 ARGt");
  });

  it("prevents duplicate tool loops, runs guaranteed human synthesis, and retains multi-turn memory", async () => {
    const repo = createSqliteTestRepo();
    const belo = createMockBeloPort();
    const service = new CardOpsFinancialService({
      repo,
      belo,
      config: { maxAiBudgetUsd: "1.00", maxLiveOperationUsd: "1.00" },
    });
    const baseState = createBaseClientState();
    const liveState: ClientFinancialSnapshot = {
      ...baseState,
      guardrails: { ...baseState.guardrails, protectedCurrencies: [] },
    };

    let callIdx = 0;
    const aiCalls: Array<{ toolCount: number; systemSnippet: string }> = [];
    const fakeAi: AgentInferenceProvider = {
      completeTurn: async ({ messages, tools }) => {
        callIdx++;
        aiCalls.push({
          toolCount: tools.length,
          systemSnippet: messages[0]?.role === "system" ? messages[0].content : "",
        });
        // Round 0 & Round 1 emit the SAME prepare_transfer tool call (simulating a model stuck repeating a tool)
        if (callIdx <= 2 && tools.length > 0) {
          return {
            text: "",
            toolCalls: [
              {
                id: `tc_${callIdx}`,
                name: "prepare_transfer",
                argumentsJson: JSON.stringify({
                  address: "$deyvipr",
                  addressType: "BELOTAG",
                  currency: "USDT",
                  quoteAmount: "0.50",
                }),
              },
            ],
            modelUsed: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
            promptTokens: 400,
            completionTokens: 40,
            estimatedCostUsd: "0.0002",
          };
        }
        // Final guaranteed synthesis call has tools === []
        return {
          text: "¡De una! Ya te dejé lista aquí abajo la cotización para enviarle 0,50 USDT a @deyvipr sin comisión. Toca «Revisar y autorizar» para confirmarla con tu 2FA en Belo.",
          toolCalls: [],
          modelUsed: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
          promptTokens: 550,
          completionTokens: 45,
          estimatedCostUsd: "0.00025",
        };
      },
    };

    const orchestrator = new CardOpsChatOrchestrator({
      repo,
      belo,
      financial: service,
      ai: fakeAi,
      maxAiBudgetUsd: "1.00",
    });

    const turn1 = await orchestrator.handleChatTurn("belo-primary", {
      message: "oye puedes transferirle 0.50 usdt a deyvipr",
      clientState: liveState,
    });

    expect(turn1.replyText).toContain("@deyvipr");
    expect(turn1.replyText).not.toContain("Ya consulté tu información actualizada");
    expect(turn1.embeddedObject?.kind).toBe("proposal_preview");
    // Pre-hydrated snapshot was injected into system prompt
    expect(aiCalls[0]?.systemSnippet).toContain("<ESTADO_ACTUAL_BELO>");
    // Final call was forced synthesis with tools: []
    expect(aiCalls[aiCalls.length - 1]?.toolCount).toBe(0);
    // Working memory persisted for follow-up turns
    expect(repo.getFlag("agent_mem_belo-primary")).toContain("prepare_transfer");
  });

  it("handles Belo isError approval_required consent links and executes waitForApproval: true on verification", async () => {
    const rawBeloApprovalEnvelope = {
      isError: true,
      content: [
        {
          type: "text",
          text: [
            "The transfer needs the person's confirmation in belo before it runs. Nothing has been executed.",
            "Give the person this link in one short, natural sentence so they review and confirm or reject it in belo, without explaining how this works. Do not open it yourself:",
            "https://bifrost.belo.app/oauth/consent/transactions/6ed5953b-4aaf-4c66-890a-ca08765c33da",
            "The link expires at 2026-11-29T03:41:17.281Z.",
            "Right after showing it, call belo_confirm_transfer again with the same transactionId (0782b506-bcbf-4e6e-a613-a968a517dc6b) and waitForApproval: true, without waiting for the person to reply: that call waits for their decision and returns the outcome.",
            "Do not request a new preview.",
            "code: approval_required",
          ].join("\n"),
        },
      ],
    };

    const normalized = normalizeBeloMcpToolResult(rawBeloApprovalEnvelope) as Record<
      string,
      unknown
    >;
    expect(normalized.status).toBe("awaiting_approval");
    expect(normalized.approvalUrl).toBe(
      "https://bifrost.belo.app/oauth/consent/transactions/6ed5953b-4aaf-4c66-890a-ca08765c33da"
    );
    expect(normalized.approvalExpiresAt).toBe("2026-11-29T03:41:17.281Z");
    expect(normalized.transactionId).toBe("0782b506-bcbf-4e6e-a613-a968a517dc6b");

    const repo = createSqliteTestRepo();
    const belo = createMockBeloPort();
    belo.confirmTransferSpy.mockImplementation(
      async (params: { transactionId: string; waitForApproval?: boolean }) => {
        if (!params.waitForApproval) {
          return {
            status: "awaiting_approval",
            approvalUrl:
              "https://bifrost.belo.app/oauth/consent/transactions/6ed5953b-4aaf-4c66-890a-ca08765c33da",
            approvalExpiresAt: "2026-11-29T03:41:17.281Z",
            transactionId: params.transactionId,
          };
        }
        return {
          id: params.transactionId,
          status: "success",
        };
      }
    );

    const service = new CardOpsFinancialService({
      repo,
      belo,
      config: { maxAiBudgetUsd: "1.00", maxLiveOperationUsd: "1.00" },
    });
    const clientState = createBaseClientState();
    clientState.guardrails.protectedCurrencies = [];

    const preview = await service.previewOperation(
      "belo-primary",
      {
        kind: "transfer",
        address: "deyvipr",
        addressType: "BELOTAG",
        currency: "USDT",
        quoteAmount: "1.00",
        quoteCurrency: "USDT",
      },
      clientState
    );

    const auth = await service.authorizeProposal("belo-primary", {
      proposalId: preview.proposal.id,
      snapshotVersion: preview.proposal.snapshotVersion,
      idempotencyKey: "idem-link-1",
      clientState,
    });
    expect(auth.status).toBe("awaiting_2fa");
    expect(auth.approvalMode).toBe("link");
    expect(auth.approvalUrl).toBe(
      "https://bifrost.belo.app/oauth/consent/transactions/6ed5953b-4aaf-4c66-890a-ca08765c33da"
    );
    expect(belo.confirmTransferSpy).toHaveBeenCalledWith({
      transactionId: "33333333-3333-4333-8333-333333333333",
    });

    const verifyRes = await service.verifyProposalOrTransaction(
      "belo-primary",
      preview.proposal.id,
      10000,
      72000
    );
    expect(belo.confirmTransferSpy).toHaveBeenCalledWith({
      transactionId: "33333333-3333-4333-8333-333333333333",
      waitForApproval: true,
    });
    expect(verifyRes.status).toBe("confirmed");
  });

  it("enforces anti-ambiguity slot-filling before proposing goal drafts, isolates goal thread memory, and avoids seeding fake Live goals", async () => {
    const repo = createSqliteTestRepo();
    const belo = createMockBeloPort();
    const service = new CardOpsFinancialService({
      repo,
      belo,
      config: { maxAiBudgetUsd: "1.00", maxLiveOperationUsd: "1.00" },
    });
    const clientState = createBaseClientState();

    // Fresh Live context must NOT invent a fake laptop goal before user confirms one
    const initialCtx = await service.fetchLiveContext("belo-primary");
    expect(initialCtx.goals).toEqual([]);
    expect(initialCtx.goalOverride).toBeNull();
    expect(initialCtx.offers).toEqual([]);

    // 1. Ambiguous draft attempt (missing targetUsd, deadlineMonths, specsSummary) is intercepted deterministically
    let observedStatus = "";
    let round = 0;
    const fakeAiAmbiguous: AgentInferenceProvider = {
      completeTurn: async ({ messages, tools }) => {
        round++;
        if (round === 1 && tools.length > 0) {
          return {
            text: "",
            toolCalls: [
              {
                id: "tc_ambig",
                name: "propose_goal_draft_or_update",
                argumentsJson: JSON.stringify({
                  mode: "create",
                  title: "Laptop",
                  category: "purchase",
                }),
              },
            ],
            modelUsed: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
            promptTokens: 300,
            completionTokens: 30,
            estimatedCostUsd: "0.0001",
          };
        }
        const toolMsg = messages.find((m) => m.role === "tool");
        if (toolMsg && toolMsg.role === "tool") {
          const parsed = JSON.parse(toolMsg.content) as { status?: string };
          observedStatus = parsed.status ?? "";
        }
        return {
          text: "¿Para qué uso necesitas la laptop y en qué presupuesto y plazo en meses pensabas?",
          toolCalls: [],
          modelUsed: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
          promptTokens: 350,
          completionTokens: 35,
          estimatedCostUsd: "0.0001",
        };
      },
    };

    const orchestrator1 = new CardOpsChatOrchestrator({
      repo,
      belo,
      financial: service,
      ai: fakeAiAmbiguous,
      maxAiBudgetUsd: "1.00",
    });

    const ambigReply = await orchestrator1.handleChatTurn("belo-primary", {
      message: "Quiero una laptop",
      clientState,
    });
    expect(observedStatus).toBe("NEEDS_USER_CLARIFICATION");
    expect(ambigReply.embeddedObject).toBeUndefined();
    expect(repo.getStoredGoals()).toEqual([]);

    // 2. Complete draft emits goal_draft_preview WITHOUT saving prematurely to SQLite
    let round2 = 0;
    const fakeAiComplete: AgentInferenceProvider = {
      completeTurn: async ({ tools }) => {
        round2++;
        if (round2 === 1 && tools.length > 0) {
          return {
            text: "",
            toolCalls: [
              {
                id: "tc_complete",
                name: "propose_goal_draft_or_update",
                argumentsJson: JSON.stringify({
                  mode: "create",
                  title: "Notebook Lenovo para programar",
                  category: "purchase",
                  targetUsd: "800.00",
                  ceilingUsd: "900.00",
                  deadlineMonths: 4,
                  brand: "Lenovo",
                  specsSummary: "16GB RAM, 512GB SSD, desarrollo web",
                }),
              },
            ],
            modelUsed: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
            promptTokens: 320,
            completionTokens: 45,
            estimatedCostUsd: "0.00015",
          };
        }
        return {
          text: "Te armé el borrador de tu meta aquí abajo. Revísalo y confírmalo para guardarlo.",
          toolCalls: [],
          modelUsed: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
          promptTokens: 380,
          completionTokens: 30,
          estimatedCostUsd: "0.0001",
        };
      },
    };

    const orchestrator2 = new CardOpsChatOrchestrator({
      repo,
      belo,
      financial: service,
      ai: fakeAiComplete,
      maxAiBudgetUsd: "1.00",
    });

    const draftReply = await orchestrator2.handleChatTurn("belo-primary", {
      message: "Para programar, 16GB RAM 512GB SSD, unos 800 USD en 4 meses",
      contextScope: { kind: "goal", goalId: "goal-laptop" },
      clientState: { ...clientState, goals: [clientState.goal] },
    });
    expect(draftReply.embeddedObject?.kind).toBe("goal_draft_preview");
    expect(repo.getStoredGoals()).toEqual([]);
    // Goal thread memory isolated from general memory
    expect(repo.getFlag("agent_mem_belo-primary_goal_goal-laptop")).toContain(
      "propose_goal_draft_or_update"
    );

    // 3. Explicit save persists cleanly to SQLite
    const saved = service.saveGoalExplicitly("belo-primary", {
      action: "upsert",
      goal: clientState.goal,
    });
    expect(saved.goals).toHaveLength(1);
    expect(repo.getStoredGoals()).toHaveLength(1);
  });

  it("builds Reddit-style anti-garbage queries, normalizes ARS/USD prices, filters accessories/out-of-stock, and caches Serper + Browser Run results", async () => {
    const repo = createSqliteTestRepo();
    const baseState = createBaseClientState();

    const queries = buildExpertOfferQueries(baseState.goal);
    expect(queries.shoppingQuery).toContain("Lenovo");
    expect(queries.shoppingQuery).toContain("-reacondicionado");
    expect(queries.shoppingQuery).toContain("-funda");
    expect(queries.webDealQuery).toContain('-"sin stock"');

    // ARS peso parsing vs explicit USD parsing
    const arsParsed = parseOfferPriceToUsdCents("$ 1.200.000", "ARGt");
    expect(arsParsed.usdCents).toBe(100000); // 1,200,000 ARS / 1200 = US$ 1,000
    const usdParsed = parseOfferPriceToUsdCents("US$ 799,99", "ARGt");
    expect(usdParsed.usdCents).toBe(79999);

    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes("/shopping")) {
        return new Response(
          JSON.stringify({
            shopping: [
              {
                title: "Funda protectora Lenovo 15 pulgadas",
                source: "Accesorios Shop",
                link: "https://tienda.example.com/funda",
                price: "US$ 25",
              },
              {
                title: "Notebook Lenovo IdeaPad Slim 5 16GB 512GB SSD",
                source: "Lenovo Oficial",
                link: "https://lenovo.example.com/ideapad-slim-5",
                price: "US$ 789",
                delivery: "Envío gratis",
              },
              {
                title: "Notebook Lenovo Yoga Agotada Sin Stock",
                source: "Retail Viejo",
                link: "https://viejo.example.com/yoga",
                price: "US$ 750",
              },
              {
                title: "Notebook Asus Vivobook 16GB 512GB",
                source: "Tech Store",
                link: "https://tech.example.com/asus",
                price: "US$ 760",
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ organic: [] }), { status: 200 });
    });

    const browserQuickActionSpy = vi.fn(async () =>
      new Response(
        JSON.stringify({
          result: { in_stock: true, price_text: "US$ 789" },
        }),
        { status: 200 }
      )
    );

    const provider = new HybridOfferSearchProvider({
      repo,
      serperApiKey: "test-serper-key",
      browserBinding: { quickAction: browserQuickActionSpy },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const firstRun = await provider.searchGoalOffers({ goal: baseState.goal });
    expect(firstRun).not.toBeNull();
    expect(firstRun?.source).toBe("browser_verified");
    expect(browserQuickActionSpy).toHaveBeenCalledTimes(1);

    const compatible = firstRun!.offers.filter((o) => o.validity === "compatible");
    expect(compatible).toHaveLength(1);
    expect(compatible[0]?.title).toContain("IdeaPad Slim 5");
    expect(compatible[0]?.totalCents).toBe(78900);
    expect(compatible[0]?.sourceUrl).toBe("https://lenovo.example.com/ideapad-slim-5");

    // Accessory, out-of-stock, and wrong-brand items were deterministically discarded
    expect(firstRun!.offers.some((o) => o.validity === "expired")).toBe(true);
    expect(firstRun!.offers.filter((o) => o.validity === "incompatible").length).toBeGreaterThanOrEqual(2);

    // Second run hits SQLite cache without calling Serper or Browser Run again
    const cachedRun = await provider.searchGoalOffers({ goal: baseState.goal });
    expect(cachedRun?.offers).toHaveLength(firstRun!.offers.length);
    expect(fetchMock).toHaveBeenCalledTimes(2); // 1 shopping + 1 web from first run only
  });

  it("plans goals in Antigravity Plan mode: rejects gibberish, offers 3 calibrated options, and produces clean draft", async () => {
    const base = createBaseClientState();
    const clientState: ClientFinancialSnapshot = {
      ...base,
      operatingBalanceCents: 45000, // US$ 450
      commitments: [
        {
          id: "comm-debt-1",
          title: "Tarjeta / Alquiler",
          subtitle: "En 5 días",
          amountCents: 20000, // US$ 200 upcoming debt/commitment
          kind: "essential",
          status: "upcoming",
          iconKey: "home",
          inferred: false,
        },
      ],
    };

    // 1. Gibberish / nonsense input -> needs_rephrase + suggestions
    const gibberishRes = await planStructuredGoal({
      req: { userInput: "asdfg", clientState },
    });
    expect(gibberishRes.status).toBe("needs_rephrase");
    expect(gibberishRes.suggestions?.length).toBeGreaterThanOrEqual(3);
    expect(gibberishRes.draft).toBeUndefined();

    // 2. Valid but underspecified input -> needs_options with 3 options (1st recommended)
    const optionsRes = await planStructuredGoal({
      req: { userInput: "Quiero una laptop para programar", clientState },
    });
    expect(optionsRes.status).toBe("needs_options");
    expect(optionsRes.questions?.length).toBe(2);
    expect(optionsRes.questions?.[0]?.options).toHaveLength(3);
    expect(optionsRes.questions?.[0]?.options[0]?.recommended).toBe(true);
    expect(optionsRes.financialSummaryLabel).toContain("Compromisos: US$ 200.00");

    // 3. Submitting selected options -> produces clean, structured GoalDraftProposal
    const readyRes = await planStructuredGoal({
      req: {
        userInput: "Quiero una laptop para programar",
        answers: [
          {
            questionId: optionsRes.questions![0]!.id,
            questionTitle: optionsRes.questions![0]!.title,
            selectedLabel: optionsRes.questions![0]!.options[0]!.label,
            selectedValue: optionsRes.questions![0]!.options[0]!.value,
          },
          {
            questionId: optionsRes.questions![1]!.id,
            questionTitle: optionsRes.questions![1]!.title,
            selectedLabel: optionsRes.questions![1]!.options[0]!.label,
            selectedValue: optionsRes.questions![1]!.options[0]!.value,
          },
        ],
        clientState,
      },
    });
    expect(readyRes.status).toBe("ready");
    expect(readyRes.draft?.category).toBe("purchase");
    expect(readyRes.draft?.targetCents).toBe(95000);
    expect(readyRes.draft?.brand).toBe("Lenovo");
    expect(readyRes.draft?.specsSummary).toContain("16GB RAM");
  });

  it("persists commitments & expected incomes in SQLite, detects Belo movement reconciliation matches, and respects dismissals", () => {
    const repo = createSqliteTestRepo();
    const specialist = new ObligationsReconciliationSpecialist(repo);

    // 1. Save an upcoming commitment and an expected income
    specialist.saveObligationExplicitly({
      kind: "commitment",
      action: "upsert",
      commitment: {
        id: "com-internet",
        title: "Fibertel Internet",
        subtitle: "Esencial",
        amountCents: 3000, // US$ 30.00
        kind: "essential",
        status: "upcoming",
        iconKey: "wifi",
        inferred: false,
      },
    });
    specialist.saveObligationExplicitly({
      kind: "income",
      action: "upsert",
      income: {
        id: "inc-cliente-acme",
        clientLabel: "Cliente Acme",
        amountCents: 25000, // US$ 250.00
        status: "expected",
        dueLabel: "Esta semana",
        declaredByUser: true,
      },
    });

    expect(specialist.getPersistedCommitments()).toHaveLength(1);
    expect(specialist.getPersistedIncomes()).toHaveLength(1);

    // 2. Posted Belo transactions matching outflow (~US$ 31) and inflow (~US$ 250) + an internal swap ignored
    const matches = specialist.detectReconciliationMatches([
      {
        id: "tx-swap-ignore",
        title: "Swap ARGt → USDT",
        subtitle: "Conversión interna",
        amountCents: 3000,
        dateLabel: "Hoy",
        cardLast4: "BELO",
        status: "posted",
        alreadyAccountedInBalance: true,
      },
      {
        id: "tx-pay-fibertel",
        title: "Pago Fibertel",
        subtitle: "Transferencia enviada",
        amountCents: 3100,
        dateLabel: "Hoy",
        cardLast4: "BELO",
        status: "posted",
        alreadyAccountedInBalance: true,
      },
      {
        id: "tx-in-acme",
        title: "Depósito recibido Acme",
        subtitle: "Ingreso acreditado",
        amountCents: 25000,
        dateLabel: "Hoy",
        cardLast4: "BELO",
        status: "posted",
        alreadyAccountedInBalance: true,
      },
    ]);

    expect(matches).toHaveLength(2);
    expect(matches[0]?.kind).toBe("commitment_paid");
    expect(matches[0]?.targetId).toBe("com-internet");
    expect(matches[1]?.kind).toBe("income_credited");
    expect(matches[1]?.targetId).toBe("inc-cliente-acme");

    // 3. Dismissing income match hides it, and marking commitment paid removes it from upcoming
    repo.dismissReconciliationId(matches[1]!.id);
    specialist.saveObligationExplicitly({
      kind: "commitment",
      action: "mark_paid",
      commitment: specialist.getPersistedCommitments()[0]!,
    });

    const afterReconciliation = specialist.detectReconciliationMatches([
      {
        id: "tx-pay-fibertel",
        title: "Pago Fibertel",
        subtitle: "Transferencia enviada",
        amountCents: 3100,
        dateLabel: "Hoy",
        cardLast4: "BELO",
        status: "posted",
        alreadyAccountedInBalance: true,
      },
      {
        id: "tx-in-acme",
        title: "Depósito recibido Acme",
        subtitle: "Ingreso acreditado",
        amountCents: 25000,
        dateLabel: "Hoy",
        cardLast4: "BELO",
        status: "posted",
        alreadyAccountedInBalance: true,
      },
    ]);
    expect(afterReconciliation).toHaveLength(0);
    expect(specialist.getPersistedCommitments()[0]?.status).toBe("paid");
  });

  it("injects full financial dossier + user name, supports voice cancellation tool, and falls back from Nova-3 to Whisper-v3-Turbo", async () => {
    const repo = createSqliteTestRepo();
    const belo = createMockBeloPort();
    const service = new CardOpsFinancialService({
      repo,
      belo,
      config: { maxAiBudgetUsd: "1.00", maxLiveOperationUsd: "1.00" },
    });
    const clientState = createBaseClientState();

    // 1. Dual STT fallback: simulate Nova-3 throwing Partner/402 error -> Whisper Large v3 Turbo succeeds
    const aiMockRun = vi.fn(async (model: string) => {
      if (model === "@cf/deepgram/nova-3") {
        throw new Error("Partner model temporarily unavailable");
      }
      if (model === "@cf/openai/whisper-large-v3-turbo") {
        return { text: "Me llamo Leo y cancela la transferencia pendiente" };
      }
      return {};
    });

    const sttRes = await transcribeAudioWithFallback({
      ai: { run: aiMockRun } as unknown as Ai,
      repo,
      audioBase64: btoa("fake-audio-bytes"),
      audioMimeType: "audio/webm",
    });
    expect(sttRes.modelUsed).toBe("@cf/openai/whisper-large-v3-turbo");
    expect(sttRes.transcript).toContain("Me llamo Leo");

    // 2. Seed a pending proposal so cancel_pending_operation can cancel it
    const preview = await service.previewOperation(
      "belo-primary",
      {
        kind: "swap",
        sourceCurrency: "ARGt",
        targetCurrency: "USDT",
        quoteAmount: "0.50",
        quoteCurrency: "USDT",
      },
      clientState
    );
    expect(repo.getLatestActiveProposal("belo-primary")?.proposalId).toBe(
      preview.proposal.id
    );

    let capturedSystemPrompt = "";
    let callIdx = 0;
    const mockAi: AgentInferenceProvider = {
      completeTurn: async ({ messages }) => {
        callIdx += 1;
        if (callIdx === 1) {
          capturedSystemPrompt = String(messages[0]?.content ?? "");
          return {
            text: "",
            toolCalls: [
              {
                id: "tc-name",
                name: "save_user_preferred_name",
                argumentsJson: JSON.stringify({ userName: "Leo" }),
              },
              {
                id: "tc-cancel",
                name: "cancel_pending_operation",
                argumentsJson: JSON.stringify({ reason: "Pedido por voz" }),
              },
            ],
            modelUsed: "@cf/deepseek-ai/deepseek-v4.1-flash-1017",
            promptTokens: 200,
            completionTokens: 40,
            estimatedCostUsd: "0.0001",
          };
        }
        return {
          text: "¡Listo Leo! Guardé tu nombre y cancelé la conversión pendiente sin mover un centavo.",
          toolCalls: [],
          modelUsed: "@cf/deepseek-ai/deepseek-v4.1-flash-1017",
          promptTokens: 240,
          completionTokens: 30,
          estimatedCostUsd: "0.0001",
        };
      },
    };

    const orchestrator = new CardOpsChatOrchestrator({
      repo,
      belo,
      financial: service,
      ai: mockAi,
      maxAiBudgetUsd: "1.00",
    });

    const chatOut = await orchestrator.handleChatTurn("belo-primary", {
      message: sttRes.transcript,
      clientState,
    });

    expect(capturedSystemPrompt).toContain("Dónde tiene invertida/alojada su plata");
    expect(capturedSystemPrompt).toContain("Compromisos y deudas próximas");
    expect(capturedSystemPrompt).toContain("Últimos movimientos reales");
    expect(chatOut.userNameUpdated).toBe("Leo");
    expect(chatOut.activeProposal).toBeNull();
    expect(repo.getLatestActiveProposal("belo-primary")).toBeNull();
    expect(repo.getStoredUserName()).toBe("Leo");
  });
});
