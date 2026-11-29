import { getAgentByName, routeAgentRequest } from "agents";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import { AppEnv, CardOpsAgent } from "./agent/CardOpsAgent";
import { resolveAuthenticatedAccount } from "./security/auth";

export { CardOpsAgent };

type HonoVariables = {
  accountId: string;
  traceId: string;
};

const app = new Hono<{ Bindings: AppEnv; Variables: HonoVariables }>();

app.use("*", async (c, next) => {
  const traceId = c.req.header("x-trace-id") || crypto.randomUUID();
  c.set("traceId", traceId);
  const start = Date.now();
  await next();
  c.header("x-trace-id", traceId);
  c.header("x-response-time-ms", String(Date.now() - start));
});

app.use(
  "*",
  cors({
    origin: (origin, c) => {
      const allowed = c.env.CORS_ALLOWED_ORIGINS || "*";
      if (allowed === "*") return origin || "*";
      const list = allowed.split(",").map((s: string) => s.trim());
      return list.includes(origin) ? origin : list[0] ?? "";
    },
    allowHeaders: ["Content-Type", "Authorization", "x-trace-id"],
    allowMethods: ["GET", "POST", "OPTIONS"],
  })
);

app.get("/api/health", (c) => {
  return c.json({
    ok: true,
    service: "cardops-agent-backend",
    runtime: "cloudflare-workers",
    beloConfigured: Boolean(c.env.BELO_MCP_URL),
    liveOfferSearchConfigured: Boolean(c.env.SERPER_API_KEY),
    browserRunConfigured: Boolean(c.env.BROWSER),
    defaultModel: c.env.DEFAULT_AI_MODEL || "@cf/zai-org/glm-4.7-flash",
    maxAiBudgetUsd: c.env.MAX_AI_BUDGET_USD || "1.00",
    maxLiveOperationUsd: c.env.MAX_LIVE_OPERATION_USD || "1.00",
    timestamp: new Date().toISOString(),
  });
});

// Auth middleware for all protected API and WebSocket agent routes
app.use("/api/*", async (c, next) => {
  if (c.req.path === "/api/health") {
    await next();
    return;
  }
  const auth = await resolveAuthenticatedAccount(
    c.req.raw,
    c.env.CARDOPS_API_TOKEN
  );
  if (!auth.authenticated) {
    return c.json(
      { ok: false, code: "UNAUTHORIZED", error: auth.reason ?? "No autorizado" },
      401
    );
  }
  c.set("accountId", auth.accountId);
  await next();
});

