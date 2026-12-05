import { NextRequest, NextResponse, after } from "next/server"
import * as Sentry from "@sentry/nextjs"
import {
  stripe,
  ensureStripeCustomer,
  expiracaoDaSessaoDoPasse,
  STRIPE_PRICE_PASSE,
  PRODUTO_PASSE,
} from "@/lib/stripe"
import { requireUser } from "@/lib/auth-server"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { rateLimit } from "@/lib/rate-limit"
import { APP_URL } from "@/lib/app-url"
import { parseDbDate } from "@/lib/datas"
import {
  PASSE_NOME,
  PASSE_VENDA_ATE_TEXTO,
  PRECO_PASSE_CENTAVOS,
  dataPorExtenso,
  passeAVenda,
  podeComprarPasse,
  situacaoDoPasse,
} from "@/lib/planos"
import { consentimentoDoCorpo } from "@/lib/medicao"
import { metadataDeMedicao, registrarCheckoutIniciado } from "@/lib/services/medicao"

const INDISPONIVEL = "A compra está indisponível agora. Tente de novo em alguns minutos."

/**
 * Compra do Passe 48º: Checkout em modo pagamento (pagamento único), com Pix ou
 * cartão. Quem libera o acesso é o webhook (`liberarPasse`), e só com o
 * pagamento confirmado.
 *
 * Quem pode comprar está em `situacaoDoPasse` (lib/planos.ts). Quem está no
 * teste do Pro pode, e o teste é encerrado quando o pagamento confirma.
 */
export async function POST(req: NextRequest) {
  try {
    const rl = await rateLimit(req, "stripe-passe", 10, 60)
    if (!rl.success) {
      return NextResponse.json({ error: "Muitas requisições. Aguarde alguns segundos." }, { status: 429 })
    }

    const { user, error } = await requireUser()
    if (error) return error

    if (!passeAVenda()) {
      return NextResponse.json(
        { error: `A venda do ${PASSE_NOME} terminou em ${PASSE_VENDA_ATE_TEXTO}.`, encerrada: true },
        { status: 400 },
      )
    }

    if (!STRIPE_PRICE_PASSE) {
      Sentry.captureException(new Error("STRIPE_PRICE_PASSE ausente do env"), {
        tags: { area: "stripe-passe" },
      })
      return NextResponse.json({ error: INDISPONIVEL }, { status: 500 })
    }

    const [{ data: linha, error: erroLinha }, precoConfere] = await Promise.all([
      supabaseAdmin
        .from("users")
        .select("stripe_customer_id, email, plano, subscription_status, cancel_at_period_end, acesso_ate")
        .eq("id", user.id)
        .single(),
      precoDoPasseConfere(STRIPE_PRICE_PASSE),
    ])
    if (erroLinha) throw erroLinha

    const situacao = situacaoDoPasse(linha)
    if (!podeComprarPasse(situacao)) {
      const message =
        situacao === "tem_passe"
          ? `Você já tem o ${PASSE_NOME}, com acesso a tudo até ${dataPorExtenso(parseDbDate(linha.acesso_ate!))}.`
          : "Você já tem acesso ao Pro pela sua assinatura. Os detalhes estão no seu perfil."
      return NextResponse.json({ error: message, jaTemAcesso: true }, { status: 400 })
    }

    if (!precoConfere) {
      Sentry.captureException(new Error("STRIPE_PRICE_PASSE não confere com PRECO_PASSE_CENTAVOS"), {
        tags: { area: "stripe-passe" },
      })
      return NextResponse.json({ error: INDISPONIVEL }, { status: 500 })
    }

    const customerId = await ensureStripeCustomer(user.id, linha.email, linha.stripe_customer_id)
    await expirarPassesAbertos(customerId)

    const headerOrigin = req.headers.get("origin")
    const headerHost = req.headers.get("host")
    const origin =
      (headerOrigin && headerOrigin !== "null" ? headerOrigin : null) ??
      (headerHost ? `https://${headerHost}` : null) ??
      APP_URL

    const metadata = { produto: PRODUTO_PASSE, supabase_user_id: user.id }

    // O que o webhook precisa para medir a compra (os identificadores do GA4,
    // quando o consentimento deixa). Vai só na sessão de checkout.
    const corpo = await req.json().catch(() => null)
    const medicao = metadataDeMedicao(
      (nome) => req.cookies.get(nome)?.value,
      consentimentoDoCorpo(corpo),
    )

    // Sem `payment_method_types`, como no Checkout do Pro: aparecem as formas
    // ligadas no painel (hoje cartão e Pix). Fixar a lista derrubaria a compra
    // inteira numa conta em que o Pix não estivesse ativo.
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer: customerId,
      client_reference_id: user.id,
      line_items: [{ price: STRIPE_PRICE_PASSE, quantity: 1 }],
      metadata: { ...metadata, ...medicao },
      payment_intent_data: { metadata },
      expires_at: expiracaoDaSessaoDoPasse(),
      success_url: `${origin}/assinar/sucesso?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/dashboard/assinar`,
    })

    after(() => registrarCheckoutIniciado(user.id, session, situacao))

    return NextResponse.json({ url: session.url })
  } catch (err) {
    Sentry.captureException(err, { tags: { area: "stripe-passe" } })
    console.error("[stripe/passe] erro:", err)
    return NextResponse.json(
      { error: "Não foi possível abrir o pagamento. Tente de novo em instantes." },
      { status: 500 },
    )
  }
}

/** O preço que já conferiu, por instância da função. Ver `precoDoPasseConfere`. */
let precoConferido: string | null = null

/**
 * O preço da Stripe é o que a tela promete (`PRECO_PASSE_CENTAVOS`)? Preço na
 * Stripe não muda de valor: mudar o do Passe é criar um preço novo e trocar
 * `STRIPE_PRICE_PASSE` no Vercel. Se a troca ficar para trás, a compra cobraria
 * um valor diferente do que a landing e a tela de assinatura mostram, e é isso
 * que esta conferência impede.
 *
 * Só o acerto fica guardado, e pode ficar: valor, moeda e tipo de um preço não
 * mudam depois de criado, e um preço arquivado depois da conferência a própria
 * Stripe recusa ao abrir a sessão. A recusa não fica guardada, para a venda
 * voltar sozinha se o preço arquivado por engano for reativado no painel.
 */
async function precoDoPasseConfere(priceId: string): Promise<boolean> {
  if (precoConferido === priceId) return true
  const preco = await stripe.prices.retrieve(priceId)
  const confere =
    preco.active &&
    preco.currency === "brl" &&
    preco.type === "one_time" &&
    preco.unit_amount === PRECO_PASSE_CENTAVOS
  if (confere) precoConferido = priceId
  return confere
}

/**
 * Fecha as compras do Passe que este aluno deixou abertas. É o que evita pagar
 * duas vezes: quem gera um Pix, fecha a aba e volta depois ganharia um segundo
 * código, e os dois continuariam pagáveis no app do banco.
 *
 * Não impede a compra nova se falhar: o pior caso é o de antes, dois códigos
 * abertos.
 */
async function expirarPassesAbertos(customerId: string): Promise<void> {
  try {
    const abertas = await stripe.checkout.sessions.list({ customer: customerId, status: "open", limit: 20 })
    const doPasse = abertas.data.filter((s) => s.metadata?.produto === PRODUTO_PASSE)
    await Promise.all(doPasse.map((s) => stripe.checkout.sessions.expire(s.id)))
  } catch (err) {
    Sentry.captureException(err, { tags: { area: "stripe-passe" }, extra: { phase: "expirar-abertas" } })
  }
}
