# Deploy web de CardOps (Cloudflare Workers)

## URL en producción

| Qué | Dónde |
|---|---|
| App (web + celular) | https://cardops-web.cardops-belo.workers.dev |
| API agéntica | https://cardops-agent-backend.cardops-belo.workers.dev |

La app abre directo en modo **BELO LIVE** con la cuenta ya vinculada en el Durable Object:
**no hay login, ni registro, ni pantalla intermedia.**

## Arquitectura

```
cardops-web  (Worker con Static Assets + proxy)
   ├── /            → build de Expo (`dist/`), SPA
   └── /api/*       → Service Binding → cardops-agent-backend
                      (inyecta Authorization: Bearer <secret>)
```

- El token **no viaja en el bundle**: vive como secret del Worker `cardops-web`.
- El service binding evita el salto público por `*.workers.dev`, que desde otro
  Worker de la misma cuenta devuelve "There is nothing here yet" (404).
- `not_found_handling: "none"` + fallback manual a `/index.html` en el Worker:
  así las rutas dinámicas (`/anomalia/:id`, `/suscripcion/:id`) recargan bien.

## Redesplegar la web

```powershell
npm run deploy:web
```

Ese script (`scripts/build-web.mjs`):

1. Aparta `.env.local` para que el token no quede dentro del bundle.
2. Exporta el build web en modo SPA.
3. Aplica el shell HTML móvil (`viewport-fit=cover`, `theme-color`, título).
4. Aún así verifica que el token no apareció en `dist/` y falla si aparece.

> El CLI de Expo a veces no cierra el proceso al terminar el export; el script
> detecta el artefacto generado y restaura `.env.local` igualmente.

## Redesplegar el backend

```powershell
cd backend
npx wrangler deploy src/edgeWorker.ts
```

**Cuidado:** `SERPER_API_KEY` ya no es una variable plana, es un secret. No hace
falta `--keep-vars`; el deploy normal conserva los secrets y las DO.

## Verificaciones rápidas

```powershell
# sesión de Belo viva en la cuenta
curl.exe -s "https://cardops-agent-backend.cardops-belo.workers.dev/api/belo/status"

# token de la app web (proxy)
curl.exe -s "https://cardops-web.cardops-belo.workers.dev/api/health"

# presupuesto de IA restante
curl.exe -s "https://cardops-web.cardops-belo.workers.dev/api/context?goalId=goal-laptop"
```

## Si la demo se queda sin agente

El gasto de IA es **acumulado** en el Durable Object (`ai_budget_ledger`) y el tope
está en 5.00 USD. Si se agota, subir `MAX_AI_BUDGET_USD` en `backend/wrangler.jsonc`
y redesplegar el backend.

## Si Belo revoca la sesión

```powershell
cd backend
npm run link:belo
```

Abre el OAuth de Belo una vez y vuelve a sincronizar el Durable Object.

## Rollback

```powershell
# web
npx wrangler rollback --name cardops-web
# backend (¡afecta la demo!)
cd backend && npx wrangler rollback --name cardops-agent-backend
```
