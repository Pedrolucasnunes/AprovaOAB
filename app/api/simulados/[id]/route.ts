import { NextRequest, NextResponse } from "next/server"
import { requireUser } from "@/lib/auth-server"
import { supabaseAdmin } from "@/lib/supabase-admin"
import { logError } from "@/lib/logger"
import { lerMarcaDoGratis } from "@/lib/services/simulado-gratis"

const DURACAO_SIMULADO_SEG = 5 * 60 * 60 // 5 horas

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: simuladoId } = await params
  const { user, supabase, error } = await requireUser()
  if (error) return error

  const { data: simulado } = await supabase
    .from("simulados")
    .select("id, started_at, percentual")
    .eq("id", simuladoId)
    .eq("user_id", user.id)
    .single()

  if (!simulado) {
    return NextResponse.json({ error: "Simulado não encontrado" }, { status: 404 })
  }

  // Se já foi finalizado, retorna direto sem mexer no started_at
  if (simulado.percentual !== null) {
    return NextResponse.json({
      id: simulado.id,
      started_at: simulado.started_at,
      tempo_restante_segundos: 0,
      expired: true,
      finalizado: true,
    })
  }

  // Primeira vez acessando: seta started_at (race-safe via .is null)
  if (simulado.started_at === null) {
    // Service role: o `.eq("user_id")` é a conferência de dono.
    const { data: updated } = await supabaseAdmin
      .from("simulados")
      .update({ started_at: new Date().toISOString() })
      .eq("id", simuladoId)
      .eq("user_id", user.id)
      .is("started_at", null)
      .select("started_at")
      .single()

    // Se updated existe, eu setei; se não existe, alguém setou antes — releia
    if (updated) {
      simulado.started_at = updated.started_at
    } else {
      const { data: reread } = await supabase
        .from("simulados")
        .select("started_at")
        .eq("id", simuladoId)
        .single()
      simulado.started_at = reread?.started_at ?? new Date().toISOString()
    }
  }

  const startedAtMs = new Date(simulado.started_at).getTime()
  const elapsedSeg = Math.floor((Date.now() - startedAtMs) / 1000)
  const tempoRestante = Math.max(0, DURACAO_SIMULADO_SEG - elapsedSeg)

  return NextResponse.json({
    id: simulado.id,
    started_at: simulado.started_at,
    tempo_restante_segundos: tempoRestante,
    expired: tempoRestante === 0,
    finalizado: false,
  })
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: simuladoId } = await params
  const { user, supabase, plano, error } = await requireUser()
  if (error) return error

  // Garante que o simulado pertence ao usuário
  const { data: simulado } = await supabase
    .from("simulados")
    .select("id")
    .eq("id", simuladoId)
    .eq("user_id", user.id)
    .single()

  if (!simulado) {
    return NextResponse.json({ error: "Simulado não encontrado" }, { status: 404 })
  }

  // Busca attempts para deletar respostas relacionadas
  const { data: attempts, error: attError } = await supabase
    .from("simulado_attempts")
    .select("id")
    .eq("simulado_id", simuladoId)
    .eq("user_id", user.id)

  // As exclusões vão pela service role: os ids saem só dos attempts deste usuário.
  let devolveGratis = false
  // Só devolve com TODAS as leituras certas: leitura que falha não pode virar
  // "sem resposta".
  if (plano === "free" && !attError) {
    const marca = await lerMarcaDoGratis(user.id)
    if (!marca.erro && marca.id === simuladoId) {
      const { data: respondida, error: respError } = await supabase
        .from("simulado_respostas")
        .select("attempt_id")
        .in("attempt_id", (attempts ?? []).map((a) => a.id))
        .limit(1)
      devolveGratis = !respError && (respondida ?? []).length === 0
    }
  }

  if (attempts && attempts.length > 0) {
    const attemptIds = attempts.map((a) => a.id)
    await supabaseAdmin.from("simulado_respostas").delete().in("attempt_id", attemptIds)
  }

  await supabaseAdmin.from("simulado_attempts").delete().eq("simulado_id", simuladoId).eq("user_id", user.id)

  const { error: delError } = await supabaseAdmin
    .from("simulados")
    .delete()
    .eq("id", simuladoId)
    .eq("user_id", user.id)

  if (delError) {
    return NextResponse.json({ error: delError.message }, { status: 500 })
  }

  // O simulado grátis só volta DEPOIS da exclusão feita, e só se a prova foi
  // aberta e abandonada, sem nenhuma resposta. Com resposta, excluir não devolve
  // (senão bastaria excluir e gerar outro). Falhar aqui não desfaz a exclusão.
  if (devolveGratis) {
    const { error: devError } = await supabaseAdmin
      .from("users")
      .update({ simulado_gratis_id: null })
      .eq("id", user.id)
      .eq("simulado_gratis_id", simuladoId)
    if (devError) {
      logError(devError, { area: "simulados-excluir", userId: user.id, simuladoId, phase: "devolver-gratis" })
    }
  }

  return NextResponse.json({ success: true })
}
