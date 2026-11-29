import { Platform } from "react-native";
import type { DemoState, Goal } from "@/src/demo/types";
import type {
  AcceptPixTermsResponse,
  AgentChatHistoryTurn,
  AgentChatResponse,
  AgentContextScope,
  AuthorizeOperationResponse,
  ClientFinancialSnapshot,
  GoalHuntResponse,
  GoalPlanAnswer,
  GoalPlanResponse,
  LiveContextResponse,
  PreviewOperationInput,
  PreviewOperationResponse,
  SaveGoalResponse,
  SaveObligationsRequest,
  SaveObligationsResponse,
  VerifyOperationResponse,
} from "@/src/domain/contracts";

/**
 * Frontend client for the CardOps Cloudflare Worker backend.
 * Never holds Belo credentials or invokes raw MCP confirm tools directly.
 */

const DEFAULT_BACKEND_URL =
  "https://cardops-agent-backend.cardops-belo.workers.dev";

const LOCAL_HOST_PATTERN = /^(localhost|127\.0\.0\.1|\[::1\])$/i;

/**
 * En el build web desplegado la app vive en el mismo origen que su Worker
 * (`cardops-web`), que reenvía `/api/*` al backend inyectando el token del
 * lado servidor. Así la credencial nunca viaja dentro del bundle público.
 * En local (localhost) se sigue hablando directo con el Worker del `.env.local`.
 */
function usesSameOriginProxy(): boolean {
  if (Platform.OS !== "web") return false;
  if (typeof window === "undefined" || !window.location) return false;
  return !LOCAL_HOST_PATTERN.test(window.location.hostname);
}

export function getCardOpsBackendUrl(): string {
  if (usesSameOriginProxy()) return "";
  const envUrl = process.env.EXPO_PUBLIC_CARDOPS_API_URL?.trim();
  if (!envUrl) return DEFAULT_BACKEND_URL;
  return envUrl.replace(/\/+$/, "");
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (usesSameOriginProxy()) {
    return headers;
  }
  const token = process.env.EXPO_PUBLIC_CARDOPS_API_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export class CardOpsBackendError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(message: string, code = "BACKEND_ERROR", statusCode = 500) {
    super(message);
    this.name = "CardOpsBackendError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function extractClientFinancialSnapshot(
  state: DemoState
): ClientFinancialSnapshot {
  return {
    userName: state.userName,
    operatingBalanceCents: state.operatingBalanceCents,
    commitments: state.commitments,
    incomes: state.incomes,
    guardrails: state.guardrails,
    goal: state.goal,
    goals: state.goals,
    reserveCents: state.reserve.amountCents,
  };
}

function extractChatHistory(
  state: DemoState,
  contextScope?: AgentContextScope
): AgentChatHistoryTurn[] {
  const sourceMessages =
    contextScope?.kind === "goal"
      ? state.goalThreads[contextScope.goalId] ?? []
      : state.agentMessages;

  return sourceMessages
    .filter(
      (m) =>
        m.id !== "msg-live-welcome" &&
        !m.text.startsWith("Ya consulté tu información actualizada en Belo.")
    )
    .slice(-6)
    .map((m) => ({
      role: m.sender === "user" ? "user" : "assistant",
      content: m.text,
    }));
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${getCardOpsBackendUrl()}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        ...getAuthHeaders(),
        ...(options.headers as Record<string, string> | undefined),
      },
    });
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      (err as { name?: string }).name === "AbortError"
    ) {
      throw new CardOpsBackendError(
        "Operación interrumpida por el usuario.",
        "ABORTED",
        499
      );
    }
    throw new CardOpsBackendError(
      "No se pudo conectar al backend de CardOps en Cloudflare. Verifica tu conexión a internet o vuelve a modo Demo.",
      "NETWORK_UNREACHABLE",
      503
    );
  }

  const data = (await response.json().catch(() => null)) as
    | (T & { ok?: boolean; error?: string; code?: string })
    | null;

  if (!response.ok && (!data || data.ok === false)) {
    throw new CardOpsBackendError(
      data?.error ?? `Error del servidor (${response.status}).`,
      data?.code ?? "HTTP_ERROR",
      response.status
    );
  }

  if (!data) {
    throw new CardOpsBackendError(
      "Respuesta vacía del servidor CardOps.",
      "EMPTY_RESPONSE",
      502
    );
  }

  return data as T;
}

