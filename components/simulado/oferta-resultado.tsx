"use client"

import Link from "next/link"
import { Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PAREDE_CTA_CLICADO, trackClient } from "@/lib/events-client"
import {
  PASSE_ACESSO_ATE_TEXTO,
  PASSE_NOME,
  PRECO_PASSE,
  PRECO_PRO,
  RECURSOS_PRO,
  passeAVenda,
} from "@/lib/planos"

/**
 * A oferta que fecha o simulado grátis. Só aparece no resultado do simulado que
 * É o grátis da pessoa (pela marca, não pelo plano): é o momento em que ela
 * acabou de ver o que o simulado mostra.
 *
 * Os recursos saem de `RECURSOS_PRO`, a mesma lista da vitrine, para a promessa
 * não divergir. A copy não diz "gabarito comentado": cerca de 4 em cada 10
 * questões não têm comentário.
 *
 * O clique é medido como `parede_cta_clicado`, com `origem: "simulado_resultado"`,
 * e o destino é a tela de assinatura, que mostra a oferta vigente.
 */
export function OfertaResultado() {
  const passe = passeAVenda()

  return (
    <section
      aria-labelledby="oferta-resultado-titulo"
      className="space-y-4 rounded-xl border border-primary/30 bg-primary/5 p-5 sm:p-6"
    >
      <div className="space-y-1.5">
        <h2 id="oferta-resultado-titulo" className="text-lg font-semibold text-foreground sm:text-xl">
          {passe
            ? `Para medir sua evolução, faça outros simulados com o ${PASSE_NOME}`
            : "Para medir sua evolução, faça outros simulados com o Pro"}
        </h2>
        <p className="text-sm text-muted-foreground">
          Este foi o seu simulado grátis. Um simulado mostra onde você está hoje; para ver se
          melhora, é preciso refazê-lo.
        </p>
      </div>

      <ul className="space-y-1.5 text-sm text-foreground">
        {RECURSOS_PRO.map((r) => (
          <li key={r} className="flex items-start gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <span>{r}</span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button asChild size="lg">
          <Link
            href="/dashboard/assinar"
            onClick={() =>
              trackClient(PAREDE_CTA_CLICADO, {
                estado: "simulado",
                origem: "simulado_resultado",
                destino: passe ? "passe" : "planos",
              })
            }
          >
            {passe ? `Ver o ${PASSE_NOME}` : "Ver o plano completo"}
          </Link>
        </Button>
        <p className="text-sm text-muted-foreground">
          {passe
            ? `${PRECO_PASSE}, pagamento único e sem renovação. Acesso até ${PASSE_ACESSO_ATE_TEXTO}.`
            : `${PRECO_PRO}/mês, e você cancela quando quiser.`}
        </p>
      </div>
    </section>
  )
}
