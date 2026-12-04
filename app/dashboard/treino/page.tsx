"use client"

import { useState, useEffect, useMemo, useRef, Suspense } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { RadioGroupItem as AltRadio } from "@/components/ui/radio-group"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Dumbbell, Target, Lightbulb, Play, TrendingUp, TrendingDown, Sparkles,
  ChevronLeft, ChevronRight, CheckCircle2, XCircle, Loader2, X
} from "lucide-react"
import {
  conteudoDaParede, ParedeLimiteCard, ParedeRestante,
} from "@/components/dashboard/limite-diario"
import { supabase } from "@/lib/supabase"
import { getClientUser } from "@/lib/auth-client"
import { PAREDE_CTA_CLICADO, trackClient } from "@/lib/events-client"
import { resumirSessao, type DiasNoTeto } from "@/lib/limite-diario"
import { META_APROVACAO, classificarTaxa, taxaLabel, metaTextColor } from "@/lib/metrics"
import { PASSE_NOME, passeAVenda } from "@/lib/planos"
import { isTrialEnabledClient } from "@/lib/trial"

const treinoOptions = [
  { value: "5",  label: "5",  description: "Sessão focada (5-8 min)" },
  { value: "10", label: "10", description: "Treino rápido (15-20 min)" },
  { value: "20", label: "20", description: "Treino médio (30-40 min)" },
  { value: "30", label: "30", description: "Treino completo (45-60 min)" },
]

const QUANTIDADES_VALIDAS = ["5", "10", "20", "30"]
/** Menor treino que a rota aceita — abaixo disso não dá pra montar sessão. */
const MENOR_TREINO = Math.min(...QUANTIDADES_VALIDAS.map(Number))
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface MateriasRisco {
  subject_id: string
  nome: string
  taxa: number
  total?: number
  acertos?: number
  /** Tem amostra de treino pra carimbar a banda (ver /api/dashboard). */
  rotulavel?: boolean
}

interface QuestaoTreino {
  id: string
  enunciado: string
  alternativa_a: string
  alternativa_b: string
  alternativa_c: string
  alternativa_d: string
  subject_name: string
}

interface TreinoAtivo {
  questoes: QuestaoTreino[]
  distribuicao: { total: number; risco: number; geral: number }
}

interface Progresso {
  totalRespondidas: number
  taxaGeralAcerto: number | null
}

interface ResumoTreino {
  total: number
  acertos: number
  erros: number
  percentual: number
  porMateria: { nome: string; acertos: number; total: number }[]
}

export default function TreinoPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    }>
      <TreinoPageInner />
    </Suspense>
  )
}

