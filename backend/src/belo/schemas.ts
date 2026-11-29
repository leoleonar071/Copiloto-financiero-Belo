/**
 * Lightweight, zero-bloat runtime normalizers for Belo MCP tool responses.
 * Amounts are strictly preserved as decimal strings (never floats).
 */

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function optStr(v: unknown): string | undefined {
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return undefined;
}

export interface RawBeloBalanceItem {
  currency?: string;
  currencyCode?: string;
  asset?: string;
  available?: string;
  balance?: string;
  amount?: string;
  yield?: {
    rate: string;
    extraYield?: string | null;
    totalYield?: string | null;
  } | null;
  earned?: {
    total: string;
    today: string;
    month: string;
  } | null;
}

export const BeloBalanceItemSchema = {
  safeParse(
    input: unknown
  ): { success: true; data: RawBeloBalanceItem } | { success: false } {
    if (!input || typeof input !== "object") return { success: false };
    const r = asObj(input);
    const y = r.yield && typeof r.yield === "object" ? asObj(r.yield) : null;
    const e = r.earned && typeof r.earned === "object" ? asObj(r.earned) : null;
    return {
      success: true,
      data: {
        currency: optStr(r.currency),
        currencyCode: optStr(r.currencyCode),
        asset: optStr(r.asset),
        available: optStr(r.available),
        balance: optStr(r.balance),
        amount: optStr(r.amount),
        yield:
          y && typeof y.rate === "string"
            ? {
                rate: y.rate,
                extraYield: optStr(y.extraYield) ?? null,
                totalYield: optStr(y.totalYield) ?? null,
              }
            : null,
        earned: e
          ? {
              total: optStr(e.total) ?? "0",
              today: optStr(e.today) ?? "0",
              month: optStr(e.month) ?? "0",
            }
          : { total: "0", today: "0", month: "0" },
      },
    };
  },
};

export interface RawBeloVaultItem {
  id: string;
  name?: string;
  currencyCode?: string;
  currency?: string;
  balance: string;
  rate?: string | null;
  isYieldActive?: boolean;
  details?: {
    name?: string;
    goal?: string | null;
    target?: string | null;
  } | null;
}

export const BeloVaultItemSchema = {
  safeParse(
    input: unknown
  ): { success: true; data: RawBeloVaultItem } | { success: false } {
    if (!input || typeof input !== "object") return { success: false };
    const r = asObj(input);
    const id = optStr(r.id);
    if (!id) return { success: false };
    const d = r.details && typeof r.details === "object" ? asObj(r.details) : null;
    return {
      success: true,
      data: {
        id,
        name: optStr(r.name),
        currencyCode: optStr(r.currencyCode),
        currency: optStr(r.currency),
        balance: optStr(r.balance) ?? "0",
        rate: optStr(r.rate) ?? null,
        isYieldActive:
          typeof r.isYieldActive === "boolean" ? r.isYieldActive : undefined,
        details: d
          ? {
              name: optStr(d.name),
              goal: optStr(d.goal) ?? null,
              target: optStr(d.target) ?? null,
            }
          : null,
      },
    };
  },
};

export interface RawBeloDebit {
  currency: string;
  amount: string;
}

function parseDebits(raw: unknown): RawBeloDebit[] {
  if (!Array.isArray(raw)) return [];
  const out: RawBeloDebit[] = [];
  for (const item of raw) {
    const r = asObj(item);
    const currency = optStr(r.currency);
    const amount = optStr(r.amount);
    if (currency && amount) out.push({ currency, amount });
  }
  return out;
}

export interface RawBeloTransaction {
  id: string;
  type?: string;
  status?: string;
  currency?: string;
  amount?: string;
  createdAt?: string;
  approval?: { status?: string } | null;
  metadata?: Record<string, unknown> | null;
  receipt?: {
    counterparty?: {
      name?: string | null;
      bank?: string | null;
      belotag?: string | null;
      address?: string | null;
    } | null;
    debits?: RawBeloDebit[] | null;
    netAmount?: string | null;
    fee?: string | null;
    transactionHash?: string | null;
    hash?: string | null;
    bankReference?: string | null;
    network?: string | null;
  } | null;
}

