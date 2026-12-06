// Eventos custom para o GTM/GA4. Empurra para o dataLayer com a chave `event`,
// que é o que os gatilhos de "Evento personalizado" do GTM escutam. No GTM,
// cada evento precisa de um gatilho + tag de evento do GA4 (ver guia no PR).
type EventParams = Record<string, string | number | boolean | null | undefined>

export function trackEvent(event: string, params: EventParams = {}): void {
  if (typeof window === "undefined") return
  window.dataLayer = window.dataLayer || []
  window.dataLayer.push({ event, ...params })
}

/** Um item de e-commerce do GA4, nos nomes que o GA4 espera. */
export type ItemEcommerce = {
  item_id: string
  item_name: string
  price: number
  quantity: number
}

export type DadosEcommerce = {
  currency: string
  value: number
  items: ItemEcommerce[]
}

/**
 * Evento de e-commerce do GA4 (`begin_checkout`, por exemplo), no formato que
 * a tag do GTM lê com "Enviar dados de e-commerce: camada de dados".
 *
 * O `{ ecommerce: null }` antes é o que o Google pede: sem ele, o objeto de um
 * evento anterior se mistura ao deste no modelo de dados do GTM.
 *
 * Devolve uma promessa para quem vai sair da página logo depois (o checkout
 * da Stripe): ela resolve quando o GTM termina as tags do evento
 * (`eventCallback`) ou no limite de tempo, o que vier antes. Sem o GTM na
 * página (bloqueador, ou o dev sem `NEXT_PUBLIC_GTM_ID`), resolve na hora,
 * porque o `eventCallback` nunca seria chamado.
 */
export function trackEcommerce(
  event: string,
  ecommerce: DadosEcommerce,
  limiteMs = 1000,
): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve()
  window.dataLayer = window.dataLayer || []
  const gtmCarregado = "google_tag_manager" in window

  return new Promise((resolve) => {
    let resolvida = false
    const pronto = () => {
      if (resolvida) return
      resolvida = true
      resolve()
    }
    window.dataLayer!.push({ ecommerce: null })
    window.dataLayer!.push({ event, ecommerce, eventCallback: pronto, eventTimeout: limiteMs })
    if (!gtmCarregado) pronto()
    else setTimeout(pronto, limiteMs)
  })
}