export const beloClient = {
  async fetchHealth(): Promise<{ ok: boolean; beloConfigured: boolean }> {
    return requestJson("/api/health", { method: "GET" });
  },

  async fetchBeloConnectionStatus(): Promise<{
    ok: boolean;
    connected: boolean;
    mode: "oauth" | "token" | "authenticating" | "unlinked";
    serverUrl?: string;
  }> {
    return requestJson("/api/belo/status", { method: "GET" });
  },

  async connectBeloOAuth(
    serverUrl?: string,
    token?: string
  ): Promise<{
    ok: boolean;
    state: "authenticating" | "ready";
    serverId: string;
    authUrl?: string;
    message: string;
  }> {
    return requestJson("/api/belo/connect", {
      method: "POST",
      body: JSON.stringify({ serverUrl, token }),
    });
  },

  async disconnectBeloAccount(): Promise<{
    ok: boolean;
    connected: boolean;
    mode: string;
    message: string;
  }> {
    return requestJson("/api/belo/disconnect", {
      method: "POST",
      body: JSON.stringify({}),
    });
  },

  async fetchLiveContext(goalId = "goal-laptop"): Promise<LiveContextResponse> {
    return requestJson(
      `/api/context?goalId=${encodeURIComponent(goalId)}`,
      { method: "GET" }
    );
  },

  async sendAgentChat(params: {
    message: string;
    state: DemoState;
    contextScope?: AgentContextScope;
    signal?: AbortSignal;
  }): Promise<AgentChatResponse> {
    return requestJson("/api/agent/chat", {
      method: "POST",
      signal: params.signal,
      body: JSON.stringify({
        message: params.message,
        history: extractChatHistory(params.state, params.contextScope),
        contextScope: params.contextScope,
        clientState: extractClientFinancialSnapshot(params.state),
      }),
    });
  },

  async saveGoal(params: {
    action: "upsert" | "archive" | "delete";
    goal: Goal;
  }): Promise<SaveGoalResponse> {
    return requestJson("/api/goals/save", {
      method: "POST",
      body: JSON.stringify({
        action: params.action,
        goal: params.goal,
      }),
    });
  },

  async saveObligation(
    params:
      | SaveObligationsRequest
      | { dismissMatchId: string }
  ): Promise<SaveObligationsResponse> {
    return requestJson("/api/obligations/save", {
      method: "POST",
      body: JSON.stringify(params),
    });
  },

  async planGoal(params: {
    userInput: string;
    answers?: GoalPlanAnswer[];
    state: DemoState;
  }): Promise<GoalPlanResponse> {
    return requestJson("/api/goals/plan", {
      method: "POST",
      body: JSON.stringify({
        userInput: params.userInput,
        answers: params.answers,
        clientState: extractClientFinancialSnapshot(params.state),
      }),
    });
  },

  async sendVoiceTurn(params: {
    audioBase64?: string;
    audioMimeType?: string;
    transcript?: string;
    synthesizeAudio?: boolean;
    state: DemoState;
    contextScope?: AgentContextScope;
    signal?: AbortSignal;
  }): Promise<{
    ok: true;
    transcript: string;
    chat: AgentChatResponse;
    audioBase64?: string;
  }> {
    return requestJson("/api/agent/voice", {
      method: "POST",
      signal: params.signal,
      body: JSON.stringify({
        audioBase64: params.audioBase64,
        audioMimeType: params.audioMimeType,
        transcript: params.transcript,
        synthesizeAudio: params.synthesizeAudio ?? true,
        history: extractChatHistory(params.state, params.contextScope),
        contextScope: params.contextScope,
        clientState: extractClientFinancialSnapshot(params.state),
      }),
    });
  },

  async synthesizeSpeechOnly(
    text: string,
    signal?: AbortSignal
  ): Promise<{ ok: true; audioBase64?: string }> {
    return requestJson("/api/agent/voice", {
      method: "POST",
      signal,
      body: JSON.stringify({
        ttsOnlyText: text,
      }),
    });
  },

  /**
   * Streamed TTS: returns the raw `audio/L16` PCM response from `/api/speech`
   * so the caller can start playback chunk-by-chunk (no full-file buffering).
   */
  async streamSpeech(text: string, signal?: AbortSignal): Promise<Response> {
    const url = `${getCardOpsBackendUrl()}/api/speech`;
    const response = await fetch(url, {
      method: "POST",
      headers: { ...getAuthHeaders() },
      body: JSON.stringify({ text }),
      signal,
    });
    if (!response.ok) {
      throw new CardOpsBackendError(
        "No se pudo generar el audio.",
        "SPEECH_STREAM_FAILED",
        response.status
      );
    }
    return response;
  },

  async huntGoalOffers(params: {
    goal?: Partial<Goal>;
    query?: string;
    state: DemoState;
  }): Promise<GoalHuntResponse> {
    return requestJson("/api/goals/hunt", {
      method: "POST",
      body: JSON.stringify({
        goal: params.goal,
        query: params.query,
        clientState: extractClientFinancialSnapshot(params.state),
      }),
    });
  },

  async previewOperation(
    operation: PreviewOperationInput,
    state: DemoState
  ): Promise<PreviewOperationResponse> {
    return requestJson("/api/operations/preview", {
      method: "POST",
      body: JSON.stringify({
        operation,
        clientState: extractClientFinancialSnapshot(state),
      }),
    });
  },

  async authorizeOperation(params: {
    proposalId: string;
    snapshotVersion: number;
    idempotencyKey?: string;
    state: DemoState;
  }): Promise<AuthorizeOperationResponse> {
    const idemKey =
      params.idempotencyKey ??
      `idem-${params.proposalId}-v${params.snapshotVersion}`;
    return requestJson(
      `/api/operations/${encodeURIComponent(params.proposalId)}/authorize`,
      {
        method: "POST",
        body: JSON.stringify({
          proposalId: params.proposalId,
          snapshotVersion: params.snapshotVersion,
          idempotencyKey: idemKey,
          clientState: extractClientFinancialSnapshot(params.state),
        }),
      }
    );
  },

  async verifyOperation(params: {
    id: string;
    reserveCents: number;
    goalCents: number;
  }): Promise<VerifyOperationResponse> {
    return requestJson(
      `/api/operations/${encodeURIComponent(params.id)}/verify`,
      {
        method: "POST",
        body: JSON.stringify({
          reserveCents: params.reserveCents,
          goalCents: params.goalCents,
        }),
      }
    );
  },

  async getTransactionStatus(params: {
    txId: string;
    reserveCents?: number;
    goalCents?: number;
  }): Promise<VerifyOperationResponse> {
    const query = new URLSearchParams({
      reserveCents: String(params.reserveCents ?? 10000),
      goalCents: String(params.goalCents ?? 72000),
    });
    return requestJson(
      `/api/transactions/${encodeURIComponent(params.txId)}?${query.toString()}`,
      { method: "GET" }
    );
  },

  async acceptPixTerms(params?: {
    requestId?: string;
    waitForApproval?: boolean;
  }): Promise<AcceptPixTermsResponse> {
    return requestJson("/api/operations/pix-terms", {
      method: "POST",
      body: JSON.stringify({
        acceptedTerms: true,
        requestId: params?.requestId,
        waitForApproval: params?.waitForApproval,
      }),
    });
  },
};
