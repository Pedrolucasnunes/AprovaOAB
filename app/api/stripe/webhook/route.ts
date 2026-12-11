import { NextRequest, NextResponse, after } from "next/server"
import * as Sentry from "@sentry/nextjs"
import { stripe, assinaturaDaFatura, idDe, PRODUTO_PASSE } from "@/lib/stripe"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { sendPaymentFailedEmail } from "@/lib/email"
import {
  sincronizarAssinatura,
  ativarAssinaturaDoCheckout,
  avisarPixExpirado,
  lembrarFimDoTeste,
  avisarPixAutomaticoCancelado,
  desligarPixAutomatico,
  anularFaturaDoCancelamento,
} from "@/lib/services/assinatura"
import { salvarFormaDePagamento } from "@/lib/services/forma-de-pagamento"
import { liberarPasse } from "@/lib/services/passe"
import { medirCompraDoPasse } from "@/lib/services/medicao"
import { logWarning } from "@/lib/logger"
import Stripe from "stripe"

// Cada `case` abaixo só funciona se o evento estiver habilitado no endpoint do
// webhook NO PAINEL da Stripe. Handler sem evento habilitado falha em silêncio
// (foi o que aconteceu com `invoice.payment_failed` de abr a ago/2026). Lista
// completa em CLAUDE.md, seção Stripe.
export async function POST(req: NextRequest) {
  const body = await req.text()
  const sig = req.headers.get("stripe-signature")

  if (!sig) {
    return NextResponse.json({ error: "Sem assinatura" }, { status: 400 })
  }

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch {
    return NextResponse.json({ error: "Webhook inválido" }, { status: 400 })
  }

  // Idempotência: INSERT com ON CONFLICT. Se já processado, retorna cedo.
  const { error: insertError } = await supabaseAdmin
    .from("stripe_events_processed")
    .insert({ event_id: event.id, event_type: event.type })

  if (insertError) {
    // Postgres unique violation = evento já processado anteriormente
    if (insertError.code === "23505") {
      return NextResponse.json({ received: true, idempotent: true })
    }
    Sentry.captureException(insertError, {
      tags: { area: "stripe-webhook" },
      extra: { event_id: event.id, event_type: event.type, phase: "idempotency-insert" },
    })
    return NextResponse.json({ error: "Erro ao registrar evento" }, { status: 500 })
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session

        // Escolha ou troca da forma de pagamento pelo perfil: não cobra nem
        // mexe no acesso, só grava a forma nova.
        if (session.mode === "setup") {
          await salvarFormaDePagamento(session, event.id)
          break
        }

        // Só libera com o pagamento feito. Nos testes (dez/2026) o Checkout com
        // Pix só completou a sessão DEPOIS do pagamento, já com `paid`, e o Pix
        // que venceu não gerou evento de sessão nenhum. A Stripe documenta, para
        // forma de pagamento assíncrona, um `completed` com `payment_status =
        // "unpaid"` e o desfecho depois, no `async_payment_*`: esta guarda é
        // para esse caso, em que liberar aqui daria o Pro a quem só gerou o
        // código. Trial chega como `no_payment_required` e libera.
        if (session.payment_status === "unpaid") break

        if (session.mode === "subscription") {
          await ativarAssinaturaDoCheckout(session, event.id)
        } else if (session.mode === "payment" && session.metadata?.produto === PRODUTO_PASSE) {
          await liberarPasse(session, event.id)
          // Depois da liberação, e só se ela não lançou: um erro acima faz a
          // Stripe reenviar o evento, e a compra seria medida duas vezes. Vai
          // por `after()`, depois da resposta, e nunca lança.
          after(() => medirCompraDoPasse(session, { livemode: event.livemode }))
        }
        break
      }

      case "checkout.session.async_payment_failed": {
        const session = event.data.object as Stripe.Checkout.Session
        if (session.mode === "subscription") {
          await avisarPixExpirado(session, event.id)
        }
        break
      }

      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription
        const { sub: atual } = await sincronizarAssinatura(sub.id, event.id)
        // Só no fim de fato. Quem pediu para cancelar continua com o Pix até o
        // fim do período pago, e isso chega como `updated`.
        if (event.type === "customer.subscription.deleted") {
          await desligarPixAutomatico(idDe(atual.customer), atual.id, event.id)
          // Cancelada por falha, a fatura em aberto ainda cobraria sem devolver nada.
          await anularFaturaDoCancelamento(atual, event.id)
        }
        break
      }

      case "customer.subscription.trial_will_end": {
        const sub = event.data.object as Stripe.Subscription
        await lembrarFimDoTeste(sub.id, event.id)
        break
      }

      case "mandate.updated": {
        await avisarPixAutomaticoCancelado(event.data.object as Stripe.Mandate, event.id)
        break
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice
        const customerId = idDe(invoice.customer)
        const subscriptionId = assinaturaDaFatura(invoice)

        // Só fatura da assinatura que o aluno TEM. A primeira fatura de uma
        // assinatura nova (Pix que expirou, cartão recusado no Checkout) também
        // dispara este evento, para um aluno ainda no free: marcar `past_due` e
        // mandar "sua cobrança falhou" para quem nunca assinou estava errado, e
        // quem cuida dessa fatura é o Checkout.
        if (!customerId || !subscriptionId) break
        const { data: alunos, error } = await supabaseAdmin
          .from("users")
          .update({ subscription_status: "past_due" })
          .eq("stripe_customer_id", customerId)
          .eq("stripe_subscription_id", subscriptionId)
          .neq("plano", "free")
          .select("id")
        if (error) throw error
        if (!alunos?.length) break

        // `invoice.payment_failed` dispara a CADA retentativa, e a quantidade NÃO é
        // fixa: quem decide é o Smart Retries, por cartão e por cliente. Escrever
        // em todas seria spam. Este evento só avisa na 1ª falha, que é quando
        // ainda dá para salvar a assinatura:
        //
        //   1ª falha                       -> "sua cobrança falhou, o acesso continua"
        //   retentativas do meio           -> nada
        //   falha que encerra as tentativas -> nada AQUI
        //
        // A falha que encerra as tentativas é a de `next_payment_attempt === null`
        // (a Stripe zera o campo quando não há mais retentativa agendada; comparar
        // `attempt_count` com um número fixo envelheceria em silêncio). Nela a
        // Stripe JÁ cancelou a assinatura: medido na área de teste em dez/2026,
        // com relógio de teste, o `customer.subscription.deleted` sai no mesmo
        // segundo desta falha. Quem avisa é o `deleted`, com o e-mail de fim do
        // acesso, que leva à tela de assinatura. Um aviso de "última chance" com o
        // link da fatura levaria a pagar uma fatura que a Stripe ainda cobra, mas
        // que não devolve a assinatura: cancelada não volta (também medido).
        //
        // Sem retentativa, a 1ª falha JÁ É a que encerra: é o caso do Pix
        // Automático, que não tem nova tentativa. Por isso o teste do `null` vem
        // antes do da 1ª falha, e o aluno do Pix recebe só o fim do acesso.
        if (invoice.next_payment_attempt === null) break
        if (invoice.attempt_count !== 1) break

        const email = invoice.customer_email
        if (!email) {
          logWarning("invoice.payment_failed sem customer_email, pulando email de cobrança", {
            area: "stripe-webhook",
            customerId,
            event_id: event.id,
            attempt_count: invoice.attempt_count,
          })
          break
        }
        const firstName = invoice.customer_name ? invoice.customer_name.split(" ")[0] : null
        await sendPaymentFailedEmail({ toEmail: email, firstName })
        break
      }
    }

    return NextResponse.json({ received: true })
  } catch (err) {
    Sentry.captureException(err, {
      tags: { area: "stripe-webhook" },
      extra: { event_id: event.id, event_type: event.type },
    })
    // Apaga o registro de idempotência pra permitir retry do Stripe processar de fato.
    await supabaseAdmin
      .from("stripe_events_processed")
      .delete()
      .eq("event_id", event.id)
    return NextResponse.json({ error: "Erro ao processar evento" }, { status: 500 })
  }
}
