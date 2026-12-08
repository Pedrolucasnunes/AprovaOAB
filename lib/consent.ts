export type ConsentPreferences = {
  analytics: boolean
  marketing: boolean
}

export type StoredConsent = ConsentPreferences & {
  timestamp: string
}

/** Disparado na janela quando a pessoa salva uma escolha. */
export const CONSENT_CHANGED_EVENT = "consent-changed"

const STORAGE_KEY = "aprovaoab_consent_v1"

// Análise é ligada por padrão (legítimo interesse / opt-out — métricas anônimas).
// Marketing continua exigindo consentimento explícito (opt-in).
export const DEFAULT_PREFERENCES: ConsentPreferences = {
  analytics: true,
  marketing: false,
}

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

export function getStoredConsent(): StoredConsent | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredConsent
    if (
      typeof parsed?.analytics !== "boolean" ||
      typeof parsed?.marketing !== "boolean" ||
      typeof parsed?.timestamp !== "string"
    ) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function setStoredConsent(prefs: ConsentPreferences): StoredConsent {
  const record: StoredConsent = {
    ...prefs,
    timestamp: new Date().toISOString(),
  }
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record))
    window.dispatchEvent(new CustomEvent(CONSENT_CHANGED_EVENT, { detail: record }))
  }
  return record
}

/**
 * Qual categoria do banner decide cada sinal do Consent Mode. É a única
 * tradução entre as duas: o `pushConsentUpdate` e o script do layout leem daqui.
 */
const SINAL_POR_CATEGORIA = {
  analytics_storage: "analytics",
  ad_storage: "marketing",
  ad_user_data: "marketing",
  ad_personalization: "marketing",
} as const satisfies Record<string, keyof ConsentPreferences>

function sinaisDoConsentMode(prefs: ConsentPreferences): Record<string, "granted" | "denied"> {
  return Object.fromEntries(
    Object.entries(SINAL_POR_CATEGORIA).map(([sinal, categoria]) => [
      sinal,
      prefs[categoria] ? "granted" : "denied",
    ]),
  )
}

export function pushConsentUpdate(prefs: ConsentPreferences): void {
  if (typeof window === "undefined") return
  window.dataLayer = window.dataLayer || []
  const gtag = (...args: unknown[]) => {
    window.dataLayer?.push(args)
  }
  gtag("consent", "update", sinaisDoConsentMode(prefs))
}

/**
 * O `consent default` do Consent Mode, que o layout roda antes do GTM.
 *
 * Tem que partir da escolha SALVA, não do padrão: o banner só manda o
 * `update` no momento em que a pessoa salva, então um default fixo passaria
 * por cima da escolha dela em toda carga seguinte.
 *
 * Roda antes da hidratação, então não importa nada: a chave, o padrão e a
 * tabela de sinais entram no texto do script, e a validação é a mesma de
 * `getStoredConsent`.
 */
export function scriptConsentDefault(): string {
  return `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}(function(){var p=${JSON.stringify(DEFAULT_PREFERENCES)};try{var c=JSON.parse(localStorage.getItem(${JSON.stringify(STORAGE_KEY)})||"null");if(c&&typeof c.analytics==="boolean"&&typeof c.marketing==="boolean"&&typeof c.timestamp==="string"){p={analytics:c.analytics,marketing:c.marketing};}}catch(e){}var m=${JSON.stringify(SINAL_POR_CATEGORIA)},s={functionality_storage:"granted",security_storage:"granted"};for(var k in m){s[k]=p[m[k]]?"granted":"denied";}gtag("consent","default",s);})();`
}

export const OPEN_PREFS_EVENT = "open-cookie-prefs"
