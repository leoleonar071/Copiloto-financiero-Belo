import type { AppIconName } from "@/src/components/ui/AppIcon";

export type MerchantBrand =
  | "netflix"
  | "figma"
  | "lenovo"
  | "spotify"
  | "apple"
  | "uber"
  | "amazon"
  | "airbnb"
  | "google"
  | "openai"
  | "notion";

const MERCHANT_RULES: { brand: MerchantBrand; keywords: string[] }[] = [
  { brand: "netflix", keywords: ["netflix"] },
  { brand: "figma", keywords: ["figma"] },
  { brand: "lenovo", keywords: ["lenovo"] },
  { brand: "spotify", keywords: ["spotify"] },
  {
    brand: "apple",
    keywords: ["apple", "icloud", "app store", "itunes", "apple.com"],
  },
  { brand: "uber", keywords: ["uber"] },
  { brand: "amazon", keywords: ["amazon", "amzn", "aws", "prime video"] },
  { brand: "airbnb", keywords: ["airbnb"] },
  {
    brand: "google",
    keywords: ["google", "youtube", "play store", "workspace"],
  },
  { brand: "openai", keywords: ["openai", "chatgpt"] },
  { brand: "notion", keywords: ["notion"] },
];

const CATEGORY_RULES: { icon: AppIconName; keywords: string[] }[] = [
  {
    icon: "zap",
    keywords: ["luz", "electricidad", "edenor", "edesur", "edelap", "energia"],
  },
  { icon: "droplet", keywords: ["agua", "aysa", "sedapal", "saneamiento"] },
  { icon: "flame", keywords: ["gas", "metrogas", "calefaccion"] },
  {
    icon: "wifi",
    keywords: ["internet", "fibra", "wifi", "telefonia", "movistar", "claro"],
  },
  {
    icon: "home",
    keywords: ["alquiler", "renta", "hipoteca", "vivienda", "departamento"],
  },
  {
    icon: "heartPulse",
    keywords: [
      "salud",
      "farmacia",
      "medico",
      "clinica",
      "obra social",
      "prepaga",
    ],
  },
  {
    icon: "shieldCheck",
    keywords: ["seguro", "poliza", "proteccion"],
  },
  {
    icon: "lock",
    keywords: ["emergencia", "reserva"],
  },
  {
    icon: "shoppingBag",
    keywords: ["supermercado", "mercado", "compras", "tienda"],
  },
  {
    icon: "utensils",
    keywords: ["comida", "restaurante", "cafe", "almuerzo", "cena", "delivery"],
  },
  {
    icon: "car",
    keywords: ["transporte", "nafta", "combustible", "peaje", "auto", "subte"],
  },
  {
    icon: "bookOpen",
    keywords: ["educacion", "curso", "libro", "universidad", "capacitacion"],
  },
  {
    icon: "trendingUp",
    keywords: ["inversion", "rendimiento", "bolsa", "etf", "accion"],
  },
  {
    icon: "movements",
    keywords: ["cambio", "divisa", "fx", "conversion", "transferencia"],
  },
  {
    icon: "dollarSign",
    keywords: ["dolar", "usd", "usdc", "cobro", "ingreso", "sueldo"],
  },
  {
    icon: "receipt",
    keywords: ["impuesto", "afip", "monotributo", "factura", "recibo"],
  },
];

function normalizeDescriptor(descriptor: string): string {
  return descriptor
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Resolves a raw bank/card merchant descriptor (e.g. "APPLE.COM/BILL", "UBER *TRIP")
 * to a curated local brand badge.
 */
export function resolveMerchantBrand(
  descriptor?: string
): MerchantBrand | undefined {
  if (!descriptor) return undefined;
  const normalized = normalizeDescriptor(descriptor);

  for (const rule of MERCHANT_RULES) {
    if (rule.keywords.some((kw) => normalized.includes(kw))) {
      return rule.brand;
    }
  }
  return undefined;
}

/**
 * Resolves common household, health, lifestyle, and financial descriptors
 * to a monochrome 36x36 category icon.
 */
export function resolveCategoryIcon(
  descriptor?: string
): AppIconName | undefined {
  if (!descriptor) return undefined;
  const normalized = normalizeDescriptor(descriptor);

  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.some((kw) => normalized.includes(kw))) {
      return rule.icon;
    }
  }
  return undefined;
}
