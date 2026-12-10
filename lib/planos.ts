// Fonte única do preço exibido. Client-safe: sem imports de servidor.
//
// Antes disto o valor estava escrito à mão em quatro lugares (vitrine, FAQ,
// tela do trial e perfil). Preço repetido é preço que diverge — e este vai
// mudar. A parede do limite diário, de propósito, NÃO cita preço nenhum: assim
// ela sobrevive à mudança sem edição.
//
// Isto é a copy, não a cobrança. Quem cobra é a Stripe (`STRIPE_PRICE_PRO`);
// se os dois divergirem, a Stripe está certa e este arquivo está desatualizado.

import { TZ_BRASIL, parseDbDate } from "@/lib/datas"

export const PRECO_PRO_CENTAVOS = 1900

/** "R$ 19" quando não há centavos, "R$ 19,90" quando há. */
export function formatarBRL(centavos: number): string {
  const reais = Math.floor(centavos / 100)
  const resto = centavos % 100
  return resto === 0
    ? `R$ ${reais}`
    : `R$ ${reais},${String(resto).padStart(2, "0")}`
}

export const PRECO_PRO = formatarBRL(PRECO_PRO_CENTAVOS)

/**
 * Preço anterior riscado. `null` porque **R$ 29 nunca foi cobrado de ninguém**
 * — era preço de tabela, e exibi-lo riscado ao lado de R$ 19 é âncora
 * inventada, não desconto. Se um dia houver aumento real, o valor antigo entra
 * aqui junto com `PROMOCAO_ATE`.
 */
export const PRECO_PRO_ANTERIOR: string | null = null

/**
 * Até quando vale a promoção, em texto exibível. `null` = não há promoção
 * declarada. Promoção sem data de fim é promessa que não se pode cobrar, e era
 * o que a vitrine dizia ("Preço promocional de lançamento", sem prazo).
 */
export const PROMOCAO_ATE: string | null = null

/**
 * Teto do Pix Automático do Pro: o valor que o app do banco mostra quando o
 * aluno autoriza o débito, e acima do qual nenhuma cobrança passa. Não é o
 * preço. Sem ele a Stripe autoriza R$ 400 por padrão, o que assusta na tela
 * do banco.
 *
 * R$ 29 deixa folga para um reajuste do Pro sem pedir autorização nova a
 * ninguém. Um preço ACIMA do teto faz a renovação de quem paga com Pix falhar,
 * então subir o Pro além disso exige um mandato novo de cada assinante (ver
 * CLAUDE.md, seção Stripe). Mora aqui, e não em `lib/stripe.ts`, porque a
 * página de assinatura mostra o teto ao aluno.
 */
export const PIX_TETO_PRO_CENTAVOS = 2900

/**
 * O que o Pro inclui, na ordem da vitrine. Mesma lista na landing e na página
 * de assinatura dentro do app.
 *
 * SÓ ENTRA O QUE O PAGO LIBERA, e hoje são duas coisas: simulados além do
 * grátis e questões sem o teto diário. O plano de estudos e a correção dos erros
 * o Grátis também tem; já estiveram nesta lista como se fossem pagos.
 *
 * ORDEM DELIBERADA: simulado primeiro, questões ilimitadas depois. Era o
 * inverso. Dos 10 depoimentos de `lib/depoimentos.ts`, 4 citam o simulado por
 * nome e 8 elogiam o relatório por matéria ("ver exatamente quais matérias
 * preciso melhorar", "onde eu tô errando", "já tenho um norte"); nenhum
 * menciona volume de questões. E o teto de 10/dia é batido por uma minoria dos
 * usuários free: o que ninguém consome não é o que vende. O primeiro item
 * promete o VEREDITO, não o formato: é o relatório que as pessoas descrevem, o
 * simulado é o veículo.
 */
export const RECURSOS_PRO = [
  "Quantos simulados quiser, no padrão FGV, com o relatório que mostra se você passaria hoje",
  "Questões ilimitadas, sem o limite de 10 por dia",
] as const

// ---------------------------------------------------------------------------
// Passe 48º: tudo o que o Pro dá, até uma data fixa, com um pagamento só.
//
// Não é assinatura: não renova, não tem forma de pagamento salva, e o `plano`
// do aluno continua "free". Quem dá o acesso é `users.acesso_ate`, que o
// webhook grava quando o pagamento é confirmado. O gatilho do limite diário no
// banco lê a mesma coluna (migration 20261203). Quando a data passa, o acesso
// acaba sozinho, sem cron e sem evento.
// ---------------------------------------------------------------------------

export const PASSE_NOME = "Passe 48º"

/**
 * O valor exibido. Quem cobra é `STRIPE_PRICE_PASSE`, e a rota de compra
 * recusa a venda se o preço da Stripe não for este valor: preço na Stripe não
 * muda de valor, então mudar aqui é criar um preço novo no painel e trocar o
 * env no Vercel. Sem a conferência, esquecer a troca cobraria um valor
 * diferente do que a tela promete.
 */
export const PRECO_PASSE_CENTAVOS = 4700
export const PRECO_PASSE = formatarBRL(PRECO_PASSE_CENTAVOS)

