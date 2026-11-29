import type {
  GoalCategory,
  GoalDraftProposal,
} from "../../../src/demo/types";
import type {
  ClientFinancialSnapshot,
  GoalPlanAnswer,
  GoalPlanOption,
  GoalPlanQuestion,
  GoalPlanRequest,
  GoalPlanResponse,
} from "../../../src/domain/contracts";
import {
  centsToDecimalString,
  decimalToCents,
} from "../../../src/domain/decimalMoney";
import { computeAuthoritativeLiquidity } from "../../../src/domain/guardrails";
import {
  type AgentInferenceProvider,
  isAiBudgetExceeded,
} from "../ai/provider";
import type { AccountRepository } from "../storage/repository";

export interface FinancialGoalContext {
  spendableCents: number;
  operatingCents: number;
  commitmentsCents: number;
  reserveCents: number;
  summaryLabel: string;
}

export function buildFinancialGoalContext(
  clientState: ClientFinancialSnapshot,
  overrideOperatingCents?: number
): FinancialGoalContext {
  const operatingCents =
    overrideOperatingCents ?? clientState.operatingBalanceCents ?? 0;
  const effectiveReserveCents = Math.max(
    clientState.reserveCents,
    clientState.guardrails.minProtectedReserveCents
  );
  const activeGoalReservations = (clientState.goals ?? [])
    .filter((g) => g.searchState !== "archived")
    .reduce((sum, g) => sum + g.reservedCents, 0);

  const liquidity = computeAuthoritativeLiquidity({
    operatingBalanceCents: operatingCents,
    commitments: clientState.commitments,
    reserveCents: effectiveReserveCents,
    activeReservationsCents: activeGoalReservations,
  });

  const commitmentsCents =
    liquidity.essentialCommitmentsCents + liquidity.flexibleCommitmentsCents;

  const parts: string[] = [
    `Libre hoy: US$ ${centsToDecimalString(liquidity.spendableCents)}`,
  ];
  if (commitmentsCents > 0) {
    parts.push(`Compromisos: US$ ${centsToDecimalString(commitmentsCents)}`);
  }
  if (liquidity.reserveCents > 0) {
    parts.push(
      `Reserva protegida: US$ ${centsToDecimalString(liquidity.reserveCents)}`
    );
  }

  return {
    spendableCents: liquidity.spendableCents,
    operatingCents,
    commitmentsCents,
    reserveCents: liquidity.reserveCents,
    summaryLabel: parts.join(" · "),
  };
}

const VAGUE_OR_GIBBERISH_PATTERNS = [
  /^(hola|buenas|hey|test|prueba|asdf[a-z]*|qwer[a-z]*|zxcv[a-z]*|nose|no se|nada|algo|cosa|meta|comprar|viajar|ahorrar|plata|dinero|quiero|ayuda|\?+|\.+|\d+)$/i,
  /[bcdfghjklmnpqrstvwxyz]{4,}/i,
];

export function isNonsenseOrTooVagueGoalInput(rawInput: string): boolean {
  const cleaned = rawInput.trim();
  if (cleaned.length < 4) return true;
  if (VAGUE_OR_GIBBERISH_PATTERNS.some((re) => re.test(cleaned))) return true;

  const lettersOnly = cleaned.replace(/[^a-záéíóúñü]/gi, "");
  if (lettersOnly.length < 3) return true;

  // Detect keyboard mashing without vowels (e.g. "xkcdpt", "hjklmn")
  const vowels = lettersOnly.match(/[aeiouáéíóúü]/gi)?.length ?? 0;
  if (lettersOnly.length >= 5 && vowels === 0) return true;

  // Very generic 2-word phrases like "quiero comprar" / "una meta" / "tener plata"
  if (
    /^(quiero\s+(una\s+)?(meta|cosa|algo|comprar|ahorrar)|hacer\s+una\s+meta|crear\s+meta|tener\s+(mas\s+)?(plata|dinero))$/i.test(
      cleaned
    )
  ) {
    return true;
  }

  return false;
}

