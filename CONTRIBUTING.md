# Contribuir

## Estado del proyecto

CardOps es un proyecto **propietario** publicado para su evaluación en el
hackathon 30X × Makers. **No se aceptan pull requests externos** ni se concede
licencia de uso sobre el código (ver [LICENSE](LICENSE)).

Si encontraste un problema o quieres dejar feedback para la evaluación, abre
un **issue** con la plantilla correspondiente. Los reportes de seguridad van
por [SECURITY.md](SECURITY.md), no por issues públicos.

## Entorno local

Requisitos: Node.js 20+, npm.

```bash
# App (raíz)
npm install
npx expo start

# Backend
cd backend
cp .dev.vars.example .dev.vars   # Windows: copy .dev.vars.example .dev.vars
npm install
npm run dev
```

Sin credenciales de Belo puedes usar el **Modo Demo** desde la pantalla de
bienvenida.

## Antes de abrir un issue

1. Revisa [Limitaciones conocidas](README.md#limitaciones-conocidas) y
   [docs/EVALUATION.md](docs/EVALUATION.md).
2. Comprueba que no sea un problema de entorno (variables, versión de Node,
   caché de Expo).
3. Incluye pasos para reproducir, resultado esperado y resultado real.

## Estilo de código

- **TypeScript estricto** en app y backend.
- Dinero **siempre** con el núcleo decimal compartido (`src/domain/decimalMoney.ts`);
  nunca `number` para montos.
- Lógica de negocio en `src/domain/` o `backend/src/operations/`, no en
  componentes de UI.
- Comentarios y textos de producto en español; identificadores en inglés.
- Antes de proponer un cambio: `npx tsc --noEmit`, `npm run lint`,
  `npx jest --watchAll=false`, y en `backend/` `npm run typecheck && npm test`.

## Convención de commits

Se usa [Conventional Commits](https://www.conventionalcommits.org/):

```text
feat(agent): add deterministic intent router
fix(guardrails): prevent double counting across goals
docs(architecture): add money-path sequence diagram
test(domain): cover conflicting goals
chore(ci): run backend and frontend suites
```

## Ramas y releases

- `main` siempre debe compilar y pasar tests.
- Releases con [SemVer](https://semver.org/lang/es/) y entrada en
  [CHANGELOG.md](CHANGELOG.md).
