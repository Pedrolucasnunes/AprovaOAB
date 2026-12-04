-- Passe 48º: acesso pago por período, sem assinatura.
--
-- `acesso_ate` é o fim do acesso de quem comprou o Passe (pagamento único). O
-- campo `plano` continua 'free' para essa pessoa: tem acesso quem é pago OU tem
-- `acesso_ate` no futuro. Ninguém precisa desligar o Passe no fim: a data
-- passa e o acesso acaba sozinho, sem cron.
--
-- Só o webhook da Stripe escreve aqui (service role), como no resto de `users`.
-- timestamptz, como `trial_ends_at`: o fim do Passe 48º é 31/01/2027 às
-- 23:59:59 de Brasília.
--
-- O gatilho do limite diário passa a liberar quem tem Passe válido. É a parte
-- que toca o gate do paywall em produção. ANTES de aplicar:
--   1. rodar supabase/diagnostics/passe_acesso_ate_teste.sql (uma transação
--      que se desfaz sozinha e devolve o resultado na mensagem de erro);
--   2. ter à mão supabase/diagnostics/passe_acesso_ate_desfazer.sql.
-- Aplicar num horário de pouco uso: o ALTER TABLE trava `users` por instantes.

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS acesso_ate timestamptz;

COMMENT ON COLUMN public.users.acesso_ate IS
  'Passe: acesso pago até este instante, sem assinatura. Só o webhook da Stripe grava.';

CREATE OR REPLACE FUNCTION public.enforce_free_daily_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plano text;
  v_acesso_ate timestamptz;
  v_count int;
  v_limit int;
  v_inicio_dia_br timestamptz;
BEGIN
  IF NEW.is_diagnostic THEN
    RETURN NEW;
  END IF;

  SELECT plano, acesso_ate INTO v_plano, v_acesso_ate FROM public.users WHERE id = NEW.user_id;

  -- Assinatura paga, ou Passe dentro do prazo: sem teto. acesso_ate NULL não
  -- libera (a comparação dá NULL, e o IF trata NULL como falso).
  IF v_plano IS DISTINCT FROM 'free' OR v_acesso_ate > NOW() THEN
    RETURN NEW;
  END IF;

  -- Config ausente, malformada ou <= 0 cai no padrão de 10. O limite nunca
  -- pode virar 0 ou NULL por erro de digitação no JSON: isso barraria todo
  -- usuário free da plataforma.
  SELECT (value->>'freeDailyLimit')::int INTO v_limit
    FROM public.app_config WHERE key = 'limites';

  IF v_limit IS NULL OR v_limit <= 0 THEN
    v_limit := 10;
  END IF;

  -- Serializa por user_id na duração da transação. hashtext retorna int4;
  -- cast pra bigint pra casar com a assinatura pg_advisory_xact_lock(bigint).
  PERFORM pg_advisory_xact_lock(hashtext(NEW.user_id::text)::bigint);

  v_inicio_dia_br := date_trunc('day', NOW() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo';

  SELECT COUNT(*) INTO v_count
  FROM public.question_attempts
  WHERE user_id = NEW.user_id
    AND is_diagnostic = false
    AND created_at >= v_inicio_dia_br;

  IF v_count >= v_limit THEN
    RAISE EXCEPTION 'free_daily_limit_exceeded' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;