function inferCategoryDeterministic(text: string): GoalCategory {
  const lower = text.toLowerCase();
  if (
    /\b(viaj|vuelo|pasaje|vacacion|hotel|brasil|r[ií]o|europa|miami|bariloche|madrid|canc[uú]n|escapada)\b/.test(
      lower
    )
  ) {
    return "travel";
  }
  if (/\b(emergencia|colch[oó]n|imprevisto|reserva|seguridad)\b/.test(lower)) {
    return "emergency";
  }
  if (
    /\b(laptop|notebook|lapto|notbuk|compu|macbook|pc|celular|celu|iphone|samsung|telefono|monitor|ipad|tablet|ps5|consola|auricular|camara|bici|moto|heladera|lavarropas|tele|tv|comprar)\b/.test(
      lower
    )
  ) {
    return "purchase";
  }
  return "savings";
}

function extractExplicitUsdCents(text: string): number {
  const match =
    text.match(
      /(?:us\$|usd|u\$s|\$)\s*(\d{2,6}(?:[.,]\d{1,2})?)/i
    ) ??
    text.match(
      /(\d{2,6}(?:[.,]\d{1,2})?)\s*(?:usd|d[oó]lares|dolares)/i
    );
  if (!match) return 0;
  const normalized = match[1].replace(",", ".");
  return decimalToCents(normalized);
}

function extractExplicitMonths(text: string): number {
  const match = text.match(/(\d{1,2})\s*(?:mes|meses)/i);
  if (!match) return 0;
  const m = Number(match[1]);
  return Number.isFinite(m) && m >= 1 && m <= 60 ? m : 0;
}

function buildRecommendedTimelineQuestion(
  targetCents: number,
  fin: FinancialGoalContext
): GoalPlanQuestion {
  const remaining = Math.max(5000, targetCents);
  // Calibrate recommended months to user's liquidity & commitments
  const hasTightLiquidity =
    fin.spendableCents < Math.round(remaining * 0.35) ||
    fin.commitmentsCents > fin.spendableCents;
  const recMonths = hasTightLiquidity ? 6 : 4;
  const fastMonths = Math.max(2, Math.round(recMonths * 0.65));
  const relaxedMonths = Math.min(18, Math.round(recMonths * 1.6));

  const recMonthly = centsToDecimalString(Math.ceil(remaining / recMonths));
  const fastMonthly = centsToDecimalString(Math.ceil(remaining / fastMonths));
  const relaxedMonthly = centsToDecimalString(
    Math.ceil(remaining / relaxedMonths)
  );

  return {
    id: "timeline_plan",
    title: "Plazo y esfuerzo mensual realista",
    customPlaceholder: "Ej: 5 meses o US$ 120 por mes",
    options: [
      {
        id: "opt_rec_months",
        label: `${recMonths} meses (~US$ ${recMonthly}/mes)`,
        subtitle:
          fin.commitmentsCents > 0
            ? "Equilibrado: cuida tu liquidez y tus compromisos próximos."
            : "Ritmo sostenible sin tocar tu reserva protegida.",
        value: `${recMonths} meses`,
        recommended: true,
      },
      {
        id: "opt_fast_months",
        label: `${fastMonths} meses (~US$ ${fastMonthly}/mes)`,
        subtitle: "Ritmo acelerado si priorizas alcanzarla antes.",
        value: `${fastMonths} meses`,
      },
      {
        id: "opt_relaxed_months",
        label: `${relaxedMonths} meses (~US$ ${relaxedMonthly}/mes)`,
        subtitle: "Cuota mensual liviana para mayor holgura.",
        value: `${relaxedMonths} meses`,
      },
    ],
  };
}

