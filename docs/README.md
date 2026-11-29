# Documentación

Índice de la documentación técnica y de evaluación de CardOps 4.0.

| Documento | Para qué |
| --- | --- |
| [README](../README.md) | Puerta de entrada: problema, solución, features y quickstart |
| [ARCHITECTURE](ARCHITECTURE.md) | Capas, camino del dinero, estados, API y ADRs |
| [EVALUATION](EVALUATION.md) | Guía para el jurado: criterios → evidencia → verificación |
| [DEMO](DEMO.md) | Guion de 2 minutos, planes A/B/C y preguntas frecuentes |
| [DEPLOY_WEB](DEPLOY_WEB.md) | URLs de producción y cómo redesplegar la web y el Worker |
| [SECURITY](../SECURITY.md) | Modelo de confianza, amenazas, secretos y no-alcance |
| [ROADMAP](../ROADMAP.md) | Hecho, siguiente y fuera de alcance |
| [CONTRIBUTING](../CONTRIBUTING.md) | Entorno local, estilo y convenciones |
| [CHANGELOG](../CHANGELOG.md) | Historial de versiones |

## Diagramas

Fuentes Mermaid en [`diagrams/`](diagrams/):

1. [Contexto](diagrams/01-contexto.mmd)
2. [Secuencia del dinero](diagrams/02-secuencia-dinero.mmd)
3. [Estados de una propuesta](diagrams/03-estados-propuesta.mmd)
4. [Pipeline determinista](diagrams/04-pipeline-determinista.mmd)
5. [Modelo de datos](diagrams/05-modelo-datos.mmd)
6. [Despliegue](diagrams/06-despliegue.mmd)

GitHub renderiza Mermaid directamente en los `.md`; para exportar a SVG/PNG:

```bash
npx -y @mermaid-js/mermaid-cli -i docs/diagrams/02-secuencia-dinero.mmd \
  -o docs/assets/02-secuencia-dinero.svg
```

## Decisiones de arquitectura

En [`adr/`](adr/):

- [0001 — Dinero con BigInt](adr/0001-dinero-decimal-bigint.md)
- [0002 — Cero confirmaciones al LLM](adr/0002-cero-confirmaciones-al-llm.md)
- [0003 — SQLite por cuenta en Durable Objects](adr/0003-sqlite-por-cuenta-en-durable-object.md)
- [0004 — Router de intenciones determinista](adr/0004-router-de-intenciones-determinista.md)
- [0005 — Modo dual Demo / Live](adr/0005-modo-dual-demo-live.md)
- [0006 — Cloudflare-first](adr/0006-cloudflare-first.md)

## Otros

- [`audit/`](audit/) — auditoría de contexto financiero, intención y memoria.
- [`assets/`](assets/) — capturas y video demo (pendientes de generar).
