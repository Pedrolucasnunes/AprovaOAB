// Medição do funil de venda do Passe 48º: o que o navegador e o servidor
// precisam dizer do mesmo jeito. Client-safe (sem env de servidor, sem I/O).
//
// O navegador mede o início do checkout (`begin_checkout`, pelo GTM). A compra
// é medida pelo servidor, a partir do webhook da Stripe
// (`lib/services/medicao.ts`), porque só ele sabe que o pagamento confirmou,
// e o Pix confirma depois de a pessoa já ter saído da página.

import { DEFAULT_PREFERENCES, getStoredConsent, type ConsentPreferences } from "@/lib/consent"
import { trackEcommerce, type ItemEcommerce } from "@/lib/analytics"
import { PASSE_NOME, PRECO_PASSE_CENTAVOS } from "@/lib/planos"

/** O mesmo `item_id` no `begin_checkout` do navegador e no `purchase` do servidor. */
export const ITEM_ID_PASSE = "passe_48"

export const MOEDA = "BRL"

/** O Passe como item do GA4, pelo valor cobrado em centavos. */
export function itemDoPasse(valorCentavos: number = PRECO_PASSE_CENTAVOS): ItemEcommerce {
  return { item_id: ITEM_ID_PASSE, item_name: PASSE_NOME, price: valorCentavos / 100, quantity: 1 }
}

/**
 * A escolha do banner que vai junto ao pedido de compra. O servidor não lê o
 * `localStorage`, e ter o cookie do GA não prova consentimento (o cookie fica
 * depois de a pessoa recusar). Quem ainda não escolheu vai com o padrão.
 */
export function consentimentoAtual(): ConsentPreferences {
  const salvo = getStoredConsent()
  return salvo ? { analytics: salvo.analytics, marketing: salvo.marketing } : DEFAULT_PREFERENCES
}

/**
 * Lê o consentimento do corpo do pedido de compra. O que faltar, ou vier em
 * outro formato (uma aba aberta antes deste código, por exemplo), conta como
 * recusa: na dúvida, não mede.
 */
export function consentimentoDoCorpo(corpo: unknown): ConsentPreferences {
  const c = (corpo as { consentimento?: Partial<ConsentPreferences> } | null)?.consentimento
  return { analytics: c?.analytics === true, marketing: c?.marketing === true }
}

/**
 * `begin_checkout` do Passe, antes de ir para a Stripe. Espera o GTM (até 1 s).
 *
 * Quem recusou a análise não gera evento nenhum. Não basta o Consent Mode: com
 * o sinal negado, as tags do Google ainda mandam um ping sem cookie.
 */
export function medirInicioDoCheckoutDoPasse(): Promise<void> {
  if (!consentimentoAtual().analytics) return Promise.resolve()
  return trackEcommerce("begin_checkout", {
    currency: MOEDA,
    value: PRECO_PASSE_CENTAVOS / 100,
    items: [itemDoPasse()],
  })
}
