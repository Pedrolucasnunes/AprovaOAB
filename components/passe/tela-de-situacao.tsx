import type { ReactNode } from "react"
import { Check, Loader2, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

const TONS = {
  verde: { borda: "border-primary/60 shadow-primary/40", fundo: "bg-primary/15", icone: "text-primary" },
  neutro: { borda: "border-border shadow-transparent", fundo: "bg-muted", icone: "text-muted-foreground" },
  aviso: { borda: "border-warning/50 shadow-transparent", fundo: "bg-warning/15", icone: "text-warning" },
  erro: { borda: "border-destructive/50 shadow-transparent", fundo: "bg-destructive/15", icone: "text-destructive" },
}

/**
 * A tela inteira de /assinar/sucesso, em todos os estados: confirmado, espera e
 * erro. Muda o ícone, o tom e o texto; a forma é uma só.
 */
export function TelaDeSituacao({
  icone: Icone,
  tom = "verde",
  titulo,
  texto,
  girando = false,
  comemora = false,
  children,
}: {
  icone: LucideIcon
  tom?: keyof typeof TONS
  titulo: string
  texto: string
  girando?: boolean
  /** A única animação de entrada: o momento em que o acesso é liberado. */
  comemora?: boolean
  children?: ReactNode
}) {
  const cores = TONS[tom]
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <section
        className={cn(
          "w-full max-w-md rounded-2xl border bg-card p-6 text-center shadow-[0_30px_80px_-40px] sm:p-8",
          cores.borda,
          comemora && "animate-in fade-in zoom-in-95 duration-500 motion-reduce:animate-none",
        )}
      >
        <div className={cn("mx-auto flex size-16 items-center justify-center rounded-full", cores.fundo)}>
          <Icone
            className={cn("size-8", cores.icone, girando && "animate-spin motion-reduce:animate-none")}
            aria-hidden
          />
        </div>
        <div role="status">
          <h1 className="font-display mt-5 text-2xl text-foreground sm:text-3xl">{titulo}</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{texto}</p>
        </div>
        {children ? <div className="mt-6 space-y-5">{children}</div> : null}
      </section>
    </main>
  )
}

/** As duas etapas que o polling distingue: o banco confirmar e o acesso liberar. */
export function EtapasDoPix({ pago }: { pago: boolean }) {
  const etapas = [
    { nome: "Banco confirma o Pix", feita: pago },
    { nome: "Acesso liberado", feita: false },
  ]
  const atual = etapas.findIndex((e) => !e.feita)

  return (
    <ol className="space-y-3 border-t border-border pt-5 text-left">
      {etapas.map((e, i) => (
        <li key={e.nome} className="flex items-center gap-3" aria-current={i === atual ? "step" : undefined}>
          <span
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-full border",
              e.feita ? "border-primary bg-primary/15" : "border-border",
            )}
          >
            {e.feita ? (
              <Check className="size-3.5 text-primary" aria-label="Feito" />
            ) : i === atual ? (
              <Loader2 className="size-3.5 animate-spin text-primary motion-reduce:animate-none" aria-label="Em andamento" />
            ) : null}
          </span>
          <span className={cn("text-sm", e.feita || i === atual ? "text-foreground" : "text-muted-foreground")}>
            {e.nome}
          </span>
        </li>
      ))}
    </ol>
  )
}
