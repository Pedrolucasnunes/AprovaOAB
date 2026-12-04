// Status da assinatura na Stripe → o que acontece com o acesso. Pura, sem
// imports de servidor: dá para ler a tabela inteira de uma vez e testar sem
// Stripe nem banco. Quem aplica no banco é `lib/services/assinatura.ts`.
//
// "Processando" não é status de assinatura, e é por isso que ninguém perde
// acesso com um Pix dentro do prazo:
//   - na RENOVAÇÃO, a assinatura segue `active` enquanto o débito processa; só
//     uma falha a leva a `past_due`, que é carência e mantém o Pro;
//   - na PRIMEIRA cobrança, a assinatura nasce `incomplete` até o Pix ser pago,
//     e `incomplete` não libera nem corta nada.

export type StatusDaAssinatura =
  | "active"
  | "canceled"
  | "incomplete"
  | "incomplete_expired"
  | "past_due"
  | "paused"
  | "trialing"
  | "unpaid"

export type DecisaoDeAcesso =
  | { tipo: "liberar"; status: "active" | "trialing" }
  /** Cobrança falhou e a Stripe vai tentar de novo: o Pro continua. */
  | { tipo: "carencia" }
  | {
      tipo: "cortar"
      /** `unpaid` e `paused` ainda podem voltar a `active` na mesma assinatura. */
      manterAssinatura: boolean
      /** Só quem perdeu o acesso por PAGAMENTO recebe o aviso de fim. */
      avisar: boolean
    }
  | { tipo: "nada" }

export function decidirAcesso(sub: {
  status: StatusDaAssinatura
  cancellation_details?: { reason?: string | null } | null
}): DecisaoDeAcesso {
  switch (sub.status) {
    case "active":
    case "trialing":
      return { tipo: "liberar", status: sub.status }
    case "past_due":
      return { tipo: "carencia" }
    case "unpaid":
      // Retentativas esgotadas com a config "marcar como não paga". É, por
      // definição, perda por pagamento.
      return { tipo: "cortar", manterAssinatura: true, avisar: true }
    case "paused":
      // Só acontece com trial configurado para pausar. O nosso cancela, mas se
      // alguém trocar no painel, pausada não pode seguir com o Pro.
      return { tipo: "cortar", manterAssinatura: true, avisar: false }
    case "canceled":
      // Cobre quem pediu para cancelar e quem teve a assinatura encerrada pela
      // Stripe ao esgotar as tentativas. Só o segundo recebe aviso: a Stripe
      // carimba `payment_failed` quando é ela quem cancela (verificado em
      // produção, ago/2026).
      return {
        tipo: "cortar",
        manterAssinatura: false,
        avisar: sub.cancellation_details?.reason === "payment_failed",
      }
    case "incomplete_expired":
      // Primeira cobrança nunca paga (Pix que expirou). Nunca teve acesso.
      return { tipo: "cortar", manterAssinatura: false, avisar: false }
    case "incomplete":
    default:
      // Primeira cobrança ainda em aberto, inclusive Pix gerado e não pago.
      return { tipo: "nada" }
  }
}
