/**
 * Para onde vai quem acabou de entrar na conta.
 */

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
