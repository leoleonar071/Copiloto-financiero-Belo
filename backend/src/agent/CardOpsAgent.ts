import { Agent } from "agents";
import type {
  AcceptPixTermsRequest,
  AgentChatRequest,
  AgentContextScope,
  AuthorizeOperationRequest,
  ClientFinancialSnapshot,
  GoalHuntRequest,
  GoalPlanRequest,
  PreviewOperationRequest,
  SaveGoalRequest,
  SaveObligationsRequest,
} from "../../../src/domain/contracts";
import type { BrowserRunBindingLike } from "../search/offerSearchProvider";
import { isAiBudgetExceeded, WorkersAiInferenceProvider } from "../ai/provider";
import {
  synthesizeSpanishSpeech,
  transcribeAudioWithFallback,
} from "../ai/voicePipeline";
import {
  AgentManagedBeloMcpAdapter,
  IBeloMcpPort,
  LiveBeloMcpAdapter,
} from "../belo/mcpAdapter";
import { BeloMcpError } from "../belo/schemas";
import { CardOpsFinancialService } from "../operations/engine";
import { AccountRepository, ISqlExecutor } from "../storage/repository";
import { CardOpsChatOrchestrator } from "./chatOrchestrator";
import { planStructuredGoal } from "./goalPlanner";

declare global {
  namespace Cloudflare {
    interface Env {
      BELO_MCP_AUTH_TOKEN?: string;
      CARDOPS_API_TOKEN?: string;
      SERPER_API_KEY?: string;
      BROWSER?: BrowserRunBindingLike;
    }
  }
}

export type AppEnv = Cloudflare.Env;

export interface CardOpsAgentState {
  accountId: string;
  lastSyncedAtIso: string | null;
  lastEventType: string | null;
}

/**
 * Single authoritative Durable Object per authenticated Belo account.
 * Coordinates conversational sessions, OAuth/Bearer Belo MCP sessions,
 * SQLite immutable proposals, guardrails, $1 AI budget cap, voice turns,
 * and scheduled 2FA reconciliation.
 */
export class CardOpsAgent extends Agent<AppEnv, CardOpsAgentState> {
  initialState: CardOpsAgentState = {
    accountId: "belo-primary",
    lastSyncedAtIso: null,
    lastEventType: null,
  };

  private repo: AccountRepository | null = null;

  private getRepository(): AccountRepository {
    if (!this.repo) {
      const sqlExec: ISqlExecutor = {
        exec: <T = Record<string, unknown>>(
          query: string,
          ...bindings: unknown[]
        ) => {
          const cursor = this.ctx.storage.sql.exec(
            query,
            ...(bindings as Parameters<SqlStorage["exec"]>[1][])
          );
          return {
            toArray: () => cursor.toArray() as T[],
          };
        },
      };
      this.repo = new AccountRepository(sqlExec);
      this.repo.initSchema();
    }
    return this.repo;
  }

  private getBeloConnectionStatus(): {
    connected: boolean;
    mode: "oauth" | "token" | "authenticating" | "unlinked";
    serverId?: string;
    serverUrl?: string;
  } {
    const serverEntries = Object.entries(this.getMcpServers().servers);
    const readyEntry = serverEntries.find(
      ([, s]) => s.name === "belo" && s.state === "ready"
    );
    if (readyEntry) {
      const [id, readyOauth] = readyEntry;
      return {
        connected: true,
        mode: "oauth",
        serverId: id,
        serverUrl: readyOauth.server_url,
      };
    }

    const savedToken = this.getRepository().getFlag("belo_oauth_access_token");
    if (savedToken) {
      return {
        connected: true,
        mode: "token",
        serverUrl:
          this.getRepository().getFlag("belo_mcp_server_url") ||
          this.env.BELO_MCP_URL ||
          "https://api.belo.app/mcp",
      };
    }

    if (this.env.BELO_MCP_AUTH_TOKEN?.trim() && this.env.BELO_MCP_URL?.trim()) {
      return {
        connected: true,
        mode: "token",
        serverUrl: this.env.BELO_MCP_URL,
      };
    }

    const pendingEntry = serverEntries.find(([, s]) => s.name === "belo");
    if (pendingEntry) {
      const [id, pendingOauth] = pendingEntry;
      return {
        connected: false,
        mode: "authenticating",
        serverId: id,
        serverUrl: pendingOauth.server_url,
      };
    }

    return {
      connected: false,
      mode: "unlinked",
      serverUrl: this.env.BELO_MCP_URL || "https://api.belo.app/mcp",
    };
  }

