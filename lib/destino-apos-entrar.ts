import { passeAVenda } from "@/lib/planos"

/**
 * Para onde vai quem acabou de entrar na conta: a página que pediu, a compra que
 * ficou pendente ou o painel.
 *
 * A compra pendente é o caso de quem clicou em "Comprar o Passe" ou em "Assinar
 * o Pro" na landing sem estar logado. Ele passa pelo cadastro (ou pelo login, se
 * já tem conta) e cai direto na tela de assinatura, sem o onboarding no meio. O
 * onboarding vem depois da compra (ver `/assinar/sucesso`).
 *
 * A intenção viaja num cookie, e não na URL, porque são várias saídas e uma
 * delas não passa por código nosso: o retorno do Google vem do Supabase, e se a
 * query do `redirectTo` sobrevive depende da lista de endereços do painel. O
 * cadastro por e-mail também troca de tela duas vezes (código, depois login). O
 * cookie chega em todas, igual ao `aoab_turma`.
 */
export const INTENCAO_COOKIE = "aoab_intencao"

/**
 * O e-mail digitado na newsletter da landing, a caminho do formulário de
 * cadastro. O `proxy.ts` o tira da URL e o guarda aqui, para o endereço não
 * ficar numa URL que as ferramentas de medição leem.
 */
export const EMAIL_CADASTRO_COOKIE = "aoab_email"

/** Uma hora: o tempo de criar a conta, achar o código no e-mail e entrar. */
export const INTENCAO_COOKIE_MAX_AGE = 60 * 60

/** Os `?plano=` dos botões de compra da vitrine (`components/site/pricing.tsx`). */
const INTENCOES = ["passe", "pro"] as const

function ehIntencao(valor: string | null | undefined): valor is (typeof INTENCOES)[number] {
  return (INTENCOES as readonly (string | null | undefined)[]).includes(valor)
}

/**
 * O destino que a intenção pede, ou `null`. Os dois levam à tela de assinatura.
 * O `pro` vale sempre: durante a venda do Passe a tela mostra só o Passe, que é
 * a oferta paga do momento, e depois volta a ser a do Pro. O `passe` só vale
 * enquanto está à venda: depois de `PASSE_VENDA_ATE` ele sai da tela, e quem
 * chega segue o caminho normal, com o onboarding.
 */
export function destinoDaIntencao(valor: string | null | undefined, agora: Date = new Date()): string | null {
  if (valor === "pro") return "/dashboard/assinar"
  // Gravado só pelo `proxy.ts`, para quem chega deslogado em `/dashboard/simulados`
  // (o e-mail do simulado grátis). Fora de `INTENCOES` de propósito: não vem de `?plano=`.
  if (valor === "simulados") return "/dashboard/simulados"
  if (valor === "passe" && passeAVenda(agora)) return "/dashboard/assinar"
  return null
}

/**
 * `valor` se for um caminho do próprio site, senão `null`.
 *
 * É o filtro do `?redirect=` do login, que o proxy preenche com a página que a
 * pessoa tentou abrir antes de entrar, sempre um caminho que começa em `/`. Um
 * link montado fora do site não pode usar o parâmetro para levar quem acabou de
 * entrar a outro endereço: outro site, `javascript:` e afins caem no painel.
 *
 * A comparação é pela origem do endereço já resolvido, não pelo texto, porque o
 * navegador lê `//exemplo.com` e `/\exemplo.com` como outro site e ignora
 * tabulação e quebra de linha no meio do endereço. O caminho resolvido também
 * não pode começar com `//`: `/.//exemplo.com` resolve na mesma origem, mas o
 * ponto some e sobra `//exemplo.com`, que o navegador leria de novo como outro
 * site.
 */
export function caminhoInterno(valor: string | null | undefined, origem: string): string | null {
  if (!valor || !valor.startsWith("/")) return null
  try {
    const url = new URL(valor, origem)
    if (url.origin !== origem || url.pathname.startsWith("//")) return null
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return null
  }
}

// ── Só no navegador ─────────────────────────────────────────────────────────

function escreverCookie(valor: string, maxAge: number) {
  const seguro = window.location.protocol === "https:" ? "; Secure" : ""
  document.cookie = `${INTENCAO_COOKIE}=${encodeURIComponent(valor)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${seguro}`
}

/** Nunca lança: roda logo depois de a pessoa entrar, e um erro a deixaria parada no login. */
function lerIntencao(): string | null {
  const par = document.cookie.split("; ").find((c) => c.startsWith(`${INTENCAO_COOKIE}=`))
  if (!par) return null
  try {
    return decodeURIComponent(par.slice(INTENCAO_COOKIE.length + 1))
  } catch {
    return null
  }
}

/**
 * Guarda o `?plano=` com que a pessoa chegou ao cadastro. O último botão
 * clicado vale: `passe` e `pro` gravam, qualquer outro valor apaga, e sem
 * `?plano=` nada muda, para não perder a intenção de quem vai do cadastro ao
 * login e volta.
 */
export function registrarIntencao(plano: string | null | undefined) {
  if (!plano) return
  if (ehIntencao(plano)) escreverCookie(plano, INTENCAO_COOKIE_MAX_AGE)
  else escreverCookie("", 0)
}

/**
 * O destino depois de entrar, gastando a intenção: ela vale para uma entrada
 * só. A ordem é a página que o proxy guardou em `?redirect=`, depois a compra
 * pendente, depois o painel (com o onboarding, para quem ainda não fez).
 */
export function destinoAposEntrar(precisaOnboarding: boolean, pedido?: string | null): string {
  const daIntencao = destinoDaIntencao(lerIntencao())
  escreverCookie("", 0)
  return (
    caminhoInterno(pedido, window.location.origin) ??
    daIntencao ??
    (precisaOnboarding ? "/dashboard?onboarding=true" : "/dashboard")
  )
}
