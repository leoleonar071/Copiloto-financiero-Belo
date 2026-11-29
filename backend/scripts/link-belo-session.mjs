import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = path.resolve(__dirname, "..");
const ROOT_DIR = path.resolve(BACKEND_DIR, "..");
const ENV_LOCAL_PATH = path.join(ROOT_DIR, ".env.local");
const DEV_VARS_PATH = path.join(BACKEND_DIR, ".dev.vars");

function readEnvValue(filePath, key) {
  if (!fs.existsSync(filePath)) return "";
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    if (trimmed.slice(0, eqIdx).trim() === key) {
      return trimmed.slice(eqIdx + 1).trim();
    }
  }
  return "";
}

const WORKER_URL =
  readEnvValue(ENV_LOCAL_PATH, "EXPO_PUBLIC_CARDOPS_API_URL") ||
  "https://cardops-agent-backend.cardops-belo.workers.dev";
const CARDOPS_API_TOKEN = readEnvValue(
  ENV_LOCAL_PATH,
  "EXPO_PUBLIC_CARDOPS_API_TOKEN"
);

const PORT = 45891;
const REDIRECT_URI = `http://127.0.0.1:${PORT}/oauth/callback`;
const BELO_MCP_URL = "https://b2b.belo.app/mcp";
const BIFROST_ORIGIN = "https://bifrost.belo.app";
const SCOPES = [
  "offline_access",
  "account:read",
  "contacts:read",
  "deposits:read",
  "payments:read",
  "payments:write",
  "pix:read",
  "pix:write",
  "swaps:execute",
  "transactions:read",
  "transfers:initiate",
  "transfers:read",
  "vaults:read",
].join(" ");

const regRes = await fetch(`${BIFROST_ORIGIN}/oauth/register`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    client_name: "CardOps Hackathon Local Bridge",
    redirect_uris: [REDIRECT_URI],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  }),
});

if (!regRes.ok) {
  console.error("OAuth client registration failed:", regRes.status, await regRes.text());
  process.exit(1);
}

const { client_id: clientId } = await regRes.json();
const verifier = crypto.randomBytes(32).toString("base64url");
const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
const expectedState = crypto.randomUUID();

const authUrl = new URL(`${BIFROST_ORIGIN}/oauth/authorize`);
authUrl.searchParams.set("response_type", "code");
authUrl.searchParams.set("client_id", clientId);
authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
authUrl.searchParams.set("code_challenge", challenge);
authUrl.searchParams.set("code_challenge_method", "S256");
authUrl.searchParams.set("resource", "https://b2b.belo.app");
authUrl.searchParams.set("scope", SCOPES);
authUrl.searchParams.set("state", expectedState);

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
  if (reqUrl.pathname !== "/oauth/callback") {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const code = reqUrl.searchParams.get("code");
  const state = reqUrl.searchParams.get("state");
  if (!code || state !== expectedState) {
    res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
    res.end("<h2>Autorización inválida o cancelada.</h2>");
    return;
  }

  try {
    const tokRes = await fetch(`${BIFROST_ORIGIN}/oauth/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        redirect_uri: REDIRECT_URI,
        code_verifier: verifier,
        resource: "https://b2b.belo.app",
      }),
    });

    if (!tokRes.ok) {
      const errText = await tokRes.text();
      res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(`Error al obtener token de Belo (${tokRes.status}): ${errText}`);
      return;
    }

    const tokData = await tokRes.json();
    const expiresAt = Date.now() + Number(tokData.expires_in || 3600) * 1000;

    // 1. Persist dedicated credentials in backend/.dev.vars (gitignored)
    const devVarsLines = [
      `BELO_MCP_URL=${BELO_MCP_URL}`,
      `BELO_MCP_AUTH_TOKEN=${tokData.access_token}`,
      `BELO_OAUTH_REFRESH_TOKEN=${tokData.refresh_token || ""}`,
      `BELO_OAUTH_CLIENT_ID=${clientId}`,
      `CARDOPS_API_TOKEN=${CARDOPS_API_TOKEN}`,
      "",
    ];
    fs.writeFileSync(DEV_VARS_PATH, devVarsLines.join("\n"), { encoding: "utf8", mode: 0o600 });

    // 2. Sync dedicated session into Cloudflare Durable Object so app works by default
    const syncRes = await fetch(`${WORKER_URL}/api/belo/connect`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${CARDOPS_API_TOKEN}`,
      },
      body: JSON.stringify({
        serverUrl: BELO_MCP_URL,
        token: tokData.access_token,
        refreshToken: tokData.refresh_token,
        clientId,
        tokenEndpoint: `${BIFROST_ORIGIN}/oauth/token`,
        expiresAt,
      }),
    });
    const syncJson = await syncRes.json();

    // 3. Verify live balances immediately
    const ctxRes = await fetch(`${WORKER_URL}/api/context?goalId=goal-laptop`, {
      headers: { Authorization: `Bearer ${CARDOPS_API_TOKEN}` },
    });
    const ctxJson = await ctxRes.json();

    console.log("BELO_LINKED_OK:", {
      savedDevVars: true,
      cloudflareSynced: syncJson.ok === true,
      liveContextStatus: ctxRes.status,
      operatingBalanceCents: ctxJson.operatingBalanceCents,
    });

    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(
      '<!doctype html><html lang="es"><body style="background:#0B0C0E;color:#F3F4F6;font-family:system-ui;display:grid;place-items:center;min-height:100vh;margin:0"><div style="border:1px solid #23262D;border-radius:16px;padding:32px;max-width:420px;text-align:center"><h2 style="margin-top:0;color:#10B981">Sesión de Belo activa por defecto</h2><p style="color:#D1D5DB;line-height:1.5">Tu sesión dedicada quedó guardada en <code>.dev.vars</code> y sincronizada con Cloudflare sin chocar con otros clientes MCP.</p><p style="color:#9CA3AF;font-size:14px">Ya puedes cerrar esta pestaña y usar CardOps directo.</p></div></body></html>'
    );

    setTimeout(() => {
      server.close(() => process.exit(0));
    }, 600);
  } catch (err) {
    console.error("Callback error:", err);
    res.writeHead(500);
    res.end("Error interno al vincular sesión.");
  }
});

server.listen(PORT, "127.0.0.1", () => {
  const target = authUrl.toString();
  console.log("OPENING_BELO_AUTH_URL:", target);
  if (process.platform === "win32") {
    spawn("cmd", ["/c", "start", "", target], { detached: true, stdio: "ignore" }).unref();
  }
});
