// Envio da campanha de e-mail do Passe 48º.
//
//   node scripts/campanha-passe48.mjs --simular --peca lancamento
//   node scripts/campanha-passe48.mjs --teste   --peca lancamento
//   node scripts/campanha-passe48.mjs --enviar  --peca lancamento --confirmo <total> [--max 70]
//   ... --retomar   junto do --enviar: tenta de novo quem ficou `reservado` ou
//                   `falhou` há menos de 23 h (coberto pela chave de idempotência)
//   --teste ... --variante padrao|simulado   só no lembrete1 (padrão do teste: simulado)
//
// O lembrete1 tem duas versões, escolhidas por conta na hora do envio: quem já
// usou o simulado grátis (`users.simulado_gratis_id`) recebe a padrão, o resto
// recebe a do simulado. A simulação mostra quantos de cada.
//
// TODOS os modos leem a produção (service role e chave completa do Resend),
// inclusive o --simular: só rodar com o OK do Pedro.
//
// Cota do Resend grátis: 100 por dia, contando os e-mails da conta, e o dia
// vira às 21h de Brasília. O lembrete1 muda de assunto a cada dia: retomar
// depois da meia-noite pode voltar 409, que fica "falhou" sem duplicar.
//
// --simular só lê. --teste manda UM e-mail, para CAMPANHA_EMAIL_TESTE, e não
// registra. --enviar exige o total que a simulação mostrou: se a base mudou,
// recusa. A tabela é a de supabase/migrations/20261207_email_campanha_envios.sql.
//
// .campanha-excluir.txt (fora do git): contas de teste, uma por linha (id,
// e-mail ou trecho com *). O --enviar exige o arquivo, mesmo vazio.
//
// Nunca imprime e-mail nem nome: só contagens e ids.
import { createClient } from "@supabase/supabase-js"
import { Resend } from "resend"
import { createJiti } from "jiti"
import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const SITE = "https://www.aprovaoab.app.br"
const FROM = "AprovaOAB <oi@aprovaoab.app.br>"
const INTERVALO_MS = 600
// Respostas que garantem que o e-mail NÃO saiu: a reserva é desfeita.
const NAO_SAIU = ["daily_quota_exceeded", "monthly_quota_exceeded", "rate_limit_exceeded"]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function lerEnv() {
  for (const linha of readFileSync(resolve(raiz, ".env.local"), "utf8").split("\n")) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "").trim()
  }
}

function exigir(nome) {
  const v = process.env[nome]
  if (!v) throw new Error(`Falta ${nome} no .env.local`)
  return v
}

function lerArgs(argv) {
  const valor = (flag) => {
    const i = argv.indexOf(flag)
    return i >= 0 ? argv[i + 1] : undefined
  }
  const modos = ["--simular", "--teste", "--enviar"].filter((m) => argv.includes(m))
  if (modos.length !== 1) throw new Error("Escolha um modo: --simular, --teste ou --enviar")
  return {
    modo: modos[0].slice(2),
    peca: valor("--peca"),
    confirmo: valor("--confirmo"),
    max: valor("--max") === undefined ? 70 : Number(valor("--max")),
    retomar: argv.includes("--retomar"),
    variante: valor("--variante"),
  }
}

async function paginar(consulta) {
  const linhas = []
  for (let i = 0; ; i += 1000) {
    const { data, error } = await consulta().range(i, i + 999)
    if (error) throw error
    linhas.push(...data)
    if (data.length < 1000) return linhas
  }
}

const primeiroNome = (u) =>
  String(u.user_metadata?.full_name ?? "").trim().split(/\s+/)[0] || null

