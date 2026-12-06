-- Registro de quem já recebeu cada e-mail de campanha.
--
-- A chave primária é a trava contra envio duplicado: o script reserva a linha
-- ANTES de enviar, e a segunda reserva da mesma peça para a mesma pessoa falha.
--
-- Sem FK para public.users de propósito: o registro é histórico de envio.

CREATE TABLE IF NOT EXISTS public.email_campanha_envios (
  campanha   text        NOT NULL,
  peca       text        NOT NULL,
  user_id    uuid        NOT NULL,
  status     text        NOT NULL DEFAULT 'reservado'
             CHECK (status IN ('reservado', 'enviado', 'falhou')),
  resend_id  text,
  erro       text,
  criado_em  timestamptz NOT NULL DEFAULT now(),
  -- Última tentativa: é a trava de quem retoma (ver o script).
  tentado_em timestamptz NOT NULL DEFAULT now(),
  enviado_em timestamptz,
  PRIMARY KEY (campanha, peca, user_id)
);

-- Server-only, como user_events: RLS ligado sem policies.
ALTER TABLE public.email_campanha_envios ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_campanha_envios FROM anon, authenticated;
