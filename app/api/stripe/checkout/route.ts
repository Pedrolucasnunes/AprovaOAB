import { NextRequest, NextResponse } from "next/server"
import * as Sentry from "@sentry/nextjs"
import { stripe, STRIPE_PRICES, ensureStripeCustomer, PIX_MANDATO_CHECKOUT } from "@/lib/stripe"
import { requireUser } from "@/lib/auth-server"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { rateLimit } from "@/lib/rate-limit"
import { isTrialEnabled, TRIAL_DAYS } from "@/lib/trial"
import { APP_URL } from "@/lib/app-url"
import { parseDbDate } from "@/lib/datas"
import {
  PASSE_ACESSO_ATE_TEXTO,
  PASSE_NOME,
  PASSE_VENDA_ATE_TEXTO,
  dataPorExtenso,
  passeAtivo,
  proAVenda,
} from "@/lib/planos"

export async function POST(req: NextRequest) {
  try {
    const rl = await rateLimit(req, "stripe-checkout", 10, 60)
    if (!rl.success) {
      return NextResponse.json({ error: "Muitas requisições. Aguarde alguns segundos." }, { status: 429 })
    }

    const { user, error } = await requireUser()
    if (error) return error

    const { plano, trial } = await req.json()

    // Único plano pago vendável hoje é o Pro. O "aprovacao" segue no plumbing
    // (tipos/webhook) como rede defensiva, mas não pode iniciar checkout.
    if (plano !== "pro") {
      return NextResponse.json({ error: "Plano inválido" }, { status: 400 })
    }

    const priceId = STRIPE_PRICES[plano as keyof typeof STRIPE_PRICES]

    if (!priceId) {
      return NextResponse.json({ error: "Plano inválido" }, { status: 400 })
    }

    const { data: userData } = await supabaseAdmin
      .from("users")
      .select("stripe_customer_id, email, plano, trial_used, acesso_ate")
      .eq("id", user.id)
      .single()

    // Quem tem o Passe no prazo já tem tudo o que o Pro dá. Assinar (ou testar)
    // agora seria pagar duas vezes pelo mesmo período.
    if (passeAtivo(userData?.acesso_ate)) {
      const ate = dataPorExtenso(parseDbDate(userData!.acesso_ate!))
      return NextResponse.json(
        { error: `Você já tem o ${PASSE_NOME}, com acesso a tudo até ${ate}. Depois disso, o Pro fica disponível aqui.` },
        { status: 400 },
      )
    }

    if (userData?.plano && userData.plano !== "free") {
      const planoLabel = userData.plano === "pro" ? "Pro" : "Aprovação"
      const message =
        userData.plano === plano
          ? `Você já tem o plano ${planoLabel} ativo. Para cancelar ou alterar a forma de pagamento, acesse "Gerenciar assinatura" no seu perfil.`
          : `Você já tem o plano ${planoLabel} ativo. Para trocar de plano, acesse "Gerenciar assinatura" no seu perfil.`
      return NextResponse.json({ error: message }, { status: 400 })
    }

    // Durante a venda do Passe, ele é a única oferta paga: esta rota não abre
    // assinatura nova nem teste do Pro (`proAVenda`, lib/planos.ts). As telas já
    // não mostram o Pro; isto vale para aba antiga e chamada direta. Quem já
    // assina não passa por aqui: a forma de pagamento e o portal têm rotas
    // próprias.
    if (!proAVenda()) {
      return NextResponse.json(
        {
          error: `Até ${PASSE_VENDA_ATE_TEXTO}, a oferta é o ${PASSE_NOME}, com tudo liberado até ${PASSE_ACESSO_ATE_TEXTO} e um pagamento só.`,
        },
        { status: 400 },
      )
    }

    const wantsTrial = trial === true
    if (wantsTrial) {
      if (!isTrialEnabled()) {
        return NextResponse.json({ error: "Trial indisponível no momento." }, { status: 400 })
      }
      if (plano !== "pro") {
        return NextResponse.json({ error: "Trial disponível apenas para o plano Pro." }, { status: 400 })
      }
      if (userData?.trial_used) {
        return NextResponse.json({ error: "Você já utilizou seu período de trial." }, { status: 400 })
      }
    }

    const customerId = await ensureStripeCustomer(
      user.id,
      userData?.email,
      userData?.stripe_customer_id,
    )

    const headerOrigin = req.headers.get("origin")
    const headerHost = req.headers.get("host")
    const origin =
      (headerOrigin && headerOrigin !== "null" ? headerOrigin : null) ??
      (headerHost ? `https://${headerHost}` : null) ??
      APP_URL

    if (!origin) {
      return NextResponse.json({ error: "Origem da requisição inválida" }, { status: 400 })
    }

    // Sem `payment_method_types`, de propósito: a Stripe mostra as formas de
    // pagamento ligadas no painel (hoje cartão e Pix). Fixar a lista aqui
    // esconderia qualquer forma nova ligada depois.
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${origin}/assinar/sucesso?session_id={CHECKOUT_SESSION_ID}`,
      // Volta para onde o aluno estava. Era `/#planos`, a landing.
      cancel_url: wantsTrial ? `${origin}/dashboard/perfil/trial` : `${origin}/dashboard/assinar`,
      // Pix Automático: o aluno autoriza no banco um teto mensal, não o preço.
      payment_method_options: { pix: { mandate_options: PIX_MANDATO_CHECKOUT } },
      // O teste começa sem forma de pagamento. Quem não escolher Pix ou cartão
      // até o fim volta ao grátis sozinho, sem cobrança (`cancel`, e não
      // `pause`: pausada, a assinatura ficaria pendurada para sempre).
      ...(wantsTrial ? { payment_method_collection: "if_required" as const } : {}),
      subscription_data: {
        metadata: {
          supabase_user_id: user.id,
          ...(wantsTrial ? { trial: "true" } : {}),
        },
        ...(wantsTrial
          ? {
              trial_period_days: TRIAL_DAYS,
              trial_settings: { end_behavior: { missing_payment_method: "cancel" as const } },
            }
          : {}),
      },
    })

    return NextResponse.json({ url: session.url })
  } catch (err) {
    Sentry.captureException(err, { tags: { area: "stripe-checkout" } })
    console.error("[stripe/checkout] erro:", err)
    const message = err instanceof Error ? err.message : "Erro ao iniciar checkout"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
