// A forma de pagamento da assinatura: ler a que vale e salvar a que o aluno
// escolheu pelo Checkout em modo setup (rota /api/stripe/forma-de-pagamento).
//
// Por que existe: o Pix fora do Checkout de assinatura (no trial, ou na troca de
// forma de pagamento) não pode passar pelo portal da Stripe, que cria o mandato
// com o teto padrão de R$ 400. O portal fica só com cartão; o Pix entra sempre
// por aqui, com o teto de `PIX_MANDATO_SETUP`.

import type Stripe from "stripe"
import { stripe, idDe } from "@/lib/stripe"
import { logWarning } from "@/lib/logger"

export type FormaDePagamento =
  | { tipo: "pix" }
  | { tipo: "cartao"; marca: string | null; final: string | null }
  | { tipo: "outra" }

// Status em que ainda vai haver cobrança. Fora deles, salvar forma não muda nada.
const COM_COBRANCA_FUTURA = new Set(["trialing", "active", "past_due"])

function descrever(pm: Stripe.PaymentMethod | null): FormaDePagamento | null {
  if (!pm) return null
  if (pm.type === "pix") return { tipo: "pix" }
  if (pm.type === "card") return { tipo: "cartao", marca: pm.card?.brand ?? null, final: pm.card?.last4 ?? null }
  return { tipo: "outra" }
}

/**
 * A forma que a Stripe vai usar na próxima cobrança: a da própria assinatura
 * ou, sem ela, a padrão do cliente. É a mesma ordem que a Stripe segue.
 */
export async function formaDePagamentoDaAssinatura(subscriptionId: string): Promise<FormaDePagamento | null> {
  const sub = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ["default_payment_method", "customer.invoice_settings.default_payment_method"],
  })
  const daAssinatura = typeof sub.default_payment_method === "object" ? sub.default_payment_method : null
  const cliente = sub.customer as Stripe.Customer | Stripe.DeletedCustomer
  const padrao = cliente.deleted ? null : cliente.invoice_settings?.default_payment_method
  const doCliente = padrao && typeof padrao === "object" ? padrao : null
  return descrever(daAssinatura ?? doCliente)
}

/**
 * `checkout.session.completed` em modo setup: o aluno escolheu Pix ou cartão
 * no perfil. A forma nova vira a padrão do CLIENTE, e a assinatura perde a
 * forma própria para seguir a do cliente.
 *
 * É o que o portal faz quando o aluno troca o cartão (medido em dez/2026): ele
 * grava no cliente e limpa a da assinatura. Fazendo igual, as duas portas de
 * entrada mexem no mesmo lugar, e nenhuma troca fica presa a uma forma antiga
 * gravada na assinatura pelo Checkout.
 *
 * A forma antiga continua ligada ao cliente: desligar um Pix revoga o mandato,
 * e isso no meio de uma cobrança em processamento poderia derrubá-la.
 */
export async function salvarFormaDePagamento(session: Stripe.Checkout.Session, eventId: string): Promise<void> {
  const customerId = idDe(session.customer)
  const setupIntentId = idDe(session.setup_intent)
  const subscriptionId = session.metadata?.assinatura
  if (!customerId || !setupIntentId || !subscriptionId) {
    logWarning("checkout em modo setup sem cliente, setup intent ou assinatura", {
      area: "stripe-webhook",
      event_id: eventId,
      sessionId: session.id,
    })
    return
  }

  const setupIntent = await stripe.setupIntents.retrieve(setupIntentId)
  const pmId = idDe(setupIntent.payment_method)
  if (setupIntent.status !== "succeeded" || !pmId) {
    logWarning("forma de pagamento do setup ainda não confirmada", {
      area: "stripe-webhook",
      event_id: eventId,
      sessionId: session.id,
      status: setupIntent.status,
    })
    return
  }

  const sub = await stripe.subscriptions.retrieve(subscriptionId)
  if (idDe(sub.customer) !== customerId) {
    logWarning("assinatura do setup é de outro cliente", {
      area: "stripe-webhook",
      event_id: eventId,
      customerId,
      subscriptionId,
    })
    return
  }
  if (!COM_COBRANCA_FUTURA.has(sub.status)) {
    logWarning("forma de pagamento salva para assinatura sem cobrança futura", {
      area: "stripe-webhook",
      event_id: eventId,
      subscriptionId,
      status: sub.status,
    })
    return
  }

  await stripe.customers.update(customerId, { invoice_settings: { default_payment_method: pmId } })
  if (sub.default_payment_method) {
    await stripe.subscriptions.update(sub.id, { default_payment_method: "" })
  }
}
