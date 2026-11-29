import type { Goal, Offer } from "../../../src/demo/types";
import {
  centsToDecimalString,
  convertCurrencyDecimalToUsdCents,
  DEFAULT_REFERENCE_UNITS_PER_USD,
} from "../../../src/domain/decimalMoney";
import type { AccountRepository } from "../storage/repository";

export interface BrowserRunBindingLike {
  quickAction?: (
    endpoint: string,
    options: Record<string, unknown>
  ) => Promise<Response>;
}

interface SerperShoppingItem {
  title?: string;
  source?: string;
  link?: string;
  price?: string;
  delivery?: string;
  rating?: number;
  ratingCount?: number;
}

interface SerperOrganicItem {
  title?: string;
  link?: string;
  snippet?: string;
  date?: string;
  priceRange?: string;
}

interface SerperShoppingResponse {
  shopping?: SerperShoppingItem[];
}

interface SerperWebResponse {
  organic?: SerperOrganicItem[];
}

const OUT_OF_STOCK_PATTERNS =
  /\b(sin\s+stock|agotad[oa]|no\s+disponible|publicaci[oó]n\s+pausada|finalizad[oa]|out\s+of\s+stock|sold\s+out|expired|vencid[oa])\b/i;

const ACCESSORY_NOISE_PATTERNS =
  /\b(funda|cargador|teclado\s+repuesto|bater[ií]a\s+para|carcasa|protector|alquiler|soporte\s+para|cable|adaptador|cooler\s+pad)\b/i;

function sanitizeExternalText(raw: string | undefined, maxLen = 140): string {
  if (!raw) return "";
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function sanitizeHttpsUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:") return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function resolveSearchLocale(market?: string): {
  gl: string;
  hl: string;
  localCurrency: "ARGt" | "BRL" | "USD";
} {
  const m = (market ?? "Argentina").toLowerCase();
  if (m.includes("brasil") || m.includes("brazil")) {
    return { gl: "br", hl: "pt-br", localCurrency: "BRL" };
  }
  if (m.includes("usa") || m.includes("estados unidos") || m.includes("miami")) {
    return { gl: "us", hl: "es", localCurrency: "USD" };
  }
  if (m.includes("chile")) {
    return { gl: "cl", hl: "es", localCurrency: "USD" };
  }
  return { gl: "ar", hl: "es", localCurrency: "ARGt" };
}

/**
 * Builds targeted anti-garbage search queries inspired by r/Argaming,
 * r/DescuentosArgentina and r/LaptopDeals search operators.
 */
export function buildExpertOfferQueries(
  goal: Goal,
  customQuery?: string
): { shoppingQuery: string; webDealQuery: string } {
  const baseProduct = sanitizeExternalText(
    customQuery?.trim() || goal.title,
    80
  );
  const brandPart =
    goal.brand &&
    !baseProduct.toLowerCase().includes(goal.brand.toLowerCase())
      ? sanitizeExternalText(goal.brand, 30)
      : "";

  // Extract concise high-signal spec tokens (e.g., 16GB, 512GB, Ryzen, i5, i7, SSD, OLED)
  const specTokens =
    goal.specsSummary &&
    !goal.specsSummary.toLowerCase().includes("por definir") &&
    !goal.specsSummary.toLowerCase().includes("ahorro planificado")
      ? sanitizeExternalText(
          goal.specsSummary
            .replace(/\b(nueva|garant[ií]a\s+\w+|local|oficial|verificada)\b/gi, "")
            .replace(/[·,|/]/g, " "),
          55
        )
      : "";

  const coreTerms = [brandPart, baseProduct, specTokens]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  const conditionExclusions =
    goal.condition.toLowerCase().includes("reacondicionad") ||
    goal.condition.toLowerCase().includes("usad")
      ? "-repuesto -funda -cargador"
      : "-reacondicionado -refurbished -usado -repuesto -funda -cargador";

  const shoppingQuery = `${coreTerms} ${conditionExclusions}`.trim();
  const webDealQuery = `${coreTerms} precio stock -agotado -"sin stock" -"out of stock" -expired ${conditionExclusions}`.trim();

  return { shoppingQuery, webDealQuery };
}

/**
 * Parses localized price strings (USD, US$, ARS $, R$) into authoritative USD cents.
 */
