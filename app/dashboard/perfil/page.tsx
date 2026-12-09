"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { User, Mail, Lock, Trophy, BookOpen, Target, Loader2, ExternalLink, ArrowRight, Sparkles, MessageCircle, AlertTriangle } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { getClientUser } from "@/lib/auth-client"
import { whatsappSupportUrl } from "@/lib/support"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import Link from "next/link"
import { PASSE_NOME, PRECO_PRO, dataPorExtenso, passeAVenda, passeAtivo, planoDeAcesso } from "@/lib/planos"
import { parseDbDate } from "@/lib/datas"
import { getTrialState, isTrialEnabledClient, type TrialUser } from "@/lib/trial"
import { fotoDoPerfil, iniciaisDoNome } from "@/lib/avatar"
import { mensagemDeSenha } from "@/lib/auth-erros"
import type { FormaDePagamento } from "@/lib/services/forma-de-pagamento"

function descreverForma(forma: FormaDePagamento): string {
  if (forma.tipo === "pix") return "Pix, no débito automático"
  if (forma.tipo === "cartao") {
    const marca = forma.marca ? forma.marca.charAt(0).toUpperCase() + forma.marca.slice(1) : null
    return ["cartão", marca, forma.final ? `final ${forma.final}` : null].filter(Boolean).join(" ")
  }
  return "forma de pagamento salva"
}

async function buscarForma(): Promise<FormaDePagamento | null | undefined> {
  try {
    const res = await fetch("/api/stripe/forma-de-pagamento")
    if (!res.ok) return undefined
    return ((await res.json()).forma as FormaDePagamento | null) ?? null
  } catch {
    return undefined
  }
}