function buildDeterministicScopeQuestion(
  rawInput: string,
  category: GoalCategory
): GoalPlanQuestion {
  const lower = rawInput.toLowerCase();

  if (category === "purchase") {
    if (/\b(laptop|notebook|lapto|notbuk|compu|macbook|pc)\b/.test(lower)) {
      return {
        id: "scope_tier",
        title: "Gama y especificaciones para buscar sin ruido",
        customPlaceholder: "Ej: ThinkPad 16GB RAM hasta US$ 850",
        options: [
          {
            id: "tier_dev",
            label: "Gama trabajo/programación · 16GB RAM, 512GB SSD (~US$ 950)",
            subtitle:
              "Lenovo IdeaPad / Asus VivoBook nuevas con garantía oficial.",
            value:
              "Notebook 16GB RAM 512GB SSD nueva para trabajo/programación, presupuesto 950 USD, marca sugerida Lenovo",
            recommended: true,
          },
          {
            id: "tier_entry",
            label: "Uso diario y estudio · 16GB RAM, 256/512GB SSD (~US$ 680)",
            subtitle: "Menor inversión inicial manteniendo fluidez.",
            value:
              "Notebook 16GB RAM 256GB SSD uso estudio y oficina, presupuesto 680 USD",
          },
          {
            id: "tier_pro",
            label: "Gama alta / MacBook Air M2-M3 16GB (~US$ 1.450)",
            subtitle: "Máxima batería y rendimiento profesional.",
            value:
              "Apple MacBook Air 16GB RAM 512GB SSD nueva, presupuesto 1450 USD, marca Apple",
          },
        ],
      };
    }

    if (/\b(celular|iphone|samsung|telefono|movil)\b/.test(lower)) {
      return {
        id: "scope_tier",
        title: "Gama y capacidad del equipo",
        customPlaceholder: "Ej: Samsung S24 256GB ~US$ 800",
        options: [
          {
            id: "phone_mid_high",
            label: "Gama media-alta 256GB · 5G nueva (~US$ 550)",
            subtitle: "Excelente cámara y batería sin sobreprecio.",
            value:
              "Smartphone 256GB 5G libre nuevo en caja sellada, presupuesto 550 USD",
            recommended: true,
          },
          {
            id: "phone_flagship",
            label: "Gama alta / iPhone o Galaxy S 256GB (~US$ 1.050)",
            subtitle: "Tope de línea con mayor vida útil y reventa.",
            value:
              "iPhone / Samsung Galaxy gama alta 256GB nuevo sellado, presupuesto 1050 USD",
          },
          {
            id: "phone_entry",
            label: "Equipo práctico 128GB (~US$ 320)",
            subtitle: "Meta corta y rápida de alcanzar.",
            value: "Smartphone 128GB libre nuevo, presupuesto 320 USD",
          },
        ],
      };
    }

    return {
      id: "scope_tier",
      title: "Presupuesto y características clave del producto",
      customPlaceholder: "Ej: Modelo exacto, capacidad y presupuesto en US$",
      options: [
        {
          id: "prod_balanced",
          label: "Calidad/precio equilibrada (~US$ 500) · Producto nuevo",
          subtitle: "Filtra usados, repuestos y publicaciones sin stock.",
          value: `${rawInput.trim()} nuevo con garantía oficial, presupuesto 500 USD`,
          recommended: true,
        },
        {
          id: "prod_compact",
          label: "Opción accesible (~US$ 250) · Meta rápida",
          subtitle: "Menor impacto mensual sobre tu saldo libre.",
          value: `${rawInput.trim()} gama entrada nueva, presupuesto 250 USD`,
        },
        {
          id: "prod_premium",
          label: "Gama superior / profesional (~US$ 950)",
          subtitle: "Prioriza prestaciones altas y durabilidad.",
          value: `${rawInput.trim()} gama alta profesional nueva, presupuesto 950 USD`,
        },
      ],
    };
  }

  if (category === "travel") {
    return {
      id: "scope_tier",
      title: "Estilo de viaje y presupuesto estimado",
      customPlaceholder: "Ej: 7 noches en Río en marzo, US$ 1.100",
      options: [
        {
          id: "travel_regional",
          label: "Escapada regional 5-7 noches (~US$ 950)",
          subtitle: "Vuelos + alojamiento bien ubicado con margen para gastos.",
          value: `${rawInput.trim()} 7 noches vuelos y estadía, presupuesto 950 USD`,
          recommended: true,
        },
        {
          id: "travel_short",
          label: "Viaje corto / nacional 4 noches (~US$ 480)",
          subtitle: "Ideal para concretar en pocos meses.",
          value: `${rawInput.trim()} 4 noches escapada corta, presupuesto 480 USD`,
        },
        {
          id: "travel_long",
          label: "Viaje internacional 10-14 noches (~US$ 2.200)",
          subtitle: "Planificación anticipada con cuota mensual ordenada.",
          value: `${rawInput.trim()} 12 noches viaje internacional completo, presupuesto 2200 USD`,
        },
      ],
    };
  }

  if (category === "emergency") {
    const baseBase = Math.max(30000, finBaseEmergency(rawInput));
    return {
      id: "scope_tier",
      title: "Tamaño de tu colchón de tranquilidad",
      customPlaceholder: "Ej: US$ 1.000 de reserva intocable",
      options: [
        {
          id: "em_standard",
          label: `Colchón gradual · US$ ${centsToDecimalString(baseBase)}`,
          subtitle: "Cubre imprevistos sin inmovilizar toda tu liquidez hoy.",
          value: `Fondo de emergencia líquido en stablecoins, presupuesto ${centsToDecimalString(baseBase)} USD`,
          recommended: true,
        },
        {
          id: "em_starter",
          label: "Primer escudo rápido · US$ 300",
          subtitle: "Ideal para completarlo pronto y ganar tranquilidad.",
          value: "Fondo inicial para imprevistos, presupuesto 300 USD",
        },
        {
          id: "em_full",
          label: "Reserva sólida · US$ 1.500",
          subtitle: "3 meses de respaldo ante gastos fijos.",
          value: "Fondo de reserva de 3 meses en USDC/USDT, presupuesto 1500 USD",
        },
      ],
    };
  }

  return {
    id: "scope_tier",
    title: "Monto objetivo que quieres reunir",
    customPlaceholder: "Ej: US$ 800 para curso o proyecto",
    options: [
      {
        id: "sav_mid",
        label: "Meta intermedia · US$ 600",
        subtitle: "Buen equilibrio entre impacto y constancia mensual.",
        value: `${rawInput.trim()}, ahorro estructurado, presupuesto 600 USD`,
        recommended: true,
      },
      {
        id: "sav_small",
        label: "Meta ágil · US$ 300",
        subtitle: "Fácil de sostener sin ajustar tu mes.",
        value: `${rawInput.trim()}, ahorro corto plazo, presupuesto 300 USD`,
      },
      {
        id: "sav_large",
        label: "Meta mayor · US$ 1.200",
        subtitle: "Para proyectos importantes a mediano plazo.",
        value: `${rawInput.trim()}, ahorro mediano plazo, presupuesto 1200 USD`,
      },
    ],
  };
}