export function parseOfferPriceToUsdCents(
  rawPrice: string | undefined,
  localeCurrency: "ARGt" | "BRL" | "USD"
): { usdCents: number | null; nativeLabel?: string } {
  if (!rawPrice) return { usdCents: null };
  const cleaned = rawPrice.replace(/\u00A0/g, " ").trim();
  if (!cleaned) return { usdCents: null };

  const explicitUsd = /\b(usd|u\$s|us\$|d[oó]lares?)\b/i.test(cleaned);
  const explicitArs = /\b(ars|pesos)\b/i.test(cleaned);
  const explicitBrl = /\b(brl|r\$)\b/i.test(cleaned);

  // Extract first number cluster like 1.249.999,00 or 799.99 or 1,299.00
  const numMatch = cleaned.match(/(\d[\d.,]*)/);
  if (!numMatch) return { usdCents: null };

  let rawNum = numMatch[1].replace(/[^\d.,]/g, "");
  const lastDot = rawNum.lastIndexOf(".");
  const lastComma = rawNum.lastIndexOf(",");

  if (lastComma > lastDot) {
    // Format: 1.250.000,50 or 799,99 -> '.' is thousands, ',' is decimal
    rawNum = rawNum.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma && lastComma !== -1) {
    // Format: 1,299.99 -> ',' is thousands, '.' is decimal
    rawNum = rawNum.replace(/,/g, "");
  } else if (lastDot !== -1) {
    // Only dots: check if thousands separator (e.g. 1.150.000 or 899.000 in AR/CL)
    const parts = rawNum.split(".");
    if (parts.length > 2) {
      rawNum = parts.join("");
    } else if (
      parts.length === 2 &&
      parts[1].length === 3 &&
      !explicitUsd &&
      localeCurrency === "ARGt" &&
      Number(parts[0]) >= 50
    ) {
      rawNum = parts.join("");
    }
  } else if (lastComma !== -1) {
    const parts = rawNum.split(",");
    if (parts.length > 2) {
      rawNum = parts.join("");
    } else {
      rawNum = rawNum.replace(",", ".");
    }
  }

  const parsedFloat = Number(rawNum);
  if (!Number.isFinite(parsedFloat) || parsedFloat <= 0) {
    return { usdCents: null };
  }

  // Decide currency
  if (explicitUsd || (localeCurrency === "USD" && !explicitArs && !explicitBrl)) {
    return {
      usdCents: Math.round(parsedFloat * 100),
      nativeLabel: `US$ ${parsedFloat.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`,
    };
  }

  if (explicitBrl || localeCurrency === "BRL") {
    const usdCents = convertCurrencyDecimalToUsdCents(
      parsedFloat.toFixed(2),
      "BRL",
      DEFAULT_REFERENCE_UNITS_PER_USD
    );
    return {
      usdCents: usdCents > 0 ? usdCents : null,
      nativeLabel: `R$ ${parsedFloat.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}`,
    };
  }

  // In Argentina Google Shopping, '$' without 'US$' for values >= 20,000 is ARS pesos;
  // values < 15,000 for tech are typically USD when scraped from USD-priced listings.
  if (explicitArs || parsedFloat >= 20000) {
    const usdCents = convertCurrencyDecimalToUsdCents(
      parsedFloat.toFixed(2),
      "ARGt",
      DEFAULT_REFERENCE_UNITS_PER_USD
    );
    return {
      usdCents: usdCents > 0 ? usdCents : null,
      nativeLabel: `ARS ${Math.round(parsedFloat).toLocaleString("es-AR")}`,
    };
  }

  return {
    usdCents: Math.round(parsedFloat * 100),
    nativeLabel: `US$ ${parsedFloat.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`,
  };
}

function extractDomainLabel(urlStr?: string): string {
  if (!urlStr) return "Tienda online";
  try {
    const host = new URL(urlStr).hostname.replace(/^www\./i, "");
    return host;
  } catch {
    return "Tienda online";
  }
}

export class HybridOfferSearchProvider {
  private readonly serperApiKey?: string;
  private readonly browserBinding?: BrowserRunBindingLike;
  private readonly repo: AccountRepository;
  private readonly fetchImpl: typeof fetch;

  constructor(params: {
    repo: AccountRepository;
    serperApiKey?: string;
    browserBinding?: BrowserRunBindingLike;
    fetchImpl?: typeof fetch;
  }) {
    this.repo = params.repo;
    this.serperApiKey = params.serperApiKey?.trim() || undefined;
    this.browserBinding = params.browserBinding;
    this.fetchImpl =
      params.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  }