export default function PerfilPage() {
  const [isEditing, setIsEditing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [confirmSair, setConfirmSair] = useState(false)
  const [nome, setNome] = useState("")
  const [email, setEmail] = useState("")
  const [dataCadastro, setDataCadastro] = useState("")
  const [foto, setFoto] = useState<string | null>(null)
  const [novaSenha, setNovaSenha] = useState("")
  const [confirmarSenha, setConfirmarSenha] = useState("")
  // taxaAcerto null = sem amostra de treino suficiente (o diagnóstico não conta).
  const [stats, setStats] = useState<{
    simuladosFeitos: number
    questoesResolvidas: number
    taxaAcerto: number | null
  }>({ simuladosFeitos: 0, questoesResolvidas: 0, taxaAcerto: null })
  const [plano, setPlano] = useState<"free" | "pro" | "aprovacao">("free")
  const [stripeCustomerId, setStripeCustomerId] = useState<string | null>(null)
  const [abrindoPortal, setAbrindoPortal] = useState(false)
  const [trialUser, setTrialUser] = useState<TrialUser>({
    plano: "free",
    trial_used: false,
    subscription_status: "active",
    trial_ends_at: null,
  })
  const [cancelAtPeriodEnd, setCancelAtPeriodEnd] = useState(false)
  // Fim do Passe 48º, quando o aluno comprou. O `plano` continua "free" para ele.
  const [acessoAte, setAcessoAte] = useState<string | null>(null)
  // undefined = não deu para saber (a consulta falhou); null = não tem forma.
  const [forma, setForma] = useState<FormaDePagamento | null | undefined>(undefined)
  const [abrindoForma, setAbrindoForma] = useState(false)

  useEffect(() => {
    async function init() {
      const user = await getClientUser()
      if (!user) return

      setEmail(user.email ?? "")
      setNome(user.user_metadata?.nome ?? user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "")
      // 160px porque o avatar tem 80 CSS px e a maioria das telas é 2x.
      setFoto(fotoDoPerfil(user.user_metadata, 160))
      setDataCadastro(new Date(user.created_at).toLocaleDateString("pt-BR", {
        day: "2-digit", month: "short", year: "numeric"
      }))

      // ✅ Sem userId na chamada — API obtém do Auth
      const [dashRes, simuladosRes, usuarioRes, formaAtual] = await Promise.all([
        fetch("/api/dashboard"),
        // Simulados FINALIZADOS (acertos preenchido) — inclui os de nota zero,
        // igual às telas de Simulados e Desempenho. `.gt("acertos", 0)` aqui
        // fazia um 0/80 legítimo sumir da contagem.
        supabase.from("simulados").select("id", { count: "exact" }).eq("user_id", user.id).not("acertos", "is", null),
        supabase
          .from("users")
          .select("plano, stripe_customer_id, trial_used, trial_ends_at, subscription_status, cancel_at_period_end, acesso_ate")
          .eq("id", user.id)
          .single(),
        // Junto das outras: para quem está no grátis a rota responde sem ir à Stripe.
        buscarForma(),
      ])

      const dashData = await dashRes.json()

      if (dashRes.ok) {
        setStats({
          simuladosFeitos: simuladosRes.count ?? 0,
          questoesResolvidas: dashData.resumo?.totalRespondidas ?? 0,
          taxaAcerto: dashData.resumo?.taxaGeralAcerto ?? null,
        })
      }

      const row = usuarioRes.data
      const userPlano = (row?.plano as "free" | "pro" | "aprovacao") ?? "free"
      setPlano(userPlano)
      setStripeCustomerId(row?.stripe_customer_id ?? null)
      setTrialUser({
        plano: userPlano,
        trial_used: row?.trial_used ?? false,
        subscription_status: row?.subscription_status ?? "active",
        trial_ends_at: row?.trial_ends_at ?? null,
      })
      setCancelAtPeriodEnd(row?.cancel_at_period_end ?? false)
      setAcessoAte(row?.acesso_ate ?? null)
      setForma(formaAtual)

      setLoading(false)

      // Volta do Checkout em modo setup. Quem grava a forma é o webhook, que pode
      // chegar um pouco depois desta tela: por isso uma segunda consulta.
      if (new URLSearchParams(window.location.search).get("forma") === "salva") {
        window.history.replaceState(null, "", window.location.pathname)
        toast.success("Forma de pagamento salva.")
        setTimeout(async () => {
          const depois = await buscarForma()
          if (depois !== undefined) setForma(depois)
        }, 3000)
      }
    }
    init()
  }, [])

  const handlePortal = async () => {
    setAbrindoPortal(true)
    try {
      const res = await fetch("/api/stripe/portal", { method: "POST" })
      const data = await res.json()
      if (data.url) {
        window.location.href = data.url
      } else {
        toast.error("Erro ao acessar o portal. Tente novamente.")
      }
    } catch {
      toast.error("Erro inesperado.")
    } finally {
      setAbrindoPortal(false)
    }
  }

  // Pix ou cartão pelo Checkout em modo setup. O Pix não passa pelo portal: lá
  // o mandato sairia com o teto padrão de R$ 400 da Stripe.
  const handleFormaDePagamento = async () => {
    setAbrindoForma(true)
    try {
      const res = await fetch("/api/stripe/forma-de-pagamento", { method: "POST" })
      const data = await res.json()
      if (data.url) {
        window.location.href = data.url
      } else {
        toast.error("Não foi possível abrir a escolha da forma de pagamento. Tente novamente.")
      }
    } catch {
      toast.error("Erro inesperado.")
    } finally {
      setAbrindoForma(false)
    }
  }

  const handleSalvar = async () => {
    setSalvando(true)
    try {
      const updates: any = { data: { nome, full_name: nome } }

      if (novaSenha) {
        // As mesmas três regras do cadastro e da tela de nova senha. Aqui só
        // havia o tamanho, então "abcdefgh" passava na tela e era recusada pelo
        // Supabase com o erro em inglês.
        if (novaSenha.length < 8 || !/[A-Z]/.test(novaSenha) || !/[0-9]/.test(novaSenha)) {
          toast.error("A nova senha precisa ter pelo menos 8 caracteres, uma letra maiúscula e um número.")
          setSalvando(false)
          return
        }
        if (novaSenha !== confirmarSenha) {
          toast.error("As senhas não coincidem.")
          setSalvando(false)
          return
        }
        updates.password = novaSenha
      }

      const { error } = await supabase.auth.updateUser(updates)

      if (error) {
        toast.error(mensagemDeSenha(error) ?? "Não foi possível salvar as alterações. Tente de novo.")
      } else {
        toast.success("Perfil atualizado com sucesso!")
        setIsEditing(false)
        setNovaSenha("")
        setConfirmarSenha("")
      }
    } catch {
      toast.error("Erro inesperado ao salvar.")
    } finally {
      setSalvando(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Perfil</h1>
        <p className="text-muted-foreground">Gerencie suas informações pessoais</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Informações Pessoais</CardTitle>
                  <CardDescription>Atualize seus dados de perfil</CardDescription>
                </div>
                {isEditing ? (
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => { setIsEditing(false); setNovaSenha(""); setConfirmarSenha("") }} disabled={salvando}>
                      Cancelar
                    </Button>
                    <Button onClick={handleSalvar} disabled={salvando}>
                      {salvando ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Salvando...</> : "Salvar"}
                    </Button>
                  </div>
                ) : (
                  <Button variant="outline" onClick={() => setIsEditing(true)}>Editar</Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center gap-4">
                <Avatar className="h-20 w-20">
                  {foto && (
                    <AvatarImage
                      src={foto}
                      alt={`Foto de ${nome}`}
                      // Sem Referer: o endereço da tela do perfil não precisa
                      // chegar ao servidor de imagens do Google.
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <AvatarFallback className="bg-primary text-primary-foreground text-2xl">
                    {iniciaisDoNome(nome)}
                  </AvatarFallback>
                </Avatar>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="nome">Nome completo</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} disabled={!isEditing} className="pl-10" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">E-mail</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="email" type="email" value={email} disabled className="pl-10 opacity-60" />
                  </div>
                  <p className="text-xs text-muted-foreground">O e-mail não pode ser alterado</p>
                </div>
              </div>

              <Separator />

              <div>
                <h4 className="mb-4 font-medium text-foreground">Alterar Senha</h4>
                <div className="grid gap-4 sm:grid-cols-2 max-w-xl">
                  <div className="space-y-2">
                    <Label htmlFor="nova-senha">Nova senha</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="nova-senha"
                        type="password"
                        autoComplete="new-password"
                        placeholder="Mínimo 8 caracteres"
                        value={novaSenha}
                        onChange={(e) => setNovaSenha(e.target.value)}
                        disabled={!isEditing}
                        className="pl-10"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmar-senha">Confirmar nova senha</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="confirmar-senha"
                        type="password"
                        autoComplete="new-password"
                        placeholder="Repita a nova senha"
                        value={confirmarSenha}
                        onChange={(e) => setConfirmarSenha(e.target.value)}
                        disabled={!isEditing}
                        className={`pl-10 ${isEditing && confirmarSenha && novaSenha !== confirmarSenha ? "border-destructive" : ""}`}
                      />
                    </div>
                    {isEditing && confirmarSenha && novaSenha !== confirmarSenha && (
                      <p className="text-xs text-destructive">As senhas não coincidem</p>
                    )}
                  </div>
                  {isEditing && (
                    <p className="text-xs text-muted-foreground sm:col-span-2">Deixe em branco para manter a senha atual</p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Seu Plano</CardTitle>
              <CardDescription>Detalhes da sua assinatura</CardDescription>
            </CardHeader>
            <CardContent>
              {(() => {
                const trialState = getTrialState(trialUser, isTrialEnabledClient())
                const passeAte = passeAtivo(acessoAte) ? dataPorExtenso(parseDbDate(acessoAte!)) : null

                // Passe 48º: pagamento único, sem nada para gerenciar. Vem antes do
                // teste porque comprar o Passe encerra o teste: se o perfil abrir
                // no instante entre um e outro, o que vale já é o Passe.
                if (passeAte && (plano === "free" || trialState.type === "in_trial")) {
                  return (
                    <div className="space-y-2 rounded-lg border border-primary bg-primary/5 p-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-lg font-semibold text-foreground">{PASSE_NOME}</span>
                        <Badge className="bg-primary">Ativo</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Seu acesso é pelo Passe, com tudo liberado até {passeAte}. Pagamento único, sem
                        renovação: depois disso, a conta volta ao plano grátis, sem cobrança.
                      </p>
                    </div>
                  )
                }

                if (trialState.type === "in_trial") {
                  const fimDate = trialState.endsAt.toLocaleDateString("pt-BR", { day: "2-digit", month: "long" })
                  const dias = `${trialState.daysLeft} ${trialState.daysLeft === 1 ? "dia" : "dias"}`
                  // O teste começa sem forma de pagamento. A forma salva vem da
                  // Stripe (`forma`); se a consulta falhou (undefined), o texto
                  // vale para os dois casos e não afirma qual é o do aluno.
                  return (
                    <div className="space-y-3 rounded-lg border border-primary bg-primary/5 p-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-lg font-semibold text-foreground">Plano Pro</span>
                          <Badge className="bg-primary gap-1">
                            <Sparkles className="h-3 w-3" /> Trial
                          </Badge>
                          {cancelAtPeriodEnd && <Badge variant="outline">Cancelado</Badge>}
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {cancelAtPeriodEnd
                            ? `Encerra em ${dias} (${fimDate}), sem cobrança.`
                            : `Teste grátis até ${fimDate} (${dias}).`}
                        </p>
                        {!cancelAtPeriodEnd && (
                          <p className="mt-2 text-sm text-muted-foreground">
                            {forma
                              ? `Forma de pagamento: ${descreverForma(forma)}. Depois do teste, a assinatura segue por ${PRECO_PRO}/mês.`
                              : forma === null
                                ? `Você ainda não escolheu Pix ou cartão. Sem forma de pagamento, a conta volta ao grátis em ${fimDate}, sem cobrança. Com ela, a assinatura segue por ${PRECO_PRO}/mês.`
                                : `Para continuar no Pro depois do teste, escolha Pix ou cartão. Sem forma de pagamento, a conta volta ao grátis em ${fimDate}, sem cobrança. Com ela, a assinatura segue por ${PRECO_PRO}/mês.`}
                          </p>
                        )}
                      </div>
                      {stripeCustomerId && (
                        <div className="flex flex-wrap gap-2">
                          {!cancelAtPeriodEnd && (
                            <Button onClick={handleFormaDePagamento} disabled={abrindoForma} className="gap-1.5">
                              {abrindoForma ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
                              {forma ? "Trocar forma de pagamento" : "Escolher Pix ou cartão"}
                            </Button>
                          )}
                          <Button variant="outline" onClick={() => handlePortal()} disabled={abrindoPortal} className="gap-1.5">
                            {abrindoPortal ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
                            {cancelAtPeriodEnd ? "Reativar" : "Gerenciar"}
                          </Button>
                        </div>
                      )}
                    </div>
                  )
                }

                if (plano === "free") {
                  return (
                    <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 p-4 gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-semibold text-foreground">Plano Grátis</span>
                          <Badge variant="secondary">Ativo</Badge>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">Até 10 questões por dia · 1 simulado completo</p>
                      </div>
                      {/* Durante a venda do Passe ele é a única oferta paga, e o
                          teste do Pro nem chega a ser elegível (`proAVenda`). */}
                      {passeAVenda() ? (
                        <Button asChild className="shrink-0">
                          <Link href="/dashboard/assinar" className="gap-1.5">
                            Ver o {PASSE_NOME} <ArrowRight className="h-4 w-4" />
                          </Link>
                        </Button>
                      ) : trialState.type === "eligible" ? (
                        <Button asChild className="shrink-0">
                          <Link href="/dashboard/perfil/trial" className="gap-1.5">
                            <Sparkles className="h-4 w-4" /> Testar Pro 7 dias grátis
                          </Link>
                        </Button>
                      ) : (
                        <Button asChild className="shrink-0">
                          <Link href="/dashboard/assinar" className="gap-1.5">
                            Fazer upgrade <ArrowRight className="h-4 w-4" />
                          </Link>
                        </Button>
                      )}
                    </div>
                  )
                }

                // O card do plano pago tem TRÊS estados, e mostrava um só. O campo
                // `plano` não distingue nenhum deles: quem está em `past_due` e quem
                // já pediu cancelamento seguem ambos com `plano = "pro"` de propósito
                // (carência e período já pago, respectivamente). O resultado era um
                // selo verde de "Ativo" para quem tinha acabado de receber "sua
                // cobrança falhou" e vinha aqui justamente para resolver.
                //
                // Nenhum dos dois avisos traz data: o `users` não guarda o fim do
                // período nem a próxima tentativa. Prometer "até 08/09" exigiria
                // gravar isso pelo webhook — sem o dado, a frase fica sem data em
                // vez de ganhar uma inventada.
                const emAtraso = trialUser.subscription_status === "past_due"
                const semRenovacao = !emAtraso && cancelAtPeriodEnd

                const estado = emAtraso
                  ? {
                      caixa: "border-amber-500/40 bg-amber-500/5",
                      selo: (
                        <Badge className="bg-amber-500 text-amber-950 gap-1 hover:bg-amber-500">
                          <AlertTriangle className="h-3 w-3" /> Pagamento pendente
                        </Badge>
                      ),
                      descricao: "Sua última cobrança não passou. O acesso segue liberado enquanto tentamos de novo.",
                      // "pagamento", não "cartão": parte dos assinantes paga com Pix.
                      acao: "Atualizar pagamento",
                      variante: "default" as const,
                    }
                  : semRenovacao
                    ? {
                        caixa: "border-border bg-muted/30",
                        selo: <Badge variant="outline">Cancelado</Badge>,
                        descricao: "Sem renovação automática. Seu acesso continua até o fim do período já pago.",
                        acao: "Reativar",
                        variante: "default" as const,
                      }
                    : {
                        caixa: "border-primary bg-primary/5",
                        selo: <Badge className="bg-primary">Ativo</Badge>,
                        descricao:
                          plano === "pro"
                            ? "Questões ilimitadas · Simulados completos"
                            : "Tudo do Pro · Suporte prioritário",
                        acao: "Gerenciar",
                        variante: "outline" as const,
                      }

                // O portal ("Gerenciar") ficou só com cartão, então quem está ativo
                // troca para Pix por aqui. Em atraso o caminho segue sendo o portal,
                // que também mostra a fatura em aberto.
                const podeTrocarForma = !!stripeCustomerId && !emAtraso && !semRenovacao

                return (
                  <div className={`rounded-lg border p-4 ${estado.caixa}`}>
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-lg font-semibold text-foreground">
                            {plano === "pro" ? "Plano Pro" : "Plano Aprovação"}
                          </span>
                          {estado.selo}
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">{estado.descricao}</p>
                        {forma && !semRenovacao && (
                          <p className="mt-1 text-sm text-muted-foreground">Pagamento: {descreverForma(forma)}</p>
                        )}
                        {passeAte && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            Você também tem o {PASSE_NOME}, com acesso até {passeAte}.
                          </p>
                        )}
                      </div>
                      {stripeCustomerId && (
                        <Button
                          variant={estado.variante}
                          onClick={() => handlePortal()}
                          disabled={abrindoPortal}
                          className="gap-1.5 shrink-0"
                        >
                          {abrindoPortal ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
                          {estado.acao}
                        </Button>
                      )}
                    </div>
                    {podeTrocarForma && (
                      <Button
                        variant="link"
                        onClick={handleFormaDePagamento}
                        disabled={abrindoForma}
                        className="mt-2 h-auto gap-1.5 px-0"
                      >
                        {abrindoForma && <Loader2 className="h-4 w-4 animate-spin" />}
                        Trocar forma de pagamento
                      </Button>
                    )}
                  </div>
                )
              })()}
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                {planoDeAcesso(plano, acessoAte) === "free"
                  ? [["10/dia", "Questões"], ["—", "Simulados"], ["Básico", "Plano de estudos"]].map(([v, l]) => (
                      <div key={l} className="rounded-lg border border-border p-4 text-center">
                        <p className="text-2xl font-bold text-muted-foreground">{v}</p>
                        <p className="text-xs text-muted-foreground">{l}</p>
                      </div>
                    ))
                  : [["Ilimitado", "Questões"], ["Ilimitado", "Simulados"], ["Dinâmico", "Plano de estudos"]].map(([v, l]) => (
                      <div key={l} className="rounded-lg border border-border p-4 text-center">
                        <p className="text-2xl font-bold text-primary">{v}</p>
                        <p className="text-xs text-muted-foreground">{l}</p>
                      </div>
                    ))
                }
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="text-base">Suas Conquistas</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {[
                { icon: Trophy, value: stats.simuladosFeitos, label: "Simulados realizados" },
                { icon: BookOpen, value: stats.questoesResolvidas.toLocaleString("pt-BR"), label: "Questões resolvidas" },
                { icon: Target, value: stats.taxaAcerto === null ? "—" : `${stats.taxaAcerto}%`, label: "Taxa de acerto geral" },
              ].map(({ icon: Icon, value, label }) => (
                <div key={label} className="flex items-center gap-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                    <Icon className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground">{value}</p>
                    <p className="text-xs text-muted-foreground">{label}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageCircle className="h-5 w-5 text-[#25D366]" />
                Precisa de ajuda?
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Fale com nosso suporte direto pelo WhatsApp. Respondemos em horário comercial.
              </p>
              <Button asChild className="w-full bg-[#25D366] hover:bg-[#1FB855] text-white">
                <a href={whatsappSupportUrl()} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4 mr-2" />
                  Abrir conversa
                </a>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Informações da Conta</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Membro desde</span>
                <span className="text-sm font-medium text-foreground">{dataCadastro}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Status</span>
                <Badge variant="secondary" className="bg-primary/10 text-primary">Ativo</Badge>
              </div>
              <Separator />
              <Button
                variant="ghost"
                className="w-full text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => setConfirmSair(true)}
              >
                Sair da conta
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmSair}
        onOpenChange={setConfirmSair}
        title="Sair da conta?"
        description="Você será redirecionado para a página de login."
        confirmLabel="Sair"
        onConfirm={async () => {
          await supabase.auth.signOut()
          window.location.href = "/login"
        }}
      />
    </div>
  )
}