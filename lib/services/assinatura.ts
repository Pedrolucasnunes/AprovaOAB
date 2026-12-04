// Estado da assinatura na Stripe → acesso no banco. Server-only. A regra de
// status para acesso, pura, mora em `lib/acesso-assinatura.ts`.
//
// Todo evento de assinatura passa por `sincronizarAssinatura`, que RELÊ a
// assinatura na API em vez de confiar no corpo do evento. Com Pix os eventos se
// espalham por dias (a renovação do Pix Automático fica 3 dias em `processing`
// antes de debitar, e pode chegar a 7 com as novas tentativas), e a Stripe não
// garante ordem de entrega: um `customer.subscription.updated` velho chegando
// depois de um novo devolveria ao estado antigo quem já pagou. Relendo, a ordem
// deixa de importar e reprocessar o mesmo evento dá sempre o mesmo resultado.

import * as Sentry from "@sentry/nextjs"
import type Stripe from "stripe"
import { decidirAcesso, type DecisaoDeAcesso } from "@/lib/acesso-assinatura"
import { stripe, planoFromPriceId, idDe, PIX_MANDATO_ASSINATURA } from "@/lib/stripe"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { logWarning } from "@/lib/logger"
import {
  sendWelcomeProEmail,
  sendSubscriptionEndedEmail,
  sendTesteTerminandoEmail,
  sendPixExpiradoEmail,
  sendPixAutomaticoCanceladoEmail,
} from "@/lib/email"

function primeiroNome(nome: string | null | undefined): string | null {
  return nome ? nome.split(" ")[0] : null
}

/**
 * Aplica no banco o estado ATUAL da assinatura. Devolve a assinatura lida, para
 * quem chamou não precisar buscá-la de novo.
 *
 * Liberar grava pelo `stripe_customer_id`. Rebaixar exige também que a
 * assinatura do evento seja a que está gravada no aluno: sem isso, uma segunda
 * assinatura largada no meio (dois checkouts abertos, um Pix que expirou)
 * cortaria o acesso de quem tem outra ativa.
 */
export async function sincronizarAssinatura(
  subscriptionId: string,
  eventId: string,
): Promise<{ sub: Stripe.Subscription; decisao: DecisaoDeAcesso }> {
  const sub = await stripe.subscriptions.retrieve(subscriptionId)
  const customerId = idDe(sub.customer)
  const decisao = decidirAcesso(sub)

  if (!customerId) return { sub, decisao }

  if (decisao.tipo === "liberar") {
    const priceId = sub.items.data[0]?.price.id
    const plano = priceId ? planoFromPriceId(priceId) : null
    if (!plano) {
      Sentry.captureException(new Error("priceId desconhecido na assinatura"), {
        tags: { area: "stripe-webhook" },
        extra: { event_id: eventId, priceId, customerId, subscriptionId },
      })
      return { sub, decisao }
    }

    const emTeste = decisao.status === "trialing"
    const { data, error } = await supabaseAdmin
      .from("users")
      .update({
        plano,
        stripe_subscription_id: sub.id,
        subscription_status: decisao.status,
        cancel_at_period_end: sub.cancel_at_period_end ?? false,
        ...(emTeste
          ? {
              trial_used: true,
              trial_ends_at: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
            }
          : {}),
      })
      .eq("stripe_customer_id", customerId)
      .select("id")
    if (error) throw error

    // Assinatura paga que não achou aluno é dinheiro sem acesso: tem que gritar.
    if (!data?.length) {
      Sentry.captureException(new Error("assinatura ativa sem aluno com esse stripe_customer_id"), {
        tags: { area: "stripe-webhook" },
        extra: { event_id: eventId, customerId, subscriptionId },
      })
    }
    return { sub, decisao }
  }

  if (decisao.tipo === "carencia") {
    const { error } = await supabaseAdmin
      .from("users")
      .update({ subscription_status: "past_due" })
      .eq("stripe_customer_id", customerId)
      .eq("stripe_subscription_id", sub.id)
    if (error) throw error
    return { sub, decisao }
  }

  if (decisao.tipo === "cortar") {
    // Lê antes de escrever para saber se o aluno TINHA acesso: o aviso de fim
    // vai uma vez, na transição, e não a cada evento repetido da mesma
    // assinatura já encerrada.
    const { data: linha, error: erroLeitura } = await supabaseAdmin
      .from("users")
      .select("id, plano")
      .eq("stripe_customer_id", customerId)
      .eq("stripe_subscription_id", sub.id)
      .maybeSingle()
    if (erroLeitura) throw erroLeitura
    if (!linha) return { sub, decisao }

    const { error } = await supabaseAdmin
      .from("users")
      .update({
        plano: "free",
        subscription_status: "canceled",
        ...(decisao.manterAssinatura
          ? {}
          : { stripe_subscription_id: null, cancel_at_period_end: false }),
      })
      .eq("id", linha.id)
    if (error) throw error

    if (decisao.avisar && linha.plano !== "free") {
      await avisarFimDoAcesso(customerId, eventId)
    }
  }

  return { sub, decisao }
}

