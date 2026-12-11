import { createServerClient } from "@supabase/ssr"
import { createClient } from "@supabase/supabase-js"
import { NextRequest, NextResponse } from "next/server"
import { TURMA_COOKIE, TURMA_COOKIE_MAX_AGE, slugValido } from "@/lib/turmas"
import { SESSAO_COOKIE, SESSAO_COOKIE_MAX_AGE } from "@/lib/sessao"
import { PAGINA_ACESSO_NEGADO } from "@/lib/acesso-negado"
import { INTENCAO_COOKIE, INTENCAO_COOKIE_MAX_AGE, EMAIL_CADASTRO_COOKIE } from "@/lib/destino-apos-entrar"

export async function proxy(req: NextRequest) {
  const res = NextResponse.next()
  const { pathname } = req.nextUrl

  // `?turma=unp` em QUALQUER URL marca o visitante — é a forma curta do link
  // institucional, alternativa a /turma/unp. Só a importação pura de
  // `lib/turmas` entra aqui: o middleware roda no edge e não deve carregar o
  // cliente de service role.
  const turma = slugValido(req.nextUrl.searchParams.get("turma"))

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return req.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            req.cookies.set(name, value)
            res.cookies.set(name, value, options)
          })
        },
      },
    }
  )

  // getUser() valida o JWT no servidor — mais seguro que getSession()
  const { data: { user } } = await supabase.auth.getUser()

  // TODO `return` desta função passa por `responder`. Ele carrega as duas marcas
  // que precisam sobreviver a qualquer desvio abaixo:
  //
  //   TURMA — o aluno pode clicar num link de dashboard e ser mandado pro login
  //   antes de criar a conta; sem isso a marcação se perde no redirect.
  //
  //   DICA DE SESSÃO — a landing é estática e servida do CDN, então este cookie
  //   é o único jeito de ela saber que quem chegou já tem conta (`lib/sessao.ts`).
  //   Sem ele o site diz "Entrar / Começar grátis" pra quem está logado há
  //   semanas.
  //
  // É um wrapper só, e não dois, porque esquecer um `return` aqui não quebra
  // nada visível — só faz a marca sumir em silêncio.
  const responder = (r: NextResponse) => {
    if (turma) {
      r.cookies.set(TURMA_COOKIE, turma, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: TURMA_COOKIE_MAX_AGE,
        path: "/",
      })
    }

    if (user) {
      // Reescrito em TODA resposta autenticada, o que dá validade deslizante e
      // custa um Set-Cookie de ~90 bytes por resposta — inclusive nos prefetch
      // que o next/link dispara na sidebar. É aceitável porque só respostas
      // autenticadas passam por aqui, e nenhuma delas é cacheável. O anônimo,
      // que é 100% do tráfego de SEO e o único que lê a landing do CDN, não
      // recebe cabeçalho nenhum (ver a guarda do `else if` abaixo).
      r.cookies.set(SESSAO_COOKIE, "1", {
        // httpOnly: false de propósito — o JS da landing PRECISA ler. O porquê
        // (e por que forjar isto não concede nada) está em `lib/sessao.ts`.
        httpOnly: false,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: SESSAO_COOKIE_MAX_AGE,
        path: "/",
      })
    } else if (req.cookies.has(SESSAO_COOKIE)) {
      // Só apaga se existe. Sem esta guarda, todo visitante anônimo e todo robô
      // de busca levaria um Set-Cookie inútil na landing em cache — e é
      // justamente o anônimo que responde por 100% do tráfego de SEO.
      r.cookies.set(SESSAO_COOKIE, "", { path: "/", maxAge: 0 })
    }

    return r
  }

  const rotasPublicas = ["/", "/login", "/cadastro", "/recuperar-senha", "/politica-de-privacidade", "/termos-de-uso"]
  const isRotaPublica = rotasPublicas.some(rota => pathname === rota || pathname.startsWith(rota + "/"))

  const isRotaProtegida = pathname.startsWith("/dashboard") || pathname.startsWith("/admin")

  // Sem sessão em rota protegida → login
  if (!user && isRotaProtegida) {
    const loginUrl = new URL("/login", req.url)
    loginUrl.searchParams.set("redirect", pathname)
    // As UTMs seguem para o login, senão quem chega deslogado de uma campanha
    // é medido como visita direta.
    for (const [chave, valor] of req.nextUrl.searchParams) {
      if (chave.startsWith("utm_")) loginUrl.searchParams.set(chave, valor)
    }
    const r = NextResponse.redirect(loginUrl)
    // O login com Google não leva o `?redirect=`: quem ia para a tela de
    // assinatura chega lá pelo cookie de intenção (lib/destino-apos-entrar.ts).
    // O mesmo vale para os simulados, destino do e-mail do simulado grátis.
    const intencao =
      pathname === "/dashboard/assinar" ? "pro" : pathname === "/dashboard/simulados" ? "simulados" : null
    if (intencao) {
      r.cookies.set(INTENCAO_COOKIE, intencao, {
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: INTENCAO_COOKIE_MAX_AGE,
        path: "/",
      })
    }
    return responder(r)
  }

  // Já autenticado tentando acessar login/cadastro → dashboard. Com `?plano=`,
  // que é o "Assinar o Pro" da landing, o destino é a página de assinatura:
  // mandar para o painel quem clicou para pagar era o beco sem saída que
  // deixou o upgrade inalcançável de jun a dez/2026.
  if (user && (pathname === "/login" || pathname === "/cadastro")) {
    const destino = req.nextUrl.searchParams.has("plano") ? "/dashboard/assinar" : "/dashboard"
    return responder(NextResponse.redirect(new URL(destino, req.url)))
  }

  // `?email=` (o formulário da newsletter da landing) sai da URL antes de a
  // página carregar: o GA4 e o Clarity leem o endereço inteiro, e dado pessoal
  // não pode ir neles. O formulário recebe o e-mail pelo cookie.
  if (!user && pathname === "/cadastro" && req.nextUrl.searchParams.has("email")) {
    const limpa = req.nextUrl.clone()
    const email = limpa.searchParams.get("email") ?? ""
    limpa.searchParams.delete("email")
    const r = NextResponse.redirect(limpa)
    r.cookies.set(EMAIL_CADASTRO_COOKIE, email.slice(0, 254), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 5 * 60,
      path: "/cadastro",
    })
    return responder(r)
  }

  if (user) {
    const adminClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const { data: userData } = await adminClient
      .from("users")
      .select("role")
      .eq("id", user.id)
      .single()

    const role = userData?.role

    // Conta bloqueada tentando acessar o dashboard → página de bloqueio
    if (role === "blocked" && pathname.startsWith("/dashboard")) {
      return responder(NextResponse.redirect(new URL("/conta-bloqueada", req.url)))
    }

    // Acesso ao admin: exige role admin.
    //
    // Logado sem permissão recebe 403 com página própria. Era um redirect mudo
    // pro dashboard, que não protegia menos, mas deixava a tentativa misturada
    // aos redirects normais do site. Sem sessão continua indo pro login (acima),
    // que é por onde o próprio admin entra.
    if (pathname.startsWith("/admin")) {
      if (role !== "admin") {
        // Cada tentativa vira uma linha em `user_events`, gravada direto pela
        // service role já criada acima: o proxy não importa `lib/events.ts`,
        // que puxa o supabaseAdmin e o Sentry. A string é a mesma de
        // EVENTOS.ADMIN_ACESSO_NEGADO. Prefetch não conta como tentativa.
        const prefetch =
          req.headers.has("next-router-prefetch") ||
          /prefetch/i.test(req.headers.get("sec-purpose") ?? req.headers.get("purpose") ?? "")
        if (!prefetch) {
          try {
            const { error } = await adminClient
              .from("user_events")
              .insert({ user_id: user.id, event: "admin_acesso_negado", props: { path: pathname } })
            if (error) console.warn("[proxy] falha gravando admin_acesso_negado:", error.message)
          } catch {
            // Telemetria nunca derruba a resposta.
          }
        }
        return responder(
          new NextResponse(PAGINA_ACESSO_NEGADO, {
            status: 403,
            headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
          }),
        )
      }
    }
  }

  return responder(res)
}

