// Passe 48º: pagamento confirmado → acesso até `PASSE_ACESSO_ATE`. Server-only.
//
// O Passe não é assinatura: nada aqui cria, renova ou cobra. O acesso é só a
// data em `users.acesso_ate`; o `plano` do aluno continua o que era.

import * as Sentry from "@sentry/nextjs"
import type Stripe from "stripe"
import { stripe, idDe } from "@/lib/stripe"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { logWarning } from "@/lib/logger"
import { parseDbDate } from "@/lib/datas"
import { PASSE_ACESSO_ATE } from "@/lib/planos"
import { sincronizarAssinatura, desligarPixAutomatico } from "@/lib/services/assinatura"
import { sendPasseLiberadoEmail } from "@/lib/email"

/**
 * `checkout.session.completed` já pago, ou `async_payment_succeeded`, de uma
 * sessão do Passe. Quem chama garante que `payment_status` não é `unpaid`.
 *
 * A ordem é deliberada, porque um erro aqui faz o webhook apagar o registro de
 * idempotência e a Stripe reenviar o evento inteiro:
 *  1. grava o acesso primeiro: quem pagou não pode ficar sem nada enquanto o
 *     resto se resolve, e gravar de novo dá o mesmo valor;
 *  2. encerra o teste do Pro, se houver: sem isso, quem escolheu Pix ou cartão
 *     no teste seria cobrado do Pro quando ele acabasse. Se a Stripe falhar,
 *     o erro sobe e o reenvio tenta de novo;
 *  3. o e-mail por último, e sem lançar: só sai na passada que deu certo.
 */
export async function liberarPasse(session: Stripe.Checkout.Session, eventId: string): Promise<void> {
  const userId = session.metadata?.supabase_user_id ?? session.client_reference_id
  if (!userId) {
    // Pagamento sem dono: reenviar o evento não resolve, precisa de gente.
    Sentry.captureException(new Error("Passe pago sem supabase_user_id na sessão"), {
      tags: { area: "stripe-webhook" },
      extra: { event_id: eventId, session_id: session.id },
    })
    return
  }

  const { data: linha, error } = await supabaseAdmin
    .from("users")
    .select("id, acesso_ate, stripe_customer_id, stripe_subscription_id")
    .eq("id", userId)
    .maybeSingle()
  if (error) throw error
  if (!linha) {
    Sentry.captureException(new Error("Passe pago para um aluno que não existe em users"), {
      tags: { area: "stripe-webhook" },
      extra: { event_id: eventId, session_id: session.id, userId },
    })
    return
  }

  const customerId = idDe(session.customer)
  if (customerId && linha.stripe_customer_id && linha.stripe_customer_id !== customerId) {
    logWarning("passe pago por um cliente da Stripe diferente do gravado no aluno", {
      area: "stripe-webhook",
      event_id: eventId,
      session_id: session.id,
    })
  }

  // 1. O acesso. Nunca encurta um prazo maior que já esteja gravado.
  const atual = linha.acesso_ate ? parseDbDate(linha.acesso_ate) : null
  const fim = atual && atual.getTime() > PASSE_ACESSO_ATE.getTime() ? atual : PASSE_ACESSO_ATE
  const { error: erroGravar } = await supabaseAdmin
    .from("users")
    .update({
      acesso_ate: fim.toISOString(),
      ...(!linha.stripe_customer_id && customerId ? { stripe_customer_id: customerId } : {}),
    })
    .eq("id", linha.id)
  if (erroGravar) throw erroGravar

  // 2. O teste do Pro, se houver.
  const teste = await encerrarTesteDoPro(linha.stripe_subscription_id, eventId, session.id)

  // 3. A confirmação.
  const email = session.customer_details?.email
  if (!email) {
    logWarning("passe pago sem customer_details.email, pulando a confirmação", {
      area: "stripe-webhook",
      event_id: eventId,
      session_id: session.id,
    })
    return
  }
  const nome = session.customer_details?.name
  await sendPasseLiberadoEmail({
    toEmail: email,
    firstName: nome ? nome.split(" ")[0] : null,
    acessoAte: fim,
    testeEncerrado: teste !== null,
    pixDesligado: teste?.pixDesligado === true,
  })
}

/**
 * Cancela na hora a assinatura em teste, sem cobrança, e já aplica no banco
 * (o `customer.subscription.deleted` que vem depois não muda mais nada).
 * Devolve `null` se não havia teste a encerrar.
 *
 * Assinatura paga que renova não é tocada: a rota de compra recusa quem assina,
 * então isso só acontece se o teste virou cobrança enquanto o Pix do Passe
 * estava aberto. O período já foi pago, e decidir o estorno é com uma pessoa.
 */
async function encerrarTesteDoPro(
  subscriptionId: string | null,
  eventId: string,
  sessionId: string,
): Promise<{ pixDesligado: boolean } | null> {
  if (!subscriptionId) return null

  const sub = await stripe.subscriptions.retrieve(subscriptionId)

  if (sub.status === "trialing") {
    await stripe.subscriptions.cancel(sub.id)
    await sincronizarAssinatura(sub.id, eventId)
    // Sem isto, quem escolheu Pix no teste ficaria com a autorização mensal
    // ativa no banco. O `customer.subscription.deleted` deste cancelamento
    // também passa por ela; aqui é para o e-mail de confirmação poder dizer.
    const pixDesligado = await desligarPixAutomatico(idDe(sub.customer), sub.id, eventId)
    return { pixDesligado }
  }

  if ((sub.status === "active" || sub.status === "past_due") && !sub.cancel_at_period_end) {
    logWarning("passe pago por quem tem o Pro ativo: conferir se cabe estorno", {
      area: "stripe-webhook",
      event_id: eventId,
      session_id: sessionId,
      subscriptionId: sub.id,
    })
  }
  return null
}
