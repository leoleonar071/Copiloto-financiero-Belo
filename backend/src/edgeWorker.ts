import { DurableObject } from "cloudflare:workers";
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
} from "../../src/domain/contracts";
import type { BrowserRunBindingLike } from "./search/offerSearchProvider";
import { CardOpsChatOrchestrator } from "./agent/chatOrchestrator";
import { planStructuredGoal } from "./agent/goalPlanner";
import { isAiBudgetExceeded, WorkersAiInferenceProvider } from "./ai/provider";
import {
  synthesizeSpanishSpeech,
  streamSpanishSpeech,
  transcribeAudioWithFallback,
} from "./ai/voicePipeline";
import type { IBeloMcpPort } from "./belo/mcpAdapter";
import {
  BeloConfirmOutcomeSchema,
  BeloMcpError,
  BeloPixPreviewSchema,
  BeloSwapPreviewSchema,
  BeloTransactionSchema,
  BeloTransferNetworkSchema,
  BeloTransferPreviewSchema,
  normalizeBeloMcpToolResult,
  RawBeloConfirmOutcome,
  RawBeloPixPreview,
  RawBeloSwapPreview,
  RawBeloTransaction,
  RawBeloTransferNetwork,
  RawBeloTransferPreview,
} from "./belo/schemas";
import { CardOpsFinancialService } from "./operations/engine";
import { resolveAuthenticatedAccount } from "./security/auth";
import { AccountRepository, ISqlExecutor } from "./storage/repository";

export interface EdgeEnv {
  CARDOPS_AGENT: DurableObjectNamespace<CardOpsAgent>;
  AI: Ai;
  BELO_MCP_URL?: string;
  BELO_MCP_AUTH_TOKEN?: string;
  CARDOPS_API_TOKEN?: string;
  DEFAULT_AI_MODEL?: string;
  FALLBACK_AI_MODEL?: string;
  MAX_AI_BUDGET_USD?: string;
  MAX_LIVE_OPERATION_USD?: string;
  CORS_ALLOWED_ORIGINS?: string;
  SERPER_API_KEY?: string;
  BROWSER?: BrowserRunBindingLike;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function generatePkcePair(): Promise<{
  verifier: string;
  challenge: string;
}> {
  const rand = new Uint8Array(32);
  crypto.getRandomValues(rand);
  const verifier = base64UrlEncode(rand);
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier)
  );
  return { verifier, challenge: base64UrlEncode(new Uint8Array(hash)) };
}

function parseJsonRpcPayload(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (trimmed.startsWith("event:") || trimmed.includes("\ndata:")) {
    const lines = trimmed.split(/\r?\n/);
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i].trim();
      if (line.startsWith("data:")) {
        const jsonPart = line.slice(5).trim();
        if (jsonPart) {
          try {
            return JSON.parse(jsonPart);
          } catch {
            // inspect earlier frame
          }
        }
      }
    }
  }
  return JSON.parse(trimmed);
}

class EdgeStreamableHttpBeloPort implements IBeloMcpPort {
  private readonly serverUrl: string;
  private bearerToken: string;
  private readonly onUnauthorizedRefresh?: () => Promise<string | null>;
  private mcpSessionId: string | null = null;
  private initialized = false;

  constructor(
    serverUrl: string,
    bearerToken: string,
    onUnauthorizedRefresh?: () => Promise<string | null>
  ) {
    this.serverUrl = serverUrl;
    this.bearerToken = bearerToken.toLowerCase().startsWith("bearer ")
      ? bearerToken
      : `Bearer ${bearerToken}`;
    this.onUnauthorizedRefresh = onUnauthorizedRefresh;
  }

