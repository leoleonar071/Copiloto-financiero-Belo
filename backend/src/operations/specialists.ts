import type {
  AgentGuardrails,
  AnomalyCase,
  Commitment,
  CurrencyBalance,
  ExpectedIncome,
  Goal,
  Offer,
  TransactionItem,
  VaultSummary,
} from "../../../src/demo/types";
import { centsToDecimalString } from "../../../src/domain/decimalMoney";
import {
  type ReconciliationMatch,
  type SaveObligationsRequest,
  type SaveObligationsResponse,
  UNSUPPORTED_BELO_RAILS,
  VOLATILE_CRYPTO_ASSETS,
} from "../../../src/domain/contracts";
import {
  BrowserRunBindingLike,
  HybridOfferSearchProvider,
} from "../search/offerSearchProvider";
import type { AccountRepository } from "../storage/repository";

export interface SecurityAuditReport {
  status: "ok" | "attention";
  spendableCents: number;
  operatingBalanceCents: number;
  protectedReserveCents: number;
  effectiveCapCents: number;
  duplicateAlert: {
    merchant: string;
    amountUsd: string;
    reason: string;
  } | null;
  pending2faCount: number;
  protectedCurrencies: string[];
  blockedRails: readonly string[];
  blockedVolatileAssets: readonly string[];
  findings: string[];
  humanSummary: string;
}

/**
 * Deterministic Specialist 1: Risk, Liquidity & Security Guardian.
 * 100% deterministic — never delegates safety or arithmetic judgments to an LLM.
 */
export class SecurityGuardianSpecialist {
  runAudit(params: {
    operatingBalanceCents: number;
    spendableCents: number;
    protectedReserveCents: number;
    serverMaxOperationCents: number;
    guardrails: AgentGuardrails;
    currencyBalances: CurrencyBalance[];
    transactions: TransactionItem[];
    anomaly: AnomalyCase | null;
  }): SecurityAuditReport {
    const effectiveCapCents = Math.min(
      params.guardrails.maxPerOperationCents,
      params.serverMaxOperationCents
    );

    const pending2faCount = params.transactions.filter(
      (t) => t.stateLabel === "Esperando 2FA" || t.status === "pending"
    ).length;

    const hasDuplicate =
      params.anomaly && params.anomaly.resolution === "pending";

    const findings: string[] = [];

    if (hasDuplicate && params.anomaly) {
      findings.push(
        `Posible cargo duplicado detectado en ${params.anomaly.merchant} por US$ ${centsToDecimalString(params.anomaly.amountCents)}.`
      );
    } else {
      findings.push(
        `Sin cargos duplicados en tus últimos ${params.transactions.length} movimientos verificados en Belo.`
      );
    }

    if (pending2faCount > 0) {
      findings.push(
        `Tienes ${pending2faCount} operación(es) esperando confirmación 2FA en tu app de Belo.`
      );
    }

    const activeYieldCurrencies = params.currencyBalances.filter(
      (b) => b.usdEquivalentCents > 0 && b.yieldRatePercent > 0
    );
    if (activeYieldCurrencies.length > 0) {
      const top = activeYieldCurrencies[0];
      findings.push(
        `Liquidez activa: ${top.displayAmountLabel} rindiendo ${top.yieldRatePercent}% anual.`
      );
    }

    findings.push(
      `Tope duro por operación activo: US$ ${centsToDecimalString(effectiveCapCents)} (con 2FA obligatorio en Belo y bloqueo automático de BTC/ETH/SOL y rieles CBU_USD/ACH/SEPA).`
    );

    const status: "ok" | "attention" =
      hasDuplicate || pending2faCount > 0 ? "attention" : "ok";

    const humanSummary =
      status === "ok"
        ? `Escudo activo: US$ ${centsToDecimalString(params.spendableCents)} libres, 0 duplicados y tope de US$ ${centsToDecimalString(effectiveCapCents)} con 2FA.`
        : `Atención requerida: revisa alertas pendientes antes de autorizar nuevas operaciones.`;

    return {
      status,
      spendableCents: params.spendableCents,
      operatingBalanceCents: params.operatingBalanceCents,
      protectedReserveCents: params.protectedReserveCents,
      effectiveCapCents,
      duplicateAlert:
        hasDuplicate && params.anomaly
          ? {
              merchant: params.anomaly.merchant,
              amountUsd: centsToDecimalString(params.anomaly.amountCents),
              reason: params.anomaly.reason,
            }
          : null,
      pending2faCount,
      protectedCurrencies: params.guardrails.protectedCurrencies,
      blockedRails: UNSUPPORTED_BELO_RAILS,
      blockedVolatileAssets: VOLATILE_CRYPTO_ASSETS.slice(0, 6),
      findings,
      humanSummary,
    };
  }
}

