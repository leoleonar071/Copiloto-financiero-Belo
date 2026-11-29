/**
 * CardOps Web — Workers Static Assets + proxy hacia el Worker agéntico.
 *
 * - `/api/*`  → se reenvía al backend (`cardops-agent-backend`) inyectando el
 *   token del lado servidor, para que la app web nunca lo lleve en el bundle.
 * - cualquier otra ruta → asset estático del build de Expo; si no existe,
 *   se devuelve `index.html` (SPA) para que el router resuelva en cliente.
 */

/** Mínimo estructural del binding de Assets/Workers (evita depender de workers-types). */
interface WorkerFetcher {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

interface Env {
  ASSETS: WorkerFetcher;
  BACKEND?: WorkerFetcher;
  CARDOPS_API_TOKEN?: string;
  BACKEND_URL?: string;
}

const FALLBACK_BACKEND = "https://cardops-agent-backend.cardops-belo.workers.dev";

const HOP_BY_HOP = [
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "content-encoding",
  "content-length",
];

function backendBase(env: Env): string {
  return (env.BACKEND_URL?.trim() || FALLBACK_BACKEND).replace(/\/+$/, "");
}

function corsHeaders(request: Request): Record<string, string> | null {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers": "Content-Type, Authorization, x-trace-id, x-cardops-account-id",
    "access-control-max-age": "86400",
    vary: "origin",
  };
}

async function proxyToBackend(request: Request, env: Env, url: URL): Promise<Response> {
  const cors = corsHeaders(request);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors ?? undefined });
  }

  const target = new URL(url.pathname + url.search, backendBase(env));

  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.delete("origin");
  headers.delete("referer");
  headers.delete("cookie");
  // El cliente no manda credenciales: el secreto vive en el Worker.
  headers.delete("authorization");
  headers.set("authorization", `Bearer ${env.CARDOPS_API_TOKEN ?? ""}`);
  headers.set("x-forwarded-host", url.host);
  headers.set("x-forwarded-proto", url.protocol.replace(":", ""));

  const init: RequestInit & { duplex?: string } = {
    method: request.method,
    headers,
    redirect: "manual",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
    init.duplex = "half";
  }

  // Service binding: el subrequest va directo al Worker backend, sin pasar por
  // la red pública de workers.dev (que desde otro Worker no resuelve al script).
  // Si el binding no está disponible (p. ej. `wrangler dev` local), se usa HTTP.
  let upstream: Response;
  try {
    upstream = env.BACKEND
      ? await env.BACKEND.fetch(target.toString(), init as RequestInit)
      : await fetch(target.toString(), init as RequestInit);
  } catch {
    upstream = await fetch(target.toString(), init as RequestInit);
  }

  if (!upstream.ok) {
    console.error("backend", upstream.status, target.toString());
  }

  const out = new Headers(upstream.headers);
  for (const h of HOP_BY_HOP) out.delete(h);
  out.delete("set-cookie");
  if (cors) for (const [k, v] of Object.entries(cors)) out.set(k, v);

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: out,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      return proxyToBackend(request, env, url);
    }

    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return asset;

    // SPA fallback: rutas dinámicas (/anomalia/:id, /suscripcion/:id, ...) recargan bien.
    const shell = await env.ASSETS.fetch(
      new Request(new URL("/index.html", url.origin).toString(), { method: "GET" })
    );
    if (shell.status === 200) return shell;
    return asset;
  },
};
