import type { ReactNode } from "react"
import { Check } from "lucide-react"

/**
 * O cartão de preço da tela de compra, na linguagem da vitrine (preço em
 * Fraunces, borda e sombra verdes), mas com os tokens do tema: o painel troca
 * entre claro e escuro, e a vitrine é sempre escura.
 *
 * O preço é o único elemento grande da tela. A lógica de pagamento não mora
 * aqui: os botões e avisos chegam por `children`.
 */
export function CartaoPreco({
  preco,
  periodo,
  nota,
  itens,
  children,
}: {
  preco: string
  periodo: string
  /** Prazo ou condição, logo abaixo do preço. */
  nota: ReactNode
  itens: readonly string[]
  children?: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-primary/60 bg-card p-6 shadow-[0_30px_80px_-40px] shadow-primary/40 sm:p-8">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-display text-6xl leading-none text-foreground sm:text-7xl">{preco}</span>
        <span className="text-muted-foreground">{periodo}</span>
      </p>
      <p className="mt-3 text-sm font-medium text-foreground">{nota}</p>

      <ul className="mt-6 space-y-3 border-t border-border pt-6">
        {itens.map((item) => (
          <li key={item} className="flex items-start gap-3">
            <Check className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <span className="text-sm leading-snug text-foreground">{item}</span>
          </li>
        ))}
      </ul>

      {children ? <div className="mt-6 space-y-3">{children}</div> : null}
    </section>
  )
}