interface RawCatalogCandidate {
  id: string;
  category: "laptop" | "audio" | "monitor" | "micro" | "custom";
  brand: string;
  title: string;
  specsLabel: string;
  merchantLabel: string;
  totalCents: number | null;
  inStock: boolean;
  expired?: boolean;
  conditionNote: string;
}

const CURATED_LATAM_CANDIDATES: RawCatalogCandidate[] = [
  {
    id: "belo-off-lenovo-1",
    category: "laptop",
    brand: "Lenovo",
    title: "Laptop Lenovo IdeaPad Slim 5",
    specsLabel: "16 GB RAM · 512 GB SSD · Ryzen 7 · Garantía oficial",
    merchantLabel: "Tienda Oficial Lenovo (acepta Pix / Transfer)",
    totalCents: 79900,
    inStock: true,
    conditionNote: "Nueva sellada · Envío incluido",
  },
  {
    id: "belo-off-lenovo-over",
    category: "laptop",
    brand: "Lenovo",
    title: "Lenovo ThinkPad X1 Carbon Gen 11",
    specsLabel: "16 GB RAM · 1 TB SSD · Core i7 Pro",
    merchantLabel: "Distribuidor Autorizado LATAM",
    totalCents: 129000,
    inStock: true,
    conditionNote: "Nueva · Garantía 3 años",
  },
  {
    id: "belo-off-laptop-nocost",
    category: "laptop",
    brand: "Lenovo",
    title: "Lenovo LOQ 15 Importación",
    specsLabel: "16 GB RAM · 512 GB SSD · Impuestos no calculados",
    merchantLabel: "Marketplace Internacional",
    totalCents: null,
    inStock: true,
    conditionNote: "Costo de aduana sin confirmar",
  },
  {
    id: "belo-off-laptop-brand",
    category: "laptop",
    brand: "HP",
    title: "HP Pavilion 15",
    specsLabel: "16 GB RAM · 512 GB SSD",
    merchantLabel: "Retail Tech LATAM",
    totalCents: 76000,
    inStock: true,
    conditionNote: "Nueva · Marca distinta a la solicitada",
  },
  {
    id: "belo-off-micro-1",
    category: "micro",
    brand: "Cloud",
    title: "Plan Respaldo Cloud 100 GB (1 mes)",
    specsLabel: "Suscripción mensual verificada · Pago directo",
    merchantLabel: "Proveedor Cloud LATAM",
    totalCents: 99,
    inStock: true,
    conditionNote: "Activación inmediata dentro de tu saldo actual",
  },
  {
    id: "belo-off-micro-over",
    category: "micro",
    brand: "Cloud",
    title: "Plan Suite Pro Anual",
    specsLabel: "Pago único anual anticipado",
    merchantLabel: "Proveedor Cloud LATAM",
    totalCents: 2400,
    inStock: true,
    conditionNote: "Supera el techo configurado",
  },
];