function finBaseEmergency(rawInput: string): number {
  const explicit = extractExplicitUsdCents(rawInput);
  return explicit > 0 ? explicit : 60000;
}

function normalizeCleanTitle(rawInput: string, category: GoalCategory): string {
  let clean = rawInput
    .trim()
    .replace(
      /^(quiero|quisiera|necesito|me gustar[ií]a)\s+(crear\s+una\s+meta\s+para\s+|ahorrar\s+para\s+|comprar\s+|ir\s+a\s+|hacer\s+)?/i,
      ""
    )
    .trim();
  if (!clean) {
    return category === "travel"
      ? "Próximo viaje"
      : category === "emergency"
        ? "Fondo de emergencia"
        : category === "purchase"
          ? "Compra planificada"
          : "Meta de ahorro";
  }
  clean = clean.split(/[,.]/)[0]?.trim() || clean;
  if (clean.length > 48) {
    clean = clean.slice(0, 48).trim();
  }
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

interface AiStructuredGoalPlan {
  status?: "needs_rephrase" | "needs_options" | "ready";
  assistantMessage?: string;
  suggestions?: string[];
  questions?: Array<{
    id?: string;
    title?: string;
    customPlaceholder?: string;
    options?: Array<{
      id?: string;
      label?: string;
      subtitle?: string;
      value?: string;
      recommended?: boolean;
    }>;
  }>;
  draft?: {
    title?: string;
    category?: GoalCategory;
    targetUsd?: string | number;
    ceilingUsd?: string | number;
    deadlineMonths?: number | string;
    brand?: string;
    brandStrict?: boolean;
    specsSummary?: string;
    market?: string;
    summaryNote?: string;
  };
}

function extractFirstJsonObject(raw: string): AiStructuredGoalPlan | null {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as AiStructuredGoalPlan;
  } catch {
    return null;
  }
}

/**
 * Deterministic + LLM-enriched Goal Architect.
 * - Rejects nonsense/typos politely with concrete inspiration chips.
 * - Crosses the user's goal with real Belo spendable liquidity, commitments, and reserve.
 * - Emits Antigravity-style 3-option cards (1 Recommended + 2 alternatives + custom input)
 *   whenever key criteria are missing or unrealistic.
 * - Emits a normalized, typo-free GoalDraftProposal ready for Serper once complete.
 */
