// GA4 pelo servidor (Measurement Protocol). Server-only: usa `GA4_API_SECRET`.
//
// O GA4 do navegador vive dentro do GTM, e a compra não passa por ele: quem
// sabe que o pagamento confirmou é o webhook da Stripe. Para o GA4 ligar a
// compra à pessoa e à visita (e, por ela, ao anúncio), o pedido de compra
// guarda o `client_id` e o `session_id` dos cookies do GA na metadata da
// sessão de checkout, e o webhook os devolve aqui.
//
// Sem esses identificadores não sai nada: o GA4 criaria um usuário novo, sem
// origem, e a compra apareceria como tráfego direto.

import type Stripe from "stripe"
import { logWarning } from "@/lib/logger"
import { MOEDA, itemDoPasse } from "@/lib/medicao"
import type { ConsentPreferences } from "@/lib/consent"

const ENDPOINT = "https://www.google-analytics.com/mp/collect"
/**
 * O servidor de validação: responde o que está no corpo e não aparece em
 * relatório nenhum. Ele NÃO confere o `api_secret`.
 */
const ENDPOINT_VALIDACAO = "https://www.google-analytics.com/debug/mp/collect"

/** Chaves da metadata da sessão de checkout. Escritas na compra, lidas no webhook. */
export const META_GA_CLIENT_ID = "ga_client_id"
export const META_GA_SESSION_ID = "ga_session_id"
export const META_CONSENTIMENTO_MARKETING = "consentimento_marketing"

function configuracao(): { measurementId: string; apiSecret: string } | null {
  const measurementId = process.env.GA4_MEASUREMENT_ID?.trim()
  const apiSecret = process.env.GA4_API_SECRET?.trim()
  if (!measurementId || !apiSecret || !/^G-[A-Z0-9]+$/.test(measurementId)) return null
  return { measurementId, apiSecret }
}

/**
 * O `client_id` dentro do cookie `_ga`: `GA1.1.1234567890.1700000000` vira
 * `1234567890.1700000000` (as duas últimas partes; o número do meio é a
 * profundidade do domínio e muda de site para site).
 */
export function clientIdDoCookieGa(valor: string | undefined): string | null {
  const m = valor ? /^GA\d+\.\d+\.(\d+\.\d+)$/.exec(valor) : null
  return m ? m[1] : null
}

/**
 * O `session_id` dentro do cookie de sessão `_ga_<ID>`, que existe em dois
 * formatos: o antigo, `GS1.1.1700000000.3.1...`, em que ele é a 3ª parte, e o
 * novo, `GS2.1.s1700000000$o3$g1...`, em que ele vem depois do `s`. Um cookie
 * antigo continua no navegador até a sessão seguinte, então os dois aparecem.
 */
export function sessionIdDoCookieSessao(valor: string | undefined): string | null {
  if (!valor) return null
  const m = /^GS1\.\d+\.(\d+)\./.exec(valor) ?? /^GS2\.\d+\.s(\d+)(?:\$|$)/.exec(valor)
  return m ? m[1] : null
}

/** `_ga_<ID sem o G->`, o cookie de sessão que a tag do GA4 grava. */
export function nomeDoCookieDeSessao(measurementId: string): string {
  return `_ga_${measurementId.replace(/^G-/, "")}`
}

/**
 * O que a compra grava na metadata da sessão de checkout para o webhook mandar
 * o `purchase`. Vazio sem consentimento de análise, sem o GA4 configurado ou
 * sem o cookie `_ga`: aí o webhook não manda nada.
 */
export function metadataDoGa4(
  lerCookie: (nome: string) => string | undefined,
  consentimento: ConsentPreferences,
): Record<string, string> {
  const config = configuracao()
  if (!config || !consentimento.analytics) return {}
  const clientId = clientIdDoCookieGa(lerCookie("_ga"))
  if (!clientId) return {}
  const sessionId = sessionIdDoCookieSessao(lerCookie(nomeDoCookieDeSessao(config.measurementId)))
  return {
    [META_GA_CLIENT_ID]: clientId,
    ...(sessionId ? { [META_GA_SESSION_ID]: sessionId } : {}),
  }
}

/** O que aconteceu com o `purchase`. Vai para o `compra_confirmada`, para medir a cobertura. */
export type ResultadoGa4 = "enviado" | "validado" | "sem_identificador" | "sem_configuracao" | "falhou"

/** O corpo do `purchase`, separado do envio para dar para conferir sem rede. */
export function corpoDaCompra(session: Stripe.Checkout.Session): Record<string, unknown> | null {
  const meta = session.metadata ?? {}
  const clientId = meta[META_GA_CLIENT_ID]
  if (!clientId || session.amount_total == null) return null
  const sessionId = meta[META_GA_SESSION_ID]
  const anuncios = meta[META_CONSENTIMENTO_MARKETING] === "sim" ? "GRANTED" : "DENIED"

  return {
    client_id: clientId,
    // Os dois sinais de anúncio do Consent Mode, iguais aos do navegador.
    consent: { ad_user_data: anuncios, ad_personalization: anuncios },
    events: [
      {
        name: "purchase",
        params: {
          // O id da sessão de checkout, que permite achar a compra no GA4 a
          // partir da Stripe. Quem garante um envio por compra é o webhook
          // (ver `medirCompraDoPasse`): não conte com o GA4 para deduplicar.
          transaction_id: session.id,
          value: session.amount_total / 100,
          currency: session.currency?.toUpperCase() ?? MOEDA,
          items: [itemDoPasse(session.amount_total)],
          // Sem o `session_id` a compra não se liga à visita, nem à origem dela.
          ...(sessionId ? { session_id: sessionId } : {}),
          engagement_time_msec: 100,
        },
      },
    ],
  }
}

/**
 * Manda o `purchase` do Passe. Nunca lança: medição não derruba o webhook.
 *
 * `validacao` manda para o servidor de validação do GA4, que não grava nada.
 * É o que o webhook usa com eventos de teste da Stripe (`livemode: false`):
 * compra de teste nunca chega ao relatório.
 */
export async function enviarCompraAoGa4(
  session: Stripe.Checkout.Session,
  { validacao }: { validacao: boolean },
): Promise<ResultadoGa4> {
  const config = configuracao()
  if (!config) return "sem_configuracao"
  const corpo = corpoDaCompra(session)
  if (!corpo) return "sem_identificador"

  const url = new URL(validacao ? ENDPOINT_VALIDACAO : ENDPOINT)
  url.searchParams.set("measurement_id", config.measurementId)
  url.searchParams.set("api_secret", config.apiSecret)

  try {
    const res = await fetch(url, {
      method: "POST",
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) {
      logWarning("GA4 recusou o purchase", { area: "medicao", status: res.status, session_id: session.id })
      return "falhou"
    }
    if (!validacao) return "enviado"

    // O de produção responde 2xx para qualquer corpo; só o de validação diz
    // o que está errado.
    const { validationMessages = [] } = (await res.json().catch(() => ({}))) as {
      validationMessages?: unknown[]
    }
    if (validationMessages.length > 0) {
      logWarning("GA4 (validação) apontou problemas no purchase", {
        area: "medicao",
        session_id: session.id,
        validationMessages,
      })
      return "falhou"
    }
    return "validado"
  } catch (err) {
    logWarning("Falha mandando o purchase ao GA4", {
      area: "medicao",
      session_id: session.id,
      erro: err instanceof Error ? err.message : String(err),
    })
    return "falhou"
  }
}
