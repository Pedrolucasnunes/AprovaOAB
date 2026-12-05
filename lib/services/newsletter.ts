import { Resend } from "resend"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { buildNewsletterHtml, type NewsletterEdicao } from "@/lib/newsletter"
import { logError, logWarning } from "@/lib/logger"
import { listarContatos } from "@/lib/resend-contatos"

// Orquestração da newsletter "Café com OAB" no Resend. Centraliza a lógica usada
// tanto pelas rotas admin (sync/send) quanto pelo cron semanal, pra não duplicar.
// Tudo aqui exige a chave Full access (RESEND_FULL_API_KEY) — audiência/broadcast
// não funcionam com a chave send-only.

const FROM = "Café com OAB <oi@aprovaoab.app.br>"

export type SyncResult = {
  total: number
  criados: number
  jaExistiam: number
  /** Contas que ficaram de fora por nunca terem confirmado o e-mail. */
  naoConfirmados: number
  /** Contatos marcados como `unsubscribed` por causa de `email_optout_at`. */
  descadastrados: number
  erros: number
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Joga os usuários do Supabase Auth na audiência do Resend.
//
// O contacts.create do Resend é idempotente (recriar quem já existe devolve
// sucesso), mas a API cobra um rate limit de ~2 req/s. Chamar create pra TODO
// mundo a cada sync estoura esse limite em massa: as chamadas tomam 429 e usuários
// novos ficam de fora silenciosamente (foi o bug que deixou 9 usuários sem entrar).
//
// Correção: listar quem já está na audiência e só criar quem falta — com pausa
// entre as criações e retry com backoff, pra ninguém ficar de fora sem registro.
//
// Só entra quem CONFIRMOU o e-mail. Conta não confirmada é endereço que ninguém
// provou ser seu: pode ser erro de digitação, de outra pessoa ou de robô. Mandar
// marketing pra ela vira reclamação de spam, e a reputação do domínio é a mesma
// que entrega o código do cadastro e os avisos de cobrança. Quem confirma depois
// entra no sync seguinte. Contato que já estava na audiência antes desta regra
// continua lá: o sync só acrescenta, nunca remove.
//
// Quem saiu pelo link assinado (`users.email_optout_at`) fica marcado como
// `unsubscribed` aqui também: o Broadcast só enxerga a audiência.
export async function syncContactsToAudience(
  apiKey: string,
  audienceId: string,
): Promise<SyncResult> {
  const resend = new Resend(apiKey)

  const existentes = new Map(
    (await listarContatos(resend, audienceId)).map((c) => [c.email.toLowerCase(), c.unsubscribed]),
  )
  const sairam = await idsQueSairam()

  let total = 0
  let criados = 0
  let jaExistiam = 0
  let naoConfirmados = 0
  let descadastrados = 0
  let erros = 0

  const perPage = 1000
  for (let page = 1; ; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage })
    if (error) throw error
    const users = data.users
    if (users.length === 0) break

    for (const u of users) {
      if (!u.email) continue
      if (!u.email_confirmed_at) {
        naoConfirmados++
        continue
      }
      total++
      const saiu = sairam.has(u.id)
      const foraNoResend = existentes.get(u.email.toLowerCase())
      if (foraNoResend !== undefined) {
        jaExistiam++
        if (saiu && !foraNoResend) {
          const res = await resend.contacts.update({ audienceId, email: u.email, unsubscribed: true })
          if (res.error) {
            erros++
            logError(res.error, { area: "newsletter", phase: "sync-optout", userId: u.id })
          } else descadastrados++
          await sleep(600)
        }
        continue
      }

      const fullName = (u.user_metadata?.full_name as string | undefined) ?? ""
      const firstName = fullName.trim().split(/\s+/)[0] || undefined

      let ok = false
      for (let tentativa = 1; tentativa <= 3 && !ok; tentativa++) {
        const res = await resend.contacts.create({
          audienceId,
          email: u.email,
          firstName,
          unsubscribed: saiu,
        })
        if (!res.error) {
          ok = true
          break
        }
        await sleep(1500 * tentativa) // backoff progressivo em 429/erro transitório
      }

      if (ok) {
        criados++
      } else {
        erros++
        logError(new Error("Falha ao criar contato na audiência após retries"), {
          area: "newsletter", phase: "sync-contact", email: u.email,
        })
      }

      await sleep(600) // throttle entre criações reais (~1.5 req/s, abaixo do limite)
    }

    if (users.length < perPage) break
  }

  return { total, criados, jaExistiam, naoConfirmados, descadastrados, erros }
}

async function idsQueSairam(): Promise<Set<string>> {
  const ids = new Set<string>()
  for (let i = 0; ; i += 1000) {
    const { data, error } = await supabaseAdmin
      .from("users")
      .select("id")
      .not("email_optout_at", "is", null)
      .order("id")
      .range(i, i + 999)
    if (error) throw error
    for (const r of data) ids.add(r.id as string)
    if (data.length < 1000) return ids
  }
}

// Leva o descadastro do link assinado para a audiência do Broadcast. Nunca
// lança: o opt-out no banco já vale, e o sync semanal repete a marcação.
export async function descadastrarDaAudiencia(userId: string): Promise<void> {
  const apiKey = process.env.RESEND_FULL_API_KEY
  const audienceId = process.env.RESEND_AUDIENCE_ID
  if (!apiKey || !audienceId) {
    logWarning("Audiência do Resend não configurada", { area: "email-optout", userId })
    return
  }
  try {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId)
    if (error) throw error
    const email = data.user?.email
    if (!email) return
    const res = await new Resend(apiKey).contacts.update({ audienceId, email, unsubscribed: true })
    // `not_found`: a pessoa ainda não está na audiência, e o sync a cria já fora.
    if (res.error && res.error.name !== "not_found") {
      logError(res.error, { area: "email-optout", phase: "audiencia", userId })
    }
  } catch (err) {
    logError(err, { area: "email-optout", phase: "audiencia", userId })
  }
}

// Cria o broadcast da edição como RASCUNHO e devolve o id. Lança em caso de falha.
export async function createNewsletterDraft(
  apiKey: string,
  audienceId: string,
  edicao: NewsletterEdicao,
): Promise<string> {
  const resend = new Resend(apiKey)
  const created = await resend.broadcasts.create({
    audienceId,
    from: FROM,
    subject: edicao.subject,
    name: `Café com OAB #${edicao.numero}`,
    previewText: edicao.preheader,
    // Broadcast oficial sai terça de manhã (ver memória), então fixa "Bom dia"
    // independentemente de quando o rascunho foi gerado pelo cron.
    html: buildNewsletterHtml(edicao, { greeting: "Bom dia" }),
  })
  if (created.error || !created.data) {
    logError(created.error, { area: "newsletter", phase: "broadcast-create" })
    throw new Error("Falha ao criar o broadcast")
  }
  return created.data.id
}

// Dispara um broadcast já criado pra audiência inteira. Lança em caso de falha.
export async function sendBroadcast(apiKey: string, broadcastId: string): Promise<void> {
  const resend = new Resend(apiKey)
  const sent = await resend.broadcasts.send(broadcastId)
  if (sent.error) {
    logError(sent.error, { area: "newsletter", phase: "broadcast-send", broadcastId })
    throw new Error("Falha ao enviar o broadcast")
  }
}