export async function planStructuredGoal(params: {
  req: GoalPlanRequest;
  ai?: AgentInferenceProvider;
  repo?: AccountRepository;
  maxAiBudgetUsd?: string;
}): Promise<GoalPlanResponse> {
  const { req, ai, repo, maxAiBudgetUsd = "1.00" } = params;
  const fin = buildFinancialGoalContext(req.clientState);
  const rawInput = req.userInput.trim();
  const answers: GoalPlanAnswer[] = req.answers ?? [];

  // 1. Fast deterministic rejection of gibberish or ultra-ambiguous text on step 1
  if (answers.length === 0 && isNonsenseOrTooVagueGoalInput(rawInput)) {
    return {
      ok: true,
      status: "needs_rephrase",
      assistantMessage:
        "No terminé de entender qué objetivo tienes en mente. Cuéntame en una frase qué quieres comprar, qué viaje planeas o qué respaldo quieres armar (no importa si no sabes el precio exacto).",
      financialSummaryLabel: fin.summaryLabel,
      suggestions: [
        "Comprar una laptop para trabajar o programar",
        "Planear un viaje a Brasil de 7 días",
        "Armar un fondo de emergencia en dólares",
      ],
    };
  }

  // 2. Try LLM-assisted financial & product planning when available within budget
  if (ai && repo) {
    const budget = repo.getAiBudget(maxAiBudgetUsd);
    if (!isAiBudgetExceeded(budget.spentUsd, maxAiBudgetUsd)) {
      try {
        const aiResult = await runLlmGoalPlanner({
          rawInput,
          answers,
          fin,
          ai,
          repo,
        });
        if (aiResult) {
          return aiResult;
        }
      } catch {
        // Graceful fallback to deterministic financial planner below
      }
    }
  }

  // 3. Deterministic fallback (works offline, in tests, or if AI budget is exhausted)
  return buildDeterministicGoalPlan(rawInput, answers, fin);
}

