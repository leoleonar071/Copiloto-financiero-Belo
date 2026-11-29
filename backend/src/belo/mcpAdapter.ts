import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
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
} from "./schemas";

export interface IBeloMcpPort {
  discoverTools(): Promise<string[]>;
  getBalances(): Promise<unknown>;
  getDepositAddresses(currency?: string): Promise<unknown>;
  listTransactions(params?: {
    currency?: string;
    from?: string;
    to?: string;
    limit?: number;
    page?: number;
    type?: "deposit" | "withdrawal" | "swap" | "transfer" | "pix_payout";
  }): Promise<unknown>;
  getTransaction(transactionId: string): Promise<RawBeloTransaction>;
  listContacts(params?: { addressType?: string; search?: string }): Promise<unknown>;
  getContact(contactId: string): Promise<unknown>;
  listVaults(currencyCode?: string): Promise<unknown>;
  getVault(vaultId: string): Promise<unknown>;
  getTransferNetworks(currency: string): Promise<RawBeloTransferNetwork[]>;
  findPixRecipient(address: string): Promise<{ name?: string; raw: unknown }>;
  getPixPayoutPrice(brlAmount?: string): Promise<{ price?: string; raw: unknown }>;
  previewSwap(params: {
    pairCode: string;
    quoteAmount: string;
    quoteCurrency: string;
    type: "BUY" | "SELL";
  }): Promise<RawBeloSwapPreview>;
  previewTransfer(params: {
    address: string;
    addressType: string;
    currency: string;
    quoteAmount: string;
    quoteCurrency?: string;
  }): Promise<RawBeloTransferPreview>;
  previewPixPayout(params: {
    address: string;
    amount: string;
  }): Promise<RawBeloPixPreview>;
  confirmSwap(params: {
    transactionId: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome>;
  confirmTransfer(params: {
    transactionId: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome>;
  confirmPixPayout(params: {
    transactionId: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome>;
  acceptPixPayoutTerms(params: {
    acceptedTerms: true;
    requestId?: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome>;
  close(): Promise<void>;
}

export interface BeloRemoteConnectionConfig {
  serverUrl: string;
  authToken?: string;
  requestTimeoutMs?: number;
}

export function parseMcpToolPayload(result: unknown): unknown {
  return normalizeBeloMcpToolResult(result);
}

export class LiveBeloMcpAdapter implements IBeloMcpPort {
  private readonly config: BeloRemoteConnectionConfig;
  private client: Client | null = null;
  private availableTools: Set<string> | null = null;

  constructor(config: BeloRemoteConnectionConfig) {
    if (!config.serverUrl) {
      throw new BeloMcpError(
        "No se configuró la conexión con Belo en el servidor (falta BELO_MCP_URL).",
        { code: "BELO_NOT_CONFIGURED", statusCode: 503 }
      );
    }
    this.config = config;
  }

  private async ensureConnected(): Promise<Client> {
    if (this.client) return this.client;

    const url = new URL(this.config.serverUrl);
    const headers: Record<string, string> = {};
    if (this.config.authToken && this.config.authToken.trim()) {
      const tok = this.config.authToken.trim();
      headers.Authorization = tok.toLowerCase().startsWith("bearer ")
        ? tok
        : `Bearer ${tok}`;
    }

    const mcpClient = new Client(
      { name: "cardops-agent-backend", version: "4.0.0" },
      { capabilities: {} }
    );

    try {
      const streamable = new StreamableHTTPClientTransport(url, {
        requestInit: { headers },
      });
      await mcpClient.connect(streamable);
      this.client = mcpClient;
      return mcpClient;
    } catch (primaryErr) {
      try {
        const sseClient = new Client(
          { name: "cardops-agent-backend", version: "4.0.0" },
          { capabilities: {} }
        );
        const sseTransport = new SSEClientTransport(url, {
          requestInit: { headers },
        });
        await sseClient.connect(sseTransport);
        this.client = sseClient;
        return sseClient;
      } catch {
        const msg =
          primaryErr instanceof Error ? primaryErr.message : "Error de red MCP";
        throw new BeloMcpError(
          `No pudimos conectar con tu cuenta de Belo en este momento (${msg}).`,
          { code: "BELO_CONNECTION_FAILED", statusCode: 503 }
        );
      }
    }
  }

  async discoverTools(): Promise<string[]> {
    const client = await this.ensureConnected();
    const list = await client.listTools();
    const names = list.tools.map((t) => t.name);
    this.availableTools = new Set(names);
    return names;
  }

  private async invokeTool(
    toolName: string,
    args: Record<string, unknown> = {},
    allowReconnectRetry = false
  ): Promise<unknown> {
    const client = await this.ensureConnected();
    if (this.availableTools && !this.availableTools.has(toolName)) {
      throw new BeloMcpError(
        "Tu conexión actual con Belo no incluye el permiso necesario para esta consulta u operación. Puedes reconectar otorgando ese permiso.",
        { code: "BELO_PERMISSION_MISSING", statusCode: 403 }
      );
    }

    try {
      const cleanArgs = Object.fromEntries(
        Object.entries(args).filter(([, v]) => v !== undefined)
      );
      const res = await client.callTool({
        name: toolName,
        arguments: cleanArgs,
      });
      return parseMcpToolPayload(res);
    } catch (err) {
      if (err instanceof BeloMcpError) {
        throw err;
      }
      if (allowReconnectRetry) {
        this.client = null;
        return this.invokeTool(toolName, args, false);
      }
      throw new BeloMcpError(
        "La comunicación con Belo tardó demasiado o se interrumpió.",
        { code: "BELO_TRANSPORT_ERROR", statusCode: 504 }
      );
    }
  }

  async getBalances(): Promise<unknown> {
    return this.invokeTool("belo_get_balances", {}, true);
  }

  async getDepositAddresses(currency?: string): Promise<unknown> {
    return this.invokeTool("belo_get_deposit_addresses", { currency }, true);
  }

  async listTransactions(params?: {
    currency?: string;
    from?: string;
    to?: string;
    limit?: number;
    page?: number;
    type?: "deposit" | "withdrawal" | "swap" | "transfer" | "pix_payout";
  }): Promise<unknown> {
    return this.invokeTool("belo_list_transactions", params ?? {}, true);
  }

  async getTransaction(transactionId: string): Promise<RawBeloTransaction> {
    // Safe to retry on transport break because getTransaction is strictly read-only
    const raw = await this.invokeTool(
      "belo_get_transaction",
      { transactionId },
      true
    );
    const unwrapped =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    return BeloTransactionSchema.parse(unwrapped);
  }

  async listContacts(params?: {
    addressType?: string;
    search?: string;
  }): Promise<unknown> {
    return this.invokeTool("belo_list_contacts", params ?? {}, true);
  }

  async getContact(contactId: string): Promise<unknown> {
    return this.invokeTool("belo_get_contact", { contactId }, true);
  }

  async listVaults(currencyCode?: string): Promise<unknown> {
    return this.invokeTool("belo_list_vaults", { currencyCode }, true);
  }

  async getVault(vaultId: string): Promise<unknown> {
    return this.invokeTool("belo_get_vault", { vaultId }, true);
  }

  async getTransferNetworks(currency: string): Promise<RawBeloTransferNetwork[]> {
    const raw = await this.invokeTool(
      "belo_get_transfer_networks",
      { currency },
      true
    );
    const arr = Array.isArray(raw)
      ? raw
      : raw && typeof raw === "object"
        ? ((raw as Record<string, unknown>).networks ??
            (raw as Record<string, unknown>).data ??
            [])
        : [];
    return Array.isArray(arr)
      ? arr.map((item) => BeloTransferNetworkSchema.parse(item))
      : [];
  }

  async findPixRecipient(
    address: string
  ): Promise<{ name?: string; raw: unknown }> {
    // Never auto-retry findPixRecipient in loops: each lookup consumes directory quota
    const raw = await this.invokeTool("belo_find_pix_recipient", { address }, false);
    const unwrapped =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    const name =
      unwrapped && typeof unwrapped === "object"
        ? ((unwrapped as Record<string, unknown>).name as string | undefined)
        : undefined;
    return { name, raw };
  }

  async getPixPayoutPrice(
    brlAmount?: string
  ): Promise<{ price?: string; raw: unknown }> {
    const raw = await this.invokeTool(
      "belo_get_pix_payout_price",
      { brlAmount },
      true
    );
    const rec = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const price =
      typeof rec.price === "string" || typeof rec.price === "number"
        ? String(rec.price)
        : typeof rec.exchangeRate === "string"
          ? rec.exchangeRate
          : undefined;
    return { price, raw };
  }

  async previewSwap(params: {
    pairCode: string;
    quoteAmount: string;
    quoteCurrency: string;
    type: "BUY" | "SELL";
  }): Promise<RawBeloSwapPreview> {
    const raw = await this.invokeTool("belo_preview_swap", params, false);
    const unwrapped =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    return BeloSwapPreviewSchema.parse(unwrapped);
  }

  async previewTransfer(params: {
    address: string;
    addressType: string;
    currency: string;
    quoteAmount: string;
    quoteCurrency?: string;
  }): Promise<RawBeloTransferPreview> {
    const raw = await this.invokeTool("belo_preview_transfer", params, false);
    const unwrapped =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    return BeloTransferPreviewSchema.parse(unwrapped);
  }

  async previewPixPayout(params: {
    address: string;
    amount: string;
  }): Promise<RawBeloPixPreview> {
    const raw = await this.invokeTool("belo_preview_pix_payout", params, false);
    const unwrapped =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    return BeloPixPreviewSchema.parse(unwrapped);
  }

  async confirmSwap(params: {
    transactionId: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome> {
    // NEVER blind-retry confirm calls on timeout: caller reconciles via belo_get_transaction
    const raw = await this.invokeTool("belo_confirm_swap", params, false);
    return BeloConfirmOutcomeSchema.parse(raw ?? {});
  }

  async confirmTransfer(params: {
    transactionId: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome> {
    const raw = await this.invokeTool("belo_confirm_transfer", params, false);
    return BeloConfirmOutcomeSchema.parse(raw ?? {});
  }

  async confirmPixPayout(params: {
    transactionId: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome> {
    const raw = await this.invokeTool("belo_confirm_pix_payout", params, false);
    return BeloConfirmOutcomeSchema.parse(raw ?? {});
  }

  async acceptPixPayoutTerms(params: {
    acceptedTerms: true;
    requestId?: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome> {
    const raw = await this.invokeTool(
      "belo_accept_pix_payout_terms",
      params,
      false
    );
    return BeloConfirmOutcomeSchema.parse(raw ?? {});
  }

  async close(): Promise<void> {
    if (this.client) {
      try {
        await this.client.close();
      } catch {
        // Ignore close errors on evicted sockets
      }
      this.client = null;
    }
  }
}

export class AgentManagedBeloMcpAdapter implements IBeloMcpPort {
  private readonly caller: (
    toolName: string,
    args: Record<string, unknown>
  ) => Promise<unknown>;
  private readonly listToolsFn: () => string[];

  constructor(params: {
    caller: (toolName: string, args: Record<string, unknown>) => Promise<unknown>;
    listToolsFn: () => string[];
  }) {
    this.caller = params.caller;
    this.listToolsFn = params.listToolsFn;
  }

  async discoverTools(): Promise<string[]> {
    return this.listToolsFn();
  }

  private async invoke(
    toolName: string,
    args: Record<string, unknown> = {}
  ): Promise<unknown> {
    const cleanArgs = Object.fromEntries(
      Object.entries(args).filter(([, v]) => v !== undefined)
    );
    const rawResult = await this.caller(toolName, cleanArgs);
    return parseMcpToolPayload(rawResult);
  }

  async getBalances(): Promise<unknown> {
    return this.invoke("belo_get_balances");
  }
  async getDepositAddresses(currency?: string): Promise<unknown> {
    return this.invoke("belo_get_deposit_addresses", { currency });
  }
  async listTransactions(params?: {
    currency?: string;
    from?: string;
    to?: string;
    limit?: number;
    page?: number;
    type?: "deposit" | "withdrawal" | "swap" | "transfer" | "pix_payout";
  }): Promise<unknown> {
    return this.invoke("belo_list_transactions", params ?? {});
  }
  async getTransaction(transactionId: string): Promise<RawBeloTransaction> {
    const raw = await this.invoke("belo_get_transaction", { transactionId });
    const unwrapped =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    return BeloTransactionSchema.parse(unwrapped);
  }
  async listContacts(params?: {
    addressType?: string;
    search?: string;
  }): Promise<unknown> {
    return this.invoke("belo_list_contacts", params ?? {});
  }
  async getContact(contactId: string): Promise<unknown> {
    return this.invoke("belo_get_contact", { contactId });
  }
  async listVaults(currencyCode?: string): Promise<unknown> {
    return this.invoke("belo_list_vaults", { currencyCode });
  }
  async getVault(vaultId: string): Promise<unknown> {
    return this.invoke("belo_get_vault", { vaultId });
  }
  async getTransferNetworks(currency: string): Promise<RawBeloTransferNetwork[]> {
    const raw = await this.invoke("belo_get_transfer_networks", { currency });
    const arr = Array.isArray(raw)
      ? raw
      : raw && typeof raw === "object"
        ? ((raw as Record<string, unknown>).networks ??
            (raw as Record<string, unknown>).data ??
            [])
        : [];
    return Array.isArray(arr)
      ? arr.map((item) => BeloTransferNetworkSchema.parse(item))
      : [];
  }
  async findPixRecipient(
    address: string
  ): Promise<{ name?: string; raw: unknown }> {
    const raw = await this.invoke("belo_find_pix_recipient", { address });
    const unwrapped =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    const name =
      unwrapped && typeof unwrapped === "object"
        ? ((unwrapped as Record<string, unknown>).name as string | undefined)
        : undefined;
    return { name, raw };
  }
  async getPixPayoutPrice(
    brlAmount?: string
  ): Promise<{ price?: string; raw: unknown }> {
    const raw = await this.invoke("belo_get_pix_payout_price", { brlAmount });
    const rec = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const price =
      typeof rec.price === "string" || typeof rec.price === "number"
        ? String(rec.price)
        : typeof rec.exchangeRate === "string"
          ? rec.exchangeRate
          : undefined;
    return { price, raw };
  }
  async previewSwap(params: {
    pairCode: string;
    quoteAmount: string;
    quoteCurrency: string;
    type: "BUY" | "SELL";
  }): Promise<RawBeloSwapPreview> {
    const raw = await this.invoke("belo_preview_swap", params);
    const unwrapped =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    return BeloSwapPreviewSchema.parse(unwrapped);
  }
  async previewTransfer(params: {
    address: string;
    addressType: string;
    currency: string;
    quoteAmount: string;
    quoteCurrency?: string;
  }): Promise<RawBeloTransferPreview> {
    const raw = await this.invoke("belo_preview_transfer", params);
    const unwrapped =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    return BeloTransferPreviewSchema.parse(unwrapped);
  }
  async previewPixPayout(params: {
    address: string;
    amount: string;
  }): Promise<RawBeloPixPreview> {
    const raw = await this.invoke("belo_preview_pix_payout", params);
    const unwrapped =
      raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>)
        ? (raw as Record<string, unknown>).data
        : raw;
    return BeloPixPreviewSchema.parse(unwrapped);
  }
  async confirmSwap(params: {
    transactionId: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome> {
    const raw = await this.invoke("belo_confirm_swap", params);
    return BeloConfirmOutcomeSchema.parse(raw ?? {});
  }
  async confirmTransfer(params: {
    transactionId: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome> {
    const raw = await this.invoke("belo_confirm_transfer", params);
    return BeloConfirmOutcomeSchema.parse(raw ?? {});
  }
  async confirmPixPayout(params: {
    transactionId: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome> {
    const raw = await this.invoke("belo_confirm_pix_payout", params);
    return BeloConfirmOutcomeSchema.parse(raw ?? {});
  }
  async acceptPixPayoutTerms(params: {
    acceptedTerms: true;
    requestId?: string;
    waitForApproval?: boolean;
  }): Promise<RawBeloConfirmOutcome> {
    const raw = await this.invoke("belo_accept_pix_payout_terms", params);
    return BeloConfirmOutcomeSchema.parse(raw ?? {});
  }
  async close(): Promise<void> {}
}
