/**
 * Reescribe `dist/index.html` (build SPA de Expo) con el shell correcto para
 * móvil: viewport con `viewport-fit=cover`, theme-color, título, ícono de
 * pantalla de inicio y fondo sin flash blanco.
 *
 * Se ejecuta después de `expo export` (ver scripts/build-web.mjs).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DARK_CANVAS = "#09090B";
const LIGHT_CANVAS = "#F2F2F7";

export function patchIndexHtml(distDir) {
  const indexPath = path.join(distDir, "index.html");
  const html = fs.readFileSync(indexPath, "utf8");

  const reset = html.match(/<style id="expo-reset">[\s\S]*?<\/style>/)?.[0];
  if (!reset) throw new Error("No se encontró el reset de expo-router en index.html");

  const scripts = html.match(/<script[^>]*src="[^"]*"[^>]*><\/script>/g) ?? [];
  if (scripts.length === 0) throw new Error("No se encontraron los bundles en index.html");

  const favicon = html.match(/<link rel="icon"[^>]*>/)?.[0] ?? '<link rel="icon" href="/favicon.ico"/>';

  // Ícono para "Agregar a pantalla de inicio" (opcional, si existe el asset).
  const iconSrc = path.join(distDir, "..", "assets", "images", "icon.png");
  let appleIcon = "";
  if (fs.existsSync(iconSrc)) {
    fs.copyFileSync(iconSrc, path.join(distDir, "icon.png"));
    appleIcon = '<link rel="apple-touch-icon" href="/icon.png"/>';
  }

  const out = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
    />
    <title>CardOps · Copiloto financiero</title>
    <meta
      name="description"
      content="CardOps 4.0 — Copiloto financiero conversacional para Belo."
    />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="CardOps" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="theme-color" content="${DARK_CANVAS}" media="(prefers-color-scheme: dark)" />
    <meta name="theme-color" content="${LIGHT_CANVAS}" media="(prefers-color-scheme: light)" />
    ${favicon}
    ${appleIcon}
    ${reset}
    <style id="cardops-shell">
      html { background-color: ${DARK_CANVAS}; }
      @media (prefers-color-scheme: light) { html { background-color: ${LIGHT_CANVAS}; } }
      html, body { overscroll-behavior: none; -webkit-tap-highlight-color: transparent; }
      body { -webkit-text-size-adjust: 100%; }
    </style>
  </head>

  <body>
    <noscript>Necesitas activar JavaScript para usar CardOps.</noscript>
    <div id="root"></div>
    ${scripts.join("\n    ")}
  </body>
</html>
`;

  fs.writeFileSync(indexPath, out, "utf8");
  return indexPath;
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  const distDir = path.resolve(process.argv[2] ?? "dist");
  console.log("shell aplicado:", patchIndexHtml(distDir));
}
