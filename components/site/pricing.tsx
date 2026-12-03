"use client";

import { Check } from "lucide-react";

import { CtaButton } from "@/components/site/cta-button";
import { Reveal } from "@/components/site/reveal";
import { SectionHeading } from "@/components/site/section-heading";
import {
  PASSE_ACESSO_ATE_TEXTO,
  PASSE_NOME,
  PASSE_VENDA_ATE_TEXTO,
  PRECO_PASSE,
  PRECO_PRO,
  PRECO_PRO_ANTERIOR,
  PROMOCAO_ATE,
  RECURSOS_PRO,
} from "@/lib/planos";
import { cn } from "@/lib/utils";

type Plan = {
  name: string;
  badge?: { label: string; tone: "primary" | "warning" };
  price: string;
  oldPrice?: string;
  period: string;
  note?: string;
  description: string;
  features: string[];
  cta: string;
  /** Destino do botão. Sem ele, o padrão do `CtaButton` (/cadastro). */
  href?: string;
  featured?: boolean;
};

const GRATIS: Plan = {
  name: "Grátis",
  price: "R$ 0",
  period: "/pra sempre",
  description: "Pra descobrir onde você está fraco e treinar todo dia.",
  features: [
    // "por matéria" prometia cobertura que o produto não entrega: o Módulo 1
    // são 8 matérias, não todas as da 1ª fase. Mesma frase que o dashboard e
    // o onboarding já usam.
    "Diagnóstico das 8 matérias mais pesadas",
    "Plano de estudos básico",
    "10 questões por dia",
  ],
  cta: "Começar grátis",
};

const PRO: Plan = {
  name: "Pro",
  badge: { label: "Recomendado", tone: "primary" },
  price: PRECO_PRO,
  // `oldPrice` e `note` saem de lib/planos.ts, e hoje os dois são null: o
  // R$ 29 riscado nunca foi cobrado de ninguém (âncora inventada) e
  // "promocional de lançamento" não tinha data de fim.
  oldPrice: PRECO_PRO_ANTERIOR ?? undefined,
  period: "/mês",
  note: PROMOCAO_ATE ? `Preço promocional até ${PROMOCAO_ATE}` : undefined,
  description: "Pra saber se você passaria hoje, e fechar o que falta até a prova.",
  // A ordem é deliberada e o porquê está em `RECURSOS_PRO` (lib/planos.ts).
  features: [...RECURSOS_PRO, "Tudo do Grátis"],
  cta: "Assinar o Pro",
  // Quem já tem conta não pode cair no cadastro: o proxy manda o logado com
  // `?plano=` para /dashboard/assinar. Até dez/2026 este botão ia para
  // /cadastro puro, o proxy devolvia o logado ao painel, e nenhum aluno com
  // conta conseguia assinar a partir daqui. Sem conta, a pessoa se cadastra
  // (ou entra) e cai na mesma tela: ver lib/destino-apos-entrar.ts.
  href: "/cadastro?plano=pro",
  featured: true,
};

/**
 * Enquanto o Passe 48º está à venda, ele vem primeiro e com o destaque, o Pro
 * mensal vira a segunda opção e o Grátis fecha a fila. A data do fim da venda
 * mora em `lib/planos.ts`; a página decide no servidor e passa `passeAVenda`.
 */
const PASSE: Plan = {
  name: PASSE_NOME,
  badge: { label: "Recomendado", tone: "primary" },
  price: PRECO_PASSE,
  period: "pagamento único",
  note: `À venda até ${PASSE_VENDA_ATE_TEXTO}`,
  description: `Tudo do Pro até ${PASSE_ACESSO_ATE_TEXTO}, pagando uma vez só. Sem assinatura e sem renovação.`,
  features: [...RECURSOS_PRO, "Tudo do Grátis"],
  cta: "Comprar o Passe",
  // Logado, o proxy manda direto para /dashboard/assinar, onde o Passe é o
  // primeiro. Sem conta, a pessoa se cadastra (ou entra) e cai na mesma tela,
  // sem passar pelo painel: ver lib/destino-apos-entrar.ts.
  href: "/cadastro?plano=passe",
  featured: true,
};

