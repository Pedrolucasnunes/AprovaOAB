import { NextRequest, NextResponse } from "next/server"
import { stripe, PIX_MANDATO_SETUP } from "@/lib/stripe"
import { requireUser } from "@/lib/auth-server"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { APP_URL } from "@/lib/app-url"
import { formaDePagamentoDaAssinatura } from "@/lib/services/forma-de-pagamento"

/**
 * Escolher ou trocar a forma de pagamento da assinatura (Pix ou cartão).
 *
 * POST abre um Checkout em modo setup, que só salva a forma, sem cobrar. É o
 * único caminho do Pix fora do Checkout de assinatura: o portal da Stripe cria
 * o mandato com o teto padrão de R$ 400, então lá fica só o cartão. Quem grava
 * a forma escolhida é o webhook (`salvarFormaDePagamento`).
 *
 * GET diz qual forma a próxima cobrança vai usar, para o perfil mostrar.
 */

async function assinaturaDoAluno(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("users")
    .select("plano, stripe_customer_id, stripe_subscription_id")
    .eq("id", userId)
    .single()
  if (error) throw error
  if (!data?.stripe_customer_id || !data.stripe_subscription_id || data.plano === "free") return null
  return { customerId: data.stripe_customer_id, subscriptionId: data.stripe_subscription_id }
}

export async function GET() {
  try {
    const { user, error } = await requireUser()
    if (error) return error

    const assinatura = await assinaturaDoAluno(user.id)
    if (!assinatura) return NextResponse.json({ forma: null })
    return NextResponse.json({ forma: await formaDePagamentoDaAssinatura(assinatura.subscriptionId) })
  } catch (err) {
    console.error("[stripe/forma-de-pagamento] erro ao consultar:", err)
    return NextResponse.json({ error: "Erro ao consultar a forma de pagamento" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, error } = await requireUser()
    if (error) return error

    const assinatura = await assinaturaDoAluno(user.id)
    if (!assinatura) {
      return NextResponse.json({ error: "Sem assinatura ativa" }, { status: 400 })
    }

    const headerOrigin = req.headers.get("origin")
    const headerHost = req.headers.get("host")
    const origin =
      (headerOrigin && headerOrigin !== "null" ? headerOrigin : null) ??
      (headerHost ? `https://${headerHost}` : null) ??
      APP_URL

    // Sem `payment_method_types`: aparecem as formas ligadas na configuração
    // padrão da conta (cartão e Pix), como no Checkout de assinatura.
    const session = await stripe.checkout.sessions.create({
      mode: "setup",
      customer: assinatura.customerId,
      currency: "brl",
      payment_method_options: { pix: { mandate_options: PIX_MANDATO_SETUP } },
      metadata: { assinatura: assinatura.subscriptionId },
      success_url: `${origin}/dashboard/perfil?forma=salva`,
      cancel_url: `${origin}/dashboard/perfil`,
    })
    return NextResponse.json({ url: session.url })
  } catch (err) {
    console.error("[stripe/forma-de-pagamento] erro ao abrir o checkout:", err)
    return NextResponse.json({ error: "Erro ao abrir a escolha da forma de pagamento" }, { status: 500 })
  }
}