async function runLlmGoalPlanner(params: {
  rawInput: string;
  answers: GoalPlanAnswer[];
  fin: FinancialGoalContext;
  ai: AgentInferenceProvider;
  repo: AccountRepository;
}): Promise<GoalPlanResponse | null> {
  const { rawInput, answers, fin, ai, repo } = params;

  const answersText =
    answers.length > 0
      ? answers
          .map(
            (a, idx) =>
              `${idx + 1}. ${a.questionTitle}: ${a.selectedLabel} (${a.selectedValue})`
          )
          .join("\n")
      : "Ninguna todavía (primer turno).";

  const systemPrompt = `Eres el Arquitecto Financiero de Metas de CardOps.
Tu trabajo es ayudar al usuario a definir una meta financiera IMPECABLE, realista y bien escrita, tomando en cuenta su estado financiero real y evitando metas ambiguas o mal redactadas que arruinen la búsqueda web de ofertas.

<ESTADO_FINANCIERO_REAL>
- Saldo operativo total: US$ ${centsToDecimalString(fin.operatingCents)}
- Compromisos / deudas próximas: US$ ${centsToDecimalString(fin.commitmentsCents)}
- Reserva mínima protegida: US$ ${centsToDecimalString(fin.reserveCents)}
- Saldo libre real hoy: US$ ${centsToDecimalString(fin.spendableCents)}
</ESTADO_FINANCIERO_REAL>

REGLAS ESTRICTAS DE UX (MODO PLAN):
1. "needs_rephrase" SOLO se permite cuando el texto NO menciona ningún producto, viaje, ahorro ni objetivo reconocible (ej. teclas al azar, saludos sueltos o bromas). NUNCA uses "needs_rephrase" si el usuario ya mencionó qué quiere (ej. "kiero una lapto pa progrmar", "viaje a brasil", "comprar celu") aunque tenga faltas de ortografía o le falten presupuesto/plazo/specs: en TODOS esos casos DEBES usar "status": "needs_options".
2. Si el usuario YA respondió las preguntas (<RESPUESTAS_ELEGIDAS> no está vacío) O si desde el inicio dio objetivo claro + especificaciones/alcance + presupuesto aproximado + plazo en meses:
   - DEBES devolver "status": "ready" y construir "draft" corrigiendo cualquier error de ortografía (ej. "lapto pa progrmar" -> "Notebook para programación"), normalizando marcas y redactando "specsSummary" con términos precisos de mercado (ej. "16 GB RAM, 512 GB SSD, pantalla 15.6, nueva") para que Google Shopping encuentre ofertas exactas en Argentina/LATAM.
   - Si propuso un plazo demasiado agresivo para su saldo libre y compromisos, menciónalo con tacto en "assistantMessage" y sugiere un ritmo saludable en "summaryNote".
3. Si es el primer turno y el usuario mencionó un objetivo válido pero faltan datos clave (como gama/especificaciones/presupuesto realista o plazo en meses):
   - Devuelve OBLIGATORIAMENTE "status": "needs_options" con 2 preguntas en "questions" (Pregunta 1: gama/alcance con precio estimado en US$; Pregunta 2: plazo en meses y cuota mensual según sus finanzas).
   - CADA pregunta DEBE tener EXACTAMENTE 3 opciones en "options":
     * La primera opción DEBE tener "recommended": true y estar calibrada a su liquidez real, deudas/compromisos y precios reales de mercado en USD.
     * Las otras 2 opciones deben ser alternativas claras (ej. una más económica/rápida y otra más completa/holgada).
     * Incluye "customPlaceholder" corto para que la UI muestre una 4ta opción personalizada.

RESPONDE ÚNICAMENTE CON UN OBJETO JSON VÁLIDO (sin bloques markdown ni texto fuera del JSON) con esta estructura exacta:
{
  "status": "needs_rephrase" | "needs_options" | "ready",
  "assistantMessage": "1-2 oraciones cálidas y precisas mencionando cómo impacta en su liquidez/compromisos",
  "suggestions": ["solo si needs_rephrase"],
  "questions": [
    {
      "id": "scope_or_timeline",
      "title": "Título corto de la decisión",
      "customPlaceholder": "Ej: Otra especificación o monto...",
      "options": [
        { "id": "opt1", "label": "Opción recomendada clara (con ~US$ o meses)", "subtitle": "Por qué te conviene según tus finanzas", "value": "valor estructurado completo", "recommended": true },
        { "id": "opt2", "label": "Alternativa 2", "subtitle": "Explicación breve", "value": "valor 2", "recommended": false },
        { "id": "opt3", "label": "Alternativa 3", "subtitle": "Explicación breve", "value": "valor 3", "recommended": false }
      ]
    }
  ],
  "draft": {
    "title": "Nombre limpio y bien escrito (sin errores ortográficos)",
    "category": "purchase" | "travel" | "emergency" | "savings",
    "targetUsd": "950.00",
    "ceilingUsd": "1090.00",
    "deadlineMonths": 6,
    "brand": "Marca limpia o vacío",
    "brandStrict": false,
    "specsSummary": "Especificaciones limpias para buscador o detalle del viaje/ahorro",
    "market": "Argentina",
    "summaryNote": "Ritmo mensual y consejo financiero breve"
  }
}`;

  const userPrompt = `<INTENCION_INICIAL_USUARIO>
${rawInput}
</INTENCION_INICIAL_USUARIO>

<RESPUESTAS_ELEGIDAS>
${answersText}
</RESPUESTAS_ELEGIDAS>`;

  const turn = await ai.completeTurn({
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    tools: [],
  });

  repo.recordAiSpend(
    turn.estimatedCostUsd,
    turn.promptTokens,
    turn.completionTokens
  );

  const parsed = extractFirstJsonObject(turn.text);
  if (!parsed || !parsed.status) return null;

  if (parsed.status === "needs_rephrase") {
    // Safety net: if the user actually named a clear category/intent (even with typos like "lapto"),
    // never bounce them back to plain text — fall through to structured 3-option cards!
    const detectedCat = inferCategoryDeterministic(rawInput);
    const hasRecognizableIntent =
      detectedCat !== "savings" ||
      /\b(ahorr|curso|auto|casa|mudanza|estudio|proyecto|fondo)\b/i.test(rawInput);
    if (hasRecognizableIntent) {
      return buildDeterministicGoalPlan(rawInput, answers, fin);
    }

    return {
      ok: true,
      status: "needs_rephrase",
      assistantMessage:
        parsed.assistantMessage?.trim() ||
        "Cuéntame con un poco más de detalle qué quieres comprar o ahorrar para darte opciones realistas.",
      financialSummaryLabel: fin.summaryLabel,
      suggestions:
        Array.isArray(parsed.suggestions) && parsed.suggestions.length > 0
          ? parsed.suggestions.slice(0, 3).map(String)
          : [
              "Comprar una notebook para trabajar",
              "Viajar 7 días en vacaciones",
              "Crear un fondo para imprevistos",
            ],
    };
  }

  if (
    parsed.status === "needs_options" &&
    answers.length === 0 &&
    Array.isArray(parsed.questions) &&
    parsed.questions.length > 0
  ) {
    const cleanQuestions: GoalPlanQuestion[] = parsed.questions
      .slice(0, 2)
      .map((q, qIdx) => {
        const rawOpts = Array.isArray(q.options) ? q.options.slice(0, 3) : [];
        const options: GoalPlanOption[] = rawOpts.map((o, oIdx) => ({
          id: String(o.id || `q${qIdx}_opt${oIdx}`),
          label: String(o.label || `Opción ${oIdx + 1}`).trim(),
          subtitle: String(o.subtitle || "").trim(),
          value: String(o.value || o.label || "").trim(),
          recommended: oIdx === 0 ? true : Boolean(o.recommended),
        }));
        if (options.length > 0 && !options.some((o) => o.recommended)) {
          options[0].recommended = true;
        }
        return {
          id: String(q.id || `q_${qIdx}`),
          title: String(q.title || "Elige la opción que mejor se adapte").trim(),
          customPlaceholder: String(
            q.customPlaceholder || "Escribir otra opción personalizada..."
          ).trim(),
          options,
        };
      })
      .filter((q) => q.options.length >= 2);

    if (cleanQuestions.length > 0) {
      return {
        ok: true,
        status: "needs_options",
        assistantMessage:
          parsed.assistantMessage?.trim() ||
          "Para armar una meta precisa y adaptada a tu liquidez actual, elige qué alternativa encaja mejor contigo:",
        financialSummaryLabel: fin.summaryLabel,
        questions: cleanQuestions,
      };
    }
  }

  if (parsed.draft) {
    const d = parsed.draft;
    const cat: GoalCategory =
      d.category === "travel" ||
      d.category === "emergency" ||
      d.category === "savings"
        ? d.category
        : "purchase";
    const targetCents = Math.max(
      1000,
      decimalToCents(String(d.targetUsd ?? "500"))
    );
    const rawCeiling = decimalToCents(String(d.ceilingUsd ?? "0"));
    const ceilingCents =
      rawCeiling >= targetCents ? rawCeiling : Math.round(targetCents * 1.15);
    const deadlineMonths = Math.max(
      1,
      Math.min(60, Math.round(Number(d.deadlineMonths) || 4))
    );
    const monthlyUsd = centsToDecimalString(
      Math.ceil(targetCents / deadlineMonths)
    );
    const brand = typeof d.brand === "string" ? d.brand.trim() : "";

    const draft: GoalDraftProposal = {
      id: `draft-plan-${Date.now()}`,
      mode: "create",
      title:
        typeof d.title === "string" && d.title.trim().length >= 3
          ? d.title.trim()
          : normalizeCleanTitle(rawInput, cat),
      category: cat,
      targetCents,
      ceilingCents,
      deadlineMonths,
      brand,
      brandStrict:
        typeof d.brandStrict === "boolean" ? d.brandStrict : Boolean(brand),
      specsSummary:
        typeof d.specsSummary === "string" && d.specsSummary.trim().length >= 3
          ? d.specsSummary.trim()
          : rawInput,
      market:
        typeof d.market === "string" && d.market.trim()
          ? d.market.trim()
          : "Argentina",
      summaryNote:
        typeof d.summaryNote === "string" && d.summaryNote.trim()
          ? d.summaryNote.trim()
          : `Ritmo sugerido: US$ ${monthlyUsd}/mes durante ${deadlineMonths} ${deadlineMonths === 1 ? "mes" : "meses"} cuidando tu reserva.`,
    };

    return {
      ok: true,
      status: "ready",
      assistantMessage:
        parsed.assistantMessage?.trim() ||
        "Dejé tu meta estructurada y con criterios limpios para buscar ofertas reales sin ruido.",
      financialSummaryLabel: fin.summaryLabel,
      draft,
    };
  }

  return null;
}

