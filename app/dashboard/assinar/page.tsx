"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, QrCode, Sparkles } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getClientUser } from "@/lib/auth-client"
import { PIX_TETO_PRO_CENTAVOS, PRECO_PRO, RECURSOS_PRO, formatarBRL } from "@/lib/planos"
import { supabase } from "@/lib/supabase"
import { getTrialState, isTrialEnabledClient, type TrialUser } from "@/lib/trial"

// A página de assinatura de quem já tem conta. Existe porque o upgrade levava
// todo mundo a `/#planos`, a landing, cujo botão mandava para o cadastro, e o
// cadastro devolvia o logado ao painel: de jun a dez/2026 não havia como pagar
// sem passar pelo trial. As paredes, o perfil e o "Assinar o Pro" da landing
// (via proxy) chegam aqui.

type Situacao =
  | { tipo: "carregando" }
  | { tipo: "free"; trialDisponivel: boolean }
  | { tipo: "ja_assina"; emTeste: boolean }

export default function AssinarPage() {
  const router = useRouter()
  const [situacao, setSituacao] = useState<Situacao>({ tipo: "carregando" })
  const [abrindo, setAbrindo] = useState(false)

  useEffect(() => {
    async function init() {
      const user = await getClientUser()
      if (!user) {
        router.replace("/login?redirect=/dashboard/assinar")
        return
      }

      const { data } = await supabase
        .from("users")
        .select("plano, trial_used, subscription_status, trial_ends_at")
        .eq("id", user.id)
        .single()

      const trialUser: TrialUser = {
        plano: (data?.plano as TrialUser["plano"]) ?? "free",
        trial_used: data?.trial_used ?? false,
        subscription_status: data?.subscription_status ?? "active",
        trial_ends_at: data?.trial_ends_at ?? null,
      }

      if (trialUser.plano !== "free") {
        setSituacao({ tipo: "ja_assina", emTeste: trialUser.subscription_status === "trialing" })
        return
      }

      const trial = getTrialState(trialUser, isTrialEnabledClient())
      setSituacao({ tipo: "free", trialDisponivel: trial.type === "eligible" })
    }
    init()
  }, [router])

  const assinar = async () => {
    setAbrindo(true)
    try {
      const res = await fetch("/api/stripe/checkout", {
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
      setAbrindo(false)
    } catch {
      toast.error("Falha de rede ao abrir o pagamento. Verifique sua conexão.")
      setAbrindo(false)
    }
  }

  if (situacao.tipo === "carregando") {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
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

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Button variant="ghost" asChild className="-ml-2">
        <Link href="/dashboard">
          <ArrowLeft className="mr-1 h-4 w-4" /> Voltar ao painel
        </Link>
      </Button>

      <div>
        <h1 className="text-3xl font-extrabold text-foreground">Assinar o Pro</h1>
        <p className="mt-2 text-muted-foreground">
          Para saber se você passaria hoje, e fechar o que falta até a prova.
        </p>
      </div>

      <Card className="border-primary/30">
        <CardHeader>
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-4xl font-extrabold text-foreground">{PRECO_PRO}</span>
            <span className="text-muted-foreground">por mês</span>
            <Badge variant="outline" className="ml-auto">Sem fidelidade</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {RECURSOS_PRO.map((item) => (
            <div key={item} className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <p className="text-sm text-foreground">{item}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border-primary/30 bg-primary/5">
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

      <div className="flex flex-col gap-3">
        <Button size="lg" onClick={assinar} disabled={abrindo} className="w-full gap-2">
          {abrindo ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Abrindo o pagamento...
            </>
          ) : (
            <>
              Assinar com Pix ou cartão <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
        {situacao.trialDisponivel && (
          <Button asChild variant="outline" size="lg" className="w-full gap-2">
            <Link href="/dashboard/perfil/trial">
              <Sparkles className="h-4 w-4" /> Prefere testar antes? 7 dias grátis
            </Link>
          </Button>
        )}
      </div>
    </div>
  )
}