/**
 * Grava o teto do Pix Automático na assinatura, se ainda não estiver lá. É de
 * onde o portal tira os termos quando o aluno escolhe Pix depois: no trial sem
 * forma de pagamento, ou ao trocar de cartão para Pix.
 */
async function garantirTetoDoPix(sub: Stripe.Subscription): Promise<void> {
  const atual = sub.payment_settings?.payment_method_options?.pix?.mandate_options
  if (
    atual?.amount === PIX_MANDATO_ASSINATURA.amount &&
    atual?.payment_schedule === PIX_MANDATO_ASSINATURA.payment_schedule
  ) {
    return
  }
  await stripe.subscriptions.update(sub.id, {
    payment_settings: {
      payment_method_options: { pix: { mandate_options: { ...PIX_MANDATO_ASSINATURA } } },
    },
  })
}

/**
 * `checkout.session.completed` já pago (cartão, Pix pago na hora, trial) e
 * `checkout.session.async_payment_succeeded` (Pix pago depois). Quem chama
 * garante que `payment_status` não é `unpaid`.
 *
 * O e-mail de boas-vindas fica preso ao evento do Checkout, e não à transição
 * free → pro: no Pix, o `customer.subscription.updated` (incomplete → active)
 * costuma chegar antes e já libera o acesso, e o boas-vindas não pode se perder
 * por isso. A idempotência por `event.id` impede o envio duplicado.
 */
export async function ativarAssinaturaDoCheckout(
  session: Stripe.Checkout.Session,
  eventId: string,
): Promise<void> {
  const subscriptionId = idDe(session.subscription)
  if (!subscriptionId) {
    logWarning("checkout de assinatura sem subscription", {
      area: "stripe-webhook",
      event_id: eventId,
      session_id: session.id,
    })
    return
  }

  const { sub, decisao } = await sincronizarAssinatura(subscriptionId, eventId)
  if (decisao.tipo !== "liberar") return

  try {
    await garantirTetoDoPix(sub)
  } catch (err) {
    // Não derruba a ativação: sem o teto na assinatura, o pior caso é o portal
    // pedir o padrão da Stripe numa troca futura para Pix.
    Sentry.captureException(err, {
      tags: { area: "stripe-webhook" },
      extra: { event_id: eventId, subscriptionId, phase: "teto-do-pix" },
    })
  }

  // Sem fallback para string vazia: com STRIPE_PRICE_APROVACAO ausente do env,
  // `planoFromPriceId("")` devolveria "aprovacao".
  const priceId = sub.items.data[0]?.price.id
  const plano = priceId ? planoFromPriceId(priceId) : null
  const email = session.customer_details?.email
  if (!plano) return
  if (!email) {
    logWarning("checkout sem customer_details.email, pulando email de boas-vindas", {
      area: "stripe-webhook",
      event_id: eventId,
      session_id: session.id,
    })
    return
  }
  await sendWelcomeProEmail({
    toEmail: email,
    firstName: primeiroNome(session.customer_details?.name),
    plano,
    testeAte:
      decisao.status === "trialing" && sub.trial_end ? new Date(sub.trial_end * 1000) : null,
  })
}

