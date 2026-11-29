/**
 * Build de producción para la web.
 *
 * 1. Aparta `.env.local` para que el bundle NO incluya el token del backend
 *    (en producción la app usa el proxy mismo-origen del Worker `cardops-web`).
 * 2. Exporta el build web de Expo en modo SPA.
 * 3. Aplica el shell HTML móvil (`viewport-fit`, theme-color, título).
 * 4. Restaura `.env.local` siempre, incluso si el export falla.
 * 5. Falla si detecta el token dentro del bundle.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { patchIndexHtml } from "./patch-web-html.mjs";

const root = process.cwd();
const envLocal = path.join(root, ".env.local");
const backup = path.join(root, ".env.local.web-build-bak");
const distDir = path.join(root, "dist");
const TIMEOUT_MS = 15 * 60 * 1000;

const readToken = () => {
  if (!fs.existsSync(envLocal)) return null;
  const match = fs
    .readFileSync(envLocal, "utf8")
    .match(/^EXPO_PUBLIC_CARDOPS_API_TOKEN\s*=\s*"?([^"\r\n]+)"?/m);
  return match?.[1]?.trim() || null;
};

const token = readToken();

function restoreEnvLocal() {
  if (fs.existsSync(backup)) {
    fs.rmSync(envLocal, { force: true });
    fs.renameSync(backup, envLocal);
    console.log("· .env.local restaurado");
  }
}

function findTokenInBundle() {
  if (!token) return null;
  const jsDir = path.join(distDir, "_expo", "static", "js", "web");
  if (!fs.existsSync(jsDir)) return null;
  for (const name of fs.readdirSync(jsDir)) {
    if (!name.endsWith(".js")) continue;
    if (fs.readFileSync(path.join(jsDir, name), "utf8").includes(token)) {
      return name;
    }
  }
  return null;
}

let exitCode = 0;
const startedAt = Date.now();

try {
  if (fs.existsSync(envLocal)) {
    fs.rmSync(backup, { force: true });
    fs.renameSync(envLocal, backup);
    console.log("· .env.local apartado durante el build");
  }

  const expoCli = path.join(root, "node_modules", "expo", "bin", "cli");
  const result = spawnSync(
    process.execPath,
    [expoCli, "export", "--platform", "web", "--clear"],
    { cwd: root, stdio: "inherit", timeout: TIMEOUT_MS, killSignal: "SIGTERM" }
  );

  // El CLI de Expo a veces no cierra el proceso aunque el export haya terminado.
  const indexPath = path.join(distDir, "index.html");
  const built =
    fs.existsSync(indexPath) && fs.statSync(indexPath).mtimeMs > startedAt - 5_000;

  if (!built) {
    console.error("· export no produjo dist/index.html (código", result.status, ")");
    exitCode = result.status ?? 1;
  }
} catch (err) {
  console.error(err);
  exitCode = 1;
} finally {
  restoreEnvLocal();
}

if (exitCode === 0) {
  const leaked = findTokenInBundle();
  if (leaked) {
    console.error(`· ABORTADO: el token quedó dentro de ${leaked}`);
    exitCode = 1;
  } else {
    console.log("· sin secretos en el bundle");
    console.log("· shell HTML aplicado:", patchIndexHtml(distDir));
  }
}

process.exit(exitCode);
