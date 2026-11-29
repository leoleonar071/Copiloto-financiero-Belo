# ADR 0005 — Modo dual Demo / Belo Live

- **Estado:** aceptado
- **Fecha:** 2026-11-29

## Contexto

El jurado y cualquier persona que clone el repositorio deben poder probar el
producto sin credenciales del MCP de Belo. A la vez, el valor del proyecto está
en operar contra Belo real, con saldos y 2FA verdaderos.

Mezclar datos sintéticos con saldos reales sería un error grave: un usuario
podría creer que su saldo incluye dinero ficticio.

## Decisión

Un modo explícito y conmutable (`demo` | `belo_live`) que:

- se elige en la bienvenida y se puede cambiar en Preferencias;
- mantiene **dos fuentes de datos separadas** y nunca las mezcla;
- marca visualmente el modo en toda la app (`DEMO` / `BELO LIVE`);
- permite restablecer el estado demo sin tocar datos reales.

## Alternativas consideradas

1. **Solo demo.** Simple, pero no demuestra la integración con Belo, que es el
   corazón de la hackathon.
2. **Solo live.** Imposible de evaluar sin credenciales y riesgoso para quien
   prueba.
3. **Mezclar fixtures con datos reales.** Descartado por riesgo de confusión
   financiera.

## Consecuencias

- El Modo Demo es el plan A de la demo y funciona sin red.
- El Modo Live exige `backend/.dev.vars` y el flujo OAuth + 2FA.
- Toda pantalla debe respetar `dataSourceMode`; los tests y selectores asumen
  esa separación.
