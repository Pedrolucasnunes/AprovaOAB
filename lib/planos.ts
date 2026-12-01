// Fonte única do preço exibido. Client-safe: sem imports de servidor.
//
// Antes disto o valor estava escrito à mão em quatro lugares (vitrine, FAQ,
// tela do trial e perfil). Preço repetido é preço que diverge — e este vai
// mudar. A parede do limite diário, de propósito, NÃO cita preço nenhum: assim
// ela sobrevive à mudança sem edição.
//
// Isto é a copy, não a cobrança. Quem cobra é a Stripe (`STRIPE_PRICE_PRO`);
// se os dois divergirem, a Stripe está certa e este arquivo está desatualizado.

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
 * ORDEM DELIBERADA: simulado primeiro, questões ilimitadas em terceiro. Era o
 * inverso. Dos 10 depoimentos de `lib/depoimentos.ts`, 4 citam o simulado por
 * nome e 8 elogiam o relatório por matéria ("ver exatamente quais matérias
 * preciso melhorar", "onde eu tô errando", "já tenho um norte"); nenhum
 * menciona volume de questões. E o teto de 10/dia é batido por uma minoria dos
 * usuários free: o que ninguém consome não é o que vende. O primeiro item
 * promete o VEREDITO, não o formato: é o relatório que as pessoas descrevem, o
 * simulado é o veículo.
 */
export const RECURSOS_PRO = [
  "Simulados completos no padrão FGV, com o relatório que mostra se você passaria hoje",
  "Plano dinâmico, que se ajusta aos seus erros",
  "Questões ilimitadas",
  "Revisão dos erros",
] as const