// As rotas públicas de SEO (/questoes, /provas, /editais), o descadastro de
// e-mail, o link institucional (/turma/...) e os arquivos que os robôs leem
// ficam FORA do matcher.
//
// `/` continua DENTRO: é lá que a dica de sessão precisa ser escrita, e o
// `getUser()` já rodava ali de qualquer forma. Para visitante anônimo isso não
// custa rede nenhuma — o `getUser()` do supabase-js sai curto quando não há
// cookie de sessão, sem chamar `/auth/v1/user`.
//
// `/turma/[slug]` só grava um cookie e redireciona pra landing: não lê sessão,
// não tem nada protegido, e rodar `getUser()` antes dele seria uma ida à rede
// no meio de um redirect que precisa ser instantâneo. Ele seta o próprio
// cookie, então nada se perde ao pular o middleware.
//
// `/api/email/descadastrar` é deslogado por definição — o token assinado é a
// credencial. Rodar `getUser()` antes dele seria uma ida à rede pra descobrir
// que não há sessão, num caminho em que sessão nenhuma é consultada.
//
// Elas são 100% prerenderizadas (X-Nextjs-Prerender: 1) e não têm nada de
// protegido: o middleware rodava `supabase.auth.getUser()` — uma ida à rede —
// antes de servir HTML que já estava pronto em cache. Era latência pura em cada
// visita de bot, e nenhuma das regras abaixo (dashboard, admin, login) se aplica
// a esses caminhos.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|questoes|provas|editais|turma|api/email|sitemap\\.xml|robots\\.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
