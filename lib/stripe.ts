import Stripe from "stripe"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { PASSE_VENDA_ATE, PIX_TETO_PRO_CENTAVOS } from "@/lib/planos"

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-04-22.dahlia",
})

// Na SDK 22 os parâmetros do Checkout são apelido de tipo, não namespace: o
// caminho até as opções do mandato é por indexação.
type MandatoPixDoCheckout = NonNullable<
  NonNullable<
    NonNullable<Stripe.Checkout.SessionCreateParams["payment_method_options"]>["pix"]
  >["mandate_options"]
>

/**
 * Mandato do Pix Automático: o que o aluno autoriza no app do banco, até
 * `PIX_TETO_PRO_CENTAVOS` por mês. O valor cobrado (R$ 19) é menor; o teto é só
 * o limite autorizado.
 *
 * Vai a dois lugares, com os mesmos campos:
 * - à ASSINATURA (`PIX_MANDATO_ASSINATURA`), de onde o portal da Stripe tira os
 *   termos quando o aluno troca a forma de pagamento para Pix (inclusive quem
 *   começa o trial sem nenhuma). Sem isto o portal pede o padrão de R$ 400;
 * - ao Checkout (`PIX_MANDATO_CHECKOUT`), para quem assina direto com Pix.
 *
 * Em modo assinatura a Stripe só aceita `amount`, `payment_schedule`,
 * `end_date` e `amount_includes_iof`, e recusa `amount_type`, `currency`,
 * `reference` e `start_date` (medido na API em dez/2026). Por isso o nome que o
 * banco mostra é o da conta Stripe, não um escolhido aqui.
 */
export const PIX_MANDATO_ASSINATURA = {
  amount: PIX_TETO_PRO_CENTAVOS,
  payment_schedule: "monthly",
} as const

export const PIX_MANDATO_CHECKOUT: MandatoPixDoCheckout = { ...PIX_MANDATO_ASSINATURA }

/**
 * O mesmo teto quando o aluno escolhe Pix FORA do Checkout de assinatura (no
 * trial, ou trocando a forma de pagamento), pelo Checkout em modo setup. Esse
 * modo aceita os campos que o de assinatura recusa, então aqui o banco mostra
 * "AprovaOAB Pro".
 *
 * O portal da Stripe não entra nesse caminho: ele cria o mandato com o teto
 * padrão de R$ 400 e ignora o da assinatura (medido em dez/2026). Por isso o
 * portal fica só com cartão, numa configuração de formas de pagamento própria.
 */
export const PIX_MANDATO_SETUP: MandatoPixDoCheckout = {
  ...PIX_MANDATO_ASSINATURA,
  amount_type: "maximum",
  currency: "brl",
  reference: "AprovaOAB Pro",
}

/** Id de um campo da Stripe que pode vir expandido ou não. */
export function idDe(campo: string | { id: string } | null | undefined): string | null {
  if (!campo) return null
  return typeof campo === "string" ? campo : campo.id
}

/**
 * Assinatura que gerou a fatura. Desde a versão 2025-03-31 da API o campo mora
 * em `parent.subscription_details`; antes era `invoice.subscription`. As duas
 * formas são lidas porque o payload do WEBHOOK vem na versão da API do
 * endpoint, não na fixada acima. Com um endpoint antigo, ler só a forma nova
 * devolveria null e o aviso de cobrança recusada sumiria sem erro nenhum.
 */
export function assinaturaDaFatura(invoice: Stripe.Invoice): string | null {
  const formaAntiga = (invoice as unknown as { subscription?: string | { id: string } | null }).subscription
  return idDe(invoice.parent?.subscription_details?.subscription) ?? idDe(formaAntiga)
}

export const STRIPE_PRICES = {
  pro: process.env.STRIPE_PRICE_PRO?.trim() ?? "",
  aprovacao: process.env.STRIPE_PRICE_APROVACAO?.trim() ?? "",
} as const

/**
 * Preço avulso (pagamento único) do Passe 48º. Fica fora de `STRIPE_PRICES`
 * porque não é plano de assinatura: `planoFromPriceId` nunca pode reconhecê-lo.
 */
export const STRIPE_PRICE_PASSE = process.env.STRIPE_PRICE_PASSE?.trim() ?? ""

/** Marca, no metadata da sessão e do pagamento, que a compra é o Passe. */
export const PRODUTO_PASSE = "passe"

/**
 * `expires_at` da sessão de compra do Passe: vence no fim da venda, para
 * ninguém pagar um Pix dias depois de o Passe sair de venda. A Stripe aceita de
 * 30 min a 24 h a partir da criação, então quem abre a compra em cima da hora
 * ainda tem meia hora para pagar, e o webhook libera mesmo depois do fim.
 */
export function expiracaoDaSessaoDoPasse(agora: number = Date.now()): number {
  const agoraS = Math.floor(agora / 1000)
  const minimo = agoraS + 31 * 60
  const maximo = agoraS + 24 * 60 * 60 - 60
  const fimDaVenda = Math.floor(PASSE_VENDA_ATE.getTime() / 1000)
  return Math.min(maximo, Math.max(minimo, fimDaVenda))
}

export type Plano = "free" | "pro" | "aprovacao"

export function planoFromPriceId(priceId: string): "pro" | "aprovacao" | null {
  if (priceId === STRIPE_PRICES.pro) return "pro"
  if (priceId === STRIPE_PRICES.aprovacao) return "aprovacao"
  return null
}

export async function ensureStripeCustomer(
  userId: string,
  email: string | null | undefined,
  savedCustomerId: string | null | undefined,
): Promise<string> {
  if (savedCustomerId) {
    try {
      const c = await stripe.customers.retrieve(savedCustomerId)
      if (!c.deleted) return savedCustomerId
    } catch (err) {
      const isMissing =
        err instanceof Stripe.errors.StripeInvalidRequestError &&
        err.code === "resource_missing"
      if (!isMissing) throw err
    }
  }

  const customer = await stripe.customers.create({
    email: email ?? undefined,
    metadata: { supabase_user_id: userId },
  })

  await supabaseAdmin
    .from("users")
    .update({ stripe_customer_id: customer.id })
    .eq("id", userId)

  return customer.id
}
