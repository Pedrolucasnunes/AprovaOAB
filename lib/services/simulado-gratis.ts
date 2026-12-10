// A marca do simulado grátis (`users.simulado_gratis_id`), lida no servidor só
// onde ela muda alguma coisa: nos gates do plano Grátis e na tela de sucesso da
// compra. Fica FORA de `requireUser()` de propósito: aquele guard roda em toda
// rota autenticada.
import { logError } from "@/lib/logger"
import { supabaseAdmin } from "@/lib/supabase-admin"

/** `erro: true` quando a leitura falhou: quem chama decide se barra ou segue. */
export async function lerMarcaDoGratis(userId: string): Promise<{ id: string | null; erro: boolean }> {
  const { data, error } = await supabaseAdmin
    .from("users")
    .select("simulado_gratis_id")
    .eq("id", userId)
    .single()

  if (error) {
    logError(error, { area: "simulado-gratis", userId, phase: "ler-marca" })
    return { id: null, erro: true }
  }
  return { id: (data?.simulado_gratis_id as string | null) ?? null, erro: false }
}

/**
 * Este simulado é o grátis da pessoa? Decide pela MARCA, não pelo plano de quem
 * olha: um ex-Pro no plano Grátis, ou um Passe vencido, abre simulados antigos
 * que nunca foram o grátis. Só consulta o banco para o plano Grátis.
 */
export async function ehSimuladoGratis(
  plano: string,
  userId: string,
  simuladoId: string,
): Promise<boolean> {
  if (plano !== "free") return false
  const marca = await lerMarcaDoGratis(userId)
  return !marca.erro && marca.id === simuladoId
}

/**
 * A pessoa já fez (ou começou) algum simulado? A marca cobre o grátis que foi
 * excluído; a contagem cobre quem fez simulados sendo Pro, que não tem marca.
 * Na dúvida (erro de leitura) responde que sim: melhor esconder o convite do
 * "primeiro simulado" do que mostrá-lo a quem já fez.
 */
export async function jaFezSimulado(userId: string): Promise<boolean> {
  const [marca, simulados] = await Promise.all([
    lerMarcaDoGratis(userId),
    supabaseAdmin
      .from("simulados")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId),
  ])
  if (simulados.error) {
    logError(simulados.error, { area: "simulado-gratis", userId, phase: "contar-simulados" })
  }
  if (marca.erro || simulados.error) return true
  return marca.id !== null || (simulados.count ?? 0) > 0
}