async function main() {
  const args = lerArgs(process.argv.slice(2))
  lerEnv()
  if ((process.env.NEXT_PUBLIC_APP_URL ?? "").trim() !== SITE) {
    throw new Error(`NEXT_PUBLIC_APP_URL precisa ser ${SITE}, senão os links saem errados`)
  }

  // Depois do .env.local: lib/app-url.ts lê a variável na importação.
  const jiti = createJiti(import.meta.url, { alias: { "@": raiz } })
  const campanha = await jiti.import(resolve(raiz, "lib/campanhas/passe48.ts"))
  const { passeAVenda } = await jiti.import(resolve(raiz, "lib/planos.ts"))
  const { urlDescadastro } = await jiti.import(resolve(raiz, "lib/email-optout.ts"))
  const { listarContatos } = await jiti.import(resolve(raiz, "lib/resend-contatos.ts"))

  if (!campanha.ehPeca(args.peca)) throw new Error(`--peca tem que ser: ${campanha.PECAS.join(", ")}`)
  if (!passeAVenda()) throw new Error("A venda do Passe acabou: nada a enviar")
  if (!Number.isInteger(args.max) || args.max < 1) throw new Error("--max tem que ser um inteiro positivo")

  const db = createClient(exigir("NEXT_PUBLIC_SUPABASE_URL"), exigir("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  })

  const contas = []
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw error
    contas.push(...data.users)
    if (data.users.length < 1000) break
  }
  const linhas = new Map(
    (
      await paginar(() =>
        db.from("users").select("id, role, plano, acesso_ate, email_optout_at, simulado_gratis_id").order("id"),
      )
    ).map((l) => [l.id, l]),
  )
  const contatos = await listarContatos(
    new Resend(exigir("RESEND_FULL_API_KEY")),
    exigir("RESEND_AUDIENCE_ID"),
  )
  const saiuDaNewsletter = new Set(contatos.filter((c) => c.unsubscribed).map((c) => c.email.toLowerCase()))

  const caminhoExclusao = resolve(raiz, ".campanha-excluir.txt")
  const temExclusao = existsSync(caminhoExclusao)
  const exclusao = temExclusao ? readFileSync(caminhoExclusao, "utf8").split(/\r?\n/) : []

  const fora = {}
  const recebem = []
  for (const u of contas) {
    const conta = {
      id: u.id,
      email: u.email,
      confirmado: Boolean(u.email_confirmed_at),
      linha: linhas.get(u.id) ?? null,
    }
    const motivo = campanha.motivoDeFora(conta, { saiuDaNewsletter, exclusao })
    if (motivo) fora[motivo] = (fora[motivo] ?? 0) + 1
    else recebem.push({ id: u.id, email: u.email, nome: primeiroNome(u), variante: campanha.varianteDaPeca(args.peca, conta) })
  }

  const resend = new Resend(exigir("RESEND_API_KEY"))
  const montar = (p) => {
    const descadastro = urlDescadastro(p.id)
    const email = campanha.montarEmail(args.peca, {
      primeiroNome: p.nome,
      descadastroUrl: descadastro,
      variante: p.variante,
    })
    return {
      from: FROM,
      to: p.email,
      subject: email.assunto,
      html: email.html,
      text: email.texto,
      headers: {
        "List-Unsubscribe": `<${descadastro}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
      tags: [
        { name: "campanha", value: campanha.CAMPANHA },
        { name: "peca", value: args.peca },
        { name: "variante", value: p.variante },
      ],
    }
  }

  if (args.modo === "teste") {
    const alvo = exigir("CAMPANHA_EMAIL_TESTE").toLowerCase()
    const u = contas.find((c) => c.email?.toLowerCase() === alvo)
    if (!u) throw new Error("CAMPANHA_EMAIL_TESTE não é de uma conta: sem id não há link de descadastro")
    // O teste mostra a versão do simulado no lembrete, salvo `--variante padrao`.
    const variante = args.variante ?? (args.peca === "lembrete1" ? "simulado" : "padrao")
    if (!["padrao", "simulado"].includes(variante)) throw new Error("--variante tem que ser padrao ou simulado")
    const res = await resend.emails.send(montar({ id: u.id, email: u.email, nome: primeiroNome(u), variante }))
    if (res.error) throw new Error(`Resend: ${res.error.name}`)
    console.log(`Teste de "${args.peca}" enviado (id ${res.data.id}). Nada foi registrado.`)
    return
  }

  let registro = []
  const lido = await db
    .from("email_campanha_envios")
    .select("user_id, status, criado_em, tentado_em")
    .eq("campanha", campanha.CAMPANHA)
    .eq("peca", args.peca)
    .limit(1000)
  if (lido.error) {
    if (args.modo === "enviar") throw new Error("Sem a tabela de registro não há envio. Aplique a migration.")
    console.log("Aviso: não consegui ler o registro (a migration foi aplicada?). Contando como vazio.")
  } else registro = lido.data
  if (registro.length === 1000) throw new Error("Registro com 1000 linhas ou mais: paginar a leitura")

  const registrados = new Map(registro.map((r) => [r.user_id, r]))
  const retomavel = (r) =>
    r.status !== "enviado" && Date.now() - new Date(r.criado_em).getTime() < 23 * 3600 * 1000
  const pendentes = recebem.filter((p) => {
    const r = registrados.get(p.id)
    return !r || (args.retomar && retomavel(r))
  })
  const porStatus = {}
  for (const r of registro) porStatus[r.status] = (porStatus[r.status] ?? 0) + 1

  console.log(`Peça: ${args.peca}`)
  console.log(`Contas no Auth: ${contas.length} | contatos na audiência: ${contatos.length}`)
  console.log("Fora:", fora)
  console.log(`Recebem: ${recebem.length} | já registrados: ${JSON.stringify(porStatus)}`)
  console.log(`Pendentes: ${pendentes.length}`)
  const porVariante = {}
  for (const p of pendentes) porVariante[p.variante] = (porVariante[p.variante] ?? 0) + 1
  console.log("Pendentes por versão:", porVariante)
  if (!temExclusao) console.log("Aviso: sem .campanha-excluir.txt, nenhuma conta de teste foi filtrada.")

  if (args.modo === "simular") {
    for (const p of pendentes) console.log(p.id)
    console.log("Simulação: nada enviado, nada gravado.")
    return
  }

  if (!temExclusao) throw new Error("Crie o .campanha-excluir.txt (pode ser vazio) antes de enviar")
  if (Number(args.confirmo) !== pendentes.length) {
    throw new Error(`--confirmo precisa ser ${pendentes.length} (total de pendentes agora)`)
  }

  const daPeca = (consulta, userId) =>
    consulta.eq("campanha", campanha.CAMPANHA).eq("peca", args.peca).eq("user_id", userId)
  const tabela = () => db.from("email_campanha_envios")

  let enviados = 0
  let falhas = 0
  for (const p of pendentes.slice(0, args.max)) {
    const anterior = registrados.get(p.id)
    if (!anterior) {
      const { error } = await tabela().insert({ campanha: campanha.CAMPANHA, peca: args.peca, user_id: p.id })
      if (error?.code === "23505") continue // outra execução reservou antes
      if (error) throw error
    } else {
      // Retomada: só segue quem conseguir mover o `tentado_em` que leu.
      const { data, error } = await daPeca(tabela().update({ tentado_em: new Date().toISOString() }), p.id)
        .neq("status", "enviado")
        .eq("tentado_em", anterior.tentado_em)
        .select("user_id")
      if (error) throw error
      if (data.length === 0) continue
    }

    const idempotencyKey = `${campanha.CAMPANHA}:${args.peca}:${p.id}`
    let res
    for (let tentativa = 1; tentativa <= 3; tentativa++) {
      res = await resend.emails.send(montar(p), { idempotencyKey })
      if (res.error?.name !== "rate_limit_exceeded") break
      await sleep(2000 * tentativa)
    }

    if (res.error && NAO_SAIU.includes(res.error.name)) {
      const { error } = await daPeca(tabela().delete(), p.id).neq("status", "enviado")
      if (error) console.log(`Reserva não desfeita (${p.id}): ${error.message}`)
      console.log(`Parando: ${res.error.name}`)
      break
    }

    const mudanca = res.error
      ? { status: "falhou", erro: res.error.name }
      : { status: "enviado", resend_id: res.data.id, enviado_em: new Date().toISOString(), erro: null }
    const gravacao = daPeca(tabela().update(mudanca), p.id)
    // Uma falha nunca passa por cima de um "enviado".
    const { error } = await (res.error ? gravacao.neq("status", "enviado") : gravacao)
    // Para tudo: sem registro confiável, não se continua enviando.
    if (error) throw new Error(`Registro não gravado (${p.id}): ${error.message}`)

    if (res.error) {
      falhas++
      console.log(`Falhou ${p.id}: ${res.error.name}`)
      if (/api_key|restricted|invalid_from/.test(res.error.name)) break
    } else enviados++
    await sleep(INTERVALO_MS)
  }

  console.log(`Enviados: ${enviados} | falhas: ${falhas} | sobram: ${pendentes.length - enviados - falhas}`)
}

// `process.exitCode` e não `process.exit()`: ver scripts/turma-atribuir.mjs.
main().catch((e) => {
  console.error("ERRO:", e.message)
  process.exitCode = 1
})