function TreinoPageInner() {
  const searchParams = useSearchParams()
  const router = useRouter()

  const qParam = searchParams.get("quantidade")
  const materiaParam = searchParams.get("materia")
  // De onde o usuário chegou. O CTA da tela de resultado do diagnóstico manda
  // `origem=diagnostico`; a rota grava isso no evento `treino_iniciado`.
  const origemParam = searchParams.get("origem")

  const initialQuantidade = qParam && QUANTIDADES_VALIDAS.includes(qParam) ? qParam : "10"

  const [quantidadeQuestoes, setQuantidadeQuestoes] = useState(initialQuantidade)
  /** O que foi pedido antes do recuo automático — `null` quando não houve recuo. */
  const [quantidadePedida, setQuantidadePedida] = useState<number | null>(null)
  /**
   * Se a escolha partiu do usuário, e não do valor padrão da tela.
   *
   * Sem isso, "você pediu 20" apareceria pra quem nunca tocou no seletor — que
   * é inventar intenção, o mesmo defeito do recuo silencioso, só que ao
   * contrário. O aviso de ajuste continua aparecendo nos dois casos (a seleção
   * visível mudou de fato); só a afirmação sobre o que a pessoa QUIS depende
   * disto.
   */
  const escolheuQuantidade = useRef(false)
  const [materiasRisco, setMateriasRisco] = useState<MateriasRisco[]>([])
  const [progresso, setProgresso] = useState<Progresso | null>(null)
  const [loadingDados, setLoadingDados] = useState(true)
  const [materiaFiltrada, setMateriaFiltrada] = useState<{ id: string; nome: string } | null>(null)
  const [questoesHoje, setQuestoesHoje] = useState(0)
  // Teto e frequência vêm do servidor (app_config + question_attempts). A tela
  // não pode inventar o número que ela mesma anuncia: o trigger do banco lê
  // `app_config` e o 10 hardcodeado aqui mentiria assim que o valor mudasse.
  const [limiteDiario, setLimiteDiario] = useState(10)
  const [diasNoTeto, setDiasNoTeto] = useState<DiasNoTeto>({ total: 0, ultimos7: 0 })
  const [plano, setPlano] = useState<"free" | "pro" | "aprovacao">("free")
  const [trialUsed, setTrialUsed] = useState(false)
  const [temPerfilOnboarding, setTemPerfilOnboarding] = useState(false)
  const [diagnosticoCompleto, setDiagnosticoCompleto] = useState(false)

  const trialDisponivel =
    isTrialEnabledClient() && plano === "free" && !trialUsed

  const [treinoAtivo, setTreinoAtivo] = useState<TreinoAtivo | null>(null)
  const [iniciando, setIniciando] = useState(false)
  const [confirmarEncerrar, setConfirmarEncerrar] = useState(false)
  const [currentQuestion, setCurrentQuestion] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [respostas, setRespostas] = useState<
    Record<string, { acertou: boolean; correta: string; explicacao: string | null }>
  >({})
  const [verificando, setVerificando] = useState(false)
  const [limiteAtingido, setLimiteAtingido] = useState(false)
  const [resumoFinal, setResumoFinal] = useState<ResumoTreino | null>(null)

  // Tempo por questão — alimenta o filtro de baixa confiança (< 3s) no cálculo
  // do desempenho por matéria. Zera na troca de questão (a navegação vai pra
  // frente E pra trás), então mede a última exibição antes de confirmar.
  const questaoAbertaEm = useRef<number>(0)
  const questaoIdAtual = treinoAtivo?.questoes[currentQuestion]?.id
  useEffect(() => {
    questaoAbertaEm.current = performance.now()
  }, [questaoIdAtual])

  // O que a sessão barrada produziu — alimenta a copy da parede ("10 questões de
  // Constitucional — 3 certas"). Sai de `respostas`, que só tem o que o servidor
  // aceitou; nenhuma busca nova.
  const sessaoParede = useMemo(() => {
    if (!treinoAtivo) return null
    return resumirSessao(
      treinoAtivo.questoes
        .filter((q) => respostas[q.id])
        .map((q) => ({ acertou: respostas[q.id].acertou, materia: q.subject_name })),
    )
  }, [treinoAtivo, respostas])

  const paredeModal = conteudoDaParede({
    limite: limiteDiario,
    diasNoTeto,
    trialDisponivel,
    origem: "treino_modal",
    sessao: sessaoParede,
    materiaFraca: materiasRisco[0]?.nome ?? null,
  })

  useEffect(() => {
    async function init() {
      const user = await getClientUser()
      if (!user) return

      const res = await fetch("/api/dashboard")
      const data = await res.json()

      if (res.ok) {
        setMateriasRisco(data.materiasRisco ?? [])
        setProgresso(data.resumo ?? null)
        setQuestoesHoje(data.questoesHoje ?? 0)
        if (typeof data.limiteDiario === "number") setLimiteDiario(data.limiteDiario)
        if (data.diasNoTeto) setDiasNoTeto(data.diasNoTeto)
        setPlano(data.plano ?? "free")
        setTrialUsed(data.trialUsed ?? false)
        setTemPerfilOnboarding(data.temPerfilOnboarding ?? false)
        setDiagnosticoCompleto(data.diagnosticoCompleto ?? false)
      }

      // Resolver matéria filtrada via query param
      if (materiaParam && UUID_REGEX.test(materiaParam)) {
        const fromRisco = (data?.materiasRisco ?? []).find((m: MateriasRisco) => m.subject_id === materiaParam)
        if (fromRisco) {
          setMateriaFiltrada({ id: fromRisco.subject_id, nome: fromRisco.nome })
        } else {
          const { data: subjectRow } = await supabase
            .from("subjects")
            .select("id, name")
            .eq("id", materiaParam)
            .single()
          if (subjectRow) {
            setMateriaFiltrada({ id: subjectRow.id, nome: subjectRow.name })
          } else {
            setMateriaFiltrada(null)
          }
        }
      } else {
        setMateriaFiltrada(null)
      }

      setLoadingDados(false)
    }
    init()
  }, [materiaParam])

  // Free: se a quantidade selecionada não cabe mais no limite diário, recua para
  // a maior opção que ainda cabe — evita o usuário tentar iniciar um treino barrado.
  //
  // O recuo continua, mas deixa de ser silencioso: `quantidadePedida` guarda o
  // que a pessoa tinha escolhido antes do rebaixamento. Até aqui o app trocava
  // 20 por 5 sem dizer nada, destruindo a intenção sem reconhecê-la — e essa
  // intenção é exatamente o sinal de demanda que queremos enxergar.
  useEffect(() => {
    if (plano !== "free") return
    const restante = Math.max(0, limiteDiario - questoesHoje)
    if (Number(quantidadeQuestoes) > restante) {
      const valida = [...QUANTIDADES_VALIDAS].reverse().find((v) => Number(v) <= restante)
      setQuantidadePedida(Number(quantidadeQuestoes))
      if (valida) setQuantidadeQuestoes(valida)
    }
  }, [plano, questoesHoje, quantidadeQuestoes, limiteDiario])

  function limparFiltroMateria() {
    setMateriaFiltrada(null)
    router.replace("/dashboard/treino")
  }

  const iniciarTreino = async () => {
    setIniciando(true)

    const res = await fetch("/api/treino", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quantidade: Number(quantidadeQuestoes),
        ...(materiaFiltrada && { materia: materiaFiltrada.id }),
        ...(origemParam && { origem: origemParam }),
      }),
    })

    const data = await res.json()
    setIniciando(false)

    if (!res.ok) { alert(data.error); return }

    if (!data.questoes || data.questoes.length === 0) {
      alert(materiaFiltrada
        ? `Não encontramos questões disponíveis em ${materiaFiltrada.nome} — você pode ter acertado todas. Tente o modo padrão.`
        : "Não encontramos questões disponíveis. Tente outra configuração.")
      return
    }

    setTreinoAtivo(data)
    setCurrentQuestion(0)
    setAnswers({})
    setRespostas({})
  }

  const handleVerificar = async () => {
    if (!treinoAtivo) return
    const questao = treinoAtivo.questoes[currentQuestion]
    const resposta = answers[questao.id]
    if (!resposta) return

    setVerificando(true)

    // ✅ Sem userId no body — API obtém do Auth
    const res = await fetch("/api/simulados/resposta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        questionId: questao.id,
        simuladoId: null,
        resposta,
        time_spent_ms: Math.round(performance.now() - questaoAbertaEm.current),
      }),
    })

    const data = await res.json()
    setVerificando(false)

    if (res.status === 403 && data.limiteDiario) {
      setQuestoesHoje(limiteDiario)
      setLimiteAtingido(true)
      return
    }

    if (res.ok) {
      setRespostas((prev) => ({
        ...prev,
        [questao.id]: {
          acertou: data.acertou,
          correta: data.resposta_correta,
          explicacao: data.explicacao ?? null,
        },
      }))
      // Mantém o contador diário vivo — o backend já registrou esta questão.
      setQuestoesHoje((prev) => prev + 1)
    }
  }

  const encerrarTreino = () => {
    setTreinoAtivo(null)
    setResumoFinal(null)
    setAnswers({})
    setRespostas({})
    setCurrentQuestion(0)
    setLimiteAtingido(false)
    setMateriaFiltrada(null)
    router.replace("/dashboard/treino")

    fetch("/api/dashboard")
      .then(r => r.json())
      .then(d => {
        if (d.resumo) setProgresso(d.resumo)
        if (typeof d.questoesHoje === "number") setQuestoesHoje(d.questoesHoje)
      })
  }

  const concluirTreino = () => {
    if (!treinoAtivo) return

    const acertos = Object.values(respostas).filter((r) => r.acertou).length
    const total = Object.keys(respostas).length
    const erros = total - acertos
    const percentual = total > 0 ? parseFloat(((acertos / total) * 100).toFixed(1)) : 0

    const materiaMap = new Map<string, { acertos: number; total: number }>()
    for (const questao of treinoAtivo.questoes) {
      const resp = respostas[questao.id]
      if (!resp) continue
      const s = materiaMap.get(questao.subject_name) ?? { acertos: 0, total: 0 }
      s.total += 1
      if (resp.acertou) s.acertos += 1
      materiaMap.set(questao.subject_name, s)
    }

    const porMateria = Array.from(materiaMap.entries())
      .map(([nome, s]) => ({ nome, ...s }))
      .sort((a, b) => a.acertos / a.total - b.acertos / b.total)

    setTreinoAtivo(null)
    setLimiteAtingido(false)
    setResumoFinal({ total, acertos, erros, percentual, porMateria })

    fetch("/api/dashboard")
      .then(r => r.json())
      .then(d => {
        if (d.resumo) setProgresso(d.resumo)
        if (typeof d.questoesHoje === "number") setQuestoesHoje(d.questoesHoje)
      })
  }

  // ─── MODO TREINO ATIVO ────────────────────────────────────────
  if (treinoAtivo) {
    const questao = treinoAtivo.questoes[currentQuestion]
    const respostaAtual = answers[questao.id]
    const feedbackAtual = respostas[questao.id]
    const jaRespondida = !!feedbackAtual
    const respondidas = Object.keys(respostas).length
    const total = treinoAtivo.questoes.length

    const alternativas = [
      { letra: "A", texto: questao.alternativa_a },
      { letra: "B", texto: questao.alternativa_b },
      { letra: "C", texto: questao.alternativa_c },
      { letra: "D", texto: questao.alternativa_d },
    ]

    // Só permite voltar se a questão anterior ainda não foi verificada.
    // Evita o estado confuso onde o usuário volta mas não pode interagir com nada.
    const prevJaVerificada = currentQuestion > 0 && !!respostas[treinoAtivo.questoes[currentQuestion - 1].id]

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-foreground">Treino Estratégico</h1>
            <p className="text-sm text-muted-foreground">
              Questão {currentQuestion + 1} de {total} — {respondidas} respondidas
            </p>
          </div>
          <Button variant="outline" onClick={() => setConfirmarEncerrar(true)}>
            Encerrar treino
          </Button>
        </div>

        <Progress value={(respondidas / total) * 100} className="h-2" />

        <div className="flex gap-3 text-xs text-muted-foreground">
          <span className="rounded-full bg-destructive/10 px-3 py-1 text-destructive">
            {treinoAtivo.distribuicao.risco} matérias em risco
          </span>
          <span className="rounded-full bg-secondary/15 text-secondary px-3 py-1">
            {treinoAtivo.distribuicao.geral} gerais
          </span>
        </div>

        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <Badge variant="secondary">{questao.subject_name}</Badge>
            </div>

            <p className="text-foreground leading-relaxed">{questao.enunciado}</p>

            <RadioGroup
              value={respostaAtual || ""}
              onValueChange={(v) => {
                if (jaRespondida) return
                setAnswers((prev) => ({ ...prev, [questao.id]: v }))
              }}
              className="space-y-2"
            >
              {alternativas.map((alt) => (
                <div
                  key={alt.letra}
                  className={`flex items-start gap-3 rounded-lg border p-3 transition-colors ${
                    jaRespondida
                      ? alt.letra === feedbackAtual.correta
                        ? "border-primary bg-primary/5"
                        : respostaAtual === alt.letra
                        ? "border-destructive bg-destructive/5"
                        : "border-border"
                      : respostaAtual === alt.letra
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/50"
                  }`}
                >
                  <AltRadio value={alt.letra} id={`alt-${alt.letra}`} className="mt-0.5" disabled={jaRespondida} />
                  <Label htmlFor={`alt-${alt.letra}`} className="flex-1 cursor-pointer text-sm text-foreground">
                    <span className="font-medium">{alt.letra})</span> {alt.texto}
                  </Label>
                  {jaRespondida && alt.letra === feedbackAtual.correta && (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
                  )}
                  {jaRespondida && respostaAtual === alt.letra && alt.letra !== feedbackAtual.correta && (
                    <XCircle className="h-5 w-5 shrink-0 text-destructive" />
                  )}
                </div>
              ))}
            </RadioGroup>

            {/* A caixa era `bg-secondary/30` — um azul-acinzentado fixo que não
                dizia nada sobre acerto ou erro e, no tema claro, deixava o texto
                em 2,62:1 (o mínimo AA é 4,5). Agora a tinta é semântica e clara,
                igual à do Banco de Questões. */}
            {jaRespondida && (
              <div
                className={`rounded-lg border p-4 ${
                  feedbackAtual.acertou
                    ? "border-primary/30 bg-primary/5"
                    : "border-destructive/30 bg-destructive/5"
                }`}
              >
                <div className="flex items-center gap-2">
                  {feedbackAtual.acertou
                    ? <><CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-primary" /><span className="font-medium text-emerald-700 dark:text-primary">Resposta correta!</span></>
                    : <><XCircle className="h-5 w-5 text-red-700 dark:text-destructive" /><span className="font-medium text-red-700 dark:text-destructive">Resposta incorreta — gabarito: {feedbackAtual.correta}</span></>
                  }
                </div>
                {/* `text-foreground`, e não `text-muted-foreground`: a explicação
                    é o CONTEÚDO que a pessoa veio ler, não uma legenda. A
                    hierarquia dela vem do tamanho e do espaço (text-sm, recuo,
                    divisória), não de lavar a cor — que é o que a deixava
                    ilegível.

                    Some quando a questão não tem explicação: 38% do banco não
                    tem, e o buraco é uniforme entre as matérias. O sorteio do
                    treino NÃO é filtrado por isso (ele já sorteia sob três
                    restrições e encolheria mais 38%). */}
                {feedbackAtual.explicacao && (
                  <p
                    className={`mt-3 border-t pt-3 text-sm leading-relaxed text-foreground ${
                      feedbackAtual.acertou ? "border-primary/20" : "border-destructive/20"
                    }`}
                  >
                    {feedbackAtual.explicacao}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <Button
                variant="outline"
                onClick={() => setCurrentQuestion((p) => p - 1)}
                disabled={currentQuestion === 0 || prevJaVerificada}
                title={prevJaVerificada ? "Questão anterior já respondida" : undefined}
              >
                <ChevronLeft className="mr-2 h-4 w-4" /> Anterior
              </Button>

              {!jaRespondida ? (
                <Button onClick={handleVerificar} disabled={!respostaAtual || verificando}>
                  {verificando
                    ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Verificando...</>
                    : "Verificar resposta"
                  }
                </Button>
              ) : currentQuestion < total - 1 ? (
                <Button onClick={() => setCurrentQuestion((p) => p + 1)}>
                  Próxima <ChevronRight className="ml-2 h-4 w-4" />
                </Button>
              ) : (
                <Button onClick={concluirTreino} className="bg-primary">
                  <CheckCircle2 className="mr-2 h-4 w-4" /> Concluir treino
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <AlertDialog open={confirmarEncerrar} onOpenChange={setConfirmarEncerrar}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Encerrar treino?</AlertDialogTitle>
              <AlertDialogDescription>
                Seu progresso nesta sessão será perdido. As respostas já enviadas continuam salvas no seu histórico.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Continuar treinando</AlertDialogCancel>
              <AlertDialogAction onClick={encerrarTreino}>
                Encerrar mesmo assim
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* A parede no meio da sessão. O resumo vem das respostas SALVAS
            (`respostas`), não das tentadas: o 403 chega na resposta seguinte ao
            teto, e contar tentativas faria a parede dizer 11 de 10. */}
        <AlertDialog open={limiteAtingido}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{paredeModal.titulo}</AlertDialogTitle>
              <AlertDialogDescription>
                {paredeModal.corpo}
                {paredeModal.alternativa ? ` ${paredeModal.alternativa}` : ""}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel asChild>
                <Link
                  href={paredeModal.cta.href}
                  onClick={() =>
                    trackClient(PAREDE_CTA_CLICADO, {
                      estado: paredeModal.estado,
                      origem: "treino_modal",
                      destino: paredeModal.cta.destino,
                      dias_no_teto: diasNoTeto.total,
                    })
                  }
                >
                  {paredeModal.cta.label}
                </Link>
              </AlertDialogCancel>
              <AlertDialogAction onClick={concluirTreino}>
                Ver resultado do treino
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    )
  }

  // ─── RESUMO FINAL ─────────────────────────────────────────────
  if (resumoFinal) {
    const veioDoDiagnostico = materiaFiltrada !== null

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {veioDoDiagnostico ? "Dia 1 do seu plano concluído" : "Treino concluído!"}
          </h1>
          <p className="text-muted-foreground">
            {veioDoDiagnostico
              ? `Você terminou as 5 questões focadas de ${materiaFiltrada.nome}. Amanhã: revisão + 5 questões mistas.`
              : "Veja o resultado desta sessão"}
          </p>
        </div>

        <Card>
          <CardContent className="p-6 space-y-6">
            <div className="flex flex-col items-center gap-3 text-center">
              {resumoFinal.percentual >= 70
                ? <CheckCircle2 className="h-12 w-12 text-primary" />
                : <XCircle className="h-12 w-12 text-destructive" />
              }
              <div>
                <p className="text-4xl font-bold text-foreground">{resumoFinal.percentual}%</p>
                <p className="text-muted-foreground mt-1">
                  {resumoFinal.acertos} de {resumoFinal.total} questões corretas
                </p>
              </div>
              <Progress value={resumoFinal.percentual} className="w-full h-3" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-lg border border-border bg-primary/5 p-4 text-center">
                <p className="text-2xl font-bold text-primary">{resumoFinal.acertos}</p>
                <p className="text-sm text-muted-foreground">Acertos</p>
              </div>
              <div className="rounded-lg border border-border bg-destructive/5 p-4 text-center">
                <p className="text-2xl font-bold text-destructive">{resumoFinal.erros}</p>
                <p className="text-sm text-muted-foreground">Erros</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {resumoFinal.porMateria.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Desempenho por disciplina</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {resumoFinal.porMateria.map((m) => {
                const pct = m.total > 0 ? Math.round((m.acertos / m.total) * 100) : 0
                return (
                  <div key={m.nome} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-foreground">{m.nome}</span>
                      <span className="font-medium text-muted-foreground">
                        {m.acertos}/{m.total} ({pct}%)
                      </span>
                    </div>
                    <Progress
                      value={pct}
                      className={`h-2 ${pct < 60 ? "[&>div]:bg-destructive" : pct < 70 ? "[&>div]:bg-warning" : ""}`}
                    />
                  </div>
                )
              })}
            </CardContent>
          </Card>
        )}

        {veioDoDiagnostico ? (
          <>
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15">
                  <Sparkles className="h-4 w-4 text-primary" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-foreground">Próximo passo</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Gere seu plano completo de estudos no calendário pra organizar a semana.
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <Button asChild className="flex-1">
                  <Link href="/dashboard/calendario">Gerar meu plano de estudos</Link>
                </Button>
                <Button asChild variant="outline" className="flex-1">
                  <Link href="/dashboard">Voltar pro dashboard</Link>
                </Button>
              </div>
              <Button asChild variant="ghost" size="sm" className="w-full">
                <Link href="/dashboard/diagnostico-inicial/resultado">
                  Ver minha análise inicial
                </Link>
              </Button>
            </div>

            <div className="rounded-xl border border-dashed border-border bg-muted/30 p-5 text-center">
              <p className="text-sm font-semibold text-foreground">
                Plano completo de 4 semanas?
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {passeAVenda()
                  ? `Ajuste automático e revisão dinâmica vêm com o ${PASSE_NOME}.`
                  : "Ajuste automático e revisão dinâmica vêm com o Pro."}
              </p>
              <Link
                href="/dashboard/assinar"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                {passeAVenda() ? `Conhecer o ${PASSE_NOME}` : "Conhecer o Pro"}
              </Link>
            </div>
          </>
        ) : (
          <div className="flex gap-3">
            <Button className="flex-1" onClick={encerrarTreino}>
              <Play className="mr-2 h-4 w-4" /> Novo treino
            </Button>
            <Button variant="outline" asChild>
              <a href="/dashboard/desempenho">Ver desempenho completo</a>
            </Button>
          </div>
        )}
      </div>
    )
  }

  // ─── TELA INICIAL ─────────────────────────────────────────────
  const pioresmaterias = materiasRisco.slice(0, 2)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Treino Estratégico</h1>
        <p className="text-muted-foreground">Questões personalizadas baseadas no seu desempenho</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {materiaFiltrada && (
            <Alert className="border-primary/50 bg-primary/5">
              <Sparkles className="h-4 w-4 text-primary" />
              <AlertTitle className="text-primary flex items-center justify-between">
                <span>Treino guiado: {materiaFiltrada.nome}</span>
                <button
                  type="button"
                  onClick={limparFiltroMateria}
                  className="text-xs font-normal text-muted-foreground hover:text-foreground inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  Modo padrão
                </button>
              </AlertTitle>
              <AlertDescription className="text-muted-foreground">
                Sessão focada vinda do seu diagnóstico inicial — todas as questões serão de {materiaFiltrada.nome}.
              </AlertDescription>
            </Alert>
          )}

          {!materiaFiltrada && pioresmaterias.length > 0 && (
            <Alert className="border-warning/50 bg-warning/5">
              <Lightbulb className="h-4 w-4 text-warning" />
              <AlertTitle className="text-warning">Recomendação inteligente</AlertTitle>
              <AlertDescription className="text-muted-foreground">
                Você errou várias questões sobre{" "}
                <strong>{pioresmaterias.map((m) => m.nome.trim()).join(" e ")}</strong>.
                {" "}Recomendamos revisar estes temas antes de continuar.
              </AlertDescription>
            </Alert>
          )}

          {(() => {
            const diagnosticoPendente = temPerfilOnboarding && !diagnosticoCompleto
            const limiteBatido = plano === "free" && questoesHoje >= limiteDiario
            const restante = Math.max(0, limiteDiario - questoesHoje)

            if (diagnosticoPendente) {
              return (
                <Card>
                  <CardContent className="p-6 text-center space-y-4">
                    <div className="flex justify-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                        <Sparkles className="h-6 w-6 text-primary" />
                      </div>
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-foreground">
                        Comece pelo diagnóstico
                      </h3>
                      <p className="mt-2 text-sm text-muted-foreground">
                        O treino estratégico foca nas suas matérias mais fracas — mas
                        pra isso, precisamos saber quais são. Faça o diagnóstico
                        (16 questões, ~15 min) e o sistema te direciona daqui.
                      </p>
                    </div>
                    <Button asChild className="w-full sm:w-auto">
                      <Link href="/dashboard/diagnostico-inicial">
                        Fazer mini-diagnóstico
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              )
            }

            if (limiteBatido) {
              return (
                <ParedeLimiteCard
                  limite={limiteDiario}
                  diasNoTeto={diasNoTeto}
                  trialDisponivel={trialDisponivel}
                  origem="treino_card"
                  materiaFraca={materiasRisco[0]?.nome ?? null}
                  secundario="calendario"
                />
              )
            }

            // Free com saldo positivo, mas menor que o menor treino: não dá pra
            // montar treino — direciona para as questões avulsas. Não é a
            // parede (ainda há cota), é aviso de que o treino não cabe.
            if (plano === "free" && restante > 0 && restante < MENOR_TREINO) {
              return (
                <ParedeRestante
                  restante={restante}
                  pedido={escolheuQuantidade.current ? quantidadePedida : null}
                  menorTreino={MENOR_TREINO}
                  limite={limiteDiario}
                  diasNoTeto={diasNoTeto}
                  trialDisponivel={trialDisponivel}
                  materiaFraca={materiasRisco[0]?.nome ?? null}
                />
              )
            }
            return (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Dumbbell className="h-5 w-5 text-primary" />
                    {materiaFiltrada ? `Sessão focada: ${materiaFiltrada.nome}` : "Iniciar novo treino"}
                  </CardTitle>
                  <CardDescription>
                    {materiaFiltrada
                      ? "Todas as questões serão da matéria selecionada, evitando o que você já acertou."
                      : quantidadeQuestoes === "5"
                        ? "Sessão focada: 5 questões priorizando suas matérias com baixo desempenho."
                        : "70% das questões serão de matérias com baixo desempenho, 30% de questões gerais para manter o ritmo"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div>
                    <Label className="mb-3 block text-sm font-medium">
                      Quantas questões você quer resolver?
                    </Label>
                    {plano === "free" && (
                      <p className="mb-3 text-xs text-muted-foreground">
                        Plano Grátis · {restante} de {limiteDiario} questões restantes hoje
                        {restante < limiteDiario && " — opções maiores que o restante ficam indisponíveis"}
                      </p>
                    )}
                    {/* O recuo automático deixa de ser silencioso: trocar 20 por
                        5 sem avisar apaga a intenção do usuário. Aqui a
                        afirmação é sobre a SELEÇÃO ter mudado, o que é verdade
                        mesmo quando o valor anterior era o padrão da tela. */}
                    {plano === "free" && quantidadePedida !== null && quantidadePedida > restante && (
                      <p className="mb-3 text-xs text-warning">
                        A seleção de {quantidadePedida} não cabe hoje — ajustamos para o que resta.
                        Amanhã as {limiteDiario} do dia voltam.
                      </p>
                    )}
                    <RadioGroup
                      value={quantidadeQuestoes}
                      onValueChange={(v) => {
                        escolheuQuantidade.current = true
                        setQuantidadeQuestoes(v)
                      }}
                      className="grid gap-3 grid-cols-2 sm:grid-cols-4"
                    >
                      {treinoOptions.map((option) => {
                        const optDisabled = plano === "free" && Number(option.value) > restante
                        return (
                          <div key={option.value}>
                            <RadioGroupItem value={option.value} id={`treino-${option.value}`} className="peer sr-only" disabled={optDisabled} />
                            <Label
                              htmlFor={`treino-${option.value}`}
                              className={`flex flex-col items-center justify-center rounded-lg border-2 border-border p-4 transition-all peer-data-[state=checked]:border-primary peer-data-[state=checked]:bg-primary/5 ${
                                optDisabled ? "cursor-not-allowed opacity-40" : "cursor-pointer hover:bg-secondary"
                              }`}
                            >
                              <span className="text-2xl font-bold text-foreground">{option.label}</span>
                              <span className="text-xs text-muted-foreground text-center">{option.description}</span>
                            </Label>
                          </div>
                        )
                      })}
                    </RadioGroup>
                  </div>

                  <div className="rounded-lg border border-border bg-secondary/30 p-4">
                    <h4 className="mb-3 text-sm font-medium text-foreground">Distribuição do treino</h4>
                    {materiaFiltrada ? (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Foco em {materiaFiltrada.nome}</span>
                        <span className="font-medium text-foreground">
                          {parseInt(quantidadeQuestoes)} questões
                        </span>
                      </div>
                    ) : quantidadeQuestoes === "5" ? (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Matérias em risco (100%)</span>
                        <span className="font-medium text-foreground">5 questões</span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Matérias em risco (70%)</span>
                          <span className="font-medium text-foreground">
                            {Math.round(parseInt(quantidadeQuestoes) * 0.7)} questões
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Questões gerais (30%)</span>
                          <span className="font-medium text-foreground">
                            {parseInt(quantidadeQuestoes) - Math.round(parseInt(quantidadeQuestoes) * 0.7)} questões
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <Button
                    className="w-full"
                    size="lg"
                    onClick={iniciarTreino}
                    disabled={iniciando || (plano === "free" && Number(quantidadeQuestoes) > restante)}
                  >
                    {iniciando
                      ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Preparando treino...</>
                      : <><Play className="mr-2 h-5 w-5" />
                          {materiaFiltrada
                            ? `Iniciar sessão focada de ${quantidadeQuestoes} questões`
                            : `Iniciar treino com ${quantidadeQuestoes} questões`}
                        </>
                    }
                  </Button>
                </CardContent>
              </Card>
            )
          })()}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="h-5 w-5 text-primary" />
                Matérias para treinar
              </CardTitle>
              {/* NÃO é "últimos 30 dias": o placar por matéria não tem janela
                  nenhuma — é histórico completo, diagnóstico incluído. A frase
                  antiga descrevia um recorte que nunca existiu no código. */}
              <CardDescription>Baseado em todo o seu histórico de respostas</CardDescription>
            </CardHeader>
            <CardContent>
              {loadingDados ? (
                <div className="flex items-center justify-center h-24">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : materiasRisco.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Responda mais questões para identificar suas matérias em risco.
                </p>
              ) : (
                <div className="space-y-4">
                  {materiasRisco.map((materia) => {
                    const taxa = Number(materia.taxa)
                    const nivel = classificarTaxa(taxa)
                    return (
                      <div key={materia.subject_id} className="flex items-start justify-between gap-4 rounded-lg border border-border p-4">
                        <div className="flex-1 space-y-2">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">{materia.nome}</span>
                            {/* Sem amostra de treino não carimba a banda: o
                                diagnóstico ordena esta lista, não classifica. */}
                            {materia.rotulavel === false ? (
                              <Badge variant="outline" className="text-muted-foreground">medindo</Badge>
                            ) : (
                              <Badge
                                variant={nivel === "critica" ? "destructive" : "default"}
                                className={nivel === "media" ? "bg-warning text-warning-foreground" : nivel === "boa" ? "bg-secondary text-secondary-foreground" : ""}
                              >
                                {taxaLabel(taxa)}
                              </Badge>
                            )}
                          </div>
                          <Progress
                            value={taxa}
                            // Trilho neutro quando não há nada pra preencher: o
                            // padrão é bg-primary/20, que num verde a 20% lê
                            // como barra cheia justamente no caso de 0%.
                            className={`h-2 ${taxa === 0 ? "bg-muted" : ""} ${nivel === "critica" ? "[&>div]:bg-destructive" : nivel === "media" ? "[&>div]:bg-warning" : ""}`}
                          />
                        </div>
                        <div className="text-right">
                          {/* Sem amostra pra rotular, mostra o placar cru em vez
                              da taxa. "0%" apoiado em 1 resposta é a mesma
                              afirmação que o badge acabou de recusar. */}
                          {materia.rotulavel === false && materia.total !== undefined ? (
                            <>
                              <p className="text-lg font-bold text-foreground">
                                {materia.acertos ?? 0}/{materia.total}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {materia.total === 1 ? "questão até aqui" : "questões até aqui"}
                              </p>
                            </>
                          ) : (
                            <>
                              <p className="text-lg font-bold text-foreground">{taxa.toFixed(0)}%</p>
                              <p className="text-xs text-muted-foreground">de acerto</p>
                            </>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Seu progresso</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {loadingDados ? (
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Questões respondidas</span>
                    <span className="text-lg font-bold text-foreground">
                      {progresso?.totalRespondidas?.toLocaleString("pt-BR") ?? "0"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Taxa de acerto</span>
                    {/* null = ainda sem amostra de treino suficiente. Mostrar
                        "0%" aqui seria trocar um número enganoso por outro. */}
                    {progresso?.taxaGeralAcerto == null ? (
                      <span className="text-sm text-muted-foreground">amostra insuficiente</span>
                    ) : (
                      <div className="flex items-center gap-1">
                        <span className="text-lg font-bold text-foreground">
                          {progresso.taxaGeralAcerto}%
                        </span>
                        {progresso.taxaGeralAcerto >= META_APROVACAO
                          ? <TrendingUp className={`h-4 w-4 ${metaTextColor(progresso.taxaGeralAcerto)}`} />
                          : <TrendingDown className={`h-4 w-4 ${metaTextColor(progresso.taxaGeralAcerto)}`} />}
                      </div>
                    )}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}