  private createBeloPort(): IBeloMcpPort {
    const status = this.getBeloConnectionStatus();
    if (status.mode === "oauth" && status.serverId) {
      const serverId = status.serverId;
      return new AgentManagedBeloMcpAdapter({
        caller: async (toolName, args) =>
          this.mcp.callTool({
            serverId,
            name: toolName,
            arguments: args,
          }),
        listToolsFn: () =>
          this.mcp
            .listTools()
            .filter((t) => t.serverId === serverId)
            .map((t) => t.name),
      });
    }

    if (status.mode === "token") {
      const savedToken = this.getRepository().getFlag("belo_oauth_access_token");
      const savedUrl = this.getRepository().getFlag("belo_mcp_server_url");
      return new LiveBeloMcpAdapter({
        serverUrl: savedUrl || this.env.BELO_MCP_URL || "https://mcp.belo.app/mcp",
        authToken: savedToken || this.env.BELO_MCP_AUTH_TOKEN,
      });
    }

    throw new BeloMcpError(
      "Tu cuenta de Belo aún no está vinculada. Abre Preferencias → «Vincular cuenta Belo (1 clic)» para autorizar la conexión segura.",
      { code: "BELO_OAUTH_REQUIRED", statusCode: 401 }
    );
  }

  private createFinancialService(belo: IBeloMcpPort): CardOpsFinancialService {
    return new CardOpsFinancialService({
      repo: this.getRepository(),
      belo,
      config: {
        maxAiBudgetUsd: this.env.MAX_AI_BUDGET_USD ?? "1.00",
        maxLiveOperationUsd: this.env.MAX_LIVE_OPERATION_USD ?? "1.00",
        serperApiKey: this.env.SERPER_API_KEY,
        browserBinding: this.env.BROWSER,
      },
      onScheduleReconciliation: async (proposalId: string) => {
        await this.schedule(15, "reconcilePendingProposal", {
          proposalId,
          attempt: 1,
        });
      },
    });
  }

  private emitStructuredEvent(eventType: string, payload: unknown): void {
    const evt = {
      eventId: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      eventType,
      payload,
    };
    try {
      this.broadcast(JSON.stringify(evt));
      this.setState({
        ...this.state,
        lastSyncedAtIso: evt.timestamp,
        lastEventType: eventType,
      });
    } catch {
      // Safe no-op if no active WebSocket connections
    }
  }

  async reconcilePendingProposal(data: {
    proposalId: string;
    attempt: number;
  }): Promise<void> {
    let belo: IBeloMcpPort | null = null;
    try {
      belo = this.createBeloPort();
      const service = this.createFinancialService(belo);
      const outcome = await service.verifyProposalOrTransaction(
        this.name || "belo-primary",
        data.proposalId
      );
      if (outcome.status === "confirmed") {
        this.emitStructuredEvent("operation.confirmed", outcome);
      } else if (outcome.status === "failed" || outcome.status === "rejected") {
        this.emitStructuredEvent("operation.failed", outcome);
      } else if (data.attempt < 6) {
        await this.schedule(20, "reconcilePendingProposal", {
          proposalId: data.proposalId,
          attempt: data.attempt + 1,
        });
      }
    } catch {
      if (data.attempt < 4) {
        await this.schedule(30, "reconcilePendingProposal", {
          proposalId: data.proposalId,
          attempt: data.attempt + 1,
        });
      }
    } finally {
      if (belo) await belo.close();
    }
  }