export function buildDeterministicGoalPlan(
  rawInput: string,
  answers: GoalPlanAnswer[],
  fin: FinancialGoalContext
): GoalPlanResponse {
  const combinedText = [
    rawInput,
    ...answers.map((a) => `${a.selectedLabel} ${a.selectedValue}`),
  ].join(" ");

  const category = inferCategoryDeterministic(combinedText);
  const explicitCents = extractExplicitUsdCents(combinedText);
  const explicitMonths = extractExplicitMonths(combinedText);
  const hasRichSpecs =
    rawInput.split(/\s+/).length >= 5 || answers.length > 0;

  if (answers.length === 0 && (explicitCents <= 0 || explicitMonths <= 0 || !hasRichSpecs)) {
    const questions: GoalPlanQuestion[] = [];
    let referenceTarget = explicitCents > 0 ? explicitCents : 85000;

    if (explicitCents <= 0 || !hasRichSpecs) {
      const scopeQ = buildDeterministicScopeQuestion(rawInput, category);
      questions.push(scopeQ);
      const firstOptCents = extractExplicitUsdCents(
        scopeQ.options[0]?.value ?? ""
      );
      if (firstOptCents > 0) referenceTarget = firstOptCents;
    }

    if (explicitMonths <= 0) {
      questions.push(buildRecommendedTimelineQuestion(referenceTarget, fin));
    }

    return {
      ok: true,
      status: "needs_options",
      assistantMessage:
        fin.commitmentsCents > 0
          ? `Revisé tu liquidez libre (US$ ${centsToDecimalString(fin.spendableCents)}) y tus compromisos próximos. Elige estas opciones recomendadas para estructurar bien tu meta:`
          : `Viendo tu saldo libre actual (US$ ${centsToDecimalString(fin.spendableCents)}), te sugiero estas opciones para que la meta quede clara y realista:`,
      financialSummaryLabel: fin.summaryLabel,
      questions: questions.slice(0, 2),
    };
  }

  const finalTargetCents = explicitCents > 0 ? explicitCents : 80000;
  const finalMonths = explicitMonths > 0 ? explicitMonths : 5;
  const ceilingCents = Math.round(finalTargetCents * 1.15);
  const monthlyUsd = centsToDecimalString(
    Math.ceil(finalTargetCents / finalMonths)
  );

  const brandMatch = combinedText.match(
    /\b(Lenovo|Apple|Asus|Dell|HP|Samsung|Sony|Xiaomi|Motorola|LG|Nintendo)\b/i
  );
  const brand = brandMatch
    ? brandMatch[1].charAt(0).toUpperCase() +
      brandMatch[1].slice(1).toLowerCase()
    : "";

  const scopeAnswer = answers.find((a) => a.questionId !== "timeline_plan");
  const cleanSpecs = scopeAnswer
    ? scopeAnswer.selectedValue
        .replace(/,\s*presupuesto\s+\d+\s*USD.*$/i, "")
        .trim()
    : rawInput.trim();

  const draft: GoalDraftProposal = {
    id: `draft-plan-${Date.now()}`,
    mode: "create",
    title: normalizeCleanTitle(rawInput, category),
    category,
    targetCents: finalTargetCents,
    ceilingCents,
    deadlineMonths: finalMonths,
    brand,
    brandStrict: Boolean(brand),
    specsSummary: cleanSpecs,
    market: "Argentina",
    summaryNote: `Ritmo estimado: US$ ${monthlyUsd}/mes durante ${finalMonths} ${finalMonths === 1 ? "mes" : "meses"} respetando tu reserva protegida.`,
  };

  return {
    ok: true,
    status: "ready",
    assistantMessage:
      "¡Perfecto! Estructuré tu meta con criterios limpios y un ritmo acorde a tus finanzas. Revísala y confírmala para guardarla.",
    financialSummaryLabel: fin.summaryLabel,
    draft,
  };
}
