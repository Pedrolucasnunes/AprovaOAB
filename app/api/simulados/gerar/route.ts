import { NextRequest, NextResponse } from "next/server"
import { requireUser } from "@/lib/auth-server"
import { rateLimit } from "@/lib/rate-limit"
import { logError, logWarning } from "@/lib/logger"
import { EVENTOS, track } from "@/lib/events"
import { lerMarcaDoGratis } from "@/lib/services/simulado-gratis"
import { supabaseAdmin } from "@/lib/supabase-admin"

// Distribuição da 1ª fase da OAB (FGV) — soma 80. Chave = nome da matéria em `subjects.name`.
// Eleitoral / Previdenciário / Financeiro ficam de fora (não são disciplinas autônomas da 1ª fase).
const BLUEPRINT_OAB: Record<string, number> = {
  "Ética Profissional": 8,
  "Filosofia do Direito": 2,
  "Direito Constitucional": 7,
  "Direitos Humanos": 3,
  "Direito Internacional": 3,
  "Direito Tributário": 5,
  "Direito Administrativo": 6,
  "Direito Ambiental": 2,
  "Direito Civil": 7,
  "Direito do Consumidor": 3,
  "Estatuto da Criança e do Adolescente": 2,
  "Direito Empresarial": 5,
  "Direito do Trabalho": 6,
  "Processo do Trabalho": 4,
  "Direito Penal": 6,
  "Processo Penal": 5,
  "Processo Civil": 6,
}

const TOTAL_QUESTOES = 80

function shuffle<T>(arr: T[]): T[] {
  return [...arr].sort(() => Math.random() - 0.5)
}

