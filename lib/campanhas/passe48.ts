// Campanha de e-mail do Passe 48º: textos, links e quem fica de fora.
//
// Puro, sem I/O: quem lê o banco, envia e registra é
// `scripts/campanha-passe48.mjs`.

import { APP_URL } from "@/lib/app-url"
import { TZ_BRASIL, ymdBrasil } from "@/lib/datas"
import { EDITAIS, diasEntreYmd } from "@/lib/editais"
import { buildAvisoHtml, type BlocoDeEmail } from "@/lib/email-layout"
import {
  PASSE_ACESSO_ATE,
  PASSE_NOME,
  PASSE_VENDA_ATE,
  PASSE_VENDA_ATE_TEXTO,
  PRECO_PASSE,
  dataPorExtenso,
  passeAtivo,
} from "@/lib/planos"

export const CAMPANHA = "passe48"
export const PECAS = ["lancamento", "lembrete1", "ultimos-dias"] as const
export type Peca = (typeof PECAS)[number]

export function ehPeca(v: unknown): v is Peca {
  return (PECAS as readonly unknown[]).includes(v)
}

/**
 * Só o `lembrete1` tem duas versões. `simulado` convida para o simulado grátis
 * (1 por conta) e deixa o Passe como o passo seguinte; `padrao` é o texto que
 * leva direto ao Passe, e é o das outras peças.
 */
export type Variante = "padrao" | "simulado"

/** Quem já usou o simulado grátis não tem o que fazer nele: recebe a versão padrão. */
export function varianteDaPeca(peca: Peca, conta: ContaDaCampanha): Variante {
  if (peca !== "lembrete1") return "padrao"
  return conta.linha?.simulado_gratis_id ? "padrao" : "simulado"
}

export function linkDaPeca(peca: Peca, variante: Variante = "padrao"): string {
  const simulado = peca === "lembrete1" && variante === "simulado"
  const utm = new URLSearchParams({
    utm_source: "email",
    utm_medium: "email",
    utm_campaign: CAMPANHA,
    utm_content: simulado ? "lembrete1-simulado" : peca,
  })
  return `${APP_URL}${simulado ? "/dashboard/simulados" : "/dashboard/assinar"}?${utm}`
}

function dataDaProva(): string {
  const edital = EDITAIS.find((e) => e.numero === 48)
  if (!edital) throw new Error("Edital do 48º não está em lib/editais.ts")
  return edital.dataPrimeiraFase
}

export function diasAteAProva(agora: Date = new Date()): number {
  return diasEntreYmd(ymdBrasil(agora), dataDaProva())
}

type Texto = {
  assunto: string
  preheader: string
  titulo: string
  blocos: BlocoDeEmail[]
  destaque: string
  rodape: string
  /** Texto do botão; sem ele, "Ver o Passe 48º". */
  botao?: string
}

/**
 * Os textos têm "sábado", "domingo" e "1º de fevereiro" por extenso. Se as
 * datas mudarem em `lib/planos.ts` ou no edital, nada sai até o texto mudar.
 */
export function conferirDatas(
  vendaAte: Date = PASSE_VENDA_ATE,
  acessoAte: Date = PASSE_ACESSO_ATE,
  prova: string = dataDaProva(),
): void {
  const diaDaSemana = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: TZ_BRASIL, weekday: "long" })
  const meioDiaDaProva = new Date(`${prova}T12:00:00-03:00`)
  const depoisDoAcesso = dataPorExtenso(new Date(acessoAte.getTime() + 24 * 3600 * 1000), false)
  const batem =
    diaDaSemana(vendaAte) === "sábado" &&
    diaDaSemana(meioDiaDaProva) === "domingo" &&
    ymdBrasil(new Date(meioDiaDaProva.getTime() - 24 * 3600 * 1000)) === ymdBrasil(vendaAte) &&
    /^1º? de fevereiro$/.test(depoisDoAcesso)
  if (!batem) throw new Error("As datas da venda, do acesso ou da prova mudaram: revise os textos da campanha")
}