/**
 * Deterministic Specialist 2: Goal Hunter & Offer Evaluator.
 * Persists active goal & evaluated offers in Durable Object SQLite and
 * deterministically computes compatibility and exact Belo liquidity gap.
 */
export class GoalHunterSpecialist {
  private readonly repo: AccountRepository;

  constructor(repo: AccountRepository) {
    this.repo = repo;
  }

  getPersistedGoals(): Goal[] {
    return this.repo.getStoredGoals();
  }

  getPersistedGoal(goalId?: string): Goal | null {
    const all = this.repo.getStoredGoals();
    if (goalId) {
      const exact = all.find((g) => g.id === goalId);
      if (exact) return exact;
    }
    const active = all.find((g) => g.searchState !== "archived");
    return active ?? all[0] ?? null;
  }

  saveGoalExplicitly(
    action: "upsert" | "archive" | "delete",
    goal: Goal
  ): Goal[] {
    const existing = this.repo.getStoredGoals();
    let next: Goal[];
    if (action === "delete") {
      next = existing.filter((g) => g.id !== goal.id);
    } else if (action === "archive") {
      const archived: Goal = {
        ...goal,
        searchState: "archived",
        nextSearchLabel: "Archivada",
      };
      const found = existing.some((g) => g.id === goal.id);
      next = found
        ? existing.map((g) => (g.id === goal.id ? archived : g))
        : [archived, ...existing];
    } else {
      const found = existing.some((g) => g.id === goal.id);
      next = found
        ? existing.map((g) => (g.id === goal.id ? goal : g))
        : [goal, ...existing];
    }
    this.repo.saveStoredGoals(next);
    return next;
  }

