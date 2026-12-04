"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  Sparkles, CheckCircle2, Wallet, CalendarClock, XCircle,
  ArrowRight, Loader2, ArrowLeft,
} from "lucide-react"
import { supabase } from "@/lib/supabase"
import { getClientUser } from "@/lib/auth-client"
import {
  PASSE_ACESSO_ATE_TEXTO,
  PASSE_NOME,
  PASSE_VENDA_ATE_TEXTO,
  PRECO_PRO,
  dataPorExtenso,
  passeAVenda,
  passeAtivo,
} from "@/lib/planos"
import { isTrialEnabledClient } from "@/lib/trial"
import { parseDbDate } from "@/lib/datas"
import { toast } from "sonner"
import Link from "next/link"

const TRIAL_DAYS = 7

/** `verPasse`: o botão leva à compra do Passe, em vez de voltar ao perfil. */
type Bloqueio = { titulo: string; texto: string; verPasse?: boolean }

export default function TrialPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [iniciando, setIniciando] = useState(false)
  const [bloqueio, setBloqueio] = useState<Bloqueio | null>(null)

  useEffect(() => {
    async function init() {
      const user = await getClientUser()
      if (!user) {
        router.replace("/login")
        return
      }

      const { data } = await supabase
        .from("users")
        .select("plano, trial_used, subscription_status, acesso_ate")
        .eq("id", user.id)
        .single()

      const indisponivel = "Trial indisponível"
      // Com o Passe no prazo o aluno já tem tudo; o teste viraria uma
      // assinatura cobrando pelo mesmo período. A rota de checkout também recusa.
      if (passeAtivo(data?.acesso_ate)) {
        setBloqueio({
          titulo: indisponivel,
          texto: `Você já tem o ${PASSE_NOME}, com acesso a tudo até ${dataPorExtenso(parseDbDate(data!.acesso_ate))}.`,
        })
      } else if (data?.plano && data.plano !== "free") {
        setBloqueio({ titulo: indisponivel, texto: "Você já tem um plano ativo." })
      } else if (passeAVenda()) {
        // Durante a venda do Passe o teste do Pro não é oferecido (`proAVenda`,
        // lib/planos.ts). Quem chega aqui por link antigo vê a oferta que vale.
        setBloqueio({
          titulo: `Até ${PASSE_VENDA_ATE_TEXTO}, a oferta é o ${PASSE_NOME}`,
          texto: `Enquanto a venda do Passe estiver aberta, o teste grátis do Pro não está disponível. O ${PASSE_NOME} libera tudo até ${PASSE_ACESSO_ATE_TEXTO}, com um pagamento só.`,
          verPasse: true,
        })
      } else if (!isTrialEnabledClient()) {
        setBloqueio({ titulo: indisponivel, texto: "O trial está temporariamente indisponível." })
      } else if (data?.trial_used) {
        setBloqueio({ titulo: indisponivel, texto: "Você já utilizou seu período de trial." })
      }

      setLoading(false)
    }
    init()
  }, [router])

  const comecarTrial = async () => {
    setIniciando(true)
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plano: "pro", trial: true }),
      })
      const data = await res.json()
      if (data.url) {
        window.location.href = data.url
      } else {
        toast.error(data.error ?? "Erro ao iniciar o trial.")
        setIniciando(false)
      }
    } catch {
      toast.error("Erro inesperado.")
      setIniciando(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (bloqueio) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <Button variant="ghost" asChild className="-ml-2">
          <Link href="/dashboard/perfil"><ArrowLeft className="h-4 w-4 mr-1" /> Voltar ao perfil</Link>
        </Button>
        <Card>
          <CardHeader>
            <CardTitle>{bloqueio.titulo}</CardTitle>
            <CardDescription>{bloqueio.texto}</CardDescription>
          </CardHeader>
          <CardContent>
            {bloqueio.verPasse ? (
              <Button asChild>
                <Link href="/dashboard/assinar">
                  Ver o {PASSE_NOME} <ArrowRight className="h-4 w-4 ml-1" />
                </Link>
              </Button>
            ) : (
              <Button asChild>
                <Link href="/dashboard/perfil">Voltar ao perfil</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  const fimDoTeste = new Date(Date.now() + TRIAL_DAYS * 86_400_000)
    .toLocaleDateString("pt-BR", { day: "2-digit", month: "long" })

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <Button variant="ghost" asChild className="-ml-2">
        <Link href="/dashboard/perfil"><ArrowLeft className="h-4 w-4 mr-1" /> Voltar ao perfil</Link>
      </Button>

      <div>
        <Badge className="bg-primary/10 text-primary border-primary/20 mb-3" variant="outline">
          <Sparkles className="h-3 w-3 mr-1" /> 7 dias grátis
        </Badge>
        <h1 className="text-3xl font-extrabold text-foreground">
          Teste o Plano Pro grátis
        </h1>
        <p className="text-muted-foreground mt-2">
          Acesso completo por {TRIAL_DAYS} dias. Cancele a qualquer momento.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">O que está incluído</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {[
            "Questões ilimitadas no treino estratégico (sem limite diário)",
            "Simulados completos da OAB (80 questões, 5 horas)",
            "Plano de estudos dinâmico baseado no seu desempenho",
            "Histórico completo e análise por matéria",
          ].map((item) => (
            <div key={item} className="flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <p className="text-sm text-foreground">{item}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* O teste começa sem forma de pagamento (`payment_method_collection:
          if_required` no checkout). Esta tela dizia "cartão de crédito
          necessário" e prometia cobrança automática; as duas coisas deixaram
          de ser verdade. */}
      <Card className="border-primary/30 bg-primary/5">
        <CardHeader>
          <CardTitle className="text-base">Como funciona</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-3">
            <Wallet className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-foreground">Sem cartão e sem Pix para começar</p>
              <p className="text-sm text-muted-foreground">
                Você começa o teste sem informar forma de pagamento. <strong>Nada é cobrado</strong>.
              </p>
            </div>
          </div>
          <Separator />
          <div className="flex items-start gap-3">
            <CalendarClock className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-foreground">O teste vai até {fimDoTeste}</p>
              <p className="text-sm text-muted-foreground">
                Para continuar no Pro depois disso, escolha Pix ou cartão no seu perfil. A assinatura
                segue por {PRECO_PRO}/mês, e a gente avisa por e-mail 3 dias antes do fim do teste.
              </p>
            </div>
          </div>
          <Separator />
          <div className="flex items-start gap-3">
            <XCircle className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-foreground">Se não escolher, volta ao grátis</p>
              <p className="text-sm text-muted-foreground">
                Sem forma de pagamento, o teste termina sozinho em {fimDoTeste} e sua conta volta ao
                plano grátis, sem cobrança. Seu progresso fica salvo.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse sm:flex-row gap-3">
        <Button variant="outline" asChild className="flex-1">
          <Link href="/dashboard/perfil">Agora não</Link>
        </Button>
        <Button onClick={comecarTrial} disabled={iniciando} className="flex-1">
          {iniciando
            ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Abrindo checkout...</>
            : <>Começar trial grátis <ArrowRight className="h-4 w-4 ml-1" /></>
          }
        </Button>
      </div>

      <p className="text-xs text-muted-foreground text-center">
        Ao continuar, você começa um teste de {TRIAL_DAYS} dias sem cobrança. Depois dele, o Pro só
        continua se você escolher uma forma de pagamento.
      </p>
    </div>
  )
}
