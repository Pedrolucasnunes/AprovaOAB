import type { Resend } from "resend"

export type ContatoDaAudiencia = { id: string; email: string; unsubscribed: boolean }

/**
 * A audiência INTEIRA. Sem `limit` e `after`, o Resend devolve só os 20
 * primeiros. Lança em erro: lista vazia por falha faria quem chama achar que
 * ninguém saiu.
 */
export async function listarContatos(resend: Resend, audienceId: string): Promise<ContatoDaAudiencia[]> {
  const contatos: ContatoDaAudiencia[] = []
  let after: string | undefined
  for (;;) {
    const res = await resend.contacts.list({ audienceId, limit: 100, ...(after ? { after } : {}) })
    if (res.error || !res.data) throw new Error(`Falha ao listar a audiência: ${res.error?.message}`)
    const pagina = res.data.data
    contatos.push(...pagina)
    if (!res.data.has_more || pagina.length === 0) return contatos
    after = pagina[pagina.length - 1].id
  }
}