  private async handleVoiceTurn(
    accountId: string,
    body: {
      audioBase64?: string;
      audioMimeType?: string;
      ttsOnlyText?: string;
      transcript?: string;
      history?: Array<{ role: "user" | "assistant"; content: string }>;
      contextScope?: AgentContextScope;
      clientState: ClientFinancialSnapshot;
      synthesizeAudio?: boolean;
    },
    belo: IBeloMcpPort,
    financial: CardOpsFinancialService
  ): Promise<Response> {
    const repo = this.getRepository();
    const maxBudget = this.env.MAX_AI_BUDGET_USD ?? "1.00";
    const budget = repo.getAiBudget(maxBudget);
    if (isAiBudgetExceeded(budget.spentUsd, maxBudget)) {
      throw new BeloMcpError(
        `Se alcanzó el tope de presupuesto IA configurado (US$ ${maxBudget}).`,
        { code: "AI_BUDGET_EXCEEDED", statusCode: 429 }
      );
    }

    if (body.ttsOnlyText) {
      const audioBase64 = await synthesizeSpanishSpeech({
        ai: this.env.AI,
        repo,
        text: body.ttsOnlyText,
      });
      return Response.json({ ok: true, transcript: "", audioBase64 });
    }

    let userTranscript = body.transcript?.trim() ?? "";
    if (!userTranscript && body.audioBase64) {
      const sttOut = await transcribeAudioWithFallback({
        ai: this.env.AI,
        repo,
        audioBase64: body.audioBase64,
        audioMimeType: body.audioMimeType,
      });
      userTranscript = sttOut.transcript;
    }

    if (!userTranscript) {
      return Response.json(
        {
          ok: false,
          code: "EMPTY_VOICE",
          error:
            "Disculpa, no alcancé a escucharte claro. ¿Me lo repites un poco más cerca?",
        },
        { status: 400 }
      );
    }

    const aiProvider = new WorkersAiInferenceProvider(
      this.env.AI,
      "@cf/openai/gpt-oss-120b",
      this.env.DEFAULT_AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
    );
    const orchestrator = new CardOpsChatOrchestrator({
      repo,
      belo,
      financial,
      ai: aiProvider,
      maxAiBudgetUsd: maxBudget,
    });

    const chatRes = await orchestrator.handleChatTurn(accountId, {
      message: userTranscript,
      history: body.history,
      contextScope: body.contextScope,
      clientState: body.clientState,
    });

    let ttsAudioBase64: string | undefined;
    if (body.synthesizeAudio !== false && chatRes.replyText) {
      ttsAudioBase64 = await synthesizeSpanishSpeech({
        ai: this.env.AI,
        repo,
        text: chatRes.replyText,
      });
    }

    return Response.json({
      ok: true,
      transcript: userTranscript,
      chat: chatRes,
      audioBase64: ttsAudioBase64,
    });
  }

  async onRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const accountId =
      request.headers.get("x-cardops-account-id") || "belo-primary";

    // Connection management endpoints (do not require an already-active Belo session)
    if (request.method === "GET" && url.pathname === "/internal/belo-status") {
      return Response.json({
        ok: true,
        ...this.getBeloConnectionStatus(),
        aiBudget: this.getRepository().getAiBudget(
          this.env.MAX_AI_BUDGET_USD ?? "1.00"
        ),
      });
    }

    if (request.method === "POST" && url.pathname === "/internal/belo-disconnect") {
      this.getRepository().setFlag("belo_oauth_access_token", "");
      for (const [existingId, existing] of Object.entries(
        this.getMcpServers().servers
      )) {
        if (existing.name === "belo") {
          await this.removeMcpServer(existingId).catch(() => {});
        }
      }
      return Response.json({
        ok: true,
        connected: false,
        mode: "unlinked",
        message: "Sesión de Belo desconectada.",
      });
    }