  private async rpcCall(
    method: string,
    params: Record<string, unknown>,
    retried = false
  ): Promise<unknown> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: this.bearerToken,
    };
    if (this.mcpSessionId) {
      headers["Mcp-Session-Id"] = this.mcpSessionId;
    }

    let res: Response;
    try {
      res = await fetch(this.serverUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: crypto.randomUUID(),
          method,
          params,
        }),
      });
    } catch {
      throw new BeloMcpError("Conexión de red hacia Belo interrumpida.", {
        code: "BELO_TRANSPORT_ERROR",
        statusCode: 504,
      });
    }

    const sid = res.headers.get("Mcp-Session-Id");
    if (sid) this.mcpSessionId = sid;

    if ((res.status === 401 || res.status === 403) && !retried && this.onUnauthorizedRefresh) {
      const fresh = await this.onUnauthorizedRefresh();
      if (fresh) {
        this.bearerToken = fresh.toLowerCase().startsWith("bearer ")
          ? fresh
          : `Bearer ${fresh}`;
        this.mcpSessionId = null;
        return this.rpcCall(method, params, true);
      }
    }

    if (res.status === 401 || res.status === 403) {
      throw new BeloMcpError(
        "Sesión de Belo expirada o sin permisos. Vincula tu cuenta en Preferencias.",
        { code: "BELO_UNAUTHORIZED", statusCode: 401 }
      );
    }
    if (!res.ok) {
      throw new BeloMcpError(`Belo respondió HTTP ${res.status}.`, {
        code: "BELO_HTTP_ERROR",
        statusCode: 502,
      });
    }

    const rpc = parseJsonRpcPayload(await res.text()) as {
      result?: unknown;
      error?: { message?: string };
    };
    if (rpc.error) {
      throw new BeloMcpError(
        rpc.error.message || "Belo rechazó la solicitud MCP.",
        { code: "BELO_RPC_ERROR", statusCode: 422 }
      );
    }
    return rpc.result;
  }

  private async callTool(
    name: string,
    args: Record<string, unknown> = {}
  ): Promise<unknown> {
    if (!this.initialized) {
      await this.rpcCall("initialize", {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "cardops-cloudflare-edge", version: "4.0.0" },
      });
      this.initialized = true;
    }
    const cleanArgs = Object.fromEntries(
      Object.entries(args).filter(([, v]) => v !== undefined)
    );
    const result = await this.rpcCall("tools/call", {
      name,
      arguments: cleanArgs,
    });

    return normalizeBeloMcpToolResult(result);
  }

  async discoverTools(): Promise<string[]> {
    const res = (await this.rpcCall("tools/list", {})) as {
      tools?: Array<{ name: string }>;
    };
    return (res.tools ?? []).map((t) => t.name);
  }
  async getBalances(): Promise<unknown> {
    return this.callTool("belo_get_balances");
  }
  async getDepositAddresses(currency?: string): Promise<unknown> {
    return this.callTool("belo_get_deposit_addresses", { currency });
  }
  async listTransactions(params?: Record<string, unknown>): Promise<unknown> {
    return this.callTool("belo_list_transactions", params ?? {});
  }
  async getTransaction(transactionId: string): Promise<RawBeloTransaction> {
    const raw = await this.callTool("belo_get_transaction", { transactionId });
    const u =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    return BeloTransactionSchema.parse(u);
  }
  async listContacts(params?: Record<string, unknown>): Promise<unknown> {
    return this.callTool("belo_list_contacts", params ?? {});
  }
  async getContact(contactId: string): Promise<unknown> {
    return this.callTool("belo_get_contact", { contactId });
  }
  async listVaults(currencyCode?: string): Promise<unknown> {
    return this.callTool("belo_list_vaults", { currencyCode });
  }
  async getVault(vaultId: string): Promise<unknown> {
    return this.callTool("belo_get_vault", { vaultId });
  }
  async getTransferNetworks(currency: string): Promise<RawBeloTransferNetwork[]> {
    const raw = await this.callTool("belo_get_transfer_networks", { currency });
    const arr = Array.isArray(raw)
      ? raw
      : raw && typeof raw === "object"
        ? ((raw as Record<string, unknown>).networks ??
            (raw as Record<string, unknown>).data ??
            [])
        : [];
    return Array.isArray(arr)
      ? arr.map((i) => BeloTransferNetworkSchema.parse(i))
      : [];
  }
  async findPixRecipient(address: string): Promise<{ name?: string; raw: unknown }> {
    const raw = await this.callTool("belo_find_pix_recipient", { address });
    const u =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    const name =
      u && typeof u === "object"
        ? ((u as Record<string, unknown>).name as string | undefined)
        : undefined;
    return { name, raw };
  }
  async getPixPayoutPrice(brlAmount?: string): Promise<{ price?: string; raw: unknown }> {
    const raw = await this.callTool("belo_get_pix_payout_price", { brlAmount });
    const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    return {
      price:
        typeof r.price === "string" || typeof r.price === "number"
          ? String(r.price)
          : undefined,
      raw,
    };
  }
  async previewSwap(params: {
    pairCode: string;
    quoteAmount: string;
    quoteCurrency: string;
    type: "BUY" | "SELL";
  }): Promise<RawBeloSwapPreview> {
    const raw = await this.callTool("belo_preview_swap", params);
    const u =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    return BeloSwapPreviewSchema.parse(u);
  }
  async previewTransfer(params: {
    address: string;
    addressType: string;
    currency: string;
    quoteAmount: string;
    quoteCurrency?: string;
  }): Promise<RawBeloTransferPreview> {
    const raw = await this.callTool("belo_preview_transfer", params);
    const u =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    return BeloTransferPreviewSchema.parse(u);
  }
  async previewPixPayout(params: {
    address: string;
    amount: string;
  }): Promise<RawBeloPixPreview> {
    const raw = await this.callTool("belo_preview_pix_payout", params);
    const u =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    return BeloPixPreviewSchema.parse(u);
  }
  async confirmSwap(params: {
    transactionId: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome> {
    return BeloConfirmOutcomeSchema.parse(
      (await this.callTool("belo_confirm_swap", params)) ?? {}
    );
  }
  async confirmTransfer(params: {
    transactionId: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome> {
    return BeloConfirmOutcomeSchema.parse(
      (await this.callTool("belo_confirm_transfer", params)) ?? {}
    );
  }
  async confirmPixPayout(params: {
    transactionId: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome> {
    return BeloConfirmOutcomeSchema.parse(
      (await this.callTool("belo_confirm_pix_payout", params)) ?? {}
    );
  }
  async acceptPixPayoutTerms(params: {
    acceptedTerms: true;
    requestId?: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome> {
    return BeloConfirmOutcomeSchema.parse(
      (await this.callTool("belo_accept_pix_payout_terms", params)) ?? {}
    );
  }
  async close(): Promise<void> {}
}

export class CardOpsAgent extends DurableObject<EdgeEnv> {
  private repo: AccountRepository | null = null;

  constructor(ctx: DurableObjectState, env: EdgeEnv) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.getRepository();
    });
  }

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
          return { toArray: () => cursor.toArray() as T[] };
        },
      };
      this.repo = new AccountRepository(sqlExec);
      this.repo.initSchema();
    }
    return this.repo;
  }

  private resolveCreds(): {
    connected: boolean;
    mode: "oauth" | "token" | "unlinked";
    serverUrl: string;
    token?: string;
  } {
    const repo = this.getRepository();
    const serverUrl =
      repo.getFlag("belo_mcp_server_url") ||
      this.env.BELO_MCP_URL ||
      "https://b2b.belo.app/mcp";
    const signedOut = repo.getFlag("belo_explicitly_signed_out") === "1";
    const oauthToken = repo.getFlag("belo_oauth_access_token");
    if (oauthToken && !signedOut) {
      return { connected: true, mode: "oauth", serverUrl, token: oauthToken };
    }
    if (this.env.BELO_MCP_AUTH_TOKEN?.trim() && !signedOut) {
      return {
        connected: true,
        mode: "token",
        serverUrl,
        token: this.env.BELO_MCP_AUTH_TOKEN.trim(),
      };
    }
    return { connected: false, mode: "unlinked", serverUrl };
  }

  private async refreshBeloOAuthToken(): Promise<string | null> {
    const repo = this.getRepository();
    const refreshToken = repo.getFlag("belo_oauth_refresh_token");
    if (!refreshToken) return null;
    const tokenEndpoint =
      repo.getFlag("belo_oauth_token_endpoint") ||
      "https://bifrost.belo.app/oauth/token";
    const clientId = repo.getFlag("belo_oauth_client_id") || "cardops-mobile";
    try {
      const res = await fetch(tokenEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: refreshToken,
          client_id: clientId,
        }),
      });
      if (!res.ok) {
        if (res.status === 400 || res.status === 401) {
          repo.setFlag("belo_oauth_access_token", "");
          repo.setFlag("belo_oauth_refresh_token", "");
        }
        return null;
      }
      const data = (await res.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
      };
      if (!data.access_token) return null;
      repo.setFlag("belo_oauth_access_token", data.access_token);
      if (data.refresh_token) {
        repo.setFlag("belo_oauth_refresh_token", data.refresh_token);
      }
      if (typeof data.expires_in === "number" && data.expires_in > 0) {
        repo.setFlag(
          "belo_oauth_expires_at",
          String(Date.now() + data.expires_in * 1000)
        );
      }
      return data.access_token;
    } catch {
      return null;
    }
  }

  private async createBeloPort(): Promise<IBeloMcpPort> {
    const repo = this.getRepository();
    const expiresAt = Number(repo.getFlag("belo_oauth_expires_at") || "0");
    if (expiresAt > 0 && Date.now() > expiresAt - 60_000) {
      await this.refreshBeloOAuthToken();
    }
    const c = this.resolveCreds();
    if (!c.connected || !c.token) {
      throw new BeloMcpError(
        "Sesión de Belo cerrada. Abre Preferencias → «Conectar cuenta Belo» para volver a vincular.",
        { code: "BELO_OAUTH_REQUIRED", statusCode: 401 }
      );
    }
    return new EdgeStreamableHttpBeloPort(c.serverUrl, c.token, () =>
      this.refreshBeloOAuthToken()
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
        this.getRepository().setFlag("pending_alarm_proposal_id", proposalId);
        await this.ctx.storage.setAlarm(Date.now() + 45_000);
      },
    });
  }

  override async alarm(): Promise<void> {
    const repo = this.getRepository();
    const proposalId = repo.getFlag("pending_alarm_proposal_id");
    if (!proposalId) return;
    try {
      const outcome = await this.createFinancialService(
        await this.createBeloPort()
      ).verifyProposalOrTransaction("belo-primary", proposalId);
      if (
        outcome.status === "confirmed" ||
        outcome.status === "failed" ||
        outcome.status === "rejected"
      ) {
        repo.setFlag("pending_alarm_proposal_id", "");
      }
    } catch {
      // Remain recoverable via verify endpoint
    }
  }

  private async startOAuth(
    targetServerUrl: string,
    callbackOrigin: string
  ): Promise<Response> {
    const repo = this.getRepository();
    repo.setFlag("belo_mcp_server_url", targetServerUrl);
    repo.setFlag("belo_explicitly_signed_out", "0");
    let mcpUrl: URL;
    try {
      mcpUrl = new URL(targetServerUrl);
    } catch {
      throw new BeloMcpError("URL del servidor MCP de Belo inválida.", {
        code: "INVALID_MCP_URL",
        statusCode: 400,
      });
    }

    let authServerOrigin =
      mcpUrl.hostname === "b2b.belo.app" || mcpUrl.hostname.endsWith(".belo.app")
        ? "https://bifrost.belo.app"
        : mcpUrl.origin;

    const prmRes = await fetch(
      `${mcpUrl.origin}/.well-known/oauth-protected-resource`
    ).catch(() => null);
    if (prmRes && prmRes.ok) {
      const prm = (await prmRes.json().catch(() => null)) as {
        authorization_servers?: string[];
      } | null;
      if (prm?.authorization_servers?.[0]) {
        authServerOrigin = prm.authorization_servers[0].replace(/\/+$/, "");
      }
    }

    const metaRes = await fetch(
      `${authServerOrigin}/.well-known/oauth-authorization-server`
    ).catch(() => null);
    if (!metaRes || !metaRes.ok) {
      throw new BeloMcpError(
        "El endpoint MCP indicado requiere un Token Bearer directo o una URL MCP con OAuth habilitado.",
        { code: "OAUTH_DISCOVERY_UNAVAILABLE", statusCode: 422 }
      );
    }
    const meta = (await metaRes.json()) as {
      authorization_endpoint: string;
      token_endpoint: string;
      registration_endpoint?: string;
    };
    const callbackUrl = `${callbackOrigin}/agents/card-ops-agent/belo-primary/callback`;
    let clientId = repo.getFlag("belo_oauth_web_client_id") || "cardops-mobile";
    if (meta.registration_endpoint) {
      const regRes = await fetch(meta.registration_endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_name: "CardOps Financial Copilot",
          redirect_uris: [callbackUrl],
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
          token_endpoint_auth_method: "none",
        }),
      });
      if (regRes.ok) {
        const regJson = (await regRes.json()) as { client_id?: string };
        if (regJson.client_id) {
          clientId = regJson.client_id;
          repo.setFlag("belo_oauth_web_client_id", clientId);
        }
      }
    }
    const { verifier, challenge } = await generatePkcePair();
    const state = crypto.randomUUID();
    repo.setFlag(
      "belo_oauth_pending",
      JSON.stringify({
        state,
        verifier,
        clientId,
        tokenEndpoint: meta.token_endpoint,
        callbackUrl,
      })
    );
    const authUrl = new URL(meta.authorization_endpoint);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", callbackUrl);
    authUrl.searchParams.set("code_challenge", challenge);
    authUrl.searchParams.set("code_challenge_method", "S256");
    authUrl.searchParams.set("state", state);
    return Response.json({
      ok: true,
      state: "authenticating",
      serverId: "belo-oauth",
      authUrl: authUrl.toString(),
      message: "Autoriza tu cuenta de Belo en el navegador.",
    });
  }

  private async completeOAuth(url: URL): Promise<Response> {
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const repo = this.getRepository();
    const raw = repo.getFlag("belo_oauth_pending");
    if (!code || !state || !raw) {
      return new Response("Solicitud OAuth inválida.", { status: 400 });
    }
    const pending = JSON.parse(raw) as {
      state: string;
      verifier: string;
      clientId: string;
      tokenEndpoint: string;
      callbackUrl: string;
    };
    if (pending.state !== state) {
      return new Response("Estado OAuth inválido.", { status: 403 });
    }
    const tokRes = await fetch(pending.tokenEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: pending.clientId,
        redirect_uri: pending.callbackUrl,
        code_verifier: pending.verifier,
      }),
    });
    if (!tokRes.ok) {
      return new Response("Error al canjear código OAuth.", { status: 502 });
    }
    const tokData = (await tokRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!tokData.access_token) {
      return new Response("Respuesta sin access_token.", { status: 502 });
    }
    repo.setFlag("belo_oauth_access_token", tokData.access_token);
    repo.setFlag("belo_oauth_client_id", pending.clientId);
    repo.setFlag("belo_oauth_token_endpoint", pending.tokenEndpoint);
    if (tokData.refresh_token) {
      repo.setFlag("belo_oauth_refresh_token", tokData.refresh_token);
    }
    if (typeof tokData.expires_in === "number" && tokData.expires_in > 0) {
      repo.setFlag(
        "belo_oauth_expires_at",
        String(Date.now() + tokData.expires_in * 1000)
      );
    }
    repo.setFlag("belo_explicitly_signed_out", "0");
    repo.setFlag("belo_oauth_pending", "");
    return new Response(
      '<!doctype html><html lang="es"><body style="background:#0B0C0E;color:#F3F4F6;font-family:system-ui;display:grid;place-items:center;min-height:100vh;margin:0"><div style="border:1px solid #23262D;border-radius:16px;padding:28px;max-width:380px;text-align:center"><h2>Cuenta de Belo vinculada</h2><p style="color:#9CA3AF">Ya puedes volver a CardOps.</p></div></body></html>',
      { headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const accountId =
      request.headers.get("x-cardops-account-id") || "belo-primary";
    try {
      if (url.pathname === "/internal/oauth-callback") {
        return await this.completeOAuth(url);
      }
      if (url.pathname === "/internal/belo-status") {
        const creds = this.resolveCreds();
        return Response.json({
          ok: true,
          connected: creds.connected,
          mode: creds.mode,
          serverUrl: creds.serverUrl,
          aiBudget: this.getRepository().getAiBudget(
            this.env.MAX_AI_BUDGET_USD ?? "1.00"
          ),
        });
      }
      if (url.pathname === "/internal/belo-disconnect") {
        const repo = this.getRepository();
        repo.setFlag("belo_oauth_access_token", "");
        repo.setFlag("belo_oauth_refresh_token", "");
        repo.setFlag("belo_oauth_expires_at", "");
        repo.setFlag("belo_oauth_pending", "");
        repo.setFlag("belo_explicitly_signed_out", "1");
        return Response.json({
          ok: true,
          connected: false,
          mode: "unlinked",
          message: "Sesión de Belo desconectada. Puedes conectar otra cuenta cuando quieras.",
        });
      }
      if (url.pathname === "/internal/belo-connect") {
        const body = (await request.json().catch(() => ({}))) as {
          serverUrl?: string;
          callbackHost?: string;
          token?: string;
          refreshToken?: string;
          clientId?: string;
          tokenEndpoint?: string;
          expiresAt?: number;
        };
        const repo = this.getRepository();
        repo.setFlag("belo_explicitly_signed_out", "0");
        if (body.token?.trim()) {
          if (body.serverUrl?.trim()) {
            repo.setFlag("belo_mcp_server_url", body.serverUrl.trim());
          }
          repo.setFlag("belo_oauth_access_token", body.token.trim());
          if (body.refreshToken?.trim()) {
            repo.setFlag("belo_oauth_refresh_token", body.refreshToken.trim());
          }
          if (body.clientId?.trim()) {
            repo.setFlag("belo_oauth_client_id", body.clientId.trim());
          }
          if (body.tokenEndpoint?.trim()) {
            repo.setFlag("belo_oauth_token_endpoint", body.tokenEndpoint.trim());
          }
          if (typeof body.expiresAt === "number" && body.expiresAt > 0) {
            repo.setFlag("belo_oauth_expires_at", String(body.expiresAt));
          }
          return Response.json({
            ok: true,
            state: "ready",
            serverId: "belo-token",
            message: "Sesión de Belo vinculada y activa en Cloudflare.",
          });
        }
        const creds = this.resolveCreds();
        if (creds.mode === "token") {
          return Response.json({
            ok: true,
            state: "ready",
            serverId: "belo-token",
            message: "Conectado mediante sesión configurada en el Worker.",
          });
        }
        return await this.startOAuth(
          body.serverUrl?.trim() || creds.serverUrl,
          body.callbackHost?.trim() ||
            "https://cardops-agent-backend.cardops-belo.workers.dev"
        );
      }

      if (url.pathname === "/internal/goals-save") {
        const body = (await request.json()) as SaveGoalRequest;
        const localSvc = new CardOpsFinancialService({
          repo: this.getRepository(),
          belo: {} as IBeloMcpPort,
          config: {
            maxAiBudgetUsd: this.env.MAX_AI_BUDGET_USD ?? "1.00",
            maxLiveOperationUsd: this.env.MAX_LIVE_OPERATION_USD ?? "1.00",
            serperApiKey: this.env.SERPER_API_KEY,
            browserBinding: this.env.BROWSER,
          },
        });
        return Response.json(localSvc.saveGoalExplicitly(accountId, body));
      }

      if (url.pathname === "/internal/goals-plan") {
        const body = (await request.json()) as GoalPlanRequest;
        return Response.json(
          await planStructuredGoal({
            req: body,
            ai: new WorkersAiInferenceProvider(
              this.env.AI,
              "@cf/openai/gpt-oss-120b",
              this.env.DEFAULT_AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
            ),
            repo: this.getRepository(),
            maxAiBudgetUsd: this.env.MAX_AI_BUDGET_USD ?? "1.00",
          })
        );
      }

      if (url.pathname === "/internal/obligations-save") {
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

      const belo = await this.createBeloPort();
      const financial = this.createFinancialService(belo);

      if (url.pathname === "/internal/context") {
        return Response.json(
          await financial.fetchLiveContext(
            accountId,
            url.searchParams.get("goalId") || "goal-laptop"
          )
        );
      }
      if (url.pathname === "/internal/chat") {
        const body = (await request.json()) as AgentChatRequest;
        const orch = new CardOpsChatOrchestrator({
          repo: this.getRepository(),
          belo,
          financial,
          ai: new WorkersAiInferenceProvider(
            this.env.AI,
            "@cf/openai/gpt-oss-120b",
            this.env.DEFAULT_AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
          ),
          maxAiBudgetUsd: this.env.MAX_AI_BUDGET_USD ?? "1.00",
        });
        return Response.json(await orch.handleChatTurn(accountId, body));
      }
      if (url.pathname === "/internal/voice") {
        const body = (await request.json()) as {
          audioBase64?: string;
          audioMimeType?: string;
          transcript?: string;
          synthesizeAudio?: boolean;
          ttsOnlyText?: string;
          history?: Array<{ role: "user" | "assistant"; content: string }>;
          contextScope?: AgentContextScope;
          clientState?: ClientFinancialSnapshot;
        };
        const repo = this.getRepository();
        const maxBudget = this.env.MAX_AI_BUDGET_USD ?? "1.00";
        if (
          isAiBudgetExceeded(repo.getAiBudget(maxBudget).spentUsd, maxBudget)
        ) {
          throw new BeloMcpError("Presupuesto IA agotado.", {
            code: "AI_BUDGET_EXCEEDED",
            statusCode: 429,
          });
        }

        if (body.ttsOnlyText) {
          const audioBase64 = await synthesizeSpanishSpeech({
            ai: this.env.AI,
            repo,
            text: body.ttsOnlyText,
          });
          return Response.json({
            ok: true,
            transcript: "",
            audioBase64,
          });
        }

        let transcript = body.transcript?.trim() ?? "";
        if (!transcript && body.audioBase64) {
          const sttOut = await transcribeAudioWithFallback({
            ai: this.env.AI,
            repo,
            audioBase64: body.audioBase64,
            audioMimeType: body.audioMimeType,
          });
          transcript = sttOut.transcript;
        }
        if (!transcript) {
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
        const orch = new CardOpsChatOrchestrator({
          repo,
          belo,
          financial,
          ai: new WorkersAiInferenceProvider(
            this.env.AI,
            "@cf/openai/gpt-oss-120b",
            this.env.DEFAULT_AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
          ),
          maxAiBudgetUsd: maxBudget,
        });
        const chatRes = await orch.handleChatTurn(accountId, {
          message: transcript,
          history: body.history,
          contextScope: body.contextScope,
          clientState: body.clientState!,
        });
        const audioBase64 =
          body.synthesizeAudio !== false && chatRes.replyText
            ? await synthesizeSpanishSpeech({
                ai: this.env.AI,
                repo,
                text: chatRes.replyText,
              })
            : undefined;
        return Response.json({
          ok: true,
          transcript,
          chat: chatRes,
          audioBase64,
        });
      }
      if (url.pathname === "/internal/speech") {
        const body = (await request.json().catch(() => ({}))) as {
          text?: string;
        };
        const repo = this.getRepository();
        const maxBudget = this.env.MAX_AI_BUDGET_USD ?? "1.00";
        if (
          isAiBudgetExceeded(repo.getAiBudget(maxBudget).spentUsd, maxBudget)
        ) {
          return Response.json(
            {
              ok: false,
              code: "AI_BUDGET_EXCEEDED",
              error: "Presupuesto IA agotado.",
            },
            { status: 429 }
          );
        }
        return streamSpanishSpeech({
          ai: this.env.AI,
          repo,
          text: body.text ?? "",
        });
      }
      if (url.pathname === "/internal/preview") {
        const body = (await request.json()) as PreviewOperationRequest;
        const res = await financial.previewOperation(
          accountId,
          body.operation,
          body.clientState
        );
        return Response.json(res, { status: res.ok ? 200 : 422 });
      }
      if (url.pathname === "/internal/authorize") {
        return Response.json(
          await financial.authorizeProposal(
            accountId,
            (await request.json()) as AuthorizeOperationRequest
          )
        );
      }
      if (url.pathname === "/internal/verify") {
        const body = (await request.json()) as {
          id: string;
          reserveCents?: number;
          goalCents?: number;
        };
        return Response.json(
          await financial.verifyProposalOrTransaction(
            accountId,
            body.id,
            body.reserveCents,
            body.goalCents
          )
        );
      }
      if (url.pathname === "/internal/pix-terms") {
        return Response.json(
          await financial.acceptPixTermsExplicitly(
            accountId,
            (await request.json()) as AcceptPixTermsRequest
          )
        );
      }
      if (url.pathname === "/internal/goals-hunt") {
        return Response.json(
          await financial.huntGoalOffers(
            accountId,
            (await request.json()) as GoalHuntRequest
          )
        );
      }
      return Response.json({ ok: false, error: "Not found" }, { status: 404 });
    } catch (err) {
      if (err instanceof BeloMcpError) {
        return Response.json(
          { ok: false, code: err.code, error: err.message, hint: err.hint },
          { status: err.statusCode }
        );
      }
      return Response.json(
        {
          ok: false,
          error: err instanceof Error ? err.message : "Error interno",
        },
        { status: 500 }
      );
    }
  }
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-trace-id",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function withCors(res: Response): Response {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) h.set(k, v);
  return new Response(res.body, { status: res.status, headers: h });
}

export default {
  async fetch(request: Request, env: EdgeEnv): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "GET" && path === "/api/health") {
      return withCors(
        Response.json({
          ok: true,
          service: "cardops-agent-backend",
          runtime: "cloudflare-workers-production",
          beloConfigured: Boolean(env.BELO_MCP_URL || env.BELO_MCP_AUTH_TOKEN),
          liveOfferSearchConfigured: Boolean(env.SERPER_API_KEY),
          browserRunConfigured: Boolean(env.BROWSER),
          beloMcpUrl: env.BELO_MCP_URL || "https://b2b.belo.app/mcp",
          defaultModel: env.DEFAULT_AI_MODEL || "@cf/zai-org/glm-4.7-flash",
          fallbackModel: env.FALLBACK_AI_MODEL || "@cf/google/gemma-4-26b-a4b-it",
          maxAiBudgetUsd: env.MAX_AI_BUDGET_USD || "1.00",
          maxLiveOperationUsd: env.MAX_LIVE_OPERATION_USD || "1.00",
          timestamp: new Date().toISOString(),
        })
      );
    }

    if (
      request.method === "GET" &&
      path.startsWith("/agents/") &&
      path.endsWith("/callback")
    ) {
      const stub = env.CARDOPS_AGENT.get(
        env.CARDOPS_AGENT.idFromName("belo-primary")
      );
      return withCors(
        await stub.fetch(
          new Request(`https://cardops.internal/internal/oauth-callback${url.search}`)
        )
      );
    }

    const auth = await resolveAuthenticatedAccount(
      request,
      env.CARDOPS_API_TOKEN
    );
    if (!auth.authenticated) {
      return withCors(
        Response.json(
          { ok: false, code: "UNAUTHORIZED", error: auth.reason ?? "No autorizado" },
          { status: 401 }
        )
      );
    }

    const stub = env.CARDOPS_AGENT.get(
      env.CARDOPS_AGENT.idFromName(auth.accountId)
    );
    const fwd = (internalPath: string, method: "GET" | "POST", body?: unknown) =>
      stub.fetch(
        new Request(`https://cardops.internal${internalPath}`, {
          method,
          headers: {
            "Content-Type": "application/json",
            "x-cardops-account-id": auth.accountId,
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        })
      );

    if (request.method === "GET" && path === "/api/belo/status") {
      return withCors(await fwd("/internal/belo-status", "GET"));
    }
    if (request.method === "POST" && path === "/api/belo/disconnect") {
      return withCors(await fwd("/internal/belo-disconnect", "POST", {}));
    }
    if (request.method === "POST" && path === "/api/belo/connect") {
      const b = (await request.json().catch(() => ({}))) as {
        serverUrl?: string;
        token?: string;
        refreshToken?: string;
        clientId?: string;
        tokenEndpoint?: string;
        expiresAt?: number;
      };
      return withCors(
        await fwd("/internal/belo-connect", "POST", {
          serverUrl: b.serverUrl,
          token: b.token,
          refreshToken: b.refreshToken,
          clientId: b.clientId,
          tokenEndpoint: b.tokenEndpoint,
          expiresAt: b.expiresAt,
          callbackHost: url.origin,
        })
      );
    }
    if (request.method === "GET" && path === "/api/context") {
      const goalId = encodeURIComponent(
        url.searchParams.get("goalId") ?? "goal-laptop"
      );
      return withCors(await fwd(`/internal/context?goalId=${goalId}`, "GET"));
    }
    if (request.method === "POST" && path === "/api/agent/chat") {
      return withCors(await fwd("/internal/chat", "POST", await request.json()));
    }
    if (request.method === "POST" && path === "/api/agent/voice") {
      return withCors(await fwd("/internal/voice", "POST", await request.json()));
    }
    if (request.method === "POST" && path === "/api/speech") {
      const b = (await request.json().catch(() => ({}))) as { text?: string };
      return withCors(await fwd("/internal/speech", "POST", { text: b.text }));
    }
    if (request.method === "POST" && path === "/api/operations/preview") {
      return withCors(await fwd("/internal/preview", "POST", await request.json()));
    }
    if (request.method === "POST" && path === "/api/operations/confirm") {
      return withCors(
        await fwd("/internal/authorize", "POST", await request.json())
      );
    }

    const authMatch = path.match(/^\/api\/operations\/([^/]+)\/authorize$/);
    if (request.method === "POST" && authMatch) {
      const raw = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      return withCors(
        await fwd("/internal/authorize", "POST", {
          ...raw,
          proposalId: decodeURIComponent(authMatch[1]),
        })
      );
    }

    const verMatch = path.match(/^\/api\/operations\/([^/]+)\/verify$/);
    if (request.method === "POST" && verMatch) {
      const raw = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      return withCors(
        await fwd("/internal/verify", "POST", {
          id: decodeURIComponent(verMatch[1]),
          reserveCents: raw.reserveCents,
          goalCents: raw.goalCents,
        })
      );
    }

    const txMatch = path.match(/^\/api\/transactions\/([^/]+)$/);
    if (request.method === "GET" && txMatch) {
      return withCors(
        await fwd("/internal/verify", "POST", {
          id: decodeURIComponent(txMatch[1]),
          reserveCents: Number(url.searchParams.get("reserveCents") ?? 10000),
          goalCents: Number(url.searchParams.get("goalCents") ?? 72000),
        })
      );
    }

    if (request.method === "POST" && path === "/api/operations/pix-terms") {
      return withCors(
        await fwd("/internal/pix-terms", "POST", await request.json())
      );
    }
    if (request.method === "POST" && path === "/api/goals/hunt") {
      return withCors(
        await fwd("/internal/goals-hunt", "POST", await request.json())
      );
    }
    if (request.method === "POST" && path === "/api/goals/save") {
      return withCors(
        await fwd("/internal/goals-save", "POST", await request.json())
      );
    }
    if (request.method === "POST" && path === "/api/goals/plan") {
      return withCors(
        await fwd("/internal/goals-plan", "POST", await request.json())
      );
    }
    if (request.method === "POST" && path === "/api/obligations/save") {
      return withCors(
        await fwd("/internal/obligations-save", "POST", await request.json())
      );
    }

    return withCors(
      Response.json({ ok: false, error: "Not found" }, { status: 404 })
    );
  },
};