async function forwardToAccountDo(
  env: AppEnv,
  accountId: string,
  internalPath: string,
  method: "GET" | "POST",
  body?: unknown
): Promise<Response> {
  const stub = await getAgentByName<AppEnv, CardOpsAgent>(
    env.CARDOPS_AGENT,
    accountId
  );
  const headers = new Headers({
    "Content-Type": "application/json",
    "x-cardops-account-id": accountId,
  });
  const req = new Request(`https://cardops.internal${internalPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return stub.fetch(req);
}

app.get("/api/belo/status", async (c) => {
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/belo-status",
    "GET"
  );
});

app.post("/api/belo/disconnect", async (c) => {
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/belo-disconnect",
    "POST",
    {}
  );
});

app.post("/api/belo/connect", async (c) => {
  const raw = (await c.req.json().catch(() => ({}))) as {
    serverUrl?: string;
    token?: string;
  };
  const origin = new URL(c.req.url).origin;
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/belo-connect",
    "POST",
    {
      serverUrl: raw.serverUrl,
      token: raw.token,
      callbackHost: origin,
    }
  );
});

app.get("/api/context", async (c) => {
  const goalId = c.req.query("goalId") ?? "goal-laptop";
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    `/internal/context?goalId=${encodeURIComponent(goalId)}`,
    "GET"
  );
});

const ClientStateSchema = z.object({
  commitments: z.array(z.any()).default([]),
  incomes: z.array(z.any()).default([]),
  guardrails: z.object({
    maxPerOperationCents: z.number().nonnegative(),
    minProtectedReserveCents: z.number().nonnegative(),
    protectedCurrencies: z.array(z.string()),
    blockWhenIncomeLate: z.boolean(),
    allowedRails: z.array(z.string()),
  }),
  goal: z.object({
    id: z.string(),
    title: z.string(),
    reservedCents: z.number(),
    targetCents: z.number(),
    ceilingCents: z.number(),
  }).passthrough(),
  goals: z.array(z.any()).optional(),
  reserveCents: z.number().nonnegative(),
});

const ChatPayloadSchema = z.object({
  message: z.string().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    )
    .optional(),
  contextScope: z
    .discriminatedUnion("kind", [
      z.object({ kind: z.literal("general") }),
      z.object({ kind: z.literal("goal"), goalId: z.string() }),
      z.object({ kind: z.literal("transaction"), txId: z.string() }),
    ])
    .optional(),
  clientState: ClientStateSchema,
});

app.post("/api/agent/chat", async (c) => {
  const parsed = ChatPayloadSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json(
      { ok: false, code: "VALIDATION_ERROR", error: "Payload de chat inválido." },
      400
    );
  }
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/chat",
    "POST",
    parsed.data
  );
});

app.post("/api/agent/voice", async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object" || !("clientState" in body)) {
    return c.json(
      { ok: false, code: "VALIDATION_ERROR", error: "Payload de voz inválido." },
      400
    );
  }
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/voice",
    "POST",
    body
  );
});

app.post("/api/operations/preview", async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object" || !("operation" in body) || !("clientState" in body)) {
    return c.json(
      { ok: false, code: "VALIDATION_ERROR", error: "Solicitud de cotización inválida." },
      400
    );
  }
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/preview",
    "POST",
    body
  );
});

const AuthorizePayloadSchema = z.object({
  proposalId: z.string().min(1),
  snapshotVersion: z.number().int().positive(),
  idempotencyKey: z.string().min(4).max(128),
  clientState: ClientStateSchema,
});

// Supports both POST /api/operations/:id/authorize and POST /api/operations/confirm
app.post("/api/operations/:id/authorize", async (c) => {
  const raw = await c.req.json().catch(() => ({}));
  const merged = { ...raw, proposalId: c.req.param("id") };
  const parsed = AuthorizePayloadSchema.safeParse(merged);
  if (!parsed.success) {
    return c.json(
      {
        ok: false,
        code: "VALIDATION_ERROR",
        error: "La autorización debe referenciar una propuesta inmutable válida.",
      },
      400
    );
  }
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/authorize",
    "POST",
    parsed.data
  );
});

app.post("/api/operations/confirm", async (c) => {
  const parsed = AuthorizePayloadSchema.safeParse(
    await c.req.json().catch(() => null)
  );
  if (!parsed.success) {
    return c.json(
      {
        ok: false,
        code: "VALIDATION_ERROR",
        error: "La confirmación debe referenciar una propuesta almacenada.",
      },
      400
    );
  }
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/authorize",
    "POST",
    parsed.data
  );
});

app.post("/api/operations/:id/verify", async (c) => {
  const raw = (await c.req.json().catch(() => ({}))) as {
    reserveCents?: number;
    goalCents?: number;
  };
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/verify",
    "POST",
    {
      id: c.req.param("id"),
      reserveCents: raw.reserveCents,
      goalCents: raw.goalCents,
    }
  );
});

app.get("/api/transactions/:id", async (c) => {
  const reserveCents = Number(c.req.query("reserveCents") ?? 10000);
  const goalCents = Number(c.req.query("goalCents") ?? 72000);
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/verify",
    "POST",
    {
      id: c.req.param("id"),
      reserveCents,
      goalCents,
    }
  );
});

app.post("/api/operations/pix-terms", async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    acceptedTerms?: boolean;
    requestId?: string;
    waitForApproval?: boolean;
  } | null;
  if (!body || body.acceptedTerms !== true) {
    return c.json(
      {
        ok: false,
        code: "CONSENT_REQUIRED",
        error: "Se requiere consentimiento legal explícito del titular.",
      },
      400
    );
  }
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/pix-terms",
    "POST",
    {
      acceptedTerms: true,
      requestId: body.requestId,
      waitForApproval: body.waitForApproval,
    }
  );
});

app.post("/api/goals/hunt", async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object" || !("clientState" in body)) {
    return c.json(
      { ok: false, code: "VALIDATION_ERROR", error: "Payload de meta inválido." },
      400
    );
  }
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/goals-hunt",
    "POST",
    body
  );
});

app.post("/api/goals/save", async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    action?: string;
    goal?: Record<string, unknown>;
  } | null;
  if (
    !body ||
    (body.action !== "upsert" &&
      body.action !== "archive" &&
      body.action !== "delete") ||
    !body.goal ||
    typeof body.goal.id !== "string"
  ) {
    return c.json(
      { ok: false, code: "VALIDATION_ERROR", error: "Datos de meta inválidos." },
      400
    );
  }
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/goals-save",
    "POST",
    body
  );
});

app.post("/api/goals/plan", async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    userInput?: string;
    clientState?: unknown;
  } | null;
  if (
    !body ||
    typeof body.userInput !== "string" ||
    !body.clientState
  ) {
    return c.json(
      {
        ok: false,
        code: "VALIDATION_ERROR",
        error: "Solicitud de planificación de meta inválida.",
      },
      400
    );
  }
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/goals-plan",
    "POST",
    body
  );
});

app.post("/api/obligations/save", async (c) => {
  const body = (await c.req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (
    !body ||
    (body.kind !== "commitment" &&
      body.kind !== "income" &&
      body.kind !== "profile" &&
      typeof body.dismissMatchId !== "string")
  ) {
    return c.json(
      {
        ok: false,
        code: "VALIDATION_ERROR",
        error: "Datos de compromiso o ingreso inválidos.",
      },
      400
    );
  }
  return forwardToAccountDo(
    c.env,
    c.get("accountId"),
    "/internal/obligations-save",
    "POST",
    body
  );
});

export default {
  async fetch(
    request: Request,
    env: AppEnv,
    ctx: ExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/agents/")) {
      // Allow browser OAuth redirects (/agents/.../callback?code=...&state=...)
      // which are cryptographically verified by AgentMcpOAuthProvider state.
      const isOAuthCallback = url.pathname.endsWith("/callback");
      if (!isOAuthCallback) {
        const auth = await resolveAuthenticatedAccount(
          request,
          env.CARDOPS_API_TOKEN
        );
        if (!auth.authenticated) {
          return Response.json(
            { ok: false, code: "UNAUTHORIZED", error: "Sesión no autorizada." },
            { status: 401 }
          );
        }
        const parts = url.pathname.split("/").filter(Boolean);
        if (parts.length >= 3 && parts[2] !== auth.accountId) {
          return Response.json(
            { ok: false, code: "FORBIDDEN_ACCOUNT", error: "Cuenta aislada." },
            { status: 403 }
          );
        }
      }
      const agentRes = await routeAgentRequest(request, env);
      if (agentRes) return agentRes;
    }
    return app.fetch(request, env, ctx);
  },
};
