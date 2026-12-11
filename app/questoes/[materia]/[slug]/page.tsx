import Link from "next/link"
import type { Metadata } from "next"
import { notFound, permanentRedirect } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { SeoShell } from "@/components/seo/seo-shell"
import { SeoCtaButton } from "@/components/seo/seo-cta"
import { QuestaoInterativa } from "@/components/seo/questao-interativa"
import { CapturaEmail } from "@/components/seo/captura-email"
import { JsonLd } from "@/components/seo/json-ld"
import {
  getAllPublicQuestions,
  getPublicQuestionById,
  getPublicQuestionsForSubject,
  irmasNoAnel,
  slugDaQuestao,
  tituloDaQuestao,
  type PublicQuestionDetail,
} from "@/lib/seo/questions"
import { parseQuestionId } from "@/lib/slug"
import { getQuestionErrorRate } from "@/lib/seo/stats"
import { breadcrumb } from "@/lib/seo/jsonld"
import { OG_BASE } from "@/lib/seo/og"

export const revalidate = 86400

// `true` aqui é DELIBERADO, ao contrário dos outros segmentos dinâmicos.
//
// A questão é sempre resolvida pelo UUID no fim do slug, então o prefixo textual é
// livre: as URLs antigas (que traziam o enredo do caso) e qualquer variante já
// indexada precisam CHEGAR nesta página para receber o 301 canônico. Com `false`
// elas virariam 404 e o histórico de indexação seria descartado em vez de migrado.
//
// ─────────────────────────────────────────────────────────────────────────────
// POR QUE NÃO EXISTE app/questoes/loading.tsx (e não deve voltar a existir)
//
// Um `loading.tsx` no segmento cria uma fronteira de Suspense: o Next começa a
// transmitir a resposta com status 200 antes de a página terminar de renderizar.
// Depois disso, nem `notFound()` nem `permanentRedirect()` conseguem mais trocar o
// status — o redirect vira um salto do lado do cliente, embutido no payload RSC, e
// o 404 vira soft 404. Um robô lê os dois como página 200 válida.
//
// Medido em 11/ago/2026, mesma questão e mesmo build: com `loading.tsx`, o slug
// antigo respondia 200 (e o UUID inexistente também); sem ele, 308 para o
// canônico e 404 de verdade. Se o esqueleto de carregamento voltar, esta rota
// volta a servir conteúdo duplicado sem ninguém perceber — nada quebra, os testes
// passam, só o status code muda.
// ─────────────────────────────────────────────────────────────────────────────
export const dynamicParams = true

export async function generateStaticParams() {
  const questions = await getAllPublicQuestions()
  return questions.map((q) => ({ materia: q.subjectSlug, slug: q.slug }))
}

async function resolve(slug: string): Promise<PublicQuestionDetail | null> {
  const id = parseQuestionId(slug)
  if (!id) return null
  return getPublicQuestionById(id)
}

function preview(enunciado: string, max = 155): string {
  const clean = enunciado.replace(/\s+/g, " ").trim()
  return clean.length > max ? clean.slice(0, max).trimEnd() + "…" : clean
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ materia: string; slug: string }>
}): Promise<Metadata> {
  const { materia, slug } = await params
  const q = await resolve(slug)

  // `dynamicParams = true` deixa qualquer UUID inventado renderizar esta rota.
  // Hoje o `notFound()` da página responde 404 de verdade (medido no build de
  // produção: UUID inexistente → 404), então este noindex não é o que segura a
  // indexação — é backstop. Ele existe porque `generateMetadata` roda ANTES da
  // página, e no cenário descrito acima em `dynamicParams` (se um `loading.tsx`
  // voltar ao segmento e a resposta passar a sair 200 antes de renderizar) seria
  // a única defesa restante. Custa uma linha e cobre a falha silenciosa.
  if (!q) return { robots: { index: false, follow: false } }

  const title = tituloDaQuestao(q, q.subjectName)
  // A description NÃO devolve o enunciado, e essa é a decisão inteira.
  //
  // Ela já foi só enunciado ("José é proprietário de imóvel rural…" — nenhuma
  // palavra que alguém busque nos caracteres que mais pesam) e depois híbrida,
  // rótulo + 90 chars de enunciado. Medido no Search Console em 12/set/2026: as
  // 59 páginas de questão indexadas somam 771 impressões e **4 cliques**, em
  // posição média 13,0 — e as consultas são o enunciado colado no Google. Ou
  // seja, o snippet oferecia a quem já tinha o enunciado exatamente o enunciado.
  //
  // O que a página entrega e o concorrente costuma cobrar é o GABARITO ABERTO:
  // `components/seo/questao-interativa.tsx` mostra "Gabarito: alternativa X" ao
  // responder, sem login. É a única promessa que o HTML sustenta — a resolução
  // comentada é gated e **não pode** ser prometida aqui.
  //
  // Template não produz duplicata: o par (tópico, edição) é único nas 200
  // publicadas (medido, 0 repetições), porque é o mesmo par que dá título e slug
  // e o `selectBest` preenche vaga preferindo par inédito. O `preview` é só
  // guarda de tamanho — hoje o maior sai em 149 chars, nenhum acima de 158.
  const rotulo = title.replace(" — Questão d", " · questão d")
  const description = preview(
    `${rotulo} · ${q.subjectName}. Responda e veja o gabarito na hora, sem cadastro.`,
    158,
  )
  const canonical = `/questoes/${q.subjectSlug}/${slugDaQuestao(q)}`
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { ...OG_BASE, title, description, url: canonical },
  }
}