export async function POST(req: NextRequest) {
  const rl = await rateLimit(req, "simulados-gerar", 10, 60)
  if (!rl.success) {
    return NextResponse.json({ error: "Muitas requisições. Aguarde alguns segundos." }, { status: 429 })
  }

  const { user, supabase, plano, error } = await requireUser()
  if (error) return error

  const userId = user.id

  try {
    // No máximo 1 simulado em andamento por vez (acertos null = não finalizado).
    const { data: emAndamento } = await supabase
      .from("simulados")
      .select("id")
      .eq("user_id", userId)
      .is("acertos", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()

    if (emAndamento) {
      return NextResponse.json(
        { error: "Você já tem um simulado em andamento.", emAndamento: emAndamento.id },
        { status: 409 }
      )
    }

    // Plano grátis: um simulado por conta. `plano` vem do guard (mesma linha de
    // `users` que o `role`); a marca do simulado grátis é lida só aqui, e só
    // para este plano, para não pesar no guard nem tocar quem é pago.
    if (plano === "free") {
      const marca = await lerMarcaDoGratis(userId)
      if (marca.erro) {
        return NextResponse.json({ error: "Erro ao montar simulado" }, { status: 500 })
      }
      if (marca.id) {
        return NextResponse.json(
          { error: "Você já usou o seu simulado grátis.", upgrade: true, gratisUsado: true },
          { status: 403 }
        )
      }
    }

    // Em paralelo: mapa de matérias + questões que o usuário já viu em simulados anteriores.
    const [subjectsRes, vistasRes] = await Promise.all([
      supabase.from("subjects").select("id, name"),
      supabase
        .from("simulado_attempts")
        .select("question_id")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(1000),
    ])

    const { data: subjects, error: subjError } = subjectsRes
    if (subjError || !subjects) {
      logError(subjError ?? new Error("Falha ao buscar subjects"), {
        area: "simulados-gerar", userId, phase: "fetch-subjects",
      })
      return NextResponse.json({ error: "Erro ao montar simulado" }, { status: 500 })
    }

    const nomeParaId = Object.fromEntries(subjects.map((s) => [s.name, s.id]))

    // Questões já vistas — pra priorizar inéditas. Se a query falhar, degrada pro sorteio normal.
    if (vistasRes.error) {
      logWarning("falha ao buscar questões vistas, gerando sem priorização", {
        area: "simulados-gerar", userId,
      })
    }
    const vistas = new Set<string>(
      ((vistasRes.data ?? []) as { question_id: string }[]).map((v) => v.question_id)
    )

    // Para cada disciplina do blueprint: busca todos os ids e sorteia a cota.
    // Buscar a lista completa (máx ~224, abaixo do teto de 1000) garante sorteio sem viés.
    const blocos = await Promise.all(
      Object.entries(BLUEPRINT_OAB).map(async ([nome, cota]): Promise<string[]> => {
        const subjectId = nomeParaId[nome]
        if (!subjectId) {
          logWarning("matéria do blueprint não encontrada em subjects", {
            area: "simulados-gerar", userId, materia: nome,
          })
          return []
        }
        const { data, error: qError } = await supabase
          .from("questions")
          .select("id")
          .eq("subject_id", subjectId)

        if (qError) {
          logError(qError, { area: "simulados-gerar", userId, phase: "fetch-questions", materia: nome })
          return []
        }
        const ids = ((data ?? []) as { id: string }[]).map((q) => q.id)
        // Inéditas primeiro; só usa questões já vistas se faltar inédita na disciplina
        const ineditas = shuffle(ids.filter((id) => !vistas.has(id)))
        const repetidas = shuffle(ids.filter((id) => vistas.has(id)))
        return [...ineditas, ...repetidas].slice(0, cota)
      })
    )

    const idsSelecionados = new Set<string>(blocos.flat())

    // Fallback defensivo: se alguma disciplina não preencheu a cota, completa com gerais.
    if (idsSelecionados.size < TOTAL_QUESTOES) {
      logWarning("blueprint não preencheu 80 questões, completando com gerais", {
        area: "simulados-gerar", userId, parcial: idsSelecionados.size,
      })
      const { data: extras } = await supabase.from("questions").select("id").limit(1000)
      for (const q of shuffle((extras ?? []) as { id: string }[])) {
        if (idsSelecionados.size >= TOTAL_QUESTOES) break
        idsSelecionados.add(q.id)
      }
    }

    if (idsSelecionados.size < TOTAL_QUESTOES) {
      logError(new Error(`Questões insuficientes: ${idsSelecionados.size}`), {
        area: "simulados-gerar", userId, count: idsSelecionados.size,
      })
      return NextResponse.json(
        { error: `Questões insuficientes: ${idsSelecionados.size} encontradas` },
        { status: 500 }
      )
    }

    // Ordem = blocos por disciplina, na sequência do BLUEPRINT_OAB (ordem da prova da OAB).
    // As questões dentro de cada bloco já vêm embaralhadas; só os blocos ficam fixos.
    const questaoIds = [...idsSelecionados]

    // As gravações de simulado vão pela service role: o dono é sempre o usuário
    // autenticado (`userId`), nunca um valor vindo do corpo.
    const { data: simulado, error: sError } = await supabaseAdmin
      .from("simulados")
      .insert({
        user_id: userId,
        numero_questoes: 80,
        titulo: "Simulado OAB",
        tipo: "oab_completo",
        // Explícito: simulado fresco tem nota NULL (= não finalizado).
        // Sobrepõe qualquer DEFAULT no banco — ver migration 20260515.
        acertos: null,
        erros: null,
        percentual: null,
      })
      .select("id")
      .single()

    if (sError || !simulado) {
      logError(sError ?? new Error("Falha ao criar simulado"), {
        area: "simulados-gerar", userId, phase: "insert-simulado",
      })
      return NextResponse.json({ error: sError?.message }, { status: 500 })
    }

    const attempts = questaoIds.map((id, index) => ({
      user_id: userId,
      simulado_id: simulado.id,
      question_id: id,
      ordem: index,
    }))

    const { error: aError } = await supabaseAdmin
      .from("simulado_attempts")
      .insert(attempts)

    if (aError) {
      logError(aError, { area: "simulados-gerar", userId, simuladoId: simulado.id, phase: "insert-attempts" })
      await supabaseAdmin.from("simulados").delete().eq("id", simulado.id).eq("user_id", userId)
      return NextResponse.json({ error: aError.message }, { status: 500 })
    }

    if (plano === "free") {
      // A reserva é o passo atômico: `.is("simulado_gratis_id", null)` só deixa
      // UMA de duas requisições simultâneas gravar a marca. Quem perde desfaz o
      // simulado que acabou de criar. A leitura lá em cima só poupa o trabalho.
      const { data: reservado, error: rsvError } = await supabaseAdmin
        .from("users")
        .update({ simulado_gratis_id: simulado.id })
        .eq("id", userId)
        .is("simulado_gratis_id", null)
        .select("id")

      if (rsvError || !reservado || reservado.length === 0) {
        // Se o desfazer falhar, sobra uma prova em andamento sem reserva (um
        // segundo simulado grátis): por isso cada erro vai ao Sentry.
        const { error: limpaAttempts } = await supabaseAdmin
          .from("simulado_attempts").delete().eq("simulado_id", simulado.id).eq("user_id", userId)
        if (limpaAttempts) {
          logError(limpaAttempts, { area: "simulados-gerar", userId, simuladoId: simulado.id, phase: "desfazer-attempts" })
        }
        const { error: limpaSimulado } = await supabaseAdmin
          .from("simulados").delete().eq("id", simulado.id).eq("user_id", userId)
        if (limpaSimulado) {
          logError(limpaSimulado, { area: "simulados-gerar", userId, simuladoId: simulado.id, phase: "desfazer-simulado" })
        }
        if (rsvError) {
          logError(rsvError, { area: "simulados-gerar", userId, simuladoId: simulado.id, phase: "reservar-simulado-gratis" })
          return NextResponse.json({ error: "Erro ao montar simulado" }, { status: 500 })
        }
        return NextResponse.json(
          { error: "Você já usou o seu simulado grátis.", upgrade: true, gratisUsado: true },
          { status: 403 }
        )
      }
      void track(userId, EVENTOS.SIMULADO_GRATIS_INICIADO)
    }

    return NextResponse.json({ simuladoId: simulado.id }, { status: 201 })
  } catch (err) {
    logError(err, { area: "simulados-gerar", userId })
    return NextResponse.json({ error: "Erro ao gerar simulado" }, { status: 500 })
  }
}