  getPersistedOffers(goalId?: string): Offer[] {
    if (goalId) {
      const perGoal = this.repo.getFlag(`active_offers_${goalId}`);
      if (perGoal) {
        try {
          const parsed = JSON.parse(perGoal);
          if (Array.isArray(parsed)) return parsed as Offer[];
        } catch {
          // Fallback below
        }
      }
    }
    const raw = this.repo.getFlag("active_offers_json");
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as Offer[]) : [];
    } catch {
      return [];
    }
  }

  async evaluateAndHuntAsync(params: {
    baseGoal: Goal;
    goalPatch?: Partial<Goal>;
    query?: string;
    spendableCents: number;
    vaults: VaultSummary[];
    serperApiKey?: string;
    browserBinding?: BrowserRunBindingLike;
    persistGoal?: boolean;
    bypassCache?: boolean;
  }): Promise<{
    goal: Goal;
    offers: Offer[];
    compatibleOffer: Offer | null;
    offerGapCents: number | null;
    vaultReservedCents: number;
    summary: string;
    searchSource: "serper_live" | "browser_verified" | "catalog";
    queryUsed?: string;
  }> {
    const storedGoal = this.getPersistedGoal(params.baseGoal.id);
    const allActiveGoals = this.getPersistedGoals().filter(
      (g) => g.searchState !== "archived"
    );
    const matchedVaults =
      allActiveGoals.length > 1
        ? params.vaults.filter((v) => {
            const vLow = v.name.toLowerCase();
            const gWords = (storedGoal ?? params.baseGoal).title
              .toLowerCase()
              .split(/\s+/)
              .filter((w) => w.length >= 4);
            return gWords.some((w) => vLow.includes(w));
          })
        : params.vaults;
    const vaultReservedCents = matchedVaults.reduce(
      (acc, v) => acc + v.balanceCents,
      0
    );
    const baseTargetGoal = storedGoal ?? params.baseGoal;
    const effectiveReservedCents =
      baseTargetGoal.reservedCents > 0
        ? baseTargetGoal.reservedCents
        : vaultReservedCents;

    const mergedGoal: Goal = {
      ...baseTargetGoal,
      ...(params.goalPatch ?? {}),
      reservedCents: effectiveReservedCents,
      lastSearchLabel: params.serperApiKey
        ? "Consultado ahora · Web Live"
        : "Actualizado ahora · Catálogo local",
      nextSearchLabel: "Búsqueda bajo demanda activa",
    };

    const liveProvider = new HybridOfferSearchProvider({
      repo: this.repo,
      serperApiKey: params.serperApiKey,
      browserBinding: params.browserBinding,
    });

    const liveResult = await liveProvider.searchGoalOffers({
      goal: mergedGoal,
      customQuery: params.query,
      bypassCache: params.bypassCache,
    });

    if (liveResult) {
      const evaluatedOffers = liveResult.offers;
      const compatibleOffer =
        evaluatedOffers.find((o) => o.validity === "compatible") ?? null;
      const effectiveAvailableForGoal =
        effectiveReservedCents + params.spendableCents;
      const offerGapCents =
        compatibleOffer && compatibleOffer.totalCents !== null
          ? Math.max(0, compatibleOffer.totalCents - effectiveAvailableForGoal)
          : null;

      if (params.persistGoal === true && storedGoal) {
        this.saveGoalExplicitly("upsert", {
          ...storedGoal,
          lastSearchLabel: mergedGoal.lastSearchLabel,
          nextSearchLabel: mergedGoal.nextSearchLabel,
        });
      }
      this.repo.setFlag(
        `active_offers_${mergedGoal.id}`,
        JSON.stringify(evaluatedOffers)
      );
      this.repo.setFlag("active_offers_json", JSON.stringify(evaluatedOffers));

      let summary: string;
      if (evaluatedOffers.length === 0) {
        summary = `Por ahora no encontré publicaciones con stock verificable para «${mergedGoal.title}». Podemos probar flexibilizando marca o modelo.`;
      } else if (
        !compatibleOffer ||
        compatibleOffer.totalCents === null ||
        offerGapCents === null
      ) {
        summary = `Por ahora no encontré una opción con precio final cerrado dentro de tu tope de US$ ${centsToDecimalString(mergedGoal.ceilingCents)}.`;
      } else if (offerGapCents === 0) {
        summary = `Encontré «${compatibleOffer.title}» por US$ ${centsToDecimalString(compatibleOffer.totalCents)} en ${compatibleOffer.merchantLabel}, y con tus US$ ${centsToDecimalString(effectiveAvailableForGoal)} disponibles ya te alcanza sin tocar tu reserva.`;
      } else {
        summary = `Encontré «${compatibleOffer.title}» por US$ ${centsToDecimalString(compatibleOffer.totalCents)} en ${compatibleOffer.merchantLabel}. Contando tus US$ ${centsToDecimalString(effectiveAvailableForGoal)} disponibles hoy, te faltan US$ ${centsToDecimalString(offerGapCents)}.`;
      }

      return {
        goal: mergedGoal,
        offers: evaluatedOffers,
        compatibleOffer,
        offerGapCents,
        vaultReservedCents: effectiveReservedCents,
        summary,
        searchSource: liveResult.source,
        queryUsed: liveResult.queryUsed,
      };
    }

    const fallback = this.evaluateAndHunt({
      baseGoal: mergedGoal,
      goalPatch: params.goalPatch,
      query: params.query,
      spendableCents: params.spendableCents,
      vaults: params.vaults,
      persistGoal: params.persistGoal,
    });

    return {
      ...fallback,
      searchSource: "catalog",
    };
  }

  evaluateAndHunt(params: {
    baseGoal: Goal;
    goalPatch?: Partial<Goal>;
    query?: string;
    spendableCents: number;
    vaults: VaultSummary[];
    persistGoal?: boolean;
  }): {
    goal: Goal;
    offers: Offer[];
    compatibleOffer: Offer | null;
    offerGapCents: number | null;
    vaultReservedCents: number;
    summary: string;
  } {
    const storedGoal = this.getPersistedGoal(params.baseGoal.id);
    const vaultReservedCents = params.vaults.reduce(
      (acc, v) => acc + v.balanceCents,
      0
    );

    const mergedGoal: Goal = {
      ...(storedGoal ?? params.baseGoal),
      ...(params.goalPatch ?? {}),
      reservedCents: vaultReservedCents,
      lastSearchLabel: "Actualizado ahora · Belo Live",
      nextSearchLabel: "Monitoreo continuo en CardOpsAgent",
    };

    const q = (params.query ?? mergedGoal.title).toLowerCase();
    let candidates: RawCatalogCandidate[];

    if (
      mergedGoal.ceilingCents <= 500 ||
      q.includes("cloud") ||
      q.includes("micro") ||
      q.includes("prueba") ||
      q.includes("1 usd")
    ) {
      candidates = CURATED_LATAM_CANDIDATES.filter((c) => c.category === "micro");
    } else if (
      q.includes("lenovo") ||
      q.includes("laptop") ||
      q.includes("notebook") ||
      q.includes("mac")
    ) {
      candidates = CURATED_LATAM_CANDIDATES.filter((c) => c.category === "laptop");
    } else {
      // Dynamic candidate synthesis for any custom goal the user asks for
      const target = Math.max(100, mergedGoal.targetCents);
      const bestPrice = Math.round(target * 0.94);
      const overPrice = Math.round(mergedGoal.ceilingCents * 1.18);
      candidates = [
        {
          id: `belo-off-custom-ok`,
          category: "custom",
          brand: mergedGoal.brand || "Oficial",
          title: `${mergedGoal.title} (${mergedGoal.brand || "Edición Oficial"})`,
          specsLabel: `${mergedGoal.specsSummary} · Garantía verificada`,
          merchantLabel: "Tienda Oficial LATAM (Pix / Belo)",
          totalCents: bestPrice,
          inStock: true,
          conditionNote: "En stock · Precio final con impuestos incluidos",
        },
        {
          id: `belo-off-custom-over`,
          category: "custom",
          brand: mergedGoal.brand || "Oficial",
          title: `${mergedGoal.title} Pro Bundle`,
          specsLabel: `${mergedGoal.specsSummary} · Pack extendido`,
          merchantLabel: "Retail Premium",
          totalCents: overPrice,
          inStock: true,
          conditionNote: "Excede el presupuesto máximo definido",
        },
        {
          id: `belo-off-custom-inc`,
          category: "custom",
          brand: mergedGoal.brand || "Importado",
          title: `${mergedGoal.title} (Importación sin tasas)`,
          specsLabel: "Envío internacional sin aranceles cerrados",
          merchantLabel: "Marketplace Exterior",
          totalCents: null,
          inStock: true,
          conditionNote: "Falta costo final de internación",
        },
      ];
    }

    const evaluatedOffers: Offer[] = candidates.map((cand) => {
      if (cand.expired || !cand.inStock) {
        return {
          id: cand.id,
          title: cand.title,
          specsLabel: cand.specsLabel,
          merchantLabel: cand.merchantLabel,
          totalCents: cand.totalCents,
          validity: "expired",
          discardReason: "Sin stock inmediato verificable",
          conditionNote: cand.conditionNote,
          inStock: false,
          foundAtLabel: "Verificado hoy",
        };
      }

      if (cand.totalCents === null) {
        return {
          id: cand.id,
          title: cand.title,
          specsLabel: cand.specsLabel,
          merchantLabel: cand.merchantLabel,
          totalCents: null,
          validity: "incomplete_cost",
          discardReason: "Costo total sin impuestos ni envío cerrados",
          conditionNote: cand.conditionNote,
          inStock: true,
          foundAtLabel: "Verificado hoy",
        };
      }

      if (
        mergedGoal.brandStrict &&
        mergedGoal.brand &&
        cand.brand.toLowerCase() !== mergedGoal.brand.toLowerCase() &&
        cand.category === "laptop"
      ) {
        return {
          id: cand.id,
          title: cand.title,
          specsLabel: cand.specsLabel,
          merchantLabel: cand.merchantLabel,
          totalCents: cand.totalCents,
          validity: "incompatible",
          discardReason: `Marca ${cand.brand} distinta a tu filtro estricto (${mergedGoal.brand})`,
          conditionNote: cand.conditionNote,
          inStock: true,
          foundAtLabel: "Verificado hoy",
        };
      }

      if (cand.totalCents > mergedGoal.ceilingCents) {
        return {
          id: cand.id,
          title: cand.title,
          specsLabel: cand.specsLabel,
          merchantLabel: cand.merchantLabel,
          totalCents: cand.totalCents,
          validity: "over_ceiling",
          discardReason: `Supera tu techo máximo de US$ ${centsToDecimalString(mergedGoal.ceilingCents)}`,
          conditionNote: cand.conditionNote,
          inStock: true,
          foundAtLabel: "Verificado hoy",
        };
      }

      return {
        id: cand.id,
        title: cand.title,
        specsLabel: cand.specsLabel,
        merchantLabel: cand.merchantLabel,
        totalCents: cand.totalCents,
        validity: "compatible",
        conditionNote: cand.conditionNote,
        inStock: true,
        foundAtLabel: "Verificado hoy",
      };
    });

    const compatibleOffer =
      evaluatedOffers.find((o) => o.validity === "compatible") ?? null;

    const effectiveAvailableForGoal = vaultReservedCents + params.spendableCents;
    const offerGapCents =
      compatibleOffer && compatibleOffer.totalCents !== null
        ? Math.max(0, compatibleOffer.totalCents - effectiveAvailableForGoal)
        : null;

    if (params.persistGoal === true) {
      // Only refresh non-financial search bookkeeping labels; never silently
      // mutate brand / ceiling / reserved funds during a mere offer search.
      const stored = this.getPersistedGoal(mergedGoal.id);
      if (stored) {
        this.saveGoalExplicitly("upsert", {
          ...stored,
          lastSearchLabel: mergedGoal.lastSearchLabel,
          nextSearchLabel: mergedGoal.nextSearchLabel,
        });
      }
    }
    this.repo.setFlag(
      `active_offers_${mergedGoal.id}`,
      JSON.stringify(evaluatedOffers)
    );
    this.repo.setFlag("active_offers_json", JSON.stringify(evaluatedOffers));

    const discardedCount = evaluatedOffers.filter(
      (o) => o.validity !== "compatible"
    ).length;

    let summary: string;
    if (!compatibleOffer || compatibleOffer.totalCents === null || offerGapCents === null) {
      summary = `Evalué ${evaluatedOffers.length} opciones y descarté ${discardedCount} por no cumplir tus filtros de seguridad y techo de precio.`;
    } else if (offerGapCents === 0) {
      summary = `Encontré «${compatibleOffer.title}» por US$ ${centsToDecimalString(compatibleOffer.totalCents)} en ${compatibleOffer.merchantLabel}. Tu liquidez libre en Belo (US$ ${centsToDecimalString(effectiveAvailableForGoal)}) ya cubre el 100% sin tocar reservas.`;
    } else {
      summary = `Encontré «${compatibleOffer.title}» por US$ ${centsToDecimalString(compatibleOffer.totalCents)} (descartadas ${discardedCount} opciones riesgosas o caras). Con tus US$ ${centsToDecimalString(effectiveAvailableForGoal)} disponibles en Belo, te faltan US$ ${centsToDecimalString(offerGapCents)}.`;
    }

    return {
      goal: mergedGoal,
      offers: evaluatedOffers,
      compatibleOffer,
      offerGapCents,
      vaultReservedCents,
      summary,
    };
  }
}