export default async function QuestaoPage({
  params,
}: {
  params: Promise<{ materia: string; slug: string }>
}) {
  const { materia, slug } = await params
  const q = await resolve(slug)
  if (!q) notFound()

  // Endereço canônico desta questão. Como a resolução é sempre pelo UUID do fim do
  // slug, TODA outra grafia servia 200: o slug antigo (com o enredo do caso), a
  // matéria trocada, um prefixo inventado. Eram infinitas URLs equivalentes, com o
  // `canonical` como única defesa. Aqui elas viram 301 de verdade — o que também
  // faz a migração de formato do slug, sem tabela de-para.
  const canonico = `/questoes/${q.subjectSlug}/${slugDaQuestao(q)}`
  if (`/questoes/${materia}/${slug}` !== canonico) permanentRedirect(canonico)

  const alternativas = [
    { letra: "A", texto: q.alternativa_a },
    { letra: "B", texto: q.alternativa_b },
    { letra: "C", texto: q.alternativa_c },
    { letra: "D", texto: q.alternativa_d },
  ]
  const corretaTexto =
    alternativas.find((a) => a.letra === q.resposta_correta)?.texto ?? ""

  // Anel, não `slice(0, 6)`: com a janela fixa no começo da lista, 3 das 10
  // publicadas de cada matéria não recebiam link de irmã nenhum — 60 das 200
  // páginas do site. Ver `irmasNoAnel`.
  const related = irmasNoAnel(await getPublicQuestionsForSubject(q.subject_id), q.id, 6)

  // Stat product-derived (% de alunos que erram) — só vem com amostra real >= limiar;
  // null quando a questão ainda tem poucas respostas (nada fabricado).
  const stat = await getQuestionErrorRate(q.id)

  // JSON-LD: schema.org Quiz → Question (elegível ao rich result de "practice problems")
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Quiz",
    about: { "@type": "Thing", name: `OAB — ${q.subjectName}` },
    hasPart: {
      "@type": "Question",
      eduQuestionType: "Multiple choice",
      text: q.enunciado,
      suggestedAnswer: alternativas
        .filter((a) => a.letra !== q.resposta_correta)
        .map((a) => ({ "@type": "Answer", text: a.texto })),
      acceptedAnswer: { "@type": "Answer", text: corretaTexto },
    },
  }

  // JSON-LD: BreadcrumbList (Questões › matéria › questão).
  const breadcrumbLd = breadcrumb([
    { name: "Questões da OAB", path: "/questoes" },
    { name: q.subjectName, path: `/questoes/${q.subjectSlug}` },
    { name: tituloDaQuestao(q, q.subjectName), path: canonico },
  ])

  return (
    <SeoShell>
      <JsonLd data={jsonLd} />
      <JsonLd data={breadcrumbLd} />

      {/* Breadcrumb */}
      <nav className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
        <Link href="/questoes" className="inline-flex items-center gap-1 hover:text-foreground">
          <ArrowLeft className="h-4 w-4" />
          Questões
        </Link>
        <span>/</span>
        <Link href={`/questoes/${q.subjectSlug}`} className="hover:text-foreground">
          {q.subjectName}
        </Link>
      </nav>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-primary/20 bg-primary/15 px-3 py-1 text-xs font-medium text-primary">
          {q.subjectName}
        </span>
        {(q.banca || q.ano) && (
          <span className="font-mono text-xs text-muted-foreground">
            {[q.banca, q.ano].filter(Boolean).join(" · ")}
          </span>
        )}
        {q.dificuldade && (
          <span className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">
            {q.dificuldade}
          </span>
        )}
      </div>

      {/* Mesmo texto do <title> e do breadcrumb: o par (tema, edição) que também
          monta a URL. Ver `tituloDaQuestao`. */}
      <h1 className="text-xl font-bold leading-snug text-foreground sm:text-2xl">
        {tituloDaQuestao(q, q.subjectName)}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        No <strong className="font-semibold text-foreground">AprovaOAB</strong> você resolve questões
        como esta com diagnóstico em 10 minutos, plano de estudos personalizado e simulados no padrão FGV.
      </p>

      {/* Enunciado */}
      <p className="mt-5 whitespace-pre-line text-base leading-relaxed text-foreground">
        {q.enunciado}
      </p>

      {/* Stat product-derived — só renderiza com amostra real (sem dado fabricado).
          Texto único por questão + reforça o CTA, sem revelar a resolução comentada.

          O TAMANHO DA AMOSTRA VAI JUNTO DA PORCENTAGEM, e não é detalhe de copy:
          "68% erram" sozinho é indistinguível de número inventado, que é
          exatamente o que o piso de MIN_ATTEMPTS existe pra impedir. Dizer "de 47
          respostas" põe a régua à vista de quem lê, em vez de deixá-la só no
          código. `getQuestionErrorRate` já devolvia `total`; ninguém renderizava.

          Plural sem condicional porque o piso garante: abaixo de 30 respostas a
          função devolve null e este bloco não existe. */}
      {stat && (
        <p className="mt-5 rounded-lg border border-border bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
          📊 De <strong className="font-semibold text-foreground">{stat.total} respostas</strong> de
          alunos do AprovaOAB,{" "}
          <strong className="font-semibold text-foreground">{stat.errPct}% erraram</strong> esta
          questão. Veja se você acerta.
        </p>
      )}

      {/* Alternativas interativas (tenta responder → revela gabarito + comentário gated) */}
      <div className="mt-6">
        <QuestaoInterativa
          alternativas={alternativas}
          respostaCorreta={q.resposta_correta}
          materia={q.subjectName}
        />
      </div>

      {/* E-mail a caminho do cadastro (não é inscrição: ver `CapturaEmail`) */}
      <CapturaEmail materia={q.subjectName} />

      {/* Relacionadas (linkagem interna) */}
      {related.length > 0 && (
        <div className="mt-12">
          <h2 className="mb-4 text-lg font-semibold text-foreground">
            Mais questões de {q.subjectName}
          </h2>
          <div className="space-y-2">
            {related.map((r) => (
              <Link
                key={r.id}
                href={`/questoes/${q.subjectSlug}/${slugDaQuestao(r)}`}
                className="block rounded-lg border border-border bg-card px-4 py-3 text-sm leading-relaxed font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted/40"
              >
                {/* Âncora = o TÍTULO da questão de destino, não um recorte do
                    enunciado. Eram 6 links por página cuja âncora começava em
                    "Durante uma forte tempestade que causou inundações…" — 1.200
                    links internos sem uma palavra-chave, e sem dizer ao leitor
                    pra onde vai. `tituloDaQuestao` é o mesmo helper que dá o H1
                    do destino, então âncora e página de chegada contam a mesma
                    história. */}
                {tituloDaQuestao(r, q.subjectName)}
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* CTA de rodapé — garante chamada pra ação mesmo pra quem não respondeu a questão */}
      <div className="mt-12 rounded-2xl border border-border bg-muted/20 p-6 text-center">
        <p className="text-lg font-semibold text-foreground">
          Pronto pra praticar de verdade?
        </p>
        <p className="mt-1 mb-5 text-sm text-muted-foreground">
          Diagnóstico gratuito, resolução comentada e plano de estudos personalizado pra OAB.
        </p>
        <SeoCtaButton location="questao_rodape" />
      </div>
    </SeoShell>
  )
}
