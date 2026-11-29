import type { AgentContextScope } from "../../../src/domain/contracts";

/**
 * Deterministic (0-token) financial turn intent classifier.
 *
 * Runs BEFORE the LLM so the orchestrator can:
 *  - Decouple commercial web search (`product_search`) from financial evaluation
 *    (liquidity / viability / month-end) and never expose `evaluate_goal_and_hunt_offers`
 *    unless the user explicitly asks to search for products.
 *  - Route affordability / viability / cashflow questions to the deterministic
 *    Financial Planning Engine instead of a web-search tool.
 *
 * This module is pure: no I/O, no SQLite, no Workers AI.
 */

export type FinancialTurnIntent =
  | "product_search"
  | "affordability_eval"
  | "goal_viability"
  | "month_end_liquidity"
  | "balance_inquiry"
  | "income_analysis"
  | "expense_analysis"
  | "financial_education"
  | "goal_modification"
  | "simulation"
  | "operation_prep"
  | "advice_request"
  | "authorized_execution_attempt";

interface IntentRule {
  intent: FinancialTurnIntent;
  patterns: RegExp[];
}

function normalize(message: string): string {
  return message
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// Order matters only for readability; every rule is evaluated independently,
// so a single message can legitimately match more than one intent.
const RULES: IntentRule[] = [
  {
    intent: "authorized_execution_attempt",
    patterns: [
      /^(si[í]?[,.!]?\s*)?(hazlo|confirm[aá](lo|r|la)?|ejecut[aá](lo|r)?|autoriz[oa](lo|r|me)?|adelante|dale|mandalo|envialo|compralo|ejecutalo)\s*[.!]?$/i,
      /\b(te autorizo|confirmo (la|el|los)|autoriza (la|el) (transferencia|swap|pago|envio)|dale con)\b/i,
    ],
  },
  {
    intent: "product_search",
    patterns: [
      /\b(busca|buscar|buscame|busco|encontrame|encuentrame|ofertas?|precios reales|precio real|precios? de|tienda|comprar|conseguir|mercado|barat|stock)\b/i,
      /\bque hay para (comprar|mi meta|la meta)\b/i,
      /\b(quiero (comprar|conseguir|ver|buscar)|busca algo|busca ofertas)\b/i,
    ],
  },
  {
    intent: "goal_viability",
    patterns: [
      /\b(puedo (llegar a )?comprarl[oa]? en|llego a (comprar|comprarla|comprarlo)|la compro en|cuanto (tard|necesito) .{0,30}mes|viable|en cuantos meses|cuanto por mes|cuanto ahorro por mes|cuanto deberia ahorrar|ritmo de ahorro)\b/i,
      /\b(comprar|comprarla|comprarlo|completar la meta|terminar la meta) en \d+\s*(mes|meses)\b/i,
    ],
  },
  {
    intent: "month_end_liquidity",
    patterns: [
      /\b(llegar|llegare|llego) a fin de mes\b/i,
      /\bfin de mes\b/i,
      /\bflujo de caja|cashflow|proyeccion de (caja|liquidez)|proyectame el mes|cuanto me queda (para )?el mes\b/i,
    ],
  },
  {
    intent: "affordability_eval",
    patterns: [
      /\b(puedo permitirme|me alcanza (para|pagar)|me alcanzaria|puedo pagar|puedo comprar|puedo comprarlo|puedo comprarla|esta a mi alcance|me da (para|el cuero))\b/i,
      /\b(puedo|podre) (pagar|comprar|costear)\b/i,
    ],
  },
  {
    intent: "balance_inquiry",
    patterns: [
      /\b(cuanto (tengo|hay|dispongo|queda)|que saldo|saldo libre|saldo total|cuanta plata tengo|plata disponible|disponible hoy)\b/i,
      /\b(saldo|balanse|balance)\b/i,
    ],
  },
  {
    intent: "income_analysis",
    patterns: [
      /\b(cuanto (gano|estoy ganando|vengo ganando|cobro|cobro por mes)|mis ingresos|ingresos mensuales|sueldo|salario|honorarios|cuanto me entra)\b/i,
      /\b(ingresos|ingreso|sueldo|salario|honorarios)\b/i,
    ],
  },
  {
    intent: "expense_analysis",
    patterns: [
      /\b(en que (se me va|se me esta yendo|gasto)|mis gastos|cuanto gasto|gastos (mensuales|recurrentes)|donde se me va la plata|en que estoy gastando)\b/i,
      /\b(gastos|gasto)\b/i,
    ],
  },
  {
    intent: "financial_education",
    patterns: [
      /\b(que diferencia hay|que es (usdt|usdc|argt|brl|btc|eth|sol)|que significa|como funciona|que conviene (mas|guardar)|que es mejor|rendimiento|yield|tasa|explicame)\b/i,
      /\b(diferencia|explica|educacion financiera|que son las alcancias)\b/i,
    ],
  },
  {
    intent: "goal_modification",
    patterns: [
      /\b(cambia|cambiale|modifica|modificale|ajusta|ajustale|actualiza|actualizale|extiende|extiendele|acorta|pospone|posponelo|archiva|archivala|elimina la meta|cambia el plazo|cambia la meta|nuevo plazo|otro monto|otro presupuesto)\b/i,
      /\bguarda que (gano|cobro|mi sueldo|mi ingreso)\b/i,
    ],
  },
  {
    intent: "simulation",
    patterns: [
      /\b(que pasa si (ahorro|gano|gasto|cobro)|simula|simulame|escenario|si ahorro \d+|proyectame|que pasaria si)\b/i,
    ],
  },
  {
    intent: "operation_prep",
    patterns: [
      /\b(transfierel[eo]|enviale|mandale|pagale|enviar|transferir|manda|envia|pasa(me)? \d|swap|cambia a (usdt|usdc)|convierte|pix|retiro|retirar|fondeo|cotiza|cotizame|prepare|prepara)\b/i,
    ],
  },
  {
    intent: "advice_request",
    patterns: [
      /\b(recomi[eé]ndame|recomendame|recomend[aá]s|aconsej[aá]me|asesor[aá]me|que (me )?recomend[aá]s|dame (una )?recomendaci[oó]n|que me conviene|que deber[ií]a (comprar|ahorrar|invertir)|en qu[eé] invertir|cu[aá]nto deber[ií]a ahorrar|decime (qu[eé] comprar|si me conviene|qu[eé] me conviene)|me conviene|que me aconsej[aá]s)\b/i,
    ],
  },
];

export function classifyFinancialTurnIntent(
  message: string,
  _contextScope?: AgentContextScope
): FinancialTurnIntent[] {
  const normalized = normalize(message);
  if (!normalized) return [];

  const intents: FinancialTurnIntent[] = [];
  for (const rule of RULES) {
    if (rule.patterns.some((re) => re.test(normalized))) {
      intents.push(rule.intent);
    }
  }

  // A turn that ends in pure confirmation is treated exclusively as an execution
  // attempt so the pre-LLM HITL guard can intercept it without burning tokens.
  if (intents.includes("authorized_execution_attempt")) {
    return ["authorized_execution_attempt"];
  }

  return intents;
}

export function hasCommercialSearchIntent(
  intents: FinancialTurnIntent[]
): boolean {
  return intents.includes("product_search");
}

export function isFinancialPlanningIntent(
  intents: FinancialTurnIntent[]
): boolean {
  return intents.some((i) =>
    [
      "affordability_eval",
      "goal_viability",
      "month_end_liquidity",
      "income_analysis",
      "expense_analysis",
      "simulation",
    ].includes(i)
  );
}

export function isGatedFinancialIntent(
  intents: FinancialTurnIntent[]
): boolean {
  return intents.some((i) =>
    [
      "affordability_eval",
      "goal_viability",
      "month_end_liquidity",
      "advice_request",
    ].includes(i)
  );
}
