# Capturas y video

Capturas reales tomadas de la demo en vivo (Modo Belo Live).

| Archivo | Pantalla | Estado |
| --- | --- | --- |
| `01-inicio.png` | Inicio: saldo libre ejecutable y prioridades | ✅ |
| `02-agente.png` | Agente: prompts contextuales y acceso a voz | ✅ |
| `03-voz.png` | Sesión de voz en vivo con resumen superior | ✅ |
| `04-inicio-desktop.png` | Inicio en escritorio (1280 px) | ✅ |
| `05-propuesta.png` | Hoja de revisión: monto, cotización, comisión | ⏳ pendiente |
| `06-2fa.png` | Estado "Confirma en Belo (2FA)" | ⏳ pendiente |
| `07-guardrail.png` | Operación bloqueada por regla | ⏳ pendiente |
| `08-comprobante.png` | Receipt verificado y saldos actualizados | ⏳ pendiente |
| `demo.gif` | Flujo completo, 8–12 s | ⏳ pendiente |

## Cómo capturar las pendientes

1. Abre la demo o `npx expo start` y entra en Modo Demo.
2. Ejecuta el flujo de [docs/DEMO.md](../DEMO.md) hasta cada estado.
3. Captura a 390×844 (móvil) y recorta al marco del dispositivo.
4. Optimiza con [Squoosh](https://squoosh.app) o `pngquant`.
5. Para el GIF: graba la pantalla y exporta a 12–15 fps, ancho 720 px.

## Convenciones

- Fondo y tipografía del Design System Editorial V6.
- Sin datos personales reales; usa el escenario demo.
- Peso objetivo: PNG < 400 KB, GIF < 3 MB.

Las imágenes se referencian desde el [README](../../README.md#capturas). Si
cambias un nombre, actualiza esa tabla.

## Origen

Las capturas actuales provienen de la sesión de QA web en
`docs/qa/` (tamaños 360/390/430 px y escritorio 1280 px). Si necesitas
regenerarlas, repite el flujo en la demo desplegada.