  isLiveSearchConfigured(): boolean {
    return Boolean(this.serperApiKey);
  }

  private async verifyTopCandidateWithBrowserRun(
    candidateUrl: string
  ): Promise<{ inStock?: boolean; verifiedPriceText?: string } | null> {
    if (!this.browserBinding?.quickAction) return null;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2400);
      try {
        const res = await this.browserBinding.quickAction("/json", {
          method: "POST",
          body: JSON.stringify({
            url: candidateUrl,
            prompt:
              "Extract whether this product is currently in stock for purchase and its current displayed price.",
            response_format: {
              type: "object",
              properties: {
                in_stock: { type: "boolean" },
                price_text: { type: "string" },
              },
            },
          }),
          signal: controller.signal,
        });
        if (!res.ok) return null;
        const parsed = (await res.json()) as {
          result?: { in_stock?: boolean; price_text?: string };
          in_stock?: boolean;
          price_text?: string;
        };
        const data = parsed.result ?? parsed;
        return {
          inStock:
            typeof data.in_stock === "boolean" ? data.in_stock : undefined,
          verifiedPriceText:
            typeof data.price_text === "string" ? data.price_text : undefined,
        };
      } finally {
        clearTimeout(timeoutId);
      }
    } catch {
      return null;
    }
  }

  async searchGoalOffers(params: {
    goal: Goal;
    customQuery?: string;
    bypassCache?: boolean;
  }): Promise<{
    offers: Offer[];
    queryUsed: string;
    source: "serper_live" | "browser_verified";
  } | null> {
    if (!this.serperApiKey) return null;
    if ((params.goal.category ?? "purchase") === "emergency") {
      return {
        offers: [],
        queryUsed: "",
        source: "serper_live",
      };
    }

    const { shoppingQuery, webDealQuery } = buildExpertOfferQueries(
      params.goal,
      params.customQuery
    );
    const locale = resolveSearchLocale(params.goal.market);
    const cacheKey = `serper_v1:${params.goal.id}:${shoppingQuery.toLowerCase()}:${params.goal.ceilingCents}:${params.goal.brandStrict ? params.goal.brand.toLowerCase() : "any"}:${locale.gl}`;

    if (!params.bypassCache) {
      const cached = this.repo.getCachedOfferSearch<{
        offers: Offer[];
        queryUsed: string;
        source: "serper_live" | "browser_verified";
      }>(cacheKey, 15 * 60 * 1000);
      if (cached && cached.offers.length > 0) {
        return cached;
      }
    }

    const headers = {
      "X-API-KEY": this.serperApiKey,
      "Content-Type": "application/json",
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);

    let shoppingItems: SerperShoppingItem[] = [];
    let organicItems: SerperOrganicItem[] = [];

    try {
      const [shopRes, webRes] = await Promise.all([
        this.fetchImpl("https://google.serper.dev/shopping", {
          method: "POST",
          headers,
          body: JSON.stringify({
            q: shoppingQuery,
            gl: locale.gl,
            hl: locale.hl,
            num: 8,
          }),
          signal: controller.signal,
        }).catch(() => null),
        this.fetchImpl("https://google.serper.dev/search", {
          method: "POST",
          headers,
          body: JSON.stringify({
            q: webDealQuery,
            gl: locale.gl,
            hl: locale.hl,
            tbs: "qdr:m", // Strictly fresh results from the last 30 days
            num: 6,
          }),
          signal: controller.signal,
        }).catch(() => null),
      ]);

      if (shopRes && shopRes.ok) {
        const data = (await shopRes.json().catch(() => ({}))) as SerperShoppingResponse;
        shoppingItems = Array.isArray(data.shopping) ? data.shopping : [];
      }
      if (webRes && webRes.ok) {
        const data = (await webRes.json().catch(() => ({}))) as SerperWebResponse;
        organicItems = Array.isArray(data.organic) ? data.organic : [];
      }
    } finally {
      clearTimeout(timer);
    }

    const rawCandidates: Array<{
      id: string;
      title: string;
      merchantLabel: string;
      specsLabel: string;
      rawPrice?: string;
      deliveryNote?: string;
      sourceUrl?: string;
    }> = [];

    for (let i = 0; i < shoppingItems.length && rawCandidates.length < 7; i++) {
      const item = shoppingItems[i];
      const title = sanitizeExternalText(item.title, 110);
      if (!title) continue;
      const sourceUrl = sanitizeHttpsUrl(item.link);
      const merchantLabel = sanitizeExternalText(
        item.source || extractDomainLabel(sourceUrl),
        55
      );
      rawCandidates.push({
        id: `live-shop-${i + 1}`,
        title,
        merchantLabel,
        specsLabel: sanitizeExternalText(
          item.delivery || "Listado verificado en Google Shopping",
          70
        ),
        rawPrice: item.price,
        deliveryNote: item.delivery,
        sourceUrl,
      });
    }

    // Supplement from fresh web results if Shopping returned fewer than 3 items
    for (let i = 0; i < organicItems.length && rawCandidates.length < 6; i++) {
      const org = organicItems[i];
      const title = sanitizeExternalText(org.title, 110);
      const snippet = sanitizeExternalText(org.snippet, 120);
      if (!title) continue;
      const sourceUrl = sanitizeHttpsUrl(org.link);
      if (
        sourceUrl &&
        rawCandidates.some((c) => c.sourceUrl === sourceUrl)
      ) {
        continue;
      }
      const priceFromSnippet =
        org.priceRange ||
        snippet.match(/(?:US\$|U\$S|ARS|R\$|\$)\s?\d[\d.,]*/i)?.[0];
      rawCandidates.push({
        id: `live-web-${i + 1}`,
        title,
        merchantLabel: extractDomainLabel(sourceUrl),
        specsLabel: org.date
          ? `Publicado ${sanitizeExternalText(org.date, 25)}`
          : "Resultado reciente (< 30 días)",
        rawPrice: priceFromSnippet,
        deliveryNote: snippet,
        sourceUrl,
      });
    }

    if (rawCandidates.length === 0) {
      return {
        offers: [],
        queryUsed: shoppingQuery,
        source: "serper_live",
      };
    }

    const minRealisticProductCents =
      params.goal.targetCents >= 15000
        ? Math.round(params.goal.targetCents * 0.22)
        : 50;

    const evaluated: Offer[] = rawCandidates.map((cand) => {
      const combinedText = `${cand.title} ${cand.deliveryNote ?? ""} ${cand.specsLabel}`;

      if (ACCESSORY_NOISE_PATTERNS.test(cand.title)) {
        return {
          id: cand.id,
          title: cand.title,
          specsLabel: cand.specsLabel,
          merchantLabel: cand.merchantLabel,
          totalCents: null,
          validity: "incompatible",
          discardReason: "Descartado: parece un accesorio o repuesto, no el objetivo principal.",
          conditionNote: "Filtrado automático anti-ruido.",
          inStock: false,
          foundAtLabel: "Consultado ahora · Web Live",
          sourceUrl: cand.sourceUrl,
          searchSource: "serper_live",
        };
      }

      if (OUT_OF_STOCK_PATTERNS.test(combinedText)) {
        return {
          id: cand.id,
          title: cand.title,
          specsLabel: cand.specsLabel,
          merchantLabel: cand.merchantLabel,
          totalCents: null,
          validity: "expired",
          discardReason: "Publicación marcada sin stock, pausada o vencida.",
          conditionNote: "Descartada por disponibilidad.",
          inStock: false,
          foundAtLabel: "Consultado ahora · Web Live",
          sourceUrl: cand.sourceUrl,
          searchSource: "serper_live",
        };
      }

      const { usdCents, nativeLabel } = parseOfferPriceToUsdCents(
        cand.rawPrice,
        locale.localCurrency
      );

      if (usdCents === null) {
        return {
          id: cand.id,
          title: cand.title,
          specsLabel: cand.specsLabel,
          merchantLabel: cand.merchantLabel,
          totalCents: null,
          validity: "incomplete_cost",
          discardReason: "Sin precio final cerrado visible en el listado.",
          conditionNote: "Requiere verificar precio final en tienda.",
          inStock: true,
          foundAtLabel: "Consultado ahora · Web Live",
          sourceUrl: cand.sourceUrl,
          searchSource: "serper_live",
        };
      }

      if (usdCents < minRealisticProductCents) {
        return {
          id: cand.id,
          title: cand.title,
          specsLabel: cand.specsLabel,
          merchantLabel: cand.merchantLabel,
          totalCents: usdCents,
          validity: "incomplete_cost",
          discardReason: `Importe inusualmente bajo (US$ ${centsToDecimalString(usdCents)}): probable valor de cuota o accesorio.`,
          conditionNote: nativeLabel
            ? `Precio listado: ${nativeLabel}`
            : "Valor parcial detectado",
          inStock: true,
          foundAtLabel: "Consultado ahora · Web Live",
          sourceUrl: cand.sourceUrl,
          priceNativeLabel: nativeLabel,
          searchSource: "serper_live",
        };
      }

      if (
        params.goal.brandStrict &&
        params.goal.brand.trim() &&
        !cand.title.toLowerCase().includes(params.goal.brand.trim().toLowerCase())
      ) {
        return {
          id: cand.id,
          title: cand.title,
          specsLabel: cand.specsLabel,
          merchantLabel: cand.merchantLabel,
          totalCents: usdCents,
          validity: "incompatible",
          discardReason: `No coincide con tu marca estricta (${params.goal.brand}).`,
          conditionNote: nativeLabel ? `Precio en tienda: ${nativeLabel}` : "Otra marca",
          inStock: true,
          foundAtLabel: "Consultado ahora · Web Live",
          sourceUrl: cand.sourceUrl,
          priceNativeLabel: nativeLabel,
          searchSource: "serper_live",
        };
      }

      if (usdCents > params.goal.ceilingCents) {
        return {
          id: cand.id,
          title: cand.title,
          specsLabel: cand.specsLabel,
          merchantLabel: cand.merchantLabel,
          totalCents: usdCents,
          validity: "over_ceiling",
          discardReason: `Supera tu tope máximo de US$ ${centsToDecimalString(params.goal.ceilingCents)}.`,
          conditionNote: nativeLabel
            ? `Precio en tienda: ${nativeLabel}`
            : "Fuera de tope",
          inStock: true,
          foundAtLabel: "Consultado ahora · Web Live",
          sourceUrl: cand.sourceUrl,
          priceNativeLabel: nativeLabel,
          searchSource: "serper_live",
        };
      }

      return {
        id: cand.id,
        title: cand.title,
        specsLabel: nativeLabel
          ? `${nativeLabel} · ${cand.specsLabel}`
          : cand.specsLabel,
        merchantLabel: cand.merchantLabel,
        totalCents: usdCents,
        validity: "compatible",
        conditionNote: nativeLabel
          ? `Precio listado: ${nativeLabel} en ${cand.merchantLabel}. Verifica envío y garantía antes de comprar.`
          : `Disponible en ${cand.merchantLabel}.`,
        inStock: true,
        foundAtLabel: "Consultado ahora · Web Live",
        sourceUrl: cand.sourceUrl,
        priceNativeLabel: nativeLabel,
        searchSource: "serper_live",
      };
    });

    // Sort compatible offers by lowest verified price first
    evaluated.sort((a, b) => {
      const aComp = a.validity === "compatible" ? 0 : 1;
      const bComp = b.validity === "compatible" ? 0 : 1;
      if (aComp !== bComp) return aComp - bComp;
      return (a.totalCents ?? 999_999_999) - (b.totalCents ?? 999_999_999);
    });

    let finalSource: "serper_live" | "browser_verified" = "serper_live";
    const bestCompatible = evaluated.find(
      (o) => o.validity === "compatible" && Boolean(o.sourceUrl)
    );

    if (bestCompatible?.sourceUrl && this.browserBinding?.quickAction) {
      const browserCheck = await this.verifyTopCandidateWithBrowserRun(
        bestCompatible.sourceUrl
      );
      if (browserCheck) {
        finalSource = "browser_verified";
        if (browserCheck.inStock === false) {
          bestCompatible.validity = "expired";
          bestCompatible.inStock = false;
          bestCompatible.discardReason =
            "Cloudflare Browser Run detectó que la página ya no tiene stock disponible.";
        } else {
          bestCompatible.searchSource = "browser_verified";
          bestCompatible.foundAtLabel = "Stock verificado · Cloudflare Browser Run";
        }
      }
    }

    const result = {
      offers: evaluated,
      queryUsed: shoppingQuery,
      source: finalSource,
    };
    this.repo.setCachedOfferSearch(cacheKey, result);
    return result;
  }
}