/**
 * `checkout.session.async_payment_failed`: o pagamento de uma sessão completa
 * sem pagamento falhou; aqui só se avisa o aluno. Quem já tem o Pro por outro
 * caminho (gerou dois Pix e pagou o segundo) não recebe nada.
 *
 * Nos testes (dez/2026) o Pix vencido no Checkout NÃO gerou este evento: a
 * sessão continua aberta, sem assinatura criada, e o aluno vê o vencimento na
 * própria tela do Checkout. Este aviso fica para o caso que a Stripe documenta.
 */
export async function avisarPixExpirado(
  session: Stripe.Checkout.Session,
  eventId: string,
): Promise<void> {
  const customerId = idDe(session.customer)
  const email = session.customer_details?.email
  if (!customerId || !email) return

  const { data: linha, error } = await supabaseAdmin
    .from("users")
    .select("plano")
    .eq("stripe_customer_id", customerId)
    .maybeSingle()
  if (error) throw error
  if (linha && linha.plano !== "free") return

  logWarning("pix do checkout expirou sem pagamento", {
    area: "stripe-webhook",
    event_id: eventId,
    session_id: session.id,
  })
  await sendPixExpiradoEmail({ toEmail: email, firstName: primeiroNome(session.customer_details?.name) })
}

/**
 * `customer.subscription.trial_will_end`, 3 dias antes do fim do teste. O
 * texto depende de a assinatura já ter forma de pagamento: sem ela, o teste
 * acaba e a conta volta ao grátis sozinha (`missing_payment_method: cancel`).
 */
export async function lembrarFimDoTeste(subscriptionId: string, eventId: string): Promise<void> {
  const sub = await stripe.subscriptions.retrieve(subscriptionId, { expand: ["customer"] })
  if (sub.status !== "trialing" || sub.cancel_at_period_end || sub.cancel_at || !sub.trial_end) {
    return
  }

  const cliente = sub.customer as Stripe.Customer | Stripe.DeletedCustomer
  if (cliente.deleted || !cliente.email) {
    logWarning("fim do teste sem e-mail do cliente, pulando lembrete", {
      area: "stripe-webhook",
      event_id: eventId,
      subscriptionId,
    })
    return
  }

  const temFormaDePagamento = Boolean(
    sub.default_payment_method ||
      sub.default_source ||
      cliente.invoice_settings?.default_payment_method,
  )

  await sendTesteTerminandoEmail({
    toEmail: cliente.email,
    firstName: primeiroNome(cliente.name),
    terminaEm: new Date(sub.trial_end * 1000),
    temFormaDePagamento,
    valorCentavos: sub.items.data[0]?.price.unit_amount ?? null,
  })
}

/**
 * `mandate.updated`: o aluno cancelou o Pix Automático no app do banco. Não
 * mexe no acesso; avisa, para ele escolher outra forma de pagamento antes da
 * renovação.
 *
 * Só avisa quando o mandato revogado é o que paga a assinatura ativa. Trocar
 * de forma de pagamento pelo portal também inativa o mandato antigo, mas aí o
 * PaymentMethod é desvinculado do cliente, e isso não é motivo de aviso.
 */