export const BeloTransactionSchema = {
  parse(input: unknown): RawBeloTransaction {
    const res = this.safeParse(input);
    if (!res.success) {
      throw new BeloMcpError("Respuesta de transacción inválida desde Belo.");
    }
    return res.data;
  },
  safeParse(
    input: unknown
  ): { success: true; data: RawBeloTransaction } | { success: false } {
    if (!input || typeof input !== "object") return { success: false };
    const r = asObj(input);
    const id = optStr(r.id);
    if (!id) return { success: false };
    const app =
      r.approval && typeof r.approval === "object" ? asObj(r.approval) : null;
    const rec =
      r.receipt && typeof r.receipt === "object" ? asObj(r.receipt) : null;
    const cp =
      rec?.counterparty && typeof rec.counterparty === "object"
        ? asObj(rec.counterparty)
        : null;

    return {
      success: true,
      data: {
        id,
        type: optStr(r.type),
        status: optStr(r.status),
        currency: optStr(r.currency),
        amount: optStr(r.amount),
        createdAt: optStr(r.createdAt),
        approval: app ? { status: optStr(app.status) } : null,
        metadata:
          r.metadata && typeof r.metadata === "object"
            ? asObj(r.metadata)
            : null,
        receipt: rec
          ? {
              counterparty: cp
                ? {
                    name: optStr(cp.name) ?? null,
                    bank: optStr(cp.bank) ?? null,
                    belotag: optStr(cp.belotag) ?? null,
                    address: optStr(cp.address) ?? null,
                  }
                : null,
              debits: Array.isArray(rec.debits) ? parseDebits(rec.debits) : null,
              netAmount: optStr(rec.netAmount) ?? null,
              fee: optStr(rec.fee) ?? null,
              transactionHash: optStr(rec.transactionHash) ?? null,
              hash: optStr(rec.hash) ?? null,
              bankReference: optStr(rec.bankReference) ?? null,
              network: optStr(rec.network) ?? null,
            }
          : null,
      },
    };
  },
};

export interface RawBeloContact {
  id: string;
  name?: string;
  nickname?: string | null;
  tier?: string;
  addresses: Array<{ address: string; addressType: string }>;
}

export const BeloContactSchema = {
  safeParse(
    input: unknown
  ): { success: true; data: RawBeloContact } | { success: false } {
    if (!input || typeof input !== "object") return { success: false };
    const r = asObj(input);
    const id = optStr(r.id);
    if (!id) return { success: false };
    const addresses: Array<{ address: string; addressType: string }> = [];
    if (Array.isArray(r.addresses)) {
      for (const a of r.addresses) {
        const ao = asObj(a);
        const addr = optStr(ao.address);
        const type = optStr(ao.addressType);
        if (addr && type) addresses.push({ address: addr, addressType: type });
      }
    }
    return {
      success: true,
      data: {
        id,
        name: optStr(r.name),
        nickname: optStr(r.nickname) ?? null,
        tier: optStr(r.tier),
        addresses,
      },
    };
  },
};

export interface RawBeloTransferNetwork {
  addressType: string;
  name?: string;
  available: boolean;
  minAmount: string;
  maxAmount?: string | null;
  fee: string;
}

export const BeloTransferNetworkSchema = {
  parse(input: unknown): RawBeloTransferNetwork {
    const r = asObj(input);
    const addressType = optStr(r.addressType);
    if (!addressType) {
      throw new BeloMcpError("Red de transferencia inválida.");
    }
    return {
      addressType,
      name: optStr(r.name),
      available: typeof r.available === "boolean" ? r.available : true,
      // Belo returns "" for networks without a minimum/maximum (e.g. BELOTAG)
      minAmount: optStr(r.minAmount) || "0",
      maxAmount: optStr(r.maxAmount) || null,
      fee: optStr(r.fee) || "0",
    };
  },
};

export interface RawBeloSwapPreview {
  id: string;
  pairCode?: string;
  price?: string;
  exchangeRate?: string;
  baseAmount?: string;
  quoteAmount?: string;
  sourceAmount?: string;
  targetAmount?: string;
  fromAmount?: string;
  toAmount?: string;
  fee?: string | null;
  expiresAt?: string;
}

export const BeloSwapPreviewSchema = {
  parse(input: unknown): RawBeloSwapPreview {
    const r = asObj(input);
    const id = optStr(r.id);
    if (!id) throw new BeloMcpError("Preview de swap inválido desde Belo.");
    return {
      id,
      pairCode: optStr(r.pairCode),
      price: optStr(r.price),
      exchangeRate: optStr(r.exchangeRate),
      baseAmount: optStr(r.baseAmount),
      quoteAmount: optStr(r.quoteAmount),
      sourceAmount: optStr(r.sourceAmount),
      targetAmount: optStr(r.targetAmount),
      fromAmount: optStr(r.fromAmount),
      toAmount: optStr(r.toAmount),
      fee: optStr(r.fee) ?? null,
      expiresAt: optStr(r.expiresAt),
    };
  },
};