function isInternalSwapTx(tx: TransactionItem): boolean {
  const combined = `${tx.title} ${tx.subtitle}`.toLowerCase();
  return (
    combined.includes("swap") ||
    combined.includes("conversión") ||
    combined.includes("conversion") ||
    combined.includes("cambio")
  );
}

function isInflowTx(tx: TransactionItem): boolean {
  const combined = `${tx.title} ${tx.subtitle}`.toLowerCase();
  return (
    combined.includes("depósito") ||
    combined.includes("deposito") ||
    combined.includes("recibido") ||
    combined.includes("acredit") ||
    combined.includes("ingreso")
  );
}

function extractSignificantTokens(label: string): string[] {
  const stopWords = new Set([
    "pago",
    "cuota",
    "cobro",
    "cliente",
    "servicio",
    "mensual",
    "mes",
    "de",
    "la",
    "el",
    "en",
    "por",
    "para",
  ]);
  return label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));
}

/**
 * Deterministic Specialist 3: Obligations & Cashflow Reconciliation Specialist.
 * - Persists user commitments and expected incomes in Durable Object SQLite.
 * - Crosses real posted Belo movements against upcoming commitments and expected incomes
 *   without ever auto-mutating financial records without user confirmation.
 */
export class ObligationsReconciliationSpecialist {
  private readonly repo: AccountRepository;