    if (request.method === "POST" && url.pathname === "/internal/belo-connect") {
      const body = (await request.json().catch(() => ({}))) as {
        serverUrl?: string;
        callbackHost?: string;
        token?: string;
      };
      if (body.token?.trim()) {
        const repo = this.getRepository();
        if (body.serverUrl?.trim()) {
          repo.setFlag("belo_mcp_server_url", body.serverUrl.trim());
        }
        repo.setFlag("belo_oauth_access_token", body.token.trim());
        return Response.json({
          ok: true,
          state: "ready",
          serverId: "belo-token",
          message: "Token MCP de Belo guardado de forma segura en tu Durable Object.",
        });
      }
      const targetUrl =
        body.serverUrl?.trim() ||
        this.env.BELO_MCP_URL?.trim() ||
        "https://mcp.belo.app/mcp";
      const callbackHost = body.callbackHost?.trim() || "http://localhost:8787";

      // Remove stale non-ready server rows before re-initiating OAuth
      for (const [existingId, existing] of Object.entries(
        this.getMcpServers().servers
      )) {
        if (existing.name === "belo" && existing.state !== "ready") {
          await this.removeMcpServer(existingId).catch(() => {});
        }
      }

      const result = await this.addMcpServer("belo", targetUrl, {
        callbackHost,
      });

      if (result.state === "authenticating") {
        return Response.json({
          ok: true,
          state: "authenticating",
          serverId: result.id,
          authUrl: result.authUrl,
          message:
            "Abre el enlace seguro de Belo para autorizar tu cuenta en 1 clic.",
        });
      }

      return Response.json({
        ok: true,
        state: "ready",
        serverId: result.id,
        message: "Cuenta de Belo conectada y lista en CardOps.",
      });
    }

    // Goal persistence endpoint (local SQLite inside Durable Object; does not require Belo MCP call)
    if (request.method === "POST" && url.pathname === "/internal/goals-save") {
      const body = (await request.json()) as SaveGoalRequest;
      const hunterService = new CardOpsFinancialService({
        repo: this.getRepository(),
        belo: {} as IBeloMcpPort,
        config: {
          maxAiBudgetUsd: this.env.MAX_AI_BUDGET_USD ?? "1.00",
          maxLiveOperationUsd: this.env.MAX_LIVE_OPERATION_USD ?? "1.00",
          serperApiKey: this.env.SERPER_API_KEY,
          browserBinding: this.env.BROWSER,
        },
      });
      return Response.json(hunterService.saveGoalExplicitly(accountId, body));
    }

    if (request.method === "POST" && url.pathname === "/internal/goals-plan") {
      const body = (await request.json()) as GoalPlanRequest;
      const aiProvider = new WorkersAiInferenceProvider(
        this.env.AI,
        "@cf/openai/gpt-oss-120b",
        this.env.DEFAULT_AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
      );
      return Response.json(
        await planStructuredGoal({
          req: body,
          ai: aiProvider,
          repo: this.getRepository(),
          maxAiBudgetUsd: this.env.MAX_AI_BUDGET_USD ?? "1.00",
        })
      );
    }

    if (
      request.method === "POST" &&
      url.pathname === "/internal/obligations-save"
    ) {
      const body = (await request.json()) as SaveObligationsRequest & {
        dismissMatchId?: string;
      };
      const localSvc = new CardOpsFinancialService({
        repo: this.getRepository(),
        belo: {} as IBeloMcpPort,
        config: {
          maxAiBudgetUsd: this.env.MAX_AI_BUDGET_USD ?? "1.00",
          maxLiveOperationUsd: this.env.MAX_LIVE_OPERATION_USD ?? "1.00",
        },
      });
      return Response.json(localSvc.saveObligationExplicitly(accountId, body));
    }