export interface RawBeloTransferPreview {
  id: string;
  amount: string;
  currency?: string;
  fee?: string | null;
  exchangeRate?: string | null;
  expiresAt?: string;
  debits: RawBeloDebit[];
}

export const BeloTransferPreviewSchema = {
  parse(input: unknown): RawBeloTransferPreview {
    const r = asObj(input);
    const id = optStr(r.id);
    const amount = optStr(r.amount);
    if (!id || !amount) {
      throw new BeloMcpError("Preview de transferencia inválido desde Belo.");
    }
    return {
      id,
      amount,
      currency: optStr(r.currency),
      fee: optStr(r.fee) ?? null,
      exchangeRate: optStr(r.exchangeRate) ?? null,
      expiresAt: optStr(r.expiresAt),
      debits: parseDebits(r.debits),
    };
  },
};

export interface RawBeloPixPreview {
  id: string;
  brlAmount: string;
  recipientName?: string;
  amount?: string;
  fee?: string | null;
  exchangeRate?: string | null;
  expiresAt?: string;
  debits: RawBeloDebit[];
}

export const BeloPixPreviewSchema = {
  parse(input: unknown): RawBeloPixPreview {
    const r = asObj(input);
    const id = optStr(r.id);
    const brlAmount = optStr(r.brlAmount);
    if (!id || !brlAmount) {
      throw new BeloMcpError("Preview de retiro Pix inválido desde Belo.");
    }
    return {
      id,
      brlAmount,
      recipientName: optStr(r.recipientName),
      amount: optStr(r.amount),
      fee: optStr(r.fee) ?? null,
      exchangeRate: optStr(r.exchangeRate) ?? null,
      expiresAt: optStr(r.expiresAt),
      debits: parseDebits(r.debits),
    };
  },
};

export interface RawBeloConfirmOutcome {
  id?: string;
  transactionId?: string;
  status?: string;
  approvalExpiresAt?: string | null;
  approvalUrl?: string | null;
  url?: string | null;
  link?: string | null;
  requestId?: string | null;
}

export const BeloConfirmOutcomeSchema = {
  parse(input: unknown): RawBeloConfirmOutcome {
    const r = asObj(input);
    return {
      id: optStr(r.id),
      transactionId: optStr(r.transactionId),
      status: optStr(r.status),
      approvalExpiresAt: optStr(r.approvalExpiresAt) ?? null,
      approvalUrl: optStr(r.approvalUrl) ?? null,
      url: optStr(r.url) ?? null,
      link: optStr(r.link) ?? null,
      requestId: optStr(r.requestId) ?? null,
    };
  },
};

