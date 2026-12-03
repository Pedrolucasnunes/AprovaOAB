"use client"

import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, QrCode, Sparkles } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getClientUser } from "@/lib/auth-client"
import { parseDbDate } from "@/lib/datas"
import {
  PASSE_ACESSO_ATE_TEXTO,
  PASSE_NOME,
  PASSE_VENDA_ATE_TEXTO,
  PIX_TETO_PRO_CENTAVOS,
  PRECO_PASSE,
  PRECO_PRO,
  RECURSOS_PRO,
  dataPorExtenso,
  formatarBRL,
  passeAVenda,
  situacaoDoPasse,
} from "@/lib/planos"
import { supabase } from "@/lib/supabase"
import { getTrialState, isTrialEnabledClient, type TrialUser } from "@/lib/trial"

// A página de compra de quem já tem conta. Existe porque o upgrade levava
// todo mundo a `/#planos`, a landing, cujo botão mandava para o cadastro, e o
// cadastro devolvia o logado ao painel: de jun a dez/2026 não havia como pagar
// sem passar pelo trial. As paredes, o perfil e os botões da landing (via
// proxy) chegam aqui.
//
// Enquanto o Passe 48º está à venda (`PASSE_VENDA_ATE`), ele é a oferta
// principal e o Pro mensal vem como segunda opção. Depois, a página volta a
// ser só a do Pro.

type Situacao =
  | { tipo: "carregando" }
  /** Pode comprar o Passe. `de` diz de onde vem, para os avisos certos. */
  | { tipo: "passe"; de: "livre" | "em_teste" | "assinatura_acabando"; trialDisponivel: boolean }
  /** Fora da venda do Passe, no grátis: a página do Pro. */
  | { tipo: "pro"; trialDisponivel: boolean }
  | { tipo: "tem_passe"; ate: string }
  | { tipo: "ja_assina"; emTeste: boolean }

