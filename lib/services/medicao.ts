// Medição do funil de venda do Passe 48º pelo servidor. Server-only.
//
// Dois pontos, e os dois gravam em `user_events` para TODO aluno, com ou sem
// consentimento de cookies: o funil do produto (cadastro → checkout → compra)
// não pode depender de quem aceitou o banner. O GA4 recebe só o que o
// consentimento permite (ver `lib/services/ga4.ts`).
//
// Eventos de teste da Stripe (chave `sk_test_`) não gravam em `user_events`:
// o `npm run dev` usa o mesmo banco da produção, e uma compra de teste
// entraria no funil como venda.

import type Stripe from "stripe"
import { stripe, idDe } from "@/lib/stripe"
import { track, EVENTOS } from "@/lib/events"
import { logWarning } from "@/lib/logger"
import type { ConsentPreferences } from "@/lib/consent"
import type { SituacaoDoPasse } from "@/lib/planos"
import {
  META_CONSENTIMENTO_MARKETING,
  META_GA_CLIENT_ID,
  enviarCompraAoGa4,
  metadataDoGa4,
} from "@/lib/services/ga4"

/**
 * O que a compra grava na metadata da sessão de checkout para medir a compra
 * depois, no webhook. Só a sessão de checkout leva isto, não o pagamento.
 */
export function metadataDeMedicao(
  lerCookie: (nome: string) => string | undefined,
  consentimento: ConsentPreferences,
): Record<string, string> {
  return {
    [META_CONSENTIMENTO_MARKETING]: consentimento.marketing ? "sim" : "nao",
    ...metadataDoGa4(lerCookie, consentimento),
  }
}

/**
 * `checkout_iniciado`: a sessão de checkout do Passe foi aberta. Nunca lança.
 * `ga4_identificado` diz se o GA4 vai conseguir medir a compra desta sessão,
 * que é a cobertura dele no funil.
 */
export async function registrarCheckoutIniciado(
  userId: string,
  session: Stripe.Checkout.Session,
  situacao: SituacaoDoPasse,
): Promise<void> {
  if (!session.livemode) return
  await track(userId, EVENTOS.CHECKOUT_INICIADO, {
    produto: "passe",
    session_id: session.id,
    situacao,
    ga4_identificado: Boolean(session.metadata?.[META_GA_CLIENT_ID]),
  })
}

/**
 * Pix ou cartão: a forma usada no pagamento. A sessão só lista as formas
 * oferecidas, então a resposta está no pagamento. `null` se não der para saber.
 */
async function formaDePagamento(session: Stripe.Checkout.Session): Promise<string | null> {
  const paymentIntentId = idDe(session.payment_intent)
  if (!paymentIntentId) return null
  try {
    // Com limite próprio: o padrão do SDK (80 s) seguraria a função à toa.
    const pi = await stripe.paymentIntents.retrieve(
      paymentIntentId,
      { expand: ["payment_method"] },
      { timeout: 5000 },
    )
    const pm = pi.payment_method
    return pm && typeof pm === "object" ? pm.type : null
  } catch (err) {
    logWarning("Não deu para ler a forma de pagamento do Passe", {
      area: "medicao",
      session_id: session.id,
      erro: err instanceof Error ? err.message : String(err),
    })
    return null
  }
}

/**
 * A compra do Passe confirmada: `purchase` no GA4 e `compra_confirmada` em
 * `user_events`. Nunca lança.
 *
 * O webhook chama isto só depois de `liberarPasse` terminar sem erro, e por
 * `after()`, depois de responder à Stripe. Assim cada compra é medida uma vez:
 * um erro na liberação faz a Stripe reenviar o evento, e a medição só sai na
 * passada que deu certo; o controle de eventos já processados barra o
 * reenvio de um evento que deu certo; e a Stripe não manda o
 * `checkout.session.completed` pago E o `async_payment_succeeded` para a mesma
 * sessão.
 */
export async function medirCompraDoPasse(
  session: Stripe.Checkout.Session,
  { livemode }: { livemode: boolean },
): Promise<void> {
  try {
    const [ga4, forma] = await Promise.all([
      enviarCompraAoGa4(session, { validacao: !livemode }),
      formaDePagamento(session),
    ])

    const props = {
      produto: "passe",
      session_id: session.id,
      valor_centavos: session.amount_total,
      forma_de_pagamento: forma,
      ga4,
    }

    if (!livemode) {
      console.info("[medicao] compra de teste, compra_confirmada não gravado:", props)
      return
    }

    const userId = session.metadata?.supabase_user_id ?? session.client_reference_id ?? null
    await track(userId, EVENTOS.COMPRA_CONFIRMADA, props)
  } catch (err) {
    logWarning("Falha medindo a compra do Passe", {
      area: "medicao",
      session_id: session.id,
      erro: err instanceof Error ? err.message : String(err),
    })
  }
}