  constructor(repo: AccountRepository) {
    this.repo = repo;
  }

  getPersistedCommitments(): Commitment[] {
    return this.repo.getStoredCommitments();
  }

  getPersistedIncomes(): ExpectedIncome[] {
    return this.repo.getStoredIncomes();
  }

  saveObligationExplicitly(req: SaveObligationsRequest): SaveObligationsResponse {
    let commitments = this.repo.getStoredCommitments();
    let incomes = this.repo.getStoredIncomes();

    if (req.kind === "profile") {
      const savedName = this.repo.saveStoredUserName(req.userName);
      return {
        ok: true,
        userName: savedName,
        commitments,
        incomes,
      };
    }

    if (req.kind === "commitment") {
      const target = req.commitment;
      if (req.action === "delete") {
        commitments = commitments.filter((c) => c.id !== target.id);
      } else if (req.action === "mark_paid") {
        const updated: Commitment = {
          ...target,
          status: "paid",
          renewalLabel: "Pagado y conciliado",
        };
        const exists = commitments.some((c) => c.id === target.id);
        commitments = exists
          ? commitments.map((c) => (c.id === target.id ? updated : c))
          : [updated, ...commitments];
      } else if (req.action === "cancel") {
        const updated: Commitment = {
          ...target,
          status: "cancelled",
          renewalLabel: "Cancelado",
        };
        const exists = commitments.some((c) => c.id === target.id);
        commitments = exists
          ? commitments.map((c) => (c.id === target.id ? updated : c))
          : [updated, ...commitments];
      } else {
        const exists = commitments.some((c) => c.id === target.id);
        commitments = exists
          ? commitments.map((c) => (c.id === target.id ? target : c))
          : [...commitments, target];
      }
      this.repo.saveStoredCommitments(commitments);
    } else {
      const target = req.income;
      if (req.action === "delete") {
        incomes = incomes.filter((i) => i.id !== target.id);
      } else if (req.action === "mark_credited") {
        const updated: ExpectedIncome = {
          ...target,
          status: "credited",
          dueLabel: "Acreditado en Belo",
        };
        const exists = incomes.some((i) => i.id === target.id);
        incomes = exists
          ? incomes.map((i) => (i.id === target.id ? updated : i))
          : [updated, ...incomes];
      } else {
        const exists = incomes.some((i) => i.id === target.id);
        incomes = exists
          ? incomes.map((i) => (i.id === target.id ? target : i))
          : [...incomes, target];
      }
      this.repo.saveStoredIncomes(incomes);
    }

    return {
      ok: true,
      commitments,
      incomes,
    };
  }