function textoDaPeca(peca: Peca, agora: Date, variante: Variante = "padrao"): Texto {
  conferirDatas()
  // Meio-dia de Brasília, para o dia não virar no fuso.
  const prova = dataPorExtenso(new Date(`${dataDaProva()}T12:00:00-03:00`), false)

  const acessoAte = dataPorExtenso(PASSE_ACESSO_ATE, false)

  if (peca === "lancamento") {
    return {
      assunto: `${PASSE_NOME}: o AprovaOAB inteiro até a prova, por ${PRECO_PASSE}`,
      preheader: `Um pagamento só, sem assinatura. À venda até ${PASSE_VENDA_ATE_TEXTO}.`,
      titulo: `O ${PASSE_NOME} está à venda`,
      blocos: [
        `A 1ª fase do 48º Exame é no domingo, ${prova}. Para quem quer usar tudo o que o AprovaOAB tem até lá, agora existe o ${PASSE_NOME}.`,
        `Com ele, até ${acessoAte}, você tem:`,
        {
          lista: [
            "simulados completos no padrão FGV, com 80 questões e o relatório que mostra em quais matérias você está perdendo ponto;",
            "questões sem o limite de 10 por dia;",
            "o treino que se ajusta aos seus erros e a revisão do que você errou.",
          ],
        },
      ],
      destaque: `${PRECO_PASSE}, pagos uma vez, no Pix ou no cartão. Não é assinatura: não renova e não cobra de novo. Em 1º de fevereiro sua conta volta ao plano grátis, com todo o seu progresso salvo.`,
      rodape: `O Passe fica à venda até ${PASSE_VENDA_ATE_TEXTO}. Se o plano grátis está dando conta da sua preparação, siga nele: você continua com 10 questões por dia, inclusive no treino.`,
    }
  }

  if (peca === "lembrete1") {
    const dias = diasAteAProva(agora)
    const destaquePasse = `O ${PASSE_NOME} libera os simulados completos de 80 questões, com o relatório por matéria, e as questões sem o limite de 10 por dia, até ${acessoAte}. ${PRECO_PASSE}, uma vez só, no Pix ou no cartão, sem renovação.`

    if (variante === "simulado") {
      return {
        assunto: `Faltam ${dias} dias: seu simulado completo é grátis`,
        preheader: "80 questões e o relatório que mostra se você passaria hoje.",
        titulo: `${dias} dias para a 1ª fase`,
        blocos: [
          `A 1ª fase do 48º Exame é em ${prova}, daqui a ${dias} dias. Com esse prazo, o jeito mais rápido de saber onde gastar o tempo é medir o seu nível hoje.`,
          "Quem tem conta no plano grátis tem um simulado completo de graça: 80 questões em 5 horas, com a estrutura e o peso de matéria da FGV, e o relatório que mostra se você passaria e em quais matérias perde ponto. É um por conta, e o cronômetro de 5 horas começa quando você abre a prova e não para.",
          `Depois do resultado, o próximo passo é o ${PASSE_NOME}.`,
        ],
        destaque: destaquePasse,
        rodape: `A venda do ${PASSE_NOME} vai até ${PASSE_VENDA_ATE_TEXTO}. Se o simulado grátis e as 10 questões por dia derem conta da sua preparação, siga neles.`,
        botao: "Fazer meu simulado grátis",
      }
    }

    return {
      assunto: `Faltam ${dias} dias para a 1ª fase`,
      preheader: `Com ${dias} dias, o tempo rende mais onde você perde ponto.`,
      titulo: `${dias} dias para a 1ª fase`,
      blocos: [
        `A 1ª fase do 48º Exame é em ${prova}, daqui a ${dias} dias. Com esse prazo, o tempo rende mais nas matérias em que você perde ponto. O treino do AprovaOAB já dá prioridade às suas matérias mais fracas e é grátis, dentro das 10 questões por dia.`,
      ],
      destaque: destaquePasse,
      rodape: `A venda vai até ${PASSE_VENDA_ATE_TEXTO}. Se você está no ritmo com o plano grátis, continue nele.`,
    }
  }

  // "Sábado" e "domingo" valem para 09 e 10/01/2027.
  return {
    assunto: `A venda do ${PASSE_NOME} fecha no sábado`,
    preheader: "A prova é domingo. Ainda dá tempo de um simulado completo.",
    titulo: `A venda fecha no sábado, ${PASSE_VENDA_ATE_TEXTO}`,
    blocos: [
      `A 1ª fase é no domingo, ${prova}, e a venda do ${PASSE_NOME} fecha um dia antes, no sábado, às 23h59.`,
      "Se você quer fazer um simulado completo antes da prova, ainda dá tempo. O relatório mostra quais matérias merecem a última revisão nestes dias.",
    ],
    destaque: `${PRECO_PASSE}, uma vez só, no Pix ou no cartão. O acesso vai até ${acessoAte} e não renova.`,
    rodape:
      "Uma conta honesta: o simulado tem 80 questões, e a prova dá 5 horas para elas. Se a sua semana não tem esse tempo livre, o plano grátis dá conta da revisão, com 10 questões por dia. De qualquer jeito, boa prova!",
  }
}