    let belo: IBeloMcpPort | null = null;
    try {
      belo = this.createBeloPort();
      const financial = this.createFinancialService(belo);

      if (request.method === "GET" && url.pathname === "/internal/context") {
        const goalId = url.searchParams.get("goalId") || "goal-laptop";
        const ctx = await financial.fetchLiveContext(accountId, goalId);
        this.emitStructuredEvent("financial.context.updated", {
          operatingBalanceCents: ctx.operatingBalanceCents,
          fetchedAtIso: ctx.fetchedAtIso,
        });
        return Response.json(ctx);
      }

      if (request.method === "POST" && url.pathname === "/internal/chat") {
        const body = (await request.json()) as AgentChatRequest;
        const aiProvider = new WorkersAiInferenceProvider(
          this.env.AI,
          "@cf/openai/gpt-oss-120b",
          this.env.DEFAULT_AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
        );
        const orchestrator = new CardOpsChatOrchestrator({
          repo: this.getRepository(),
          belo,
          financial,
          ai: aiProvider,
          maxAiBudgetUsd: this.env.MAX_AI_BUDGET_USD ?? "1.00",
        });
        const chatRes = await orchestrator.handleChatTurn(accountId, body);
        if (chatRes.activeProposal) {
          this.emitStructuredEvent(
            chatRes.activeProposal.status === "blocked"
              ? "proposal.blocked"
              : "proposal.created",
            chatRes.activeProposal
          );
        }
        return Response.json(chatRes);
      }

      if (request.method === "POST" && url.pathname === "/internal/voice") {
        const body = (await request.json()) as {
          audioBase64?: string;
          transcript?: string;
          history?: Array<{ role: "user" | "assistant"; content: string }>;
          contextScope?: AgentContextScope;
          clientState: ClientFinancialSnapshot;
          synthesizeAudio?: boolean;
        };
        return await this.handleVoiceTurn(accountId, body, belo, financial);
      }

      if (request.method === "POST" && url.pathname === "/internal/preview") {
        const body = (await request.json()) as PreviewOperationRequest;
        const previewRes = await financial.previewOperation(
          accountId,
          body.operation,
          body.clientState
        );
        this.emitStructuredEvent(
          previewRes.ok ? "proposal.created" : "proposal.blocked",
          previewRes.proposal
        );
        return Response.json(previewRes, { status: previewRes.ok ? 200 : 422 });
      }

      if (request.method === "POST" && url.pathname === "/internal/authorize") {
        const body = (await request.json()) as AuthorizeOperationRequest;
        const authRes = await financial.authorizeProposal(accountId, body);
        this.emitStructuredEvent("operation.awaiting_2fa", authRes);
        return Response.json(authRes);
      }

      if (request.method === "POST" && url.pathname === "/internal/verify") {
        const body = (await request.json()) as {
          id: string;
          reserveCents?: number;
          goalCents?: number;
        };
        const verifyRes = await financial.verifyProposalOrTransaction(
          accountId,
          body.id,
          body.reserveCents,
          body.goalCents
        );
        if (verifyRes.status === "confirmed") {
          this.emitStructuredEvent("operation.confirmed", verifyRes);
        }
        return Response.json(verifyRes);
      }

      if (request.method === "POST" && url.pathname === "/internal/pix-terms") {
        const body = (await request.json()) as AcceptPixTermsRequest;
        const termsRes = await financial.acceptPixTermsExplicitly(
          accountId,
          body
        );
        return Response.json(termsRes);
      }

      if (request.method === "POST" && url.pathname === "/internal/goals-hunt") {
        const body = (await request.json()) as GoalHuntRequest;
        return Response.json(await financial.huntGoalOffers(accountId, body));
      }

      return Response.json(
        { ok: false, error: "Ruta interna no encontrada" },
        { status: 404 }
      );
    } catch (err) {
      if (err instanceof BeloMcpError) {
        return Response.json(
          {
            ok: false,
            code: err.code,
            error: err.message,
            hint: err.hint,
          },
          { status: err.statusCode }
        );
      }
      return Response.json(
        {
          ok: false,
          code: "INTERNAL_ERROR",
          error:
            err instanceof Error
              ? err.message
              : "Error interno en CardOpsAgent.",
        },
        { status: 500 }
      );
    } finally {
      if (belo) await belo.close();
    }
  }
}
