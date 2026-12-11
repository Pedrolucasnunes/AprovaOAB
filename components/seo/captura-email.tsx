"use client"

import { ArrowRight } from "lucide-react"
import { trackEvent } from "@/lib/analytics"

/**
 * O e-mail da página de questão, a caminho do cadastro. Mesmo mecanismo da
 * newsletter da landing: um `<form method="get">` que leva a `/cadastro?email=`,
 * onde o `proxy.ts` troca o endereço por um cookie e o formulário o pré-preenche.
 *
 * NÃO É UMA INSCRIÇÃO, e o texto diz isso. Nada é guardado até a pessoa criar a
 * conta: sem `user_id` não há token de descadastro, e quem não tem conta não
 * recebe e-mail de marketing (ver CLAUDE.md, "Descadastro de e-mail"). Um campo
 * que fingisse inscrever colheria endereços que nunca receberiam nada.
 *
 * Client component só pelo `trackEvent`: o clique vai ao GTM como
 * `seo_cta_click`, como os outros CTAs destas páginas.
 */
export function CapturaEmail({ materia }: { materia: string }) {
  return (
    <section className="mt-12 rounded-2xl border border-border bg-muted/20 p-6">
      <h2 className="text-lg font-semibold text-foreground">
        Receba uma questão comentada toda terça
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        O Café com OAB traz uma questão de prova real com a pegadinha da banca explicada, o que mudou
        na OAB e uma curiosidade. É de graça e você sai quando quiser.
      </p>

      <form
        action="/cadastro"
        method="get"
        onSubmit={() => trackEvent("seo_cta_click", { location: "questao_email", materia })}
        className="mt-5 flex flex-col gap-3 sm:flex-row"
      >
        <label htmlFor="questao-email" className="sr-only">
          Seu e-mail
        </label>
        {/* Foco por `outline`, não por `ring`: `ring-offset-*` é do Tailwind v3
            e não aparece neste projeto (v4). Ver `components/site/newsletter.tsx`. */}
        <input
          id="questao-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          aria-describedby="questao-email-aviso"
          data-clarity-mask="True"
          placeholder="seu@email.com"
          className="min-w-0 flex-1 rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        />
        <button
          type="submit"
          className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Quero receber
          <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      </form>

      <p id="questao-email-aviso" className="mt-3 text-xs text-muted-foreground">
        Na próxima tela você cria sua conta grátis, sem cartão. É assim que o e-mail entra na lista.
      </p>
    </section>
  )
}