/**
 * Fim da VENDA: 09/01/2027, 23:59:59 em Brasília. Até lá o Passe é a única
 * oferta paga (ver `proAVenda`). Depois, o Passe some da landing, das paredes
 * e da tela de assinatura, o Pro mensal volta a ser a oferta e a rota de
 * compra do Passe recusa. Para estender ou encurtar a venda, mude só esta data
 * (e faça o deploy): todas as telas e as rotas leem daqui.
 *
 * A landing é pré-renderizada e se refaz de hora em hora (`revalidate` em
 * app/page.tsx), então ela pode mostrar o Passe por até uma hora depois do
 * fim. A rota de compra decide na hora e é quem vale.
 */
export const PASSE_VENDA_ATE = new Date("2027-01-09T23:59:59-03:00")

/**
 * Fim do ACESSO de quem comprou: 31/01/2027, 23:59:59 em Brasília. Vai para
 * `users.acesso_ate` no pagamento; mudar esta data não mexe em quem já comprou.
 */
export const PASSE_ACESSO_ATE = new Date("2027-01-31T23:59:59-03:00")

/** O Passe ainda está à venda? */
export function passeAVenda(agora: Date = new Date()): boolean {
  return agora.getTime() <= PASSE_VENDA_ATE.getTime()
}

/**
 * O Pro mensal está à venda? Só depois da venda do Passe. Enquanto ela dura, o
 * Passe é a única oferta paga (decisão de dez/2026): o Pro e o teste grátis
 * dele, que vira o Pro mensal, não aparecem na landing, nas paredes, no perfil
 * nem na tela de assinatura, e `/api/stripe/checkout` não abre assinatura nova.
 *
 * Quem já assina segue igual: perfil, portal e troca de forma de pagamento não
 * passam por aqui. O mesmo vale para quem já estava no teste.
 */
export function proAVenda(agora: Date = new Date()): boolean {
  return !passeAVenda(agora)
}

/** `acesso_ate` do banco ainda no futuro. Nulo, vazio ou inválido não libera. */
export function passeAtivo(acessoAte: string | null | undefined, agora: Date = new Date()): boolean {
  if (!acessoAte) return false
  const fim = parseDbDate(acessoAte).getTime()
  return Number.isFinite(fim) && fim > agora.getTime()
}

/**
 * O plano para decidir ACESSO: quem está com o Passe no prazo conta como Pro.
 * É o que os gates usam (`requireUser`, as telas). Não serve para cobrança nem
 * para mostrar o plano: para isso vale o `plano` do banco, e o Passe aparece
 * pelo `acesso_ate`.
 */
export function planoDeAcesso<P extends "free" | "pro" | "aprovacao">(
  plano: P | null | undefined,
  acessoAte: string | null | undefined,
  agora: Date = new Date(),
): P | "pro" | "free" {
  if (plano && plano !== "free") return plano
  return passeAtivo(acessoAte, agora) ? "pro" : "free"
}

/**
 * Onde o aluno está em relação ao Passe. Mesma regra na rota de compra (que
 * decide) e na tela de assinatura (que só mostra):
 *
 * - `tem_passe`: já comprou, e o prazo não acabou;
 * - `livre`: no grátis, pode comprar;
 * - `em_teste`: no teste grátis do Pro, pode comprar. O teste é encerrado na
 *   hora em que o pagamento do Passe é confirmado, para o Pro não cobrar depois;
 * - `assinatura_acabando`: cancelou o Pro e o período pago está no fim, pode
 *   comprar. A assinatura acaba sozinha, sem nova cobrança;
 * - `assina`: assinatura que renova (ou em atraso, ou Pro dado à mão), não
 *   pode: "você já tem acesso".
 */
export type SituacaoDoPasse = "tem_passe" | "livre" | "em_teste" | "assinatura_acabando" | "assina"

export function situacaoDoPasse(
  u: {
    plano: string | null | undefined
    subscription_status: string | null | undefined
    cancel_at_period_end: boolean | null | undefined
    acesso_ate: string | null | undefined
  },
  agora: Date = new Date(),
): SituacaoDoPasse {
  if (passeAtivo(u.acesso_ate, agora)) return "tem_passe"
  if (!u.plano || u.plano === "free") return "livre"
  if (u.subscription_status === "trialing") return "em_teste"
  if (u.subscription_status === "active" && u.cancel_at_period_end) return "assinatura_acabando"
  return "assina"
}

export function podeComprarPasse(situacao: SituacaoDoPasse): boolean {
  return situacao === "livre" || situacao === "em_teste" || situacao === "assinatura_acabando"
}

/** "31 de janeiro de 2027", no fuso de Brasília. */
export function dataPorExtenso(d: Date, comAno = true): string {
  return d.toLocaleDateString("pt-BR", {
    timeZone: TZ_BRASIL,
    day: "numeric",
    month: "long",
    ...(comAno ? { year: "numeric" } : {}),
  })
}

/** "31 de janeiro de 2027": até quando vai o acesso de quem comprar agora. */
export const PASSE_ACESSO_ATE_TEXTO = dataPorExtenso(PASSE_ACESSO_ATE)

/** "9 de janeiro": até quando dá para comprar. */
export const PASSE_VENDA_ATE_TEXTO = dataPorExtenso(PASSE_VENDA_ATE, false)
