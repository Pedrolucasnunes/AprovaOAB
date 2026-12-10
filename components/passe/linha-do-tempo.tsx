import { ymdBrasil } from "@/lib/datas"
import { EDITAIS, diasEntreYmd } from "@/lib/editais"
import { PASSE_ACESSO_ATE, dataPorExtenso } from "@/lib/planos"
import { cn } from "@/lib/utils"

/**
 * De hoje até o fim do acesso, com a prova no meio: é a conta que a pessoa faz
 * antes de comprar. As datas saem do edital do 48º e de `PASSE_ACESSO_ATE`,
 * nunca digitadas aqui. Só faz sentido enquanto o Passe está à venda.
 */
export function LinhaDoTempo({ agora = new Date() }: { agora?: Date }) {
  const edital = EDITAIS.find((e) => e.numero === 48)
  if (!edital) return null

  const dias = diasEntreYmd(ymdBrasil(agora), edital.dataPrimeiraFase)
  if (dias < 0) return null

  // Meio-dia em Brasília: a data sozinha viraria o dia anterior no fuso.
  const diaDaProva = dataPorExtenso(new Date(`${edital.dataPrimeiraFase}T12:00:00-03:00`), false)
  const falta = dias === 0 ? "é hoje" : dias === 1 ? "é amanhã" : `daqui a ${dias} dias`

  const marcos = [
    { quando: "Hoje", oQue: "Seu acesso começa", destaque: false },
    { quando: diaDaProva, oQue: `Prova da 1ª fase, ${falta}`, destaque: true },
    { quando: dataPorExtenso(PASSE_ACESSO_ATE, false), oQue: "Fim do acesso", destaque: false },
  ]

  return (
    <ol aria-label="Do pagamento ao fim do acesso" className="grid grid-cols-3">
      {marcos.map((m, i) => (
        <li key={m.oQue} className="relative pt-6 pr-3">
          {i < marcos.length - 1 && (
            <span className="absolute top-[5px] left-3 right-0 h-px bg-border" aria-hidden />
          )}
          <span
            className={cn(
              "absolute top-0 left-0 size-3 rounded-full border-2 border-primary",
              m.destaque ? "bg-primary" : "bg-background",
            )}
            aria-hidden
          />
          <p className="text-sm font-semibold text-foreground">{m.quando}</p>
          <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{m.oQue}</p>
        </li>
      ))}
    </ol>
  )
}