const BELO_CONSENT_URL_RE =
  /https:\/\/(?:[a-z0-9-]+\.)*belo\.app\/[^\s"'<>)\]]+/i;
const BELO_EXPIRES_AT_RE =
  /expires at\s+([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.+-]+Z?)/i;
const BELO_INLINE_CODE_RE = /(?:^|\n)\s*code:\s*([a-z0-9_.-]+)/i;
const BELO_TX_ID_RE = /transactionId\s*\(([0-9a-f-]{36})\)/i;
const BELO_REQ_ID_RE = /requestId\s*\(([0-9a-f-]{36})\)/i;

/**
 * Normalizes MCP tool call envelopes from Belo MCP (`https://b2b.belo.app/mcp`).
 * Specifically handles Belo's Human-in-the-Loop consent responses where `isError: true`
 * is returned with `code: approval_required` and an official `https://bifrost.belo.app/oauth/consent/...` link,
 * converting them into structured `awaiting_approval` outcomes instead of throwing raw English agent instructions.
 */
export function normalizeBeloMcpToolResult(result: unknown): unknown {
  if (!result || typeof result !== "object") {
    return result;
  }
  const rec = result as {
    isError?: boolean;
    structuredContent?: unknown;
    content?: Array<{ type?: string; text?: string }>;
  };

  let rawText: string | undefined;
  if (Array.isArray(rec.content)) {
    rawText = rec.content
      .map((c) => (typeof c?.text === "string" ? c.text : ""))
      .filter(Boolean)
      .join("\n")
      .trim();
  }

  let parsedBody: unknown = rec.structuredContent;
  if (parsedBody === undefined && rawText) {
    try {
      parsedBody = JSON.parse(rawText);
    } catch {
      parsedBody = { message: rawText };
    }
  }

  const bodyObj =
    parsedBody && typeof parsedBody === "object" && !Array.isArray(parsedBody)
      ? (parsedBody as Record<string, unknown>)
      : null;

  const combinedText = [
    typeof bodyObj?.message === "string" ? bodyObj.message : "",
    rawText ?? "",
  ]
    .filter(Boolean)
    .join("\n");

  const codeFromObj = typeof bodyObj?.code === "string" ? bodyObj.code : undefined;
  const codeFromText = combinedText.match(BELO_INLINE_CODE_RE)?.[1];
  const effectiveCode = (codeFromObj ?? codeFromText ?? "").trim().toLowerCase();

  const urlMatch = combinedText.match(BELO_CONSENT_URL_RE)?.[0]?.replace(/[.,;]+$/, "");
  const expiresMatch = combinedText.match(BELO_EXPIRES_AT_RE)?.[1];
  const txIdMatch = combinedText.match(BELO_TX_ID_RE)?.[1];
  const reqIdMatch = combinedText.match(BELO_REQ_ID_RE)?.[1];

  const isApprovalStep =
    effectiveCode === "approval_required" ||
    effectiveCode === "approval_pending" ||
    effectiveCode === "awaiting_approval" ||
    Boolean(urlMatch && /\/oauth\/consent\//i.test(urlMatch)) ||
    /needs the person['’]s confirmation in belo|approval is still pending|still awaiting approval/i.test(
      combinedText
    );

  if (isApprovalStep) {
    return {
      ...(bodyObj ?? {}),
      status: "awaiting_approval",
      code: effectiveCode || "approval_required",
      approvalUrl:
        optStr(bodyObj?.approvalUrl) ??
        optStr(bodyObj?.url) ??
        optStr(bodyObj?.link) ??
        urlMatch ??
        null,
      approvalExpiresAt:
        optStr(bodyObj?.approvalExpiresAt) ?? expiresMatch ?? null,
      transactionId: optStr(bodyObj?.transactionId) ?? txIdMatch,
      requestId: optStr(bodyObj?.requestId) ?? reqIdMatch,
    };
  }

  if (rec.isError) {
    if (
      effectiveCode === "approval_rejected" ||
      effectiveCode === "user_rejected" ||
      /\b(rejected|declined|denied|refused|cancelled|canceled)\b/i.test(
        combinedText
      )
    ) {
      throw new BeloMcpError(
        "Cancelaste o rechazaste la autorización en Belo. No se movió dinero de tu cuenta.",
        { code: "BELO_APPROVAL_REJECTED", statusCode: 422 }
      );
    }

    if (
      effectiveCode === "approval_expired" ||
      effectiveCode === "quote_expired" ||
      /\b(expired)\b/i.test(combinedText)
    ) {
      throw new BeloMcpError(
        "El enlace o la cotización venció en Belo antes de confirmarse. No se movió dinero.",
        { code: "BELO_APPROVAL_EXPIRED", statusCode: 410 }
      );
    }

    const hint = typeof bodyObj?.hint === "string" ? bodyObj.hint : undefined;
    const rawHumanMsg =
      typeof bodyObj?.message === "string"
        ? bodyObj.message.replace(/\n\s*code:\s*[a-z0-9_.-]+\s*$/i, "").trim()
        : "Belo rechazó la operación solicitada.";
    throw new BeloMcpError(rawHumanMsg, {
      code: codeFromObj ?? codeFromText ?? "BELO_TOOL_REJECTED",
      hint,
      statusCode: 422,
    });
  }

  if (bodyObj && urlMatch && !bodyObj.approvalUrl && !bodyObj.url && !bodyObj.link) {
    return {
      ...bodyObj,
      approvalUrl: urlMatch,
      approvalExpiresAt: optStr(bodyObj.approvalExpiresAt) ?? expiresMatch ?? null,
      transactionId: optStr(bodyObj.transactionId) ?? txIdMatch,
    };
  }

  return parsedBody ?? {};
}

export class BeloMcpError extends Error {
  readonly code: string;
  readonly hint?: string;
  readonly statusCode: number;

  constructor(
    message: string,
    options: { code?: string; hint?: string; statusCode?: number } = {}
  ) {
    super(message);
    this.name = "BeloMcpError";
    this.code = options.code ?? "BELO_MCP_ERROR";
    this.hint = options.hint;
    this.statusCode = options.statusCode ?? 502;
  }
}