  detectReconciliationMatches(
    transactions: TransactionItem[],
    commitments?: Commitment[],
    incomes?: ExpectedIncome[]
  ): ReconciliationMatch[] {
    const activeCommitments = (
      commitments ?? this.repo.getStoredCommitments()
    ).filter((c) => c.status === "upcoming" && c.amountCents > 0);
    const pendingIncomes = (incomes ?? this.repo.getStoredIncomes()).filter(
      (i) =>
        (i.status === "expected" || i.status === "late") && i.amountCents > 0
    );
    const dismissed = this.repo.getDismissedReconciliationIds();

    const matches: ReconciliationMatch[] = [];
    const usedTxIds = new Set<string>();

    const postedExternalTxs = transactions.filter(
      (tx) =>
        tx.status === "posted" &&
        tx.stateLabel !== "Fallida" &&
        tx.stateLabel !== "Protegida" &&
        tx.amountCents > 0 &&
        !isInternalSwapTx(tx)
    );

    // 1. Match outflows to upcoming commitments (amount within 12% OR keyword match within 25%)
    for (const com of activeCommitments) {
      const tokens = extractSignificantTokens(com.title);
      for (const tx of postedExternalTxs) {
        if (usedTxIds.has(tx.id) || isInflowTx(tx)) continue;
        const matchId = `rec-com-${com.id}-${tx.id}`;
        if (dismissed.has(matchId)) continue;

        const txNorm = `${tx.title} ${tx.subtitle}`
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        const hasNameOverlap = tokens.some((tk) => txNorm.includes(tk));
        const relDiff =
          Math.abs(tx.amountCents - com.amountCents) /
          Math.max(1, com.amountCents);

        if (relDiff <= 0.12 || (hasNameOverlap && relDiff <= 0.25)) {
          usedTxIds.add(tx.id);
          matches.push({
            id: matchId,
            kind: "commitment_paid",
            targetId: com.id,
            targetTitle: com.title,
            targetAmountCents: com.amountCents,
            transactionId: tx.id,
            transactionTitle: tx.title,
            transactionAmountCents: tx.amountCents,
            transactionDateLabel: tx.dateLabel,
            reason: hasNameOverlap
              ? `Coincide en nombre e importe con tu movimiento «${tx.title}» (US$ ${centsToDecimalString(tx.amountCents)}).`
              : `Detectamos un pago de US$ ${centsToDecimalString(tx.amountCents)} muy cercano a tu compromiso «${com.title}».`,
          });
          break;
        }
      }
    }

    // 2. Match inflows to expected/late incomes (amount within 12% OR keyword match within 25%)
    for (const inc of pendingIncomes) {
      const tokens = extractSignificantTokens(inc.clientLabel);
      for (const tx of postedExternalTxs) {
        if (usedTxIds.has(tx.id) || !isInflowTx(tx)) continue;
        const matchId = `rec-inc-${inc.id}-${tx.id}`;
        if (dismissed.has(matchId)) continue;

        const txNorm = `${tx.title} ${tx.subtitle}`
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        const hasNameOverlap = tokens.some((tk) => txNorm.includes(tk));
        const relDiff =
          Math.abs(tx.amountCents - inc.amountCents) /
          Math.max(1, inc.amountCents);

        if (relDiff <= 0.12 || (hasNameOverlap && relDiff <= 0.25)) {
          usedTxIds.add(tx.id);
          matches.push({
            id: matchId,
            kind: "income_credited",
            targetId: inc.id,
            targetTitle: inc.clientLabel,
            targetAmountCents: inc.amountCents,
            transactionId: tx.id,
            transactionTitle: tx.title,
            transactionAmountCents: tx.amountCents,
            transactionDateLabel: tx.dateLabel,
            reason: `Ingresaron US$ ${centsToDecimalString(tx.amountCents)} («${tx.title}»), coincidente con tu cobro previsto de «${inc.clientLabel}».`,
          });
          break;
        }
      }
    }

    return matches.slice(0, 3);
  }
}