export async function avisarPixAutomaticoCancelado(
  mandate: Stripe.Mandate,
  eventId: string,
): Promise<void> {
  if (mandate.payment_method_details?.type !== "pix" || mandate.status !== "inactive") return

  const pmId = idDe(mandate.payment_method)
  if (!pmId) return
  const pm = await stripe.paymentMethods.retrieve(pmId)
  const customerId = idDe(pm.customer)
  if (!customerId) return

  const { data: linha, error } = await supabaseAdmin
    .from("users")
    .select("plano, stripe_subscription_id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle()
  if (error) throw error
  if (!linha?.stripe_subscription_id || linha.plano === "free") return

  const sub = await stripe.subscriptions.retrieve(linha.stripe_subscription_id, {
    expand: ["customer"],
  })
  if (!["active", "trialing", "past_due"].includes(sub.status) || sub.cancel_at_period_end) return

  const cliente = sub.customer as Stripe.Customer | Stripe.DeletedCustomer
  if (cliente.deleted) return
  const formaDaAssinatura =
    idDe(sub.default_payment_method) ?? idDe(cliente.invoice_settings?.default_payment_method)
  if (formaDaAssinatura !== pmId) return

  logWarning("pix automático da assinatura revogado no banco", {
    area: "stripe-webhook",
    event_id: eventId,
    customerId,
    subscriptionId: sub.id,
  })
  if (!cliente.email) return

  await sendPixAutomaticoCanceladoEmail({
    toEmail: cliente.email,
    firstName: primeiroNome(cliente.name),
  })
}

/** Status de onde a assinatura não volta: não cobra mais nada. */
const ASSINATURA_ENCERRADA = ["canceled", "incomplete_expired"]

/**
 * Desliga as formas Pix do cliente quando a assinatura dele termina. Cancelar a
 * assinatura NÃO revoga o mandato do Pix Automático (medido na área de teste em
 * dez/2026): sem isto, a autorização mensal continuaria ativa no app do banco
 * do aluno, para uma assinatura que não existe mais. Desligar a forma
 * (`paymentMethods.detach`) é o que revoga o mandato, na hora.
 *
 * Só no fim de fato: o `customer.subscription.deleted` e o teste que a compra
 * do Passe encerra. O pedido de cancelamento (`cancel_at_period_end`) não passa
 * por aqui: o período pago ainda corre, e o Pix segue ligado até ele acabar.
 *
 * Nada é desligado se o cliente tiver outra assinatura que ainda cobra. Um
 * evento atrasado ou reenviado da assinatura velha, chegando depois de o aluno
 * assinar de novo com Pix, revogaria a autorização nova, e a renovação
 * seguinte falharia.
 *
 * Cartão fica: não deixa autorização no banco. O Pix avulso do Passe não entra
 * na lista, porque o Checkout em modo pagamento não o guarda no cliente. O
 * `mandate.updated` que vem depois não avisa o aluno, porque a forma já não
 * está no cliente (`avisarPixAutomaticoCancelado`).
 *
 * Nunca lança. A assinatura já acabou, e sem ela a autorização que ficar para
 * trás não cobra nada: o pior caso é continuar listada no banco. Se falhar, o
 * Sentry avisa e a forma se desliga à mão no painel da Stripe.
 */
export async function desligarPixAutomatico(
  customerId: string | null,
  assinaturaEncerrada: string,
  eventId: string,
): Promise<boolean> {
  if (!customerId) return false
  try {
    const assinaturas = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 100 })
    // A que acabou de terminar fica de fora pelo id, e não só pelo status: a
    // lista pode ainda não refletir o cancelamento feito um instante antes.
    const outraCobra = assinaturas.data.some(
      (s) => s.id !== assinaturaEncerrada && !ASSINATURA_ENCERRADA.includes(s.status),
    )
    if (outraCobra) return false

    const formas = await stripe.paymentMethods.list({ customer: customerId, type: "pix", limit: 100 })
    for (const pm of formas.data) {
      try {
        await stripe.paymentMethods.detach(pm.id)
      } catch (err) {
        // A compra do Passe e o `customer.subscription.deleted` do mesmo teste
        // chegam juntos e podem desligar a mesma forma ao mesmo tempo: quem
        // perde a corrida acha a forma já solta, e isso não é falha.
        const agora = await stripe.paymentMethods.retrieve(pm.id)
        if (agora.customer) throw err
      }
    }
    return formas.data.length > 0
  } catch (err) {
    // Cliente apagado na Stripe: as formas foram junto, não há o que desligar.
    if ((err as { code?: string }).code === "resource_missing") return false
    Sentry.captureException(err, {
      tags: { area: "stripe-webhook" },
      extra: { event_id: eventId, customerId, subscriptionId: assinaturaEncerrada, phase: "desligar-pix" },
    })
    return false
  }
}