// O nome é texto livre do cadastro: entra no HTML escapado.
function escapar(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

export function montarEmail(
  peca: Peca,
  o: { primeiroNome: string | null; descadastroUrl: string; agora?: Date; variante?: Variante },
): { assunto: string; html: string; texto: string } {
  const variante = o.variante ?? "padrao"
  const t = textoDaPeca(peca, o.agora ?? new Date(), variante)
  const link = linkDaPeca(peca, variante)
  const ctaLabel = t.botao ?? `Ver o ${PASSE_NOME}`
  // Na versão do simulado, o Passe segue disponível, discreto, para a mesma página do botão da versão padrão.
  const passe =
    peca === "lembrete1" && variante === "simulado"
      ? { url: linkDaPeca(peca, "padrao"), label: `ou conheça o ${PASSE_NOME}` }
      : null
  const saudacao = o.primeiroNome ? `Olá, ${o.primeiroNome}!` : "Olá!"

  const html = buildAvisoHtml({
    titulo: t.titulo,
    corTitulo: "#1f2937",
    greeting: escapar(saudacao),
    paragrafos: t.blocos,
    destaque: t.destaque,
    ctaUrl: link.replace(/&/g, "&amp;"),
    ctaLabel,
    rodape: t.rodape,
    preheader: t.preheader,
    descadastroUrl: o.descadastroUrl,
    ...(passe ? { linkSecundario: { url: passe.url.replace(/&/g, "&amp;"), label: passe.label } } : {}),
  })

  const texto = [
    saudacao,
    ...t.blocos.map((b) => (typeof b === "string" ? b : b.lista.map((i) => `- ${i}`).join("\n"))),
    t.destaque,
    `${ctaLabel}: ${link}`,
    ...(passe ? [`${passe.label}: ${passe.url}`] : []),
    t.rodape,
    "Time AprovaOAB",
    `Você recebe este e-mail porque tem conta no AprovaOAB. Para não receber mais e-mails como este: ${o.descadastroUrl}`,
  ].join("\n\n")

  return { assunto: t.assunto, html, texto }
}

export type ContaDaCampanha = {
  id: string
  email: string | null | undefined
  confirmado: boolean
  /** Linha de `public.users`; `null` é conta órfã. */
  linha: {
    role: string | null
    plano: string | null
    acesso_ate: string | null
    email_optout_at: string | null
    /** Marca do simulado grátis (`users.simulado_gratis_id`); preenchida = já usou. */
    simulado_gratis_id: string | null
  } | null
}

export type MotivoDeFora =
  | "sem_email"
  | "nao_confirmado"
  | "sem_linha"
  | "admin"
  | "bloqueada"
  | "optout"
  | "saiu_newsletter"
  | "teste"
  | "passe_ativo"
  | "pro_ativo"

/**
 * `padroes` são linhas da lista de exclusão: um id, um e-mail ou um trecho com
 * `*` (ex.: `*@exemplo.com`). Vale para o endereço inteiro, sem diferenciar
 * maiúsculas.
 */
export function naListaDeExclusao(conta: { id: string; email: string }, padroes: string[]): boolean {
  const email = conta.email.toLowerCase()
  return padroes.some((bruto) => {
    const p = bruto.trim().toLowerCase()
    if (!p || p.startsWith("#")) return false
    if (p === conta.id.toLowerCase()) return true
    const regex = p
      .split("*")
      .map((parte) => parte.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*")
    return new RegExp(`^${regex}$`).test(email)
  })
}

/** Por que a conta não recebe, ou `null` se recebe. A ordem é a da contagem. */
export function motivoDeFora(
  conta: ContaDaCampanha,
  contexto: { saiuDaNewsletter: Set<string>; exclusao: string[]; agora?: Date },
): MotivoDeFora | null {
  const { email, linha } = conta
  if (!email) return "sem_email"
  if (!conta.confirmado) return "nao_confirmado"
  if (!linha) return "sem_linha"
  if (linha.role === "admin") return "admin"
  if (linha.role === "blocked") return "bloqueada"
  if (linha.email_optout_at) return "optout"
  if (contexto.saiuDaNewsletter.has(email.toLowerCase())) return "saiu_newsletter"
  if (naListaDeExclusao({ id: conta.id, email }, contexto.exclusao)) return "teste"
  if (passeAtivo(linha.acesso_ate, contexto.agora)) return "passe_ativo"
  if (linha.plano && linha.plano !== "free") return "pro_ativo"
  return null
}
