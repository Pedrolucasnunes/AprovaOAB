import { NextRequest, NextResponse } from "next/server"
import * as Sentry from "@sentry/nextjs"
import Stripe from "stripe"
import { stripe, PRODUTO_PASSE } from "@/lib/stripe"
import { requireUser } from "@/lib/auth-server"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { passeAtivo } from "@/lib/planos"
import { jaFezSimulado } from "@/lib/services/simulado-gratis"

/**
 * O que a tela /assinar/sucesso mostra. O nome é o estado, não o evento:
 *
 * - `confirmado`: pagamento (ou trial) aceito E o webhook já liberou o acesso.
 * - `aguardando_webhook`: a Stripe já aceitou, o banco ainda não sabe.
 * - `pix_pendente`: sessão completa, mas ainda sem pagamento. Nos testes
 *   (dez/2026) o Checkout com Pix só completou a sessão depois do pagamento,
 *   então este estado não apareceu; ele cobre o `completed` com `unpaid` que a
 *   Stripe documenta para forma de pagamento assíncrona.
 * - `nao_concluido`: a sessão não chegou ao fim (voltou da Stripe, expirou).
 */
export type EstadoDaSessao = "confirmado" | "aguardando_webhook" | "pix_pendente" | "nao_concluido"

export type ProdutoDaSessao = "pro" | "passe"

export async function GET(req: NextRequest) {
  try {
    const { user, error } = await requireUser()
    if (error) return error

    const sessionId = req.nextUrl.searchParams.get("session_id")
    if (!sessionId || !sessionId.startsWith("cs_")) {
      return NextResponse.json({ error: "session_id ausente ou inválido" }, { status: 400 })
    }

    const { data: userData } = await supabaseAdmin
      .from("users")
      .select("stripe_customer_id, plano, subscription_status, trial_ends_at, acesso_ate")
      .eq("id", user.id)
      .single()

    let session: Stripe.Checkout.Session
    try {
      session = await stripe.checkout.sessions.retrieve(sessionId)
    } catch (err) {
      if (
        err instanceof Stripe.errors.StripeInvalidRequestError &&
        err.code === "resource_missing"
      ) {
        return NextResponse.json({ error: "Sessão não encontrada" }, { status: 404 })
      }
      throw err
    }

    // Proteção: só pode ver status da própria session.
    // Fail-closed — se o usuário não tem customer_id ainda (nunca pagou), rejeita.
    if (
      !userData?.stripe_customer_id ||
      session.customer !== userData.stripe_customer_id
    ) {
      return NextResponse.json({ error: "Sessão não pertence ao usuário" }, { status: 403 })
    }

    // A mesma tela confirma o Pro (assinatura ou teste) e o Passe (pagamento
    // único). O produto vai em toda resposta para os textos de espera dizerem
    // o que está sendo liberado.
    const produto: ProdutoDaSessao =
      session.mode === "payment" && session.metadata?.produto === PRODUTO_PASSE ? "passe" : "pro"

    const responder = (estado: EstadoDaSessao, extra: Record<string, unknown> = {}) =>
      NextResponse.json({ estado, produto, ...extra })

    if (session.status !== "complete") return responder("nao_concluido")

    // `no_payment_required` é o trial: nada a cobrar hoje. Antes só `paid`
    // contava, e todo trial caía na tela de demora dizendo "seu pagamento foi
    // recebido".
    const aceito =
      session.payment_status === "paid" || session.payment_status === "no_payment_required"
    if (!aceito) return responder("pix_pendente")

    // `onboardingPendente`: quem comprou logo depois de criar a conta pulou o
    // onboarding (lib/destino-apos-entrar.ts), e a tela o abre depois da compra.
    const onboardingPendente = user.user_metadata?.onboarding_completed !== true

    // O Passe não mexe no `plano`: o sinal de que o webhook passou é o prazo
    // gravado. Quem estava no teste do Pro ainda tem `plano = "pro"` nesse
    // instante, então olhar o plano confirmaria cedo demais.
    if (produto === "passe") {
      if (!passeAtivo(userData.acesso_ate)) return responder("aguardando_webhook")
      return responder("confirmado", {
        acessoAte: userData.acesso_ate,
        onboardingPendente,
        jaFezSimulado: await jaFezSimulado(user.id),
      })
    }

    const plano = userData.plano ?? "free"
    if (plano === "free") return responder("aguardando_webhook")

    return responder("confirmado", {
      plano,
      testeAte:
        userData.subscription_status === "trialing" ? (userData.trial_ends_at ?? null) : null,
      onboardingPendente,
      jaFezSimulado: await jaFezSimulado(user.id),
    })
  } catch (err) {
    Sentry.captureException(err, { tags: { area: "stripe-session-status" } })
    console.error("[stripe/session-status] erro:", err)
    const message = err instanceof Error ? err.message : "Erro ao consultar sessão"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