/**
 * Anula a fatura que fica em aberto quando a Stripe cancela a assinatura por
 * falta de pagamento.
 *
 * O fim das tentativas está configurado como "cancelar a assinatura e deixar a
 * fatura vencida". Medido na área de teste em dez/2026: depois do cancelamento a
 * fatura da renovação continua aberta e pagável, e pagá-la cobra sem devolver a
 * assinatura, que cancelada não volta. O nosso e-mail já não manda pagar (ver a
 * régua de avisos no CLAUDE.md), mas o link da fatura não acaba com a
 * assinatura: em atraso, o "Atualizar pagamento" do perfil abre o portal, que
 * mostra a fatura em aberto com "Pagar fatura", e a página aberta dali segue
 * cobrando depois do cancelamento. Anulada, ela aparece como "Anulada" e sem
 * forma de pagamento, a Stripe recusa o pagamento e o portal deixa de listá-la
 * (medido na mesma área de teste). O período em `past_due` fica sem cobrança,
 * coerente com ele ser carência.
 *
 * Só no cancelamento por falha (`payment_failed`), que é o caso decidido. Entra
 * também a fatura incobrável, para o caso de o fim das tentativas no painel
 * mudar para "marcar como incobrável".
 *
 * Nunca lança: a assinatura já acabou e o acesso já foi cortado. Se falhar, o
 * Sentry avisa e a fatura se anula à mão no painel.
 */
export async function anularFaturaDoCancelamento(sub: Stripe.Subscription, eventId: string): Promise<void> {
  if (sub.status !== "canceled" || sub.cancellation_details?.reason !== "payment_failed") return
  try {
    const faturas = await stripe.invoices.list({ subscription: sub.id, limit: 10 })
    for (const fatura of faturas.data) {
      if (fatura.status !== "open" && fatura.status !== "uncollectible") continue
      await stripe.invoices.voidInvoice(fatura.id)
    }
  } catch (err) {
    Sentry.captureException(err, {
      tags: { area: "stripe-webhook" },
      extra: { event_id: eventId, subscriptionId: sub.id, phase: "anular-fatura" },
    })
  }
}

// O e-mail de fim de acesso. Diferente do `invoice.payment_failed`, aqui o evento
// não carrega o e-mail do cliente, só o id, então é preciso buscar na Stripe.
// Best-effort como todos os outros: nunca deixa o webhook falhar.
async function avisarFimDoAcesso(customerId: string, eventId: string): Promise<void> {
  try {
    const cliente = await stripe.customers.retrieve(customerId)
    if (cliente.deleted) {
      logWarning("cliente apagado na Stripe, pulando aviso de fim de acesso", {
        area: "stripe-webhook",
        customerId,
        event_id: eventId,
      })
      return
    }
    if (!cliente.email) {
      logWarning("cliente sem email, pulando aviso de fim de acesso", {
        area: "stripe-webhook",
        customerId,
        event_id: eventId,
      })
      return
    }
    await sendSubscriptionEndedEmail({
      toEmail: cliente.email,
      firstName: primeiroNome(cliente.name),
    })
  } catch (err) {
    Sentry.captureException(err, {
      tags: { area: "stripe-webhook" },
      extra: { event_id: eventId, customerId, phase: "aviso-fim-de-acesso" },
    })
  }
}
