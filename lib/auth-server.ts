import { createServerClient } from "@supabase/ssr"
import type { User } from "@supabase/supabase-js"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { NextResponse } from "next/server"
import { supabaseAdmin } from "./supabase-admin"
import { planoDeAcesso } from "./planos"

type AdminAuthResult =
  | { user: User; error: null }
  | { user: null; error: NextResponse }

export type Plano = "free" | "pro" | "aprovacao"

type UserAuthResult =
  | { user: User; supabase: ReturnType<typeof createServerClient>; plano: Plano; error: null }
  | { user: null; supabase: null; plano: null; error: NextResponse }

async function buildServerClient() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          )
        },
      },
    }
  )
}

/**
 * Verifica sessão ativa + bloqueia contas com role="blocked".
 *
 * Devolve `plano` junto porque ele sai da MESMA linha de `users` que o `role` —
 * as rotas que precisavam dele faziam um segundo SELECT na mesma linha, o que
 * custava uma ida e volta inteira ao banco por requisição. Use este valor em vez
 * de reconsultar.
 *
 * É o plano de ACESSO: quem tem o Passe no prazo (`acesso_ate` no futuro) chega
 * como "pro", porque é isso que os gates precisam saber. Para cobrança e para
 * mostrar o plano, leia `users.plano` direto.
 */
export async function requireUser(): Promise<UserAuthResult> {
  const supabase = await buildServerClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return { user: null, supabase: null, plano: null, error: NextResponse.json({ error: "Não autenticado" }, { status: 401 }) }
  }

  const { data: userData } = await supabaseAdmin
    .from("users")
    .select("role, plano, acesso_ate")
    .eq("id", user.id)
    .single()

  if (userData?.role === "blocked") {
    return { user: null, supabase: null, plano: null, error: NextResponse.json({ error: "Conta bloqueada. Entre em contato com o suporte." }, { status: 403 }) }
  }

  const plano = planoDeAcesso((userData?.plano ?? "free") as Plano, userData?.acesso_ate)
  return { user, supabase, plano, error: null }
}

/** Verifica sessão ativa + exige role="admin". */
export async function requireAdmin(): Promise<AdminAuthResult> {
  const supabase = await buildServerClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return { user: null, error: NextResponse.json({ error: "Não autenticado" }, { status: 401 }) }
  }

  const { data } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single()

  if (data?.role !== "admin") {
    return { user: null, error: NextResponse.json({ error: "Acesso negado" }, { status: 403 }) }
  }

  return { user, error: null }
}

/** Gate em páginas server-side: redireciona pra /login (não auth) ou /dashboard (não admin). */
export async function requireAdminPage(): Promise<void> {
  const supabase = await buildServerClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) redirect("/login")

  const { data } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single()

  if (data?.role !== "admin") redirect("/dashboard")
}