function planosDaVitrine(passeAVenda: boolean): Plan[] {
  if (!passeAVenda) return [GRATIS, PRO];
  return [
    PASSE,
    {
      ...PRO,
      badge: undefined,
      featured: false,
      description: "Prefere pagar por mês? O mesmo acesso, sem data para acabar e sem fidelidade.",
    },
    GRATIS,
  ];
}

function PlanCard({ plan }: { plan: Plan }) {
  return (
    <div
      className={cn(
        "relative flex h-full flex-col rounded-2xl border bg-night-card p-7 transition-[border-color,box-shadow,transform] duration-200",
        plan.featured
          ? "border-primary/60 shadow-[0_30px_80px_-30px_rgba(16,185,129,0.4)] hover:shadow-[0_34px_90px_-30px_rgba(16,185,129,0.55)] lg:-my-4 lg:p-8"
          : "border-night-border hover:-translate-y-0.5 hover:border-primary/40"
      )}
    >
      {plan.badge ? (
        <span
          className={cn(
            "absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em]",
            plan.badge.tone === "primary"
              ? "bg-primary text-primary-foreground"
              : "border border-warning/40 bg-night text-warning"
          )}
        >
          {plan.badge.label}
        </span>
      ) : null}

      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-night-muted">
        {plan.name}
      </p>

      <div className="mt-4 flex items-baseline gap-2">
        {plan.oldPrice ? (
          <span className="text-base text-night-muted line-through">
            {plan.oldPrice}
          </span>
        ) : null}
        <span className="font-display text-[2.6rem] leading-none text-night-foreground">
          {plan.price}
        </span>
        <span className="text-sm text-night-muted">{plan.period}</span>
      </div>
      {plan.note ? (
        <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-warning">
          {plan.note}
        </p>
      ) : null}

      <p className="mt-3 text-sm leading-relaxed text-night-muted">
        {plan.description}
      </p>

      <ul className="mt-6 space-y-2.5">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5">
            <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <span className="text-sm leading-snug text-night-muted">
              {feature}
            </span>
          </li>
        ))}
      </ul>

      {/* mt-auto ancora o botão na base — alinha os 3 planos mesmo com nº de itens
          diferente; pt-8 garante respiro do último item no card mais cheio (Pro). */}
      <div className="mt-auto pt-8">
        <CtaButton
          variant={plan.featured ? "default" : "outlineDark"}
          className="w-full"
          label={plan.cta}
          href={plan.href}
        />
      </div>
    </div>
  );
}

export function Pricing({ passeAVenda }: { passeAVenda: boolean }) {
  const planos = planosDaVitrine(passeAVenda);
  const tres = planos.length === 3;

  return (
    <section id="planos" className="scroll-mt-20 bg-night py-24 sm:py-28">
      <div className="container-page">
        <Reveal>
          <SectionHeading
            dark
            center
            eyebrow="04 · Planos"
            title={
              passeAVenda
                ? `Tudo liberado até ${PASSE_ACESSO_ATE_TEXTO}, com um pagamento só.`
                : "Comece grátis. Evolua quando fizer sentido."
            }
            lead={
              passeAVenda
                ? "O Passe não renova sozinho. Se preferir pagar por mês, o Pro você cancela quando quiser, e o plano grátis existe de verdade."
                : "O plano grátis existe de verdade, e o Pro você cancela quando quiser, direto na plataforma."
            }
          />
        </Reveal>

        <div
          className={cn(
            "mx-auto mt-16 grid items-stretch gap-6 lg:gap-8",
            tres ? "max-w-5xl lg:grid-cols-3" : "max-w-3xl lg:grid-cols-2"
          )}
        >
          {planos.map((plan, i) => (
            <Reveal key={plan.name} delay={i * 0.07} className="h-full">
              <div
                className={cn(
                  "p3d-entra h-full",
                  // Leque em direção ao centro; com três, o do meio vem de frente.
                  i === 0
                    ? "p3d-esq"
                    : tres && i === 1
                      ? "p3d-fundo"
                      : "p3d-dir p3d-fundo"
                )}
              >
                <PlanCard plan={plan} />
              </div>
            </Reveal>
          ))}
        </div>

        <p className="mt-12 text-center font-mono text-xs text-night-muted">
          {passeAVenda
            ? "Preços em reais · Passe sem renovação · Pro sem fidelidade"
            : "Preços em reais · sem fidelidade · cancele quando quiser"}
        </p>
      </div>
    </section>
  );
}