export default function AssinarPage() {
  const router = useRouter()
  const [situacao, setSituacao] = useState<Situacao>({ tipo: "carregando" })
  const [abrindo, setAbrindo] = useState<"passe" | "pro" | null>(null)

  useEffect(() => {
    async function init() {
      const user = await getClientUser()
      if (!user) {
        router.replace("/login?redirect=/dashboard/assinar")
        return
      }

      const { data } = await supabase
        .from("users")
        .select("plano, trial_used, subscription_status, trial_ends_at, cancel_at_period_end, acesso_ate")
        .eq("id", user.id)
        .single()

      const trialUser: TrialUser = {
        plano: (data?.plano as TrialUser["plano"]) ?? "free",
        trial_used: data?.trial_used ?? false,
        subscription_status: data?.subscription_status ?? "active",
        trial_ends_at: data?.trial_ends_at ?? null,
      }
      const trialDisponivel = getTrialState(trialUser, isTrialEnabledClient()).type === "eligible"
      const doPasse = situacaoDoPasse({
        plano: data?.plano,
        subscription_status: data?.subscription_status,
        cancel_at_period_end: data?.cancel_at_period_end,
        acesso_ate: data?.acesso_ate,
      })

      if (doPasse === "tem_passe") {
        setSituacao({ tipo: "tem_passe", ate: dataPorExtenso(parseDbDate(data!.acesso_ate)) })
      } else if (doPasse === "assina") {
        setSituacao({ tipo: "ja_assina", emTeste: false })
      } else if (passeAVenda()) {
        setSituacao({ tipo: "passe", de: doPasse, trialDisponivel })
      } else if (doPasse === "livre") {
        setSituacao({ tipo: "pro", trialDisponivel })
      } else {
        setSituacao({ tipo: "ja_assina", emTeste: doPasse === "em_teste" })
      }
    }
    init()
  }, [router])

  const abrirPagamento = async (qual: "passe" | "pro") => {
    setAbrindo(qual)
    try {
      const res =
        qual === "passe"
          ? await fetch("/api/stripe/passe", { method: "POST" })
          : await fetch("/api/stripe/checkout", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ plano: "pro" }),
            })
      const data = await res.json()
      if (res.ok && data.url) {
        window.location.href = data.url
        return
      }
      toast.error(data.error ?? "Não foi possível abrir o pagamento. Tente de novo em instantes.")
      setAbrindo(null)
    } catch {
      toast.error("Falha de rede ao abrir o pagamento. Verifique sua conexão.")
      setAbrindo(null)
    }
  }

  if (situacao.tipo === "carregando") {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (situacao.tipo === "tem_passe") {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Você já tem o {PASSE_NOME}</CardTitle>
            <CardDescription>
              Seu acesso a tudo vai até {situacao.ate}. Não precisa fazer mais nada.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/dashboard">Ir para o painel</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (situacao.tipo === "ja_assina") {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Você já tem acesso ao Pro</CardTitle>
            <CardDescription>
              {situacao.emTeste
                ? "Você está no teste grátis. Para continuar no Pro depois dele, escolha Pix ou cartão no seu perfil."
                : "Sua assinatura está no seu perfil, onde dá para trocar a forma de pagamento ou cancelar."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/dashboard/perfil">Ver minha assinatura</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const voltar = (
    <Button variant="ghost" asChild className="-ml-2">
      <Link href="/dashboard">
        <ArrowLeft className="mr-1 h-4 w-4" /> Voltar ao painel
      </Link>
    </Button>
  )

  const linkDoTeste = (
    <Button asChild variant="outline" size="lg" className="w-full gap-2">
      <Link href="/dashboard/perfil/trial">
        <Sparkles className="h-4 w-4" /> Prefere testar antes? 7 dias grátis do Pro
      </Link>
    </Button>
  )

  if (situacao.tipo === "pro") {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        {voltar}

        <div>
          <h1 className="text-3xl font-extrabold text-foreground">Assinar o Pro</h1>
          <p className="mt-2 text-muted-foreground">
            Para saber se você passaria hoje, e fechar o que falta até a prova.
          </p>
        </div>

        <CartaoPro principal />
        <AvisoPixAutomatico principal />

        <div className="flex flex-col gap-3">
          <Button size="lg" onClick={() => abrirPagamento("pro")} disabled={abrindo !== null} className="w-full gap-2">
            {abrindo === "pro" ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Abrindo o pagamento...
              </>
            ) : (
              <>
                Assinar com Pix ou cartão <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
          {situacao.trialDisponivel && linkDoTeste}
        </div>
      </div>
    )
  }

  // Passe à venda: ele primeiro, o Pro mensal depois.
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {voltar}

      <div>
        <h1 className="text-3xl font-extrabold text-foreground">{PASSE_NOME}</h1>
        <p className="mt-2 text-muted-foreground">
          Tudo do Pro até {PASSE_ACESSO_ATE_TEXTO}, com um pagamento só.
        </p>
      </div>

      <Card className="border-primary bg-primary/5">
        <CardHeader>
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-4xl font-extrabold text-foreground">{PRECO_PASSE}</span>
            <span className="text-muted-foreground">pagamento único</span>
            <Badge variant="outline" className="ml-auto">
              À venda até {PASSE_VENDA_ATE_TEXTO}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {RECURSOS_PRO.map((item) => (
            <ItemDaLista key={item}>{item}</ItemDaLista>
          ))}
          <ItemDaLista>
            Sem assinatura: depois de {PASSE_ACESSO_ATE_TEXTO}, a conta volta ao grátis, sem cobrança
          </ItemDaLista>

          <div className="space-y-3 pt-3">
            <Button size="lg" onClick={() => abrirPagamento("passe")} disabled={abrindo !== null} className="w-full gap-2">
              {abrindo === "passe" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Abrindo o pagamento...
                </>
              ) : (
                <>
                  Comprar o Passe com Pix ou cartão <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
            {situacao.de === "em_teste" && (
              <p className="text-sm text-muted-foreground">
                Você está no teste grátis do Pro. Ele é encerrado na hora em que o pagamento do Passe
                for confirmado, e nada do Pro é cobrado.
              </p>
            )}
            {situacao.de === "assinatura_acabando" && (
              <p className="text-sm text-muted-foreground">
                Sua assinatura do Pro já está cancelada e acaba no fim do período pago, sem nova
                cobrança. Daí em diante, o acesso segue pelo Passe.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {situacao.de === "livre" ? (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-foreground">Prefere pagar por mês?</h2>
          <CartaoPro />
          <AvisoPixAutomatico />
          <div className="flex flex-col gap-3">
            <Button
              size="lg"
              variant="outline"
              onClick={() => abrirPagamento("pro")}
              disabled={abrindo !== null}
              className="w-full gap-2"
            >
              {abrindo === "pro" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Abrindo o pagamento...
                </>
              ) : (
                <>Assinar o Pro por {PRECO_PRO} por mês</>
              )}
            </Button>
            {situacao.trialDisponivel && linkDoTeste}
          </div>
        </div>
      ) : (
        <Card>
          <CardContent className="flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {situacao.de === "em_teste"
                ? `Prefere continuar no Pro, por ${PRECO_PRO} por mês? Escolha Pix ou cartão no seu perfil.`
                : "Prefere voltar a assinar o Pro? Dá para reativar no seu perfil."}
            </p>
            <Button asChild variant="outline" className="shrink-0">
              <Link href="/dashboard/perfil">Ir para o perfil</Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function ItemDaLista({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
      <p className="text-sm text-foreground">{children}</p>
    </div>
  )
}

/** `principal`: o Pro é a oferta da página (fora da venda do Passe). */
function CartaoPro({ principal = false }: { principal?: boolean }) {
  return (
    <Card className={principal ? "border-primary/30" : undefined}>
      <CardHeader>
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-4xl font-extrabold text-foreground">{PRECO_PRO}</span>
          <span className="text-muted-foreground">por mês</span>
          <Badge variant="outline" className="ml-auto">Sem fidelidade</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {RECURSOS_PRO.map((item) => (
          <ItemDaLista key={item}>{item}</ItemDaLista>
        ))}
      </CardContent>
    </Card>
  )
}

function AvisoPixAutomatico({ principal = false }: { principal?: boolean }) {
  return (
    <Card className={principal ? "border-primary/30 bg-primary/5" : "bg-muted/30"}>
      <CardContent className="flex items-start gap-3 p-6">
        <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="space-y-1">
          <p className="text-sm font-medium text-foreground">Pix ou cartão</p>
          <p className="text-sm text-muted-foreground">
            No Pix Automático você autoriza o débito mensal uma vez, no app do seu banco. O banco
            mostra um teto de {formatarBRL(PIX_TETO_PRO_CENTAVOS)} por mês: é o limite autorizado,
            não o valor cobrado, que é {PRECO_PRO}. Cancele quando quiser, direto no seu perfil.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
