"use client"

import { Suspense, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import {
  Sparkles,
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
    <Suspense fallback={<VerifyingCard />}>
      <SuccessContent />
    </Suspense>
  )
}

function VerifyingCard() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4">
      <CartaoVerificando />
    </div>
  )
}

function CartaoVerificando() {
  return (
    <Card className="w-full max-w-md border-border text-center">
      <CardHeader className="space-y-4">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
        <CardTitle className="text-xl font-bold text-foreground">
          Confirmando seu acesso...
        </CardTitle>
        <CardDescription className="text-muted-foreground">
          Isso costuma levar alguns segundos. Não feche esta página.
        </CardDescription>
      </CardHeader>
    </Card>
  )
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

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4">
      {status === "verifying" && <CartaoVerificando />}

      {status === "confirmed" && produto === "passe" && (
        <Card className="w-full max-w-lg border-primary/30 bg-primary/5">
          <CardHeader className="space-y-4 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/15">
              <Sparkles className="h-8 w-8 text-primary" />
            </div>
            <CardTitle className="text-2xl font-bold text-foreground">
              Seu {PASSE_NOME} está liberado!
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              {fimDoPasse
                ? `Acesso a tudo até ${fimDoPasse}. Aqui está o que você desbloqueou:`
                : "Seu acesso completo está ativo. Aqui está o que você desbloqueou:"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ul className="space-y-2.5">
              {RECURSOS_PRO.map((feature) => (
                <li key={feature} className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15">
                    <Check className="h-3 w-3 text-primary" />
                  </div>
                  <span className="text-sm text-foreground">{feature}</span>
                </li>
              ))}
            </ul>
            <p className="rounded-lg border border-border bg-background p-3 text-sm text-muted-foreground">
              O Passe é pagamento único e não renova sozinho.
              {fimDoPasse ? ` Depois de ${fimDoPasse}, sua conta volta ao plano grátis, sem cobrança.` : ""}
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <Button asChild className="w-full gap-2">
                <Link href={onboardingPendente ? "/dashboard?onboarding=true" : "/dashboard"}>
                  Ir pro meu painel
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" className="w-full">
                <Link href="/dashboard/simulados">
                  {primeiroSimulado ? "Fazer meu primeiro simulado" : "Fazer um simulado"}
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {status === "confirmed" && produto === "pro" && plano && (
        <Card className="w-full max-w-lg border-primary/30 bg-primary/5">
          <CardHeader className="space-y-4 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/15">
              <Sparkles className="h-8 w-8 text-primary" />
            </div>
            <CardTitle className="text-2xl font-bold text-foreground">
              {fimDoTeste ? `Seu teste do ${NOME_PLANO[plano]} começou!` : `Bem-vindo ao plano ${NOME_PLANO[plano]}!`}
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              {fimDoTeste
                ? `Acesso completo até ${fimDoTeste}. Aqui está o que você desbloqueou:`
                : "Seu acesso completo está ativo. Aqui está o que você desbloqueou:"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ul className="space-y-2.5">
              {RECURSOS_PRO.map((feature) => (
                <li key={feature} className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15">
                    <Check className="h-3 w-3 text-primary" />
                  </div>
                  <span className="text-sm text-foreground">{feature}</span>
                </li>
              ))}
            </ul>
            {fimDoTeste && (
              <p className="rounded-lg border border-border bg-background p-3 text-sm text-muted-foreground">
                Para continuar no Pro depois do teste, escolha Pix ou cartão no seu perfil até {fimDoTeste}.
                Se não escolher, sua conta volta ao plano grátis sozinha, sem cobrança.
              </p>
            )}
            <div className="flex flex-col gap-2 pt-2">
              <Button asChild className="w-full gap-2">
                <Link href={onboardingPendente ? "/dashboard?onboarding=true" : "/dashboard"}>
                  Ir pro meu painel
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" className="w-full">
                <Link href="/dashboard/simulados">
                  {primeiroSimulado ? "Fazer meu primeiro simulado" : "Fazer um simulado"}
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {status === "pix_pendente" && (
        <Card className="w-full max-w-md border-border text-center">
          <CardHeader className="space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
              <QrCode className="h-8 w-8 text-primary" />
            </div>
            <CardTitle className="text-xl font-bold text-foreground">
              Esperando a confirmação do Pix
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Assim que o banco confirmar, {oQueLibera} é liberado aqui mesmo. Se preferir, pode
              fechar esta página: você recebe um e-mail quando o acesso for liberado.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" aria-label="Verificando" />
          </CardContent>
        </Card>
      )}

      {status === "pix_demorou" && (
        <Card className="w-full max-w-md border-amber-500/30 bg-amber-500/5 text-center">
          <CardHeader className="space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/15">
              <Clock className="h-8 w-8 text-amber-500" />
            </div>
            <CardTitle className="text-xl font-bold text-foreground">
              Ainda não recebemos o Pix
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Se você já pagou, {oQueLibera} é liberado em instantes e você recebe um e-mail. Se
              ainda não pagou, o código continua valendo por algumas horas no app do banco. Se ele
              expirar, é só gerar outro.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button onClick={() => window.location.reload()} className="w-full gap-2">
              <RefreshCw className="h-4 w-4" />
              Verificar de novo
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link href="/dashboard">Ir pro painel</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {status === "timeout" && (
        <Card className="w-full max-w-md border-amber-500/30 bg-amber-500/5 text-center">
          <CardHeader className="space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/15">
              <Clock className="h-8 w-8 text-amber-500" />
            </div>
            <CardTitle className="text-xl font-bold text-foreground">
              Estamos liberando seu acesso
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              {produto === "passe"
                ? `A Stripe já aceitou seu pagamento. Em alguns minutos ${oQueLibera} aparece no seu painel.`
                : "A Stripe já aceitou sua assinatura. Em alguns minutos o Pro aparece no seu painel."}{" "}
              Recarregue esta página ou vá pro painel.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button onClick={() => window.location.reload()} className="w-full gap-2">
              <RefreshCw className="h-4 w-4" />
              Atualizar página
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link href="/dashboard">Ir pro painel</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {status === "nao_concluido" && (
        <Card className="w-full max-w-md border-border text-center">
          <CardHeader className="space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-muted">
              <XCircle className="h-8 w-8 text-muted-foreground" />
            </div>
            <CardTitle className="text-xl font-bold text-foreground">
              {produto === "passe" ? "A compra não foi concluída" : "A assinatura não foi concluída"}
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Nada foi cobrado. Se quiser, é só tentar de novo.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button asChild className="w-full">
              <Link href="/dashboard/assinar">Tentar de novo</Link>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link href="/dashboard">Ir pro painel</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {status === "error" && (
        <Card className="w-full max-w-md border-destructive/30 bg-destructive/5 text-center">
          <CardHeader className="space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-destructive/15">
              <AlertTriangle className="h-8 w-8 text-destructive" />
            </div>
            <CardTitle className="text-xl font-bold text-foreground">
              Não conseguimos confirmar
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Houve um problema ao confirmar sua sessão. Se você concluiu o pagamento, seu plano pode estar ativo. Vá pro dashboard ou entre em contato com o suporte.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button asChild className="w-full">
              <Link href="/dashboard">Ir pro dashboard</Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
