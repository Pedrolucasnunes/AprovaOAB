"use client"

import { Suspense, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { EtapasDoPix, TelaDeSituacao } from "@/components/passe/tela-de-situacao"
import { Button } from "@/components/ui/button"
import {
  Loader2,
  Clock,
  AlertTriangle,
  Check,
  ArrowRight,
  RefreshCw,
  QrCode,
  XCircle,
} from "lucide-react"
import { TZ_BRASIL } from "@/lib/datas"
import { PASSE_NOME, RECURSOS_PRO, dataPorExtenso } from "@/lib/planos"

type Status =
  | "verifying"
  | "confirmed"
  | "pix_pendente"
  | "pix_demorou"
  | "timeout"
  | "nao_concluido"
  | "error"
type Plano = "pro" | "aprovacao"
/** O que a sessão liberou: assinatura (ou teste) do Pro, ou o Passe. */
type Produto = "pro" | "passe"

// Cartão e trial: a confirmação costuma chegar em segundos.
const POLL_INTERVAL_MS = 1500
const MAX_ATTEMPTS = 10 // ~15s

// Pix: o aluno pode estar com o app do banco aberto, digitando a senha. O
// teste da Stripe que paga "depois" leva 3 minutos; é a janela que a tela
// espera antes de admitir que não sabe.
const PIX_INTERVAL_MS = 3000
const PIX_MAX_ATTEMPTS = 60 // ~3 min

const NOME_PLANO: Record<Plano, string> = {
  pro: "Pro",
  aprovacao: "Aprovação",
}

export default function AssinaturaSuccessPage() {
  return (
    <Suspense fallback={<TelaDeSituacao {...VERIFICANDO} />}>
      <SuccessContent />
    </Suspense>
  )
}

const VERIFICANDO = {
  icone: Loader2,
  girando: true,
  titulo: "Confirmando seu acesso...",
  texto: "Isso costuma levar alguns segundos. Não feche esta página.",
}

function SuccessContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const sessionId = searchParams.get("session_id")

  const [status, setStatus] = useState<Status>("verifying")
  const [plano, setPlano] = useState<Plano | null>(null)
  const [testeAte, setTesteAte] = useState<string | null>(null)
  const [produto, setProduto] = useState<Produto>("pro")
  const [acessoAte, setAcessoAte] = useState<string | null>(null)
  // Quem comprou o Passe ou assinou o Pro logo depois de criar a conta pulou o
  // onboarding; ele abre no painel, depois da compra.
  const [onboardingPendente, setOnboardingPendente] = useState(false)
  // O botão só fala em "primeiro" simulado para quem ainda não fez nenhum.
  const [primeiroSimulado, setPrimeiroSimulado] = useState(false)
  // A Stripe aceitou e falta o webhook liberar: é a única etapa intermediária
  // que o polling conhece. Vale para cartão também; hoje só a tela do Pix lê.
  const [pagamentoAceito, setPagamentoAceito] = useState(false)
  const attemptsRef = useRef(0)
  const pixAttemptsRef = useRef(0)

  useEffect(() => {
    if (!sessionId) {
      router.replace("/dashboard")
      return
    }

    let cancelled = false

    function tentarDeNovo(ms: number) {
      if (!cancelled) setTimeout(poll, ms)
    }

    async function poll() {
      if (cancelled) return

      try {
        const res = await fetch(
          `/api/stripe/session-status?session_id=${encodeURIComponent(sessionId!)}`,
          { cache: "no-store" }
        )
        const data = await res.json()

        if (cancelled) return

        if (res.status === 403 || res.status === 404) {
          setStatus("error")
          return
        }

        if (!res.ok) {
          attemptsRef.current += 1
          if (attemptsRef.current >= MAX_ATTEMPTS) {
            setStatus("error")
            return
          }
          tentarDeNovo(POLL_INTERVAL_MS)
          return
        }

        if (data.produto === "passe") setProduto("passe")

        if (data.estado === "confirmado" && data.produto === "passe") {
          setAcessoAte(typeof data.acessoAte === "string" ? data.acessoAte : null)
          setOnboardingPendente(data.onboardingPendente === true)
          setPrimeiroSimulado(data.jaFezSimulado === false)
          setStatus("confirmed")
          return
        }

        if (data.estado === "confirmado" && (data.plano === "pro" || data.plano === "aprovacao")) {
          setPlano(data.plano)
          setTesteAte(typeof data.testeAte === "string" ? data.testeAte : null)
          setOnboardingPendente(data.onboardingPendente === true)
          setPrimeiroSimulado(data.jaFezSimulado === false)
          setStatus("confirmed")
          return
        }

        if (data.estado === "nao_concluido") {
          setStatus("nao_concluido")
          return
        }

        // Pix gerado e não pago: espera mais, com outra cara. A contagem é
        // própria para não herdar as tentativas da fase anterior.
        if (data.estado === "pix_pendente") {
          setStatus("pix_pendente")
          pixAttemptsRef.current += 1
          if (pixAttemptsRef.current >= PIX_MAX_ATTEMPTS) {
            setStatus("pix_demorou")
            return
          }
          tentarDeNovo(PIX_INTERVAL_MS)
          return
        }

        // `aguardando_webhook`: a Stripe aceitou e o banco ainda não sabe.
        if (data.estado === "aguardando_webhook") setPagamentoAceito(true)
        attemptsRef.current += 1
        if (attemptsRef.current >= MAX_ATTEMPTS) {
          setStatus("timeout")
          return
        }
        tentarDeNovo(POLL_INTERVAL_MS)
      } catch {
        if (cancelled) return
        attemptsRef.current += 1
        if (attemptsRef.current >= MAX_ATTEMPTS) {
          setStatus("error")
          return
        }
        tentarDeNovo(POLL_INTERVAL_MS)
      }
    }

    poll()

    return () => {
      cancelled = true
    }
  }, [sessionId, router])

  const fimDoTeste = testeAte
    ? new Date(testeAte).toLocaleDateString("pt-BR", {
        timeZone: TZ_BRASIL,
        day: "numeric",
        month: "long",
      })
    : null

  const fimDoPasse = acessoAte ? dataPorExtenso(new Date(acessoAte)) : null
  // "o Pro" ou "o Passe 48º", nos textos de espera.
  const oQueLibera = produto === "passe" ? `o ${PASSE_NOME}` : "o Pro"

  const painel = onboardingPendente ? "/dashboard?onboarding=true" : "/dashboard"
  const simulado = primeiroSimulado ? "Fazer meu primeiro simulado" : "Fazer um simulado"

  if (status === "confirmed" && (produto === "passe" || plano)) {
    const titulo =
      produto === "passe"
        ? `Seu ${PASSE_NOME} está liberado!`
        : fimDoTeste
          ? `Seu teste do ${NOME_PLANO[plano!]} começou!`
          : `Bem-vindo ao plano ${NOME_PLANO[plano!]}!`
    const texto =
      produto === "passe"
        ? fimDoPasse
          ? `Acesso a tudo até ${fimDoPasse}.`
          : "Seu acesso completo está ativo."
        : fimDoTeste
          ? `Acesso completo até ${fimDoTeste}.`
          : "Seu acesso completo está ativo."
    const nota =
      produto === "passe"
        ? `O Passe é pagamento único e não renova sozinho.${
            fimDoPasse ? ` Depois de ${fimDoPasse}, sua conta volta ao plano grátis, sem cobrança.` : ""
          }`
        : fimDoTeste
          ? `Para continuar no Pro depois do teste, escolha Pix ou cartão no seu perfil até ${fimDoTeste}. Se não escolher, sua conta volta ao plano grátis sozinha, sem cobrança.`
          : null

    // O próximo passo é o simulado. Quem ainda não fez o onboarding vai antes
    // ao painel, que é onde ele abre.
    const botaoSimulado = (principal: boolean) => (
      <Button asChild key="simulado" size="lg" variant={principal ? "default" : "outline"} className="w-full gap-2">
        <Link href="/dashboard/simulados">
          {simulado}
          {principal && <ArrowRight className="h-4 w-4" />}
        </Link>
      </Button>
    )
    const botaoPainel = (principal: boolean) => (
      <Button asChild key="painel" size="lg" variant={principal ? "default" : "outline"} className="w-full gap-2">
        <Link href={painel}>
          Ir pro meu painel
          {principal && <ArrowRight className="h-4 w-4" />}
        </Link>
      </Button>
    )

    return (
      <TelaDeSituacao icone={Check} titulo={titulo} texto={texto} comemora>
        <div className="flex flex-col gap-2">
          {onboardingPendente
            ? [botaoPainel(true), botaoSimulado(false)]
            : [botaoSimulado(true), botaoPainel(false)]}
        </div>
        <ul className="space-y-3 border-t border-border pt-5 text-left">
          {RECURSOS_PRO.map((recurso) => (
            <li key={recurso} className="flex items-start gap-3">
              <Check className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <span className="text-sm leading-snug text-foreground">{recurso}</span>
            </li>
          ))}
        </ul>
        {nota && <p className="text-left text-sm text-muted-foreground">{nota}</p>}
      </TelaDeSituacao>
    )
  }

  if (status === "pix_pendente") {
    return (
      <TelaDeSituacao
        icone={QrCode}
        titulo={pagamentoAceito ? "Pix confirmado" : "Esperando a confirmação do Pix"}
        texto={
          pagamentoAceito
            ? `Estamos liberando ${oQueLibera}. Leva alguns instantes.`
            : `Assim que o banco confirmar, ${oQueLibera} é liberado aqui mesmo. Se preferir, pode fechar esta página: você recebe um e-mail quando o acesso for liberado.`
        }
      >
        <EtapasDoPix pago={pagamentoAceito} />
      </TelaDeSituacao>
    )
  }

  if (status === "pix_demorou") {
    return (
      <TelaDeSituacao
        icone={Clock}
        tom="aviso"
        titulo="Ainda não recebemos o Pix"
        texto={`Se você já pagou, ${oQueLibera} é liberado em instantes e você recebe um e-mail. Se ainda não pagou, o código continua valendo por algumas horas no app do banco. Se ele expirar, é só gerar outro.`}
      >
        <div className="flex flex-col gap-2">
          <Button onClick={() => window.location.reload()} className="w-full gap-2">
            <RefreshCw className="h-4 w-4" />
            Verificar de novo
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link href="/dashboard">Ir pro painel</Link>
          </Button>
        </div>
      </TelaDeSituacao>
    )
  }

  if (status === "timeout") {
    return (
      <TelaDeSituacao
        icone={Clock}
        tom="aviso"
        titulo="Estamos liberando seu acesso"
        texto={`${
          produto === "passe"
            ? `A Stripe já aceitou seu pagamento. Em alguns minutos ${oQueLibera} aparece no seu painel.`
            : "A Stripe já aceitou sua assinatura. Em alguns minutos o Pro aparece no seu painel."
        } Recarregue esta página ou vá pro painel.`}
      >
        <div className="flex flex-col gap-2">
          <Button onClick={() => window.location.reload()} className="w-full gap-2">
            <RefreshCw className="h-4 w-4" />
            Atualizar página
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link href="/dashboard">Ir pro painel</Link>
          </Button>
        </div>
      </TelaDeSituacao>
    )
  }

  if (status === "nao_concluido") {
    return (
      <TelaDeSituacao
        icone={XCircle}
        tom="neutro"
        titulo={produto === "passe" ? "A compra não foi concluída" : "A assinatura não foi concluída"}
        texto="Nada foi cobrado. Se quiser, é só tentar de novo."
      >
        <div className="flex flex-col gap-2">
          <Button asChild className="w-full">
            <Link href="/dashboard/assinar">Tentar de novo</Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link href="/dashboard">Ir pro painel</Link>
          </Button>
        </div>
      </TelaDeSituacao>
    )
  }

  if (status === "error") {
    return (
      <TelaDeSituacao
        icone={AlertTriangle}
        tom="erro"
        titulo="Não conseguimos confirmar"
        texto="Houve um problema ao confirmar sua sessão. Se você concluiu o pagamento, seu plano pode estar ativo. Vá pro painel ou entre em contato com o suporte."
      >
        <Button asChild className="w-full">
          <Link href="/dashboard">Ir pro painel</Link>
        </Button>
      </TelaDeSituacao>
    )
  }

  // O mesmo componente dos outros estados, para o React manter o elemento e o
  // leitor de tela anunciar a mudança de texto.
  return <TelaDeSituacao {...VERIFICANDO} />
}
